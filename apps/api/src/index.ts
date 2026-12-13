import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import { serve } from '@hono/node-server';
import { zipSync } from 'fflate';
import {
  applyInterviewAnswers,
  engineCitations,
  getPath,
  interview,
  now,
  type BrandKit,
} from '@fold/core';
import {
  API_TOKEN,
  APP_VERSION,
  HOST,
  PERCEPTION_URL,
  PORT,
  SITE_DIR,
  STUDIO_DIR,
  WORKSPACES_DIR,
  safeWorkspaceFile,
  workspacePath,
} from './config';
import { db } from './db';
import {
  addSource,
  createWorkspace,
  getContextBundle,
  getDeliverable,
  getSource,
  getWorkspace,
  listDeliverables,
  listRuns,
  listSources,
  listStages,
  listWorkspaceFiles,
  listWorkspaces,
  readBrand,
  readWorkspaceFile,
  relatedKnowledge,
  saveBrand,
  searchLibrary,
  workspaceExists,
  writeWorkspaceFile,
} from './lib/store';
import { deleteSource } from './lib/indexing';
import { generateDeliverable } from './lib/deck';
import { runAgent } from './lib/agent';
import { deriveBrandFromCapture } from './lib/scrape';
import { assertPublicEndpoint, fetchPublic } from './lib/network';
import { exportBrandKit, ingestPaper, ingestUpload, ingestWebsite, writeSynthesis } from './lib/ingest';
import { llmStatus } from './lib/llm';
import { ensureSeed } from './seed';
import { load as cheerioLoad } from 'cheerio';

const app = new Hono();

app.use('*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] }));

app.use('/api/*', async (c, next) => {
  if (API_TOKEN && !['GET', 'OPTIONS'].includes(c.req.method)) {
    const key = c.req.header('x-fold-key');
    if (key !== API_TOKEN) return c.json({ error: 'Unauthorized' }, 401);
  }
  await next();
});

app.onError((error, c) => {
  console.error('[api]', error);
  return c.json({ error: error.message || 'Something went wrong' }, 500);
});

function answersFromBrand(brand: BrandKit): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const question of interview) {
    const value = getPath(brand, question.field);
    if (Array.isArray(value)) {
      if (question.field === 'offerings') {
        answers[question.field] = value
          .map((offer) => {
            const item = offer as { name?: string; description?: string; price?: string };
            return `${item.name ?? ''} — ${item.description ?? ''}${item.price ? ` ${item.price}` : ''}`.trim();
          })
          .join('\n');
      } else if (question.field === 'proof') {
        answers[question.field] = value
          .map((proof) => {
            const item = proof as { value?: string; label?: string; source?: string };
            return [item.value ?? '', item.label ?? '', item.source ?? ''].join(' | ');
          })
          .join('\n');
      } else if (question.field === 'objections') {
        answers[question.field] = value
          .map((objection) => {
            const item = objection as { objection?: string; response?: string };
            return [item.objection ?? '', item.response ?? ''].join(' | ');
          })
          .join('\n');
      } else {
        answers[question.field] = value.map((item) => String(item)).join(', ');
      }
    } else if (typeof value === 'string') {
      answers[question.field] = value;
    }
  }
  return answers;
}

function requireWorkspace(slug: string) {
  if (!workspaceExists(slug)) throw new Error(`Workspace "${slug}" not found`);
  return slug;
}

// ── Health & meta ──────────────────────────────────────────────

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    name: 'Fold',
    version: APP_VERSION,
    time: now(),
    model: llmStatus(),
    local: true,
    data: { workspaces: WORKSPACES_DIR },
    workspaces: (db.prepare('SELECT COUNT(*) as n FROM workspaces').get() as { n: number }).n,
  }),
);

app.get('/api/citations', (c) => c.json({ citations: engineCitations }));

