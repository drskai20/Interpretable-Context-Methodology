import type { BrandKit } from './types';
import { completenessChecks } from './interview';

export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc == null || typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

export function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let cursor: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    const next = cursor[key];
    if (next == null || typeof next !== 'object' || Array.isArray(next)) cursor[key] = {};
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]] = value;
}

export function isFilled(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/** Weighted completeness, 0–100. Missing fields become interview gaps. */
export function computeCompleteness(brand: BrandKit): number {
  let score = 0;
  let max = 0;
  for (const check of completenessChecks) {
    max += check.weight;
    if (isFilled(getPath(brand, check.key))) score += check.weight;
  }
  return Math.round((score / max) * 100);
}

const gapPhrases: Record<string, string> = {
  oneLiner: 'The one sentence a stranger would repeat',
  founderStory: 'Founder story in the founder’s own words',
  customerLanguage: 'Customer language for the problem (verbatim quotes)',
  objections: 'The two strongest customer objections',
  'visual.guardrails': 'Visual guardrails — what the brand should never look like',
  proof: 'A proof point with a number in it',
};

export function computeGaps(brand: BrandKit): string[] {
  const gaps: string[] = [];
  for (const check of completenessChecks) {
    if (!isFilled(getPath(brand, check.key))) {
      gaps.push(gapPhrases[check.key] ?? `Missing ${check.label.toLowerCase()}`);
    }
  }
  if (!brand.voice.sample.trim()) gaps.push('A paragraph that sounds like the brand');
  if (!brand.proof.some((p) => /%|\d/.test(p.value))) gaps.push('No quantified proof point');
  if (!brand.competitors.length) gaps.push('Competitive alternative not named');
  if (!brand.offerings.some((o) => o.price)) gaps.push('No pricing signal');
  const computed = new Set(gaps.map((gap) => gap.toLowerCase()));
  for (const gap of brand.gaps) {
    if (!computed.has(gap.toLowerCase())) gaps.push(gap);
  }
  return gaps;
}

export function applyInterviewAnswers(brand: BrandKit, answers: Record<string, string>): BrandKit {
  const next = structuredClone(brand) as unknown as Record<string, unknown>;
  const timestamp = new Date().toISOString();

  for (const [key, raw] of Object.entries(answers)) {
    const value = raw?.trim();
    if (!value) continue;

    if (key === 'offerings') {
      const offerings = value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [left, ...rest] = line.split(/[—|-]/);
          const maybePrice = rest.join(' ').trim().match(/\$\s?[\d,.]+(?:\s?\/\s?\w+)?/i);
          return {
            name: left.trim(),
            description: rest.join(' ').replace(maybePrice?.[0] ?? '', '').trim(),
            price: maybePrice?.[0],
          };
        });
      setPath(next, 'offerings', offerings);
      continue;
    }

    if (key === 'proof') {
      const proof = value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [value, label, source] = line.split('|').map((part) => part.trim());
          return { value: value ?? line, label: label ?? 'Proof point', source };
        });
      setPath(next, 'proof', proof);
      continue;
    }

    if (['audience', 'valueProps', 'competitors', 'ctas', 'values', 'keywords', 'customerLanguage', 'visual.guardrails'].includes(key)) {
      setPath(next, key, value.split(',').map((v) => v.trim()).filter(Boolean));
      continue;
    }

    if (key === 'objections') {
      const objections = value
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [objection, response] = line.split('|').map((part) => part.trim());
          return { objection: objection ?? line, response: response ?? '' };
        });
      setPath(next, 'objections', objections);
      continue;
    }

    if (key === 'voice.tone' || key === 'voice.dont') {
      setPath(next, key, value.split(',').map((v) => v.trim()).filter(Boolean));
      continue;
    }

    if (key === 'founder') {
      setPath(next, 'founderStory', value);
      continue;
    }

    setPath(next, key, value);
  }

  const result = next as unknown as BrandKit;
  result.meta = {
    ...result.meta,
    updatedAt: timestamp,
  };
  result.gaps = computeGaps(result);
  result.meta.completeness = computeCompleteness(result);
  return result;
}

