import fs from 'node:fs';
import path from 'node:path';
import {
  brandSlugFromUrl,
  canonicalUrl,
  computeCompleteness,
  hostOf,
  id,
  now,
  slugify,
  titleFromUrl,
  truncate,
  type AgentEvent,
  type AgentStep,
  type BrandKit,
  type CursorZone,
  type RunRecord,
  type SiteCapture,
} from '@fold/core';
import { workspacePath } from '../config';
import { captureArxiv, captureSite, deriveBrandFromCapture } from './scrape';
import {
  addSource,
  createWorkspace,
  getContextBundle,
  getWorkspace,
  indexSourceText,
  listSources,
  readBrand,
  relatedKnowledge,
  saveBrand,
  saveRun,
  searchLibrary,
} from './store';
import { generateDeliverable } from './deck';
import { llmStatus, complete, completeJson } from './llm';
import { blankBrand } from './store';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface AgentRunOptions {
  command: string;
  workspace: string;
  native?: boolean;
}

interface PlannedStep {
  tool: string;
  title: string;
  detail: string;
  args?: Record<string, unknown>;
}

interface RunContext {
  workspace: string;
  brand: BrandKit;
  capture?: SiteCapture;
  summary: string[];
  artifacts: { kind: string; label: string; path?: string; url?: string }[];
  navigate?: { view: string; workspace: string };
  doneMessage?: string;
}

const TOOL_CURSOR: Record<string, CursorZone> = {
  create_workspace: 'folder',
  open_browser: 'address',
  capture_site: 'page',
  capture_paper: 'page',
  build_kit: 'brand',
  interview: 'brand',
  search_library: 'library',
  generate_deck: 'studio',
  generate_proposal: 'studio',
  synthesize: 'brand',
  answer: 'console',
  message: 'console',
  'desktop.open_url': 'address',
};

const urlPattern = /((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s)\]>,]*)?)/gi;

function extractUrls(command: string): string[] {
  const found: string[] = [];
  for (const match of command.matchAll(urlPattern)) {
    let raw = match[1].replace(/[.,;:!?)]+$/, '');
    if (!raw || /^\d/.test(raw)) continue;
    if (!raw.startsWith('http')) raw = `https://${raw}`;
    try {
      const url = new URL(raw);
      if (!/\.(png|jpg|jpeg|webp|gif|svg|pdf)$/i.test(url.pathname)) {
        found.push(url.href);
      }
    } catch {
      /* ignore */
    }
  }
  return [...new Set(found)].slice(0, 3);
}

function explicitName(command: string): string | undefined {
  const called = command.match(/(?:called|named|for)\s+["“]?([A-Z][A-Za-z0-9&.' ]{1,32})["”]?/);
  if (!called) return undefined;
  const candidate = called[1].trim();
  if (/^(my|the|a|an|buddy|friend|client|team|company|brand|deck|slides|proposal)$/i.test(candidate)) return undefined;
  return candidate;
}

function isNewWorkspace(command: string): boolean {
  return /(new folder|new workspace|create (a )?(new )?(folder|workspace)|start (a )?(new )?(folder|workspace)|make (a )?(new )?(folder|workspace))/i.test(
    command,
  );
}

