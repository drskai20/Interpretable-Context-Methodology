import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  FileText,
  Presentation,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import type { Deliverable } from '@fold/core';
import { useApp } from '../context/AppContext';
import { Modal, SectionTitle, Spinner } from '../components/ui';
import { api, previewUrl, rawUrl } from '../lib/api';
import { cx, formatDate, pluralize, timeAgo, truncate } from '../lib/format';

const DECK_BRIEFS = [
  'A general brand deck for a prospective client: the idea, the offer, the proof, the next step.',
  'A 10-slide partner pitch focused on why the category is changing and where this brand fits.',
  'A short investor-style brand story: founder, audience, offer, and what has already moved.',
];

const PROPOSAL_BRIEFS = [
  'A retainer proposal for a new client who needs a clearer brand system and a faster deck pipeline.',
  'A project proposal for a two-week brand sprint with a fixed scope and a clear next step.',
  'A proposal to help an in-house team turn its brand kit into repeatable sales materials.',
];

const GEN_STAGES = [
  'Reading the brand kit',
  'Choosing the arc',
  'Writing in the brand’s voice',
  'Rendering the deck',
  'Saving HTML, markdown, and PPTX',
];

function PreviewModal({
  deliverable,
  onClose,
}: {
  deliverable?: Deliverable;
  onClose: () => void;
}) {
  return (
    <Modal
      open={Boolean(deliverable)}
      onClose={onClose}
      size="wide"
      title={deliverable ? truncate(deliverable.title, 60) : 'Preview'}
      subtitle={
        deliverable
          ? `${deliverable.type} · ${deliverable.slides ? `${deliverable.slides} slides · ` : ''}${formatDate(deliverable.createdAt)}`
          : undefined
      }
      footer={
        deliverable ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
              {deliverable.slides ? 'Arrow keys move through the deck' : 'Print to PDF from the preview'}
            </p>
            <div className="flex flex-wrap gap-2">
              <a href={previewUrl(deliverable.id)} target="_blank" rel="noreferrer" className="btn-outline px-3 py-2 text-[11.5px]">
                <ExternalLink className="h-3.5 w-3.5" /> Open in a tab
              </a>
              {deliverable.pptxPath && (
                <a href={previewUrl(deliverable.id, { pptx: true, download: true })} className="btn-primary px-3 py-2 text-[11.5px]">
                  <Download className="h-3.5 w-3.5" /> Download PPTX
                </a>
              )}
            </div>
          </div>
        ) : undefined
      }
    >
      {deliverable && (
        <div className="overflow-hidden rounded-xl border border-espresso/20 bg-espresso">
          <iframe
            key={deliverable.id}
            src={previewUrl(deliverable.id)}
            title={deliverable.title}
            className={cx('w-full bg-espresso', deliverable.type === 'deck' ? 'h-[64vh]' : 'h-[70vh]')}
            sandbox="allow-scripts allow-same-origin allow-popups allow-downloads"
          />
        </div>
      )}
    </Modal>
  );
}

