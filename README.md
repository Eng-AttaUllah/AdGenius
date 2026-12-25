# AdGenius AI

Turn any business into a finished, ready-to-publish advertisement with AI.

AdGenius AI analyzes a public website or manually entered business details, builds an
evidence-based business profile and marketing strategy, writes distinct ad copy, generates
AI visuals, and composes polished advertisements with your logo and product images. Every
advertisement can be customized, resized, regenerated and versioned from the browser.

Every workspace is protected by account authentication: email-or-username/password with Argon2id
hashing and database-backed sessions, optional Google OAuth 2.0/OIDC with PKCE, email verification
and password reset. Projects, ads, brand kits, uploads and generated media are isolated per user.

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
- **Copywriter handoff** — select any AI Ad Copywriter option and carry it into Create Ads
  verbatim for one ad, keeping its headline, description, tagline, CTA, caption and hashtags.
- **Ready-made and custom sizes** — 5 presets plus custom PNG/JPG dimensions
  (320–4096 px per side, max 25,000,000 pixels).
- **Full ad editor** — edit headline/body/CTA, background modes (AI image, solid,
  gradient), colors, fonts, font scale, logo placement/scale, product image placement,
  layout, and size. Edits recompose locally without another AI call.
- **Version history** — every edit, regeneration and restore snapshots the previous design
  first; nothing is overwritten and any earlier version can be restored.
- **Results gallery** — live polling while backgrounds generate, PNG/JPG downloads,
  save/bookmark toggle, regenerate, retry/delete, and a side-by-side compare modal.
- **Account security** — registration with full name, optional username and terms acceptance;
  Argon2id password hashing; generic sign-in errors; login throttling and auth rate limits;
  HttpOnly/SameSite session cookies; CSRF/origin checks; single-use hashed verification and
  password-reset tokens; configurable SMTP delivery and an opt-in local development email outbox.
- **Google OAuth 2.0 / OIDC** — authorization code flow with signed state cookie, nonce and
  PKCE; verified Google identities linked by `sub`; explicit account linking from Settings
  with matching verified email; safe unlink rules for Google-only accounts.
- **Protected workspace & per-user isolation** — `/login`, `/register`, `/forgot-password`,
  `/reset-password`, `/verify-email` and Settings pages; protected app routes restore sessions
  after refresh and redirect expired sessions to sign in; all projects, ads, brand kits,
  uploads and media are scoped to the authenticated owner.
- **Honest error handling** — missing or invalid AI configuration returns
  `AI_NOT_CONFIGURED` (HTTP 503) and clear UI guidance. No fake AI output is ever returned.
  Missing SMTP or Google OAuth configuration is reported in the UI instead of pretending to work.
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
| Authentication | Argon2id (`argon2-cffi`), database-backed opaque sessions, Google OAuth 2.0/OIDC (`google-auth`), SMTP email |

---

## Architecture

```
Browser (Next.js App Router on :3000)
   │  same-origin /api/* and /media/*
   ▼
Next.js Route Handlers (app/api, app/media → BACKEND_URL at runtime)
   ▼
FastAPI backend (:8000; single persistent instance on Render/Railway/Fly/VPS)
   ├── Website Analyzer agent  ──►  SSRF-safe fetcher (httpx + BeautifulSoup + Playwright)
   ├── Business Understanding agent  ─┐
   ├── Marketing Strategist agent     ├─►  AI text provider (OpenAI)
   ├── Ad Copywriter agent            ┘
   ├── Image Generator agent  ──►  AI image provider (OpenAI) + Pillow composer
   ├── Ad service / version history / downloads
   └── SQLite on persistent disk (/var/data/adgenius.db) + media (/var/data/storage)
```

The API key lives **only** on the backend. The frontend never receives or stores it; all
requests go through same-origin `/api/*` and `/media/*` Route Handlers on the Next.js server,
which call the FastAPI service using the runtime `BACKEND_URL` (set to the external backend URL
in Vercel Production).

More detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Project layout

