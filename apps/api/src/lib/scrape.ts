import fs from 'node:fs';
import path from 'node:path';
import { load } from 'cheerio';
import {
  brandSlugFromUrl,
  canonicalUrl,
  hostOf,
  id,
  titleFromUrl,
  truncate,
} from '@fold/core';
import type { BrandKit, SiteCapture } from '@fold/core';
import { PERCEPTION_URL, workspacePath } from '../config';
import { assertPublicEndpoint, fetchPublic } from './network';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 FoldBot/0.1 (+https://github.com/fold)';

const PLATFORM_COLORS = new Set([
  '#0866ff', '#1877f2', '#0a66c2', '#e4405f', '#bd081c', '#ff0069', '#833ab4',
  '#1da1f2', '#1d9bf0', '#000000', '#ffffff', '#25d366', '#ff4500', '#ff0000',
  '#ea4335', '#34a853', '#fbbc05', '#4285f4', '#00a1d6', '#ff2442', '#07c160',
]);

const FALLBACKS: Record<string, string> = {
  signifier: 'Instrument Serif',
  'sohne': 'Inter Tight',
  'söhne': 'Inter Tight',
  'nb international': 'Inter',
  'neue haas': 'Inter Tight',
  'gt america': 'Inter Tight',
  'gt walsheim': 'Inter Tight',
  suisse: 'Inter Tight',
  graphik: 'Inter Tight',
  canela: 'Fraunces',
  tiempos: 'Source Serif 4',
  'times new roman': 'Georgia',
};

interface FetchResult {
  text: string;
  url: string;
  status: number;
  contentType: string;
  bytes: number;
}

async function fetchText(url: string, maxBytes = 1_500_000): Promise<FetchResult> {
  const target = await assertPublicEndpoint(url);
  const response = await fetchPublic(target, {
    headers: {
      'user-agent': UA,
      accept: 'text/html,application/xhtml+xml,text/css;q=0.9,*/*;q=0.5',
      'accept-language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(18_000),
  });
  const contentType = response.headers.get('content-type') ?? '';
  if (!/text\/html|text\/css|application\/xhtml|text\/plain|application\/json/i.test(contentType)) {
    throw new Error(`Unsupported content type: ${contentType || 'unknown'}`);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty response body');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      throw new Error('Page is too large to capture');
    }
    chunks.push(value);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return { text, url: response.url || target.href, status: response.status, contentType, bytes };
}

function absolute(href: string | undefined, base: string): string | undefined {
  if (!href) return undefined;
  try {
    return new URL(href, base).href;
  } catch {
    return undefined;
  }
}

function normalizeHex(input: string): string | undefined {
  let hex = input.trim().toLowerCase();
  if (!hex.startsWith('#')) return undefined;
  hex = hex.slice(1);
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  if (hex.length === 4) hex = hex.slice(0, 3).split('').map((c) => c + c).join('');
  if (hex.length === 8) hex = hex.slice(0, 6);
  if (!/^[0-9a-f]{6}$/.test(hex)) return undefined;
  return `#${hex}`;
}

function rgbToHex(input: string): string | undefined {
  const match = input.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?\s*\)/i);
  if (!match) return undefined;
  const alpha = match[4];
  if (alpha && alpha !== '1' && !alpha.startsWith('100')) return undefined;
  const [r, g, b] = [match[1], match[2], match[3]].map((v) => Math.max(0, Math.min(255, Math.round(Number(v)))));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

interface Swatch {
  hex: string;
  count: number;
  where: string;
}

class ColorBag {
  private map = new Map<string, Swatch>();
  add(raw: string, where: string): void {
    const hex = raw.startsWith('#') ? normalizeHex(raw) : rgbToHex(raw);
    if (!hex) return;
    const existing = this.map.get(hex);
    if (existing) existing.count += 1;
    else this.map.set(hex, { hex, count: 1, where });
  }
  addCss(css: string, where: string): void {
    for (const match of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) this.add(match[0], where);
    for (const match of css.matchAll(/rgba?\([^)]+\)/gi)) this.add(match[0], where);
  }
  values(): Swatch[] {
    return [...this.map.values()].sort((a, b) => b.count - a.count);
  }
}