function localPlan(command: string, brand: BrandKit): PlannedStep[] {
  const steps: PlannedStep[] = [];
  const urls = extractUrls(command);
  const wantsDeck = /\b(deck|slide|slides|presentation|pitch)\b/i.test(command);
  const wantsProposal = /\bproposal|one[- ]pager|sow|statement of work\b/i.test(command);
  const wantsSearch = /\b(search|find|look up|what do (i|we) know|knowledge)\b/i.test(command);
  const wantsGaps = /\b(gap|gaps|missing|incomplete|interview|what do you need|what else)\b/i.test(command);
  const wantsNew = isNewWorkspace(command);

  if (wantsNew) {
    const name = explicitName(command) ?? (urls[0] ? titleFromUrl(urls[0]) : 'New brand');
    steps.push({
      tool: 'create_workspace',
      title: `Create the ${name} workspace`,
      detail: 'Numbered ICM folders, stage contracts, interview, and a blank brand kit.',
      args: { name },
    });
  }

  if (urls.length) {
    steps.push({
      tool: 'open_browser',
      title: `Open ${hostOf(urls[0])}`,
      detail: 'Clerk points the browser at the page and reads the rendered document.',
      args: { url: urls[0] },
    });
  }

  for (const url of urls) {
    const isPaper = /arxiv\.org|doi\.org|\.pdf(?:$|\?)/i.test(url);
    steps.push({
      tool: isPaper ? 'capture_paper' : 'capture_site',
      title: isPaper ? 'Capture the paper' : `Capture ${hostOf(url)}`,
      detail: isPaper
        ? 'Title, authors, abstract, and a citable note in the library.'
        : 'HTML, CSS, palette, type, logo, copy, proof, and calls to action.',
      args: { url },
    });
  }

  if (urls.some((url) => !/arxiv\.org|doi\.org|\.pdf(?:$|\?)/i.test(url))) {
    steps.push({
      tool: 'build_kit',
      title: 'Assemble the brand kit',
      detail: 'Turn the capture into an editable kit, tokens, voice, and a list of gaps.',
      args: {},
    });
  }

  if (wantsDeck) {
    const countMatch = command.match(/(\d{1,2})\s*(?:slide|page)/i);
    steps.push({
      tool: 'generate_deck',
      title: 'Build the deck',
      detail: 'Write the arc, render the HTML deck, and export an editable PPTX.',
      args: { slides: countMatch ? Number(countMatch[1]) : 10, brief: command },
    });
  }

  if (wantsProposal) {
    steps.push({
      tool: 'generate_proposal',
      title: 'Draft the proposal',
      detail: 'A one-page proposal in the brand’s voice, with scope, proof, and next step.',
      args: { brief: command },
    });
  }

  if (wantsSearch && !urls.length) {
    const query =
      command.match(/(?:search|find|look up|about)\s+(.+?)(?:\s+(?:in|from|across)\b|$)/i)?.[1] ??
      brand.keywords.slice(0, 3).join(' ') ??
      brand.name;
    steps.push({
      tool: 'search_library',
      title: 'Search the knowledge base',
      detail: `Look for “${truncate(query, 50)}” across captured sources.`,
      args: { query: query.trim() },
    });
  }

  if (wantsGaps && !urls.length) {
    steps.push({
      tool: 'interview',
      title: 'Audit the brand kit',
      detail: 'Read the kit, rank what is missing, and prepare the next interview round.',
      args: {},
    });
  }

  return steps;
}

async function llmPlan(command: string, brand: BrandKit): Promise<PlannedStep[] | null> {
  if (!llmStatus().configured) return null;
  try {
    const plan = await completeJson<{ steps: { tool: string; title?: string; detail?: string; args?: Record<string, unknown> }[] }>({
      system:
        'You are Clerk, a computer-use agent inside Fold. Fold is folder-native: numbered ICM stages, markdown contracts, human review. You plan short sequences of tool calls. Never invent URLs; only use URLs in the command. Return JSON only.',
      prompt: `User command: ${command}

Current workspace: ${brand.name}
Website: ${brand.website || 'unknown'}
Known: ${brand.oneLiner || 'not yet described'}
Missing: ${brand.gaps.slice(0, 5).join('; ') || 'none'}

Available tools:
- create_workspace {name}
- open_browser {url}
- capture_site {url}
- capture_paper {url}
- build_kit {}
- generate_deck {brief, slides}
- generate_proposal {brief}
- search_library {query}
- interview {}
- message {text}

Return {"steps":[{"tool":"...","title":"...","detail":"...","args":{}}]}.
Use 1–4 steps. Prefer the local pipeline when it fits. If the command is a
question, use message with a direct answer grounded in known facts. If it asks
for something Fold cannot do, use message to say so and propose the nearest
real workflow.`,
      maxTokens: 900,
      temperature: 0.2,
    });
    const allowed = new Set([
      'create_workspace',
      'open_browser',
      'capture_site',
      'capture_paper',
      'build_kit',
      'generate_deck',
      'generate_proposal',
      'search_library',
      'interview',
      'message',
    ]);
    return (plan.steps ?? [])
      .filter((step) => allowed.has(step.tool))
      .slice(0, 5)
      .map((step) => ({
        tool: step.tool,
        title: step.title ?? step.tool.replaceAll('_', ' '),
        detail: step.detail ?? '',
        args: step.args ?? {},
      }));
  } catch (error) {
    console.warn('[agent] plan failed:', (error as Error).message);
    return null;
  }
}

