export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'workspace';
}

export function brandSlugFromUrl(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const name = host.split('.')[0];
    return slugify(name || 'brand');
  } catch {
    return `brand-${Date.now().toString(36)}`;
  }
}

export function id(prefix = ''): string {
  const random = Math.random().toString(36).slice(2, 9);
  return `${prefix}${prefix ? '_' : ''}${Date.now().toString(36)}${random}`;
}

export function now(): string {
  return new Date().toISOString();
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function truncate(input: string, max = 160): string {
  const clean = input.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Stable key for comparing captured URLs (trailing slash, hash, host case). */
export function canonicalUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = '';
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    return `${url.protocol}//${url.host}${pathname}${url.search}`;
  } catch {
    return raw.trim().replace(/\/+$/, '');
  }
}

export function titleFromUrl(url: string): string {
  const host = hostOf(url);
  return host
    .split('.')[0]
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

const PRIVATE_HOSTS = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::',
  '::1',
  'metadata.google.internal',
  '169.254.169.254',
];

/** Basic SSRF guard for server-side fetches. */
export function assertPublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('That does not look like a valid URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http and https URLs can be captured.');
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (PRIVATE_HOSTS.includes(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Local and private addresses are blocked for capture.');
  }
  if (
    /^(0|10|127)\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^169\.254\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^198\.(18|19)\.|^22[4-9]\.|^2[3-5]\d\./.test(
      host,
    )
  ) {
    throw new Error('Private network addresses are blocked for capture.');
  }
  if (host.includes(':') && (/^fe[89ab]/.test(host) || /^f[cd]/.test(host) || /^ff/.test(host))) {
    throw new Error('Private network addresses are blocked for capture.');
  }
  return url;
}

export function relativeDate(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'unknown';
  const diff = Date.now() - then;
  const minutes = Math.round(diff / 60_000);
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