function hsl(hex: string): { h: number; s: number; l: number } {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h: h * 360, s, l };
}

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(value.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function nameColor(hex: string): string {
  const { h, s, l } = hsl(hex);
  if (s < 0.08) {
    if (l > 0.92) return 'Paper';
    if (l > 0.78) return 'Bone';
    if (l > 0.6) return 'Stone';
    if (l > 0.3) return 'Slate';
    if (l > 0.12) return 'Espresso';
    return 'Ink';
  }
  if (h < 15 || h >= 345) return l < 0.45 ? 'Oxblood' : 'Coral';
  if (h < 38) return l < 0.4 ? 'Rust' : l < 0.62 ? 'Clay' : 'Marigold';
  if (h < 55) return l < 0.5 ? 'Umber' : 'Ochre';
  if (h < 90) return 'Olive';
  if (h < 160) return l < 0.4 ? 'Forest' : 'Sage';
  if (h < 200) return l < 0.45 ? 'Deep Teal' : 'Teal';
  if (h < 250) return 'Cobalt';
  if (h < 290) return 'Iris';
  return 'Plum';
}

function fontKey(family: string): string {
  return family.toLowerCase().replace(/['"]/g, '').trim();
}

function fallbackFor(family: string): string {
  const key = fontKey(family);
  for (const [needle, replacement] of Object.entries(FALLBACKS)) {
    if (key.includes(needle)) return replacement;
  }
  if (/mono|code|jetbrains|menlo/.test(key)) return 'JetBrains Mono';
  if (/serif|times|georgia|garamond|didot|editorial/.test(key)) return 'Fraunces';
  return 'Inter Tight';
}

function stackFor(family: string, fallback: string): string {
  if (fontKey(family) === fontKey(fallback)) {
    if (fallback === 'Instrument Serif') return "'Instrument Serif', Georgia, serif";
    if (fallback === 'Fraunces') return "'Fraunces', Georgia, serif";
    if (fallback === 'JetBrains Mono') return "'JetBrains Mono', ui-monospace, monospace";
    return `'${fallback}', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  }
  return `'${fallback}', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
}

function plausibleOfferings(text: string): { name: string; description: string; price?: string }[] {
  const offers: { name: string; description: string; price?: string }[] = [];
  const seen = new Set<string>();
  const priceRegex = /\$\s?\d[\d,]*(?:\.\d+)?(?:\s?\/\s?(?:mo|month|yr|year))?/gi;
  for (const match of text.matchAll(priceRegex)) {
    const at = match.index ?? 0;
    const before = text.slice(Math.max(0, at - 90), at).replace(/\s+/g, ' ').trim();
    const after = text.slice(at, Math.min(text.length, at + 110)).replace(/\s+/g, ' ').trim();
    const label = before.split(/[.!?·|]/).pop()?.trim() ?? '';
    const name = (label || 'Plan').split(/\s+/).slice(-3).join(' ');
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    offers.push({ name: name.replace(/:$/, '').trim(), description: after.slice(0, 160), price: match[0].replace(/\s+/g, ' ') });
    if (offers.length >= 4) break;
  }
  return offers;
}

function extractProof(text: string): { value: string; label: string; source?: string }[] {
  const proof: { value: string; label: string }[] = [];
  const lines = text
    .split(/\n|(?<=[.!?])\s+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 4 && l.length < 180);
  for (const line of lines) {
    const match = line.match(/((?:\+\s?)?\d[\d,.]*\s?(?:%|×|x|→|\/7|hours?|hrs?|minutes?|days?))/i);
    if (!match) continue;
    if (/©|20\d\d-20\d\d|privacy|terms/i.test(line)) continue;
    const value = match[1].replace(/\s+/g, ' ');
    if (proof.some((p) => p.value === value)) continue;
    const label = line.replace(value, '').replace(/^[-–—|·\s]+/, '').trim().slice(0, 80) || 'Captured claim';
    proof.push({ value, label });
    if (proof.length >= 5) break;
  }
  return proof;
}

function extractCtAs(copy: { label: string }[]): string[] {
  const banned = /^(home|about|pricing|blog|login|sign in|menu|resources|privacy|terms)$/i;
  const action = /^(start|get|try|book|talk|contact|request|see|join|buy|download|open|create)/i;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of copy) {
    const label = item.label.replace(/\s+/g, ' ').trim();
    if (!label || label.length > 32 || banned.test(label)) continue;
    if (!action.test(label)) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= 5) break;
  }
  return out;
}

function inferTone(copy: string): string[] {
  const sentences = copy.split(/(?<=[.!?])\s+/).filter((s) => s.length > 20);
  const avg = sentences.length
    ? sentences.reduce((sum, s) => sum + s.split(/\s+/).length, 0) / sentences.length
    : 20;
  const secondPerson = (copy.match(/\byou\b|\byour\b/gi) ?? []).length;
  const exclamations = (copy.match(/!/g) ?? []).length;
  const jargon = (copy.match(/\b(synergy|leverage|revolutionary|unleash|paradigm|seamless|cutting-edge)\b/gi) ?? []).length;
  const tone = [avg < 15 ? 'Direct' : 'Considered'];
  tone.push(secondPerson > 4 ? 'Warm' : 'Composed');
  tone.push(jargon > 2 ? 'Polished' : 'Plain-spoken');
  if (exclamations > 3) tone.push('Enthusiastic');
  return [...new Set(tone)];
}

export async function captureSite(
  rawUrl: string,
  options: { downloadAssetsTo?: string } = {},
): Promise<SiteCapture> {
  const notes: string[] = [];
  const page = await fetchText(rawUrl);
  const finalUrl = page.url;
  const $ = load(page.text);
  const bag = new ColorBag();

  $('style').each((_, el) => bag.addCss($(el).text(), 'inline <style>'));
  $('[style]').each((_, el) => bag.addCss($(el).attr('style') ?? '', 'element style'));
  bag.addCss($('body').attr('style') ?? '', 'body style');

  const styleSheets: string[] = [];
  $('link[rel="stylesheet"]').each((_, el) => {
    const href = absolute($(el).attr('href'), finalUrl);
    if (href && styleSheets.length < 6) styleSheets.push(href);
  });

  const cssVariables: Record<string, string> = {};
  const fontFamilies = new Map<string, { family: string; source: string; faces: Set<string> }>();
  let displayHint: string | undefined;
  let bodyHint: string | undefined;

  const registerFamily = (family: string, source: string, face?: string) => {
    const clean = family.replace(/["']/g, '').trim();
    if (!clean || /^(inherit|initial|unset|sans-serif|serif|monospace|system-ui|-apple-system|ui-|var\()/i.test(clean)) return;
    if (!fontFamilies.has(clean)) fontFamilies.set(clean, { family: clean, source, faces: new Set() });
    if (face) fontFamilies.get(clean)?.faces.add(face);
  };

  const scanCss = (css: string, source: string) => {
    bag.addCss(css, `stylesheet ${source}`);
    for (const match of css.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsl[a]?\([^)]+\))/g)) {
      const hex = match[2].startsWith('#') ? normalizeHex(match[2]) : rgbToHex(match[2]);
      if (hex) cssVariables[match[1]] = hex;
    }
    for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = match[1].trim().slice(-120);
      const declaration = match[2];
      const familyMatch = declaration.match(/font-family\s*:\s*([^;}]+)/i);
      if (familyMatch) {
        const first = familyMatch[1].split(',')[0]?.replace(/["']/g, '').trim();
        if (first) {
          registerFamily(first, `css ${source}`);
          if (/h1|h2|hero|display|title|headline/i.test(selector)) displayHint = first;
          if (/^body|(^|,)\s*p\b|paragraph|copy/i.test(selector)) bodyHint = first;
        }
      }
      const faceMatch = match[0].match(/@font-face\s*\{([^}]+)\}/);
      if (faceMatch) {
        const family = faceMatch[1].match(/font-family\s*:\s*([^;}]+)/i)?.[1]?.replace(/["']/g, '').trim();
        const src = faceMatch[1].match(/url\(\s*["']?([^"')]+)["']?\s*\)/i)?.[1];
        if (family) registerFamily(family, `@font-face ${source}`, src ? absolute(src, finalUrl) : undefined);
      }
    }
    for (const match of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
      for (const family of match[1].split(',')) registerFamily(family, `css ${source}`);
    }
  };

  scanCss(($('style').text() ?? '').slice(0, 700_000), 'inline');
  for (const sheetUrl of styleSheets.slice(0, 4)) {
    try {
      const sheet = await fetchText(sheetUrl, 700_000);
      scanCss(sheet.text, hostOf(sheetUrl));
    } catch (error) {
      notes.push(`Could not fetch stylesheet ${sheetUrl}: ${(error as Error).message}`);
    }
  }

  $('link[href*="fonts.googleapis.com"], link[href*="fonts.gstatic.com"]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    for (const match of href.matchAll(/family=([^&:]+)/g)) {
      const family = decodeURIComponent(match[1].replace(/\+/g, ' ')).split(':')[0];
      if (family) registerFamily(family, 'Google Fonts', href);
    }
  });

  const title = ($('meta[property="og:title"]').attr('content') || $('title').text() || hostOf(finalUrl)).trim();
  const description = (
    $('meta[name="description"]').attr('content') ||
    $('meta[property="og:description"]').attr('content') ||
    ''
  ).trim();
  const siteName = ($('meta[property="og:site_name"]').attr('content') || title.split(/[—|·:]/)[0] || titleFromUrl(finalUrl)).trim();

  const headlines = $('h1, h2')
    .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
    .get()
    .filter((text) => text.length > 2 && text.length < 120)
    .slice(0, 12);

  const paragraphs = $('main p, article p, section p, p')
    .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
    .get()
    .filter((text) => text.length > 45 && !/^©|cookie|privacy policy|terms of service/i.test(text))
    .slice(0, 24);

  const nav = $('nav a, header a')
    .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
    .get()
    .filter((text) => text.length > 1 && text.length < 40)
    .slice(0, 20);

  const links = $('nav a, header a, footer a')
    .map((_, el) => ({
      label: $(el).text().replace(/\s+/g, ' ').trim(),
      href: absolute($(el).attr('href'), finalUrl) ?? '',
    }))
    .get()
    .filter((link) => link.label && link.href)
    .slice(0, 40);

  const logoCandidates: string[] = [];
  const pushLogo = (url?: string) => {
    if (url && !logoCandidates.includes(url)) logoCandidates.push(url);
  };
  $('header img, nav img').each((_, el) => pushLogo(absolute($(el).attr('src'), finalUrl)));
  $('img[alt*="logo" i], img[src*="logo" i], img[class*="logo" i]').each((_, el) =>
    pushLogo(absolute($(el).attr('src'), finalUrl)),
  );
  $('link[rel="icon"], link[rel="apple-touch-icon"]').each((_, el) =>
    pushLogo(absolute($(el).attr('href'), finalUrl)),
  );
  pushLogo(absolute($('meta[property="og:image"]').attr('content'), finalUrl));

  const images = $('main img, article img, header img, section img')
    .map((_, el) => ({
      url: absolute($(el).attr('src'), finalUrl) ?? '',
      alt: ($(el).attr('alt') ?? '').replace(/\s+/g, ' ').trim(),
    }))
    .get()
    .filter((img) => img.url && !/sprite|icon|avatar|favicon/i.test(img.url))
    .slice(0, 10);

  const meta: Record<string, string> = {};
  $('meta[property^="og:"], meta[name^="twitter:"]').each((_, el) => {
    const key = $(el).attr('property') || $(el).attr('name');
    const value = $(el).attr('content');
    if (key && value) meta[key] = value;
  });

  const text = $('body').text().replace(/\s+/g, ' ').trim();
  const ctas = extractCtAs(
    $('a, button')
      .map((_, el) => ({ label: $(el).text().replace(/\s+/g, ' ').trim() }))
      .get(),
  );

  const fonts = [...fontFamilies.values()]
    .filter((f) => f.family.length < 48)
    .slice(0, 8)
    .map((f) => ({ family: f.family, source: f.source, faces: [...f.faces].slice(0, 4) }));

  const capture: SiteCapture = {
    url: rawUrl,
    finalUrl,
    fetchedAt: new Date().toISOString(),
    status: page.status,
    title,
    description,
    siteName,
    headlines,
    nav,
    paragraphs,
    offerings: plausibleOfferings(text).map((o) => `${o.name}${o.price ? ` — ${o.price}` : ''}`),
    colors: bag
      .values()
      .filter((c) => !PLATFORM_COLORS.has(c.hex))
      .slice(0, 18),
    cssVariables,
    fonts,
    logoCandidates: logoCandidates.slice(0, 6),
    images,
    links,
    styleSheets,
    meta,
    text: text.slice(0, 40_000),
    htmlBytes: page.bytes,
    notes,
  };

  // Internal hints used by the brand derivation (kept out of JSON consumers' way).
  Object.assign(capture, {
    _hints: { displayHint, bodyHint, tone: inferTone(text), ctas, proof: extractProof(text) },
  });

  if (options.downloadAssetsTo) {
    const dir = options.downloadAssetsTo;
    fs.mkdirSync(dir, { recursive: true });
    const logo = capture.logoCandidates[0];
    if (logo) {
      const saved = await downloadAsset(logo, dir, 'logo');
      if (saved) {
        capture.logoDataUri = saved.dataUri;
        capture.localLogo = saved.path;
      }
    }
    const og = absolute(capture.meta['og:image'], finalUrl);
    if (og && og !== logo) {
      const saved = await downloadAsset(og, dir, 'og');
      if (saved) capture.localOg = saved.path;
    }
  }

  // Optional rendered capture (JS-heavy sites, screenshot) via Python sidecar.
  if (PERCEPTION_URL) {
    try {
      const response = await fetch(`${PERCEPTION_URL.replace(/\/$/, '')}/scrape`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: finalUrl }),
        signal: AbortSignal.timeout(45_000),
      });
      if (response.ok) {
        const rendered = (await response.json()) as { text?: string; screenshot?: string };
        if (rendered.text && rendered.text.length > capture.text.length) capture.text = rendered.text.slice(0, 60_000);
        if (rendered.screenshot) capture.screenshot = rendered.screenshot;
        notes.push('Rendered with the perception sidecar.');
      }
    } catch (error) {
      notes.push(`Perception sidecar unavailable: ${(error as Error).message}`);
    }
  }

  return capture;
}

