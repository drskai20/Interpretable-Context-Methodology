import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  FileText,
  Folder,
  FolderTree,
  Layers,
  Play,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type { WorkspaceFile } from '@fold/core';
import { useApp } from '../context/AppContext';
import { api, exportUrl, type Citation, type ContextBundle } from '../lib/api';
import { CopyButton, Modal, SectionTitle, Spinner } from '../components/ui';
import { cx, formatDate, host } from '../lib/format';

const LAYERS = [
  {
    layer: 0,
    name: 'Identity',
    file: 'AGENT.md',
    question: 'Where am I?',
    body: 'The global role. Clerk is a brand-workspace agent with a visible cursor, not an invisible autopilot.',
  },
  {
    layer: 1,
    name: 'Routing',
    file: 'CONTEXT.md',
    question: 'Where do I go?',
    body: 'The workspace map. Which stage is called for which job, and what each stage is allowed to touch.',
  },
  {
    layer: 2,
    name: 'The contract',
    file: 'stages/*/CONTEXT.md',
    question: 'What do I do?',
    body: 'One stage, one job. Inputs, rules, outputs, and a review gate written in markdown.',
  },
  {
    layer: 3,
    name: 'The factory',
    file: '_config/ · references/',
    question: 'What rules apply?',
    body: 'Voice, design system, extraction rules, deck templates. Stable constraints the model reads before it writes.',
  },
  {
    layer: 4,
    name: 'The product',
    file: 'stages/*/output/',
    question: 'What am I working with?',
    body: 'Per-run artifacts: captures, synthesis, brand.json, decks, proposals. Every one is editable.',
  },
];

const STAGE_ACTIONS: Record<string, { label: string; kind: 'run' | 'link'; to?: string }> = {
  '01_brand_discovery': { label: 'Write the brief', kind: 'run' },
  '02_source_capture': { label: 'Add a source', kind: 'link', to: '/library' },
  '03_knowledge_synthesis': { label: 'Synthesize', kind: 'run' },
  '04_brand_kit': { label: 'Assemble the kit', kind: 'run' },
  '05_deliverables': { label: 'Open the studio', kind: 'link', to: '/studio' },
};

function ContextModal({
  bundle,
  onClose,
}: {
  bundle: ContextBundle | null;
  onClose: () => void;
}) {
  const stageId = bundle?.stage ?? '';
  const stageName = stageId
    .replace(/^\d+_/, '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <Modal
      open={Boolean(bundle)}
      onClose={onClose}
      size="xl"
      title={
        <span>
          What the model <em className="italic text-rust">reads</em>
        </span>
      }
      subtitle={
        bundle
          ? `${stageName} · ${bundle.layers.length} files · ~${bundle.tokenEstimate.toLocaleString()} tokens. This is the exact layered context bundle for the stage.`
          : undefined
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-muted">Layer 0 → 1 → 2 → 3 → 4</p>
          <span className="chip">scoped by the folder, not a framework</span>
        </div>
      }
    >
      <div className="space-y-3">
        {bundle?.layers.map((layer, index) => (
          <details
            key={layer.path + index}
            open={index < 3}
            className="group overflow-hidden rounded-xl border border-espresso/15 bg-cream"
          >
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
              <span className="grid h-6 w-6 place-items-center rounded-full border border-espresso/20 font-mono text-[9px]">
                {layer.layer}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{layer.path}</span>
              <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-muted">
                {layer.content.length.toLocaleString()} chars
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-muted transition-transform group-open:rotate-90" />
            </summary>
            <pre className="scroll-thin max-h-72 overflow-auto border-t border-espresso/10 bg-bone/60 p-4 font-mono text-[10.5px] leading-relaxed text-espresso/75">
              {layer.content}
            </pre>
          </details>
        ))}
      </div>
    </Modal>
  );
}

