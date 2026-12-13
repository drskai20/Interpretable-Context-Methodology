import fs from 'node:fs';
import path from 'node:path';
import {
  blazeBrand,
  brandToMarkdown,
  canonicalUrl,
  computeCompleteness,
  engineCitations,
  type AgentEvent,
  type AgentStep,
  type RunRecord,
} from '@fold/core';
import { db, getMeta, setMeta } from './db';
import { workspacePath } from './config';
import {
  addSource,
  createWorkspace,
  getWorkspaceRow,
  listDeliverables,
  listSources,
  readBrand,
  saveBrand,
  saveRun,
  workspaceExists,
} from './lib/store';
import { generateDeliverable } from './lib/deck';
import { writeSynthesis } from './lib/ingest';

const ICM_NOTE = `# Interpretable Context Methodology: Folder Structure as Agentic Architecture

**Authors:** Jake Van Clief, David McDermott
**Published:** arXiv:2603.16021v2, 18 March 2026
**URL:** https://arxiv.org/abs/2603.16021
**License:** CC BY 4.0

## Abstract (cited)

Current approaches to AI agent orchestration typically involve building multi-agent
frameworks that manage context passing, memory, error handling, and step
coordination through code. These frameworks work well for complex, concurrent
systems. But for sequential workflows where a human reviews output at each step,
they introduce engineering overhead that the problem does not require. This paper
presents Model Workspace Protocol (MWP), a method that replaces framework-level
orchestration with filesystem structure. Numbered folders represent stages.
Plain markdown files carry the prompts and context that tell a single AI agent
what role to play at each step. Local scripts handle the mechanical work that
does not need AI at all. The result is a system where one agent, reading the
right files at the right moment, does the work that would otherwise require a
multi-agent framework.

## The five principles

1. **One stage, one job.**
2. **Plain text as the interface.**
3. **Layered context loading.**
4. **Every output is an edit surface.**
5. **Configure the factory, not the product.**

## The five-layer context hierarchy

- **Layer 0 — AGENT.md:** global identity. Where am I?
- **Layer 1 — CONTEXT.md:** workspace routing. Where do I go?
- **Layer 2 — stages/*/CONTEXT.md:** the stage contract. What do I do?
- **Layer 3 — references/, _config/:** stable rules, voice, design system. What rules apply?
- **Layer 4 — output/, uploads:** per-run artifacts. What am I working with?

Layer 3 is the factory. Layer 4 is the product. The model internalizes Layer 3
as constraints and processes Layer 4 as input. The separation means the model
never has to guess which context is a rule and which is material.

## Workspace shape

\`\`\`
workspace/
  AGENT.md              # layer 0
  CONTEXT.md            # layer 1
  stages/
    01_research/
      CONTEXT.md        # layer 2
      references/       # layer 3
      output/           # layer 4
    02_script/
    ...
  _config/
    voice.md
    design-system.md
  shared/
  setup/
    questionnaire.md
\`\`\`

## Why it matters for Fold

- Numbered stage folders are the orchestrator. No runtime framework is needed.
- Stage contracts name exactly which files to load. Fold shows those files.
- The human can edit any intermediate output; the next stage reads it.
- Copying the folder hands the whole factory to another person.
- The workspace is observable by default: open the folder and read.
- Practice shows a U-shaped edit pattern: heavy at stage 1, light in the middle,
  heavy at the final stage. Fold's review gates are placed for this.

## What it does not solve

- Real-time multi-agent collaboration.
- High-concurrency multi-tenant workloads.
- Automated branching on model decisions mid-pipeline.

Fold is local-first and sequential by design. The desktop agent adds computer
control as a separate, armed capability — never as an invisible background loop.
`;

