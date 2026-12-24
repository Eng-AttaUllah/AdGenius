# Architecture

This document describes how AdGenius AI is put together and the invariants used by the
backend and frontend.

## 1. System overview

```
┌────────────────────────────────────────────────────────────────────┐
│ Browser — Next.js App Router (port 3000)                           │
│  /  /dashboard  /create  /projects  /projects/[id]                 │
│  /projects/[id]/generate  /projects/[id]/results                   │
│  /ads/[adId]/edit                                                  │
└───────────────┬────────────────────────────────────────────────────┘
                │ same-origin /api/* and /media/*
                ▼
┌────────────────────────────────────────────────────────────────────┐
│ Next.js Route Handler proxy (app/api & app/media, runtime BACKEND_URL)│
└───────────────┬────────────────────────────────────────────────────┘
                ▼
┌────────────────────────────────────────────────────────────────────┐
│ FastAPI (port 8000)                                                │
│  api/health · api/projects · api/uploads · api/business · api/ads  │
│  services/business_service · services/ad_service · services/jobs   │
│  agents/website_analyzer → business_analyzer → marketing_strategist│
│          → ad_copywriter → image_generator → image_composer        │
└───────────────┬─────────────────────────────┬──────────────────────┘
                ▼                             ▼
       SQLite (SQLAlchemy)            storage/ (media files)
       local: backend/database/       local: storage/{uploads,generated,projects}
       prod:  /var/data/adgenius.db   prod:  /var/data/storage
                                      └─ versions/vN.png snapshots
```

The frontend never talks to OpenAI directly and never receives the API key. All AI calls
are server-side in `backend/app/services/ai/`.

## 2. Data model