```
AdGenius/
├── .env.example             # All backend/frontend environment variables (no secrets)
├── vercel.json              # Vercel frontend service config (backend hosted separately)
├── render.yaml              # Persistent backend blueprint (Render + disk)
├── README.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── AUTHENTICATION.md
│   └── DATABASE.md
├── backend/
│   ├── alembic.ini          # Alembic configuration
│   ├── alembic/             # Migration environment + versions
│   ├── database/            # Runtime SQLite database (created by migrations)
│   ├── app/
│   │   ├── agents/          # website_analyzer, business_analyzer, marketing_strategist,
│   │   │                    # ad_copywriter, image_generator
│   │   ├── api/             # health, auth, account, projects, uploads, business, ads, media routes
│   │   ├── database/        # SQLAlchemy engine/session, Alembic-backed init_db
│   │   ├── models/          # User, AuthSession, AuthToken, Project, BusinessProfile,
│   │   │                    # BrandKit, UploadedAsset, Ad, AdVersion, GenerationHistory
│   │   ├── schemas/         # Pydantic request/response models
│   │   ├── services/        # auth, email, AI provider factory, ad service, jobs, composer,
│   │   │                    # file storage, website fetcher, serializers
│   │   ├── utils/           # URL safety, security validation, colors, text cleanup, rate limiting, errors
│   │   ├── config.py        # Settings loaded from root .env / backend/.env
│   │   └── main.py          # FastAPI app, CORS/CSRF, error handlers, auth routers
│   ├── tests/               # pytest suite (unit + API integration with fakes)
│   ├── requirements.txt
│   └── database/            # Runtime SQLite database (created/migrated automatically)
├── frontend/
│   ├── app/                 # Landing, auth pages, dashboard, create, projects, generate, results,
│   │   │                    # ads editor, settings, help, feedback, studio tools, trash, favorites
│   │   ├── api/[[...path]]/route.ts    # Runtime proxy to backend API
│   │   └── media/[[...path]]/route.ts  # Runtime proxy to backend media
│   ├── components/          # App shell, auth provider/forms, account provider, UI kit, forms, cards, editor controls
│   ├── lib/                 # Shared constants, utils, backend proxy helper
│   ├── services/api.ts      # Typed fetch client + friendly error mapping
│   ├── proxy.ts             # Next.js 16 optimistic protected-route cookie guard
│   ├── public/fonts/        # Self-hosted fonts used for typography
│   └── next.config.ts       # Next.js settings (proxy is in app Route Handlers + proxy.ts)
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
SESSION_SECRET=<a long random string>
```

