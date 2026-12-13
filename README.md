# FOLD

**A brand workspace with a clerk.**

Fold turns a plain-language instruction into a working folder: numbered stages, a cited source library, an editable brand kit, and a deck or proposal you can present. The agent is called **Clerk** — a small homage to Douglas Engelbart's clerk, the assistant that augments a person's intellect instead of replacing it.

The method is the product. Fold is built on the **Interpretable Context Methodology** (ICM): five numbered folders, plain-text contracts, layered context, and outputs that are always editable. A human can open the workspace in Finder, read every prompt, fix any line, and run the next stage with any model — or with no model at all.

- Marketing site: warm editorial HTML, interactive Clerk demo
- Studio: React + Vite, installable PWA, Tauri 2 shell for desktop and mobile
- API: Node + Hono + `node:sqlite`, local-first, streams agent runs over SSE
- Demo workspace: **Blaze**, seeded with a brand kit, three sources, six open gaps, and a finished deck

---

## Quickstart

```bash
pnpm install
pnpm dev
```

| Surface | URL |
| --- | --- |
| Marketing site | http://localhost:4321 |
| Studio | http://localhost:5173 |
| API | http://localhost:8787 |
| API health | http://localhost:8787/api/health |

The first boot seeds the Blaze demo. Nothing leaves the machine unless you configure a model provider.

### Production build, one process

```bash
pnpm build
pnpm start
```

Then open **http://localhost:8787** for the site and **http://localhost:8787/app/** for the studio. The API serves both built frontends and stores state in `.data/` and `workspaces/`.

### The 60-second demo

1. Open the studio and choose **Blaze**.
2. On the desk, type: `Scrape https://www.blaze.ai and build the brand kit`.
3. Watch Clerk plan the run, capture the site, and patch the kit.
4. Open **Brand**, finish a gap in the interview, and watch completeness move.
5. Open **Studio**, generate a deck, preview it in the browser, download the `.pptx`.
6. Export the whole ICM workspace as a zip.

---

## What is in the box

| Area | What it does |
| --- | --- |
| **Clerk** | Natural-language planning, deterministic local tools, visible steps, SSE streaming, artifacts, navigation, and a native-shell handshake. |
| **Desk** | The command surface: one input, suggested jobs, live run timeline, recent deliverables. |
| **Brand kit** | A structured brand model — positioning, audience, offers, proof, voice, palette, type, assets, guardrails, gaps. |
| **Interview** | Sixteen questions across Identity, Audience, Offer, Voice, and Proof. Answers are folded back into the kit and the markdown files. |
| **Library** | Website capture, arXiv/paper capture, PDF and text upload, extracted evidence, chunked search, and source inspection. |
| **Studio** | Deck and proposal generation from the kit and the library. Branded HTML preview, editable markdown outline, PPTX download. |
| **Method** | A live view of the five stages, their context bundles, and the five-layer folder protocol. |
| **Portability** | Everything is plain files. Export the kit and deliverables as a zip; no database export required to leave. |
| **Everywhere** | Responsive web app, installable PWA, Tauri 2 project for macOS, Windows, Linux, iOS, and Android. |

---

## The ICM workspace

Every workspace on disk follows the same protocol:

```text
workspaces/blaze/
├── AGENT.md                     # L0 — identity, rules, where am I?
├── CONTEXT.md                   # L1 — global context, the brand in one page
├── _config/
│   ├── voice.md
│   ├── design-system.md
│   ├── interview.md
│   └── principles.md
├── shared/
│   └── sources/                 # captured notes, uploads, sources.json
├── stages/
│   ├── 01_brand_discovery/
│   │   ├── CONTEXT.md           # L2 — the stage contract
│   │   ├── references/
│   │   └── output/
│   ├── 02_source_capture/
│   ├── 03_knowledge_synthesis/
│   ├── 04_brand_kit/
│   └── 05_deliverables/
└── ...
```

**Five layers, loaded in order**

| Layer | File | Job |
| --- | --- | --- |
| 0 | `AGENT.md` | Who the agent is and what is never allowed. |
| 1 | `CONTEXT.md` | The brand, the person, the working agreement. |
| 2 | `stages/*/CONTEXT.md` | One stage, one job. The local contract. |
| 3 | `_config/*`, `references/*` | Voice, design tokens, extraction and synthesis rules. |
| 4 | `stages/*/output/*` | Evidence and artifacts. Every output is an edit surface. |