function captureMarkdown(capture: SiteCapture): string {
  const colors = capture.colors
    .slice(0, 8)
    .map((c) => `- ${c.hex} · ${c.count} uses · ${c.where}`)
    .join('\n');
  const fonts = capture.fonts.map((f) => `- ${f.family} (${f.source})`).join('\n');
  const links = capture.links.slice(0, 10).map((l) => `- [${l.label}](${l.href})`).join('\n');
  return `# Site capture — ${capture.siteName}

**URL:** ${capture.finalUrl}
**Captured:** ${capture.fetchedAt}
**HTTP:** ${capture.status}
**Title:** ${capture.title}
**Description:** ${capture.description}

## Headlines

${capture.headlines.map((h) => `- ${h}`).join('\n')}

## Palette evidence

${colors || '_No colour values found._'}

## Typography evidence

${fonts || '_No font declarations found._'}

## Navigation

${links || '_None captured._'}

## Copy sample

${capture.paragraphs
  .slice(0, 6)
  .map((p) => `> ${p}`)
  .join('\n\n')}

## Notes

${capture.notes.map((n) => `- ${n}`).join('\n') || '- Clean capture.'}
`;
}

function synthesisMarkdown(brand: BrandKit): string {
  return `# Synthesis — ${brand.name}

> Produced by stage 03 from the founder brief and the live source capture.
> Human edits to this file should be folded back into the brand kit.

## Positioning

- **Who:** ${brand.audience.join(', ') || 'To be interviewed.'}
- **What:** ${brand.oneLiner || 'To be interviewed.'}
- **Why it matters:** ${brand.mission || brand.tagline || 'To be interviewed.'}

## Offer ladder

${brand.offerings.map((o) => `- ${o.name}${o.price ? ` — ${o.price}` : ''}: ${o.description}`).join('\n') || '_No offers captured._'}

## Proof on record

${brand.proof.map((p) => `- ${p.value} — ${p.label}${p.source ? ` (${p.source})` : ''}`).join('\n') || '_No proof captured. Do not invent._'}

## Voice

${brand.voice.tone.map((t) => `- ${t}`).join('\n')}

## Contradictions and gaps

${brand.gaps.map((g) => `- [ ] ${g}`).join('\n') || '- None.'}

## Assumptions

- Colour roles are inferred from CSS frequency. Confirm accent vs. signal with a human.
- Fonts may be licensed; an open fallback is used for rendering.
- Audience phrases are extracted from published copy, not from interviews.
`;
}

function persistencePaths(slug: string) {
  const base = workspacePath(slug);
  return {
    stage02: path.join(base, 'stages/02_source_capture/output'),
    assets: path.join(base, 'stages/02_source_capture/output/assets'),
    stage03: path.join(base, 'stages/03_knowledge_synthesis/output'),
    shared: path.join(base, 'shared/sources'),
    stage05: path.join(base, 'stages/05_deliverables/output'),
  };
}

function saveCaptureArtifacts(slug: string, capture: SiteCapture): { jsonPath: string; mdPath: string } {
  const paths = persistencePaths(slug);
  fs.mkdirSync(paths.stage02, { recursive: true });
  const jsonPath = path.join(paths.stage02, 'site-capture.json');
  const mdPath = path.join(paths.stage02, 'site-capture.md');
  const screenshotPath = path.join(paths.stage02, 'screenshot.png');
  fs.writeFileSync(jsonPath, JSON.stringify(capture, null, 2), 'utf8');
  fs.writeFileSync(mdPath, captureMarkdown(capture), 'utf8');
  if (capture.screenshot?.startsWith('data:image')) {
    const base64 = capture.screenshot.split(',')[1];
    fs.writeFileSync(screenshotPath, Buffer.from(base64, 'base64'));
  }
  return {
    jsonPath: path.relative(workspacePath(slug), jsonPath).split(path.sep).join('/'),
    mdPath: path.relative(workspacePath(slug), mdPath).split(path.sep).join('/'),
  };
}

