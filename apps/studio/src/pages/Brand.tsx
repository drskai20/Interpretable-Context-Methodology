import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  Asterisk,
  Check,
  Download,
  ExternalLink,
  PencilLine,
  Plus,
  Quote,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { designSystemCss } from '@fold/core';
import { useApp } from '../context/AppContext';
import { InterviewWizard } from '../components/InterviewWizard';
import { CompletenessRing, CopyButton, EmptyState, Modal, SectionTitle, Spinner } from '../components/ui';
import { exportUrl } from '../lib/api';
import { cx, host, percent, pluralize } from '../lib/format';

function KitEditor({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { brand, saveBrandJson, toast } = useApp();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && brand) {
      setDraft(JSON.stringify(brand, null, 2));
      setError(undefined);
    }
  }, [open, brand]);

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      const parsed = JSON.parse(draft);
      if (!parsed.name) throw new Error('The brand kit needs a name.');
      await saveBrandJson(parsed);
      onClose();
    } catch (err) {
      setError((err as Error).message);
      toast({ tone: 'error', title: 'The JSON did not save', message: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        <span>
          Edit the <em className="italic text-rust">kit</em>
        </span>
      }
      subtitle="This is the same brand.json the agent reads. Edit any field; completeness and gaps recompute on save."
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
            stages/04_brand_kit/output/brand.json
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-ghost px-3 py-2 text-[12px]">
              Cancel
            </button>
            <button type="button" onClick={save} disabled={saving} className="btn-primary px-4 py-2 text-[12px]">
              {saving ? <Spinner /> : <Check className="h-3.5 w-3.5" />} Save kit
            </button>
          </div>
        </div>
      }
    >
      {error && (
        <div className="mb-3 rounded-lg border border-rust/30 bg-rust/5 px-3 py-2 font-mono text-[11px] text-rust">
          {error}
        </div>
      )}
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        spellCheck={false}
        className="field-mono h-[52vh] resize-none bg-espresso text-bone/90 focus:ring-marigold/30"
      />
    </Modal>
  );
}

function ColorCard({ color }: { color: { name: string; hex: string; role: string; source?: string } }) {
  return (
    <div className="group overflow-hidden rounded-xl border-[1.5px] border-espresso/20 bg-cream transition-all hover:-translate-y-0.5 hover:shadow-offset-sm">
      <div className="relative h-20 border-b border-espresso/15" style={{ backgroundColor: color.hex }}>
        <span className="absolute right-2 top-2 rounded-full border border-espresso/20 bg-cream/80 px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-espresso/70 backdrop-blur">
          {color.role}
        </span>
      </div>
      <div className="flex items-start justify-between gap-2 px-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-medium">{color.name}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.08em] text-muted">{color.hex}</p>
        </div>
        <CopyButton value={color.hex} label="Copy hex" compact />
      </div>
    </div>
  );
}

