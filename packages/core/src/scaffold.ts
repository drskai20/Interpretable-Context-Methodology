import type { BrandKit } from './types';
import { brandToMarkdown, designSystemCss } from './brand';

export interface StageDefinition {
  id: string;
  number: string;
  name: string;
  job: string;
  inputs: string[];
  outputs: string[];
}

/**
 * Five stages, numbered so the filesystem is the orchestrator. This is the
 * shipped Fold workspace shape; new workspaces are copies with an edited
 * AGENT.md and stage contracts.
 */
export const stageDefinitions: StageDefinition[] = [
  {
    id: '01_brand_discovery',
    number: '01',
    name: 'Brand discovery',
    job: 'Turn what the founder knows into a written brief. Ask; never invent.',
    inputs: ['Layer 2: stage CONTEXT.md', 'Layer 3: _config/interview.md', 'Layer 4: output/brand-brief.md'],
    outputs: ['output/brand-brief.md'],
  },
  {
    id: '02_source_capture',
    number: '02',
    name: 'Source capture',
    job: 'Capture the website, documents, and references. Preserve evidence and style tokens.',
    inputs: ['Layer 4: 01_brand_discovery/output/brand-brief.md', 'Layer 3: references/extraction-rules.md'],
    outputs: ['output/site-capture.json', 'output/site-capture.md', 'output/assets/'],
  },
  {
    id: '03_knowledge_synthesis',
    number: '03',
    name: 'Knowledge synthesis',
    job: 'Distill captures into positioning, voice, offer, proof, and open questions.',
    inputs: ['Layer 4: 02_source_capture/output/', 'Layer 3: _config/voice.md'],
    outputs: ['output/synthesis.md', 'output/voice.md', 'output/gaps.md'],
  },
  {
    id: '04_brand_kit',
    number: '04',
    name: 'Brand kit',
    job: 'Compile the editable brand kit and design tokens every deliverable reads.',
    inputs: ['Layer 4: 03_knowledge_synthesis/output/', 'Layer 3: _config/design-system.md'],
    outputs: ['output/brand.json', 'output/brand.md', 'output/design-system.css', 'output/logo.svg'],
  },
  {
    id: '05_deliverables',
    number: '05',
    name: 'Deliverables',
    job: 'Generate decks, proposals, and one-pagers from the kit. Same factory, new product.',
    inputs: ['Layer 4: 04_brand_kit/output/brand.json', 'Layer 3: _config/design-system.md', 'Layer 3: _config/voice.md'],
    outputs: ['output/*.html', 'output/*.pptx', 'output/*.md'],
  },
];

const agentMd = (brand: BrandKit, slug: string) => `# AGENT.md — ${brand.name} Workspace

> Layer 0 · structural · “Where am I?”
> You are the clerk of this workspace. The human is the principal.

## Identity

You are **Clerk**, Fold's computer-use agent, working inside the **${brand.name}** brand workspace
(\`workspaces/${slug}\`). You operate a mouse, a browser, a filesystem, and a set of
deliverable templates. You do not have your own agenda.

## Operating order

1. Read \`CONTEXT.md\` (Layer 1) to route the request to a stage.
2. Read the chosen stage's \`CONTEXT.md\` (Layer 2) for inputs, process, and outputs.
3. Load only the Layer 3 reference files named in that contract.
4. Load only the Layer 4 working files that exist for this run.
5. Do the stage's single job. Write plain files to its \`output/\`.
6. Stop at the review gate. Show the human what changed. Never run two stages at once.

## The five layers

| Layer | File | Answers |
| --- | --- | --- |
| 0 | \`AGENT.md\` (this file) | Where am I? |
| 1 | \`CONTEXT.md\` | Where do I go? |
| 2 | \`stages/*/CONTEXT.md\` | What do I do here? |
| 3 | \`_config/\`, \`references/\` | What rules apply? |
| 4 | \`stages/*/output/\`, uploads | What am I working with? |

Layer 3 is the factory: stable rules, voice, design system, conventions.
Layer 4 is the product: per-run artifacts, always editable by the human.

## Non-negotiables

- Every output is an edit surface: markdown or JSON, readable without Fold.
- Cite sources. If you cannot cite it, mark it as an assumption.
- Never invent a customer quote, metric, logo, or price.
- Preview before publish. Confirm before spending money or contacting anyone.
- The folder is the truth. Chat is a convenience.
- Leave the workspace more legible than you found it.

## Native control

The desktop app exposes mouse, keyboard, screen, and window commands. They are
disarmed by default. A human arms control per session, and every action is
written to \`_config/audit.log\` (local). In the browser, Clerk acts on a virtual
desk instead of your real pointer.
`;

