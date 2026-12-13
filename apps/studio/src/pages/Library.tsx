import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  ExternalLink,
  FileText,
  Globe2,
  LibraryBig,
  Link2,
  Loader2,
  Paperclip,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type { KnowledgeHit } from '@fold/core';
import { useApp } from '../context/AppContext';
import { SourceDrawer } from '../components/SourceDrawer';
import { CopyButton, EmptyState, Modal, SectionTitle, Spinner } from '../components/ui';
import { api, type SourceSummary } from '../lib/api';
import { cx, formatDate, host, timeAgo, truncate } from '../lib/format';

const KIND_META: Record<string, { label: string; icon: typeof Globe2; className: string }> = {
  website: { label: 'Website', icon: Globe2, className: 'bg-teal/10 text-teal border-teal/25' },
  paper: { label: 'Paper', icon: FileText, className: 'bg-rust/10 text-rust border-rust/25' },
  upload: { label: 'Upload', icon: Paperclip, className: 'bg-espresso/10 text-espresso/70 border-espresso/20' },
  note: { label: 'Note', icon: FileText, className: 'bg-marigold/15 text-espresso/75 border-marigold/30' },
  asset: { label: 'Asset', icon: Paperclip, className: 'bg-espresso/10 text-espresso/70 border-espresso/20' },
};

function sourceMeta(source: SourceSummary): string[] {
  const bits: string[] = [];
  const colors = source.meta.colors;
  const fonts = source.meta.fonts;
  const status = source.meta.status;
  if (typeof colors === 'number' && colors > 0) bits.push(`${colors} colours`);
  if (typeof fonts === 'number' && fonts > 0) bits.push(`${fonts} typefaces`);
  if (typeof status === 'number') bits.push(`HTTP ${status}`);
  if (source.path) bits.push(source.path.split('/').pop() ?? '');
  return bits;
}

function AddSourceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { slug, refreshSources, refreshBrand, refreshWorkspaces, toast } = useApp();
  const [tab, setTab] = useState<'website' | 'paper' | 'upload' | 'note'>('website');
  const [url, setUrl] = useState('');
  const [buildKit, setBuildKit] = useState(true);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setUrl('');
      setTitle('');
      setNote('');
      setFiles([]);
      setError(undefined);
      setBusy(false);
      setBuildKit(true);
      setTab('website');
    }
  }, [open]);

  const close = () => {
    if (!busy) onClose();
  };

  const refresh = async () => {
    await Promise.all([refreshSources(), refreshBrand(), refreshWorkspaces()]);
  };

  const submit = async () => {
    if (!slug) return;
    setError(undefined);
    setBusy(true);
    try {
      if (tab === 'website' || tab === 'paper') {
        if (!url.trim()) throw new Error('Add a URL first.');
        const result = await api.sources.addUrl(slug, url.trim(), {
          mode: tab === 'paper' ? 'paper' : 'site',
          buildKit: tab === 'website' ? buildKit : false,
        });
        await refresh();
        toast({
          tone: 'success',
          title: tab === 'paper' ? 'Paper filed' : 'Site captured',
          message: result.title ? `${result.title} is in the library.` : 'The source is indexed and searchable.',
        });
        onClose();
      } else if (tab === 'upload') {
        if (!files.length) throw new Error('Choose at least one file.');
        await api.sources.upload(slug, files);
        await refresh();
        toast({ tone: 'success', title: `${files.length} file${files.length === 1 ? '' : 's'} added`, message: 'Text is extracted and indexed where possible.' });
        onClose();
      } else {
        if (!title.trim() || !note.trim()) throw new Error('A title and some text are required.');
        await api.sources.addText(slug, note.trim(), title.trim());
        await refresh();
        toast({ tone: 'success', title: 'Note added', message: 'It is searchable alongside captured pages.' });
        onClose();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { id: 'website', label: 'Website', icon: Globe2 },
    { id: 'paper', label: 'Paper', icon: FileText },
    { id: 'upload', label: 'Upload', icon: Upload },
    { id: 'note', label: 'Note', icon: FileText },
  ] as const;

  return (
    <Modal
      open={open}
      onClose={close}
      size="md"
      title={
        <span>
          Add <em className="italic text-rust">evidence</em>
        </span>
      }
      subtitle="A site capture keeps the CSS, palette, type, logo, and copy. A paper or upload becomes a citable note in the library."
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">Writes to shared/sources</p>
          <div className="flex gap-2">
            <button type="button" onClick={close} className="btn-ghost px-3 py-2 text-[12px]">
              Cancel
            </button>
            <button type="button" onClick={submit} disabled={busy} className="btn-primary px-4 py-2 text-[12px]">
              {busy ? <Spinner /> : <Plus className="h-3.5 w-3.5" />} {busy ? 'Reading…' : 'Add source'}
            </button>
          </div>
        </div>
      }
    >
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-full border border-espresso/15 bg-bone p-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cx(
              'flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium transition-colors',
              tab === id ? 'bg-espresso text-bone' : 'text-espresso/65 hover:text-espresso',
            )}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {error && <p className="mb-3 rounded-lg border border-rust/30 bg-rust/5 px-3 py-2 text-[12px] text-rust">{error}</p>}

      {(tab === 'website' || tab === 'paper') && (
        <div className="space-y-4">
          <div>
            <label className="label mb-1.5 block" htmlFor="source-url">
              {tab === 'paper' ? 'Paper URL' : 'Website URL'}
            </label>
            <div className="relative">
              <Link2 className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                id="source-url"
                autoFocus
                className="field pl-10"
                placeholder={tab === 'paper' ? 'https://arxiv.org/abs/2603.16021' : 'https://www.blaze.ai'}
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void submit();
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              {tab === 'paper'
                ? 'arXiv, DOI, and PDF links are parsed into a citable note with title, authors, and abstract.'
                : 'Fold fetches the public page, keeps the palette and type evidence, downloads the logo, and indexes the copy.'}
            </p>
          </div>
          {tab === 'website' && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-espresso/15 bg-bone/60 p-3.5">
              <input
                type="checkbox"
                checked={buildKit}
                onChange={(event) => setBuildKit(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#2A1A12]"
              />
              <span>
                <span className="block text-[12px] font-medium">Build the brand kit from this capture</span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                  Derive colours, type, offers, audience phrases, and calls to action. You review the result.
                </span>
              </span>
            </label>
          )}
        </div>
      )}

      {tab === 'upload' && (
        <div>
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              setFiles(Array.from(event.dataTransfer.files));
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click();
            }}
            className={cx(
              'flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition-colors',
              dragging ? 'border-rust bg-rust/5' : 'border-espresso/25 bg-bone/50 hover:border-espresso/50',
            )}
          >
            <span className="grid h-11 w-11 place-items-center rounded-full border border-espresso/20 bg-cream">
              <Upload className="h-4 w-4 text-rust" />
            </span>
            <p className="mt-3 font-display text-xl">Drop files, or choose them.</p>
            <p className="mt-1 text-[11.5px] text-muted">PDF, markdown, text, CSV, JSON, images. Up to 25 MB each.</p>
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
            />
          </div>
          {files.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {files.map((file) => (
                <div key={file.name} className="flex items-center gap-2 rounded-lg border border-espresso/10 bg-cream px-3 py-2">
                  <Paperclip className="h-3 w-3 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-[12px]">{file.name}</span>
                  <span className="font-mono text-[9px] text-muted">{(file.size / 1024).toFixed(0)} KB</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'note' && (
        <div className="space-y-4">
          <div>
            <label className="label mb-1.5 block" htmlFor="note-title">
              Title
            </label>
            <input
              id="note-title"
              className="field"
              placeholder="What the founder said about the launch"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div>
            <label className="label mb-1.5 block" htmlFor="note-body">
              Note
            </label>
            <textarea
              id="note-body"
              rows={7}
              className="field resize-y"
              placeholder="Paste an email, a call transcript, or the sentence you keep rewriting."
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </div>
      )}
    </Modal>
  );
}

export function LibraryPage() {
  const { sources, slug, loading, refreshSources } = useApp();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<KnowledgeHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [kind, setKind] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const selectedId = params.get('source') ?? undefined;

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      api
        .search(slug, trimmed)
        .then((payload) => {
          if (!cancelled) setHits(payload.hits);
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, slug]);

  const kinds = useMemo(() => {
    const counts: Record<string, number> = {};
    sources.forEach((source) => {
      counts[source.kind] = (counts[source.kind] ?? 0) + 1;
    });
    return counts;
  }, [sources]);

  const visible = useMemo(
    () => sources.filter((source) => kind === 'all' || source.kind === kind),
    [sources, kind],
  );

  const openSource = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('source', id);
    setParams(next, { replace: true });
  };

  const closeSource = () => {
    const next = new URLSearchParams(params);
    next.delete('source');
    setParams(next, { replace: true });
  };

  const totalBytes = sources.length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">The library · evidence, not vibes</p>
          <h1 className="display mt-2 text-[44px] leading-[0.98] tracking-[-0.035em] sm:text-[54px]">
            Keep the <em>receipts</em>.
          </h1>
          <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-espresso/65">
            Every captured page, paper, upload, and note is chunked and searchable. Decks cite what is here; if it is
            not here, Fold says so.
          </p>
        </div>
        <button type="button" onClick={() => setAddOpen(true)} className="btn-primary px-4 py-2.5 text-[12.5px]">
          <Plus className="h-4 w-4" /> Add source
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card-flat flex items-center justify-between p-4">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Total</p>
            <p className="stat mt-2">{sources.length}</p>
          </div>
          <LibraryBig className="h-5 w-5 text-espresso/25" />
        </div>
        <div className="card-flat flex items-center justify-between p-4">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Websites</p>
            <p className="stat mt-2">{kinds.website ?? 0}</p>
          </div>
          <Globe2 className="h-5 w-5 text-teal/60" />
        </div>
        <div className="card-flat flex items-center justify-between p-4">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Papers</p>
            <p className="stat mt-2">{kinds.paper ?? 0}</p>
          </div>
          <FileText className="h-5 w-5 text-rust/60" />
        </div>
        <div className="card-flat flex items-center justify-between p-4">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Files & notes</p>
            <p className="stat mt-2">{(kinds.upload ?? 0) + (kinds.note ?? 0) + (kinds.asset ?? 0)}</p>
          </div>
          <Paperclip className="h-5 w-5 text-espresso/25" />
        </div>
      </div>

      <div className="rounded-2xl border-[1.5px] border-espresso/15 bg-cream/60 p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search the library — “voice”, “pricing”, “folder structure”…"
              className="field border-espresso/15 bg-bone py-2.5 pl-10 pr-9 text-[13px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-espresso"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="no-scrollbar flex gap-1 overflow-x-auto">
            {[
              ['all', 'All'],
              ['website', 'Web'],
              ['paper', 'Papers'],
              ['upload', 'Files'],
              ['note', 'Notes'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setKind(id)}
                className={cx(
                  'shrink-0 rounded-full px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors',
                  kind === id ? 'bg-espresso text-bone' : 'text-espresso/65 hover:bg-espresso/5',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {query.trim().length >= 2 ? (
        <section className="space-y-3">
          <SectionTitle
            kicker="Search"
            title={
              searching
                ? 'Looking through the sources…'
                : `${hits.length} passage${hits.length === 1 ? '' : 's'} for “${truncate(query, 48)}”`
            }
            action={
              searching ? (
                <span className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                  <Loader2 className="h-3 w-3 animate-spin" /> searching
                </span>
              ) : (
                <button type="button" onClick={() => setQuery('')} className="btn-ghost px-3 py-1.5 text-[11px]">
                  Clear search
                </button>
              )
            }
          />
          {hits.length > 0 ? (
            <div className="space-y-2">
              {hits.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => openSource(hit.sourceId)}
                  className="group block w-full rounded-xl border-[1.5px] border-espresso/12 bg-cream px-4 py-3 text-left transition-all hover:border-espresso/40 hover:shadow-offset-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cx('rounded-full border px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em]', KIND_META[hit.kind]?.className ?? 'border-espresso/15 text-muted')}>
                      {hit.kind}
                    </span>
                    <span className="text-[12px] font-medium">{hit.sourceTitle}</span>
                    {hit.sourceUrl && (
                      <span className="font-mono text-[9px] text-muted">{host(hit.sourceUrl)}</span>
                    )}
                    <ArrowUpRight className="ml-auto h-3.5 w-3.5 text-espresso/20 transition-colors group-hover:text-rust" />
                  </div>
                  <p className="mt-2 text-[12px] leading-relaxed text-espresso/65">{hit.excerpt}</p>
                </button>
              ))}
            </div>
          ) : (
            !searching && (
              <EmptyState
                icon={<Search className="h-5 w-5" />}
                title="No passages found"
                body="Try a shorter phrase, or capture the source that holds the answer."
                action={
                  <button type="button" onClick={() => setAddOpen(true)} className="btn-outline px-3 py-1.5 text-[11px]">
                    Add a source
                  </button>
                }
              />
            )
          )}
        </section>
      ) : (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
              {visible.length} source{visible.length === 1 ? '' : 's'}
              {kind !== 'all' ? ` · ${kind}` : ''}
            </p>
            <button
              type="button"
              onClick={() => refreshSources()}
              className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted hover:text-espresso"
            >
              Refresh
            </button>
          </div>

          {loading && !sources.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((index) => (
                <div key={index} className="skeleton h-44" />
              ))}
            </div>
          ) : visible.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((source) => {
                const meta = KIND_META[source.kind] ?? KIND_META.note;
                const Icon = meta.icon;
                return (
                  <button
                    key={source.id}
                    type="button"
                    onClick={() => openSource(source.id)}
                    className="group flex h-full flex-col rounded-2xl border-[1.5px] border-espresso/15 bg-cream p-4 text-left transition-all hover:-translate-y-0.5 hover:border-espresso/50 hover:shadow-offset"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em]', meta.className)}>
                        <Icon className="h-2.5 w-2.5" /> {meta.label}
                      </span>
                      <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-muted">
                        {timeAgo(source.capturedAt)}
                      </span>
                    </div>
                    <h3 className="mt-3 line-clamp-2 font-display text-[21px] leading-[1.08] tracking-[-0.02em]">
                      {source.title}
                    </h3>
                    {source.url && (
                      <p className="mt-1.5 truncate font-mono text-[9px] text-muted">{host(source.url)}</p>
                    )}
                    <div className="mt-auto flex flex-wrap gap-1 pt-4">
                      {sourceMeta(source).slice(0, 3).map((bit) => (
                        <span key={bit} className="rounded border border-espresso/10 bg-bone px-1.5 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.06em] text-espresso/65">
                          {bit}
                        </span>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-espresso/10 pt-2.5">
                      <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-muted">
                        {formatDate(source.capturedAt)}
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.1em] text-espresso/65 transition-colors group-hover:text-rust">
                        Read <ArrowUpRight className="h-2.5 w-2.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<LibraryBig className="h-5 w-5" />}
              title="The library is empty"
              body="Capture the company site first. Fold reads the page, keeps the evidence, and starts the kit."
              action={
                <button type="button" onClick={() => setAddOpen(true)} className="btn-primary px-4 py-2 text-[12px]">
                  <Plus className="h-3.5 w-3.5" /> Add the first source
                </button>
              }
            />
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-espresso/10 bg-bone/60 px-4 py-3">
        <p className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
          <ExternalLink className="h-3 w-3" /> Sources live on disk in shared/sources
        </p>
        <div className="flex items-center gap-4">
          <CopyButton value={`workspaces/${slug}/shared/sources`} label="Copy path" />
          <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">{totalBytes} entries indexed</span>
        </div>
      </div>

      <AddSourceModal open={addOpen} onClose={() => setAddOpen(false)} />
      <SourceDrawer sourceId={selectedId} onClose={closeSource} onDeleted={() => void refreshSources()} />
    </div>
  );
}