async function downloadAsset(
  url: string,
  dir: string,
  prefix: string,
): Promise<{ path: string; dataUri: string } | undefined> {
  try {
    const target = await assertPublicEndpoint(url);
    const response = await fetchPublic(target, {
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return undefined;
    const type = response.headers.get('content-type') ?? '';
    if (!/image\/|svg|icon/i.test(type)) return undefined;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > 3_000_000) return undefined;
    const ext =
      type.includes('svg') ? 'svg' : type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('jpeg') ? 'jpg' : 'img';
    const filename = `${prefix}.${ext}`;
    fs.writeFileSync(path.join(dir, filename), buffer);
    return {
      path: path.join(dir, filename),
      dataUri: `data:${type.split(';')[0] || 'image/png'};base64,${buffer.toString('base64')}`,
    };
  } catch {
    return undefined;
  }
}

export async function captureArxiv(rawUrl: string): Promise<{
  capture: SiteCapture;
  note: string;
  meta: Record<string, string>;
}> {
  const url = new URL(rawUrl);
  const arxivId = url.pathname.replace(/^\/(abs|pdf|html)\//, '').replace(/v\d+$/, '').replace(/\.pdf$/, '');
  const absUrl = `https://arxiv.org/abs/${arxivId}`;
  const page = await fetchText(absUrl);
  const $ = load(page.text);
  const title = ($('h1.title').text() || $('meta[name="citation_title"]').attr('content') || 'arXiv paper')
    .replace(/^Title:\s*/i, '')
    .trim();
  const abstract = ($('blockquote.abstract').text() || '').replace(/^Abstract:\s*/i, '').trim();
  const authors = $('div.authors a').map((_, el) => $(el).text().trim()).get();
  const submitted = $('div.dateline').text().replace(/\s+/g, ' ').trim();
  const subjects = $('td.subjects').text().replace(/\s+/g, ' ').trim();
  const note = `# ${title}

**Source:** ${absUrl}
**Authors:** ${authors.join(', ') || 'Unknown'}
**Submitted:** ${submitted || 'Unknown'}
**Subjects:** ${subjects || 'cs.AI'}
**Captured:** ${new Date().toISOString()}

## Abstract

${abstract || 'Abstract unavailable.'}

## Why this is in the workspace

Captured as a source for Fold's method and the agent's behavior. The paper
describes folder structure as agent architecture:
numbered stages, markdown contracts, layered context, human review gates.

## Notes for Clerk

- Use the five-layer hierarchy (AGENT.md, CONTEXT.md, stage CONTEXT.md, references, output).
- Scope context per stage; do not load the whole workspace.
- Treat every intermediate artifact as an editable handoff.
- Review gates are where the human corrects direction.

[Read the paper](${absUrl})
`;

  const capture = {
    url: rawUrl,
    finalUrl: absUrl,
    fetchedAt: new Date().toISOString(),
    status: page.status,
    title,
    description: abstract.slice(0, 300),
    siteName: 'arXiv',
    headlines: [title],
    nav: [],
    paragraphs: [abstract],
    offerings: [],
    colors: [],
    cssVariables: {},
    fonts: [],
    logoCandidates: [],
    images: [],
    links: [{ label: title, href: absUrl }],
    styleSheets: [],
    meta: {
      'citation_title': title,
      'citation_author': authors.join(', '),
      'citation_arxiv_id': arxivId,
    },
    text: `${title}\n\n${authors.join(', ')}\n\n${abstract}`,
    htmlBytes: page.bytes,
    notes: ['Captured from arXiv. Full text may require HTML/PDF extraction.'],
  } as SiteCapture;

  return { capture, note, meta: { arxivId, authors: authors.join(', '), title, abstract } };
}

/** Fill a blank brand kit from a live capture. Existing human edits win. */
export function deriveBrandFromCapture(
  capture: SiteCapture,
  base: BrandKit,
): BrandKit {
  const hints = (capture as unknown as {
    _hints?: {
      displayHint?: string;
      bodyHint?: string;
      tone?: string[];
      ctas?: string[];
      proof?: { value: string; label: string }[];
    };
  })._hints;

  const brand: BrandKit = structuredClone(base);
  const fill = <T>(current: T, next: T): T => {
    if (Array.isArray(current)) return (current.length ? current : next) as T;
    if (typeof current === 'string') return (current.trim() ? current : next) as T;
    return current ?? next;
  };

  const host = hostOf(capture.finalUrl);
  brand.name = fill(brand.name, capture.siteName || titleFromUrl(capture.finalUrl));
  brand.oneLiner = fill(brand.oneLiner, truncate(capture.description, 180));
  brand.tagline = fill(brand.tagline, truncate(capture.headlines[0] ?? '', 80));
  brand.website = capture.finalUrl;
  brand.mission = fill(brand.mission, capture.description);
  brand.audience = fill(brand.audience, extractAudience(capture.text));
  brand.valueProps = fill(brand.valueProps, capture.paragraphs.slice(0, 3).map((p) => truncate(p, 150)));
  brand.voice.tone = fill(brand.voice.tone, hints?.tone ?? ['Direct', 'Warm']);
  brand.voice.sample = fill(brand.voice.sample, capture.paragraphs[0] ?? '');
  brand.voice.do = brand.voice.do.length
    ? brand.voice.do
    : [
        'Lead with the customer’s situation.',
        'Keep sentences short enough to say out loud.',
        'Use the words that appear on the site, not category jargon.',
      ];
  brand.voice.dont = brand.voice.dont.length
    ? brand.voice.dont
    : ['Invent proof', 'Use hype adjectives', 'Sound like every other software company'];
  brand.voice.lexicon = fill(brand.voice.lexicon, extractLexicon(capture.text, host));

  // Colours: role assignment with evidence.
  const swatches = capture.colors
    .map((c) => {
      const { h, s } = hsl(c.hex);
      return { ...c, h, s, l: luminance(c.hex) };
    })
    .filter((c) => c.hex !== '#ffffff' && c.hex !== '#000000');
  if (swatches.length) {
    const light = [...swatches].sort((a, b) => b.l - a.l);
    const dark = [...swatches].sort((a, b) => a.l - b.l);
    const paper = light.find((c) => c.l > 0.82 && c.count > 1) ?? light[0];
    const ink = dark.find((c) => c.l < 0.22 && c.count > 1) ?? dark[0];
    const candidates = swatches
      .filter((c) => c.hex !== paper.hex && c.hex !== ink.hex && c.l > 0.18 && c.l < 0.82)
      .filter((c) => c.s > 0.18)
      .sort((a, b) => b.count - a.count);
    const accent = candidates[0];
    const signal = candidates.find((c) => accent && hueDistance(c.h, accent.h) > 35);
    const support = candidates.find(
      (c) => accent && c.hex !== accent.hex && c.hex !== signal?.hex && hueDistance(c.h, accent.h) > 55,
    );
    const chosen = [paper, ink, accent, signal, support].filter(Boolean) as typeof swatches;
    const seen = new Set<string>();
    brand.visual.colors = chosen
      .filter((c) => {
        if (seen.has(c.hex)) return false;
        seen.add(c.hex);
        return true;
      })
      .map((c, index) => ({
        name: nameColor(c.hex),
        hex: c.hex,
        role: (['paper', 'ink', 'accent', 'signal', 'support'] as const)[index] ?? 'neutral',
        source: `${c.where} · ${c.count} use${c.count === 1 ? '' : 's'}`,
      }));
  }

  // Type: captured names, open fallbacks.
  if (capture.fonts.length) {
    const display = hints?.displayHint;
    const ordered = [...capture.fonts].sort((a, b) => {
      if (display && a.family === display) return -1;
      if (display && b.family === display) return 1;
      return 0;
    });
    const picked = ordered.slice(0, 3).map((font, index) => {
      const fallback = fallbackFor(font.family);
      const role = /mono|code/i.test(font.family)
        ? 'mono'
        : index === 0 || font.family === display
          ? 'display'
          : 'body';
      return {
        name: font.family,
        role: role as 'display' | 'body' | 'mono',
        family: fallback,
        stack: stackFor(font.family, fallback),
        source: font.source,
      };
    });
    if (!picked.some((f) => f.role === 'body')) {
      picked.push({
        name: 'System body',
        role: 'body',
        family: 'Inter Tight',
        stack: "'Inter Tight', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        source: 'Fold fallback',
      });
    }
    brand.visual.fonts = picked.slice(0, 3);
  }

  brand.visual.assets.logo = capture.logoDataUri || capture.logoCandidates[0] || brand.visual.assets.logo;
  if ('logoDataUri' in capture && typeof capture.logoDataUri === 'string') {
    brand.visual.assets.logoDataUri = capture.logoDataUri;
  }
  brand.visual.assets.ogImage = capture.meta['og:image'] || brand.visual.assets.ogImage;
  brand.visual.assets.images = capture.images.slice(0, 6);
  if (!brand.visual.notes.trim()) {
    brand.visual.notes = describeVisualSystem(brand);
  }

  brand.offerings = fill(brand.offerings, plausibleOfferings(capture.text));
  const proof = hints?.proof ?? extractProof(capture.text);
  brand.proof = fill(brand.proof, proof.map((p) => ({ ...p, source: host })));
  brand.ctas = fill(brand.ctas, hints?.ctas ?? capture.nav.filter((n) => /start|book|demo|try/i.test(n)).slice(0, 3));
  brand.keywords = fill(brand.keywords, extractKeywords(capture));

  const timestamp = new Date().toISOString();
  brand.sources = dedupeSources([
    ...brand.sources,
    { url: capture.finalUrl, title: capture.title, capturedAt: timestamp, kind: 'website' },
  ]);
  brand.meta.capturedFrom = capture.finalUrl;
  brand.meta.capturedAt = timestamp;
  brand.meta.updatedAt = timestamp;
  brand.visual.notes = brand.visual.notes || describeVisualSystem(brand);

  return brand;
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return Math.min(diff, 360 - diff);
}

function dedupeSources(sources: BrandKit['sources']): BrandKit['sources'] {
  const map = new Map<string, BrandKit['sources'][number]>();
  for (const source of sources) map.set(canonicalUrl(source.url), source);
  return [...map.values()];
}

function extractAudience(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/\bfor ([a-z][a-z\s,'-]{4,45})\b/gi)) {
    const phrase = match[1].replace(/^(the|a|an) /i, '').replace(/[.,;:!?].*$/, '').trim();
    if (!phrase || /everyone|anyone|more information|over \d/i.test(phrase)) continue;
    const cleaned = phrase.charAt(0).toUpperCase() + phrase.slice(1);
    if (!found.some((f) => f.toLowerCase() === cleaned.toLowerCase())) found.push(cleaned);
    if (found.length >= 3) break;
  }
  return found;
}

function extractLexicon(text: string, host: string): string[] {
  const words = text.toLowerCase().match(/[a-z][a-z'-]{4,}/g) ?? [];
  const stop = new Set(
    'about their there these those which while where what when with from have this that your you will more than into been were they them then some such only also just like over very much make made can may should would could our out not are was for the and but all any its has had how who why use using used get gets got our yours ours'.split(
      ' ',
    ),
  );
  const counts = new Map<string, number>();
  for (const word of words) {
    if (stop.has(word) || word.includes(host.split('.')[0])) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= 3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word);
}

function extractKeywords(capture: SiteCapture): string[] {
  const meta = (capture.meta['keywords'] ?? '') as string;
  const fromMeta = meta ? meta.split(',').map((k) => k.trim()).filter(Boolean) : [];
  const words = `${capture.title} ${capture.description}`
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/gi, ''))
    .filter((w) => w.length > 4);
  return [...new Set([...fromMeta, ...words.slice(0, 6)])].slice(0, 8);
}

function describeVisualSystem(brand: BrandKit): string {
  const accent = brand.visual.colors.find((c) => c.role === 'accent')?.name ?? 'one accent';
  const paper = brand.visual.colors.find((c) => c.role === 'paper')?.name ?? 'warm paper';
  const display = brand.visual.fonts.find((f) => f.role === 'display')?.name ?? 'the display face';
  return `${paper} surfaces, dark ink, ${accent} as the single accent. ${display} for statements; a quiet grotesk for interface. Ruled borders, generous margins, no decorative gradients.`;
}

/** A neutral starting point extracted from the page, not a finished brand. */
export function brandNameFromUrl(url: string): string {
  return brandSlugFromUrl(url)
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

export function newCaptureId(): string {
  return id('cap');
}

export function outputDirFor(slug: string): string {
  return path.join(
    workspacePath(slug),
    'stages/02_source_capture/output',
  );
}
