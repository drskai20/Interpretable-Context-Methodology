import fs from 'node:fs';
import path from 'node:path';
import {
  brandEditedFiles,
  computeCompleteness,
  computeGaps,
  normalizeBrand,
  slugify,
  workspaceFiles,
  type BrandKit,
  type Deliverable,
  type InterviewQuestion,
  type RunRecord,
  type StageInfo,
  type WorkspaceFile,
  type WorkspaceSummary,
} from '@fold/core';
import { db } from '../db';
import { assertSlug, workspacePath, WORKSPACES_DIR } from '../config';
import { addSource, indexSourceText, searchLibrary } from './indexing';

interface WorkspaceRow {
  slug: string;
  name: string;
  kind: string;
  description: string;
  accent: string | null;
  created_at: string;
  updated_at: string;
}

function rowToSummary(row: WorkspaceRow): WorkspaceSummary {
  let completeness = 0;
  let sources = 0;
  let deliverables = 0;
  try {
    completeness = readBrand(row.slug).meta.completeness;
  } catch {
    /* not built yet */
  }
  sources = (
    db.prepare('SELECT COUNT(*) as n FROM sources WHERE workspace = ?').get(row.slug) as { n: number }
  ).n;
  deliverables = (
    db.prepare('SELECT COUNT(*) as n FROM deliverables WHERE workspace = ?').get(row.slug) as { n: number }
  ).n;
  return {
    slug: row.slug,
    name: row.name,
    kind: (row.kind as WorkspaceSummary['kind']) ?? 'brand',
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completeness,
    sources,
    deliverables,
    stages: 5,
    accent: row.accent ?? '#B5562A',
  };
}

export function listWorkspaces(): WorkspaceSummary[] {
  const rows = db
    .prepare('SELECT * FROM workspaces ORDER BY updated_at DESC')
    .all() as unknown as WorkspaceRow[];
  return rows.map(rowToSummary);
}

export function getWorkspaceRow(slug: string): WorkspaceRow {
  assertSlug(slug);
  const row = db.prepare('SELECT * FROM workspaces WHERE slug = ?').get(slug) as
    | WorkspaceRow
    | undefined;
  if (!row) throw new Error(`Workspace "${slug}" not found`);
  return row;
}

export function getWorkspace(slug: string): WorkspaceSummary {
  return rowToSummary(getWorkspaceRow(slug));
}

export function blankBrand(name: string, description = ''): BrandKit {
  const now = new Date().toISOString();
  const kit: BrandKit = {
    id: slugify(name),
    name,
    tagline: '',
    oneLiner: description,
    website: '',
    industry: '',
    stage: '',
    founded: '',
    location: '',
    mission: '',
    founderStory: '',
    audience: [],
    values: [],
    valueProps: [],
    customerLanguage: [],
    objections: [],
    voice: {
      tone: ['Direct', 'Warm', 'Plain-spoken'],
      do: ['Lead with the customer’s situation.', 'Use concrete nouns and short sentences.'],
      dont: ['Hype', 'Invented metrics', 'Jargon for its own sake'],
      lexicon: [],
      sample: '',
    },
    visual: {
      colors: [
        { name: 'Bone', hex: '#F7F2E8', role: 'paper' },
        { name: 'Ink', hex: '#131617', role: 'ink' },
        { name: 'Rust', hex: '#B5562A', role: 'accent' },
        { name: 'Marigold', hex: '#FA8F21', role: 'signal' },
      ],
      fonts: [
        {
          name: 'Instrument Serif',
          role: 'display',
          family: 'Instrument Serif',
          stack: "'Instrument Serif', Georgia, serif",
        },
        {
          name: 'Inter Tight',
          role: 'body',
          family: 'Inter Tight',
          stack: "'Inter Tight', -apple-system, sans-serif",
        },
      ],
      assets: { images: [] },
      notes: 'Warm paper, dark ink, one confident accent.',
      guardrails: [],
    },
    offerings: [],
    proof: [],
    ctas: [],
    competitors: [],
    keywords: [],
    gaps: [],
    sources: [],
    meta: {
      updatedAt: now,
      completeness: 0,
    },
  };
  kit.meta.completeness = computeCompleteness(kit);
  kit.gaps = computeGaps(kit);
  return kit;
}

