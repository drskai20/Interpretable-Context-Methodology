import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { DB_PATH } from './config';

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspaces (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'brand',
    description TEXT NOT NULL DEFAULT '',
    accent TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY,
    workspace TEXT NOT NULL,
    url TEXT,
    title TEXT NOT NULL,
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ready',
    captured_at TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    path TEXT,
    FOREIGN KEY (workspace) REFERENCES workspaces(slug) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chunks (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL,
    workspace TEXT NOT NULL,
    title TEXT NOT NULL,
    url TEXT,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    workspace TEXT NOT NULL,
    command TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    finished_at TEXT,
    summary TEXT,
    steps TEXT NOT NULL DEFAULT '[]',
    events TEXT NOT NULL DEFAULT '[]',
    FOREIGN KEY (workspace) REFERENCES workspaces(slug) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS deliverables (
    id TEXT PRIMARY KEY,
    workspace TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    brief TEXT,
    slides INTEGER,
    created_at TEXT NOT NULL,
    path TEXT NOT NULL,
    html_path TEXT,
    pptx_path TEXT,
    markdown_path TEXT,
    FOREIGN KEY (workspace) REFERENCES workspaces(slug) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sources_workspace ON sources(workspace);
  CREATE INDEX IF NOT EXISTS idx_chunks_workspace ON chunks(workspace);
  CREATE INDEX IF NOT EXISTS idx_chunks_source ON chunks(source_id);
  CREATE INDEX IF NOT EXISTS idx_runs_workspace ON runs(workspace);
  CREATE INDEX IF NOT EXISTS idx_deliverables_workspace ON deliverables(workspace);
`);

export function getMeta(key: string): string | undefined {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value;
}

export function setMeta(key: string, value: string): void {
  db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

export function bumpCacheVersion(): void {
  setMeta('cacheVersion', String(Date.now()));
}

export function fileExists(p: string): boolean {
  return fs.existsSync(p);
}