The schema is managed by Alembic (`backend/alembic/`) and currently uses SQLite with SQLAlchemy 2
(local file `backend/database/adgenius.db`; production file `/var/data/adgenius.db` on the
backend host's persistent disk). Database access is kept behind
`backend/app/database/session.py` (engine factory and backend detection) so a future
PostgreSQL/Supabase switch does not require route or service rewrites. See
[`DATABASE.md`](DATABASE.md) for configuration, migration and inspection commands.

- **User** — owner record for projects and brand kits (`users`), including Argon2id password hash
  (nullable for Google-only accounts), optional username, Google `sub` ID, auth provider, email
  verification/active flags, plan, avatar and timestamps.
- **AuthSession** — opaque session token SHA-256 hash, remember-me flag, expiry, revocation and
  last-seen timestamps (`auth_sessions`). **AuthToken** — single-use email verification/password
  reset token hashes, type, expiry and consumption time (`auth_tokens`).
- **BrandKit** — reusable brand colors, fonts, logo path and description owned by a user.
- **Project** — one business workspace owned by a user. Sources: `manual`, `url`, or `draft`. Tracks a display
  status derived from whether a profile and ads exist. Deleting a project cascades to its
  profile, assets, ads, versions, generation history and generated files.
- **BusinessProfile** — structured, evidence-based facts: name, category, description,
  products, services, target audience, brand colors, USPs, tone, marketing opportunities,
  suggested strategy, brand identity (tagline/positioning/website/social/contact), logo path,
  and the analysis source/notes.
- **UploadedAsset** — logo/product/other images uploaded ahead of profile creation or attached
  to a brand kit/project, owned directly or through an owned project/brand kit. Images are
  validated by content type, magic bytes and dimensions; only file paths are stored in the database.
- **Ad** — an advertisement variation linked to its project and business profile. Stores
  campaign request settings (`ad_type`, `platform`, dimensions, `visual_style`, objective,
  audience, language), generated copy as JSON, render settings, status/error, media paths/URLs,
  `is_saved`, and timestamps.
- **AdVersion** — immutable append-only snapshot of an ad's copy, settings and media paths.
  Each row has a monotonically increasing `version_number` per ad.
- **GenerationHistory** — generation attempts with type, status, error message and
  start/completion timestamps, linked to a project and optional advertisement.

## 3. AI agents

All agents receive the configured `TextProvider` or `ImageProvider` created by
`services/ai/factory.py`. Missing/invalid keys raise typed errors that the API maps to
`AI_NOT_CONFIGURED` (503); no fake results are substituted.

### 3.1 Website Analyzer
- Runs before the AI text calls for URL-based profiles.
- URL validation rejects non-HTTP(S) schemes, private/loopback/link-local/metadata IP ranges
  and resolves hostnames before connecting (SSRF protection in `utils/url_safety.py`).
- Respects `robots.txt`, caps redirects/time/bytes/pages, and rate-limits requests per client.
- Extracts main readable text with BeautifulSoup; favicon/og:image/logo candidates and CSS
  colors are collected as signals.
- Optional Playwright fallback renders JS-heavy pages when HTTP extraction is too sparse
  (`PLAYWRIGHT_ENABLED`). Failures fall back gracefully.

### 3.2 Business Understanding (Business Analyzer)
- Input: extracted website content and/or owner-supplied details.
- Prompt rules forbid inventing offers, awards, reviews, numbers, prices, certifications or
  contact details. Unknown fields come back empty.
- Returns a structured profile validated by Pydantic. Profile images/assets (logo candidates)
  are kept separate so owners can review and replace them.

### 3.3 Marketing Strategist
- Input: business profile + category playbook selection.
- Produces target audience, main message, visual direction, headline direction, CTA
  recommendation, recommended ad types and rationale.
- Category playbooks tailor direction (restaurant/food, e-commerce, education, real estate,
  software/SaaS, other) while keeping claims evidence-based.

### 3.4 Ad Copywriter
- Input: profile, strategy, campaign settings, count of variations.
- Generates distinct angles (benefit-led, audience-led, brand-led, product-led,
  occasion-led) respecting language and length caps (headline ≤70, secondary ≤90,
  description ≤220, tagline ≤60, CTA ≤30, caption ≤300 chars, hashtags normalized).
- The copywriter runs synchronously during `POST /api/ads/generate`; the resulting variations
  become queued ad rows. If the request includes a validated `copy_override` (from the standalone
  Copywriter page), the copywriter model is skipped and that single selected option is persisted
  verbatim for one ad.

### 3.5 Image Generator
Two-stage design keeps text crisp and respects real assets:
1. **AI background** — the image provider generates a text-free background guided by visual
   style, layout, audience and business context. When reference uploads are present (logo,
   product, other), they are passed as style/reference inputs. The prompt explicitly forbids
   rendered text, watermarks or logos so composition stays deterministic.
2. **Pillow composition** (`services/image_composer.py`) — resizes/crops the background to
   exact output dimensions, loads fonts via RAQM when available, and draws layout-specific
   overlays, headline, secondary line, description, tagline, CTA pill, logo at configured
   placement/scale and product image at configured placement.

Background generation executes in a background task:
`queued` → `generating_background` → `composing` → `completed` | `failed`.
Each attempt is durably recorded in `GenerationHistory`. On backend startup, any
advertisement left in an active generation status by a previous process is marked
`failed` with an interruption message, unfinished history rows are closed, and the
affected project status is refreshed. Because the copy and settings remain stored on
the ad, the UI's **Try again** action queues a fresh regeneration without losing them.
This in-process thread-pool model is single-instance; a multi-instance deployment
should replace it with a shared durable queue.
The source background is stored separately from the composed output so editor recomposition,
size changes, solid/gradient backgrounds and regenerations never lose the original art.

## 4. Advertisement lifecycle

### Generation (`POST /api/ads/generate`)
1. Validate project/profile, campaign fields, dimensions and variation count (1–5). A request
   with `copy_override` must request exactly one variation and include a headline + CTA.
2. Call copywriter synchronously unless `copy_override` is supplied; persist one `queued` Ad per
   variation, preserving all selected copy fields (including caption and hashtags).
3. Queue background jobs that generate each background and compose the final image.
4. Return HTTP 202 with the queued ads. The UI polls the project and ad endpoints until all
   ads finish; failures show a retry/error state.

### Editing (`PUT /api/ads/{ad_id}`)
- Client sends only changed fields (diff-style).
- Validate text limits, dimensions (320–4096 px, ≤25M px), colors and allowed enum options.
- If design-affecting fields changed (copy, settings/dimensions, background mode/colors,
  layout, font, logo/product placement/scale):
  1. Snapshot current state and files into a new `AdVersion`.
  2. Recompose locally with Pillow using the stored background/solid/gradient; no AI call.
  3. Update media URLs (with cache-busting query) and return the updated ad.
- Save toggle and pure metadata changes do not create versions.

### Regeneration (`POST /api/ads/{ad_id}/regenerate`)
- Snapshot current state first.
- Mark ad as queued and asynchronously generate a new AI background, recompose with current
  settings, and append a new version after completion. Copy and style remain unchanged.

### Version restore (`POST /api/ads/{ad_id}/versions/{version_id}/restore`)
- Snapshot the current state as a new version, then copy the chosen version's fields/settings
  and media references back onto the ad. History is append-only; originals are preserved.

### Downloads and media
- `GET /api/ads/{ad_id}/download?format=png|jpg` serves the saved full-resolution composed
  image with an attachment filename. PNG preserves crisp typography; JPG is optimized for
  smaller uploads.
- `GET /media/{path}` authenticates the session cookie and verifies ownership (directly, through
  the user's avatar, an owned uploaded asset, or an owned project/brand kit ad/version) before
  serving uploaded and generated files from `STORAGE_DIR`. It is not a public static mount:
  unauthenticated requests return 401 and unowned/missing files return 404. Add `?v=<timestamp>`
  cache-busters whenever a file path is reused after recomposition.

## 4.1 Authentication and ownership

Authentication routes live in `backend/app/api/auth.py` and `backend/app/services/auth_service.py`;
details and Google Cloud/SMTP setup are in [`AUTHENTICATION.md`](AUTHENTICATION.md). Browser sessions
use an HttpOnly/SameSite-Lax opaque token cookie (`adgenius_session`) whose SHA-256 hash is stored in
`auth_sessions`. The Next.js proxy preserves all upstream `Set-Cookie` headers. `frontend/proxy.ts`
optimistically redirects protected pages without a cookie, while the FastAPI dependencies verify
every request and `AuthProvider` restores session state after refresh. All project/ad/business/upload/
account/favorite/trash/media routes derive ownership from the authenticated user and return 401/404
for unauthenticated or unowned resources. CSRF middleware rejects untrusted Origins/Referers and
cross-site unsafe requests. CORS and CSRF allow-lists use `FRONTEND_URL` plus Vercel's production,
deployment and branch hostnames; localhost origins are only added outside production.

## 5. Ad customization model

Editable via `PUT /api/ads/{ad_id}` (and loadable from version snapshots):

- **Copy:** `headline`, `secondary_headline`, `description`, `tagline`, `cta`, `caption`,
  `hashtags` (copy limits enforced per field; caption/hashtags are read-only in the editor).
- **Colors:** `background_color` (also used by solid/band modes), `background_color_2`
  (gradient endpoint), `text_color`, `accent_color` (≥ 3.5:1 contrast guidance in the UI).
- **Typography:** `font_family` (`sans`, `display`, `serif`), `font_scale` (0.6–1.6).
- **Background:** `background_mode` (`image`, `solid`, `gradient`) and `overlay_opacity`
  (0–0.95) for the image scrim.
- **Logo:** `logo_position` (`top-left`, `top-right`, `top-center`, `bottom-left`,
  `bottom-right`, `none`) and `logo_scale` (0.4–2.0).
- **Product image:** `image_position` (`auto`, `left`, `right`, `none`).
- **Layout:** `centered`, `split_left`, `split_right`, `bottom_band`, `minimal`.
- **Size:** `width`, `height` (320–4096 px, total area ≤25,000,000 px).

Defaults are derived from the profile's brand colors and chosen visual style
(`services/ad_defaults.py`). Composition clamps unsafe values and maintains readable text
contrast.

## 6. Website safety

- Hostnames are resolved and every resolved IP is checked against private, loopback,
  link-local, multicast, reserved and cloud metadata ranges before each request; redirects
  are validated hop by hop.
- Non-HTTP(S) URLs and credentials in URLs are rejected.
- `robots.txt` disallow rules are honored; responses are size-capped, time-limited and
  content-type checked.
- Per-client rate limit for analysis requests (`WEBSITE_RATE_LIMIT_PER_MINUTE`).
- Upload validation rejects non-images, decompression bombs/oversized files, tiny images
  (<32 px) and too many files per request.

## 7. Frontend structure

- `components/app-shell.tsx` — session guard/loading redirect, desktop sidebar, mobile drawer and backend health indicator.
- `components/sidebar/use-health.ts` — bounded health check with an 8-second timeout, single in-flight request, visibility-aware polling and manual retry; connected state reflects API reachability separately from AI configuration.
- `components/auth/` — root `AuthProvider`, responsive auth shell, Google availability button, development-only local email outbox panel, auth error mapping and safe `next` handling.
- `lib/copy-handoff.ts` — session-scoped selected Copywriter copy handoff (keyed per project) consumed by Create Ads; cleared when used or when continuing without a selection.
- `frontend/proxy.ts` — Next.js 16 optimistic protected-route cookie guard (redirects unauthenticated users to `/login?next=...`; backend remains source of truth).
- `app/login`, `app/register`, `app/forgot-password`, `app/reset-password`, `app/verify-email` — public auth pages; `app/settings` — profile/avatar/name/username, read-only verified email, password, connected providers, sign out, plan/usage.
- `lib/constants.ts` — enum values, format presets, style/objective metadata mirrored from
  backend constants, palettes and UI options.
- `services/api.ts` — typed API wrappers, multipart helpers, `ApiError` and `errorHint()`
  for friendly recovery guidance (`AI_NOT_CONFIGURED`, `RATE_LIMITED`, network errors).
- Pages poll while jobs are in progress; results and editor refresh media with cache-busted
  URLs after apply/restore/regenerate.
- Shared controls live in `components/ui.tsx` (`Card`, `Button`, `Input`, `Field`, `Tabs`,
  `Modal`, `ColorField`, `TagInput`, etc.). `buttonClass` lives in `lib/styles.ts` so server
  components can use it.

## 8. Testing strategy

- `backend/tests/test_api.py` and companion tests use FastAPI `TestClient`, temporary SQLite
  and storage directories, and fake text/image providers that record calls. Background tasks
  complete synchronously under `TestClient`, making async pipeline tests deterministic.
- Tests assert both successful flows and guardrails (SSRF, uploads, missing AI config,
  versioning, dimensions, error envelopes).
- Frontend verification uses `tsc --noEmit` and `next build`; UI flows can be smoke-tested
  end-to-end against a local mock OpenAI-compatible endpoint (test infrastructure only, never
  shipped) and a headless browser.