export function MethodPage() {
  const { stages, citations, slug, workspace, refreshAll, toast } = useApp();
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [layer, setLayer] = useState<number | 'all'>('all');
  const [selectedFile, setSelectedFile] = useState<string>();
  const [fileContent, setFileContent] = useState('');
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [context, setContext] = useState<ContextBundle | null>(null);
  const [contextLoading, setContextLoading] = useState<string>();
  const [runningStage, setRunningStage] = useState<string>();

  useEffect(() => {
    if (!slug) return;
    api.files
      .list(slug)
      .then((payload) => setFiles(payload.files))
      .catch(() => setFiles([]));
  }, [slug]);

  useEffect(() => {
    if (!slug || !selectedFile) return;
    let cancelled = false;
    setFileLoading(true);
    setFileError(undefined);
    api.files
      .read(slug, selectedFile)
      .then((payload) => {
        if (!cancelled) setFileContent(payload.content);
      })
      .catch((error: Error) => {
        if (!cancelled) setFileError(error.message);
      })
      .finally(() => {
        if (!cancelled) setFileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, selectedFile]);

  const visibleFiles = useMemo(
    () => files.filter((file) => layer === 'all' || file.layer === layer),
    [files, layer],
  );

  const grouped = useMemo(() => {
    const groups: { layer: number; files: WorkspaceFile[] }[] = [];
    for (let index = 0; index <= 4; index += 1) {
      const items = visibleFiles.filter((file) => file.layer === index);
      if (items.length) groups.push({ layer: index, files: items });
    }
    return groups;
  }, [visibleFiles]);

  const openContext = async (stageId: string) => {
    if (!slug) return;
    setContextLoading(stageId);
    try {
      const bundle = await api.stages.context(slug, stageId);
      setContext(bundle);
    } catch (error) {
      toast({ tone: 'error', title: 'Could not load the stage contract', message: (error as Error).message });
    } finally {
      setContextLoading(undefined);
    }
  };

  const runStage = async (stageId: string) => {
    if (!slug) return;
    setRunningStage(stageId);
    try {
      const result = (await api.stages.run(slug, stageId, {})) as { message?: string };
      toast({
        tone: 'success',
        title: 'Stage complete',
        message: result.message ?? 'The stage refreshed its output.',
      });
      await refreshAll();
      const fileList = await api.files.list(slug);
      setFiles(fileList.files);
    } catch (error) {
      toast({ tone: 'error', title: 'The stage did not finish', message: (error as Error).message });
    } finally {
      setRunningStage(undefined);
    }
  };

  const mainCitations = citations.filter((citation) => citation.id !== 'blaze-reference');
  const blazeCitation = citations.find((citation) => citation.id === 'blaze-reference');

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">The method · layer 0 to 4</p>
          <h1 className="display mt-2 max-w-3xl text-[44px] leading-[0.98] tracking-[-0.035em] sm:text-[56px]">
            The folder is the <em>architecture</em>.
          </h1>
          <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-espresso/65">
            Fold is built on the Interpretable Context Methodology: numbered stages, plain markdown contracts, layered
            context, and a human review gate. No hidden multi-agent framework — just files you can open.
          </p>
        </div>
        <a href={exportUrl(slug)} className="btn-primary px-4 py-2.5 text-[12.5px]">
          <Download className="h-4 w-4" /> Download workspace
        </a>
      </div>

      {/* Citations */}
      <div className="grid gap-3 md:grid-cols-2">
        {mainCitations.map((citation) => (
          <a
            key={citation.id}
            href={citation.url}
            target="_blank"
            rel="noreferrer"
            className="group card-flat flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-espresso/40 hover:shadow-offset-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-full border border-espresso/20 bg-bone">
                <BookOpen className="h-3.5 w-3.5 text-rust" />
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-espresso/25 transition-colors group-hover:text-rust" />
            </div>
            <p className="mt-3 font-display text-[21px] leading-[1.1] tracking-[-0.02em]">{citation.title}</p>
            <p className="mt-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-muted">
              {citation.authors} · {citation.year}
            </p>
            <p className="mt-3 text-[11.5px] leading-relaxed text-espresso/60">{citation.note}</p>
          </a>
        ))}
      </div>

      {/* Layers */}
      <section className="space-y-4">
        <SectionTitle
          kicker="Layered context"
          title={
            <>
              Five layers, loaded <em>in order</em>.
            </>
          }
          note="Layer 3 is the factory. Layer 4 is the product. The separation means the model never has to guess which context is a rule and which is material."
        />
        <div className="overflow-hidden rounded-2xl border-[1.5px] border-espresso/15 bg-cream">
          {LAYERS.map((item) => (
            <div
              key={item.layer}
              className="grid gap-3 border-b border-espresso/10 px-4 py-3.5 last:border-0 sm:grid-cols-[52px_1fr_1.2fr] sm:items-center"
            >
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-espresso/20 bg-bone font-mono text-[10px]">
                  L{item.layer}
                </span>
                <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-muted sm:hidden">{item.name}</span>
              </div>
              <div>
                <p className="font-mono text-[10.5px] text-espresso/80">{item.file}</p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-muted">
                  {item.name} · {item.question}
                </p>
              </div>
              <p className="text-[11.5px] leading-relaxed text-espresso/60">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Stages */}
      <section className="space-y-4">
        <SectionTitle
          kicker="The workspace"
          title={`${workspace?.name ?? 'This workspace'}, in five stages.`}
          note="Each stage reads only what its contract names. Run a stage, inspect the contract, or open the output."
          action={
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="btn-ghost px-3 py-1.5 text-[11px]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          }
        />
        <div className="space-y-2.5">
          {stages.map((stage, index) => {
            const action = STAGE_ACTIONS[stage.id];
            return (
              <div
                key={stage.id}
                className="group grid gap-3 rounded-2xl border-[1.5px] border-espresso/15 bg-cream p-4 transition-colors hover:border-espresso/35 sm:grid-cols-[48px_1fr_auto] sm:items-center"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-espresso/20 bg-bone font-display text-2xl">
                  {stage.number}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[14px] font-medium">{stage.name}</p>
                    <span
                      className={cx(
                        'rounded-full border px-2 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.1em]',
                        stage.outputFiles.length
                          ? 'border-teal/30 bg-teal/5 text-teal'
                          : 'border-espresso/15 text-muted',
                      )}
                    >
                      {stage.outputFiles.length ? `${stage.outputFiles.length} outputs` : 'ready'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{stage.job}</p>
                  {stage.outputFiles.length > 0 && (
                    <p className="mt-1 truncate font-mono text-[8.5px] text-espresso/65">
                      {stage.outputFiles.slice(0, 3).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => void openContext(stage.id)}
                    className="btn-ghost px-2.5 py-1.5 text-[10.5px]"
                  >
                    {contextLoading === stage.id ? <Spinner className="h-3 w-3" /> : <Layers className="h-3 w-3" />}
                    Contract
                  </button>
                  {action?.kind === 'link' ? (
                    <Link to={action.to ?? '/'} className="btn-outline px-2.5 py-1.5 text-[10.5px]">
                      {action.label} <ArrowRight className="h-3 w-3" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => action && runStage(stage.id)}
                      disabled={!action || runningStage === stage.id}
                      className="btn-primary px-2.5 py-1.5 text-[10.5px]"
                    >
                      {runningStage === stage.id ? <Spinner className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {action?.label ?? 'Run'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* File browser */}
      <section className="space-y-4">
        <SectionTitle
          kicker="Inspect"
          title={
            <>
              Read the files the agent <em>reads</em>.
            </>
          }
          action={
            <div className="flex flex-wrap gap-1">
              {['all', 0, 1, 2, 3, 4].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  onClick={() => setLayer(value === 'all' ? 'all' : Number(value))}
                  className={cx(
                    'rounded-full border px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-[0.1em] transition-colors',
                    layer === value
                      ? 'border-espresso bg-espresso text-bone'
                      : 'border-espresso/15 text-espresso/65 hover:border-espresso/40',
                  )}
                >
                  {value === 'all' ? 'All' : `L${value}`}
                </button>
              ))}
            </div>
          }
        />
        <div className="grid gap-3 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="card flex max-h-[460px] flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-espresso/12 px-4 py-2.5">
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                {visibleFiles.length} files
              </p>
              <FolderTree className="h-3.5 w-3.5 text-muted" />
            </div>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 py-2">
              {grouped.length ? (
                grouped.map((group) => (
                  <div key={group.layer} className="mb-2">
                    <p className="px-2 py-1 font-mono text-[8px] uppercase tracking-[0.14em] text-muted">
                      Layer {group.layer}
                    </p>
                    {group.files.map((file) => (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => setSelectedFile(file.path)}
                        className={cx(
                          'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left font-mono text-[10px] transition-colors',
                          selectedFile === file.path
                            ? 'bg-espresso text-bone'
                            : 'text-espresso/65 hover:bg-espresso/5',
                        )}
                      >
                        <FileText className="h-3 w-3 shrink-0 opacity-50" />
                        <span className="min-w-0 flex-1 truncate">{file.path}</span>
                        <span className={cx('text-[7.5px]', selectedFile === file.path ? 'text-bone/40' : 'text-muted')}>
                          {file.size < 1024 ? `${file.size}b` : `${Math.round(file.size / 1024)}k`}
                        </span>
                      </button>
                    ))}
                  </div>
                ))
              ) : (
                <p className="px-3 py-8 text-center text-[12px] text-muted">No files in this layer yet.</p>
              )}
            </div>
          </div>

          <div className="card flex min-h-[300px] max-h-[460px] flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-espresso/12 px-4 py-2.5">
              <p className="min-w-0 flex-1 truncate font-mono text-[10px] text-espresso/65">
                {selectedFile ?? 'Choose a file to read it here'}
              </p>
              {selectedFile && <CopyButton value={selectedFile} label="Copy path" compact />}
            </div>
            <div className="scroll-thin min-h-0 flex-1 overflow-auto">
              {fileLoading ? (
                <div className="flex items-center gap-2 p-5 text-[12px] text-muted">
                  <Spinner /> Reading…
                </div>
              ) : fileError ? (
                <p className="p-5 text-[12px] text-rust">{fileError}</p>
              ) : selectedFile ? (
                <pre className="whitespace-pre-wrap break-words p-5 font-mono text-[10.5px] leading-relaxed text-espresso/75">
                  {fileContent}
                </pre>
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                  <Folder className="h-6 w-6 text-espresso/20" />
                  <p className="mt-3 font-display text-xl">The whole factory, in plain text.</p>
                  <p className="mt-1 max-w-xs text-[11.5px] leading-relaxed text-muted">
                    Choose AGENT.md, the workspace CONTEXT.md, a stage contract, or any output on the left.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Why */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <span className="grid h-8 w-8 place-items-center rounded-full border border-espresso/20 bg-bone">
            <Sparkles className="h-3.5 w-3.5 text-rust" />
          </span>
          <p className="mt-3 font-display text-xl">One agent, not a swarm.</p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            Clerk reads the right files at the right stage. The folder handles routing; the model handles judgment.
          </p>
        </div>
        <div className="card p-5">
          <span className="grid h-8 w-8 place-items-center rounded-full border border-espresso/20 bg-bone">
            <Layers className="h-3.5 w-3.5 text-teal" />
          </span>
          <p className="mt-3 font-display text-xl">Every output is an edit surface.</p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            Edit the synthesis, replace a proof point, rewrite a slide. The next stage reads your version, not a cached one.
          </p>
        </div>
        <div className="card p-5">
          <span className="grid h-8 w-8 place-items-center rounded-full border border-espresso/20 bg-bone">
            <Check className="h-3.5 w-3.5 text-teal" />
          </span>
          <p className="mt-3 font-display text-xl">Portable by construction.</p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            A workspace is a folder. Zip it, commit it, hand it to a colleague. Nothing is trapped in a database UI.
          </p>
        </div>
      </section>

      {blazeCitation && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-espresso/10 bg-bone/60 px-4 py-3">
          <p className="max-w-3xl text-[10.5px] leading-relaxed text-muted">{blazeCitation.note}</p>
          <a
            href={blazeCitation.url}
            target="_blank"
            rel="noreferrer"
            className="flex shrink-0 items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-rust hover:underline"
          >
            {host(blazeCitation.url)} <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-espresso/10 bg-cream px-4 py-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
          Workspaces · {formatDate(workspace?.updatedAt)} · {files.length} files inspected
        </p>
        <Link to="/library" className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-rust hover:underline">
          Add evidence <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <ContextModal bundle={context} onClose={() => setContext(null)} />
    </div>
  );
}