// ── Perception ────────────────────────────────────────────────
app.post('/api/perception/scrape', async (c) => {
  const body = await c.req.json<{ url?: string }>();
  const url = body?.url;
  if (!url) return c.json({ error: 'url required' }, 400);
  let safeUrl: string;
  try {
    safeUrl = (await assertPublicEndpoint(url)).href;
  } catch (error) {
    return c.json({ error: (error as Error).message }, 400);
  }
  try {
    // Prefer the optional Python perception sidecar when configured.
    if (PERCEPTION_URL) {
      try {
        const sided = await fetch(`${PERCEPTION_URL.replace(/\/$/, '')}/scrape`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: safeUrl }),
        });
        if (sided.ok) return c.json(await sided.json());
      } catch {
        /* fall through to the inline extractor */
      }
    }

    const resp = await fetchPublic(safeUrl, { headers: { 'User-Agent': 'Fold/0.1' } });
    if (!resp.ok) return c.json({ error: 'fetch failed' }, 500);
    const html = await resp.text();
    const $ = cheerioLoad(html);
    const palette: Record<string, { role: string; name: string }> = {};
    const fonts: Record<string, { role: string; name: string }> = {};
    // Extract hex colours from inline styles.
    $('[style*="color"]').each(function thisEach() {
      const el = $(this);
      const m = el.attr('style')?.match(/#[0-9a-fA-F]{6}/i);
      if (m) {
        const hex = m[0].toLowerCase();
        if (!palette[hex]) palette[hex] = { role: 'accent', name: hex };
      }
    });
    // Extract font family declarations.
    $('style').each(function thisEach() {
      const el = $(this);
      const content = el.html() || '';
      const matches = content.match(/font-family[^:]+:([^;]+)/gi);
      if (matches) {
        matches.forEach(function thisEachF(declaration: string) {
          const name = declaration.replace(/font-family:/i, '').replace(/['"]/g, '').trim();
          if (name && !fonts[name]) fonts[name] = { role: 'body', name };
        });
      }
    });
    // Extract the first usable image as a logo candidate.
    let logo = { src: '', alt: '' };
    $('img').each(function thisEachL() {
      const el = $(this);
      const src = el.attr('src');
      const alt = el.attr('alt');
      if (src && /\.(svg|png|jpg|jpeg|webp)/i.test(src)) {
        logo = { src, alt: alt || '' };
        return false;
      }
    });
    const copy = $('body').text().substring(0, 500);
    return c.json({ palette, fonts, logo, copy });
  } catch (e) {
    return c.json({ error: (e as Error).message }, 500);
  }
});

// ── Workspaces ────────────────────────────────────────────────

app.get('/api/workspaces', (c) => c.json({ workspaces: listWorkspaces() }));

app.post('/api/workspaces', async (c) => {
  const body = await c.req.json<{ name?: string; kind?: string; description?: string }>();
  const name = (body.name ?? '').trim();
  if (name.length < 2) return c.json({ error: 'Give the workspace a name.' }, 400);
  const workspace = createWorkspace({
    name,
    kind: (body.kind as 'brand' | 'research' | 'custom') ?? 'brand',
    description: body.description ?? '',
  });
  return c.json({ workspace, brand: readBrand(workspace.slug) }, 201);
});

app.get('/api/workspaces/:slug', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  return c.json({ workspace: getWorkspace(slug), brand: readBrand(slug) });
});

app.delete('/api/workspaces/:slug', (c) => {
  const slug = c.req.param('slug');
  if (!workspaceExists(slug)) return c.json({ error: 'Workspace not found' }, 404);
  db.prepare('DELETE FROM workspaces WHERE slug = ?').run(slug);
  fs.rmSync(workspacePath(slug), { recursive: true, force: true });
  return c.json({ ok: true });
});

// ── Brand kit ─────────────────────────────────────────────────

app.get('/api/workspaces/:slug/brand', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const brand = readBrand(slug);
  return c.json({ brand, completeness: brand.meta.completeness, gaps: brand.gaps });
});

app.put('/api/workspaces/:slug/brand', async (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const body = await c.req.json<BrandKit | { brand: BrandKit }>();
  const brand = (body as { brand?: BrandKit }).brand ?? (body as BrandKit);
  if (!brand || typeof brand !== 'object') return c.json({ error: 'brand required' }, 400);
  const saved = saveBrand(slug, brand);
  return c.json({ brand: saved });
});

// ── Interview ─────────────────────────────────────────────────

app.get('/api/workspaces/:slug/interview', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const brand = readBrand(slug);
  return c.json({
    questions: interview,
    answers: answersFromBrand(brand),
    completeness: brand.meta.completeness,
    gaps: brand.gaps,
  });
});

app.post('/api/workspaces/:slug/interview', async (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const body = await c.req.json<{ answers?: Record<string, string> }>();
  const answers = body.answers ?? {};
  const brand = applyInterviewAnswers(readBrand(slug), answers);
  const saved = saveBrand(slug, brand);
  writeSynthesis(slug, saved);
  return c.json({ brand: saved, completeness: saved.meta.completeness, gaps: saved.gaps });
});