function registerCaptureSource(slug: string, capture: SiteCapture, note: string): string {
  const paths = persistencePaths(slug);
  fs.mkdirSync(paths.shared, { recursive: true });
  const host = hostOf(capture.finalUrl);
  const file = path.join(paths.shared, `${slugify(host)}.md`);
  fs.writeFileSync(file, note, 'utf8');
  const existing = listSources(slug).find((s) => canonicalUrl(s.url ?? '') === canonicalUrl(capture.finalUrl));
  const text = `${capture.title}\n\n${capture.description}\n\n${capture.text}\n\n${note}`;
  let sourceId: string;
  if (existing) {
    sourceId = existing.id;
    indexSourceText(sourceId, text);
  } else {
    sourceId = addSource({
      workspace: slug,
      url: capture.finalUrl,
      title: capture.title || host,
      kind: 'website',
      path: path.relative(workspacePath(slug), file).split(path.sep).join('/'),
      text,
      meta: { status: capture.status, colors: capture.colors.length, fonts: capture.fonts.length },
    });
  }
  const indexFile = path.join(paths.shared, 'sources.json');
  let index: { sources: unknown[] } = { sources: [] };
  try {
    index = JSON.parse(fs.readFileSync(indexFile, 'utf8')) as { sources: unknown[] };
  } catch {
    /* first capture */
  }
  const entry = {
    url: capture.finalUrl,
    title: capture.title,
    kind: 'website',
    capturedAt: capture.fetchedAt,
    note: path.relative(workspacePath(slug), file).split(path.sep).join('/'),
  };
  index.sources = [
    entry,
    ...index.sources.filter(
      (s) => canonicalUrl((s as { url?: string }).url ?? '') !== canonicalUrl(capture.finalUrl),
    ),
  ].slice(0, 50);
  fs.writeFileSync(indexFile, JSON.stringify(index, null, 2), 'utf8');
  return sourceId;
}

