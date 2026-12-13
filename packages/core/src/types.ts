/**
 * Fold core types.
 *
 * The brand kit is the "factory configuration" of a Fold workspace: a
 * structured, editable artifact that every deliverable reads from. It lives
 * on disk as JSON (machine) and markdown (human), following the
 * Interpretable Context Methodology.
 */

export type BrandColorRole = 'paper' | 'ink' | 'accent' | 'support' | 'signal' | 'neutral';

export interface BrandColor {
  name: string;
  hex: string;
  role: BrandColorRole;
  source?: string;
}

export interface BrandFont {
  name: string;
  role: 'display' | 'body' | 'mono';
  family: string;
  stack: string;
  url?: string;
  source?: string;
}

export interface BrandOffer {
  name: string;
  description: string;
  price?: string;
}

export interface BrandProof {
  value: string;
  label: string;
  source?: string;
}

export interface BrandVoice {
  tone: string[];
  do: string[];
  dont: string[];
  lexicon: string[];
  sample: string;
}

export interface BrandAssets {
  logo?: string;
  logoDataUri?: string;
  wordmark?: string;
  ogImage?: string;
  favicon?: string;
  images: { url: string; alt: string }[];
}

export interface BrandSourceRef {
  url: string;
  title: string;
  capturedAt: string;
  kind: 'website' | 'paper' | 'document' | 'note' | 'upload';
}

export interface BrandKit {
  id: string;
  name: string;
  tagline: string;
  oneLiner: string;
  website: string;
  industry: string;
  stage: string;
  founded: string;
  location: string;
  mission: string;
  founderStory: string;
  audience: string[];
  values: string[];
  valueProps: string[];
  customerLanguage: string[];
  objections: { objection: string; response: string }[];
  voice: BrandVoice;
  visual: {
    colors: BrandColor[];
    fonts: BrandFont[];
    assets: BrandAssets;
    notes: string;
    guardrails: string[];
  };
  offerings: BrandOffer[];
  proof: BrandProof[];
  ctas: string[];
  competitors: string[];
  keywords: string[];
  // Things Fold knows it does not know yet. Feeds the interview.
  gaps: string[];
  sources: BrandSourceRef[];
  meta: {
    capturedFrom?: string;
    capturedAt?: string;
    updatedAt: string;
    completeness: number;
  };
}

export interface InterviewQuestion {
  id: string;
  section: 'Identity' | 'Audience' | 'Offer' | 'Voice' | 'Proof';
  question: string;
  hint: string;
  field: string;
  type: 'text' | 'list' | 'longtext';
  required: boolean;
  placeholder?: string;
}

export interface WorkspaceSummary {
  slug: string;
  name: string;
  kind: 'brand' | 'research' | 'custom';
  description: string;
  createdAt: string;
  updatedAt: string;
  completeness: number;
  sources: number;
  deliverables: number;
  stages: number;
  accent?: string;
}

export interface SiteCapture {
  url: string;
  finalUrl: string;
  fetchedAt: string;
  status: number;
  title: string;
  description: string;
  siteName: string;
  headlines: string[];
  nav: string[];
  paragraphs: string[];
  offerings: string[];
  colors: { hex: string; count: number; where: string }[];
  cssVariables: Record<string, string>;
  fonts: { family: string; source: string; faces: string[] }[];
  logoCandidates: string[];
  images: { url: string; alt: string }[];
  links: { label: string; href: string }[];
  styleSheets: string[];
  meta: Record<string, string>;
  text: string;
  htmlBytes: number;
  screenshot?: string;
  logoDataUri?: string;
  localLogo?: string;
  localOg?: string;
  notes: string[];
}

export interface AgentStep {
  id: string;
  tool: string;
  title: string;
  detail: string;
  args?: Record<string, unknown>;
  status: 'pending' | 'running' | 'done' | 'error' | 'waiting';
  cursor?: { zone: CursorZone; x: number; y: number };
  startedAt?: string;
  finishedAt?: string;
  output?: string;
}

export type CursorZone =
  | 'address'
  | 'page'
  | 'canvas'
  | 'folder'
  | 'console'
  | 'palette'
  | 'brand'
  | 'library'
  | 'studio';

export interface AgentEvent {
  type:
    | 'run.start'
    | 'plan'
    | 'thought'
    | 'step.start'
    | 'step.done'
    | 'step.error'
    | 'artifact'
    | 'approval'
    | 'navigate'
    | 'native'
    | 'message'
    | 'run.done';
  at?: string;
  runId?: string;
  message?: string;
  data?: Record<string, unknown>;
}

export interface Deliverable {
  id: string;
  type: 'deck' | 'proposal' | 'onepager';
  title: string;
  workspace: string;
  createdAt: string;
  slides?: number;
  path: string;
  htmlPath?: string;
  pptxPath?: string;
  markdownPath?: string;
  brandName?: string;
  brief?: string;
}

export interface KnowledgeHit {
  id: string;
  sourceId: string;
  sourceTitle: string;
  sourceUrl?: string;
  kind: string;
  excerpt: string;
  score: number;
  path?: string;
}

export interface StageInfo {
  id: string;
  name: string;
  number: string;
  job: string;
  status: 'ready' | 'running' | 'empty' | 'has-output';
  inputs: string[];
  outputs: string[];
  contextPath: string;
  outputFiles: string[];
}

export interface WorkspaceFile {
  path: string;
  name: string;
  layer: 0 | 1 | 2 | 3 | 4;
  size: number;
  updatedAt: string;
}

export interface RunRecord {
  id: string;
  workspace: string;
  command: string;
  status: 'running' | 'done' | 'error' | 'waiting';
  createdAt: string;
  finishedAt?: string;
  summary?: string;
  steps: AgentStep[];
  events: AgentEvent[];
}
