import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText, Globe2, Trash2 } from 'lucide-react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useApp } from '../context/AppContext';
import { api, type SourceDetail } from '../lib/api';
import { formatDate, host, timeAgo } from '../lib/format';
import { CopyButton, Drawer, Spinner } from './ui';

export function SourceDrawer({
  sourceId,
  onClose,
  onDeleted,
}: {
  sourceId?: string;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const { slug, toast } = useApp();
  const [detail, setDetail] = useState<SourceDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!sourceId || !slug) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setConfirm(false);
    api.sources
      .get(slug, sourceId)
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch((error: Error) => {
        if (!cancelled) toast({ tone: 'error', title: 'Could not open the source', message: error.message });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceId, slug, toast]);

  const html = useMemo(() => {
    if (!detail?.content) return '';
    try {
      return DOMPurify.sanitize(marked.parse(detail.content, { async: false }) as string);
    } catch {
      return '';
    }
  }, [detail?.content]);

  const remove = async () => {
    if (!sourceId || !slug) return;
    setDeleting(true);
    try {
      await api.sources.remove(slug, sourceId);
      toast({ tone: 'success', title: 'Source removed', message: 'The file stays on disk; the index entry is gone.' });
      onDeleted?.();
      onClose();
    } catch (error) {
      toast({ tone: 'error', title: 'Could not remove the source', message: (error as Error).message });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Drawer
      open={Boolean(sourceId)}
      onClose={onClose}
      title={detail?.source.title ?? 'Reading source'}
      subtitle={
        detail ? (
          <span className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em]">
            <span>{detail.source.kind}</span>
            <span className="opacity-40">·</span>
            <span>{formatDate(detail.source.capturedAt)}</span>
            {detail.source.url && (
              <>
                <span className="opacity-40">·</span>
                <a
                  href={detail.source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-rust hover:underline"
                >
                  {host(detail.source.url)} <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </>
            )}
          </span>
        ) : undefined
      }
      footer={
        detail ? (
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
              {detail.chunks.length} indexed passages
            </p>
            <div className="flex items-center gap-2">
              {confirm ? (
                <>
                  <button type="button" onClick={() => setConfirm(false)} className="btn-ghost px-3 py-2 text-[12px]">
                    Cancel
                  </button>
                  <button type="button" onClick={remove} disabled={deleting} className="btn-primary px-3 py-2 text-[12px]">
                    {deleting ? <Spinner /> : <Trash2 className="h-3.5 w-3.5" />} Remove
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirm(true)} className="btn-ghost px-3 py-2 text-[12px] text-rust">
                  <Trash2 className="h-3.5 w-3.5" /> Remove from library
                </button>
              )}
            </div>
          </div>
        ) : undefined
      }
    >
      {loading ? (
        <div className="flex items-center gap-2 py-16 text-[13px] text-muted">
          <Spinner /> Reading the note…
        </div>
      ) : detail ? (
        <div>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="chip">
              {detail.source.kind === 'website' ? <Globe2 className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
              {detail.source.kind}
            </span>
            {detail.source.path && <CopyButton value={detail.source.path} label="Copy path" />}
            <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
              {timeAgo(detail.source.capturedAt)}
            </span>
          </div>
          <article
            className="markdown"
            dangerouslySetInnerHTML={{ __html: html || '<p>This source has no readable text yet.</p>' }}
          />
          {detail.chunks.length > 0 && (
            <section className="mt-8 border-t border-espresso/12 pt-5">
              <p className="eyebrow mb-3">Indexed passages</p>
              <div className="space-y-2">
                {detail.chunks.slice(0, 12).map((chunk) => (
                  <div key={chunk.position} className="rounded-lg border border-espresso/10 bg-cream/60 px-3 py-2">
                    <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-muted">
                      passage {String(chunk.position + 1).padStart(2, '0')}
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-espresso/70">{chunk.text}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <p className="py-10 text-center text-[13px] text-muted">No source selected.</p>
      )}
    </Drawer>
  );
}