async function executeStep(
  step: PlannedStep,
  ctx: RunContext,
  emit: (event: AgentEvent) => Promise<void>,
): Promise<{ output: string; firstResult?: unknown }> {
  const args = step.args ?? {};

  switch (step.tool) {
    case 'create_workspace': {
      const name = String(args.name ?? 'New brand');
      const created = createWorkspace({
        name,
        kind: 'brand',
        description: 'A folder-native brand workspace.',
      });
      ctx.workspace = created.slug;
      ctx.brand = readBrand(created.slug);
      ctx.summary.push(`Created the ${created.name} workspace (numbered stages, interview ready).`);
      ctx.artifacts.push({ kind: 'workspace', label: created.name, path: created.slug });
      return { output: `Workspace ${created.slug} created.`, firstResult: created.slug };
    }

    case 'open_browser': {
      const url = String(args.url ?? '');
      await emit({
        type: 'native',
        at: now(),
        message: `Opening ${hostOf(url)} in the workspace browser`,
        data: { action: 'open_url', url },
      });
      return { output: `Browser pointed at ${hostOf(url)}.` };
    }

    case 'capture_site': {
      const url = String(args.url ?? ctx.brand.website ?? '');
      if (!url) throw new Error('No URL provided');
      const paths = persistencePaths(ctx.workspace);
      fs.mkdirSync(paths.assets, { recursive: true });
      const capture = await captureSite(url, { downloadAssetsTo: paths.assets });
      ctx.capture = capture;
      const saved = saveCaptureArtifacts(ctx.workspace, capture);
      const note = captureMarkdown(capture);
      registerCaptureSource(ctx.workspace, capture, note);
      ctx.summary.push(
        `Captured ${hostOf(capture.finalUrl)}: ${capture.colors.length} colours, ${capture.fonts.length} typefaces, ${capture.paragraphs.length} copy blocks.`,
      );
      ctx.artifacts.push({
        kind: 'capture',
        label: `Site capture — ${hostOf(capture.finalUrl)}`,
        path: saved.mdPath,
        url: capture.finalUrl,
      });
      ctx.navigate = { view: 'brand', workspace: ctx.workspace };
      return {
        output: `Captured ${capture.title} · ${capture.colors.length} colours · ${capture.fonts.length} typefaces.`,
      };
    }

    case 'capture_paper': {
      const url = String(args.url ?? '');
      if (!url) throw new Error('No paper URL provided');
      const { capture, note, meta } = await captureArxiv(url);
      const paths = persistencePaths(ctx.workspace);
      fs.mkdirSync(paths.shared, { recursive: true });
      const file = path.join(paths.shared, `${slugify(meta.arxivId || titleFromUrl(url))}.md`);
      fs.writeFileSync(file, note, 'utf8');
      const sourceId = addSource({
        workspace: ctx.workspace,
        url: capture.finalUrl,
        title: capture.title,
        kind: 'paper',
        path: path.relative(workspacePath(ctx.workspace), file).split(path.sep).join('/'),
        text: note,
        meta,
      });
      ctx.brand = readBrand(ctx.workspace);
      ctx.brand.sources = [
        { url: capture.finalUrl, title: capture.title, capturedAt: now(), kind: 'paper' },
        ...ctx.brand.sources.filter((s) => canonicalUrl(s.url) !== canonicalUrl(capture.finalUrl)),
      ];
      saveBrand(ctx.workspace, ctx.brand);
      const paperCapturePath = path.join(paths.stage02, 'paper-capture.json');
      fs.mkdirSync(paths.stage02, { recursive: true });
      fs.writeFileSync(paperCapturePath, JSON.stringify(capture, null, 2), 'utf8');
      ctx.summary.push(`Filed “${truncate(capture.title, 70)}” in the library with a citable note.`);
      ctx.artifacts.push({ kind: 'paper', label: capture.title, path: file, url: capture.finalUrl });
      ctx.navigate = { view: 'library', workspace: ctx.workspace };
      return { output: `Paper captured (${sourceId}): ${truncate(capture.title, 80)}.` };
    }

    case 'build_kit': {
      if (!ctx.capture) {
        // Load the most recent capture from disk for a standalone "build the kit" run.
        const file = path.join(persistencePaths(ctx.workspace).stage02, 'site-capture.json');
        if (fs.existsSync(file)) {
          ctx.capture = JSON.parse(fs.readFileSync(file, 'utf8')) as SiteCapture;
        }
      }
      if (!ctx.capture) throw new Error('Capture a website or document before building the kit');
      ctx.brand = readBrand(ctx.workspace);
      const next = deriveBrandFromCapture(ctx.capture, ctx.brand);
      next.meta.completeness = computeCompleteness(next);
      ctx.brand = saveBrand(ctx.workspace, next);
      const paths = persistencePaths(ctx.workspace);
      fs.mkdirSync(paths.stage03, { recursive: true });
      fs.writeFileSync(path.join(paths.stage03, 'synthesis.md'), synthesisMarkdown(ctx.brand), 'utf8');
      fs.writeFileSync(
        path.join(paths.stage03, 'voice.md'),
        `# Voice\n\n${ctx.brand.voice.tone.join(', ')}\n\n> ${ctx.brand.voice.sample}\n\n${ctx.brand.voice.do.map((d) => `- ${d}`).join('\n')}\n`,
        'utf8',
      );
      fs.writeFileSync(
        path.join(paths.stage03, 'gaps.md'),
        `# Gaps\n\n${ctx.brand.gaps.map((g) => `- [ ] ${g}`).join('\n')}\n`,
        'utf8',
      );
      ctx.summary.push(
        `Assembled the ${ctx.brand.name} brand kit at ${ctx.brand.meta.completeness}% with ${ctx.brand.gaps.length} open questions for the founder.`,
      );
      ctx.artifacts.push({
        kind: 'brand',
        label: `${ctx.brand.name} brand kit`,
        path: `stages/04_brand_kit/output/brand.json`,
      });
      ctx.navigate = { view: 'brand', workspace: ctx.workspace };
      return {
        output: `Brand kit saved · ${ctx.brand.meta.completeness}% complete · ${ctx.brand.visual.colors.length} colours · ${ctx.brand.gaps.length} gaps.`,
      };
    }

    case 'interview': {
      ctx.brand = readBrand(ctx.workspace);
      const gaps = ctx.brand.gaps;
      ctx.summary.push(
        gaps.length
          ? `The interview needs ${gaps.length} answers; the most valuable is “${gaps[0]}”.`
          : 'The kit is complete enough to make deliverables without another interview.',
      );
      ctx.navigate = { view: 'brand', workspace: ctx.workspace };
      return {
        output: gaps.length ? `Next questions: ${gaps.slice(0, 4).join(' · ')}` : 'No gaps found.',
      };
    }

    case 'search_library': {
      const query = String(args.query ?? ctx.brand.name);
      const hits = searchLibrary(ctx.workspace, query, 5);
      const text = hits.length
        ? hits.map((h) => `• ${h.sourceTitle}: ${truncate(h.excerpt, 120)}`).join('\n')
        : 'No matching sources yet. Add a website, paper, or upload.';
      ctx.summary.push(
        hits.length ? `Found ${hits.length} passages for “${truncate(query, 40)}”.` : `Nothing in the library for “${truncate(query, 40)}”.`,
      );
      ctx.navigate = { view: 'library', workspace: ctx.workspace };
      return { output: text };
    }

    case 'generate_deck': {
      const brief = String(args.brief ?? '');
      const slides = Number(args.slides ?? 10);
      ctx.brand = readBrand(ctx.workspace);
      const knowledge = relatedKnowledge(ctx.workspace, `${brief} ${ctx.brand.name}`);
      const result = await generateDeliverable({
        workspace: ctx.workspace,
        type: 'deck',
        brief,
        slides,
        knowledge,
      });
      ctx.summary.push(`Built a ${result.outline?.slides.length ?? slides}-slide deck and a PPTX you can edit.`);
      ctx.artifacts.push({
        kind: 'deck',
        label: result.deliverable.title,
        path: result.deliverable.htmlPath,
      });
      ctx.navigate = { view: 'studio', workspace: ctx.workspace };
      ctx.doneMessage = 'Open Studio to preview, present, or download the deck.';
      return {
        output: `Deck ready: ${result.deliverable.title} · ${result.deliverable.slides} slides · HTML + PPTX.`,
      };
    }

    case 'generate_proposal': {
      const result = await generateDeliverable({
        workspace: ctx.workspace,
        type: 'proposal',
        brief: String(args.brief ?? ''),
      });
      ctx.summary.push('Drafted a one-page proposal in the brand’s voice.');
      ctx.artifacts.push({ kind: 'proposal', label: result.deliverable.title, path: result.deliverable.htmlPath });
      ctx.navigate = { view: 'studio', workspace: ctx.workspace };
      return { output: `Proposal ready: ${result.deliverable.title}.` };
    }

    case 'desktop.open_url': {
      const url = String(args.url ?? ctx.brand.website ?? '');
      await emit({
        type: 'native',
        at: now(),
        message: `Desktop action: open ${url}`,
        data: { action: 'open_url', url, requiresArming: false },
      });
      ctx.summary.push(`Asked the desktop bridge to open ${hostOf(url)}.`);
      return { output: 'Desktop open request sent to the native bridge.' };
    }

    case 'message': {
      const target = String(args.target ?? 'brand');
      const text = String(args.text ?? '');
      if (text) await emit({ type: 'message', at: now(), message: text });
      ctx.navigate = { view: target === 'studio' ? 'studio' : 'brand', workspace: ctx.workspace };
      ctx.summary.push(text || 'Ready.');
      return { output: text || 'Ready.' };
    }

    case 'answer': {
      const question = String(args.question ?? '');
      const context = getContextBundle(ctx.workspace, '04_brand_kit');
      let answer: string;
      if (llmStatus().configured) {
        answer = await complete({
          system:
            'You are Clerk, the brand workspace agent. Answer only from the supplied workspace files. Cite the file names you used. If the answer is not present, say what is missing. Be brief.',
          prompt: `Question: ${question}\n\nWorkspace files:\n${context.layers
            .map((l) => `### ${l.path}\n${l.content}`)
            .join('\n\n')
            .slice(0, 20_000)}`,
          maxTokens: 700,
        });
      } else {
        const brand = ctx.brand;
        answer = `The kit says: ${brand.oneLiner || brand.tagline || 'it is not filled in yet.'}\n\n${
          brand.gaps.length ? `Still missing: ${brand.gaps.slice(0, 3).join('; ')}.` : ''
        }`;
      }
      await emit({ type: 'message', at: now(), message: answer });
      ctx.summary.push(answer);
      return { output: answer };
    }

    default:
      throw new Error(`Unknown tool "${step.tool}"`);
  }
}

export async function runAgent(
  options: AgentRunOptions,
  onEvent: (event: AgentEvent) => Promise<void> | void,
): Promise<RunRecord> {
  const emitRaw = async (event: AgentEvent) => {
    await onEvent(event);
  };

  const runId = id('run');
  const createdAt = now();
  let ctx: RunContext = {
    workspace: options.workspace,
    brand: readBrand(options.workspace),
    summary: [],
    artifacts: [],
  };

  const steps: AgentStep[] = [];
  const events: AgentEvent[] = [];
  const emit = async (event: AgentEvent) => {
    const stamped = { ...event, runId, at: event.at ?? now() };
    events.push(stamped);
    await emitRaw(stamped);
  };

  await emit({
    type: 'run.start',
    at: createdAt,
    message: 'Clerk is reading the workspace.',
    data: { workspace: ctx.workspace, command: options.command },
  });
  await sleep(260);

  let plan = localPlan(options.command, ctx.brand);

  // If the local router finds nothing meaningful, let the model plan. The
  // local pipeline is deliberately preferred: it is deterministic and cheap.
  if (!plan.length && llmStatus().configured) {
    const remote = await llmPlan(options.command, ctx.brand);
    if (remote?.length) plan = remote;
  }
  if (!plan.length) {
    plan = [{ tool: 'answer', title: 'Check the workspace', detail: 'Read the kit and answer from files.', args: { question: options.command } }];
  }
  if (options.native) {
    const url = extractUrls(options.command)[0] ?? ctx.brand.website;
    if (url) {
      plan.push({
        tool: 'desktop.open_url',
        title: 'Open it on the real desktop',
        detail: 'The Tauri bridge opens the URL after the workspace copy is captured.',
        args: { url },
      });
    }
  }

  steps.push(
    ...plan.map((step) => ({
      id: id('step'),
      tool: step.tool,
      title: step.title,
      detail: step.detail,
      args: step.args,
      status: 'pending' as const,
      cursor: { zone: TOOL_CURSOR[step.tool] ?? 'console', x: 0, y: 0 },
    })),
  );

  await emit({
    type: 'plan',
    message: `I have a ${steps.length}-step plan.`,
    data: { steps: steps.map((s) => ({ id: s.id, tool: s.tool, title: s.title, detail: s.detail })) },
  });
  await sleep(300);

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    step.status = 'running';
    step.startedAt = now();
    await emit({
      type: 'thought',
      message: step.title,
      data: { stepId: step.id, detail: step.detail, tool: step.tool, cursor: step.cursor },
    });
    await emit({
      type: 'step.start',
      message: step.title,
      data: { step: { ...step, args: undefined } },
    });
    await sleep(420 + Math.random() * 320);

    try {
      const result = await executeStep(plan[index], ctx, emit);
      step.status = 'done';
      step.finishedAt = now();
      step.output = result.output;
      await emit({
        type: 'step.done',
        message: result.output,
        data: { step: { ...step, args: undefined }, summary: ctx.summary.at(-1) },
      });
      await sleep(220);
    } catch (error) {
      step.status = 'error';
      step.finishedAt = now();
      step.output = (error as Error).message;
      await emit({
        type: 'step.error',
        message: (error as Error).message,
        data: { step: { ...step, args: undefined } },
      });
    }
  }

  ctx.workspace = ctx.workspace || options.workspace;
  const summary =
    ctx.summary.join(' ') ||
    'Nothing was changed. Try “Scrape https://www.blaze.ai and build the brand kit.”';
  const status: RunRecord['status'] = steps.some((s) => s.status === 'error') ? 'error' : 'done';

  if (ctx.navigate) {
    await emit({ type: 'navigate', message: ctx.navigate.view, data: ctx.navigate });
  }

  await emit({
    type: 'run.done',
    message: summary,
    data: {
      summary,
      workspace: ctx.workspace,
      workspaceName: ctx.brand.name,
      artifacts: ctx.artifacts,
      navigate: ctx.navigate,
      completeness: ctx.brand.meta.completeness,
      gaps: ctx.brand.gaps.slice(0, 5),
      doneMessage: ctx.doneMessage,
    },
  });

  const run: RunRecord = {
    id: runId,
    workspace: ctx.workspace,
    command: options.command,
    status,
    createdAt,
    finishedAt: now(),
    summary,
    steps,
    events,
  };
  saveRun(run);
  return run;
}