const contextMd = (brand: BrandKit) => `# CONTEXT.md — ${brand.name}

> Layer 1 · routing · “Where do I go?”

## What this workspace makes

${brand.name}: ${brand.oneLiner}
The reusable factory for **brand kits, proposals, and slide decks**.

## Route the request

| If the human wants… | Run | Read first |
| --- | --- | --- |
| To answer questions about the business | \`01_brand_discovery\` | \`_config/interview.md\` |
| To pull a website, PDF, or paper into the workspace | \`02_source_capture\` | \`references/extraction-rules.md\` |
| To distill voice, offers, proof, and positioning | \`03_knowledge_synthesis\` | \`_config/voice.md\` |
| To update the kit | \`04_brand_kit\` | \`output/brand.json\` |
| A deck, proposal, or one-pager | \`05_deliverables\` | \`output/brand.json\` |

## Shared resources

- \`_config/voice.md\` — tone rules, lexicon, guardrails
- \`_config/design-system.md\` — palette, type, spacing, borders
- \`_config/principles.md\` — how Clerk works and where it must stop
- \`_config/interview.md\` — the founder questionnaire and missing-field map
- \`shared/sources/\` — raw captures and notes, never edited by the agent

## State

- Brand kit: \`stages/04_brand_kit/output/brand.json\` (${brand.meta.completeness}% complete)
- Gaps: \`stages/04_brand_kit/output/gaps.md\`
- Latest capture: \`stages/02_source_capture/output/site-capture.json\`
- Deliverables: \`stages/05_deliverables/output/\`

## House style

Short sentences. Concrete nouns. No hype. The human's words beat the model's
words. When a request is ambiguous, ask one precise question and wait.
`;

