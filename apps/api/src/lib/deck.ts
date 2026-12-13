import fs from 'node:fs';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';
import {
  escapeHtml,
  slugify,
  truncate,
  type BrandKit,
  type Deliverable,
} from '@fold/core';
import { workspacePath } from '../config';
import { llmStatus, completeJson } from './llm';
import { readBrand, saveDeliverable } from './store';

export interface DeckSlide {
  layout: 'cover' | 'statement' | 'split' | 'stats' | 'cards' | 'list' | 'close';
  kicker?: string;
  title: string;
  body?: string;
  bullets?: string[];
  stats?: { value: string; label: string; source?: string }[];
  cards?: { title: string; body: string; note?: string }[];
  tone?: 'paper' | 'ink' | 'accent';
  footnote?: string;
}

export interface DeckOutline {
  title: string;
  subtitle: string;
  kicker: string;
  slides: DeckSlide[];
}

export interface ProposalDoc {
  title: string;
  recipient: string;
  date: string;
  sections: { heading: string; body: string; bullets?: string[] }[];
}

function year(): number {
  return new Date().getFullYear();
}

function emLast(text: string): string {
  const words = text.trim().split(/\s+/);
  if (words.length < 2) return escapeHtml(text);
  const last = words.pop() as string;
  return `${escapeHtml(words.join(' '))} <em>${escapeHtml(last)}</em>`;
}

function color(brand: BrandKit, role: string, fallback: string): string {
  return brand.visual.colors.find((c) => c.role === role)?.hex ?? fallback;
}

