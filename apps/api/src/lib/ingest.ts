import fs from 'node:fs';
import path from 'node:path';
import {
  canonicalUrl,
  hostOf,
  slugify,
  truncate,
  type BrandKit,
  type SiteCapture,
} from '@fold/core';
import { workspacePath } from '../config';
import { captureArxiv, captureSite, deriveBrandFromCapture } from './scrape';
import {
  addSource,
  indexSourceText,
  listSources,
  readBrand,
  saveBrand,
} from './store';

export interface IngestResult {
  sourceId: string;
  title: string;
  url?: string;
  capture?: SiteCapture;
  paths: string[];
  brand?: BrandKit;
}

function dirs(slug: string) {
  const base = workspacePath(slug);
  return {
    base,
    capture: path.join(base, 'stages/02_source_capture/output'),
    assets: path.join(base, 'stages/02_source_capture/output/assets'),
    synthesis: path.join(base, 'stages/03_knowledge_synthesis/output'),
    shared: path.join(base, 'shared/sources'),
    uploads: path.join(base, 'shared/sources/uploads'),
  };
}

function registerIndex(slug: string, entry: Record<string, unknown>): void {
  const indexFile = path.join(dirs(slug).shared, 'sources.json');
  let index: { sources: unknown[] } = { sources: [] };
  try {
    index = JSON.parse(fs.readFileSync(indexFile, 'utf8')) as { sources: unknown[] };
  } catch {
    /* first source */
  }
  index.sources = [
    entry,
    ...index.sources.filter(
      (s) => canonicalUrl((s as { url?: string }).url ?? '') !== canonicalUrl(String(entry.url ?? '')),
    ),
  ].slice(0, 60);
  fs.mkdirSync(path.dirname(indexFile), { recursive: true });
  fs.writeFileSync(indexFile, JSON.stringify(index, null, 2), 'utf8');
}

export function captureToMarkdown(capture: SiteCapture): string {
  const colors = capture.colors
    .slice(0, 10)
    .map((c) => `| ${c.hex} | ${c.count} | ${c.where} |`)
    .join('\n');
  const fonts = capture.fonts.map((f) => `- **${f.family}** — ${f.source}`).join('\n');
  return `# Capture — ${capture.title}

**URL:** ${capture.finalUrl}
**Captured:** ${capture.fetchedAt}
**Status:** ${capture.status}
**Title:** ${capture.title}
**Description:** ${capture.description}

## Headlines

${capture.headlines.map((h) => `- ${h}`).join('\n') || '_None._'}

## Palette evidence

| Hex | Uses | Where |
| --- | --- | --- |
${colors || '| — | — | No colours found |'}

## CSS custom properties

${Object.entries(capture.cssVariables).slice(0, 40).map(([k, v]) => `- \`${k}\`: ${v}`).join('\n') || '_None captured._'}

## Typography

${fonts || '_None captured._'}

## Navigation

${capture.links.slice(0, 12).map((l) => `- [${l.label}](${l.href})`).join('\n') || '_None._'}

## Copy

${capture.paragraphs.slice(0, 8).map((p) => `> ${truncate(p, 400)}`).join('\n\n') || '_None._'}

## Notes

${capture.notes.map((n) => `- ${n}`).join('\n') || '- Clean capture.'}
`;
}

export function synthesisMarkdown(brand: BrandKit): string {
  return `# Synthesis — ${brand.name}

> Stage 03 output. Produced from the founder brief and live sources.
> Human edits to this file should be folded back into \`brand.json\`.

## Positioning

- **Who:** ${brand.audience.join(', ') || 'To be interviewed.'}
- **What:** ${brand.oneLiner || 'To be interviewed.'}
- **Why:** ${brand.mission || brand.tagline || 'To be interviewed.'}
- **Against:** ${brand.competitors.join(', ') || 'Not yet named.'}

## Offer ladder

${brand.offerings.map((o) => `- **${o.name}**${o.price ? ` — ${o.price}` : ''}: ${o.description}`).join('\n') || '_No offers captured._'}

## Proof on record

${brand.proof.map((p) => `- ${p.value} — ${p.label}${p.source ? ` (${p.source})` : ''}`).join('\n') || '_No proof captured. Do not invent._'}

## Voice

**Tone:** ${brand.voice.tone.join(', ') || '—'}

${brand.voice.do.map((d) => `- ${d}`).join('\n')}

## Gaps

${brand.gaps.map((g) => `- [ ] ${g}`).join('\n') || '- None.'}

## Handling notes

- Colour roles are inferred from CSS frequency and named variables. Confirm the accent.
- Licensed fonts are named for reference; an open fallback renders deliverables.
- Audience phrases come from published copy, not interviews. Verify before a pitch.
`;
}

