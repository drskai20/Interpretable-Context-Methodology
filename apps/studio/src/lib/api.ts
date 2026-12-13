import type {
  AgentEvent,
  AgentStep,
  BrandKit,
  Deliverable,
  InterviewQuestion,
  RunRecord,
  StageInfo,
  WorkspaceFile,
  WorkspaceSummary,
  KnowledgeHit,
} from '@fold/core';

const configuredBase = (import.meta.env.VITE_FOLD_API ?? '').replace(/\/$/, '');
const configuredKey = import.meta.env.VITE_FOLD_KEY ?? '';
const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
// The native shell has no same-origin API. Point it at the local sidecar by
// default; set VITE_FOLD_API at build time for a hosted workspace.
export const API_BASE = configuredBase || (isTauri ? 'http://127.0.0.1:8787' : '');
export const IS_NATIVE = isTauri;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (configuredKey) headers.set('x-fold-key', configuredKey);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch (error) {
    throw new ApiError(
      `Cannot reach the local Fold API. Start it with \`pnpm dev\`. ${(error as Error).message}`,
      0,
    );
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string; hint?: string };
      message = body.error ?? body.hint ?? message;
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export interface Health {
  ok: boolean;
  name: string;
  version: string;
  time: string;
  model: { configured: boolean; provider: string; model: string; reason?: string };
  local: boolean;
  workspaces: number;
}

export interface SourceSummary {
  id: string;
  workspace: string;
  url?: string;
  title: string;
  kind: string;
  status: string;
  capturedAt: string;
  meta: Record<string, unknown>;
  path?: string;
}

export interface SourceDetail {
  source: SourceSummary;
  content: string;
  chunks: { text: string; position: number }[];
}

export interface InterviewPayload {
  questions: InterviewQuestion[];
  answers: Record<string, string>;
  completeness: number;
  gaps: string[];
}

export interface Stage extends StageInfo {
  updatedAt?: string;
}

export interface ContextBundle {
  stage: string;
  layers: { layer: number; path: string; content: string }[];
  tokenEstimate: number;
}

export interface SearchHit extends KnowledgeHit {}

export interface WorkspacePayload {
  workspace: WorkspaceSummary;
  brand: BrandKit;
}

export interface Citation {
  id: string;
  title: string;
  authors?: string;
  year?: string | number;
  url: string;
  kind?: string;
  source?: string;
  note?: string;
}

export interface RunPayload {
  run: RunRecord;
}

export async function runAgentStream(
  input: { command: string; workspace: string; native?: boolean },
  onEvent: (event: AgentEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (configuredKey) headers['x-fold-key'] = configuredKey;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/agent/run`, {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError('The desk cannot reach the Fold API. Is it running on port 8787?', 0);
  }
  if (!response.ok) {
    let message = `The run did not start (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: string };
      message = body.error ?? message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, response.status);
  }
  if (!response.body) throw new ApiError('Streaming is not available in this browser.', 0);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatch = (chunk: string) => {
    const data = chunk
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .join('\n');
    if (!data) return;
    try {
      onEvent(JSON.parse(data) as AgentEvent);
    } catch {
      /* An incomplete frame is skipped; the next one will arrive whole. */
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    buffer = buffer.replace(/\r\n/g, '\n');
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      dispatch(buffer.slice(0, boundary));
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf('\n\n');
    }
  }
  if (buffer.trim()) dispatch(buffer);
}