export interface CreateWorkspaceInput {
  name: string;
  kind?: WorkspaceSummary['kind'];
  description?: string;
  brand?: BrandKit;
}

export function createWorkspace(input: CreateWorkspaceInput): WorkspaceSummary {
  const base = slugify(input.name);
  let slug = base;
  let n = 2;
  while (
    fs.existsSync(workspacePath(slug)) ||
    db.prepare('SELECT 1 FROM workspaces WHERE slug = ?').get(slug)
  ) {
    slug = `${base}-${n}`;
    n += 1;
  }

  const brand = input.brand ?? blankBrand(input.name, input.description ?? '');
  brand.id = slug;
  brand.meta.updatedAt = new Date().toISOString();
  brand.meta.completeness = computeCompleteness(brand);
  brand.gaps = computeGaps(brand);

  const dir = workspacePath(slug);
  fs.mkdirSync(dir, { recursive: true });
  for (const [relative, content] of Object.entries(workspaceFiles(brand, slug))) {
    const target = path.join(dir, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
  }

  const timestamp = new Date().toISOString();
  db.prepare(
    `INSERT INTO workspaces (slug, name, kind, description, accent, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(slug) DO NOTHING`,
  ).run(
    slug,
    brand.name,
    input.kind ?? 'brand',
    input.description ?? brand.oneLiner,
    brand.visual.colors.find((c) => c.role === 'accent')?.hex ?? '#B5562A',
    timestamp,
    timestamp,
  );

  return getWorkspace(slug);
}

export function readBrand(slug: string): BrandKit {
  const file = path.join(workspacePath(slug), 'stages/04_brand_kit/output/brand.json');
  if (!fs.existsSync(file)) {
    return normalizeBrand(blankBrand(getWorkspaceRow(slug).name));
  }
  return normalizeBrand(JSON.parse(fs.readFileSync(file, 'utf8')) as BrandKit);
}

export function saveBrand(slug: string, brand: BrandKit): BrandKit {
  const dir = workspacePath(slug);
  brand.meta.updatedAt = new Date().toISOString();
  brand.meta.completeness = computeCompleteness(brand);
  brand.gaps = computeGaps(brand);
  for (const [relative, content] of Object.entries(brandEditedFiles(brand))) {
    const target = path.join(dir, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
  }
  db.prepare('UPDATE workspaces SET updated_at = ?, name = ?, accent = ? WHERE slug = ?').run(
    new Date().toISOString(),
    brand.name,
    brand.visual.colors.find((c) => c.role === 'accent')?.hex ?? '#B5562A',
    slug,
  );
  return brand;
}

export function readWorkspaceFile(slug: string, relative: string): string {
  const target = path.join(workspacePath(slug), relative);
  const base = workspacePath(slug);
  if (!target.startsWith(base)) throw new Error('Invalid path');
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) throw new Error('File not found');
  return fs.readFileSync(target, 'utf8');
}

export function writeWorkspaceFile(slug: string, relative: string, content: string): void {
  const base = workspacePath(slug);
  const target = path.resolve(base, relative);
  if (!target.startsWith(base + path.sep)) throw new Error('Invalid path');
  if (content.length > 2_000_000) throw new Error('File is too large to edit here');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
  db.prepare('UPDATE workspaces SET updated_at = ? WHERE slug = ?').run(new Date().toISOString(), slug);
  touchStageOutput(slug, relative);
}

function touchStageOutput(slug: string, relative: string): void {
  // Intentionally small: stages read from disk, so no state to update beyond
  // the workspace timestamp. This hook exists for future notifications.
  void slug;
  void relative;
}

function layerFor(relative: string): WorkspaceFile['layer'] {
  if (/^(AGENT|CLAUDE)\.md$/.test(relative)) return 0;
  if (relative === 'CONTEXT.md') return 1;
  if (/^stages\/[^/]+\/CONTEXT\.md$/.test(relative)) return 2;
  if (/^stages\/[^/]+\/output\//.test(relative) || relative.startsWith('shared/sources/uploads/')) return 4;
  return 3;
}

export function listWorkspaceFiles(slug: string): WorkspaceFile[] {
  const base = workspacePath(slug);
  const files: WorkspaceFile[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        const stat = fs.statSync(full);
        const relative = path.relative(base, full).split(path.sep).join('/');
        files.push({
          path: relative,
          name: entry.name,
          layer: layerFor(relative),
          size: stat.size,
          updatedAt: stat.mtime.toISOString(),
        });
      }
    }
  };
  if (fs.existsSync(base)) walk(base);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export interface StageWithState extends StageInfo {
  updatedAt?: string;
}

function walkRelative(dir: string, base = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkRelative(full, base));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

export function listStages(slug: string): StageWithState[] {
  const base = workspacePath(slug);
  const definitions: {
    id: string;
    name: string;
    number: string;
    job: string;
  }[] = [
    { id: '01_brand_discovery', name: 'Brand discovery', number: '01', job: 'Interview the founder. Write the brief.' },
    { id: '02_source_capture', name: 'Source capture', number: '02', job: 'Capture website, HTML, CSS, assets, papers.' },
    { id: '03_knowledge_synthesis', name: 'Knowledge synthesis', number: '03', job: 'Distill voice, offers, proof, gaps.' },
    { id: '04_brand_kit', name: 'Brand kit', number: '04', job: 'Compile the kit and design tokens.' },
    { id: '05_deliverables', name: 'Deliverables', number: '05', job: 'Generate decks, proposals, one-pagers.' },
  ];

  return definitions.map((def) => {
    const outputDir = path.join(base, 'stages', def.id, 'output');
    const outputFiles = walkRelative(outputDir).filter((p) => !p.endsWith('.gitkeep'));
    let updatedAt: string | undefined;
    for (const file of outputFiles) {
      const stat = fs.statSync(path.join(outputDir, file));
      if (!updatedAt || stat.mtime.toISOString() > updatedAt) updatedAt = stat.mtime.toISOString();
    }
    return {
      ...def,
      status: outputFiles.length ? 'has-output' : 'ready',
      inputs: [],
      outputs: [],
      contextPath: `stages/${def.id}/CONTEXT.md`,
      outputFiles: outputFiles.slice(0, 30),
      updatedAt,
    };
  });
}

export interface ContextBundle {
  stage: string;
  layers: { layer: 0 | 1 | 2 | 3 | 4; path: string; content: string }[];
  tokenEstimate: number;
}

const STAGE_REFS: Record<string, string[]> = {
  '01_brand_discovery': ['_config/interview.md', 'stages/01_brand_discovery/references'],
  '02_source_capture': ['stages/02_source_capture/references/extraction-rules.md', '_config/design-system.md'],
  '03_knowledge_synthesis': [
    '_config/voice.md',
    'stages/03_knowledge_synthesis/references/synthesis-rules.md',
  ],
  '04_brand_kit': ['_config/design-system.md', '_config/voice.md', 'stages/04_brand_kit/output/brand.json'],
  '05_deliverables': [
    '_config/voice.md',
    '_config/design-system.md',
    'stages/05_deliverables/references/deck-templates.md',
    'stages/04_brand_kit/output/brand.json',
    'stages/04_brand_kit/output/brand.md',
  ],
};

const PREVIOUS: Record<string, string> = {
  '02_source_capture': '01_brand_discovery',
  '03_knowledge_synthesis': '02_source_capture',
  '04_brand_kit': '03_knowledge_synthesis',
  '05_deliverables': '04_brand_kit',
};

/** Layered context loading, scoped by the stage contract. */
export function getContextBundle(slug: string, stageId: string): ContextBundle {
  const base = workspacePath(slug);
  const layers: ContextBundle['layers'] = [];
  const add = (relative: string, layer: 0 | 1 | 2 | 3 | 4, max = 14_000) => {
    const file = path.join(base, relative);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return;
    const content = fs.readFileSync(file, 'utf8').slice(0, max);
    layers.push({ layer, path: relative, content });
  };

  add('AGENT.md', 0);
  add('CONTEXT.md', 1);
  add(`stages/${stageId}/CONTEXT.md`, 2);

  for (const ref of STAGE_REFS[stageId] ?? []) {
    const full = path.join(base, ref);
    if (!fs.existsSync(full)) continue;
    if (fs.statSync(full).isDirectory()) {
      for (const file of fs.readdirSync(full).slice(0, 6)) add(path.posix.join(ref, file), 3, 5000);
    } else {
      add(ref, 3);
    }
  }

  const prev = PREVIOUS[stageId];
  if (prev) {
    const outDir = path.join(base, 'stages', prev, 'output');
    for (const relative of walkRelative(outDir)) {
      if (relative.endsWith('.gitkeep')) continue;
      if (/\.(png|jpe?g|webp|gif|woff2?|ico|pptx|pdf)$/i.test(relative)) continue;
      add(`stages/${prev}/output/${relative}`, 4, 8000);
    }
  }

  const tokenEstimate = Math.round(layers.reduce((sum, l) => sum + l.content.length, 0) / 4);
  return { stage: stageId, layers, tokenEstimate };
}

export function resolveInterviewAnswerField(question: InterviewQuestion): string {
  return question.field;
}

// ── Deliverables ─────────────────────────────────────────────

export function saveDeliverable(deliverable: Deliverable): void {
  db.prepare(
    `INSERT INTO deliverables (id, workspace, type, title, brief, slides, created_at, path, html_path, pptx_path, markdown_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, path = excluded.path`,
  ).run(
    deliverable.id,
    deliverable.workspace,
    deliverable.type,
    deliverable.title,
    deliverable.brief ?? null,
    deliverable.slides ?? null,
    deliverable.createdAt,
    deliverable.path,
    deliverable.htmlPath ?? null,
    deliverable.pptxPath ?? null,
    deliverable.markdownPath ?? null,
  );
  db.prepare('UPDATE workspaces SET updated_at = ? WHERE slug = ?').run(
    new Date().toISOString(),
    deliverable.workspace,
  );
}

export function listDeliverables(slug: string): Deliverable[] {
  const rows = db
    .prepare('SELECT * FROM deliverables WHERE workspace = ? ORDER BY created_at DESC')
    .all(slug) as {
    id: string;
    workspace: string;
    type: Deliverable['type'];
    title: string;
    brief?: string;
    slides?: number;
    created_at: string;
    path: string;
    html_path?: string;
    pptx_path?: string;
    markdown_path?: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    workspace: row.workspace,
    createdAt: row.created_at,
    slides: row.slides,
    path: row.path,
    htmlPath: row.html_path,
    pptxPath: row.pptx_path,
    markdownPath: row.markdown_path,
    brief: row.brief,
  }));
}