export function writeSynthesis(slug: string, brand: BrandKit): string[] {
  const d = dirs(slug);
  fs.mkdirSync(d.synthesis, { recursive: true });
  const paths = [
    path.join(d.synthesis, 'synthesis.md'),
    path.join(d.synthesis, 'voice.md'),
    path.join(d.synthesis, 'gaps.md'),
  ];
  fs.writeFileSync(paths[0], synthesisMarkdown(brand), 'utf8');
  fs.writeFileSync(
    paths[1],
    `# Voice — ${brand.name}\n\n${brand.voice.tone.map((t) => `- ${t}`).join('\n')}\n\n> ${brand.voice.sample || '_Add a sample._'}\n\n## Do\n\n${brand.voice.do.map((d) => `- ${d}`).join('\n')}\n\n## Don’t\n\n${brand.voice.dont.map((d) => `- ${d}`).join('\n')}\n`,
    'utf8',
  );
  fs.writeFileSync(paths[2], `# Gaps\n\n${brand.gaps.map((g) => `- [ ] ${g}`).join('\n')}\n`, 'utf8');
  return paths.map((p) => path.relative(d.base, p).split(path.sep).join('/'));
}

export async function ingestWebsite(
  slug: string,
  url: string,
  options: { buildKit?: boolean } = {},
): Promise<IngestResult> {
  const d = dirs(slug);
  fs.mkdirSync(d.assets, { recursive: true });
  const capture = await captureSite(url, { downloadAssetsTo: d.assets });
  fs.mkdirSync(d.capture, { recursive: true });
  const jsonPath = path.join(d.capture, 'site-capture.json');
  const mdPath = path.join(d.capture, 'site-capture.md');
  fs.writeFileSync(jsonPath, JSON.stringify(capture, null, 2), 'utf8');
  fs.writeFileSync(mdPath, captureToMarkdown(capture), 'utf8');

  const host = hostOf(capture.finalUrl);
  const notePath = path.join(d.shared, `${slugify(host)}.md`);
  fs.mkdirSync(d.shared, { recursive: true });
  fs.writeFileSync(notePath, captureToMarkdown(capture), 'utf8');
  const text = `${capture.title}\n\n${capture.description}\n\n${capture.text}`;
  const existing = listSources(slug).find(
    (s) => canonicalUrl(s.url ?? '') === canonicalUrl(capture.finalUrl),
  );
  const sourceId = existing
    ? (indexSourceText(existing.id, text), existing.id)
    : addSource({
        workspace: slug,
        url: capture.finalUrl,
        title: capture.title || host,
        kind: 'website',
        path: path.relative(d.base, notePath).split(path.sep).join('/'),
        text,
        meta: { status: capture.status, colors: capture.colors.length, fonts: capture.fonts.length },
      });
  registerIndex(slug, {
    url: capture.finalUrl,
    title: capture.title,
    kind: 'website',
    capturedAt: capture.fetchedAt,
    note: path.relative(d.base, notePath).split(path.sep).join('/'),
  });

  let brand: BrandKit | undefined;
  if (options.buildKit) {
    const base = readBrand(slug);
    brand = saveBrand(slug, deriveBrandFromCapture(capture, base));
    writeSynthesis(slug, brand);
  }

  return {
    sourceId,
    title: capture.title,
    url: capture.finalUrl,
    capture,
    brand,
    paths: [
      path.relative(d.base, jsonPath).split(path.sep).join('/'),
      path.relative(d.base, mdPath).split(path.sep).join('/'),
      path.relative(d.base, notePath).split(path.sep).join('/'),
    ],
  };
}

export async function ingestPaper(slug: string, url: string): Promise<IngestResult> {
  const d = dirs(slug);
  const { capture, note, meta } = await captureArxiv(url);
  const notePath = path.join(d.shared, `${slugify(meta.arxivId || capture.title)}.md`);
  fs.mkdirSync(d.shared, { recursive: true });
  fs.writeFileSync(notePath, note, 'utf8');
  fs.writeFileSync(path.join(d.capture, 'paper-capture.json'), JSON.stringify(capture, null, 2), 'utf8');
  const existing = listSources(slug).find(
    (s) => canonicalUrl(s.url ?? '') === canonicalUrl(capture.finalUrl),
  );
  const sourceId = existing
    ? (indexSourceText(existing.id, note), existing.id)
    : addSource({
        workspace: slug,
        url: capture.finalUrl,
        title: capture.title,
        kind: 'paper',
        path: path.relative(d.base, notePath).split(path.sep).join('/'),
        text: note,
        meta,
      });
  registerIndex(slug, {
    url: capture.finalUrl,
    title: capture.title,
    kind: 'paper',
    capturedAt: capture.fetchedAt,
    note: path.relative(d.base, notePath).split(path.sep).join('/'),
  });
  const brand = readBrand(slug);
  brand.sources = [
    { url: capture.finalUrl, title: capture.title, capturedAt: new Date().toISOString(), kind: 'paper' },
    ...brand.sources.filter((s) => canonicalUrl(s.url) !== canonicalUrl(capture.finalUrl)),
  ];
  saveBrand(slug, brand);
  return {
    sourceId,
    title: capture.title,
    url: capture.finalUrl,
    capture,
    paths: [path.relative(d.base, notePath).split(path.sep).join('/')],
    brand,
  };
}

