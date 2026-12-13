import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { assertPublicUrl } from '@fold/core';

function privateIpv4(address: string): boolean {
  const [a, b] = address.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function isPrivateAddress(address: string): boolean {
  const bare = address.toLowerCase().replace(/^\[|\]$/g, '');
  const family = isIP(bare);
  if (family === 4) return privateIpv4(bare);
  if (family !== 6) return true;
  if (bare === '::' || bare === '::1') return true;
  if (/^fe[89ab]/.test(bare)) return true;
  if (/^f[cd]/.test(bare)) return true;
  if (/^ff/.test(bare)) return true;
  if (bare.startsWith('::ffff:')) {
    const mapped = bare.slice(7);
    if (isIP(mapped) === 4) return privateIpv4(mapped);
  }
  return false;
}

/**
 * Validate a URL and every address its host currently resolves to.
 * Keeps captures away from loopback, link-local, and private networks.
 */
export async function assertPublicEndpoint(raw: string | URL): Promise<URL> {
  const url = assertPublicUrl(String(raw));
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (isIP(host)) {
    if (isPrivateAddress(host)) {
      throw new Error('Local and private addresses are blocked for capture.');
    }
    return url;
  }
  const records = await lookup(host, { all: true, verbatim: true });
  if (!records.length) throw new Error(`Could not resolve ${host}.`);
  if (records.some((record) => isPrivateAddress(record.address))) {
    throw new Error('Local and private addresses are blocked for capture.');
  }
  return url;
}

/**
 * fetch() with per-hop URL validation. Automatic redirects are disabled so a
 * public page cannot bounce the capture into a private network.
 */
export async function fetchPublic(
  input: string | URL,
  init: RequestInit = {},
  maxRedirects = 5,
): Promise<Response> {
  let url = await assertPublicEndpoint(input);
  let request = { ...init, redirect: 'manual' as RequestRedirect };
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const response = await fetch(url, request);
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    if (!location) return response;
    url = await assertPublicEndpoint(new URL(location, url));
    if (response.status === 303) {
      request = { ...request, method: 'GET', body: undefined };
    }
  }
  throw new Error('Too many redirects.');
}