function contact(brand: BrandKit): string {
  return brand.website?.replace(/^https?:\/\//, '').replace(/\/$/, '') || 'fold.local';
}

export function deterministicOutline(
  brand: BrandKit,
  options: { brief?: string; slides?: number; type?: 'deck' | 'proposal' } = {},
): DeckOutline {
  const target = Math.max(6, Math.min(14, options.slides ?? 10));
  const tagline = brand.tagline || brand.voice.sample.split(/(?<=[.!?])\s/)[0] || brand.oneLiner;
  const audience = brand.audience.length ? brand.audience : ['The people this brand serves'];
  const values = brand.values.length ? brand.values : ['Do the work', 'Keep the voice', 'Show what moved'];
  const valueProps = brand.valueProps.length
    ? brand.valueProps
    : [brand.oneLiner || brand.mission || 'A clear promise, stated plainly.'];
  const offers = brand.offerings.length
    ? brand.offerings
    : [{ name: brand.name, description: brand.oneLiner || brand.mission || 'The core offer.' }];
  const proof = brand.proof.slice(0, 3);

  const pool: DeckSlide[] = [
    {
      layout: 'cover',
      kicker: options.brief ? truncate(options.brief, 70) : `Brand book · ${year()}`,
      title: brand.name,
      body: tagline,
      tone: 'paper',
    },
    {
      layout: 'statement',
      kicker: 'The idea',
      title: tagline,
      body: brand.oneLiner,
      tone: 'accent',
    },
    {
      layout: 'split',
      kicker: 'Who it is for',
      title: 'Built for a specific person, not everyone.',
      body: brand.oneLiner,
      bullets: audience,
      tone: 'paper',
    },
    {
      layout: 'split',
      kicker: 'Why we exist',
      title: 'The work matters. The overhead does not.',
      body: brand.mission || tagline,
      bullets: values.slice(0, 3),
      tone: 'paper',
    },
    {
      layout: 'cards',
      kicker: 'What you can start today',
      title: 'One system. A few honest ways in.',
      cards: offers.slice(0, 4).map((offer) => ({
        title: offer.name,
        body: offer.description,
        note: offer.price,
      })),
      tone: 'paper',
    },
    {
      layout: 'split',
      kicker: 'Why us',
      title: 'The difference is in the daily work.',
      body: brand.oneLiner,
      bullets: valueProps.slice(0, 4),
      tone: 'ink',
    },
    {
      layout: 'stats',
      kicker: 'Proof, not promises',
      title: 'What changed when people used it.',
      stats: proof.length
        ? proof.map((p) => ({ value: p.value, label: p.label, source: p.source }))
        : [{ value: '—', label: 'Add a proof point in the brand interview' }],
      tone: 'paper',
    },
    {
      layout: 'list',
      kicker: 'What we believe',
      title: 'A short list we refuse to compromise on.',
      bullets: values.slice(0, 5),
      tone: 'paper',
    },
    {
      layout: 'split',
      kicker: 'The offer',
      title: 'Start with the smallest useful step.',
      body: brand.ctas[0]
        ? `The next step is simple: ${brand.ctas[0].toLowerCase()}.`
        : 'The next step is a conversation.',
      bullets: offers.slice(0, 3).map((o) => `${o.name}${o.price ? ` · ${o.price}` : ''} — ${truncate(o.description, 90)}`),
      tone: 'paper',
    },
    {
      layout: 'close',
      kicker: 'Next',
      title: brand.ctas[0] || 'Let’s make it real.',
      body: brand.website ? `${contact(brand)}` : brand.oneLiner,
      tone: 'ink',
    },
  ];

  const slides = pool.slice(0, Math.max(6, target));
  if (!slides.some((s) => s.layout === 'close')) slides.push(pool[pool.length - 1]);
  return {
    title: brand.name,
    subtitle: tagline || brand.oneLiner,
    kicker: `Brand deck · ${year()}`,
    slides,
  };
}

async function llmOutline(
  brand: BrandKit,
  brief: string,
  slides: number,
  knowledge: string,
): Promise<DeckOutline | null> {
  if (!llmStatus().configured) return null;
  try {
    const result = await completeJson<DeckOutline>({
      system:
        'You are Clerk, a brand deck writer inside Fold. You use only the supplied brand facts. You never invent metrics, quotes, customers, or logos. You write short, concrete, human copy. Return JSON only.',
      prompt: `Build a ${slides}-slide brand deck for this company.

BRIEF FOR THIS DECK: ${brief || 'A general brand deck for a prospective client.'}

BRAND KIT (facts you may use):
${JSON.stringify(brand, null, 2).slice(0, 16000)}

KNOWLEDGE BASE EXCERPTS:
${knowledge.slice(0, 5000)}

Return exactly this JSON shape:
{
  "title": string,
  "subtitle": string,
  "kicker": string,
  "slides": [
    {
      "layout": "cover" | "statement" | "split" | "stats" | "cards" | "list" | "close",
      "kicker": string,
      "title": string,
      "body": string,
      "bullets": string[],
      "stats": [{"value": string, "label": string, "source": string}],
      "cards": [{"title": string, "body": string, "note": string}],
      "tone": "paper" | "ink" | "accent",
      "footnote": string
    }
  ]
}

Rules: first slide is a cover, last is a close. One idea per slide.
Titles are statements, not labels. 4–7 slides may use bullets. Proof slides
use only numbers in the brand kit. Avoid the word revolutionary and any hype.
Target ${slides} slides.`,
      maxTokens: 2600,
      temperature: 0.6,
    });
    if (!Array.isArray(result.slides) || result.slides.length < 4) return null;
    result.slides = result.slides.slice(0, 14).map((slide, index) => ({
      ...slide,
      layout: ['cover', 'statement', 'split', 'stats', 'cards', 'list', 'close'].includes(slide.layout)
        ? slide.layout
        : 'split',
      tone: slide.tone ?? (index === 0 ? 'paper' : index === result.slides.length - 1 ? 'ink' : 'paper'),
    }));
    return {
      title: result.title || brand.name,
      subtitle: result.subtitle || brand.tagline,
      kicker: result.kicker || `Brand deck · ${year()}`,
      slides: result.slides,
    };
  } catch (error) {
    console.warn('[deck] model outline failed, using deterministic outline:', (error as Error).message);
    return null;
  }
}

export async function buildDeckOutline(
  brand: BrandKit,
  options: { brief?: string; slides?: number; knowledge?: string; noModel?: boolean } = {},
): Promise<DeckOutline> {
  if (options.noModel) return deterministicOutline(brand, options);
  const model = await llmOutline(
    brand,
    options.brief ?? '',
    options.slides ?? 10,
    options.knowledge ?? '',
  );
  return model ?? deterministicOutline(brand, options);
}

function logoMarkup(brand: BrandKit, compact = false): string {
  const logo = brand.visual.assets.logoDataUri;
  if (logo) return `<img class="logo${compact ? ' logo--compact' : ''}" src="${logo}" alt="${escapeHtml(brand.name)}" />`;
  return `<span class="wordmark${compact ? ' wordmark--compact' : ''}">${escapeHtml(brand.name)}</span>`;
}

function bulletsHtml(bullets?: string[]): string {
  if (!bullets?.length) return '';
  return `<ul class="bullets">${bullets
    .slice(0, 5)
    .map((b) => `<li>${escapeHtml(b)}</li>`)
    .join('')}</ul>`;
}

function slideMarkup(slide: DeckSlide, brand: BrandKit, index: number, total: number): string {
  const num = String(index + 1).padStart(2, '0');
  const tone = slide.tone ?? 'paper';
  const foot = `<div class="slide__foot"><span>${escapeHtml(brand.name)}</span><span>${num} / ${String(total).padStart(2, '0')}</span></div>`;

  if (slide.layout === 'cover') {
    return `<section class="slide slide--cover tone-${tone}" data-index="${index}">
      <header class="slide__top">${logoMarkup(brand)}<span class="mono-kicker">${escapeHtml(slide.kicker ?? `Brand deck · ${year()}`)}</span></header>
      <div class="cover__body">
        <h1 class="cover__title">${emLast(slide.title)}</h1>
        <p class="cover__sub">${escapeHtml(slide.body ?? '')}</p>
      </div>
      <div class="cover__mark" aria-hidden="true">✳</div>
      ${foot}
    </section>`;
  }

  if (slide.layout === 'statement') {
    return `<section class="slide slide--statement tone-${tone}" data-index="${index}">
      <header class="slide__top">${logoMarkup(brand, true)}<span class="mono-kicker">${escapeHtml(slide.kicker ?? '')}</span></header>
      <div class="statement__body">
        <span class="rule"></span>
        <h2>${emLast(slide.title)}</h2>
        ${slide.body ? `<p>${escapeHtml(slide.body)}</p>` : ''}
      </div>
      ${foot}
    </section>`;
  }

  if (slide.layout === 'stats') {
    return `<section class="slide slide--stats tone-${tone}" data-index="${index}">
      <header class="slide__top">${logoMarkup(brand, true)}<span class="mono-kicker">${escapeHtml(slide.kicker ?? '')}</span></header>
      <h2 class="section-title">${emLast(slide.title)}</h2>
      <div class="stats-grid">
        ${(slide.stats ?? []).slice(0, 4).map((stat) => `<div class="stat"><strong>${escapeHtml(stat.value)}</strong><span>${escapeHtml(stat.label)}</span>${stat.source ? `<small>${escapeHtml(stat.source)}</small>` : ''}</div>`).join('')}
      </div>
      ${slide.body ? `<p class="slide__note">${escapeHtml(slide.body)}</p>` : ''}
      ${foot}
    </section>`;
  }

  if (slide.layout === 'cards') {
    return `<section class="slide slide--cards tone-${tone}" data-index="${index}">
      <header class="slide__top">${logoMarkup(brand, true)}<span class="mono-kicker">${escapeHtml(slide.kicker ?? '')}</span></header>
      <h2 class="section-title">${emLast(slide.title)}</h2>
      <div class="card-grid card-grid--${Math.min(4, (slide.cards ?? []).length)}">
        ${(slide.cards ?? []).slice(0, 4).map((card) => `<div class="deck-card"><div class="deck-card__top"><h3>${escapeHtml(card.title)}</h3>${card.note ? `<span class="price">${escapeHtml(card.note)}</span>` : ''}</div><p>${escapeHtml(card.body)}</p></div>`).join('')}
      </div>
      ${foot}
    </section>`;
  }

  if (slide.layout === 'list') {
    return `<section class="slide slide--list tone-${tone}" data-index="${index}">
      <header class="slide__top">${logoMarkup(brand, true)}<span class="mono-kicker">${escapeHtml(slide.kicker ?? '')}</span></header>
      <div class="list-layout">
        <h2 class="section-title">${emLast(slide.title)}</h2>
        <ol class="big-list">${(slide.bullets ?? []).slice(0, 5).map((b) => `<li><span>${escapeHtml(b)}</span></li>`).join('')}</ol>
      </div>
      ${foot}
    </section>`;
  }

  if (slide.layout === 'close') {
    return `<section class="slide slide--close tone-${tone}" data-index="${index}">
      <header class="slide__top">${logoMarkup(brand, true)}<span class="mono-kicker">${escapeHtml(slide.kicker ?? 'Next')}</span></header>
      <div class="close__body">
        <h2>${emLast(slide.title)}</h2>
        <p>${escapeHtml(slide.body ?? '')}</p>
        <div class="close__cta">${escapeHtml(brand.ctas[0] ?? 'Get in touch')} <span>→</span></div>
      </div>
      <div class="close__foot">${brand.website ? escapeHtml(contact(brand)) : 'Made with Fold'} · ${year()}</div>
      ${foot}
    </section>`;
  }

  return `<section class="slide slide--split tone-${tone}" data-index="${index}">
    <header class="slide__top">${logoMarkup(brand, true)}<span class="mono-kicker">${escapeHtml(slide.kicker ?? '')}</span></header>
    <div class="split-layout">
      <div class="split-layout__left"><h2 class="section-title">${emLast(slide.title)}</h2></div>
      <div class="split-layout__right">${slide.body ? `<p class="lede">${escapeHtml(slide.body)}</p>` : ''}${bulletsHtml(slide.bullets)}</div>
    </div>
    ${slide.footnote ? `<div class="slide__note">${escapeHtml(slide.footnote)}</div>` : ''}
    ${foot}
  </section>`;
}

export function renderDeckHtml(brand: BrandKit, outline: DeckOutline): string {
  const paper = color(brand, 'paper', '#F7F2E8');
  const ink = color(brand, 'ink', '#131617');
  const accent = color(brand, 'accent', '#B5562A');
  const signal = color(brand, 'signal', '#FA8F21');
  const support = color(brand, 'support', '#17666B');
  const display = brand.visual.fonts.find((f) => f.role === 'display')?.stack ?? "'Instrument Serif', Georgia, serif";
  const body = brand.visual.fonts.find((f) => f.role === 'body')?.stack ?? "'Inter Tight', system-ui, sans-serif";
  const mono = brand.visual.fonts.find((f) => f.role === 'mono')?.stack ?? "'JetBrains Mono', monospace";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(outline.title)} — ${escapeHtml(outline.subtitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@300;400;500;600;700&family=Fraunces:opsz,wght@9..144,300..700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
<style>
:root{
  --paper:${paper}; --ink:${ink}; --accent:${accent}; --signal:${signal}; --support:${support};
  --display:${display}; --body:${body}; --mono:${mono};
  --rule: color-mix(in srgb, var(--ink) 22%, transparent);
  --scale: 1;
}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:#0d0c0b;color:var(--ink);font-family:var(--body)}
body{overflow:hidden}
.deck-stage{position:fixed;inset:0;display:grid;place-items:center}
.slide{width:1280px;height:720px;position:absolute;background:var(--paper);padding:64px 72px 52px;display:none;flex-direction:column;transform:scale(var(--scale));transform-origin:center center;overflow:hidden}
.slide.active{display:flex}
.slide::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.035;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E")}
.tone-ink{background:var(--ink);color:var(--paper)}
.tone-accent{background:var(--accent);color:var(--paper)}
.tone-ink .mono-kicker,.tone-accent .mono-kicker,.tone-ink .slide__foot,.tone-accent .slide__foot{color:color-mix(in srgb,var(--paper) 72%, transparent)}
.tone-ink .wordmark,.tone-accent .wordmark{color:var(--paper)}
.slide__top{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;z-index:2}
.slide__top .logo{height:32px;width:auto;max-width:200px;object-fit:contain}
.slide__top .logo--compact{height:24px;max-width:150px}
.wordmark{font-family:var(--display);font-style:italic;font-size:30px;letter-spacing:-.01em}
.wordmark--compact{font-size:23px}
.mono-kicker{font-family:var(--mono);font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:color-mix(in srgb,var(--ink) 55%,transparent);max-width:330px;text-align:right;line-height:1.5}
.slide__foot{margin-top:auto;display:flex;justify-content:space-between;gap:20px;font-family:var(--mono);font-size:10px;letter-spacing:.09em;text-transform:uppercase;color:color-mix(in srgb,var(--ink) 48%,transparent);z-index:2}
.tone-ink .slide__foot,.tone-accent .slide__foot{color:color-mix(in srgb,var(--paper) 60%,transparent)}
h1,h2,h3,p{margin:0}
.cover__body{margin-top:auto;margin-bottom:auto;max-width:1000px;z-index:2}
.cover__title{font-family:var(--display);font-weight:400;font-size:132px;line-height:.9;letter-spacing:-.045em;margin-bottom:28px}
.cover__title em,.section-title em,.statement__body h2 em,.close__body h2 em{font-style:italic;color:var(--accent)}
.tone-ink .cover__title em,.tone-ink .section-title em,.tone-accent .cover__title em,.tone-accent .section-title em,.tone-ink .statement__body h2 em,.tone-accent .statement__body h2 em,.tone-ink .close__body h2 em{color:var(--signal)}
.cover__sub{font-size:24px;line-height:1.35;max-width:620px;color:color-mix(in srgb,var(--ink) 76%,transparent)}
.tone-ink .cover__sub,.tone-accent .cover__sub{color:color-mix(in srgb,var(--paper) 82%,transparent)}
.cover__mark{position:absolute;right:58px;bottom:44px;font-size:230px;line-height:1;color:var(--signal);opacity:.95;font-family:var(--display);z-index:1}
.statement__body{margin:auto 0;max-width:1000px;z-index:2}
.rule{display:block;width:88px;height:3px;background:var(--signal);margin-bottom:34px}
.statement__body h2{font-family:var(--display);font-weight:400;font-size:76px;line-height:1.02;letter-spacing:-.035em;margin-bottom:28px}
.statement__body p{font-size:23px;line-height:1.45;max-width:660px;opacity:.82}
.section-title{font-family:var(--display);font-weight:400;font-size:58px;line-height:1.02;letter-spacing:-.03em;max-width:1030px;margin-bottom:34px;z-index:2}
.section-title em{font-style:italic;color:var(--accent)}
.tone-ink .section-title em,.tone-accent .section-title em{color:var(--signal)}
.split-layout{display:grid;grid-template-columns:1.05fr .95fr;gap:70px;align-items:center;margin:auto 0;z-index:2}
.split-layout .section-title{font-size:52px;margin:0;max-width:540px}
.split-layout__right .lede{font-size:21px;line-height:1.45;margin-bottom:24px;color:color-mix(in srgb,var(--ink) 78%,transparent)}
.tone-ink .split-layout__right .lede,.tone-accent .split-layout__right .lede{color:color-mix(in srgb,var(--paper) 80%,transparent)}
.bullets{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:0}
.bullets li{font-size:19px;line-height:1.4;padding:15px 0 15px 34px;border-top:1px solid var(--rule);position:relative}
.bullets li:last-child{border-bottom:1px solid var(--rule)}
.bullets li::before{content:"→";position:absolute;left:0;top:15px;color:var(--accent);font-family:var(--mono);font-size:15px}
.tone-ink .bullets li::before,.tone-accent .bullets li::before{color:var(--signal)}
.tone-ink .bullets li,.tone-accent .bullets li{border-color:color-mix(in srgb,var(--paper) 24%,transparent)}
.stats-grid{display:grid;grid-template-columns:repeat(${Math.min(4, Math.max(1, 3))},1fr);gap:24px;margin:auto 0;z-index:2}
.stat{padding:26px 24px 24px;border:1.5px solid var(--ink);border-radius:18px;background:color-mix(in srgb,var(--ink) 3%, var(--paper));min-height:200px;display:flex;flex-direction:column;justify-content:space-between}
.tone-ink .stat,.tone-accent .stat{border-color:color-mix(in srgb,var(--paper) 35%,transparent);background:color-mix(in srgb,var(--paper) 5%,transparent)}
.stat strong{font-family:var(--display);font-weight:400;font-size:64px;line-height:.92;letter-spacing:-.04em;color:var(--accent);display:block}
.tone-ink .stat strong,.tone-accent .stat strong{color:var(--signal)}
.stat span{font-size:17px;line-height:1.3;display:block;margin-top:16px}
.stat small{font-family:var(--mono);font-size:10px;letter-spacing:.08em;text-transform:uppercase;opacity:.55;display:block;margin-top:12px}
.card-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;margin:auto 0;z-index:2}
.card-grid--2{grid-template-columns:repeat(2,1fr)}
.card-grid--3{grid-template-columns:repeat(3,1fr)}
.card-grid--4{grid-template-columns:repeat(4,1fr)}
.deck-card{border:1.5px solid var(--ink);border-radius:18px;padding:22px 20px 20px;display:flex;flex-direction:column;min-height:230px;background:color-mix(in srgb,var(--ink) 2%,var(--paper))}
.tone-ink .deck-card,.tone-accent .deck-card{border-color:color-mix(in srgb,var(--paper) 35%,transparent);background:color-mix(in srgb,var(--paper) 5%,transparent)}
.deck-card__top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:14px}
.deck-card h3{font-family:var(--display);font-weight:400;font-size:30px;letter-spacing:-.02em}
.deck-card .price{font-family:var(--mono);font-size:11px;white-space:nowrap;color:var(--accent)}
.tone-ink .deck-card .price,.tone-accent .deck-card .price{color:var(--signal)}
.deck-card p{font-size:14px;line-height:1.45;opacity:.72;margin-top:auto}
.list-layout{display:grid;grid-template-columns:.9fr 1.1fr;gap:64px;margin:auto 0;align-items:center;z-index:2}
.big-list{list-style:none;padding:0;margin:0;counter-reset:item}
.big-list li{counter-increment:item;display:grid;grid-template-columns:44px 1fr;gap:16px;padding:20px 0;border-top:1px solid var(--rule);font-size:22px;line-height:1.3}
.big-list li:last-child{border-bottom:1px solid var(--rule)}
.big-list li::before{content:counter(item,decimal-leading-zero);font-family:var(--mono);font-size:11px;letter-spacing:.08em;padding-top:7px;color:var(--accent)}
.tone-ink .big-list li,.tone-accent .big-list li{border-color:color-mix(in srgb,var(--paper) 24%,transparent)}
.close__body{margin:auto 0;max-width:930px;z-index:2}
.close__body h2{font-family:var(--display);font-weight:400;font-size:100px;line-height:.94;letter-spacing:-.04em;margin-bottom:30px}
.close__body p{font-size:22px;opacity:.72;margin-bottom:38px}
.close__cta{display:inline-flex;align-items:center;gap:18px;font-family:var(--mono);font-size:13px;letter-spacing:.08em;text-transform:uppercase;border-bottom:2px solid var(--signal);padding-bottom:10px}
.close__cta span{font-size:24px;line-height:1}
.close__foot{font-family:var(--mono);font-size:11px;letter-spacing:.09em;text-transform:uppercase;opacity:.55;margin-top:auto;z-index:2;margin-bottom:34px}
.slide__note{margin-top:24px;font-family:var(--mono);font-size:11px;opacity:.55;z-index:2}
.deck-ui{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;padding:9px 16px;border-radius:999px;background:rgba(12,11,10,.82);color:#f7f2e8;backdrop-filter:blur(10px);font-family:var(--mono);font-size:11px;z-index:20;opacity:.92}
.deck-ui button{background:none;border:1px solid rgba(247,242,232,.25);color:inherit;border-radius:999px;width:30px;height:30px;cursor:pointer;font-size:14px}
.deck-ui .dots{display:flex;gap:5px}
.deck-ui .dot{width:5px;height:5px;border-radius:50%;background:rgba(247,242,232,.3);padding:0;border:0;height:5px}
.deck-ui .dot.on{background:#f7f2e8;width:18px;border-radius:3px}
@media print{
  @page{size:13.333in 7.5in;margin:0}
  html,body{background:#fff;overflow:visible}
  .deck-stage{position:static;display:block}
  .slide{display:flex!important;position:relative;transform:none!important;page-break-after:always;width:100%;height:100vh}
  .deck-ui{display:none!important}
}
</style>
</head>
<body>
<main class="deck-stage">
${outline.slides.map((slide, index) => slideMarkup(slide, brand, index, outline.slides.length)).join('\n')}
</main>
<div class="deck-ui" aria-label="Deck controls">
  <button id="prev" aria-label="Previous slide">←</button>
  <span id="counter">01 / ${String(outline.slides.length).padStart(2, '0')}</span>
  <div class="dots" id="dots">${outline.slides.map((_, i) => `<button class="dot${i === 0 ? ' on' : ''}" data-go="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}</div>
  <button id="next" aria-label="Next slide">→</button>
  <button id="full" aria-label="Fullscreen">⤢</button>
</div>
<script>
(() => {
  const slides = [...document.querySelectorAll('.slide')];
  const dots = [...document.querySelectorAll('.dot')];
  const counter = document.getElementById('counter');
  let index = 0;
  const pad = (n) => String(n + 1).padStart(2, '0');
  const fit = () => {
    const scale = Math.min((innerWidth - 48) / 1280, (innerHeight - 48) / 720);
    document.documentElement.style.setProperty('--scale', String(scale));
  };
  const show = (next) => {
    index = (next + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('active', i === index));
    dots.forEach((d, i) => d.classList.toggle('on', i === index));
    if (counter) counter.textContent = pad(index) + ' / ' + String(slides.length).padStart(2, '0');
  };
  document.getElementById('prev').onclick = () => show(index - 1);
  document.getElementById('next').onclick = () => show(index + 1);
  document.getElementById('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  dots.forEach((d) => d.addEventListener('click', () => show(Number(d.dataset.go))));
  addEventListener('keydown', (e) => {
    if (['ArrowRight','ArrowDown',' '].includes(e.key)) { e.preventDefault(); show(index + 1); }
    if (['ArrowLeft','ArrowUp'].includes(e.key)) { e.preventDefault(); show(index - 1); }
    if (e.key === 'f') document.getElementById('full').click();
  });
  addEventListener('resize', fit);
  fit();
  show(0);
})();
</script>
</body>
</html>`;
}

function proposalMarkdown(brand: BrandKit, proposal: ProposalDoc): string {
  return `# ${proposal.title}

**Prepared for:** ${proposal.recipient}  
**Prepared by:** ${brand.name}  
**Date:** ${proposal.date}

${proposal.sections
  .map(
    (section) =>
      `## ${section.heading}\n\n${section.body}${section.bullets?.length ? `\n\n${section.bullets.map((b) => `- ${b}`).join('\n')}` : ''}`,
  )
  .join('\n\n')}

---

${brand.website}${brand.ctas[0] ? ` · ${brand.ctas[0]}` : ''}
`;
}

export function buildProposal(brand: BrandKit, brief: string): ProposalDoc {
  const recipient =
    brief.match(/(?:for|to)\s+([A-Z][A-Za-z0-9&.' -]{1,40})/)?.[1]?.trim() ||
    brief.match(/client[:\s]+([A-Za-z0-9&.' -]{2,40})/i)?.[1]?.trim() ||
    'your team';
  const offers = brand.offerings.length
    ? brand.offerings
    : [{ name: brand.name, description: brand.oneLiner || brand.mission || 'A focused engagement.' }];
  const sections: ProposalDoc['sections'] = [
    {
      heading: 'The situation',
      body:
        brand.voice.sample ||
        brand.oneLiner ||
        `${brand.name} helps ${brand.audience[0] ?? 'its customers'} move faster with less overhead.`,
    },
    {
      heading: 'What we understand',
      body: `${brief || `A focused engagement with ${brand.name}.`}`,
      bullets: brand.audience.length ? brand.audience.map((a) => `Built for ${a.toLowerCase()}`) : undefined,
    },
    {
      heading: 'What we propose',
      body: brand.mission || brand.oneLiner || 'A short, concrete engagement with a clear next step.',
      bullets: (brand.valueProps.length ? brand.valueProps : ['One clear outcome', 'A short path to value']).slice(0, 4),
    },
    {
      heading: 'Scope & investment',
      body: 'The engagement is shaped around the smallest useful step, then expanded only when it earns it.',
      bullets: offers.map((o) => `${o.name}${o.price ? ` — ${o.price}` : ''}: ${o.description}`),
    },
    {
      heading: 'Proof',
      body: brand.proof.length
        ? brand.proof
            .slice(0, 4)
            .map((p) => `${p.value} ${p.label}${p.source ? ` (${p.source})` : ''}`)
            .join('. ') + '.'
        : 'Proof points to be added from the brand interview before this proposal is sent.',
    },
    {
      heading: 'Next step',
      body: `Reply to this proposal and we will confirm the first working session.${
        brand.ctas[0] ? ` Or ${brand.ctas[0].toLowerCase()} at ${contact(brand)}.` : ''
      }`,
    },
  ];
  return {
    title: `A proposal for ${recipient}`,
    recipient,
    date: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    sections,
  };
}

export function renderProposalHtml(brand: BrandKit, proposal: ProposalDoc): string {
  const paper = color(brand, 'paper', '#F7F2E8');
  const ink = color(brand, 'ink', '#131617');
  const accent = color(brand, 'accent', '#B5562A');
  const signal = color(brand, 'signal', '#FA8F21');
  const display = brand.visual.fonts.find((f) => f.role === 'display')?.stack ?? "'Instrument Serif', Georgia, serif";
  const body = brand.visual.fonts.find((f) => f.role === 'body')?.stack ?? "'Inter Tight', system-ui, sans-serif";
  const mono = brand.visual.fonts.find((f) => f.role === 'mono')?.stack ?? "'JetBrains Mono', monospace";
  const logo = brand.visual.assets.logoDataUri;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(proposal.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@300;400;500;600&family=Freight+Text+Pro&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
<style>
:root{--paper:${paper};--ink:${ink};--accent:${accent};--signal:${signal};--display:${display};--body:${body};--mono:${mono}}
*{box-sizing:border-box}
body{margin:0;background:#ddd8cd;color:var(--ink);font-family:var(--body);line-height:1.55}
.page{width:900px;min-height:1272px;padding:72px 78px;background:var(--paper);margin:28px auto;position:relative;box-shadow:0 30px 70px rgba(0,0,0,.16)}
header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:92px}
.logo{height:32px;width:auto;max-width:190px}
.wordmark{font-family:var(--display);font-style:italic;font-size:30px}
.meta{font-family:var(--mono);font-size:10px;letter-spacing:.1em;text-transform:uppercase;text-align:right;opacity:.55;line-height:1.8}
.kicker{font-family:var(--mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin-bottom:16px}
h1{font-family:var(--display);font-weight:400;font-size:64px;line-height:1;letter-spacing:-.035em;margin:0 0 18px;max-width:680px}
h1 em{font-style:italic;color:var(--accent)}
.sub{font-size:19px;max-width:560px;opacity:.7;margin-bottom:60px}
.sections{display:grid;gap:34px}
.section{display:grid;grid-template-columns:150px 1fr;gap:28px;border-top:1px solid color-mix(in srgb,var(--ink) 18%,transparent);padding-top:22px}
.section h2{font-family:var(--mono);font-weight:500;font-size:10px;letter-spacing:.1em;text-transform:uppercase;opacity:.55;margin:0;padding-top:5px}
.section p{margin:0 0 12px;font-size:15.5px;max-width:570px}
.section ul{margin:0;padding:0;list-style:none}
.section li{font-size:14.5px;padding:7px 0 7px 22px;position:relative;border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.section li::before{content:"→";position:absolute;left:0;color:var(--accent)}
footer{margin-top:78px;padding-top:24px;border-top:1.5px solid var(--ink);display:flex;justify-content:space-between;align-items:center;font-family:var(--mono);font-size:10px;letter-spacing:.08em;text-transform:uppercase}
.mark{position:absolute;right:66px;bottom:110px;font-family:var(--display);font-size:150px;color:var(--signal);opacity:.9;line-height:1}
.print{position:fixed;right:22px;top:22px;border:1.5px solid var(--ink);background:var(--signal);color:var(--ink);border-radius:999px;padding:10px 16px;font-family:var(--mono);font-size:11px;cursor:pointer}
@media print{@page{size:A4;margin:0}body{background:#fff}.page{margin:0;box-shadow:none;width:210mm;min-height:297mm}.print{display:none}}
</style></head>
<body>
<button class="print" onclick="print()">Print / PDF</button>
<article class="page">
<header>
  ${logo ? `<img class="logo" src="${logo}" alt="${escapeHtml(brand.name)}" />` : `<span class="wordmark">${escapeHtml(brand.name)}</span>`}
  <div class="meta">Proposal<br/>${escapeHtml(proposal.date)}<br/>${escapeHtml(proposal.recipient)}</div>
</header>
<div class="kicker">A proposal from ${escapeHtml(brand.name)}</div>
<h1>A proposal for <em>${escapeHtml(proposal.recipient)}</em>.</h1>
<p class="sub">${escapeHtml(brand.oneLiner || brand.tagline || '')}</p>
<div class="sections">
${proposal.sections
  .map(
    (section) => `<section class="section"><h2>${escapeHtml(section.heading)}</h2><div>${section.body
      .split('\n\n')
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join('')}${section.bullets?.length ? `<ul>${section.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}</div></section>`,
  )
  .join('\n')}
</div>
<footer><span>${escapeHtml(brand.website ? contact(brand) : 'Made with Fold')}</span><span>${escapeHtml(brand.ctas[0] ?? 'Next step')} →</span></footer>
<div class="mark">✳</div>
</article>
</body></html>`;
}

// ── PPTX ─────────────────────────────────────────────────────

const ppt = (hex: string) => hex.replace('#', '').toUpperCase();

function addPptFooter(slide: PptxGenJS.Slide, brand: BrandKit, ink: string, index: number, total: number) {
  slide.addText(brand.name, {
    x: 0.6, y: 7.02, w: 3, h: 0.25, fontSize: 9, fontFace: 'Arial', color: ppt(ink), transparency: 35,
  });
  slide.addText(`${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, {
    x: 11.8, y: 7.02, w: 1, h: 0.25, fontSize: 9, fontFace: 'Arial', color: ppt(ink), transparency: 35, align: 'right',
  });
}

export async function renderPptx(brand: BrandKit, outline: DeckOutline, filePath: string): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = brand.name;
  pptx.company = brand.name;
  pptx.subject = outline.subtitle;
  pptx.title = outline.title;

  const paper = color(brand, 'paper', '#F7F2E8');
  const ink = color(brand, 'ink', '#131617');
  const accent = color(brand, 'accent', '#B5562A');
  const signal = color(brand, 'signal', '#FA8F21');
  const total = outline.slides.length;

  outline.slides.forEach((slide, index) => {
    const s = pptx.addSlide();
    const tone = slide.tone ?? 'paper';
    const bg = tone === 'ink' ? ink : tone === 'accent' ? accent : paper;
    const fg = tone === 'paper' ? ink : paper;
    const accentText = tone === 'paper' ? accent : signal;
    s.background = { color: ppt(bg) };

    s.addText((slide.kicker ?? outline.kicker).toUpperCase(), {
      x: 0.6, y: 0.48, w: 8, h: 0.3, fontSize: 9, fontFace: 'Arial', color: ppt(fg), transparency: 35, charSpacing: 2,
    });
    s.addText(brand.name, {
      x: 10.4, y: 0.42, w: 2.4, h: 0.5, fontSize: 18, fontFace: 'Georgia', italic: true, color: ppt(fg), align: 'right',
    });

    if (slide.layout === 'cover') {
      s.addText(slide.title, {
        x: 0.6, y: 2.15, w: 11.6, h: 2.2, fontSize: 76, fontFace: 'Georgia', color: ppt(fg), breakLine: false,
      });
      s.addText(slide.body ?? '', {
        x: 0.65, y: 4.55, w: 8.8, h: 1.1, fontSize: 18, fontFace: 'Arial', color: ppt(fg), transparency: 20,
      });
      s.addText('✳', {
        x: 10.7, y: 5.15, w: 2, h: 1.4, fontSize: 100, fontFace: 'Georgia', color: ppt(signal), align: 'right',
      });
      s.addShape(pptx.ShapeType.line, { x: 0.6, y: 6.55, w: 12.1, h: 0, line: { color: ppt(fg), width: 1, transparency: 55 } });
    } else if (slide.layout === 'statement') {
      s.addText(slide.title, {
        x: 0.9, y: 1.85, w: 11.4, h: 3.2, fontSize: 44, fontFace: 'Georgia', color: ppt(fg), valign: 'middle',
      });
      if (slide.body) s.addText(slide.body, {
        x: 0.95, y: 5.25, w: 9.5, h: 0.9, fontSize: 16, fontFace: 'Arial', color: ppt(fg), transparency: 25,
      });
      s.addShape(pptx.ShapeType.rect, { x: 0.9, y: 1.4, w: 0.9, h: 0.045, fill: { color: ppt(signal) }, line: { color: ppt(signal) } });
    } else if (slide.layout === 'stats') {
      s.addText(slide.title, { x: 0.6, y: 1.1, w: 11.5, h: 1.1, fontSize: 36, fontFace: 'Georgia', color: ppt(fg) });
      const stats = (slide.stats ?? []).slice(0, 3);
      stats.forEach((stat, i) => {
        const x = 0.6 + i * 4.05;
        s.addShape(pptx.ShapeType.roundRect, { x, y: 2.85, w: 3.75, h: 2.9, rectRadius: 0.12, fill: { color: ppt(tone === 'paper' ? '#FFFFFF' : bg), transparency: tone === 'paper' ? 45 : 90 }, line: { color: ppt(fg), width: 1, transparency: 55 } });
        s.addText(stat.value, { x: x + 0.22, y: 3.05, w: 3.3, h: 1.1, fontSize: 44, fontFace: 'Georgia', color: ppt(accentText) });
        s.addText(stat.label, { x: x + 0.22, y: 4.25, w: 3.3, h: 0.6, fontSize: 13, fontFace: 'Arial', color: ppt(fg) });
        if (stat.source) s.addText(stat.source.toUpperCase(), { x: x + 0.22, y: 5.3, w: 3.2, h: 0.3, fontSize: 8, fontFace: 'Arial', color: ppt(fg), transparency: 45, charSpacing: 1 });
      });
    } else if (slide.layout === 'cards') {
      s.addText(slide.title, { x: 0.6, y: 1.1, w: 11.5, h: 1.1, fontSize: 34, fontFace: 'Georgia', color: ppt(fg) });
      const cards = (slide.cards ?? []).slice(0, 4);
      cards.forEach((card, i) => {
        const x = 0.6 + i * 3.02;
        s.addShape(pptx.ShapeType.roundRect, { x, y: 2.55, w: 2.8, h: 3.55, rectRadius: 0.1, fill: { color: ppt(tone === 'paper' ? '#FFFFFF' : bg), transparency: tone === 'paper' ? 45 : 90 }, line: { color: ppt(fg), width: 1, transparency: 55 } });
        s.addText(card.title, { x: x + 0.18, y: 2.8, w: 2.45, h: 0.7, fontSize: 20, fontFace: 'Georgia', color: ppt(fg) });
        if (card.note) s.addText(card.note, { x: x + 0.18, y: 3.45, w: 2.45, h: 0.3, fontSize: 10, fontFace: 'Arial', color: ppt(accentText) });
        s.addText(card.body, { x: x + 0.18, y: 3.9, w: 2.45, h: 1.8, fontSize: 10.5, fontFace: 'Arial', color: ppt(fg), transparency: 20 });
      });
    } else if (slide.layout === 'list') {
      s.addText(slide.title, { x: 0.6, y: 1.1, w: 11.2, h: 1.1, fontSize: 36, fontFace: 'Georgia', color: ppt(fg) });
      const bullets = (slide.bullets ?? []).slice(0, 5);
      bullets.forEach((bullet, i) => {
        const y = 2.55 + i * 0.78;
        s.addText(String(i + 1).padStart(2, '0'), { x: 0.65, y: y + 0.06, w: 0.5, h: 0.3, fontSize: 9, fontFace: 'Arial', color: ppt(accentText), charSpacing: 1 });
        s.addText(bullet, { x: 1.25, y, w: 11, h: 0.55, fontSize: 16, fontFace: 'Arial', color: ppt(fg) });
        s.addShape(pptx.ShapeType.line, { x: 0.65, y: y + 0.62, w: 11.9, h: 0, line: { color: ppt(fg), width: 0.5, transparency: 75 } });
      });
    } else if (slide.layout === 'close') {
      s.addText(slide.title, { x: 0.65, y: 2.2, w: 11.6, h: 1.7, fontSize: 58, fontFace: 'Georgia', color: ppt(fg) });
      if (slide.body) s.addText(slide.body, { x: 0.7, y: 4.1, w: 8.5, h: 0.7, fontSize: 16, fontFace: 'Arial', color: ppt(fg), transparency: 25 });
      s.addShape(pptx.ShapeType.line, { x: 0.7, y: 5.35, w: 3.4, h: 0, line: { color: ppt(signal), width: 2 } });
      s.addText(brand.ctas[0] ?? 'Get in touch', { x: 0.7, y: 5.45, w: 5, h: 0.4, fontSize: 11, fontFace: 'Arial', color: ppt(fg), charSpacing: 1.2 });
    } else {
      s.addText(slide.title, { x: 0.6, y: 1.35, w: 5.5, h: 2.6, fontSize: 35, fontFace: 'Georgia', color: ppt(fg), valign: 'top' });
      let y = 1.4;
      if (slide.body) {
        s.addText(slide.body, { x: 6.35, y: 1.4, w: 5.9, h: 1.25, fontSize: 14.5, fontFace: 'Arial', color: ppt(fg), transparency: 18 });
        y = 2.85;
      }
      (slide.bullets ?? []).slice(0, 5).forEach((bullet, i) => {
        s.addShape(pptx.ShapeType.line, {
          x: 6.35, y: y + i * 0.74, w: 5.9, h: 0,
          line: { color: ppt(fg), width: 0.5, transparency: 75 },
        });
        s.addText([{ text: '→  ', options: { color: ppt(accentText) } }, { text: bullet }], {
          x: 6.35, y: y + i * 0.74, w: 5.9, h: 0.62, fontSize: 12.5, fontFace: 'Arial', color: ppt(fg),
        });
      });
      s.addShape(pptx.ShapeType.line, { x: 0.6, y: 1.05, w: 0.9, h: 0, line: { color: ppt(signal), width: 2.5 } });
    }

    addPptFooter(s, brand, fg, index, total);
  });

  await pptx.writeFile({ fileName: filePath });
}

// ── Orchestration ────────────────────────────────────────────

export interface GenerateOptions {
  workspace: string;
  type: 'deck' | 'proposal';
  brief?: string;
  slides?: number;
  knowledge?: string;
  noModel?: boolean;
}

export interface GenerateResult {
  deliverable: Deliverable;
  outline?: DeckOutline;
  proposal?: ProposalDoc;
}

export async function generateDeliverable(options: GenerateOptions): Promise<GenerateResult> {
  const brand = readBrand(options.workspace);
  const outputDir = path.join(workspacePath(options.workspace), 'stages/05_deliverables/output');
  fs.mkdirSync(outputDir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const idPart = `${stamp}-${Date.now().toString(36)}`;

  if (options.type === 'proposal') {
    const proposal = buildProposal(brand, options.brief ?? '');
    const slug = slugify(`${proposal.recipient}-proposal`).slice(0, 40);
    const mdPath = path.join(outputDir, `${idPart}-${slug}-proposal.md`);
    const htmlPath = path.join(outputDir, `${idPart}-${slug}-proposal.html`);
    fs.writeFileSync(mdPath, proposalMarkdown(brand, proposal), 'utf8');
    fs.writeFileSync(htmlPath, renderProposalHtml(brand, proposal), 'utf8');
    const deliverable: Deliverable = {
      id: `dlv_${idPart}`,
      type: 'proposal',
      title: proposal.title,
      workspace: options.workspace,
      createdAt: new Date().toISOString(),
      path: path.relative(workspacePath(options.workspace), htmlPath).split(path.sep).join('/'),
      htmlPath: path.relative(workspacePath(options.workspace), htmlPath).split(path.sep).join('/'),
      markdownPath: path.relative(workspacePath(options.workspace), mdPath).split(path.sep).join('/'),
      brandName: brand.name,
      brief: options.brief,
    };
    saveDeliverable(deliverable);
    return { deliverable, proposal };
  }

  const outline = await buildDeckOutline(brand, {
    brief: options.brief,
    slides: options.slides,
    knowledge: options.knowledge,
    noModel: options.noModel,
  });
  const slug = slugify(outline.title || brand.name).slice(0, 40);
  const htmlPath = path.join(outputDir, `${idPart}-${slug}-deck.html`);
  const mdPath = path.join(outputDir, `${idPart}-${slug}-outline.md`);
  const pptxPath = path.join(outputDir, `${idPart}-${slug}-deck.pptx`);

  fs.writeFileSync(htmlPath, renderDeckHtml(brand, outline), 'utf8');
  fs.writeFileSync(
    mdPath,
    `# ${outline.title}\n\n${outline.subtitle}\n\n${outline.slides
      .map(
        (slide, i) =>
          `## ${String(i + 1).padStart(2, '0')} · ${slide.title}\n\n_${slide.kicker ?? ''}_\n\n${slide.body ?? ''}${
            slide.bullets?.length ? `\n\n${slide.bullets.map((b) => `- ${b}`).join('\n')}` : ''
          }${slide.stats?.length ? `\n\n${slide.stats.map((s) => `**${s.value}** ${s.label}${s.source ? ` — ${s.source}` : ''}`).join('\n')}` : ''}`,
      )
      .join('\n\n')}\n`,
    'utf8',
  );
  try {
    await renderPptx(brand, outline, pptxPath);
  } catch (error) {
    console.warn('[deck] pptx generation failed:', (error as Error).message);
  }

  const deliverable: Deliverable = {
    id: `dlv_${idPart}`,
    type: 'deck',
    title: outline.title || `${brand.name} brand deck`,
    workspace: options.workspace,
    createdAt: new Date().toISOString(),
    slides: outline.slides.length,
    path: path.relative(workspacePath(options.workspace), htmlPath).split(path.sep).join('/'),
    htmlPath: path.relative(workspacePath(options.workspace), htmlPath).split(path.sep).join('/'),
    pptxPath: fs.existsSync(pptxPath)
      ? path.relative(workspacePath(options.workspace), pptxPath).split(path.sep).join('/')
      : undefined,
    markdownPath: path.relative(workspacePath(options.workspace), mdPath).split(path.sep).join('/'),
    brandName: brand.name,
    brief: options.brief,
  };
  saveDeliverable(deliverable);
  return { deliverable, outline };
}