export async function ingestUpload(
  slug: string,
  file: { name: string; type: string; buffer: Buffer },
): Promise<IngestResult> {
  const d = dirs(slug);
  fs.mkdirSync(d.uploads, { recursive: true });
  const safeName = `${Date.now().toString(36)}-${slugify(file.name.replace(/\.[^.]+$/, ''))}${path.extname(file.name).slice(0, 8)}`;
  const filePath = path.join(d.uploads, safeName);
  fs.writeFileSync(filePath, file.buffer);

  let text = '';
  let kind = 'upload';
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    kind = 'paper';
    try {
      const { extractText, getDocumentProxy } = await import('unpdf');
      const pdf = await getDocumentProxy(new Uint8Array(file.buffer));
      const result = await extractText(pdf, { mergePages: true });
      const extracted = result.text as string | string[];
      text = Array.isArray(extracted) ? extracted.join('\n\n') : extracted;
    } catch (error) {
      text = `PDF uploaded (${file.name}). Text extraction failed: ${(error as Error).message}`;
    }
  } else if (file.type.startsWith('text/') || /\.(md|txt|csv|json|html)$/i.test(file.name)) {
    text = file.buffer.toString('utf8');
  } else if (file.type.startsWith('image/')) {
    kind = 'asset';
    const dataUri = `data:${file.type};base64,${file.buffer.toString('base64')}`;
    if (/logo|mark/i.test(file.name) && file.buffer.byteLength < 2_500_000) {
      const brand = readBrand(slug);
      brand.visual.assets.logo = dataUri;
      brand.visual.assets.logoDataUri = dataUri;
      saveBrand(slug, brand);
    }
    text = `Image asset uploaded: ${file.name}`;
  } else {
    text = `Binary file uploaded: ${file.name} (${file.type || 'unknown type'}, ${file.buffer.byteLength} bytes).`;
  }

  const relative = path.relative(d.base, filePath).split(path.sep).join('/');
  const existing = listSources(slug).find((s) => s.path === relative);
  const sourceId = existing
    ? (indexSourceText(existing.id, text), existing.id)
    : addSource({
        workspace: slug,
        title: file.name,
        kind,
        path: relative,
        text,
        meta: { mime: file.type, bytes: file.buffer.byteLength },
      });
  registerIndex(slug, {
    url: `fold://upload/${safeName}`,
    title: file.name,
    kind,
    capturedAt: new Date().toISOString(),
    note: relative,
  });
  return { sourceId, title: file.name, paths: [relative] };
}

export function exportBrandKit(slug: string): { filename: string; files: Record<string, Uint8Array> } {
  const base = workspacePath(slug);
  const d = dirs(slug);
  const wanted = [
    'AGENT.md',
    'CONTEXT.md',
    '_config/voice.md',
    '_config/design-system.md',
    '_config/interview.md',
    '_config/principles.md',
    'stages/01_brand_discovery/output/brand-brief.md',
    'stages/02_source_capture/output/site-capture.json',
    'stages/02_source_capture/output/site-capture.md',
    'stages/03_knowledge_synthesis/output/synthesis.md',
    'stages/03_knowledge_synthesis/output/voice.md',
    'stages/03_knowledge_synthesis/output/gaps.md',
    'stages/04_brand_kit/output/brand.json',
    'stages/04_brand_kit/output/brand.md',
    'stages/04_brand_kit/output/design-system.css',
    'stages/04_brand_kit/output/gaps.md',
  ];
  const deliverableDir = path.join(base, 'stages/05_deliverables/output');
  if (fs.existsSync(deliverableDir)) {
    for (const file of fs.readdirSync(deliverableDir)) {
      wanted.push(`stages/05_deliverables/output/${file}`);
    }
  }
  const files: Record<string, Uint8Array> = {};
  const encoder = new TextEncoder();
  const manifest: string[] = [];
  for (const relative of wanted) {
    const target = path.join(base, relative);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) continue;
    const buffer = fs.readFileSync(target);
    files[relative] = new Uint8Array(buffer);
    manifest.push(relative);
  }
  files['README.txt'] = encoder.encode(
    `Fold brand kit — ${slug}\nExported ${new Date().toISOString()}\n\nThis folder follows the Interpretable Context Methodology.\nStart at AGENT.md (layer 0), then CONTEXT.md (layer 1), then a stage's CONTEXT.md (layer 2).\n\nFiles:\n${manifest.join('\n')}\n`,
  );
  // Include downloaded visual assets if they are small.
  const assetsDir = d.assets;
  if (fs.existsSync(assetsDir)) {
    for (const file of fs.readdirSync(assetsDir).slice(0, 8)) {
      const target = path.join(assetsDir, file);
      const stat = fs.statSync(target);
      if (stat.isFile() && stat.size < 2_500_000) {
        files[`assets/${file}`] = new Uint8Array(fs.readFileSync(target));
      }
    }
  }
  return { filename: `fold-${slug}-brand-kit.zip`, files };
}