// ── Sources & ingestion ───────────────────────────────────────

app.get('/api/workspaces/:slug/sources', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  return c.json({ sources: listSources(slug) });
});

app.post('/api/workspaces/:slug/ingest', async (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const body = await c.req.json<{ url?: string; mode?: 'site' | 'paper'; buildKit?: boolean }>();
  const url = (body.url ?? '').trim();
  if (!url) return c.json({ error: 'url required' }, 400);
  const result =
    body.mode === 'paper'
      ? await ingestPaper(slug, url)
      : await ingestWebsite(slug, url, { buildKit: body.buildKit ?? true });
  return c.json({
    sources: listSources(slug),
    brand: result.brand,
    title: result.title,
    sourceId: result.sourceId,
  });
});

app.post('/api/workspaces/:slug/sources', async (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const contentType = c.req.header('content-type') ?? '';

  if (contentType.includes('multipart/form-data')) {
    const body = await c.req.parseBody();
    const values = body.file;
    const files = (Array.isArray(values) ? values : [values]).filter(
      (value): value is File => value instanceof File,
    );
    if (!files.length) return c.json({ error: 'No files attached.' }, 400);
    const ingested = [];
    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      ingested.push(
        await ingestUpload(slug, { name: file.name, type: file.type, buffer }),
      );
    }
    return c.json({ sources: listSources(slug), ingested });
  }

  const body = await c.req.json<{ text?: string; title?: string; kind?: string }>();
  const text = (body.text ?? '').trim();
  if (!text) return c.json({ error: 'text required' }, 400);
  const sourceId = addSource({
    workspace: slug,
    title: (body.title ?? 'Note').trim() || 'Note',
    kind: body.kind ?? 'note',
    text,
  });
  return c.json({ sourceId, sources: listSources(slug) });
});

app.get('/api/workspaces/:slug/sources/:id', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const source = getSource(c.req.param('id'));
  if (!source || source.workspace !== slug) return c.json({ error: 'Source not found' }, 404);

  let content = '';
  if (source.path) {
    try {
      const target = safeWorkspaceFile(slug, source.path);
      if (fs.existsSync(target) && fs.statSync(target).isFile()) {
        content = fs.readFileSync(target, 'utf8');
      }
    } catch {
      /* fall back to indexed chunks */
    }
  }

  const chunks = db
    .prepare('SELECT text, position FROM chunks WHERE source_id = ? ORDER BY position ASC')
    .all(source.id) as { text: string; position: number }[];
  if (!content) content = chunks.map((chunk) => chunk.text).join('\n\n');

  return c.json({
    source: {
      id: source.id,
      workspace: source.workspace,
      url: source.url,
      title: source.title,
      kind: source.kind,
      status: source.status,
      capturedAt: source.captured_at,
      meta: JSON.parse(source.meta || '{}'),
      path: source.path,
    },
    content,
    chunks,
  });
});

app.delete('/api/workspaces/:slug/sources/:id', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const source = getSource(c.req.param('id'));
  if (!source || source.workspace !== slug) return c.json({ error: 'Source not found' }, 404);
  deleteSource(source.id);
  return c.json({ ok: true, sources: listSources(slug) });
});

app.get('/api/workspaces/:slug/search', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const query = c.req.query('q') ?? '';
  return c.json({ query, hits: searchLibrary(slug, query, 12) });
});

// ── Files ─────────────────────────────────────────────────────

app.get('/api/workspaces/:slug/files', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  return c.json({ files: listWorkspaceFiles(slug) });
});

app.get('/api/workspaces/:slug/file', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const relative = c.req.query('path') ?? '';
  if (!relative) return c.json({ error: 'path required' }, 400);
  return c.json({ path: relative, content: readWorkspaceFile(slug, relative) });
});

app.put('/api/workspaces/:slug/file', async (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const body = await c.req.json<{ path?: string; content?: string }>();
  if (!body.path) return c.json({ error: 'path required' }, 400);
  writeWorkspaceFile(slug, body.path, body.content ?? '');
  return c.json({ ok: true, savedAt: now() });
});