export const api = {
  health: () => request<Health>('/api/health'),
  citations: () => request<{ citations: Citation[] }>('/api/citations'),

  workspaces: {
    list: () => request<{ workspaces: WorkspaceSummary[] }>('/api/workspaces'),
    get: (slug: string) => request<WorkspacePayload>(`/api/workspaces/${slug}`),
    create: (input: { name: string; kind?: string; description?: string }) =>
      request<WorkspacePayload>('/api/workspaces', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    remove: (slug: string) =>
      request<{ ok: boolean }>(`/api/workspaces/${slug}`, { method: 'DELETE' }),
  },

  brand: {
    get: (slug: string) =>
      request<{ brand: BrandKit; completeness: number; gaps: string[] }>(
        `/api/workspaces/${slug}/brand`,
      ),
    save: (slug: string, brand: BrandKit) =>
      request<{ brand: BrandKit }>(`/api/workspaces/${slug}/brand`, {
        method: 'PUT',
        body: JSON.stringify(brand),
      }),
  },

  interview: {
    get: (slug: string) => request<InterviewPayload>(`/api/workspaces/${slug}/interview`),
    save: (slug: string, answers: Record<string, string>) =>
      request<{ brand: BrandKit; completeness: number; gaps: string[] }>(
        `/api/workspaces/${slug}/interview`,
        { method: 'POST', body: JSON.stringify({ answers }) },
      ),
  },

  sources: {
    list: (slug: string) => request<{ sources: SourceSummary[] }>(`/api/workspaces/${slug}/sources`),
    addUrl: (slug: string, url: string, options: { mode?: 'site' | 'paper'; buildKit?: boolean } = {}) =>
      request<{ sources: SourceSummary[]; brand?: BrandKit; title?: string }>(
        `/api/workspaces/${slug}/ingest`,
        {
          method: 'POST',
          body: JSON.stringify({ url, ...options }),
        },
      ),
    addText: (slug: string, text: string, title: string) =>
      request<{ sourceId: string; sources: SourceSummary[] }>(`/api/workspaces/${slug}/sources`, {
        method: 'POST',
        body: JSON.stringify({ text, title, kind: 'note' }),
      }),
    upload: (slug: string, files: File[]) => {
      const form = new FormData();
      files.forEach((file) => form.append('file', file));
      return request<{ sources: SourceSummary[]; ingested: unknown[] }>(
        `/api/workspaces/${slug}/sources`,
        { method: 'POST', body: form },
      );
    },
    get: (slug: string, id: string) =>
      request<SourceDetail>(`/api/workspaces/${slug}/sources/${id}`),
    remove: (slug: string, id: string) =>
      request<{ ok: boolean; sources: SourceSummary[] }>(
        `/api/workspaces/${slug}/sources/${id}`,
        { method: 'DELETE' },
      ),
  },

  search: (slug: string, query: string) =>
    request<{ query: string; hits: SearchHit[] }>(
      `/api/workspaces/${slug}/search?q=${encodeURIComponent(query)}`,
    ),

  files: {
    list: (slug: string) => request<{ files: WorkspaceFile[] }>(`/api/workspaces/${slug}/files`),
    read: (slug: string, path: string) =>
      request<{ path: string; content: string }>(
        `/api/workspaces/${slug}/file?path=${encodeURIComponent(path)}`,
      ),
    save: (slug: string, path: string, content: string) =>
      request<{ ok: boolean; savedAt: string }>(`/api/workspaces/${slug}/file`, {
        method: 'PUT',
        body: JSON.stringify({ path, content }),
      }),
  },

  stages: {
    list: (slug: string) => request<{ stages: Stage[] }>(`/api/workspaces/${slug}/stages`),
    context: (slug: string, stage: string) =>
      request<ContextBundle>(`/api/workspaces/${slug}/context/${stage}`),
    run: (
      slug: string,
      stage: string,
      body: { url?: string; brief?: string; type?: 'deck' | 'proposal'; slides?: number },
    ) =>
      request<Record<string, unknown>>(`/api/workspaces/${slug}/stages/${stage}/run`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  deliverables: {
    list: (slug: string) =>
      request<{ deliverables: Deliverable[] }>(`/api/workspaces/${slug}/deliverables`),
    create: (
      slug: string,
      body: { type: 'deck' | 'proposal'; brief?: string; slides?: number },
    ) => request<{ deliverable: Deliverable }>(`/api/workspaces/${slug}/deliverables`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    get: (id: string) =>
      request<{ deliverable: Deliverable; markdown: string }>(`/api/deliverables/${id}`),
  },

  runs: {
    list: (slug: string) => request<{ runs: RunRecord[] }>(`/api/runs?workspace=${slug}`),
  },
};

export function rawUrl(slug: string, path: string): string {
  return `${API_BASE}/api/workspaces/${slug}/raw?path=${encodeURIComponent(path)}`;
}

export function previewUrl(deliverableId: string, options: { download?: boolean; pptx?: boolean } = {}): string {
  const params = new URLSearchParams();
  if (options.download) params.set('download', '1');
  if (options.pptx) params.set('file', 'pptx');
  const query = params.toString();
  return `${API_BASE}/api/deliverables/${deliverableId}/preview${query ? `?${query}` : ''}`;
}

export function exportUrl(slug: string): string {
  return `${API_BASE}/api/workspaces/${slug}/export`;
}

export function fileRawUrl(slug: string, path: string): string {
  return rawUrl(slug, path);
}

export type { AgentEvent, AgentStep, BrandKit, Deliverable, InterviewQuestion, RunRecord, WorkspaceFile, WorkspaceSummary, KnowledgeHit };