const stageBodies: Record<string, (brand: BrandKit) => string> = {
  '01_brand_discovery': (brand) => `# Stage 01 — Brand discovery

> Layer 2 · contract · one stage, one job.

## Job

Turn founder knowledge into a written brand brief. Interview, don't invent.

## Inputs

- **Layer 3 (reference):** \`_config/interview.md\` — the questions, grouped.
- **Layer 4 (working):** \`output/brand-brief.md\` — existing answers, if any.
- **Layer 4 (working):** any uploaded founder notes in \`references/\`.

## Process

1. Open the interview at \`_config/interview.md\`.
2. Ask only questions whose answers are missing or stale. One section at a time.
3. Capture the founder's exact phrasing. Mark uncertain claims \`[assumption]\`.
4. Separate what the company says from what customers say.
5. Write the brief. Do not produce marketing copy yet.

## Outputs

- \`output/brand-brief.md\` — answers in the founder's words, gaps listed at the end.

## Review gate

The human reads the brief before any website capture. If the one-liner is wrong,
everything downstream is wrong.
`,
  '02_source_capture': (brand) => `# Stage 02 — Source capture

> Layer 2 · contract · one stage, one job.

## Job

Capture evidence: the website, HTML, CSS, assets, documents, and papers.

## Inputs

- **Layer 4 (working):** \`../01_brand_discovery/output/brand-brief.md\`
- **Layer 3 (reference):** \`references/extraction-rules.md\`
- **Layer 4 (working):** URLs and files provided by the human for this run.

## Process

1. Fetch the page. Store the final URL, status, title, description, headings, nav, copy.
2. Fetch up to four same-site stylesheets. Extract custom properties, named colors,
   font families, and font-face URLs. Record where each value came from.
3. Collect logo candidates: header marks, favicon, \`og:image\`, inline SVG.
4. Download the best logo and hero image into \`output/assets/\`.
5. If a URL is an arXiv paper, store the abstract, authors, and full text note.
6. Write human-readable findings, with the uncertainty called out.

## Outputs

- \`output/site-capture.json\` — structured capture, citations included.
- \`output/site-capture.md\` — the readable version.
- \`output/assets/\` — logo, imagery, stylesheet snapshot.

## Review gate

Check that the logo is the real mark and the palette is not just a button color.
`,
  '03_knowledge_synthesis': (brand) => `# Stage 03 — Knowledge synthesis

> Layer 2 · contract · one stage, one job.

## Job

Turn raw capture into decisions: positioning, voice, offer, proof, and gaps.

## Inputs

- **Layer 4 (working):** \`../02_source_capture/output/site-capture.json\`
- **Layer 4 (working):** \`../01_brand_discovery/output/brand-brief.md\`
- **Layer 3 (reference):** \`_config/voice.md\`
- **Layer 3 (reference):** \`references/synthesis-rules.md\`

## Process

1. Reconcile the founder brief with the live site. Note contradictions; do not hide them.
2. Extract the offer ladder: what can be bought, at what price, for whom.
3. Extract proof exactly as published. Never round a number up.
4. Infer voice from the site, then correct it with the founder's guardrails.
5. List what a deck would need that the workspace still does not know.
6. Write the synthesis. Keep every source attached to its claim.

## Outputs

- \`output/synthesis.md\` — decisions with citations.
- \`output/voice.md\` — tone, do/don't, lexicon, sample.
- \`output/gaps.md\` — the interview's next round.

## Review gate

The human edits the voice sample. This one paragraph controls every deck.
`,
  '04_brand_kit': (brand) => `# Stage 04 — Brand kit

> Layer 2 · contract · one stage, one job.

## Job

Compile the single source of truth every deliverable reads.

## Inputs

- **Layer 4 (working):** \`../03_knowledge_synthesis/output/\`
- **Layer 3 (reference):** \`_config/design-system.md\`
- **Layer 4 (working):** any human edits to \`output/brand.json\` (they win).

## Process

1. Merge synthesis into the brand kit schema.
2. Resolve colour roles: paper, ink, accent, signal, support. Preserve raw names.
3. Resolve typography with licensed/open fallbacks. Never bundle a font you don't own.
4. Attach sources to every captured value.
5. Recalculate completeness. List gaps in \`gaps.md\`.
6. Emit tokens as CSS custom properties for deliverables.

## Outputs

- \`output/brand.json\` — machine source of truth.
- \`output/brand.md\` — the human-readable kit.
- \`output/design-system.css\` — design tokens.
- \`output/gaps.md\` — what to ask next.

## Review gate

The human approves the kit. After this, deliverables should not need to re-scrape.
`,
  '05_deliverables': (brand) => `# Stage 05 — Deliverables

> Layer 2 · contract · one stage, one job.

## Job

Produce a deck, proposal, or one-pager using the kit and nothing else.

## Inputs

- **Layer 4 (working):** \`../04_brand_kit/output/brand.json\`
- **Layer 3 (reference):** \`_config/design-system.md\`
- **Layer 3 (reference):** \`_config/voice.md\`
- **Layer 3 (reference):** \`references/deck-templates.md\`
- **Layer 4 (working):** the human's brief for this run.

## Process

1. Pick a narrative arc from \`references/deck-templates.md\`.
2. Write the outline in markdown first. One idea per slide.
3. Use only claims that exist in the brand kit or knowledge base. Cite proof.
4. Render the deck with the kit's tokens; no new colours, no new typefaces.
5. Generate HTML and PPTX. Keep the markdown outline editable.
6. For proposals, lead with the customer's problem, not the company history.

## Outputs

- \`output/<date>-<slug>-deck.html\` and \`.pptx\`
- \`output/<date>-<slug>-proposal.md\` and \`.html\`
- \`output/<date>-<slug>-outline.md\`

## Review gate

The human reviews the outline before render when the deck is for a real audience.
`,
};

const voiceMd = (brand: BrandKit) => `# Voice — ${brand.name}

> Layer 3 · reference · stable across runs.

## In one line

${brand.voice.sample || 'Add a sample paragraph in the founder interview.'}

## Tone

${brand.voice.tone.map((t) => `- ${t}`).join('\n')}

## Do

${brand.voice.do.map((t) => `- ${t}`).join('\n')}

## Don’t

${brand.voice.dont.map((t) => `- ${t}`).join('\n')}

## Lexicon

${brand.voice.lexicon.map((t) => `- **${t}**`).join('\n')}

## Rules of thumb

- Prefer the customer's noun over the category's noun.
- One claim per sentence. If two clauses fight, split them.
- Specifics are the style. “15 → 2 hours” beats “massive time savings”.
- Never let software be the hero of the customer's story.
`;