app.get('/api/workspaces/:slug/raw', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const relative = c.req.query('path') ?? '';
  if (!relative) return c.json({ error: 'path required' }, 400);
  const target = safeWorkspaceFile(slug, relative);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return c.json({ error: 'File not found' }, 404);
  }
  return new Response(fs.readFileSync(target), {
    headers: {
      'content-type': mimeFor(target),
      'content-disposition': `inline; filename="${encodeURIComponent(path.basename(target))}"`,
      'cache-control': 'no-cache',
    },
  });
});

// ── Stages ────────────────────────────────────────────────────

app.get('/api/workspaces/:slug/stages', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  return c.json({ stages: listStages(slug) });
});

app.get('/api/workspaces/:slug/context/:stage', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  return c.json(getContextBundle(slug, c.req.param('stage')));
});

app.post('/api/workspaces/:slug/stages/:stage/run', async (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const stage = c.req.param('stage');
  const body = await c.req.json<{ url?: string; brief?: string; type?: 'deck' | 'proposal'; slides?: number }>();
  const brand = readBrand(slug);

  if (stage === '01_brand_discovery') {
    saveBrand(slug, brand);
    return c.json({
      ok: true,
      message: brand.gaps.length
        ? `${brand.gaps.length} gaps still open. The interview is the fastest way to close them.`
        : 'The brief is complete. Nothing is waiting on the founder.',
      gaps: brand.gaps,
    });
  }

  if (stage === '02_source_capture') {
    const url = (body.url ?? brand.website ?? '').trim();
    if (!url) return c.json({ error: 'Add a website URL to capture.' }, 400);
    const result = await ingestWebsite(slug, url, { buildKit: true });
    return c.json({
      ok: true,
      message: `Captured ${result.title || url}. The palette, type, and copy are on disk.`,
      sourceId: result.sourceId,
      paths: result.paths,
    });
  }

  if (stage === '03_knowledge_synthesis') {
    const paths = writeSynthesis(slug, brand);
    return c.json({ ok: true, message: 'Synthesis, voice, and gaps rewritten from the kit.', paths });
  }

  if (stage === '04_brand_kit') {
    const saved = saveBrand(slug, brand);
    return c.json({
      ok: true,
      message: `The kit is ${saved.meta.completeness}% complete.`,
      completeness: saved.meta.completeness,
      gaps: saved.gaps,
    });
  }

  if (stage === '05_deliverables') {
    const result = await generateDeliverable({
      workspace: slug,
      type: body.type ?? 'deck',
      brief: body.brief,
      slides: body.slides,
      knowledge: relatedKnowledge(slug, body.brief || brand.oneLiner || brand.name),
    });
    return c.json({
      ok: true,
      message: `${result.deliverable.title} is ready.`,
      deliverable: result.deliverable,
    });
  }

  return c.json({ error: `Unknown stage "${stage}"` }, 404);
});

// ── Deliverables ──────────────────────────────────────────────

app.get('/api/workspaces/:slug/deliverables', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  return c.json({ deliverables: listDeliverables(slug) });
});

app.post('/api/workspaces/:slug/deliverables', async (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const body = await c.req.json<{
    type?: 'deck' | 'proposal';
    brief?: string;
    slides?: number;
  }>();
  const brand = readBrand(slug);
  const result = await generateDeliverable({
    workspace: slug,
    type: body.type ?? 'deck',
    brief: body.brief,
    slides: body.slides,
    knowledge: relatedKnowledge(slug, body.brief || brand.oneLiner || brand.name),
  });
  return c.json({ deliverable: result.deliverable }, 201);
});

app.get('/api/deliverables/:id', (c) => {
  const deliverable = getDeliverable(c.req.param('id'));
  if (!deliverable) return c.json({ error: 'Deliverable not found' }, 404);
  let markdown = '';
  if (deliverable.markdownPath) {
    try {
      markdown = readWorkspaceFile(deliverable.workspace, deliverable.markdownPath);
    } catch {
      /* the markdown companion is optional */
    }
  }
  return c.json({ deliverable, markdown });
});

app.get('/api/deliverables/:id/preview', (c) => {
  const deliverable = getDeliverable(c.req.param('id'));
  if (!deliverable) return c.json({ error: 'Deliverable not found' }, 404);

  const wantsPptx = c.req.query('file') === 'pptx' || c.req.query('pptx') === '1';
  const download = c.req.query('download') === '1' || wantsPptx;
  const relative = wantsPptx
    ? deliverable.pptxPath
    : deliverable.htmlPath ?? deliverable.path;

  if (!relative) return c.json({ error: 'This deliverable has no preview file.' }, 404);
  const target = safeWorkspaceFile(deliverable.workspace, relative);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return c.json({ error: 'Preview file not found on disk.' }, 404);
  }

  return new Response(fs.readFileSync(target), {
    headers: {
      'content-type': mimeFor(target),
      'content-disposition': `${download ? 'attachment' : 'inline'}; filename="${encodeURIComponent(
        path.basename(target),
      )}"`,
      'cache-control': 'no-cache',
    },
  });
});