export function getDeliverable(deliverableId: string): Deliverable | undefined {
  const row = db.prepare('SELECT * FROM deliverables WHERE id = ?').get(deliverableId) as
    | {
        id: string;
        workspace: string;
        type: Deliverable['type'];
        title: string;
        brief?: string;
        slides?: number;
        created_at: string;
        path: string;
        html_path?: string;
        pptx_path?: string;
        markdown_path?: string;
      }
    | undefined;
  if (!row) return undefined;
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    workspace: row.workspace,
    createdAt: row.created_at,
    slides: row.slides,
    path: row.path,
    htmlPath: row.html_path,
    pptxPath: row.pptx_path,
    markdownPath: row.markdown_path,
    brief: row.brief,
  };
}

export function relatedKnowledge(slug: string, query: string): string {
  return searchLibrary(slug, query, 4)
    .map((hit) => `- ${hit.sourceTitle}: ${hit.excerpt.slice(0, 240)}`)
    .join('\n');
}

// ── Runs ─────────────────────────────────────────────────────

export function saveRun(run: RunRecord): void {
  db.prepare(
    `INSERT INTO runs (id, workspace, command, status, created_at, finished_at, summary, steps, events)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       status = excluded.status,
       finished_at = excluded.finished_at,
       summary = excluded.summary,
       steps = excluded.steps,
       events = excluded.events`,
  ).run(
    run.id,
    run.workspace,
    run.command,
    run.status,
    run.createdAt,
    run.finishedAt ?? null,
    run.summary ?? null,
    JSON.stringify(run.steps),
    JSON.stringify(run.events),
  );
}