const designMd = (brand: BrandKit) => `# Design system — ${brand.name}

> Layer 3 · reference · stable across runs.

## Palette

${brand.visual.colors.map((c) => `- **${c.name}** \`${c.hex}\` · ${c.role}${c.source ? ` · ${c.source}` : ''}`).join('\n')}

## Type

${brand.visual.fonts.map((f) => `- **${f.role}**: ${f.name} → \`${f.stack}\`${f.source ? ` · ${f.source}` : ''}`).join('\n')}

## Surfaces & structure

${brand.visual.notes || 'Warm paper, ruled borders, one signal colour.'}

- Borders: 1.5px solid ink, offset shadow for primary cards.
- Radius: 18px panels, 999px pills.
- Grid: 12 columns, generous margins; editorial serif for statements, grotesk for UI.
- Imagery: real people, warm light, no stock-office photography.

## Guardrails

${brand.visual.guardrails.map((g) => `- ${g}`).join('\n') || '- None recorded yet.'}

- Do not add a new accent colour per slide.
- Never set body copy in the display serif.
- Keep contrast at WCAG AA or better.
- Logo clear space ≥ the height of the mark.
`;

const principlesMd = `# Principles — how Clerk works

> Layer 3 · reference · stable across runs.

1. **The human is the principal.** Clerk proposes; the human disposes.
2. **Folders over frameworks.** Numbered stages, markdown contracts, plain outputs.
3. **One stage, one job.** No stage re-scrapes what another stage captures.
4. **Layered context.** Load layers 0–2, then only the references and artifacts the stage names.
5. **Every output is an edit surface.** If the human changes a file, that file wins.
6. **Evidence over invention.** Cite sources; mark assumptions; never invent proof.
7. **Review gates are features.** Stop at each boundary and show the diff.
8. **The factory is reusable.** Configure the brand once; run deliverables forever.
9. **Reversible by default.** Draft, preview, approve. Keep an undo.
10. **Local first.** Workspaces are folders. The human owns the data and can leave.

## Stop conditions

Clerk must stop and ask when a task would:
- spend money, send a message, publish, or delete;
- use a credential or personal data not explicitly provided for this run;
- take an irreversible action on the real desktop;
- invent a metric, quote, customer, or logo.
`;

const interviewMd = (brand: BrandKit) => `# Interview — ${brand.name}

> Layer 3 · reference · the setup surface. Answered: ${brand.meta.completeness}%.

## Identity

- What is the company called?
- Describe the business in one sentence a stranger would repeat.
- What is the short line under the name?
- Why does this company exist beyond making money?
- What is the founder story in three sentences?

## Audience

- Who is the single most important customer? Describe their Monday.
- What are they using today instead of you?
- What do they say when they describe the problem? Capture verbatim language.

## Offer

- What can someone buy or start using today? Price, if public.
- Why pick you over the obvious alternative? Evidence, not adjectives.
- What are the two strongest objections, and the honest answer to each?

## Voice

- How should the brand sound? Three to five adjectives.
- What should the brand never say?
- What do you want people to do next?
- What should the brand never look like?

## Proof

- What numbers, customers, or results can go on a slide? Value | label | source.
- Which claims still need proof before they are safe to publish?

## Current gaps

${brand.gaps.map((g) => `- [ ] ${g}`).join('\n')}
`;

const extractionRules = `# Extraction rules

> Layer 3 · reference for Stage 02.

- Capture the final URL after redirects and the HTTP status.
- Store the page title, meta description, \`og:\` fields, main headings, and nav labels.
- Style evidence is only evidence if it has a location: record whether a colour
  came from a custom property, a rule, or an inline style.
- Prefer same-origin stylesheets; fetch at most four; cap each at 512 KB.
- A colour used only on a button is not the palette. Look for body, surfaces,
  headings, accents, and repeated values.
- Fonts: record the published family names AND an open fallback that can render
  without a licence. Never redistribute a font file you do not own.
- Logo: header image or SVG with “logo” in the path/alt wins over favicon.
- Download at most eight assets. Record their absolute source URLs.
- Never bypass a login, paywall, CAPTCHA, or robots directive.
- If capture fails, say so and keep the last successful capture. Do not fabricate.
`;