export function mergeBrand(base: BrandKit, patch: Partial<BrandKit>): BrandKit {
  const normalized = normalizeBrand(patch);
  const merged: BrandKit = {
    ...base,
    ...normalized,
    voice: { ...base.voice, ...(normalized.voice ?? {}) },
    visual: {
      ...base.visual,
      ...(normalized.visual ?? {}),
      assets: { ...base.visual.assets, ...(normalized.visual?.assets ?? {}) },
    },
    meta: { ...base.meta, ...(normalized.meta ?? {}) },
  };
  merged.meta.updatedAt = new Date().toISOString();
  merged.meta.completeness = computeCompleteness(merged);
  merged.gaps = computeGaps(merged);
  return merged;
}

/** Fill fields added after a workspace was created, without clobbering edits. */
export function normalizeBrand(input: Partial<BrandKit> | undefined | null): BrandKit {
  const source = (input ?? {}) as Partial<BrandKit>;
  const defaults = {
    id: source.id ?? 'brand',
    name: source.name ?? 'Untitled brand',
    tagline: source.tagline ?? '',
    oneLiner: source.oneLiner ?? '',
    website: source.website ?? '',
    industry: source.industry ?? '',
    stage: source.stage ?? '',
    founded: source.founded ?? '',
    location: source.location ?? '',
    mission: source.mission ?? '',
    founderStory: source.founderStory ?? '',
    audience: source.audience ?? [],
    values: source.values ?? [],
    valueProps: source.valueProps ?? [],
    customerLanguage: source.customerLanguage ?? [],
    objections: source.objections ?? [],
    voice: {
      tone: source.voice?.tone ?? [],
      do: source.voice?.do ?? [],
      dont: source.voice?.dont ?? [],
      lexicon: source.voice?.lexicon ?? [],
      sample: source.voice?.sample ?? '',
    },
    visual: {
      colors: source.visual?.colors ?? [],
      fonts: source.visual?.fonts ?? [],
      assets: {
        logo: source.visual?.assets?.logo,
        logoDataUri: source.visual?.assets?.logoDataUri,
        wordmark: source.visual?.assets?.wordmark,
        ogImage: source.visual?.assets?.ogImage,
        favicon: source.visual?.assets?.favicon,
        images: source.visual?.assets?.images ?? [],
      },
      notes: source.visual?.notes ?? '',
      guardrails: source.visual?.guardrails ?? [],
    },
    offerings: source.offerings ?? [],
    proof: source.proof ?? [],
    ctas: source.ctas ?? [],
    competitors: source.competitors ?? [],
    keywords: source.keywords ?? [],
    gaps: source.gaps ?? [],
    sources: source.sources ?? [],
    meta: {
      capturedFrom: source.meta?.capturedFrom,
      capturedAt: source.meta?.capturedAt,
      updatedAt: source.meta?.updatedAt ?? new Date().toISOString(),
      completeness: source.meta?.completeness ?? 0,
    },
  } satisfies BrandKit;
  defaults.meta.completeness = computeCompleteness(defaults);
  defaults.gaps = computeGaps(defaults);
  return defaults;
}

