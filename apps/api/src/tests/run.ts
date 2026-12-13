import assert from 'node:assert/strict';
import {
  applyInterviewAnswers,
  assertPublicUrl,
  blazeBrand,
  brandToMarkdown,
  canonicalUrl,
  computeCompleteness,
  computeGaps,
  designSystemCss,
  engineCitations,
  interview,
  slugify,
} from '@fold/core';
import { buildProposal, deterministicOutline, renderDeckHtml, renderProposalHtml } from '../lib/deck';
import { isPrivateAddress } from '../lib/network';

let passed = 0;
const failures: string[] = [];

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failures.push(name);
    console.error(`  ✗ ${name}\n    ${(error as Error).message}`);
  }
}

console.log('\nFold core + deck checks\n');

test('slugify produces a folder-safe slug', () => {
  assert.equal(slugify('Blaze AI, Inc.'), 'blaze-ai-inc');
  assert.equal(slugify('  ---  '), 'workspace');
});

test('canonical URLs ignore a trailing slash', () => {
  assert.equal(canonicalUrl('https://www.blaze.ai/'), canonicalUrl('https://www.blaze.ai'));
  assert.notEqual(canonicalUrl('https://www.blaze.ai/pricing'), canonicalUrl('https://www.blaze.ai'));
});

test('capture guards reject local and private addresses', () => {
  for (const address of [
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '::1',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
  ]) {
    assert.equal(isPrivateAddress(address), true, `${address} should be private`);
  }
  assert.equal(isPrivateAddress('8.8.8.8'), false);
  assert.equal(isPrivateAddress('2606:4700:4700::1111'), false);
  assert.throws(() => assertPublicUrl('http://[::1]:8787/'), /blocked/);
  assert.throws(() => assertPublicUrl('http://169.254.169.254/latest'), /blocked/);
  assert.throws(() => assertPublicUrl('file:///etc/passwd'), /http/);
  assert.equal(assertPublicUrl('https://www.blaze.ai').host, 'www.blaze.ai');
});

test('the seeded Blaze kit has a completeness score and gaps', () => {
  const completeness = computeCompleteness(blazeBrand);
  assert.ok(completeness > 20 && completeness <= 100, `unexpected score ${completeness}`);
  assert.ok(Array.isArray(computeGaps(blazeBrand)));
});

test('the interview covers all five sections', () => {
  const sections = new Set(interview.map((question) => question.section));
  assert.equal(interview.length >= 15, true);
  assert.deepEqual([...sections].sort(), ['Audience', 'Identity', 'Offer', 'Proof', 'Voice']);
  assert.ok(interview.every((question) => question.field && question.question));
});

test('interview answers update the kit and recompute gaps', () => {
  const next = applyInterviewAnswers(blazeBrand, {
    tagline: 'Marketing that moves at the speed of one.',
    audience: 'Solo marketers, small teams, founders',
    proof: '4.2x pipeline | Median customer | Seeded demo',
  });
  assert.equal(next.tagline, 'Marketing that moves at the speed of one.');
  assert.deepEqual(next.audience, ['Solo marketers', 'small teams', 'founders']);
  assert.equal(next.proof[0].value, '4.2x pipeline');
  assert.equal(next.proof[0].label, 'Median customer');
  assert.ok(next.meta.completeness >= blazeBrand.meta.completeness);
});

test('brand markdown and design tokens render', () => {
  const markdown = brandToMarkdown(blazeBrand);
  const css = designSystemCss(blazeBrand);
  assert.match(markdown, /# Blaze/);
  assert.match(css, /:root/);
  assert.match(css, /#B5562A/i);
});

test('the deterministic deck is presentable', () => {
  const outline = deterministicOutline(blazeBrand, { slides: 9, brief: 'A brand deck for the team' });
  assert.ok(outline.slides.length >= 6);
  assert.equal(outline.slides[0].layout, 'cover');
  const html = renderDeckHtml(blazeBrand, outline);
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /Blaze/);
});

test('a proposal keeps the brief, recipient, and brand voice', () => {
  const proposal = buildProposal(blazeBrand, 'A launch proposal for Acme');
  assert.equal(proposal.recipient, 'Acme');
  assert.equal(proposal.sections.length, 6);
  const html = renderProposalHtml(blazeBrand, proposal);
  assert.match(html, /A proposal for Acme/);
  assert.match(html, /Blaze/);
});

test('engine citations cite ICM and Engelbart', () => {
  const ids = engineCitations.map((citation) => citation.id);
  assert.ok(ids.includes('icm-2026'));
  assert.ok(ids.includes('engelbart-1962'));
  assert.ok(engineCitations.every((citation) => citation.url.startsWith('http')));
});

console.log(`\n${passed} passed, ${failures.length} failed\n`);
if (failures.length) process.exitCode = 1;
