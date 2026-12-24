# Authentication and account security

AdGenius AI uses first-party password authentication with email or username sign-in, optional
Google OAuth 2.0 / OpenID Connect, and database-backed sessions. All workspace data is isolated to
the signed-in account.

> **Live validation status:** the backend integration tests use a temporary SQLite database and
> mock Google token exchange/ID-token verification and mock SMTP delivery. Live Google sign-in
> only works after real Google Cloud OAuth credentials and redirect URIs are configured. Live
> verification/reset email only works after real SMTP settings are configured. The UI and API
> clearly report missing configuration; they never pretend these services are configured.

## 1. Configuration

Copy `.env.example` to `.env` and set values in the backend environment (or `backend/.env`).
Never commit real secrets or expose the Google client secret/SMTP password to the frontend.

### Required / core variables

| Variable | Example | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./database/adgenius.db` | Relative SQLite paths resolve from `backend/` locally. Production uses an absolute persistent path such as `sqlite:////var/data/adgenius.db`. |
| `FRONTEND_URL` | `http://localhost:3000` | Public frontend origin used for links, redirects, CORS and CSRF checks. Production: `https://adgenius-blond.vercel.app` (no trailing slash). |
| `BACKEND_URL` | `http://localhost:8000` | Runtime backend URL read by the Next.js proxy (`/api/*`, `/media/*`). Set in Vercel Production to the external persistent backend URL; leave unset on the backend host itself. |
| `SESSION_SECRET` | long random value | HMAC key for signed OAuth state cookies. Required when `ENVIRONMENT=production`. Generate with `python -c "import secrets; print(secrets.token_urlsafe(64))"`. |
| `GOOGLE_CLIENT_ID` | `...apps.googleusercontent.com` | Google OAuth Web client ID. Leave blank to disable Google buttons with a setup note. |
| `GOOGLE_CLIENT_SECRET` | `GOCSPX-...` | Backend-only Google OAuth secret. |
| `GOOGLE_REDIRECT_URI` | `http://localhost:3000/api/auth/google/callback` | Must exactly match an Authorized redirect URI in Google Cloud. Defaults to `${FRONTEND_URL}/api/auth/google/callback` when blank. |
| `SMTP_HOST` | `smtp.example.com` | Required (with `SMTP_FROM_EMAIL`) for email delivery. |
| `SMTP_PORT` | `587` | `465` with `SMTP_USE_SSL=true` for implicit TLS. |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | provider credentials | Optional for unauthenticated relays. Never commit. |
| `SMTP_FROM_EMAIL` | `no-reply@example.com` | Required (with `SMTP_HOST`) for email delivery. |
| `SMTP_FROM_NAME` | `AdGenius AI` | Friendly sender name. |
| `SMTP_USE_TLS` | `true` | STARTTLS when not using SSL. |
| `SMTP_USE_SSL` | `false` | Implicit SSL. |

Optional tuning variables (defaults shown in `.env.example`): `SESSION_COOKIE_NAME`,
`SESSION_COOKIE_SECURE`, `SESSION_TTL_HOURS=12`, `REMEMBER_ME_TTL_DAYS=30`,
`EMAIL_VERIFICATION_TTL_HOURS=24`, `PASSWORD_RESET_TTL_MINUTES=60`,
`OAUTH_STATE_TTL_MINUTES=10`, `AUTH_RATE_LIMIT_PER_MINUTE=60`, `LOGIN_FAILURE_LIMIT=5` and
`LOGIN_FAILURE_WINDOW_MINUTES=15`.

In production, `SESSION_SECRET` must be set; Google OAuth state signing returns
`SESSION_SECRET_MISSING` (503) rather than using an ephemeral development key. Session/state
cookies are automatically marked `Secure` in production and on HTTPS requests.

## 2. Google Cloud OAuth setup