export function brandToMarkdown(brand: BrandKit): string {
  const colorRows = brand.visual.colors
    .map((c) => `| ${c.name} | \`${c.hex}\` | ${c.role} |`)
    .join('\n');
  const fontRows = brand.visual.fonts.map((f) => `| ${f.role} | ${f.name} | \`${f.stack}\` |`).join('\n');
  const offers = brand.offerings
    .map((o) => `- **${o.name}**${o.price ? ` — ${o.price}` : ''}: ${o.description}`)
    .join('\n');
  const proof = brand.proof.map((p) => `- **${p.value}** — ${p.label}${p.source ? ` (${p.source})` : ''}`).join('\n');

  return `# ${brand.name} — Brand Kit

> ${brand.tagline}

${brand.oneLiner}

**Website:** ${brand.website || '—'}
**Industry:** ${brand.industry || '—'}
**Stage:** ${brand.stage || '—'}
**Completeness:** ${brand.meta.completeness}%

## Positioning

${brand.mission || '_Not yet answered in the interview._'}

### Founder story

${brand.founderStory || '_Not yet answered in the interview._'}

### Audience

${brand.audience.map((a) => `- ${a}`).join('\n') || '_To be interviewed._'}

### Customer language

${brand.customerLanguage.map((c) => `> ${c}`).join('\n\n') || '_Add verbatim customer phrases._'}

### Value propositions

${brand.valueProps.map((v) => `- ${v}`).join('\n') || '_To be interviewed._'}

### Objections

${brand.objections.map((o) => `- **${o.objection}** → ${o.response}`).join('\n') || '_To be interviewed._'}

### Values

${brand.values.map((v) => `- ${v}`).join('\n') || '_To be interviewed._'}

## Voice

**Tone:** ${brand.voice.tone.join(', ') || '—'}

**Do**
${brand.voice.do.map((v) => `- ${v}`).join('\n') || '- —'}

**Don’t**
${brand.voice.dont.map((v) => `- ${v}`).join('\n') || '- —'}

**Lexicon:** ${brand.voice.lexicon.join(', ') || '—'}

> ${brand.voice.sample || '_Add a sample paragraph in your own voice._'}

## Visual system

| Name | Hex | Role |
| --- | --- | --- |
${colorRows}

| Role | Reference face | Stack |
| --- | --- | --- |
${fontRows}

${brand.visual.notes}

**Guardrails**
${brand.visual.guardrails.map((g) => `- ${g}`).join('\n') || '- None recorded yet.'}

Logo: ${brand.visual.assets.logo || '_not captured_'}

## Offers

${offers || '_To be interviewed._'}

## Proof

${proof || '_To be interviewed._'}

## Calls to action

${brand.ctas.map((c) => `- ${c}`).join('\n') || '_To be interviewed._'}

## Open gaps

${brand.gaps.map((g) => `- [ ] ${g}`).join('\n') || 'Nothing outstanding.'}

## Sources

${brand.sources.map((s) => `- [${s.title}](${s.url}) · ${s.kind} · captured ${s.capturedAt.slice(0, 10)}`).join('\n') || '_None yet._'}

---

_Generated by Fold. Edit any section; this file is the source of truth for every deliverable._
`;
}

export function designSystemCss(brand: BrandKit): string {
  const color = (role: string, fallback: string) =>
    brand.visual.colors.find((c) => c.role === role)?.hex ?? fallback;
  const font = (role: string, fallback: string) =>
    brand.visual.fonts.find((f) => f.role === role)?.stack ?? fallback;
  return `/* ${brand.name} — design tokens, generated by Fold.
   Edit freely: stage 05 (deliverables) reads this file. */
:root {
  --brand-paper: ${color('paper', '#F7F2E8')};
  --brand-ink: ${color('ink', '#131617')};
  --brand-accent: ${color('accent', '#B5562A')};
  --brand-signal: ${color('signal', '#FA8F21')};
  --brand-support: ${color('support', '#17666B')};
  --brand-font-display: ${font('display', "'Instrument Serif', Georgia, serif")};
  --brand-font-body: ${font('body', "'Inter Tight', system-ui, sans-serif")};
  --brand-font-mono: ${font('mono', "ui-monospace, monospace")};
  --brand-radius: 18px;
  --brand-border: 1.5px solid var(--brand-ink);
  --brand-shadow: 6px 6px 0 var(--brand-ink);
}
`;
}
