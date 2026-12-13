import type { BrandKit } from '../types';

/** Live design reference captured from blaze.ai (2026-12). Used as the demo workspace. */
export const blazeBrand: BrandKit = {
  id: 'blaze',
  name: 'Blaze',
  tagline: 'Be the business they find.',
  oneLiner: 'AI marketing software for teams of one.',
  website: 'https://www.blaze.ai',
  industry: 'AI marketing & growth software',
  stage: 'Growth',
  founded: '2023',
  location: 'San Francisco, CA',
  mission:
    'Give a team of one the leverage of a full marketing department — so the people who started something can keep doing the work they started it for.',
  founderStory: '',
  audience: ['Solo founders', 'Small business owners', 'Marketing teams of one'],
  values: [
    'Keep your voice',
    'Do the daily work',
    'Show what moved',
    'Minutes a day, not hours',
  ],
  valueProps: [
    'Runs the daily work on search and social end to end, with an undo for every action.',
    'Learns your voice from every edit through Memory.',
    'Brings Google, AI answers, and social numbers onto one page.',
    'Works inside Claude, ChatGPT, or Codex through the free Blaze MCP.',
  ],
  customerLanguage: [],
  objections: [],
  voice: {
    tone: ['Direct', 'Warm', 'Quietly confident', 'Impatient with jargon'],
    do: [
      'Lead with the customer’s situation, not the product.',
      'Use short declarative sentences.',
      'Say what the product does, then what it removes from the customer’s week.',
      'Make the human the hero; the software is the clerk.',
    ],
    dont: [
      'Use “revolutionary”, “unleash”, “10x”, or “game-changing”.',
      'Promise rankings or revenue without evidence.',
      'Open with “In today’s fast-paced digital landscape”.',
      'Bury the offer under feature lists.',
    ],
    lexicon: ['team of one', 'gets found', 'the daily work', 'what moved', 'undo'],
    sample:
      'People aren’t finding you. Blaze does the daily work on Google, ChatGPT and social that gets your business found.',
  },
  visual: {
    colors: [
      { name: 'Bone', hex: '#F7F2E8', role: 'paper', source: 'body background' },
      { name: 'Sand', hex: '#EFE6D6', role: 'neutral', source: 'section surface' },
      { name: 'Espresso', hex: '#2A1A12', role: 'ink', source: 'display type' },
      { name: 'Ink', hex: '#0F0F10', role: 'ink', source: 'interface text' },
      { name: 'Rust', hex: '#B5562A', role: 'accent', source: 'primary accent' },
      { name: 'Marigold', hex: '#FA8F21', role: 'signal', source: 'highlight' },
      { name: 'Deep Teal', hex: '#17666B', role: 'support', source: 'secondary accent' },
    ],
    fonts: [
      {
        name: 'Signifier Exploration',
        role: 'display',
        family: 'Instrument Serif',
        stack: "'Instrument Serif', 'Signifier', Georgia, 'Times New Roman', serif",
        source: 'blaze.ai display face (licensed; open stand-in shown)',
      },
      {
        name: 'Söhne',
        role: 'body',
        family: 'Inter Tight',
        stack: "'Inter Tight', 'Söhne', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        source: 'blaze.ai UI face (licensed; open stand-in shown)',
      },
      {
        name: 'Söhne Mono',
        role: 'mono',
        family: 'JetBrains Mono',
        stack: "'JetBrains Mono', 'Söhne Mono', ui-monospace, monospace",
        source: 'system mono stand-in',
      },
    ],
    assets: {
      logo: 'https://www.blaze.ai/assets/blaze/brand/blaze-logo.svg',
      ogImage: '',
      favicon: 'https://www.blaze.ai/favicon.ico',
      images: [],
    },
    notes:
      'Warm editorial interface: cream paper, espresso ink, rust accent, one high-voltage orange signal. 1.5px ink borders with offset shadows. Display serif paired with a quiet grotesk. Lots of air; photography stays human and warm.',
    guardrails: [],
  },
  offerings: [
    {
      name: 'Free',
      description: 'Start free forever. No credit card. Enough to see what Blaze would do for your business.',
    },
    {
      name: 'Social',
      description: 'Posts on every social account, planned against your competitors. Brand Kit included.',
      price: '$79/mo',
    },
    {
      name: 'Search',
      description: 'Get found on Google and in AI answers, with pages written and published for you.',
      price: '$79/mo',
    },
    {
      name: 'Growth',
      description: 'Social and search together, for the whole team, with approvals and ad management.',
      price: '$149/mo',
    },
  ],
  proof: [
    { value: '15 → 2', label: 'hours a week on marketing', source: 'From Above Droneworks' },
    { value: '+153%', label: 'organic visits', source: 'Garage Door Pros' },
    { value: 'Nearly 2×', label: 'conversion rate', source: 'Big Ass Dog Company' },
    { value: '4.6', label: 'Trustpilot rating', source: 'Trustpilot' },
    { value: '4.8', label: 'Capterra rating', source: 'Capterra' },
  ],
  ctas: ['Start free', 'Book a demo'],
  competitors: ['Doing it manually', 'Point-solution social schedulers', 'Traditional agencies'],
  keywords: ['AI marketing', 'SEO', 'AEO', 'social media', 'brand kit', 'small business'],
  gaps: [
    'Proof for the Search product specifically',
    'A named customer with permission to quote',
  ],
  sources: [
    {
      url: 'https://www.blaze.ai',
      title: 'Blaze — AI marketing software for teams of one',
      capturedAt: '2026-12-13T00:00:00.000Z',
      kind: 'website',
    },
  ],
  meta: {
    capturedFrom: 'https://www.blaze.ai',
    capturedAt: '2026-12-13T00:00:00.000Z',
    updatedAt: '2026-12-13T00:00:00.000Z',
    completeness: 78,
  },
};

export const engineCitations = [
  {
    id: 'engelbart-1962',
    title: 'Augmenting Human Intellect: A Conceptual Framework',
    authors: 'Douglas C. Engelbart',
    year: '1962',
    source: 'SRI Summary Report AFOSR-3223',
    url: 'https://www.dougengelbart.org/content/view/138/',
    note:
      'The founding frame: the human + language + artifacts + methodology + training (H-LAM/T) as one system. Fold’s Clerk is the modern “clerk” — a computer that composes and manipulates symbols with the human at the controls.',
  },
  {
    id: 'icm-2026',
    title: 'Interpretable Context Methodology: Folder Structure as Agentic Architecture',
    authors: 'Jake Van Clief, David McDermott',
    year: '2026',
    source: 'arXiv:2603.16021v2',
    url: 'https://arxiv.org/abs/2603.16021',
    note:
      'Numbered folders are stages; markdown files are prompts; layer 0–4 context is scoped by the filesystem; every output is an edit surface. Fold turns the protocol into a product you can run.',
  },
  {
    id: 'blaze-reference',
    title: 'Blaze — design reference',
    authors: 'Blaze',
    year: '2026',
    source: 'https://www.blaze.ai',
    url: 'https://www.blaze.ai',
    note:
      'The seeded demo workspace uses Blaze’s public site as a live brand-capture example. Fold is not affiliated with Blaze; the capture is illustrative.',
  },
];