const ENGELBART_NOTE = `# Augmenting Human Intellect: A Conceptual Framework

**Author:** Douglas C. Engelbart
**Published:** October 1962 · SRI Summary Report AFOSR-3223
**URL:** https://www.dougengelbart.org/content/view/138/

## Why this is the root of Fold

Engelbart's "augmented architect" sits at a working station with a display,
a keyboard, and a "clerk" — a computer he can talk to. He points at two points
on a drawing; the clerk reports the distance and elevation. He describes a slab,
walls, and heights; the screen revises. He asks the clerk for handbook and
catalog information. The design and its "thought structure" grow together,
interlinked, editable, inspectable.

This is not a chatbot answering questions about architecture. It is a human
working with an artifact system that amplifies comprehension and execution.

## The H-LAM/T system

The unit that performs is not the person and not the machine. It is the
**H-LAM/T system**: a Human using Language, Artifacts, Methodology, in which
they are Trained.

- **Artifacts** — physical objects for manipulating things or symbols.
- **Language** — the concepts and symbols used to model the world.
- **Methodology** — the methods and strategies that organize goal-centered work.
- **Training** — the conditioning that makes the other three operationally effective.

Fold's contribution is to make the artifact and methodology legible: a folder
of numbered stages, plain markdown, and a mouse that can act on the interface.

## Intelligence amplification

Engelbart accepted the term "intelligence amplifier" but was precise about it:
the goal is not to raise native intelligence, but to organize human capabilities
into higher levels of synergistic structure. The amplified intelligence belongs
to the system.

> "The entity to be produced will exhibit more of what can be called intelligence
> than an unaided human could; we will have amplified the intelligence of the human
> by organizing his intellectual capabilities into higher levels of synergistic structuring."

## Design consequences for Clerk

- The computer is a clerk, not an oracle. It composes, retrieves, and revises.
- The human stays at the working surface; the work stays visible and editable.
- Tools matter, but the method and training around them matter as much.
- The measure is not a benchmark. It is whether a person can approach a more
  complex problem and derive a better solution, faster.

## Source

Engelbart, D. C. (1962). *Augmenting Human Intellect: A Conceptual Framework.*
SRI Summary Report AFOSR-3223, prepared for the Air Force Office of Scientific
Research. https://www.dougengelbart.org/content/view/138/
`;