const synthesisRules = `# Synthesis rules

> Layer 3 · reference for Stage 03.

- The founder's brief outranks the website. The website outranks the model.
- Separate **claims** (published), **inferences** (yours), and **gaps** (unknown).
- Offer ladder: free → entry → core → team. Note what the customer must do to start.
- Proof: copy the exact value and label. Attach a source. No rounding up.
- Voice: infer three adjectives from the copy, then subtract anything the founder
  explicitly forbids. Add a 40–80 word sample that could appear on the site.
- Positioning: who it's for, what it replaces, why now, why this. One line each.
- Produce a gap list a human can answer in ten minutes.
`;

const deckTemplates = `# Deck templates

> Layer 3 · reference for Stage 05.

## Brand deck — 10 slides

1. Cover: name, tagline, one proof point.
2. The shift: what changed in the customer's world.
3. The problem: in the customer's words.
4. The cost of the status quo.
5. The insight: the belief that makes this inevitable.
6. The product: what it does, in three moves.
7. Proof: numbers, quotes, logos.
8. The offer: what you can buy today.
9. The plan: next 90 days / what happens after “yes”.
10. Close: one call to action.

## Proposal — one page

- The situation (two sentences, customer-named).
- What we understand you need.
- What we propose (three moves).
- What it costs / what's included.
- Proof it works.
- Next step, with a date.

## Rules

- One idea per slide. If the title needs a comma, split the slide.
- Every proof slide has a source. Every claim slide has an implication.
- The deck inherits the brand kit. It does not invent a second style.
`;

const sharedReadme = `# Shared sources

Raw evidence lives here. Clerk may read it; only a human may rewrite it.

- \`sources.json\` — the index of URLs, papers, and uploads
- \`*.md\` — captured text and notes, one file per source
- \`*.pdf\` — original documents (preserved, not edited)

The brand kit cites these files. If a claim has no source here, treat it as an
assumption and mark it.
`;

/** Files that must be rewritten whenever the brand kit changes. */
export function brandEditedFiles(brand: BrandKit): Record<string, string> {
  return {
    '_config/voice.md': voiceMd(brand),
    '_config/design-system.md': designMd(brand),
    '_config/interview.md': interviewMd(brand),
    'stages/04_brand_kit/output/brand.json': JSON.stringify(brand, null, 2) + '\n',
    'stages/04_brand_kit/output/brand.md': brandToMarkdown(brand),
    'stages/04_brand_kit/output/design-system.css': designSystemCss(brand),
    'stages/04_brand_kit/output/gaps.md': `# Open gaps\n\n${brand.gaps.map((g) => `- [ ] ${g}`).join('\n')}\n`,
  };
}

/** All files for a fresh workspace, keyed by relative path. */
export function workspaceFiles(brand: BrandKit, slug: string): Record<string, string> {
  const files: Record<string, string> = {
    'AGENT.md': agentMd(brand, slug),
    'CLAUDE.md': `# CLAUDE.md\n\nThis workspace follows the model-agnostic Fold layout.\nRead [AGENT.md](./AGENT.md) first; it is Layer 0.\n`,
    'CONTEXT.md': contextMd(brand),
    '_config/voice.md': voiceMd(brand),
    '_config/design-system.md': designMd(brand),
    '_config/principles.md': principlesMd,
    '_config/interview.md': interviewMd(brand),
    'shared/README.md': sharedReadme,
    'shared/sources/sources.json': JSON.stringify({ sources: [] }, null, 2) + '\n',
    'stages/02_source_capture/references/extraction-rules.md': extractionRules,
    'stages/03_knowledge_synthesis/references/synthesis-rules.md': synthesisRules,
    'stages/05_deliverables/references/deck-templates.md': deckTemplates,
    'stages/01_brand_discovery/references/.gitkeep': '',
    'stages/02_source_capture/output/assets/.gitkeep': '',
    'stages/03_knowledge_synthesis/output/.gitkeep': '',
  };

  for (const stage of stageDefinitions) {
    files[`stages/${stage.id}/CONTEXT.md`] = stageBodies[stage.id]?.(brand) ?? '';
  }

  Object.assign(files, brandEditedFiles(brand));

  return files;
}
