# AdGenius AI

Turn any business into a finished, ready-to-publish advertisement with AI.

AdGenius AI analyzes a public website or manually entered business details, builds an
evidence-based business profile and marketing strategy, writes distinct ad copy, generates
AI visuals, and composes polished advertisements with your logo and product images. Every
advertisement can be customized, resized, regenerated and versioned from the browser.

![Stack](https://img.shields.io/badge/Next.js-16-black)
![Stack](https://img.shields.io/badge/React-19-149eca)
![Stack](https://img.shields.io/badge/FastAPI-Python-009688)
![Stack](https://img.shields.io/badge/Database-SQLite%20%2B%20SQLAlchemy-3b82f6)

---

## Features

- **Two ways to start** — analyze a public website URL (Playwright + BeautifulSoup + httpx)
  or enter business details manually with logo/product uploads.
- **Evidence-first AI pipeline** — Business Understanding → Marketing Strategist →
  Ad Copywriter → Image Generator. Prompts explicitly forbid inventing offers, prices,
  awards, reviews or guarantees.
- **Category-aware strategy** — tailored direction for restaurants/cafés, e-commerce,
  education, real estate, SaaS, health/beauty, services and more.
- **Real ad composition with Pillow** — the AI generates a clean background; the backend
  renders typography, overlays, CTA, logo and product cut-outs at exact output resolution.
- **Flexible campaigns** — 7 ad types, multiple platforms, 7 visual styles, marketing
  objectives, audience, language and 1–5 copy variations per run.
- **Ready-made and custom sizes** — 5 presets plus custom PNG/JPG dimensions
  (320–4096 px per side, max 25,000,000 pixels).
- **Full ad editor** — edit headline/body/CTA, background modes (AI image, solid,
  gradient), colors, fonts, font scale, logo placement/scale, product image placement,
  layout, and size. Edits recompose locally without another AI call.
- **Version history** — every edit, regeneration and restore snapshots the previous design
  first; nothing is overwritten and any earlier version can be restored.
- **Results gallery** — live polling while backgrounds generate, PNG/JPG downloads,
  save/bookmark toggle, regenerate, retry/delete, and a side-by-side compare modal.
- **Honest error handling** — missing or invalid AI configuration returns
  `AI_NOT_CONFIGURED` (HTTP 503) and clear UI guidance. No fake AI output is ever returned.
- **Premium responsive UI** — dark navy / white / blue SaaS design with mobile navigation,
  built with Next.js App Router, TypeScript, Tailwind CSS and Lucide icons.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Lucide React |
| Backend | Python, FastAPI, Pydantic v2, SQLAlchemy 2 |
| AI | OpenAI Python SDK (text/chat + image generation/edit), configurable model names |
| Website analysis | httpx, BeautifulSoup, Playwright (optional JS rendering fallback) |
| Image composition | Pillow + RAQM text shaping (fonts bundled with the frontend / system fonts) |
| Storage | SQLite database, local filesystem for uploads, backgrounds, composed ads and versions |

---

## Architecture

```
Browser (Next.js App Router on :3000)
   │  same-origin /api/* and /media/*
   ▼
Next.js Route Handlers (app/api, app/media → BACKEND_URL at runtime)
   ▼
FastAPI backend (:8000; private Vercel service via service binding)
   ├── Website Analyzer agent  ──►  SSRF-safe fetcher (httpx + BeautifulSoup + Playwright)
   ├── Business Understanding agent  ─┐
   ├── Marketing Strategist agent     ├─►  AI text provider (OpenAI)
   ├── Ad Copywriter agent            ┘
   ├── Image Generator agent  ──►  AI image provider (OpenAI) + Pillow composer
   ├── Ad service / version history / downloads
   └── SQLite (backend/database/adgenius.db) + storage/{uploads,generated,projects}
```

The API key lives **only** on the backend. The frontend never receives or stores it; all
requests go through same-origin `/api/*` and `/media/*` Route Handlers on the Next.js server,
which call the FastAPI service using the runtime `BACKEND_URL` (injected by the service binding
on Vercel).

More detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Project layout

```
AdGenius/
├── .env.example             # All backend/frontend environment variables (no secrets)
├── vercel.json              # Vercel Services config (frontend, private backend, binding)
├── README.md
├── docs/
│   ├── ARCHITECTURE.md
│   └── DATABASE.md
├── backend/
│   ├── alembic.ini          # Alembic configuration
│   ├── alembic/             # Migration environment + versions
│   ├── database/            # Runtime SQLite database (created by migrations)
│   ├── app/
│   │   ├── agents/          # website_analyzer, business_analyzer, marketing_strategist,
│   │   │                    # ad_copywriter, image_generator
│   │   ├── api/             # health, projects, uploads, business, ads routes
│   │   ├── database/        # SQLAlchemy engine/session, Alembic-backed init_db
│   │   ├── models/          # User, Project, BusinessProfile, BrandKit,
│   │   │                    # UploadedAsset, Ad, AdVersion, GenerationHistory
│   │   ├── schemas/         # Pydantic request/response models
│   │   ├── services/        # AI provider factory, ad service, jobs, composer,
│   │   │                    # file storage, website fetcher, serializers
│   │   ├── utils/           # URL safety, colors, text cleanup, rate limiting, errors
│   │   ├── config.py        # Settings loaded from root .env / backend/.env
│   │   └── main.py          # FastAPI app, static /media, CORS, error handlers
│   ├── tests/               # pytest suite (unit + API integration with fakes)
│   └── requirements.txt
├── frontend/
│   ├── app/                 # Landing, dashboard, create, projects, generate, results, editor
│   │   ├── api/[[...path]]/route.ts    # Runtime proxy to backend API
│   │   └── media/[[...path]]/route.ts  # Runtime proxy to backend media
│   ├── components/          # App shell, UI kit, forms, cards, editor controls
│   ├── lib/                 # Shared constants, utils, backend proxy helper
│   ├── services/api.ts      # Typed fetch client + friendly error mapping
│   ├── public/fonts/        # Self-hosted fonts used for typography
│   └── next.config.ts       # Next.js settings (proxy is in app Route Handlers)
└── storage/                 # Runtime data (created automatically, git-ignored contents)
    ├── uploads/
    ├── generated/
    └── projects/
```

---

## Quick start

### Prerequisites

- Node.js 20+ (developed/tested with Node 22) and npm
- Python 3.11+ (developed/tested with Python 3.14)
- An OpenAI API key with access to a text model and an image model
- Optional: Playwright Chromium for JavaScript-heavy websites

### 1. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set at minimum:

```dotenv
OPENAI_API_KEY=sk-...
```

The backend loads `.env` from the repository root, then `backend/.env` if present. Media
paths resolve relative to the repository root, while relative SQLite database URLs resolve from
`backend/` (default: `backend/database/adgenius.db`).

> Next.js does not read the root `.env` automatically. `BACKEND_URL` is read at runtime
> by the Route Handler proxy and defaults to `http://127.0.0.1:8000`. If you use a
> different backend host/port, export `BACKEND_URL` when starting Next.js or create
> `frontend/.env.local` with `BACKEND_URL=http://127.0.0.1:8000`.

### 2. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Optional: install Chromium for the Playwright fallback on JS-heavy sites
playwright install chromium

# from backend/
PYTHONPATH=. uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The database is created and migrated automatically on startup (`backend/database/adgenius.db`).
To run migrations explicitly from `backend/`:

```bash
.venv/bin/alembic upgrade head
```

See [`docs/DATABASE.md`](docs/DATABASE.md) for schema details, migration commands and how to
inspect tables.

Check it is running:

```bash
curl http://127.0.0.1:8000/api/health
```

While `OPENAI_API_KEY` is empty the app still runs and serves the UI, but every AI action
returns a clear `AI_NOT_CONFIGURED` error instead of pretending to work.

### 3. Frontend

In a second terminal:

```bash
cd frontend
npm install
BACKEND_URL=http://127.0.0.1:8000 npm run dev
```

Open **http://localhost:3000**.

For a production build:

```bash
cd frontend
npm run build
BACKEND_URL=http://127.0.0.1:8000 npm run start
```

### Deploying on Vercel (multi-service)

The root `vercel.json` deploys the repository as one Vercel project with two services:

- **frontend** (`frontend/`, Next.js) — the only public service, receiving all traffic at `/(.*)`.
- **backend** (`backend/`, FastAPI, entrypoint `app.main:app`) — internal/private. The frontend's
  Route Handlers call it via a service binding that injects `BACKEND_URL` at runtime.

Set `OPENAI_API_KEY` in the Vercel project environment variables. Leave `BACKEND_URL` unset in
Vercel; the service binding provides it. For local multi-service testing, run `vercel dev
--local` from the repository root.

> **Storage note:** Vercel Functions have ephemeral `/tmp` storage (the backend uses
> `/tmp/adgenius` when `VERCEL` is set). Local SQLite data and uploaded/generated media are not
> durable or shared across function instances, so use a managed database and object storage for
> persistent production data. FastAPI `BackgroundTasks`-based ad generation may also not finish
> reliably after a serverless response is sent; use a durable background job runner for production.

---

## Environment variables

All variables can be set in the root `.env` (read by the backend) or exported in the process
environment. Frontend-only values belong in the frontend process environment or
`frontend/.env.local`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | *(empty)* | Server-side OpenAI key. Required for website analysis, profile, strategy, copy and images. |
| `OPENAI_TEXT_MODEL` | `gpt-4o-mini` | Chat model used by the business analyst, strategist and copywriter. |
| `OPENAI_IMAGE_MODEL` | `gpt-image-1` | Image model used to generate backgrounds. |
| `OPENAI_BASE_URL` | *(empty)* | Optional OpenAI-compatible base URL (proxy/gateway). Leave blank for OpenAI. |
| `DATABASE_URL` | `sqlite:///./database/adgenius.db` | SQLAlchemy URL. Relative SQLite paths resolve from `backend/` (file: `backend/database/adgenius.db`). |
| `STORAGE_DIR` | `storage` | Root for uploads and generated media. Relative paths resolve from the repo root. |
| `FRONTEND_URL` | `http://localhost:3000` | Allowed browser origin for CORS. |
| `BACKEND_URL` | `http://localhost:8000` | Runtime backend URL for the Next.js Route Handler proxy (`/api/*`, `/media/*`); injected by the Vercel service binding. |
| `MAX_UPLOAD_MB` | `12` | Maximum size per uploaded image. |
| `WEBSITE_TIMEOUT_SECONDS` | `12` | Timeout per website request. |
| `WEBSITE_MAX_PAGES` | `6` | Maximum pages crawled per website analysis. |
| `WEBSITE_MAX_BYTES` | `2500000` | Maximum response size per fetched page. |
| `WEBSITE_MAX_REDIRECTS` | `5` | Redirect limit for safe fetching. |
| `WEBSITE_RATE_LIMIT_PER_MINUTE` | `8` | Per-client rate limit for website analysis. |
| `PLAYWRIGHT_ENABLED` | `true` | Enable Playwright fallback for JS-rendered pages. |

See `.env.example` for the full commented template. Never commit real credentials.

---

## How it works

1. **Create / analyze a business**
   - **Website URL tab:** validates the URL, blocks private/local SSRF targets, checks
     `robots.txt`, fetches safe HTML pages with size/time/redirect limits, and optionally uses
     Playwright when content is JavaScript-rendered. The analyzer extracts readable text,
     brand colors, logo/image candidates and contact details. The AI builds a profile only
     from the source material, then drafts a marketing strategy.
   - **Manual tab:** uploads a logo, product image(s) and optional other assets (PNG/JPEG/WEBP,
     32×32 minimum, max 12 MB, up to 10 files per request), plus business category, description,
     offerings, audience, colors and tone.
2. **Review the business profile** — edit any field on the project page and save; optionally
   refresh the AI marketing strategy at the same time.
3. **Generate advertisements** — choose ad type, platform, format/size, visual style,
   objective, audience, language and 1–5 variations. Copy variations are written
   synchronously; visual generation runs as background jobs and the UI polls until ready.
4. **Download / save / compare** — every completed variation offers PNG and JPG downloads in
   its exact output dimensions. Mark favorites with Save, select up to 3 ads and compare them
   side by side.
5. **Customize in the editor** — edit copy, switch between AI-image/virtual solid/gradient
   backgrounds, adjust colors, fonts, logo and product placement, change layout or dimensions,
   apply edits (recomposed locally with Pillow), regenerate the AI background, and restore any
   earlier version from history.

### Ad format presets

| Preset | Dimensions |
| --- | --- |
| Instagram Square | 1080 × 1080 |
| Instagram Story | 1080 × 1920 |
| Facebook Post | 1200 × 1200 |
| LinkedIn Post | 1200 × 627 |
| Website Banner | 1920 × 600 |
| Custom | 320–4096 px per side, max 25,000,000 px area |

### Versioning rules

- New ads start with no version snapshots.
- Before any edit, background regeneration or restore, the current design is saved as a new
  `AdVersion` snapshot.
- Restoring an older version snapshots the current state first, then restores the chosen
  version, so history is append-only and no original is lost.
- Regenerating a background changes only the AI background; copy and styling are preserved.

---

## API overview

Base URL: `http://127.0.0.1:8000`. Interactive docs are at `/docs` (Swagger UI) and `/redoc`.

| Method & path | Description |
| --- | --- |
| `GET /api/health` | Status, configured models and `ai_configured` flag (never exposes the key). |
| `GET/POST /api/projects` | List or create draft projects. |
| `GET/PUT/DELETE /api/projects/{id}` | Project detail or deletion (cascades profile, assets, ads, versions). |
| `POST /api/uploads` | Multipart upload of `logo`, `product` or `other` images. |
| `POST /api/business/analyze-url` | Analyze a public website and create a profile + strategy. |
| `POST /api/business/create-profile` | Create a manual profile + strategy from business details/assets. |
| `PUT /api/business/update-profile` | Update profile fields and optionally refresh strategy. |
| `POST /api/business/{project_id}/strategy` | Generate/refresh the marketing strategy for a project. |
| `POST /api/ads/generate-copy` | Preview copy variations without generating images. |
| `POST /api/ads/generate` | Queue 1–5 ads (copy sync, images async, HTTP 202). |
| `GET /api/ads/{ad_id}` | Ad detail and current status. |
| `PUT /api/ads/{ad_id}` | Apply edits/dimensions (recomposed locally, version snapshot first). |
| `POST /api/ads/{ad_id}/regenerate` | Regenerate the AI background (snapshot first, async). |
| `POST /api/ads/{ad_id}/save` | `{"saved": true|false}` bookmark toggle. |
| `DELETE /api/ads/{ad_id}` | Delete an ad and its files/versions. |
| `GET /api/ads/{ad_id}/download?format=png\|jpg` | Download the composed ad at full resolution. |
| `GET /api/ads/{ad_id}/versions` | Version history, newest first. |
| `POST /api/ads/{ad_id}/versions/{version_id}/restore` | Restore a saved version. |
| `GET /media/{path}` | Static uploaded/generated media. |

Ad statuses progress through `queued` → `generating_background` → `composing` → `completed`
(or `failed` with an error message). The frontend polls project/ad endpoints while any ad is
in progress.

### Error format

Backend errors use:

```json
{ "detail": { "code": "AI_NOT_CONFIGURED", "message": "…", "fields": [] } }
```

`fields` may contain validation details. Notable codes:

- `AI_NOT_CONFIGURED` (503) — missing or invalid server-side AI key/configuration.
- `RATE_LIMITED` (429) — website analysis rate limit reached.
- `NOT_FOUND` (404), `VALIDATION_ERROR` (422), `UPLOAD_*` — invalid requests/uploads.
- Fetch/SSRF errors for private networks, blocked robots paths, unreachable sites, etc. —
  surfaced in the UI with actionable hints.

---

## Testing and quality checks

Backend tests use fakes for the OpenAI provider, so they need no API key or network access:

```bash
cd backend
PYTHONPATH=. .venv/bin/python -m pytest tests -q -p no:warnings
```

Frontend typecheck and production build:

```bash
cd frontend
npm run typecheck
npm run build
```

The backend suite covers health/config reporting, database schema/CRUD/relationships/Alembic
migrations, upload validation, URL safety/SSRF rules, website extraction, business
analysis/strategy/copy agents with mocked AI responses, background ad jobs, Pillow composition,
version snapshots/restores, downloads, save toggles, ad updates and error paths.

---

## Notes and limitations

- Live OpenAI generation requires your own key and available quota; without it, AI actions
  correctly fail with `AI_NOT_CONFIGURED`.
- Playwright's Chromium binary is only needed for JavaScript-heavy sites; install with
  `playwright install chromium`. If missing, the fetcher falls back gracefully to HTTP/HTML
  extraction.
- Fonts for ad composition are bundled under `frontend/public/fonts/` (sans, display and
  serif families); system fonts such as DejaVu Serif/Noto are used when available. For best
  results on minimal servers, install common fonts (e.g. `fonts-dejavu-core`,
  `fonts-noto-core`).
- Single-process SQLite and local storage are ideal for local use and demos. On Vercel, local
  storage defaults to ephemeral `/tmp/adgenius`; for multi-user production deployment, move to a
  managed database, durable object storage, a background job queue and add authentication in front
  of the API.
- AI-generated backgrounds contain no baked-in text or logos; final text, logo and product
  composition is done deterministically with Pillow for crisp output.