export function StudioPage() {
  const { slug, brand, deliverables, refreshDeliverables, toast, workspace } = useApp();
  const [type, setType] = useState<'deck' | 'proposal'>('deck');
  const [brief, setBrief] = useState('');
  const [slides, setSlides] = useState(10);
  const [busy, setBusy] = useState(false);
  const [genStage, setGenStage] = useState(0);
  const [selectedId, setSelectedId] = useState<string>();
  const [preview, setPreview] = useState<Deliverable>();

  useEffect(() => {
    if (!selectedId && deliverables[0]) setSelectedId(deliverables[0].id);
    if (selectedId && !deliverables.some((item) => item.id === selectedId)) {
      setSelectedId(deliverables[0]?.id);
    }
  }, [deliverables, selectedId]);

  useEffect(() => {
    if (!busy) return;
    setGenStage(0);
    const timer = window.setInterval(() => {
      setGenStage((current) => (current + 1) % GEN_STAGES.length);
    }, 1600);
    return () => window.clearInterval(timer);
  }, [busy]);

  const selected = useMemo(
    () => deliverables.find((item) => item.id === selectedId) ?? deliverables[0],
    [deliverables, selectedId],
  );

  const generate = async () => {
    if (!slug || busy) return;
    setBusy(true);
    try {
      const chosenBrief =
        brief.trim() ||
        (type === 'deck'
          ? 'A brand deck for a prospective client: the idea, the offer, the proof, and the next step.'
          : 'A proposal for a new client engagement with a clear scope and next step.');
      const result = await api.deliverables.create(slug, {
        type,
        brief: chosenBrief,
        slides: type === 'deck' ? slides : undefined,
      });
      await refreshDeliverables();
      setSelectedId(result.deliverable.id);
      toast({
        tone: 'success',
        title: type === 'deck' ? 'Deck ready' : 'Proposal ready',
        message:
          type === 'deck'
            ? `${result.deliverable.slides ?? slides} slides · HTML, markdown, and an editable PPTX.`
            : 'A branded one-page proposal with print-to-PDF.',
      });
    } catch (error) {
      toast({ tone: 'error', title: 'The studio could not finish', message: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const suggestions = type === 'deck' ? DECK_BRIEFS : PROPOSAL_BRIEFS;
  const gaps = brand?.gaps ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">The studio · HTML + PPTX</p>
          <h1 className="display mt-2 text-[44px] leading-[0.98] tracking-[-0.035em] sm:text-[54px]">
            The work, ready to <em>present</em>.
          </h1>
          <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-espresso/65">
            Pick an audience and a brief. Fold writes from the kit, renders a real presentation, and leaves an editable
            PPTX beside it.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip">{pluralize(deliverables.filter((item) => item.type === 'deck').length, 'deck')}</span>
          <span className="chip">{pluralize(deliverables.filter((item) => item.type === 'proposal').length, 'proposal')}</span>
          <span className="chip">{brand?.meta.completeness ?? 0}% kit</span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        {/* Generator */}
        <div className="card grain flex flex-col overflow-hidden">
          <div className="border-b border-espresso/12 px-5 py-4">
            <div className="flex items-center justify-between">
              <p className="eyebrow">New deliverable</p>
              <Sparkles className="h-4 w-4 text-rust" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-full border border-espresso/15 bg-bone p-1">
              {(['deck', 'proposal'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setType(option)}
                  className={cx(
                    'flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium transition-colors',
                    type === option ? 'bg-espresso text-bone' : 'text-espresso/65 hover:text-espresso',
                  )}
                >
                  {option === 'deck' ? <Presentation className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                  {option === 'deck' ? 'Brand deck' : 'Proposal'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 px-5 py-4">
            <div>
              <label className="label mb-1.5 block" htmlFor="brief">
                The brief
              </label>
              <textarea
                id="brief"
                rows={4}
                value={brief}
                onChange={(event) => setBrief(event.target.value)}
                placeholder={
                  type === 'deck'
                    ? 'Who is it for, and what should they believe by the last slide?'
                    : 'Who is it for, what are you proposing, and what is the next step?'
                }
                className="field resize-y text-[12.5px]"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setBrief(suggestion)}
                    className="rounded-full border border-espresso/12 bg-bone px-2 py-1 text-left text-[9.5px] leading-tight text-espresso/65 transition-colors hover:border-espresso/40 hover:text-espresso"
                  >
                    {truncate(suggestion, 62)}
                  </button>
                ))}
              </div>
            </div>

            {type === 'deck' && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="label" htmlFor="slides">
                    Slides
                  </label>
                  <span className="font-mono text-[10px] text-espresso/70">{slides}</span>
                </div>
                <input
                  id="slides"
                  type="range"
                  min={6}
                  max={14}
                  value={slides}
                  onChange={(event) => setSlides(Number(event.target.value))}
                  className="mt-2 w-full accent-[#B5562A]"
                />
                <div className="flex justify-between font-mono text-[8px] uppercase tracking-[0.1em] text-muted">
                  <span>6 · short</span>
                  <span>14 · full</span>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-espresso/12 bg-bone/60 p-3">
              <p className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-muted">The studio reads</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {[
                  `${brand?.offerings.length ?? 0} offers`,
                  `${brand?.proof.length ?? 0} proof points`,
                  `${brand?.voice.tone.length ?? 0} tone notes`,
                  pluralize(brand?.sources.length ?? 0, 'source'),
                ].map((item) => (
                  <span key={item} className="flex items-center gap-1.5 text-[10.5px] text-espresso/60">
                    <Check className="h-3 w-3 text-teal" /> {item}
                  </span>
                ))}
              </div>
              {gaps.length > 0 && (
                <p className="mt-2.5 flex items-start gap-1.5 border-t border-espresso/10 pt-2.5 text-[10px] leading-snug text-muted">
                  <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0 text-rust" />
                  {gaps.length} open questions. The deck will use what is known and skip what is not — no invented
                  proof.
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={generate}
              disabled={busy}
              className="btn-primary w-full px-4 py-2.5 text-[12.5px]"
            >
              {busy ? <Spinner /> : type === 'deck' ? <Presentation className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
              {busy ? GEN_STAGES[genStage] : type === 'deck' ? 'Build the deck' : 'Draft the proposal'}
            </button>
            {busy && (
              <div className="flex gap-1">
                {GEN_STAGES.map((stage, index) => (
                  <span
                    key={stage}
                    className={cx(
                      'h-0.5 flex-1 rounded-full transition-colors',
                      index <= genStage ? 'bg-rust' : 'bg-espresso/10',
                    )}
                  />
                ))}
              </div>
            )}
            <p className="text-center font-mono text-[8px] uppercase tracking-[0.12em] text-muted">
              Saved to stages/05_deliverables/output
            </p>
          </div>
        </div>

        {/* Preview */}
        <div className="card flex min-h-[420px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-espresso/12 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-espresso text-bone">
                {selected?.type === 'proposal' ? <FileText className="h-3.5 w-3.5" /> : <Presentation className="h-3.5 w-3.5" />}
              </span>
              <div>
                <p className="text-[12px] font-medium">{selected ? truncate(selected.title, 44) : 'No deliverable yet'}</p>
                <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-muted">
                  {selected
                    ? `${selected.type} · ${selected.slides ?? '—'} · ${timeAgo(selected.createdAt)}`
                    : 'The preview will appear here'}
                </p>
              </div>
            </div>
            {selected && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreview(selected)}
                  className="btn-ghost px-2 py-1 text-[10px]"
                >
                  Expand
                </button>
                <a
                  href={previewUrl(selected.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-ghost px-2 py-1 text-[10px]"
                >
                  Open <ExternalLink className="h-2.5 w-2.5" />
                </a>
                {selected.pptxPath && (
                  <a
                    href={previewUrl(selected.id, { pptx: true, download: true })}
                    className="btn-outline px-2 py-1 text-[10px]"
                  >
                    PPTX <Download className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
            )}
          </div>

          {selected ? (
            <div className="relative flex-1 bg-[#12100e]">
              <iframe
                key={selected.id}
                src={previewUrl(selected.id)}
                title={selected.title}
                className="absolute inset-0 h-full w-full"
                sandbox="allow-scripts allow-same-origin allow-popups allow-downloads"
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <div className="grid h-12 w-12 place-items-center rounded-full border border-espresso/20 bg-bone">
                <Presentation className="h-5 w-5 text-rust" />
              </div>
              <p className="mt-4 font-display text-2xl">Nothing on the easel.</p>
              <p className="mt-1 max-w-xs text-[12px] leading-relaxed text-muted">
                Build a deck from the {workspace?.name ?? 'brand'} kit. It will appear here, ready to present.
              </p>
            </div>
          )}
        </div>
      </div>

      <section className="space-y-4">
        <SectionTitle
          kicker="The shelf"
          title="Every deliverable, still editable."
          note="The HTML is the presentation. The PPTX is the handoff. The markdown outline is the reasoning, in plain text."
        />
        {deliverables.length ? (
          <div className="overflow-hidden rounded-2xl border-[1.5px] border-espresso/15 bg-cream">
            {deliverables.map((item) => (
              <div
                key={item.id}
                className={cx(
                  'grid cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-espresso/10 px-4 py-3.5 transition-colors last:border-0 sm:grid-cols-[auto_1.4fr_0.8fr_auto_auto]',
                  selected?.id === item.id ? 'bg-marigold/[0.07]' : 'hover:bg-espresso/[0.02]',
                )}
                onClick={() => setSelectedId(item.id)}
              >
                <span
                  className={cx(
                    'grid h-9 w-9 place-items-center rounded-lg border',
                    item.type === 'deck'
                      ? 'border-rust/25 bg-rust/10 text-rust'
                      : 'border-teal/25 bg-teal/10 text-teal',
                  )}
                >
                  {item.type === 'deck' ? <Presentation className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-medium">{item.title}</p>
                  <p className="truncate font-mono text-[8.5px] uppercase tracking-[0.08em] text-muted">
                    {item.brief ? truncate(item.brief, 90) : item.id}
                  </p>
                </div>
                <div className="hidden font-mono text-[9px] uppercase tracking-[0.1em] text-muted sm:block">
                  {item.slides ? `${item.slides} slides` : 'one page'}
                </div>
                <div className="hidden font-mono text-[9px] uppercase tracking-[0.1em] text-muted sm:block">
                  {formatDate(item.createdAt)}
                </div>
                <div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setPreview(item)}
                    className="rounded-full border border-espresso/20 px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-[0.1em] hover:bg-espresso hover:text-bone"
                  >
                    Preview
                  </button>
                  {item.markdownPath && (
                    <a
                      href={rawUrl(slug, item.markdownPath)}
                      target="_blank"
                      rel="noreferrer"
                      className="grid h-6 w-6 place-items-center rounded-full text-espresso/65 hover:text-espresso"
                      title="Open the outline"
                    >
                      <FileText className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-espresso/20 px-6 py-10 text-center">
            <p className="font-display text-2xl">The shelf is waiting.</p>
            <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-muted">
              Generate a deck above. Fold keeps the presentation, an editable PPTX, and the outline together.
            </p>
            <a href="#brief" className="btn-primary mt-4 px-4 py-2 text-[12px]">
              Write the first brief <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-espresso/10 bg-bone/60 px-4 py-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
          Outputs are real files: .html, .md, .pptx
        </p>
        <Link to="/brand" className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-rust hover:underline">
          Tighten the brand kit <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <PreviewModal deliverable={preview} onClose={() => setPreview(undefined)} />
    </div>
  );
}
