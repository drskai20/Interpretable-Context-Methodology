import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '../../..');

// Load the repo-level .env if present (Node 21+).
for (const candidate of [path.join(ROOT, '.env'), path.join(ROOT, '.env.local')]) {
  if (fs.existsSync(candidate)) {
    try {
      process.loadEnvFile(candidate);
    } catch {
      /* ignore malformed env files */
    }
  }
}

function resolveDir(value: string | undefined, fallback: string): string {
  if (!value) return path.join(ROOT, fallback);
  return path.isAbsolute(value) ? value : path.join(ROOT, value);
}

export const DATA_DIR = resolveDir(process.env.FOLD_DATA_DIR, '.data');
export const WORKSPACES_DIR = resolveDir(process.env.FOLD_WORKSPACES_DIR, 'workspaces');
export const STUDIO_DIR = resolveDir(process.env.FOLD_STUDIO_DIR, 'apps/studio/dist');
export const SITE_DIR = resolveDir(process.env.FOLD_SITE_DIR, 'apps/site/dist');
export const DB_PATH = path.join(DATA_DIR, 'fold.db');

export const PORT = Number(process.env.PORT ?? 8787);
export const HOST = process.env.HOST ?? '0.0.0.0';
export const API_TOKEN = process.env.FOLD_API_TOKEN ?? '';
export const PERCEPTION_URL = process.env.PERCEPTION_URL ?? '';

export const MODEL_PROVIDER = (process.env.FOLD_PROVIDER ?? '').toLowerCase();
export const MODEL_NAME = process.env.FOLD_MODEL ?? '';
export const OPENAI_BASE_URL = process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1';
export const OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? '';
export const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? '';
export const OLLAMA_HOST = process.env.OLLAMA_HOST ?? 'http://127.0.0.1:11434';

export const APP_VERSION = '0.1.0';

for (const dir of [DATA_DIR, WORKSPACES_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

export function workspacePath(slug: string): string {
  const safe = slug.replace(/[^a-z0-9-]/gi, '');
  if (!safe) throw new Error('Invalid workspace');
  const target = path.resolve(WORKSPACES_DIR, safe);
  if (!target.startsWith(path.resolve(WORKSPACES_DIR) + path.sep)) {
    throw new Error('Invalid workspace path');
  }
  return target;
}

/** Resolve a path inside a workspace, refusing traversal. */
export function safeWorkspaceFile(slug: string, relative: string): string {
  const base = workspacePath(slug);
  const normalized = path.normalize(relative).replace(/^(\.\.(\/|\\|$))+/, '');
  const target = path.resolve(base, normalized);
  if (target !== base && !target.startsWith(base + path.sep)) {
    throw new Error('Path escapes the workspace');
  }
  return target;
}

export function assertSlug(slug: string): string {
  if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug)) throw new Error('Invalid workspace slug');
  return slug;
}