export async function ensureSeed(): Promise<void> {
  const seeded = getMeta('seedVersion');
  if (seeded === '1') return;

  const hasDir = fs.existsSync(path.join(workspacePath('blaze'), 'AGENT.md'));
  if (!workspaceExists('blaze') || !hasDir) {
    if (workspaceExists('blaze')) {
      // Repair an incomplete seed.
      try {
        db.prepare('DELETE FROM workspaces WHERE slug = ?').run('blaze');
      } catch {
        /* ignore */
      }
    }
    createWorkspace({
      name: 'Blaze',
      kind: 'brand',
      description: 'AI marketing software for teams of one. A live brand-capture demo.',
      brand: {
        ...blazeBrand,
        meta: {
          ...blazeBrand.meta,
          completeness: computeCompleteness(blazeBrand),
        },
      },
    });
  }

  const slug = 'blaze';
  const brand = readBrand(slug);
  brand.meta.completeness = computeCompleteness(brand);
  saveBrand(slug, brand);

  // Ensure the demo has the three method sources and a rich library.
  const existingUrls = new Set(
    listSources(slug).map((source) => canonicalUrl(source.url ?? '')),
  );
  const shared = path.join(workspacePath(slug), 'shared/sources');
  fs.mkdirSync(shared, { recursive: true });

  if (!existingUrls.has(canonicalUrl('https://www.blaze.ai'))) {
    const notePath = path.join(shared, 'blaze-ai.md');
    const note = `# Blaze — live site capture

**URL:** https://www.blaze.ai
**Captured:** 2026-12-13
**Kind:** website (seeded demo)

${brandToMarkdown(brand)}

## Notes

This capture is illustrative. Fold is not affiliated with Blaze. The site is used
as a public example of a warm editorial brand system: bone paper, espresso ink,
rust accent, marigold signal, deep teal support; a display serif paired with a
quiet grotesk; direct, plain-spoken marketing copy.
`;
    fs.writeFileSync(notePath, note, 'utf8');
    addSource({
      workspace: slug,
      url: 'https://www.blaze.ai',
      title: 'Blaze — AI marketing software for teams of one',
      kind: 'website',
      path: path.relative(workspacePath(slug), notePath).split(path.sep).join('/'),
      text: `${brandToMarkdown(brand)}\n\n${note}`,
      meta: { seeded: true },
    });
  }

  for (const citation of engineCitations) {
    if (citation.id === 'blaze-reference') continue;
    if (existingUrls.has(canonicalUrl(citation.url))) continue;
    const note = citation.id === 'icm-2026' ? ICM_NOTE : ENGELBART_NOTE;
    const filename = citation.id === 'icm-2026' ? 'icm-arxiv-2603.16021.md' : 'engelbart-1962-augmenting-human-intellect.md';
    const notePath = path.join(shared, filename);
    fs.writeFileSync(notePath, note, 'utf8');
    addSource({
      workspace: slug,
      url: citation.url,
      title: citation.title,
      kind: 'paper',
      path: path.relative(workspacePath(slug), notePath).split(path.sep).join('/'),
      text: note,
      meta: { authors: citation.authors, year: citation.year, seeded: true },
    });
    if (!brand.sources.some((s) => canonicalUrl(s.url) === canonicalUrl(citation.url))) {
      brand.sources.push({
        url: citation.url,
        title: citation.title,
        capturedAt: new Date().toISOString(),
        kind: 'paper',
      });
    }
  }

  // The founder interview is intentionally incomplete in the demo: the buddy
  // has room to answer and upload.
  brand.gaps = [
    'Proof for the Search product specifically',
    'A named customer with permission to quote',
  ];
  brand.meta.completeness = Math.min(brand.meta.completeness, 78);
  saveBrand(slug, brand);
  writeSynthesis(slug, brand);

  // A seeded run so the Desk has an honest history on first open.
  if (!getMeta('seedRun')) {
    const createdAt = new Date(Date.now() - 1000 * 60 * 42).toISOString();
    const steps: AgentStep[] = [
      {
        id: 'seed_step_1',
        tool: 'create_workspace',
        title: 'Create the Blaze workspace',
        detail: 'Five numbered ICM stages with contracts and an interview.',
        status: 'done',
        output: 'Workspace blaze created.',
        startedAt: createdAt,
        finishedAt: createdAt,
        cursor: { zone: 'folder', x: 0, y: 0 },
      },
      {
        id: 'seed_step_2',
        tool: 'capture_site',
        title: 'Capture blaze.ai',
        detail: 'HTML, CSS, palette, type, logo, copy, proof, calls to action.',
        status: 'done',
        output: 'Captured Blaze · 7 colours · 3 typefaces.',
        startedAt: createdAt,
        finishedAt: createdAt,
        cursor: { zone: 'page', x: 0, y: 0 },
      },
      {
        id: 'seed_step_3',
        tool: 'build_kit',
        title: 'Assemble the brand kit',
        detail: 'Editable kit, tokens, voice, and the interview gaps.',
        status: 'done',
        output: 'Brand kit saved · 78% complete · 6 gaps.',
        startedAt: createdAt,
        finishedAt: createdAt,
        cursor: { zone: 'brand', x: 0, y: 0 },
      },
    ];
    const events: AgentEvent[] = steps.map((step) => ({
      type: 'step.done',
      at: createdAt,
      runId: 'run_seed_blaze',
      message: step.output,
      data: { step },
    }));
    const run: RunRecord = {
      id: 'run_seed_blaze',
      workspace: slug,
      command: 'Create a brand workspace for Blaze, capture blaze.ai, and build the kit.',
      status: 'done',
      createdAt,
      finishedAt: createdAt,
      summary:
        'Created the Blaze workspace, captured the live site, and assembled a 78% brand kit with six open questions for the founder.',
      steps,
      events,
    };
    saveRun(run);
    setMeta('seedRun', '1');
  }

  if (!listDeliverables(slug).length) {
    try {
      await generateDeliverable({
        workspace: slug,
        type: 'deck',
        brief: 'A 10-slide brand deck for a prospective client, showing the brand system, offer, and proof.',
        slides: 10,
        noModel: true,
      });
    } catch (error) {
      console.warn('[seed] deck generation failed:', (error as Error).message);
    }
  }

  setMeta('seedVersion', '1');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  ensureSeed()
    .then(() => {
      console.log('Seed complete.');
      process.exit(0);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