The studio's **Method** page reads these files through the API and shows the exact bundle a stage would receive, with a token estimate. Nothing is hidden in a prompt you cannot edit.

> **References.** Jake Van Clief & David McDermott, *Interpretable Context Methodology: Folder Structure as Agentic Architecture*, [arXiv:2603.16021](https://arxiv.org/abs/2603.16021). Douglas C. Engelbart, *Augmenting Human Intellect: A Conceptual Framework*, SRI, 1962, [dougengelbart.org](https://www.dougengelbart.org/content/view/138/). Fold is an independent interpretation, not affiliated with either author or with Blaze.

---

## Monorepo

```text
apps/
  site/        Vanilla HTML5 + Tailwind + JS marketing site
  studio/      React + Vite product app, PWA, HashRouter
  api/         Node + Hono + node:sqlite, agent, deck, ingestion
  studio/src-tauri/  Tauri 2 native shell (desktop + mobile)
packages/
  core/        Types, brand model, interview, ICM scaffold, fixtures
services/
  perception/  Optional Python FastAPI capture sidecar
```

### API surface (short)

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Version, model status, workspace count |
| `GET/POST` | `/api/workspaces` | List or create an ICM workspace |
| `GET/PUT` | `/api/workspaces/:slug/brand` | Read or save the kit |
| `GET/POST` | `/api/workspaces/:slug/interview` | Questions, answers, gaps |
| `POST` | `/api/workspaces/:slug/ingest` | Capture a site or paper |
| `POST` | `/api/workspaces/:slug/sources` | Upload files or add a note |
| `GET` | `/api/workspaces/:slug/search?q=` | Search the library |
| `GET/PUT` | `/api/workspaces/:slug/file` | Read or edit any workspace file |
| `GET` | `/api/workspaces/:slug/context/:stage` | Layered context bundle |
| `POST` | `/api/workspaces/:slug/stages/:stage/run` | Run one stage |
| `POST` | `/api/workspaces/:slug/deliverables` | Generate a deck or proposal |
| `GET` | `/api/deliverables/:id/preview` | Branded HTML or PPTX |
| `GET` | `/api/workspaces/:slug/export` | Zip the ICM workspace |
| `POST` | `/api/agent/run` | Clerk's SSE stream |

---

## Configuration

Copy `.env.example` to `.env`. Everything is optional.

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `8787` | API and static server |
| `HOST` | `0.0.0.0` | Set `127.0.0.1` for a strictly local bind |
| `FOLD_DATA_DIR` | `./.data` | SQLite database |
| `FOLD_WORKSPACES_DIR` | `./workspaces` | ICM folders |
| `FOLD_API_TOKEN` | empty | Shared secret for mutating API calls |
| `PERCEPTION_URL` | empty | Optional Python capture sidecar |
| `FOLD_PROVIDER` | auto | `openai`, `anthropic`, `ollama`, or empty |
| `FOLD_MODEL` | provider default | Model name |
| `OPENAI_API_KEY` | empty | Also works with OpenAI-compatible endpoints |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Groq, Together, LM Studio, vLLM |
| `ANTHROPIC_API_KEY` | empty | Anthropic |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | Local Ollama |

**No model is required.** The local router handles the core jobs — capture, kit synthesis, deck outlines, proposals, interview updates, search. A model adds open-ended commands and sharper prose. With `FOLD_API_TOKEN` set, mutating requests need `x-fold-key`; build the studio with `VITE_FOLD_KEY=...` to send it.

### Optional Python perception sidecar

The Node API has an inline Cheerio capture path. The FastAPI sidecar is an alternative extractor for palette, fonts, logos, and copy:

```bash
cd services/perception
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python server.py            # http://127.0.0.1:8002
```

Set `PERCEPTION_URL=http://127.0.0.1:8002`. If the sidecar is down or unset, capture falls back to the inline extractor.

---

## Deploy

### Docker Compose (one command)

```bash
docker compose up --build
```

Serves the site and studio at `http://localhost:8787`, includes the perception sidecar, and keeps data in the `fold-data` volume. Add model keys to the `fold` service environment, or create `.env` and reference them in `docker-compose.yml`.

### Fly.io (free allowance, persistent volume)

```bash
brew install flyctl
fly auth signup
fly launch --no-deploy --copy-config      # accept or rename the app
fly volumes create fold_data --size 1 -r iad
fly deploy
fly open
```

`fly.toml` mounts `/data`, uses `/api/health`, and suspends idle machines. The volume keeps workspaces across deploys. Set secrets with `fly secrets set OPENAI_API_KEY=...` (optional).

### Render (free web service, ephemeral disk)

1. Push the repo to GitHub.
2. In Render: **New → Blueprint**, point at the repo, apply `render.yaml`.
3. The free plan reseeds the Blaze demo on every boot. For persistence, upgrade the service, add a disk at `/var/data`, and set `FOLD_DATA_DIR=/var/data/.data` and `FOLD_WORKSPACES_DIR=/var/data/workspaces`.

### Any VPS

```bash
pnpm install --frozen-lockfile
pnpm build
FOLD_DATA_DIR=/var/lib/fold/.data FOLD_WORKSPACES_DIR=/var/lib/fold/workspaces pnpm start
```

Put Caddy or nginx in front for TLS. One process, one port, no external database. Back up by copying the data directory and the workspaces directory.

### Install as an app (no store)

The studio ships a web manifest and service worker. On iOS use **Share → Add to Home Screen**; on Android use **Install app** in Chrome; on desktop use the install icon in the address bar. The PWA caches the shell, never the API.

### Native builds

The Tauri 2 project lives in `apps/studio/src-tauri`. The exact commands, prerequisites, signing notes, simulator/device API URLs, and store checklist are in **[docs/NATIVE.md](docs/NATIVE.md)**.

---

## Development

```bash
pnpm dev              # API + site + studio, in parallel
pnpm dev:api          # API only
pnpm dev:studio       # studio only
pnpm dev:site         # site only
pnpm typecheck        # all packages
pnpm test             # core + deck checks
pnpm build            # site then studio
pnpm seed             # idempotent Blaze seed
```

Useful folders:

- `workspaces/blaze/` — the live demo workspace, readable and editable
- `.data/fold.db` — SQLite index (sources, chunks, runs, deliverables)
- `apps/api/src/lib/agent.ts` — Clerk's router, tools, and events
- `apps/api/src/lib/deck.ts` — deterministic outline, branded HTML, PPTX
- `packages/core/src/brand.ts` — completeness, gaps, interview mapping
- `packages/core/src/scaffold.ts` — the five-layer workspace files

### Rebuilding the demo

```bash
rm -rf .data workspaces/blaze
pnpm seed
```

`ensureSeed()` is idempotent and repairs a half-written workspace. The demo is fictional: Fold is not affiliated with Blaze.

---

## Design

| Token | Value |
| --- | --- |
| Bone | `#F7F2E8` |
| Sand | `#EFE6D6` |
| Espresso | `#2A1A12` |
| Ink | `#14110F` |
| Rust | `#A94E24` |
| Marigold | `#FA8F21` |
| Teal | `#17666B` |

**Instrument Serif** for display, **Inter Tight** for interface, **JetBrains Mono** for evidence and file paths. Warm paper, dark ink, one confident accent, generous margins. The visual language is shared by the site, the studio, the kit, and every generated deck.

---

## Security & limits

- **Local-first by default.** The default bind is public (`0.0.0.0`) for containers, but there is no account system. On a shared machine or network, set `HOST=127.0.0.1`, or set `FOLD_API_TOKEN` and run behind a reverse proxy.
- **Captures are untrusted input.** The scraper accepts only `http`/`https` URLs and rejects loopback, private, link-local, and reserved addresses — including each redirect hop. JS-heavy sites may require the Python sidecar or manual upload. Do not expose the API to the open internet without authentication.
- **Native control is a scaffold.** The Tauri shell opens the product, checks the handshake, and is ready for an armed desktop bridge. It does not yet move the real cursor or control other applications; the web studio simulates Clerk's cursor and step log.
- **One writer.** SQLite and the workspace folder assume a single API instance. Scale out by giving each tenant its own data directory.
- **Fonts and assets.** Licenses for captured fonts remain with their owners; deliverables use open fallbacks. The PPTX path uses system-safe faces.
- **No fabricated proof.** Fold's synthesis prompt and deterministic path refuse to invent metrics; missing proof is listed as a gap.

---

## License

MIT. See [LICENSE](LICENSE).

Built with gratitude to the ICM authors, to Engelbart's 1962 framework, and to the open-source tools that make a local-first agent practical: Hono, Vite, React, Tauri, SQLite, Cheerio, PptxGenJS, FastAPI.