export function listRuns(slug: string, limit = 30): RunRecord[] {
  const rows = db
    .prepare('SELECT * FROM runs WHERE workspace = ? ORDER BY created_at DESC LIMIT ?')
    .all(slug, limit) as {
    id: string;
    workspace: string;
    command: string;
    status: RunRecord['status'];
    created_at: string;
    finished_at?: string;
    summary?: string;
    steps: string;
    events: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    workspace: row.workspace,
    command: row.command,
    status: row.status,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
    summary: row.summary,
    steps: JSON.parse(row.steps),
    events: JSON.parse(row.events),
  }));
}

export function getRun(runId: string): RunRecord | undefined {
  const row = db.prepare('SELECT * FROM runs WHERE id = ?').get(runId) as
    | {
        id: string;
        workspace: string;
        command: string;
        status: RunRecord['status'];
        created_at: string;
        finished_at?: string;
        summary?: string;
        steps: string;
        events: string;
      }
    | undefined;
  if (!row) return undefined;
  return {
    id: row.id,
    workspace: row.workspace,
    command: row.command,
    status: row.status,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
    summary: row.summary,
    steps: JSON.parse(row.steps),
    events: JSON.parse(row.events),
  };
}

// ── Sources ──────────────────────────────────────────────────

export function listSources(slug: string) {
  const rows = db
    .prepare('SELECT * FROM sources WHERE workspace = ? ORDER BY captured_at DESC LIMIT 100')
    .all(slug) as {
    id: string;
    workspace: string;
    url?: string;
    title: string;
    kind: string;
    status: string;
    captured_at: string;
    meta: string;
    path?: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    workspace: row.workspace,
    url: row.url,
    title: row.title,
    kind: row.kind,
    status: row.status,
    capturedAt: row.captured_at,
    meta: JSON.parse(row.meta || '{}'),
    path: row.path,
  }));
}

export function getSource(sourceId: string) {
  return db.prepare('SELECT * FROM sources WHERE id = ?').get(sourceId) as
    | {
        id: string;
        workspace: string;
        url?: string;
        title: string;
        kind: string;
        status: string;
        captured_at: string;
        meta: string;
        path?: string;
      }
    | undefined;
}

export function mergeSourceMeta(sourceId: string, meta: Record<string, unknown>): void {
  const existing = getSource(sourceId);
  if (!existing) return;
  db.prepare('UPDATE sources SET meta = ? WHERE id = ?').run(
    JSON.stringify({ ...JSON.parse(existing.meta || '{}'), ...meta }),
    sourceId,
  );
}

export { addSource, searchLibrary, indexSourceText };

export function workspaceExists(slug: string): boolean {
  try {
    getWorkspaceRow(slug);
    return true;
  } catch {
    return false;
  }
}

export function countWorkspaceDirs(): number {
  return fs.existsSync(WORKSPACES_DIR)
    ? fs.readdirSync(WORKSPACES_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).length
    : 0;
}