For local email-or-username/password authentication, `SESSION_SECRET` can be left blank during development
(an ephemeral key is generated), but set a strong value for stable sessions/OAuth state across
restarts and always in production. To enable Google sign-in and password-reset/verification
emails, configure the Google OAuth and SMTP variables in `.env.example` as documented in
[`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md). Google buttons stay disabled with a clear
note until `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; missing SMTP settings are
reported instead of claiming an email was sent. To test verification and password-reset emails
locally without SMTP, set `EMAIL_OUTBOX_ENABLED=true`: messages are saved under
`STORAGE_DIR/email_outbox` and displayed in a development-only local mailbox panel on the
verify-email and forgot-password pages. The outbox is ignored when `ENVIRONMENT=production`.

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

### Deploying the frontend on Vercel + persistent backend

Vercel is used for the **Next.js frontend only**. Vercel Functions use ephemeral `/tmp`, so the
FastAPI + SQLite backend must run on a host with a persistent disk, such as a single Render Web
Service (see `render.yaml`), Railway volume, Fly.io volume or VPS.

The root `vercel.json` therefore defines only the `frontend` service. The frontend's Route
Handlers proxy `/api/*` and `/media/*` to the external backend using `BACKEND_URL`.

On the **persistent backend host** (`render.yaml` mounts the disk at `/var/data`):

```dotenv
DATABASE_URL=sqlite:////var/data/adgenius.db
STORAGE_DIR=/var/data/storage
DATABASE_BACKUP_DIR=/var/data/backups
ENVIRONMENT=production
FRONTEND_URL=https://adgenius-blond.vercel.app
SESSION_SECRET=<a long random value>
GOOGLE_CLIENT_ID=<your Google OAuth web client id>
GOOGLE_CLIENT_SECRET=<your Google OAuth web client secret>
GOOGLE_REDIRECT_URI=https://adgenius-blond.vercel.app/api/auth/google/callback
OPENAI_API_KEY=<server-side key, optional for API connectivity>
```

Run exactly **one backend instance**. Do not set `BACKEND_URL` on the backend host itself.

For the first production start on an empty disk, either restore an existing SQLite backup to
`/var/data/adgenius.db`, or set `DATABASE_ALLOW_CREATE=true` for one deploy to bootstrap a new
empty database, verify it, then remove that flag and redeploy. After bootstrap, the backend
refuses to start if the database file is missing instead of silently creating an empty one.

On the **Vercel frontend project**, set these in **Production**:

```dotenv
BACKEND_URL=https://<your-persistent-backend-host>
FRONTEND_URL=https://adgenius-blond.vercel.app
```

Use the backend root URL without a trailing slash or `/api` suffix. Do not add a
`NEXT_PUBLIC_BACKEND_URL` or `NEXT_PUBLIC_API_URL`; the browser intentionally uses same-origin
`/api/*` and `/media/*` through the Next.js proxy. Redeploy after changing any environment
variable.

The sidebar status is a real API check, not a page-load indicator:

- **Checking API connection...** — the request is still in progress.
- **API Connected** — `GET /api/health` returned a valid response. A missing AI key is shown as
  an AI setup note, not as an API outage.
- **API Unavailable** — the request failed or timed out; use **Retry** after checking the
  backend and network.

If the browser reports `CSRF_ORIGIN_REJECTED` or a CORS failure, confirm `FRONTEND_URL` exactly
matches the public frontend origin and redeploy. `ENVIRONMENT=production` must be set on the
external backend so production cookie and origin checks are enabled.

### Persisting and backing up SQLite

- Production database: `/var/data/adgenius.db` on the mounted persistent disk.
- Production media: `/var/data/storage` on the same disk.
- Automatic pre-migration backup: `init_db()` creates an integrity-checked backup before applying
  pending Alembic migrations to an existing SQLite database.
- Manual backup: `cd backend && python -m app.database.backup`
- Restore by stopping the backend, restoring a verified backup file to `/var/data/adgenius.db`,
  and starting the backend again. Never replace the database while the backend is running.

Existing data from the old Vercel `/tmp` backend is not recoverable unless an external backup was
made. See [`docs/DATABASE.md`](docs/DATABASE.md) for details.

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
| `DATABASE_URL` | `sqlite:///./database/adgenius.db` | SQLAlchemy URL. Relative SQLite paths resolve from `backend/` locally. Production must use an absolute persistent path such as `sqlite:////var/data/adgenius.db`. |
| `DATABASE_ALLOW_CREATE` | `false` in production | Temporarily allow creating a missing production SQLite database for one-time bootstrap. Remove after the database exists. |
| `DATABASE_ALLOW_EPHEMERAL` | `false` | Explicit temporary opt-in for volatile `/tmp` SQLite in production on hosts without persistent storage. Data is lost on cold starts/redeploys. |
| `DATABASE_BACKUP_DIR` | `backups/` beside the database file | Directory for timestamped SQLite backups. On the persistent disk use e.g. `/var/data/backups`. |
| `STORAGE_DIR` | `storage` | Root for uploads and generated media. Locally relative to the repo root; production should use the persistent disk, e.g. `/var/data/storage`. |
| `FRONTEND_URL` | `http://localhost:3000` | Public frontend origin used for email links, OAuth redirects, CORS/CSRF checks and post-login redirects. Set to `https://adgenius-blond.vercel.app` in production (no trailing slash). |
| `BACKEND_URL` | `http://localhost:8000` | Runtime backend URL for the Next.js Route Handler proxy (`/api/*`, `/media/*`). Never exposed to the browser. A Vercel Service binding injects `BACKEND_SERVICE_URL`, which takes precedence. |
| `SESSION_SECRET` | *(empty)* | HMAC key for signed OAuth state cookies. Required in production; generate a long random value. |
| `GOOGLE_CLIENT_ID` | *(empty)* | Google Cloud OAuth 2.0 Web client ID. Leave blank to disable Google sign-in with a clear UI note. |
| `GOOGLE_CLIENT_SECRET` | *(empty)* | Google OAuth client secret (backend only; never expose to the browser). |
| `GOOGLE_REDIRECT_URI` | *(derived from `FRONTEND_URL`)* | Exact authorized redirect URI registered in Google Cloud; must match the frontend callback URL. Falls back to `${FRONTEND_URL}/api/auth/google/callback` when blank. |
| `SMTP_HOST` | *(empty)* | SMTP server host for verification/reset emails. Missing host or from address reports delivery unconfigured. |
| `SMTP_PORT` | `587` | SMTP port (use `465` with `SMTP_USE_SSL=true` for implicit TLS). |
| `SMTP_USERNAME` | *(empty)* | Optional SMTP username. |
| `SMTP_PASSWORD` | *(empty)* | Optional SMTP password/app password. |
| `SMTP_FROM_EMAIL` | *(empty)* | From address for transactional emails. |
| `SMTP_FROM_NAME` | `AdGenius AI` | Friendly sender name. |
| `SMTP_USE_TLS` | `true` | Use STARTTLS (ignored when `SMTP_USE_SSL=true`). |
| `SMTP_USE_SSL` | `false` | Use implicit SSL instead of STARTTLS. |
| `EMAIL_OUTBOX_ENABLED` | `false` | Local development only: capture verification/reset emails in a file outbox when SMTP is not configured. Ignored in production. |
| `EMAIL_OUTBOX_DIR` | `$STORAGE_DIR/email_outbox` | Optional local outbox directory override (relative paths resolve from the repo root). |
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
| `GET /api/auth/config` | Public auth capabilities (`google_oauth_configured`, `email_delivery_configured`, `email_delivery_mode`, password policy). |
| `GET /api/auth/dev/email-outbox?email=...` | Development-only (loopback + non-production + outbox enabled) local mailbox preview for testing verification/reset links; returns 404 otherwise. |
| `POST /api/auth/register` | Create an email/password account (full name, optional username, terms) and start a session. |
| `POST /api/auth/login` | Sign in with email or username + password (optional remember-me); sets HttpOnly session cookie. |
| `POST /api/auth/logout` | Revoke the current DB session and clear the session cookie. |
| `GET /api/auth/me` | Return the authenticated user profile/security state. |
| `GET /api/auth/google/login` | Start Google OAuth 2.0/OIDC login (state, nonce, PKCE); `intent=link` requires auth. |
| `GET /api/auth/google/link` | Authenticated shortcut to link a Google account with matching verified email. |
| `GET /api/auth/google/callback` | Validate state/ID token, create/sign in or link the account, then redirect. |
| `POST /api/auth/google/unlink` | Disconnect Google; blocked if it is the only sign-in method. |
| `POST /api/auth/forgot-password` | Issue a single-use reset token if the account exists (generic response; reports missing SMTP config). |
| `POST /api/auth/reset-password` | Set a new password with a valid unexpired reset token; revokes all sessions. |
| `POST /api/auth/verify-email` | Verify an email with a valid single-use token. |
| `POST /api/auth/resend-verification` | Resend a verification link (authenticated or by email; reports missing SMTP config). |
| `POST /api/auth/change-password` | Change password (current password required when set); Google-only users can set one. |
| `POST/DELETE /api/auth/avatar` | Upload or remove the signed-in user's profile image. |
| `GET /api/projects` / `POST /api/projects` | List or create draft projects (authenticated; owner-scoped). |
| `GET/PUT/DELETE /api/projects/{id}` | Project detail or deletion (cascades profile, assets, ads, versions). |
| `POST /api/uploads` | Multipart upload of `logo`, `product` or `other` images. |
| `POST /api/business/analyze-url` | Analyze a public website and create a profile + strategy. |
| `POST /api/business/create-profile` | Create a manual profile + strategy from business details/assets. |
| `PUT /api/business/update-profile` | Update profile fields and optionally refresh strategy. |
| `POST /api/business/{project_id}/strategy` | Generate/refresh the marketing strategy for a project. |
| `POST /api/ads/generate-copy` | Preview copy variations without generating images. |
| `POST /api/ads/generate` | Queue 1–5 ads (copy sync, images async, HTTP 202). Accepts `copy_override` with selected Copywriter text for a single ad. |
| `GET /api/ads/{ad_id}` | Ad detail and current status. |
| `PUT /api/ads/{ad_id}` | Apply edits/dimensions (recomposed locally, version snapshot first). |
| `POST /api/ads/{ad_id}/regenerate` | Regenerate the AI background (snapshot first, async). |
| `POST /api/ads/{ad_id}/save` | `{"saved": true\|false}` bookmark toggle. |
| `DELETE /api/ads/{ad_id}` | Delete an ad and its files/versions. |
| `GET /api/ads/{ad_id}/download?format=png\|jpg` | Download the composed ad at full resolution. |
| `GET /api/ads/{ad_id}/versions` | Version history, newest first. |
| `POST /api/ads/{ad_id}/versions/{version_id}/restore` | Restore a saved version. |
| `GET/PATCH /api/account` | Authenticated account profile, plan and usage settings. |
| `GET /api/favorites`, `GET /api/trash` | Owner-scoped favorites, trash and restore/permanent delete operations. |
| `GET /media/{path}` | Authenticated uploaded/generated media delivery with per-owner checks (401 unauthenticated, 404 unowned). |

Except for `/api/health`, `/api/auth/config` and the public auth flows/landing pages, all workspace
and media endpoints require a valid session cookie. Ownership is always derived from the server-side
session; frontend-provided `user_id`/`owner_id` values are ignored.

Ad statuses progress through `queued` → `generating_background` → `composing` → `completed`
(or `failed` with an error message). The frontend polls project/ad endpoints while any ad is
in progress. Generation attempts are stored in `GenerationHistory`. If the backend restarts
while an ad is active, startup recovery marks it `failed` with a retryable interruption message
and refreshes the project status; use **Try again** to create the visual from the preserved copy.
Because jobs currently run in the API process thread pool, deployment is single-instance; use
a shared queue before scaling the backend to multiple workers or instances.

### Error format

Backend errors use:

```json
{ "detail": { "code": "AI_NOT_CONFIGURED", "message": "…", "fields": [] } }
```

`fields` may contain validation details. Notable codes:

- `AI_NOT_CONFIGURED` (503) — missing or invalid server-side AI key/configuration.
- `RATE_LIMITED` / `LOGIN_RATE_LIMITED` (429) — website-analysis, auth or failed-login throttle reached.
- `UNAUTHENTICATED` (401) — missing/expired/revoked session.
- `INVALID_CREDENTIALS` (401) — generic sign-in error (never reveals whether the email exists).
- `EMAIL_IN_USE` / `USERNAME_IN_USE` (409) — duplicate registration fields.
- `GOOGLE_OAUTH_NOT_CONFIGURED` (503) — Google client credentials are missing.
- `SESSION_SECRET_MISSING` (503) — production OAuth state signing secret is not configured.
- `GOOGLE_EMAIL_UNVERIFIED`, `ACCOUNT_LINK_REQUIRED` — Google identity requirements/conflict protection.
- `EMAIL_NOT_CONFIGURED` (503) / missing-delivery warnings — SMTP is not configured; emails are not faked.
- `INVALID_OR_EXPIRED_TOKEN` (400) — single-use verification/reset token is invalid, used or expired.
- `NOT_FOUND` (404), `VALIDATION_ERROR` (422), `UPLOAD_*` — invalid requests/uploads.
- Fetch/SSRF errors for private networks, blocked robots paths, unreachable sites, etc. —
  surfaced in the UI with actionable hints.

Authentication, Google OAuth, SMTP, token-hashing, CSRF and ownership details are documented in
[`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md).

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

The backend suite covers health/config reporting, auth registration/login/logout/sessions,
Argon2id hashing, password policy, duplicate prevention, login throttling, CSRF/origin
protection, mocked Google OAuth create/login/link/unlink and PKCE/state/nonce checks, mocked
SMTP verification/reset token single-use/hash storage/expiry, avatar handling, ownership
isolation across projects/ads/assets/favorites/trash/media, and Alembic auth migrations.
Database schema/CRUD/relationships, upload validation, URL safety/SSRF rules, website extraction,
business analysis/strategy/copy agents with mocked AI responses, background ad jobs, generation
history records, startup recovery of interrupted jobs, retry after failure, Pillow
composition, version snapshots/restores, downloads, save toggles, ad updates and error paths are
also covered. No test touches the local/production database or external network.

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
- SQLite is intentionally retained for local development and production. Vercel hosts only the
  Next.js frontend; the FastAPI backend runs as one instance on a host with a persistent disk
  (Render/Railway/Fly/VPS) so the database and media survive redeploys. The database layer is
  isolated behind SQLAlchemy/Alembic (`backend/app/database/session.py`) so a future move to
  managed PostgreSQL/Supabase, durable object storage and a background job queue does not require
  route or service rewrites. See [`docs/DATABASE.md`](docs/DATABASE.md) for deployment, backup
  and future migration details.
- Live Google OAuth and live SMTP email delivery require you to configure real Google Cloud OAuth
  credentials and an SMTP provider. Until then, the UI disables Google buttons with a clear note
  and the API reports missing email configuration rather than pretending emails were sent.
- AI-generated backgrounds contain no baked-in text or logos; final text, logo and product
  composition is done deterministically with Pillow for crisp output.