1. Open the [Google Cloud Console](https://console.cloud.google.com/), select or create a project.
2. Configure **APIs & Services → OAuth consent screen** (External or Internal as appropriate):
   add the app name, support email and developer contact; add scopes `openid`, `email` and
   `profile` (Google may label these `userinfo.email` / `userinfo.profile`). Add test users if the
   app is in testing mode.
3. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID** and choose
   **Web application**.
4. Under **Authorized redirect URIs**, add the exact callback for each environment:
   - Local: `http://localhost:3000/api/auth/google/callback`
   - Production: `https://adgenius-blond.vercel.app/api/auth/google/callback`
   Also add the matching **Authorized JavaScript origins**:
   - Local: `http://localhost:3000`
   - Production: `https://adgenius-blond.vercel.app`
5. Copy the generated Client ID and Client secret into the backend environment:
   ```dotenv
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
   SESSION_SECRET=your-long-random-secret
   FRONTEND_URL=http://localhost:3000
   BACKEND_URL=http://localhost:8000
   ```
   For production, set these on the persistent backend host (Render/Railway/Fly/VPS), not only
   on Vercel:
   ```dotenv
   DATABASE_URL=sqlite:////var/data/adgenius.db
   STORAGE_DIR=/var/data/storage
   ENVIRONMENT=production
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_REDIRECT_URI=https://adgenius-blond.vercel.app/api/auth/google/callback
   FRONTEND_URL=https://adgenius-blond.vercel.app
   SESSION_SECRET=your-long-random-secret
   ```
   On the Vercel frontend project, set `BACKEND_URL=https://<your-persistent-backend-host>` and
   `FRONTEND_URL=https://adgenius-blond.vercel.app`. Do not hard-code either URL or any secret in
   `vercel.json`. Redeploy after changing environment variables.
6. Restart the backend after changing environment variables, then verify:
   ```bash
   curl http://127.0.0.1:8000/api/auth/config
   ```
   `google_oauth_configured` should be `true`. The login/register/Settings pages use this flag to
   enable the Google button. If it is `false`, the button stays disabled with a clear note.

The callback URL points to the public frontend `/api/auth/google/callback` Route Handler, which
proxies to the FastAPI backend and preserves all `Set-Cookie` headers. The frontend and backend
must share the public origin/path described by `FRONTEND_URL` and `GOOGLE_REDIRECT_URI`. Ensure the
registered URI matches character-for-character (scheme, host, port, path, no trailing slash).

### Google flow security

- Authorization code flow with a signed HMAC state cookie (`adgenius_oauth_state`, HttpOnly,
  SameSite=Lax, path `/api/auth/google`, short TTL).
- Random `state`, OIDC `nonce`, and PKCE `code_verifier`/`S256` challenge are stored server-side
  in the signed state cookie; only state/nonce/challenge are sent to Google.
- The ID token is verified with `google-auth` for signature, issuer, audience, expiry, nonce and
  `email_verified`. Missing/unverified email is rejected.
- Accounts are identified by Google `sub`. A Google login with an existing email account never
  silently merges accounts; the user is sent to sign in and explicitly link Google from Settings.
- Linking requires an authenticated session and a matching verified Google email.
- Google-only accounts can set a password from Settings, then safely unlink Google. Unlinking the
  only sign-in method is rejected with `LAST_AUTH_METHOD` (409).

## 3. Email / SMTP setup

Configure `SMTP_HOST`, `SMTP_FROM_EMAIL`, optional credentials and TLS/SSL variables. For a local
test SMTP server such as Mailpit/MailHog, use its host/port and leave credentials blank.

For local testing without any external SMTP server, set `EMAIL_OUTBOX_ENABLED=true` (and leave
SMTP unset). Verification and password-reset emails are written as JSON files under
`STORAGE_DIR/email_outbox` (override with `EMAIL_OUTBOX_DIR`), and the verify-email and
forgot-password pages show a **Local email outbox** panel with the newest message and clickable
local link. The backend endpoint `GET /api/auth/dev/email-outbox?email=...` only responds to
loopback/local requests, only when the outbox is enabled, and returns 404 otherwise. The outbox
is always disabled when `ENVIRONMENT=production` (or `VERCEL_ENV=production`); SMTP takes priority
when both are configured. Raw tokens appear only in the captured local message/panel—not in
application logs or database rows.

- Verification links expire after 24 hours by default (`EMAIL_VERIFICATION_TTL_HOURS`).
- Password reset links expire after 60 minutes by default (`PASSWORD_RESET_TTL_MINUTES`).
- Only SHA-256 hashes of session and email/reset tokens are stored in the database. Raw tokens are
  generated with a cryptographically secure RNG and returned only once (email or cookie).
- Tokens are single-use; issuing a new verification/reset token invalidates earlier unconsumed
  tokens of that type. Password reset revokes all active sessions.
- `POST /api/auth/forgot-password` always returns the same generic message for known and unknown
  emails. If neither SMTP nor the local development outbox is configured, the response includes
  `delivery_configured: false` and a warning, and the UI displays a missing-email-configuration
  notice. `resend-verification` behaves similarly. No email is reported as sent when it was not.
- Password hashes use Argon2id (`argon2-cffi`) and are never logged or returned by APIs.

## 4. Sessions, CSRF and route protection

- Login accepts **email + password** or **username + password**. The API field is `identifier`
  (`email` and `username` are accepted legacy aliases); inputs containing `@` are treated as
  emails, otherwise as usernames. Usernames are optional at signup, stored lowercase, unique, and
  matched case-insensitively. Unknown identifiers, wrong passwords and Google-only accounts all
  return the same generic `INVALID_CREDENTIALS` error. Password reset remains email-based.
- Login/register create an opaque random session token stored in a database table as SHA-256 hash.
  The browser receives only the raw token in an HttpOnly, SameSite=Lax cookie (`adgenius_session`;
  `Secure` in production/HTTPS). Remember-me lasts 30 days; otherwise 12 hours.
- Logout revokes the DB session and clears the cookie. Password reset revokes all sessions; password
  change revokes other sessions while keeping the current one.
- Unsafe `/api/*` requests are checked for trusted `Origin`/`Referer` (`FRONTEND_URL`, Vercel's
  production/deployment/branch hostnames, and local dev origins outside production; the same
  backend origin is also allowed). Cross-site `Sec-Fetch-Site` is rejected. SameSite Lax cookies
  add defense in depth.
- Next.js `frontend/proxy.ts` redirects protected pages to `/login?next=...` when the session cookie
  is absent. The client `AuthProvider` restores `/api/auth/me` after refresh, and the backend rejects
  expired/revoked/tampered sessions; API 401 events clear client auth state.
- Landing and auth pages (`/`, `/login`, `/register`, `/forgot-password`, `/reset-password`,
  `/verify-email`) stay public. Auth pages remain accessible with stale cookies to avoid loops.
- Login failures are throttled per IP/identifier and auth endpoints have a coarse per-IP rate limit.

## 5. Account data isolation and media

Every project, ad, brand kit, uploaded asset and generated media file is scoped to the
authenticated user directly or through an owned project/brand kit. The backend never reads
`user_id` or `owner_id` from frontend payloads; ownership always comes from the session.
Unauthorized access returns 404 (hiding existence) or 401 when unauthenticated. `/media/{path}` is
no longer a public static mount; it authenticates the cookie session and checks ownership on every
request. Legacy rows with `owner_id = NULL` are intentionally hidden from authenticated users.

## 6. Testing and migration

Automated backend tests use a temporary SQLite database and mocked Google/SMTP boundaries:

```bash
cd backend
.venv/bin/python -m pytest -q
```

Coverage includes registration/validation/duplicates, email-or-username login, Argon2id hash
storage, generic login errors, remember-me/session expiry/logout, throttling/rate limits, CSRF
origin checks, production secure cookies/missing secret, mocked email verification/reset delivery
and hashing/single-use, Google OAuth state/PKCE/nonce/ID-token validation and account
create/login/link/unlink, avatar ownership, cross-user project/ad/asset/media isolation, legacy
unowned rows, and additive Alembic migration upgrade/downgrade preserving existing records.

Apply the auth migration after pulling changes:

```bash
cd backend
.venv/bin/alembic upgrade head
```

The additive migration after `7d3fcd2b6b8a` preserves existing users, projects, assets and media
paths while adding `google_id`, `auth_provider`, `is_verified`, asset `owner_id`, session/token
tables and unique indexes. See [`DATABASE.md`](DATABASE.md).

## 7. Troubleshooting

- **Google button disabled / `GOOGLE_OAUTH_NOT_CONFIGURED`**: set both `GOOGLE_CLIENT_ID` and
  `GOOGLE_CLIENT_SECRET`, restart the backend, and check `/api/auth/config`.
- **`redirect_uri_mismatch` from Google**: the authorized redirect URI in Google Cloud must exactly
  equal `GOOGLE_REDIRECT_URI` (and the callback URL routed through the frontend proxy).
- **`google_state_invalid`**: state cookie expired/tampered or `SESSION_SECRET` changed between
  authorization and callback; start sign-in again.
- **`SESSION_SECRET_MISSING`**: set `SESSION_SECRET` in production.
- **`email_delivery_configured: false`**: set `SMTP_HOST` and `SMTP_FROM_EMAIL`; check warnings in
  forgot/resend responses and Settings.
- **`CSRF_ORIGIN_REJECTED` on login/register/settings**: set `FRONTEND_URL` to the exact public
  frontend origin and redeploy the backend. A production value of `http://localhost:3000` will
  reject the deployed origin. Verify with:
  ```bash
  curl -i -X POST https://adgenius-blond.vercel.app/api/auth/login \
    -H 'Origin: https://adgenius-blond.vercel.app' \
    -H 'Content-Type: application/json' \
    --data '{"identifier":"nobody@example.com","password":"WrongPassword123"}'
  ```
  The expected result is `401 INVALID_CREDENTIALS`, not `403 CSRF_ORIGIN_REJECTED`.
- **CORS preflight fails**: confirm the deployed origin appears in
  `access-control-allow-origin` for `GET /api/health` with that `Origin` header, and that
  `FRONTEND_URL` is set. Do not use wildcard origins with credentialed requests.
- **Cookies not sticking behind a proxy**: forward `Set-Cookie` headers (the Next.js proxy does this
  via `getSetCookie()`) and ensure HTTPS/secure cookie settings and trusted origins match.
- **`account_link_required`**: an email/password account already exists for that email. Sign in with
  the password, open Settings → Account settings & security, and connect Google using the same
  verified Google email.
