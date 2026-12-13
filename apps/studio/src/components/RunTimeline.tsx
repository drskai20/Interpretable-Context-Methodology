import { ExternalLink, FileText, FolderOpen, Presentation, Square } from 'lucide-react';
import type { LiveRun } from '../context/AppContext';
import { useApp } from '../context/AppContext';
import { rawUrl } from '../lib/api';
import { cx, formatTime, timeAgo, truncate } from '../lib/format';
import { Spinner, StatusDot } from './ui';

const ARTIFACT_ICON: Record<string, typeof FileText> = {
  deck: Presentation,
  proposal: FileText,
  capture: FileText,
  paper: FileText,
  brand: FolderOpen,
  workspace: FolderOpen,
};

export function RunTimeline({ run }: { run: LiveRun | null }) {
  const { stopRun, clearRun, slug } = useApp();

  if (!run) {
    return (
      <div className="rounded-2xl border border-dashed border-espresso/20 bg-cream/40 px-6 py-8">
        <p className="eyebrow">No job running</p>
        <p className="mt-3 max-w-lg font-display text-2xl leading-tight text-espresso/75">
          Give Clerk a job. It will lay out the steps here, move the cursor, and leave every result in the folder.
        </p>
      </div>
    );
  }

  const done = run.steps.filter((step) => step.status === 'done').length;
  const total = run.steps.length;
  const active = run.steps.find((step) => step.status === 'running');

  return (
    <div className="card grain overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-espresso/12 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={cx(
                'h-2 w-2 rounded-full',
                run.running ? 'animate-pulse bg-marigold' : run.error ? 'bg-rust' : 'bg-teal',
              )}
            />
            <p className="eyebrow">
              {run.running ? 'Clerk is working' : run.error ? 'Run stopped' : 'Run complete'}
            </p>
            {run.running && total > 0 && (
              <span className="font-mono text-[10px] text-muted">
                {done}/{total}
              </span>
            )}
          </div>
          <p className="mt-2 max-w-xl font-display text-[22px] leading-snug text-espresso">
            “{truncate(run.command, 160)}”
          </p>
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Started {formatTime(new Date(run.startedAt).toISOString())}
            {run.finishedAt ? ` · finished ${formatTime(new Date(run.finishedAt).toISOString())}` : ''}
            {run.running && active ? ` · ${active.title}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {run.running ? (
            <button type="button" onClick={stopRun} className="btn-outline px-3 py-1.5 text-[11px]">
              <Square className="h-3 w-3" /> Stop
            </button>
          ) : (
            <button type="button" onClick={clearRun} className="btn-ghost px-3 py-1.5 text-[11px]">
              Clear
            </button>
          )}
        </div>
      </header>

      <ol className="divide-y divide-espresso/10">
        {run.steps.length === 0 && run.running && (
          <li className="flex items-center gap-3 px-5 py-4 text-[13px] text-muted sm:px-6">
            <Spinner className="h-4 w-4 text-rust" />
            Reading the workspace and laying out a plan…
          </li>
        )}
        {run.steps.map((step, index) => (
          <li
            key={step.id || `${step.tool}-${index}`}
            className={cx(
              'grid grid-cols-[26px_1fr_auto] items-start gap-3 px-5 py-3.5 transition-colors sm:px-6',
              step.status === 'running' && 'bg-marigold/[0.06]',
            )}
          >
            <span className="mt-0.5 font-mono text-[10px] tabular-nums text-muted">
              {String(index + 1).padStart(2, '0')}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusDot status={step.status} />
                <p className="text-[13.5px] font-medium leading-snug">{step.title}</p>
                <span className="chip px-2 py-0.5 text-[8.5px]">{step.tool.replaceAll('_', ' ')}</span>
              </div>
              {step.detail && step.status !== 'done' && (
                <p className="mt-1 text-[12px] leading-relaxed text-muted">{step.detail}</p>
              )}
              {step.output && (
                <p
                  className={cx(
                    'mt-1 text-[12px] leading-relaxed',
                    step.status === 'error' ? 'text-rust' : 'text-espresso/70',
                  )}
                >
                  {step.output}
                </p>
              )}
            </div>
            <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
              {step.status === 'running' ? 'working' : step.status === 'done' ? 'done' : step.status}
            </span>
          </li>
        ))}
      </ol>

      {(run.summary || run.artifacts.length > 0 || run.error) && (
        <div className="space-y-3 border-t border-espresso/12 bg-bone/50 px-5 py-4 sm:px-6">
          {run.error && <p className="text-[13px] text-rust">{run.error}</p>}
          {run.summary && <p className="text-[13px] leading-relaxed text-espresso/80">{run.summary}</p>}
          {run.artifacts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {run.artifacts.map((artifact, index) => {
                const Icon = ARTIFACT_ICON[artifact.kind] ?? FileText;
                const href = artifact.path ? rawUrl(slug, artifact.path) : artifact.url;
                if (!href) {
                  return (
                    <span key={`${artifact.label}-${index}`} className="chip">
                      <Icon className="h-3 w-3" /> {truncate(artifact.label, 42)}
                    </span>
                  );
                }
                return (
                  <a
                    key={`${artifact.label}-${index}`}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-outline px-3 py-1.5 text-[11px] normal-case tracking-normal"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {truncate(artifact.label, 46)}
                    <ExternalLink className="h-3 w-3 opacity-50" />
                  </a>
                );
              })}
            </div>
          )}
          {!run.running && run.gaps.length > 0 && (
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              {run.gaps.length} open question{run.gaps.length === 1 ? '' : 's'} left for the interview
            </p>
          )}
        </div>
      )}

      {!run.running && run.finishedAt && (
        <p className="border-t border-espresso/10 px-5 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted sm:px-6">
          {timeAgo(new Date(run.finishedAt).toISOString())}
        </p>
      )}
    </div>
  );
}