export function BrandPage() {
  const { brand, workspace, slug, refreshAll, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  useEffect(() => {
    if (params.get('interview') === '1') {
      setInterviewOpen(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const css = useMemo(() => (brand ? designSystemCss(brand) : ''), [brand]);

  if (!brand) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 py-8">
        <div className="skeleton h-8 w-40" />
        <div className="skeleton h-52 w-full" />
        <div className="skeleton h-40 w-full" />
      </div>
    );
  }

  const completeness = brand.meta.completeness;
  const gaps = brand.gaps;
  const colors = brand.visual.colors;
  const fonts = brand.visual.fonts;

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      {/* Masthead */}
      <section className="card-ink grain relative overflow-hidden">
        <div className="absolute -right-10 -top-16 font-display text-[240px] leading-none text-bone/[0.04]" aria-hidden="true">
          ✳
        </div>
        <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-marigold">Brand kit · layer 4</p>
              {brand.website && (
                <a
                  href={brand.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-bone/45 hover:text-bone"
                >
                  {host(brand.website)} <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
            <h1 className="display mt-3 text-[52px] leading-[0.92] tracking-[-0.04em] sm:text-[68px]">
              {brand.name}
              <span className="text-marigold">.</span>
            </h1>
            <p className="mt-3 max-w-xl font-display text-[22px] italic leading-snug text-bone/65 sm:text-[26px]">
              {brand.tagline || brand.oneLiner || 'A brand waiting for its first real sentence.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.12em] text-bone/45">
              {brand.industry && <span>{brand.industry}</span>}
              {brand.stage && <span>{brand.stage}</span>}
              {brand.location && <span>{brand.location}</span>}
              {brand.founded && <span>Since {brand.founded}</span>}
              <span className="flex items-center gap-1.5">
                <span className={cx('h-1.5 w-1.5 rounded-full', gaps.length ? 'bg-marigold' : 'bg-[#74A98A]')} />
                {gaps.length ? `${gaps.length} open questions` : 'Complete'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-5 lg:flex-col lg:items-end lg:justify-between">
            <div className="flex items-center gap-3">
              <CompletenessRing value={completeness} size={78} stroke={6} className="text-marigold" />
              <div>
                <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-bone/40">Source of truth</p>
                <p className="mt-1 max-w-[150px] text-[10.5px] leading-snug text-bone/60">
                  brand.json · editable, portable, read by every deliverable.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setInterviewOpen(true)} className="btn-accent px-3.5 py-2 text-[11.5px]">
                <Sparkles className="h-3.5 w-3.5" /> {gaps.length ? 'Finish interview' : 'Revisit interview'}
              </button>
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="btn border-bone/30 bg-bone/10 px-3 py-2 text-[11.5px] text-bone hover:bg-bone/20"
              >
                <PencilLine className="h-3.5 w-3.5" /> Edit JSON
              </button>
              <a
                href={exportUrl(slug)}
                className="btn border-bone/30 bg-transparent px-3 py-2 text-[11.5px] text-bone hover:bg-bone/10"
              >
                <Download className="h-3.5 w-3.5" /> Export
              </a>
            </div>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-bone/12 px-6 py-3 font-mono text-[8.5px] uppercase tracking-[0.12em] text-bone/60 sm:px-8">
          <span>{colors.length} colors</span>
          <span>{fonts.length} typefaces</span>
          <span>{brand.offerings.length} offers</span>
          <span>{brand.proof.length} proof points</span>
          <span>{pluralize(brand.sources.length, 'source')}</span>
          <span className="ml-auto normal-case tracking-normal text-bone/25">{workspace?.description}</span>
        </div>
      </section>

      {/* Gaps */}
      {gaps.length > 0 && (
        <section className="flex flex-col gap-4 rounded-2xl border-[1.5px] border-rust/30 bg-rust/[0.04] p-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rust/30 text-rust">
              <TriangleAlert className="h-4 w-4" />
            </span>
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-rust">Open questions</p>
              <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-espresso/75">
                These are the gaps Fold refuses to paper over. Answer them once; every deck and proposal gets sharper.
              </p>
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {gaps.slice(0, 6).map((gap) => (
                  <li key={gap} className="flex items-start gap-2 text-[12px] leading-snug text-espresso/65">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rust" />
                    {gap}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <button type="button" onClick={() => setInterviewOpen(true)} className="btn-primary shrink-0 px-4 py-2 text-[11.5px]">
            Answer them <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Section nav */}
      <nav className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-espresso/12 pb-3">
        {[
          ['overview', 'Positioning'],
          ['palette', 'Palette'],
          ['type', 'Typography'],
          ['voice', 'Voice'],
          ['offer', 'Offer & proof'],
          ['interview', 'Interview'],
        ].map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="shrink-0 rounded-full border border-espresso/15 bg-bone px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-espresso/65 transition-colors hover:border-espresso/40 hover:text-espresso"
          >
            {label}
          </a>
        ))}
      </nav>

      {/* Overview */}
      <section id="overview" className="scroll-mt-24 space-y-5">
        <SectionTitle
          kicker="01 · The idea"
          title={
            <>
              What this brand <em>means</em>.
            </>
          }
          action={<CopyButton value={brand.oneLiner || brand.tagline} label="Copy one-liner" />}
        />

        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="card relative overflow-hidden p-6 sm:p-7">
            <Quote className="absolute right-5 top-5 h-8 w-8 text-marigold/40" />
            <p className="text-[44px] font-display leading-[0.4] text-marigold">“</p>
            <p className="mt-3 max-w-2xl font-display text-[30px] leading-[1.12] tracking-[-0.02em] sm:text-[36px]">
              {brand.oneLiner || 'Add the one sentence a stranger would repeat.'}
            </p>
            <div className="mt-6 border-t border-espresso/12 pt-4">
              <p className="eyebrow mb-2">Mission</p>
              <p className="max-w-2xl text-[13.5px] leading-relaxed text-espresso/70">
                {brand.mission || 'The mission is still open. Add it in the interview or edit the kit directly.'}
              </p>
            </div>
          </div>

          <div className="card p-6">
            <p className="eyebrow">The person it serves</p>
            {brand.audience.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {brand.audience.map((audience) => (
                  <span key={audience} className="rounded-full border border-espresso/20 bg-bone px-2.5 py-1 text-[11.5px]">
                    {audience}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-muted">No audience captured yet.</p>
            )}

            {brand.customerLanguage.length > 0 && (
              <div className="mt-5 border-t border-espresso/12 pt-4">
                <p className="eyebrow mb-2">Customer language</p>
                <div className="space-y-2">
                  {brand.customerLanguage.slice(0, 3).map((quote) => (
                    <p key={quote} className="border-l-2 border-teal/40 pl-3 text-[12px] italic leading-relaxed text-espresso/65">
                      “{quote}”
                    </p>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 border-t border-espresso/12 pt-4">
              <p className="eyebrow mb-2">Founder story</p>
              <p className="text-[12.5px] leading-relaxed text-espresso/70">
                {brand.founderStory || 'Still open. This is the part a deck audience remembers.'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {brand.values.length > 0 ? (
            brand.values.slice(0, 4).map((value, index) => (
              <div key={value} className="card p-4">
                <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-rust">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className="mt-3 font-display text-[20px] leading-tight">{value}</p>
              </div>
            ))
          ) : (
            <div className="card-flat col-span-full p-5 text-[13px] text-muted">No values captured yet.</div>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="card p-6">
            <p className="eyebrow">Why anyone picks it</p>
            <ol className="mt-4 space-y-3">
              {brand.valueProps.length ? (
                brand.valueProps.map((prop, index) => (
                  <li key={prop} className="grid grid-cols-[22px_1fr] gap-2.5 border-t border-espresso/10 pt-3 first:border-0 first:pt-0">
                    <span className="font-mono text-[9px] text-rust">{String(index + 1).padStart(2, '0')}</span>
                    <span className="text-[13px] leading-relaxed text-espresso/75">{prop}</span>
                  </li>
                ))
              ) : (
                <li className="text-[13px] text-muted">No differentiators captured.</li>
              )}
            </ol>
          </div>

          <div className="card p-6">
            <p className="eyebrow">Objections, answered</p>
            <div className="mt-3 divide-y divide-espresso/10">
              {brand.objections.length ? (
                brand.objections.map((objection) => (
                  <details key={objection.objection} className="group py-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[12.5px] font-medium">
                      {objection.objection}
                      <Plus className="h-3.5 w-3.5 shrink-0 text-muted transition-transform group-open:rotate-45" />
                    </summary>
                    <p className="mt-2 text-[12px] leading-relaxed text-muted">{objection.response || 'No answer captured.'}</p>
                  </details>
                ))
              ) : (
                <p className="py-2 text-[13px] text-muted">No objections recorded yet.</p>
              )}
            </div>
            {brand.competitors.length > 0 && (
              <div className="mt-5 border-t border-espresso/12 pt-4">
                <p className="eyebrow mb-2">Compared to</p>
                <div className="flex flex-wrap gap-1.5">
                  {brand.competitors.map((competitor) => (
                    <span key={competitor} className="chip">
                      {competitor}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Palette */}
      <section id="palette" className="scroll-mt-24 space-y-5">
        <SectionTitle
          kicker="02 · Colour"
          title={
            <>
              A palette with <em>jobs</em>.
            </>
          }
          note="Roles, not hex soup. Paper and ink carry the page; one accent does the pointing; the signal is used sparingly."
          action={<CopyButton value={css} label="Copy CSS tokens" />}
        />
        {colors.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {colors.map((color) => (
              <ColorCard key={`${color.hex}-${color.role}`} color={color} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Asterisk className="h-5 w-5" />}
            title="No colours captured yet"
            body="Capture a website in the library, or add colours directly to brand.json."
            action={
              <Link to="/library" className="btn-outline px-3 py-1.5 text-[11px]">
                Open library
              </Link>
            }
          />
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Design tokens</p>
              <CopyButton value={css} label="Copy CSS" />
            </div>
            <pre className="scroll-thin mt-3 max-h-64 overflow-auto rounded-xl bg-espresso p-4 font-mono text-[10.5px] leading-relaxed text-bone/80">
              <code>{css}</code>
            </pre>
          </div>
          <div className="card p-5">
            <p className="eyebrow">Visual notes</p>
            <p className="mt-3 text-[13px] leading-relaxed text-espresso/70">
              {brand.visual.notes || 'No visual notes captured yet.'}
            </p>
            <div className="mt-5 border-t border-espresso/12 pt-4">
              <p className="eyebrow mb-2">Guardrails</p>
              {brand.visual.guardrails.length ? (
                <ul className="space-y-1.5">
                  {brand.visual.guardrails.map((guardrail) => (
                    <li key={guardrail} className="flex items-start gap-2 text-[12px] text-espresso/65">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rust" />
                      {guardrail}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[12px] text-muted">No guardrails yet. Add what the brand should never look like.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Type */}
      <section id="type" className="scroll-mt-24 space-y-5">
        <SectionTitle
          kicker="03 · Type"
          title={
            <>
              Two voices, set in <em>type</em>.
            </>
          }
          note="The display face carries the idea. The body face does the reading. Mono is for evidence and labels."
        />
        <div className="grid gap-4 lg:grid-cols-3">
          {(fonts.length ? fonts : []).map((font) => (
            <div key={font.role} className="card overflow-hidden">
              <div className="flex items-start justify-between border-b border-espresso/12 px-5 py-3">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-rust">{font.role}</p>
                  <p className="mt-0.5 text-[12.5px] font-medium">{font.name}</p>
                </div>
                <CopyButton value={font.stack} label="Copy stack" compact />
              </div>
              <div className="px-5 py-5" style={{ fontFamily: font.stack }}>
                <p className={cx('leading-none tracking-[-0.03em]', font.role === 'display' ? 'text-[68px]' : 'text-[54px]')}>
                  Aa
                </p>
                <p className="mt-4 text-[14px] leading-snug text-espresso/70">
                  {font.role === 'display'
                    ? 'The quick brown fox jumps over the lazy dog.'
                    : font.role === 'mono'
                      ? 'const kit = read("brand.json");'
                      : 'A clear sentence is a kindness. Say the thing, then stop.'}
                </p>
              </div>
              <div className="border-t border-espresso/10 px-5 py-2.5">
                <p className="truncate font-mono text-[9px] text-muted">{font.stack}</p>
              </div>
            </div>
          ))}
          {fonts.length === 0 && (
            <div className="card-flat col-span-full p-6 text-[13px] text-muted">
              No type captured yet. Fold will use its open fallbacks — Instrument Serif, Inter Tight, and JetBrains Mono.
            </div>
          )}
        </div>
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
          Live sites often license their type. Fold names the source face and renders with an open stand-in.
        </p>
      </section>

      {/* Voice */}
      <section id="voice" className="scroll-mt-24 space-y-5">
        <SectionTitle
          kicker="04 · Voice"
          title={
            <>
              Say it like a <em>person</em>.
            </>
          }
          action={<CopyButton value={brand.voice.sample} label="Copy sample" />}
        />
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="card p-6">
            <p className="eyebrow">Tone</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {brand.voice.tone.length ? (
                brand.voice.tone.map((tone) => (
                  <span key={tone} className="chip border-teal/30 bg-teal/5 text-teal">
                    {tone}
                  </span>
                ))
              ) : (
                <span className="text-[12px] text-muted">No tone captured.</span>
              )}
            </div>
            <p className="mb-2 mt-6 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">Sample</p>
            <blockquote className="border-l-2 border-marigold pl-4 font-display text-[22px] italic leading-snug text-espresso/80">
              {brand.voice.sample || 'Add a sample of the voice you love.'}
            </blockquote>
            {brand.voice.lexicon.length > 0 && (
              <div className="mt-5 border-t border-espresso/12 pt-4">
                <p className="eyebrow mb-2">Lexicon</p>
                <div className="flex flex-wrap gap-1.5">
                  {brand.voice.lexicon.map((word) => (
                    <span key={word} className="chip">
                      {word}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="card p-5">
              <p className="eyebrow text-teal">Do</p>
              <ul className="mt-3 space-y-2">
                {brand.voice.do.length ? (
                  brand.voice.do.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[12.5px] leading-relaxed">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" /> {item}
                    </li>
                  ))
                ) : (
                  <li className="text-[12.5px] text-muted">No rules captured.</li>
                )}
              </ul>
            </div>
            <div className="card p-5">
              <p className="eyebrow text-rust">Don’t</p>
              <ul className="mt-3 space-y-2">
                {brand.voice.dont.length ? (
                  brand.voice.dont.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[12.5px] leading-relaxed">
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-rust" /> {item}
                    </li>
                  ))
                ) : (
                  <li className="text-[12.5px] text-muted">No guardrails captured.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Offer & proof */}
      <section id="offer" className="scroll-mt-24 space-y-5">
        <SectionTitle
          kicker="05 · Offer"
          title={
            <>
              What someone can <em>start</em> today.
            </>
          }
        />
        <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="card overflow-hidden">
            {brand.offerings.length ? (
              brand.offerings.map((offer, index) => (
                <div key={`${offer.name}-${index}`} className="grid grid-cols-[1fr_auto] gap-3 border-b border-espresso/10 px-5 py-4 last:border-0">
                  <div>
                    <p className="font-display text-[22px] leading-none">{offer.name}</p>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{offer.description}</p>
                  </div>
                  {offer.price && (
                    <span className="self-start rounded-full border border-espresso/20 bg-bone px-2.5 py-1 font-mono text-[10px]">
                      {offer.price}
                    </span>
                  )}
                </div>
              ))
            ) : (
              <div className="p-5 text-[13px] text-muted">No offers captured yet.</div>
            )}
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {brand.proof.length ? (
                brand.proof.slice(0, 4).map((proof, index) => (
                  <div key={`${proof.value}-${index}`} className="card-flat p-4">
                    <p className="font-display text-[34px] leading-none tracking-[-0.03em] text-rust">{proof.value}</p>
                    <p className="mt-2 text-[11px] leading-snug text-espresso/65">{proof.label}</p>
                    {proof.source && (
                      <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.1em] text-muted">{proof.source}</p>
                    )}
                  </div>
                ))
              ) : (
                <div className="col-span-2 rounded-2xl border border-dashed border-espresso/20 p-5 text-[12px] text-muted">
                  No proof points yet. Fold will not invent a number for a slide.
                </div>
              )}
            </div>
            <div className="card p-5">
              <p className="eyebrow">Next step</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {brand.ctas.length ? (
                  brand.ctas.map((cta, index) => (
                    <span
                      key={cta}
                      className={cx(
                        'rounded-full border px-3 py-1.5 text-[11.5px]',
                        index === 0 ? 'border-espresso bg-espresso text-bone' : 'border-espresso/20 text-espresso/70',
                      )}
                    >
                      {cta}
                    </span>
                  ))
                ) : (
                  <span className="text-[12px] text-muted">No call to action captured.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interview */}
      <section id="interview" className="scroll-mt-24">
        <div className="grid overflow-hidden rounded-2xl border-[1.5px] border-espresso/80 bg-sand/60 md:grid-cols-[1fr_auto]">
          <div className="p-6 sm:p-8">
            <p className="eyebrow">06 · Human in the loop</p>
            <h2 className="display mt-2 max-w-xl text-[34px] leading-[1.02] sm:text-[42px]">
              The folder can start from a website. The founder <em>finishes</em> it.
            </h2>
            <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-espresso/65">
              Fold captures what is public, then asks only for what a stranger cannot know: the founder story, the
              customer’s actual words, the objections, the guardrails. Answers become part of the kit, not a chat log.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => setInterviewOpen(true)} className="btn-primary px-4 py-2 text-[12px]">
                <Sparkles className="h-3.5 w-3.5" /> {gaps.length ? 'Answer the open questions' : 'Review the interview'}
              </button>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                {percent(completeness)}% complete · {gaps.length} open
              </span>
            </div>
          </div>
          <div className="flex items-center justify-center border-t border-espresso/15 bg-bone/50 p-6 md:border-l md:border-t-0">
            <div className="text-center">
              <CompletenessRing value={completeness} size={110} stroke={7} className="text-rust" />
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">The kit, measured</p>
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-espresso/10 bg-bone/60 px-4 py-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
          Every edit lands in stages/04_brand_kit/output/brand.json
        </p>
        <Link to="/method" className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-rust hover:underline">
          See the folder <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>

      <InterviewWizard
        open={interviewOpen}
        onClose={() => setInterviewOpen(false)}
        onSaved={async () => {
          await refreshAll();
          toast({ tone: 'success', title: 'The kit moved forward', message: 'Completeness and gaps are updated.' });
        }}
      />
      <KitEditor open={editorOpen} onClose={() => setEditorOpen(false)} />
    </div>
  );
}
