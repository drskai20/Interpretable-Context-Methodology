import { db } from '../db';
import { id } from '@fold/core';

export function chunkText(text: string, size = 850, overlap = 120): string[] {
  const clean = text.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trim();
  if (clean.length <= size) return clean ? [clean] : [];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + size);
    if (end < clean.length) {
      const boundary = clean.lastIndexOf('\n\n', end);
      const sentence = clean.lastIndexOf('. ', end);
      if (boundary > start + size * 0.55) end = boundary;
      else if (sentence > start + size * 0.55) end = sentence + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

export interface NewSource {
  id?: string;
  workspace: string;
  url?: string;
  title: string;
  kind: string;
  path?: string;
  status?: string;
  meta?: Record<string, unknown>;
  text?: string;
}

export function addSource(source: NewSource): string {
  const sourceId = source.id ?? id('src');
  db.prepare(
    `INSERT INTO sources (id, workspace, url, title, kind, status, captured_at, meta, path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    sourceId,
    source.workspace,
    source.url ?? null,
    source.title,
    source.kind,
    source.status ?? 'ready',
    new Date().toISOString(),
    JSON.stringify(source.meta ?? {}),
    source.path ?? null,
  );
  if (source.text) indexSourceText(sourceId, source.text);
  return sourceId;
}

export function indexSourceText(sourceId: string, text: string): number {  const row = db
    .prepare('SELECT workspace, title, url, kind FROM sources WHERE id = ?')
    .get(sourceId) as { workspace: string; title: string; url?: string; kind: string } | undefined;
  if (!row) return 0;
  db.prepare('DELETE FROM chunks WHERE source_id = ?').run(sourceId);
  const chunks = chunkText(text);
  const insert = db.prepare(
    'INSERT INTO chunks (id, source_id, workspace, title, url, kind, text, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  chunks.forEach((chunk, index) => {
    insert.run(id('chunk'), sourceId, row.workspace, row.title, row.url ?? null, row.kind, chunk, index);
  });
  return chunks.length;
}

export function deleteSource(sourceId: string): void {
  db.prepare('DELETE FROM chunks WHERE source_id = ?').run(sourceId);
  db.prepare('DELETE FROM sources WHERE id = ?').run(sourceId);
}

export interface LibraryHit {
  id: string;
  sourceId: string;
  sourceTitle: string;
  sourceUrl?: string;
  kind: string;
  excerpt: string;
  score: number;
  path?: string;
}

function terms(query: string): string[] {
  return [...new Set(query.toLowerCase().match(/[a-z0-9][a-z0-9'-]{1,}/g) ?? [])]
    .filter((t) => t.length > 2)
    .slice(0, 10);
}

export function searchLibrary(workspace: string, query: string, limit = 8): LibraryHit[] {
  const words = terms(query);
  if (!words.length) return [];
  const rows = db
    .prepare(
      `SELECT c.id, c.source_id, c.title, c.url, c.kind, c.text, c.position, s.path
       FROM chunks c JOIN sources s ON s.id = c.source_id
       WHERE c.workspace = ? LIMIT 600`,
    )
    .all(workspace) as {
    id: string;
    source_id: string;
    title: string;
    url?: string;
    kind: string;
    text: string;
    position: number;
    path?: string;
  }[];

  const scored = rows.map((row) => {
    const haystack = `${row.title}\n${row.text}`.toLowerCase();
    let score = 0;
    for (const word of words) {
      const titleHits = (row.title.toLowerCase().match(new RegExp(word, 'g')) ?? []).length;
      const hits = (haystack.match(new RegExp(word, 'g')) ?? []).length;
      score += hits + titleHits * 3;
    }
    let excerpt = row.text;
    const first = words.find((w) => haystack.includes(w));
    if (first) {
      const at = haystack.indexOf(first);
      excerpt = row.text.slice(Math.max(0, at - 120), Math.min(row.text.length, at + 420));
      excerpt = `${excerpt.startsWith(row.text) ? '' : '…'}${excerpt.trim()}${excerpt.endsWith(row.text) ? '' : '…'}`;
    }
    return {
      id: row.id,
      sourceId: row.source_id,
      sourceTitle: row.title,
      sourceUrl: row.url,
      kind: row.kind,
      excerpt,
      score,
      path: row.path,
    };
  });

  return scored
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function libraryContext(workspace: string, query: string, limit = 4): string {
  return searchLibrary(workspace, query, limit)
    .map((hit) => `### ${hit.sourceTitle}${hit.sourceUrl ? ` (${hit.sourceUrl})` : ''}\n${hit.excerpt}`)
    .join('\n\n');
}
