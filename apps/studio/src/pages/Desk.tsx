import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ExternalLink,
  FileText,
  FolderTree,
  Globe2,
  LibraryBig,
  Presentation,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { RunRecord } from '@fold/core';
import { useApp } from '../context/AppContext';
import { DeskStage } from '../components/DeskStage';
import { RunTimeline } from '../components/RunTimeline';
import { CompletenessRing, SectionTitle } from '../components/ui';
import { previewUrl, rawUrl } from '../lib/api';
import { cx, formatDate, host, percent, pluralize, timeAgo, truncate } from '../lib/format';

const QUICK_JOBS = [
  'Scrape https://www.blaze.ai and build the brand kit',
  'Make a 10-slide brand deck for a prospective client',
  'Draft a proposal for a retainer client',
  'What still needs an answer in the interview?',
];

const ICONS: Record<string, typeof Globe2> = {
  website: Globe2,
  paper: FileText,
  upload: FileText,
  note: FileText,
  asset: FileText,
};

function LastRunCard({ runs }: { runs: RunRecord[] }) {
  const run = runs[0];
  if (!run) {
    return (
      <div className="flex h-full flex-col justify-between rounded-2xl border border-dashed border-espresso/20 bg-cream/40 p-5">
        <div>
          <p className="eyebrow">History</p>
          <p className="mt-3 font-display text-2xl leading-tight text-espresso/70">
            The first run will appear here, with every step and its output.
          </p>
        </div>
        <p className="mt-6 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Nothing hidden in a chat window.</p>
      </div>
    );
  }
  return (
    <div className="card grain flex h-full flex-col overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-espresso/12 px-5 py-4">
        <div>
          <p className="eyebrow">Last run</p>
          <p className="mt-2 text-[13px] font-medium leading-snug">“{truncate(run.command, 110)}”</p>
        </div>
        <span
          className={cx(
            'chip shrink-0',
            run.status === 'error' ? 'border-rust/30 text-rust' : 'border-teal/30 text-teal',
          )}
        >
          {run.status}
        </span>
      </div>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-hidden px-5 py-4">
        {run.steps.slice(0, 4).map((step, index) => (
          <div key={step.id} className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-espresso/20">
              {step.status === 'done' ? (
                <Check className="h-2.5 w-2.5 text-teal" />
              ) : (
                <span className="font-mono text-[7px] text-muted">{index + 1}</span>
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-medium">{step.title}</p>
              {step.output && <p className="truncate text-[11px] text-muted">{step.output}</p>}
            </div>
          </div>
        ))}
        {run.steps.length > 4 && (
          <p className="pl-6 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
            + {run.steps.length - 4} more steps
          </p>
        )}
      </div>
      <div className="border-t border-espresso/10 bg-bone/60 px-5 py-3">
        <p className="text-[11.5px] leading-relaxed text-espresso/70">{run.summary}</p>
        <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
          {timeAgo(run.createdAt)} · {run.steps.length} steps
        </p>
      </div>
    </div>
  );
}

export function DeskPage() {
  const {
    brand,
    workspace,
    slug,
    run,
    startRun,
    runs,
    sources,
    deliverables,
    stages,
    health,
  } = useApp();
  const navigate = useNavigate();
  const [command, setCommand] = useState('');

  const today = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    [],
  );

  const latest = deliverables[0];
  const completeness = brand?.meta.completeness ?? workspace?.completeness ?? 0;
  const gaps = brand?.gaps ?? [];
  const sourcesByKind = sources.reduce<Record<string, number>>((acc, source) => {
    acc[source.kind] = (acc[source.kind] ?? 0) + 1;
    return acc;
  }, {});

  const submit = () => {
    if (!command.trim() || run?.running) return;
    void startRun(command.trim());
    setCommand('');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <section className="grid items-start gap-6 lg:grid-cols-[1.08fr_0.92fr]">
        <div className="animate-fade-up">
          <div className="flex flex-wrap items-center gap-2">
            <p className="eyebrow">The desk · {today}</p>
            <span className="chip">
              <span className={cx('h-1.5 w-1.5 rounded-full', health?.ok ? 'bg-teal' : 'bg-rust')} />
              {health?.model.configured ? `${health.model.provider} connected` : 'local router'}
            </span>
          </div>
          <h1 className="display mt-4 max-w-xl text-[44px] leading-[0.98] tracking-[-0.035em] sm:text-[58px]">
            Tell Clerk what to <em>handle</em>.
          </h1>
          <p className="mt-4 max-w-lg text-[14.5px] leading-relaxed text-espresso/65">
            Plain language in. Numbered folders, an editable brand kit, and a deck out. Every step stays visible, and
            every file stays yours.
          </p>

          <div className="mt-7 rounded-2xl border-[1.5px] border-espresso bg-cream shadow-offset transition-shadow focus-within:shadow-offsetXl">
            <div className="flex items-center justify-between border-b border-espresso/10 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-marigold text-espresso">
                  <Sparkles className="h-2.5 w-2.5" />
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">New job</span>
              </div>
              <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-muted">
                {workspace?.name ?? slug}
              </span>
            </div>
            <textarea
              value={command}
              onChange={(event) => setCommand(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  submit();
                }
              }}
              rows={3}
              placeholder="e.g. Scrape https://www.blaze.ai, build the brand kit, then make a 10-slide deck."
              className="w-full resize-none border-0 bg-transparent px-4 py-4 text-[15.5px] leading-relaxed text-espresso placeholder:text-espresso/60 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-espresso/10 px-4 py-3">
              <p className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                <span className="kbd">⌘</span>
                <span className="kbd">↵</span>
                to run
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/brand?interview=1')}
                  className="btn-ghost hidden px-2 py-1.5 text-[11px] sm:inline-flex"
                >
                  Answer gaps first
                </button>
                <button
                  type="button"
                  onClick={submit}
                  disabled={!command.trim() || run?.running}
                  className="btn-primary px-4 py-2"
                >
                  {run?.running ? (
                    <>
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-marigold" /> Working
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-3.5 w-3.5" /> Run the job
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {QUICK_JOBS.map((job) => (
              <button
                key={job}
                type="button"
                onClick={() => setCommand(job)}
                className="rounded-full border border-espresso/15 bg-bone/60 px-3 py-1.5 text-left text-[10.5px] leading-tight text-espresso/60 transition-colors hover:border-espresso/40 hover:text-espresso"
              >
                {job}
              </button>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
            <span className="flex items-center gap-1.5">
              <FolderTree className="h-3 w-3 text-rust" /> {stages.length} stages
            </span>
            <span className="flex items-center gap-1.5">
              <LibraryBig className="h-3 w-3 text-teal" /> {pluralize(sources.length, 'source')}
            </span>
            <span className="flex items-center gap-1.5">
              <Presentation className="h-3 w-3 text-rust" /> {pluralize(deliverables.length, 'deliverable')}
            </span>
          </div>
        </div>

        <div className="animate-fade-up lg:pt-3">
          <DeskStage run={run} brand={brand} workspace={workspace} />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.45fr_0.55fr]">
        <div className="min-w-0">
          {run ? <RunTimeline run={run} /> : <LastRunCard runs={runs} />}
        </div>

        <div className="card-ink grain relative flex flex-col overflow-hidden p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-bone/45">Brand pulse</p>
              <h2 className="display mt-2 text-[26px] leading-none">{brand?.name ?? 'Brand kit'}</h2>
              <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-bone/40">
                {brand?.industry || 'A kit, not a mood board'}
              </p>
            </div>
            <CompletenessRing value={completeness} size={62} stroke={5} className="text-marigold" />
          </div>

          <div className="mt-5 flex flex-wrap gap-1">
            {(brand?.visual.colors ?? []).slice(0, 6).map((color) => (
              <span
                key={`${color.hex}-${color.role}`}
                className="h-4 w-4 rounded-full border border-bone/30"
                style={{ backgroundColor: color.hex }}
                title={`${color.name} ${color.hex}`}
              />
            ))}
            {(brand?.visual.colors ?? []).length === 0 && (
              <span className="font-mono text-[9px] text-bone/40">No palette captured yet.</span>
            )}
          </div>

          <div className="mt-5 min-h-0 flex-1">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-bone/40">
              {gaps.length ? `${gaps.length} open questions` : 'Nothing open'}
            </p>
            <ul className="mt-2 space-y-2">
              {gaps.slice(0, 4).map((gap) => (
                <li key={gap} className="flex items-start gap-2 text-[11.5px] leading-snug text-bone/75">
                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-marigold" />
                  {gap}
                </li>
              ))}
              {gaps.length === 0 && (
                <li className="flex items-start gap-2 text-[11.5px] leading-snug text-bone/70">
                  <Check className="mt-0.5 h-3 w-3 text-marigold" /> The kit is complete enough to make deliverables.
                </li>
              )}
            </ul>
          </div>

          <Link
            to="/brand?interview=1"
            className="mt-5 flex items-center justify-between gap-2 rounded-full border border-bone/25 bg-bone/10 px-3 py-2 text-[11px] font-medium transition-colors hover:bg-bone/20"
          >
            {gaps.length ? 'Finish the interview' : 'Review the kit'}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="card flex flex-col p-5">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Latest deliverable</p>
            <Presentation className="h-4 w-4 text-rust" />
          </div>
          {latest ? (
            <>
              <div className="mt-3 overflow-hidden rounded-xl border border-espresso/20 bg-bone">
                <div className="flex h-24 flex-col justify-between p-3">
                  <div className="flex items-center justify-between font-mono text-[7px] uppercase tracking-[0.1em] text-espresso/65">
                    <span>{brand?.name}</span>
                    <span>{latest.slides ? `${latest.slides} slides` : 'proposal'}</span>
                  </div>
                  <p className="max-w-[90%] font-display text-[22px] leading-none tracking-[-0.03em]">
                    {truncate(latest.title, 40)}
                  </p>
                  <div className="flex gap-1">
                    {(brand?.visual.colors ?? []).slice(0, 4).map((color) => (
                      <span key={color.hex} className="h-1.5 w-4 rounded-full" style={{ backgroundColor: color.hex }} />
                    ))}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                {latest.type === 'deck' ? `${latest.slides ?? 0} slides` : 'A one-page proposal'} · built {timeAgo(latest.createdAt)}
              </p>
              <div className="mt-auto flex items-center gap-2 pt-4">
                <Link to="/studio" className="btn-primary px-3 py-1.5 text-[11px]">
                  Open studio <ArrowRight className="h-3 w-3" />
                </Link>
                <a
                  href={previewUrl(latest.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-ghost px-2 py-1.5 text-[11px]"
                >
                  Preview <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </>
          ) : (
            <>
              <p className="mt-3 font-display text-xl leading-tight">Nothing built yet.</p>
              <p className="mt-2 text-[12px] leading-relaxed text-muted">
                The kit is the factory. A ten-slide deck is the first product.
              </p>
              <Link to="/studio" className="btn-outline mt-auto w-fit px-3 py-1.5 text-[11px]">
                Make a deck
              </Link>
            </>
          )}
        </div>

        <div className="card flex flex-col p-5">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Library</p>
            <LibraryBig className="h-4 w-4 text-teal" />
          </div>
          <p className="mt-3 font-display text-[34px] leading-none tracking-[-0.03em]">{sources.length}</p>
          <p className="mt-1 text-[11.5px] text-muted">
            {Object.entries(sourcesByKind)
              .map(([kind, count]) => `${count} ${kind}${count === 1 ? '' : 's'}`)
              .join(' · ') || 'No sources captured'}
          </p>
          <div className="mt-4 space-y-2">
            {sources.slice(0, 3).map((source) => {
              const Icon = ICONS[source.kind] ?? FileText;
              return (
                <Link
                  key={source.id}
                  to={`/library?source=${source.id}`}
                  className="flex items-center gap-2.5 rounded-lg border border-espresso/10 bg-bone/60 px-2.5 py-2 transition-colors hover:border-espresso/30"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-rust" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-medium">{source.title}</span>
                    <span className="block font-mono text-[8px] uppercase tracking-[0.1em] text-muted">
                      {source.url ? host(source.url) : source.kind} · {timeAgo(source.capturedAt)}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
          <div className="mt-auto flex items-center gap-2 pt-4">
            <Link to="/library" className="btn-soft px-3 py-1.5 text-[11px]">
              Open library <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <div className="card flex flex-col p-5">
          <div className="flex items-center justify-between">
            <p className="eyebrow">The folder</p>
            <FolderTree className="h-4 w-4 text-rust" />
          </div>
          <p className="mt-3 font-display text-xl leading-tight">The method is the architecture.</p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            Numbered stages, markdown contracts, plain files. Open it in Finder or GitHub — it still makes sense.
          </p>
          <div className="mt-4 space-y-1.5">
            {stages.map((stage) => (
              <div key={stage.id} className="flex items-center gap-2">
                <span className="font-mono text-[8px] text-muted">{stage.number}</span>
                <span className="flex-1 truncate text-[10.5px]">{stage.name}</span>
                <span
                  className={cx(
                    'h-1.5 w-1.5 rounded-full',
                    stage.outputFiles.length ? 'bg-teal' : 'bg-espresso/15',
                  )}
                />
              </div>
            ))}
          </div>
          <div className="mt-auto flex items-center gap-2 pt-4">
            <Link to="/method" className="btn-soft px-3 py-1.5 text-[11px]">
              Inspect the workspace <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </section>

      {runs.length > 1 && (
        <section>
          <SectionTitle
            kicker="History"
            title="Work, in the order it happened."
            note="Runs are saved as readable records, not a disappearing chat log."
          />
          <div className="mt-4 overflow-hidden rounded-2xl border-[1.5px] border-espresso/15 bg-cream/50">
            {runs.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-espresso/10 px-4 py-3 last:border-0"
              >
                <span
                  className={cx(
                    'h-1.5 w-1.5 shrink-0 rounded-full',
                    item.status === 'error' ? 'bg-rust' : 'bg-teal',
                  )}
                />
                <p className="min-w-0 flex-1 truncate text-[12px]">{item.command}</p>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                  {item.steps.length} steps
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                  {timeAgo(item.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-espresso/10 bg-bone/50 px-4 py-3">
        <p className="flex items-center gap-2 text-[11px] text-muted">
          <Globe2 className="h-3.5 w-3.5 text-teal" />
          Captures fetch only public pages you name. Nothing is trained on your workspace.
        </p>
        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
          {formatDate(new Date().toISOString())} · {percent(completeness)}% kit
        </p>
      </div>
    </div>
  );
}