// ── Agent stream ──────────────────────────────────────────────

app.post('/api/agent/run', async (c) => {
  const body = await c.req.json<{ command?: string; workspace?: string; native?: boolean }>();
  const command = (body.command ?? '').trim();
  const workspace = body.workspace ?? '';
  if (!command) return c.json({ error: 'Tell Clerk what to do.' }, 400);
  if (!workspaceExists(workspace)) {
    return c.json({ error: `Workspace "${workspace}" not found` }, 404);
  }

  return streamSSE(c, async (stream) => {
    try {
      await runAgent({ command, workspace, native: body.native }, async (event) => {
        await stream.writeSSE({ event: event.type, data: JSON.stringify(event) });
      });
    } catch (error) {
      const message = (error as Error).message || 'The run stopped unexpectedly.';
      await stream.writeSSE({
        event: 'run.done',
        data: JSON.stringify({
          type: 'run.done',
          at: now(),
          message,
          data: { summary: message, status: 'error', artifacts: [] },
        }),
      });
    }
  });
});

app.get('/api/runs', (c) => {
  const workspace = c.req.query('workspace') ?? '';
  if (!workspaceExists(workspace)) return c.json({ runs: [] });
  return c.json({ runs: listRuns(workspace) });
});

// ── Export ────────────────────────────────────────────────────

app.get('/api/workspaces/:slug/export', (c) => {
  const slug = requireWorkspace(c.req.param('slug'));
  const { filename, files } = exportBrandKit(slug);
  const zip = zipSync(files);
  return new Response(zip, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="${filename}"`,
      'content-length': String(zip.byteLength),
    },
  });
});

// ── Static: studio at /app, marketing site at / ───────────────

app.get('/app', (c) => c.redirect('/app/'));
app.get('/app/*', (c) =>
  serveStaticFile(c, STUDIO_DIR, c.req.path.replace(/^\/app\/?/, ''), true),
);
app.get('/', (c) => serveStaticFile(c, SITE_DIR, 'index.html', false));
app.get('*', (c) => serveStaticFile(c, SITE_DIR, c.req.path.replace(/^\//, ''), true));

function mimeFor(file: string): string {
  const ext = path.extname(file).toLowerCase();
  const types: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.pdf': 'application/pdf',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.zip': 'application/zip',
    '.md': 'text/markdown; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
  };
  return types[ext] ?? 'application/octet-stream';
}

function serveStaticFile(
  c: { json: (body: unknown, status: 404) => Response },
  base: string,
  relative: string,
  spa: boolean,
): Response {
  const root = path.resolve(base);
  const target = path.resolve(root, relative || 'index.html');
  if (target === root || target.startsWith(root + path.sep)) {
    if (fs.existsSync(target) && fs.statSync(target).isFile()) {
      return new Response(fs.readFileSync(target), {
        headers: {
          'content-type': mimeFor(target),
          'cache-control': target.endsWith('index.html') ? 'no-cache' : 'public, max-age=300',
        },
      });
    }
  }
  if (spa) {
    const index = path.join(root, 'index.html');
    if (fs.existsSync(index)) {
      return new Response(fs.readFileSync(index), {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
      });
    }
  }
  return c.json(
    {
      error: 'Not built yet',
      hint: 'Run `pnpm build` to build the site and studio, or use the Vite dev servers.',
    },
    404,
  );
}

await ensureSeed();

serve({ fetch: app.fetch, port: PORT, hostname: HOST }, (info) => {
  console.log(`\n  Fold API + site  →  http://localhost:${info.port}`);
  console.log(`  Studio           →  http://localhost:${info.port}/app/`);
  console.log(
    `  Model            →  ${
      llmStatus().configured ? `${llmStatus().provider} · ${llmStatus().model}` : 'local router (no model configured)'
    }`,
  );
  console.log(`  Workspaces       →  ${WORKSPACES_DIR}\n`);
});
