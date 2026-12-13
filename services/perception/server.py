"""
Fold perception sidecar — Python FastAPI

Responsible for:
- Safe, SSRF-filtered web scraping of named URLs
- Extracting palette, type, logo, and copy evidence
- Feeding structured results back into the brand workspace
- No key required; optional OpenAI-compatible or local model enhancement

Endpoints:
  POST /scrape   { url: string } -> { brandTokens: {}, evidence: {} }
  GET  /health

The Hono API calls this sidecar when PERCEPTION_URL is set, and otherwise
uses its own inline Cheerio capture.
"""

import ipaddress
import re
import socket
import urllib.request
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, validator

app = FastAPI(title="Fold Perception", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _assert_public_url(raw: str) -> str:
    """Reject non-HTTP schemes and hosts that resolve to private addresses."""
    parsed = urlparse(raw)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("URL must start with http:// or https://")
    host = parsed.hostname
    if not host:
        raise ValueError("URL must include a host")
    if host in ("localhost", "0.0.0.0", "::1") or host.endswith((".local", ".internal")):
        raise ValueError("Local addresses are blocked for capture")
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError as exc:
        raise ValueError(f"Could not resolve {host}: {exc}")
    for info in infos:
        address = ipaddress.ip_address(info[4][0])
        if (
            address.is_private
            or address.is_loopback
            or address.is_link_local
            or address.is_reserved
            or address.is_multicast
        ):
            raise ValueError("Private network addresses are blocked for capture")
    return raw


class _PublicRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Validate each redirect hop before following it."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _assert_public_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class ScrapeRequest(BaseModel):
    url: str = Field(..., description="Public URL to scrape; must be http:// or https://")

    @validator("url")
    def _scheme(cls, v: str) -> str:
        return _assert_public_url(v)


def _fetch(url: str) -> str:
    _assert_public_url(url)
    req = urllib.request.Request(url, headers={"User-Agent": "Fold/0.1"})
    opener = urllib.request.build_opener(_PublicRedirectHandler)
    with opener.open(req, timeout=15) as resp:
        return resp.read().decode("utf-8", errors="replace")


def _extract_palette(html: str) -> dict:
    """Very small extractor for common colour tokens."""
    colours: dict = {}
    # Look for Tailwind/design-system colour classes or inline styles
    m = re.findall(r'#[0-9a-fA-F]{6}(?=[^<]*>|$)', html)
    for hexcol in m[:10]:
        hexcol = hexcol.lower()
        if hexcol not in colours:
            colours[hexcol] = {"role": "accent", "name": hexcol}
    return colours


def _extract_fonts(html: str) -> dict:
    """Pick up font-family declarations from <style> or CSS links."""
    fonts: dict = {}
    m = re.findall(r'font-family:\s*["\']?([^"\';]+)', html)
    for fam in m[:5]:
        fonts[fam.strip()] = {"role": "body", "name": fam.strip()}
    return fonts


def _extract_logo(html: str) -> dict:
    """Find the most likely logo <img> by size + alt text."""
    m = re.findall(r'<img[^>]+src=["\']([^"\']+)["\'][^>]*alt=["\']([^"\']+)["\']', html, re.I)
    if m:
        return {"src": m[0][0], "alt": m[0][1]}
    return {}


def _extract_copy(html: str, max_chars: int = 500) -> str:
    """ Grab the first paragraph of body copy. """
    m = re.search(r'<body[^>]*>(.*?)</body>', html, re.S)
    if not m:
        return ""
    body = m.group(1)
    # strip tags
    text = re.sub(r'<[^>]+>', ' ', body)
    text = re.sub(r'\s+', ' ', text).strip()
    return text[:max_chars]


@app.get("/health")
def health() -> dict:
    return {"ok": True, "service": "perception"}


@app.post("/scrape")
def scrape(req: ScrapeRequest) -> dict:
    try:
        html = _fetch(req.url)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"fetch failed: {exc}")

    brand_tokens = {
        "palette": _extract_palette(html),
        "fonts": _extract_fonts(html),
        "logo": _extract_logo(html),
    }
    evidence = {"copy": _extract_copy(html), "source_url": req.url}

    return {"brandTokens": brand_tokens, "evidence": evidence}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8002, reload=False)
