import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  AgentEvent,
  AgentStep,
  BrandKit,
  CursorZone,
  Deliverable,
  RunRecord,
  WorkspaceSummary,
} from '@fold/core';
import {
  api,
  runAgentStream,
  type Citation,
  type Health,
  type SourceSummary,
  type Stage,
} from '../lib/api';

export interface Toast {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

export interface RunArtifact {
  kind: string;
  label: string;
  path?: string;
  url?: string;
}

export interface LiveRun {
  id?: string;
  command: string;
  running: boolean;
  startedAt: number;
  finishedAt?: number;
  events: AgentEvent[];
  steps: AgentStep[];
  cursor: CursorZone;
  address?: string;
  summary?: string;
  artifacts: RunArtifact[];
  gaps: string[];
  navigate?: { view: string; workspace: string };
  error?: string;
}

interface AppContextValue {
  booting: boolean;
  bootError?: string;
  health?: Health;
  citations: Citation[];
  workspaces: WorkspaceSummary[];
  slug: string;
  workspace?: WorkspaceSummary;
  brand?: BrandKit;
  sources: SourceSummary[];
  stages: Stage[];
  deliverables: Deliverable[];
  runs: RunRecord[];
  loading: boolean;
  refreshing: boolean;
  run: LiveRun | null;
  toasts: Toast[];
  setSlug: (slug: string) => void;
  createWorkspace: (name: string, description?: string) => Promise<WorkspaceSummary>;
  startRun: (command: string, options?: { native?: boolean }) => Promise<void>;
  stopRun: () => void;
  clearRun: () => void;
  refreshAll: () => Promise<void>;
  refreshBrand: () => Promise<void>;
  refreshSources: () => Promise<void>;
  refreshStages: () => Promise<void>;
  refreshDeliverables: () => Promise<void>;
  refreshRuns: () => Promise<void>;
  refreshWorkspaces: () => Promise<void>;
  saveBrandJson: (brand: BrandKit) => Promise<void>;
  toast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const STORAGE_KEY = 'fold.workspace';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function mergeStep(steps: AgentStep[], incoming: AgentStep): AgentStep[] {
  const index = steps.findIndex((step) => step.id === incoming.id);
  if (index === -1) return [...steps, incoming];
  const next = [...steps];
  next[index] = { ...next[index], ...incoming };
  return next;
}

function patchStep(steps: AgentStep[], id: string | undefined, patch: Partial<AgentStep>): AgentStep[] {
  if (!id) return steps;
  return steps.map((step) => (step.id === id ? { ...step, ...patch } : step));
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string>();
  const [health, setHealth] = useState<Health>();
  const [citations, setCitations] = useState<Citation[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [slug, setSlugState] = useState('');
  const slugRef = useRef('');
  const [workspace, setWorkspace] = useState<WorkspaceSummary>();
  const [brand, setBrand] = useState<BrandKit>();
  const [sources, setSources] = useState<SourceSummary[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [run, setRun] = useState<LiveRun | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const timers = useRef<number[]>([]);

  const toast = useCallback((input: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((current) => [...current.slice(-3), { ...input, id }]);
    const timer = window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, 5200);
    timers.current.push(timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
      abortRef.current?.abort();
    };
  }, []);

  const setSlug = useCallback((next: string) => {
    slugRef.current = next;
    setSlugState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage can be unavailable in private mode */
    }
  }, []);

  const loadWorkspace = useCallback(
    async (target: string, quiet = false) => {
      if (!target) return;
      if (quiet) setRefreshing(true);
      else setLoading(true);
      try {
        const [payload, sourcePayload, stagePayload, deliverablePayload, runPayload] =
          await Promise.all([
            api.workspaces.get(target),
            api.sources.list(target),
            api.stages.list(target),
            api.deliverables.list(target),
            api.runs.list(target),
          ]);
        setWorkspace(payload.workspace);
        setBrand(payload.brand);
        setSources(sourcePayload.sources);
        setStages(stagePayload.stages);
        setDeliverables(deliverablePayload.deliverables);
        setRuns(runPayload.runs);
        setBootError(undefined);
      } catch (error) {
        const message = (error as Error).message;
        setBootError(message);
        if (quiet) toast({ tone: 'error', title: 'Could not refresh the workspace', message });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [healthPayload, workspacePayload, citationsPayload] = await Promise.all([
          api.health(),
          api.workspaces.list(),
          api.citations(),
        ]);
        if (cancelled) return;
        setHealth(healthPayload);
        setWorkspaces(workspacePayload.workspaces);
        setCitations(citationsPayload.citations);
        let stored = '';
        try {
          stored = localStorage.getItem(STORAGE_KEY) ?? '';
        } catch {
          stored = '';
        }
        const chosen =
          workspacePayload.workspaces.find((item) => item.slug === stored) ??
          workspacePayload.workspaces[0];
        if (chosen) {
          setSlug(chosen.slug);
        } else {
          setBootError('No workspaces yet. Ask Clerk to create one from the desk.');
        }
      } catch (error) {
        if (!cancelled) setBootError((error as Error).message);
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setSlug]);

  useEffect(() => {
    if (slug) void loadWorkspace(slug);
  }, [slug, loadWorkspace]);

  const refreshAll = useCallback(async () => {
    if (slugRef.current) await loadWorkspace(slugRef.current, true);
    try {
      const payload = await api.workspaces.list();
      setWorkspaces(payload.workspaces);
      setHealth(await api.health());
    } catch {
      /* the workspace refresh already surfaced the failure */
    }
  }, [loadWorkspace]);

  const refreshBrand = useCallback(async () => {
    if (!slugRef.current) return;
    try {
      const payload = await api.brand.get(slugRef.current);
      setBrand(payload.brand);
    } catch (error) {
      toast({ tone: 'error', title: 'Could not read the brand kit', message: (error as Error).message });
    }
  }, [toast]);

  const refreshSources = useCallback(async () => {
    if (!slugRef.current) return;
    try {
      const payload = await api.sources.list(slugRef.current);
      setSources(payload.sources);
    } catch (error) {
      toast({ tone: 'error', title: 'Could not read the library', message: (error as Error).message });
    }
  }, [toast]);

  const refreshStages = useCallback(async () => {
    if (!slugRef.current) return;
    try {
      const payload = await api.stages.list(slugRef.current);
      setStages(payload.stages);
    } catch {
      /* silent: stages are an inspector, not the core flow */
    }
  }, []);

  const refreshDeliverables = useCallback(async () => {
    if (!slugRef.current) return;
    try {
      const payload = await api.deliverables.list(slugRef.current);
      setDeliverables(payload.deliverables);
    } catch (error) {
      toast({ tone: 'error', title: 'Could not read deliverables', message: (error as Error).message });
    }
  }, [toast]);

  const refreshRuns = useCallback(async () => {
    if (!slugRef.current) return;
    try {
      const payload = await api.runs.list(slugRef.current);
      setRuns(payload.runs);
    } catch {
      /* history is optional */
    }
  }, []);

  const refreshWorkspaces = useCallback(async () => {
    try {
      const payload = await api.workspaces.list();
      setWorkspaces(payload.workspaces);
    } catch {
      /* silent */
    }
  }, []);

  const createWorkspace = useCallback(
    async (name: string, description?: string) => {
      const payload = await api.workspaces.create({ name, kind: 'brand', description });
      await refreshWorkspaces();
      setSlug(payload.workspace.slug);
      toast({ tone: 'success', title: `${payload.workspace.name} is ready`, message: 'A fresh ICM folder with five stages and an interview.' });
      return payload.workspace;
    },
    [refreshWorkspaces, setSlug, toast],
  );

  const saveBrandJson = useCallback(
    async (next: BrandKit) => {
      if (!slugRef.current) return;
      const payload = await api.brand.save(slugRef.current, next);
      setBrand(payload.brand);
      await refreshWorkspaces();
      toast({ tone: 'success', title: 'Brand kit saved', message: `${payload.brand.meta.completeness}% complete · ${payload.brand.gaps.length} open questions.` });
    },
    [refreshWorkspaces, toast],
  );

  const startRun = useCallback(
    async (command: string, options: { native?: boolean } = {}) => {
      const target = slugRef.current;
      if (!target || !command.trim()) return;
      if (run?.running) {
        toast({ tone: 'info', title: 'Clerk is already on a job', message: 'Let the current run finish, or stop it first.' });
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      let doneEvent: AgentEvent | undefined;

      setRun({
        command: command.trim(),
        running: true,
        startedAt: Date.now(),
        events: [],
        steps: [],
        cursor: 'console',
        artifacts: [],
        gaps: [],
        address: brand?.website,
      });

      try {
        await runAgentStream(
          { command: command.trim(), workspace: target, native: options.native },
          (event) => {
            if (event.type === 'run.done') doneEvent = event;
            setRun((current) => {
              if (!current) return current;
              const next: LiveRun = {
                ...current,
                events: [...current.events, event],
                cursor: current.cursor,
              };
              const data = record(event.data);

              if (event.type === 'run.start') {
                next.id = event.runId;
                next.cursor = 'console';
              }
              if (event.type === 'plan') {
                const planned = Array.isArray(data.steps) ? data.steps : [];
                next.steps = planned.map((raw) => {
                  const step = record(raw);
                  return {
                    id: String(step.id ?? ''),
                    tool: String(step.tool ?? ''),
                    title: String(step.title ?? 'Step'),
                    detail: String(step.detail ?? ''),
                    status: 'pending',
                  } satisfies AgentStep;
                });
                next.cursor = 'folder';
              }
              if (event.type === 'thought') {
                const cursor = record(data.cursor).zone as CursorZone | undefined;
                if (cursor) next.cursor = cursor;
                next.steps = patchStep(next.steps, String(data.stepId ?? ''), { status: 'running' });
              }
              if (event.type === 'step.start') {
                const step = record(data.step) as unknown as AgentStep;
                if (step?.id) {
                  next.steps = mergeStep(next.steps, { ...step, status: 'running' });
                  if (step.cursor?.zone) next.cursor = step.cursor.zone;
                }
              }
              if (event.type === 'step.done') {
                const step = record(data.step) as unknown as AgentStep;
                if (step?.id) next.steps = mergeStep(next.steps, { ...step, status: 'done' });
                next.steps = patchStep(next.steps, String(step?.id ?? ''), {
                  status: 'done',
                  output: String(step?.output ?? event.message ?? ''),
                });
              }
              if (event.type === 'step.error') {
                const step = record(data.step) as unknown as AgentStep;
                if (step?.id) {
                  next.steps = mergeStep(next.steps, { ...step, status: 'error' });
                }
                next.steps = patchStep(next.steps, String(step?.id ?? ''), {
                  status: 'error',
                  output: String(event.message ?? 'Step failed'),
                });
              }
              if (event.type === 'native') {
                if (data.action === 'open_url' && typeof data.url === 'string') next.address = data.url;
                next.cursor = 'address';
              }
              if (event.type === 'run.done') {
                next.running = false;
                next.finishedAt = Date.now();
                next.summary = String(data.summary ?? event.message ?? '');
                next.artifacts = Array.isArray(data.artifacts)
                  ? (data.artifacts as RunArtifact[])
                  : [];
                next.gaps = Array.isArray(data.gaps) ? (data.gaps as string[]) : [];
                if (data.navigate) next.navigate = data.navigate as LiveRun['navigate'];
                next.cursor = 'console';
              }
              return next;
            });
          },
          controller.signal,
        );

        const finalData = record(doneEvent?.data);
        const finalWorkspace =
          typeof finalData.workspace === 'string' ? finalData.workspace : target;
        const summary = String(finalData.summary ?? '');
        if (summary) {
          toast({ tone: 'success', title: 'Clerk finished', message: summary });
        }

        setRun((current) => (current ? { ...current, running: false, finishedAt: current.finishedAt ?? Date.now() } : current));

        if (finalWorkspace !== slugRef.current) {
          setSlug(finalWorkspace);
        } else {
          await refreshAll();
        }
      } catch (error) {
        const aborted = (error as Error).name === 'AbortError';
        const message = aborted ? 'The run was stopped.' : (error as Error).message;
        setRun((current) =>
          current
            ? {
                ...current,
                running: false,
                finishedAt: Date.now(),
                error: message,
              }
            : current,
        );
        if (!aborted) toast({ tone: 'error', title: 'The run stopped', message });
        await refreshAll();
      } finally {
        abortRef.current = null;
      }
    },
    [brand?.website, refreshAll, run?.running, setSlug, toast],
  );

  const stopRun = useCallback(() => {
    abortRef.current?.abort();
    setRun((current) =>
      current ? { ...current, running: false, finishedAt: Date.now(), error: 'Stopped by you.' } : current,
    );
  }, []);

  const clearRun = useCallback(() => setRun(null), []);

  const value = useMemo<AppContextValue>(
    () => ({
      booting,
      bootError,
      health,
      citations,
      workspaces,
      slug,
      workspace,
      brand,
      sources,
      stages,
      deliverables,
      runs,
      loading,
      refreshing,
      run,
      toasts,
      setSlug,
      createWorkspace,
      startRun,
      stopRun,
      clearRun,
      refreshAll,
      refreshBrand,
      refreshSources,
      refreshStages,
      refreshDeliverables,
      refreshRuns,
      refreshWorkspaces,
      saveBrandJson,
      toast,
      dismissToast,
    }),
    [
      booting,
      bootError,
      health,
      citations,
      workspaces,
      slug,
      workspace,
      brand,
      sources,
      stages,
      deliverables,
      runs,
      loading,
      refreshing,
      run,
      toasts,
      setSlug,
      createWorkspace,
      startRun,
      stopRun,
      clearRun,
      refreshAll,
      refreshBrand,
      refreshSources,
      refreshStages,
      refreshDeliverables,
      refreshRuns,
      refreshWorkspaces,
      saveBrandJson,
      toast,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
