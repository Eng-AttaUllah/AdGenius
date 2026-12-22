# Database (SQLite + SQLAlchemy + Alembic)

AdGenius AI uses SQLite for local development and production, with SQLAlchemy 2 ORM and
portable column types so the database can be replaced by PostgreSQL (Supabase/Neon or another
provider) later.

## Current backend choice and future migration path

SQLite is intentionally retained for both local development and production. The database layer
is kept modular so switching later does not require rewrites of routes, services or models.

## Current deployment architecture

- **Frontend:** Next.js on Vercel (`https://adgenius-blond.vercel.app`). It exposes the
  same-origin `/api/*` and `/media/*` proxy and forwards requests to `BACKEND_URL`.
- **Backend:** FastAPI runs as a single instance on a host with a persistent disk
  (Render/Railway/Fly/VPS). The disk is mounted at `/var/data` and holds both the SQLite
  database and uploaded/generated media.
- **Database file in production:** `/var/data/adgenius.db`
- **Production DATABASE_URL:** `sqlite:////var/data/adgenius.db`
- **Production STORAGE_DIR:** `/var/data/storage`
- **Vercel backend service:** removed from `vercel.json`. Vercel Functions use ephemeral `/tmp`
  and must not be used for the SQLite backend.

The database boundary is kept modular so switching later does not require rewrites of routes,
services or models:

- `Settings.database_uri` resolves relative SQLite paths and normalizes future
  `postgres://` / `postgresql://` URLs to the explicit `postgresql+psycopg://` driver.
- `backend/app/database/session.py` exposes `create_database_engine()`, `database_backend()` and
  `is_sqlite_database()`. SQLite-only `connect_args`, `PRAGMA` setup and additive compatibility
  migrations are guarded by the backend name.
- Models and services use SQLAlchemy 2 and Alembic only; SQLite-specific compatibility logic is
  kept out of the API and service layers.

When PostgreSQL is needed later:

1. Create a managed PostgreSQL database (for example Supabase or Neon) and install `psycopg`
   (`pip install "psycopg[binary]"`).
2. Set `DATABASE_URL` to the provider URL (for example
   `postgresql+psycopg://user:password@host:5432/dbname?sslmode=require`) in the deployment
   environment.
3. Run `alembic upgrade head` against that database and validate auth/CRUD flows.
4. Add provider-specific pooling/SSL options in `create_database_engine()` if needed.

> **Vercel note:** Vercel Functions only provide ephemeral `/tmp` storage, which is wiped on
> cold starts and new deployments and is not shared between instances. Vercel now hosts the
> frontend only; the backend must run on a host with a persistent disk.

## Location and configuration

- **Default database file (local):** `backend/database/adgenius.db`
- **Default URL (local):** `sqlite:///./database/adgenius.db`
- **Production file:** `/var/data/adgenius.db`
- **Production URL:** `sqlite:////var/data/adgenius.db`
- **Environment variables:** `DATABASE_URL`, `DATABASE_ALLOW_CREATE`, `DATABASE_BACKUP_DIR`
  (see root `.env.example`)
- Relative SQLite URLs resolve from the `backend/` directory locally. The parent directory is
  created automatically; existing database files and records are never overwritten or deleted
  during initialization.
- In production, SQLite requires an absolute path outside `/tmp`. Missing databases fail startup
  unless `DATABASE_ALLOW_CREATE=true` is set temporarily for the one-time empty bootstrap.
- Engine and session setup lives in `backend/app/database/session.py`:
  - `engine` — SQLAlchemy engine created by `create_database_engine()` with `pool_pre_ping=True`
    and SQLite `PRAGMA foreign_keys=ON` when the backend is SQLite.
  - `SessionLocal` — session factory.
  - `get_db()` — FastAPI-compatible session dependency.
  - `init_db()` — validates production storage, creates missing local/bootstrap directories, and
    brings the schema to Alembic head without dropping data.
- Database tables store file **paths** (`rel_path`, `image_rel_path`, `logo_path`, etc.), never
  binary image data. Media files remain under `STORAGE_DIR` (default `storage/` locally,
  `/var/data/storage` in production).

## Backups

Before any schema change, back up the production database. `init_db()` automatically creates a
timestamped, integrity-checked SQLite backup before applying pending migrations to an existing
database. You can also run a backup manually:

```bash
cd backend
source .venv/bin/activate
python -m app.database.backup
```

Backups are written to `DATABASE_BACKUP_DIR` (default: `backups/` next to the database file).
The backup helper uses SQLite's online backup API, preserves WAL-mode consistency, verifies
`PRAGMA integrity_check`, and never overwrites existing database files or backups.

For the persistent production disk, also take periodic disk/provider snapshots if available.

## Initialize the database

The FastAPI lifespan calls `init_db()`. Fresh databases are created by running Alembic
migrations to `head`; existing databases are upgraded without deleting data.

Manual initialization (explicit migration):

```bash
cd backend
source .venv/bin/activate
alembic upgrade head
```

A fresh `backend/database/adgenius.db` file is created locally if it does not exist. In
production, first deployment must either restore an existing backup or explicitly set
`DATABASE_ALLOW_CREATE=true` for one deploy to bootstrap an empty database, then remove that
flag and redeploy.

## Migrations

Alembic configuration is in `backend/alembic.ini`; environment and model registration are in
`backend/alembic/env.py` (`target_metadata = app.database.Base.metadata`, importing all models).

```bash
cd backend
source .venv/bin/activate

# Apply all pending migrations
alembic upgrade head

# Show current revision
alembic current

# Autogenerate a migration after changing models
alembic revision --autogenerate -m "describe change"

# Verify there is no schema drift
alembic check

# Roll back one revision (development only)
alembic downgrade -1
```

SQLite migrations use Alembic batch mode (`render_as_batch=True`) so future column/constraint
changes remain compatible with SQLite's `ALTER TABLE` limitations. Migrations:

- `backend/alembic/versions/20261220_7d3fcd2b6b8a_initial_schema.py` — initial schema.
- `backend/alembic/versions/20261221_a1f3c9d2e4b5_add_authentication.py` — additive auth migration
  after `7d3fcd2b6b8a`: preserves existing users/projects/assets, adds `google_id`,
  `auth_provider`, `is_verified` to `users`; adds `uploaded_assets.owner_id`; creates
  `auth_sessions` and `auth_tokens` tables plus unique indexes.

## Tables and relationships

- `users` — account identity/profile fields (`display_name`, `plan` are retained for existing
  APIs and also exposed through the logical aliases `full_name` and `subscription_plan`).
  Auth additions: nullable `password_hash` (Google-only accounts), unique nullable `username`,
  unique nullable `google_id`, `auth_provider` (`email`, `google`, `both`), `is_verified`,
  `is_active`, `profile_image` (local `profiles/...` path or Google URL). Legacy rows default to
  `auth_provider='email'`, `is_verified=false`.
- `auth_sessions` — database-backed login sessions. Stores only SHA-256 `token_hash` (unique),
  `user_id`, `remember_me`, `expires_at`, `created_at`, `last_seen_at` and `revoked_at`.
- `auth_tokens` — single-use email verification and password-reset tokens. Stores only SHA-256
  `token_hash` (unique), `token_type` (`email_verification`/`password_reset`), `user_id`,
  `expires_at`, `created_at` and `consumed_at`.
- `projects` — owned by a user (`owner_id`); cascades to its business profile, assets,
  advertisements and generation history. Logical aliases: `user_id` (`owner_id`), `project_name`
  (`name`), `project_status` (`status`); `business_name`/`business_category`/`business_description`
  read the project's normalized business profile.
- `business_profiles` — one profile per project with JSON columns for structured data
  (`products`, `services`, target audience, colors, USPs, brand identity/strategy). Exposes
  `products_services` and `marketing_strategy` views over those fields.
- `ads` — advertisement records; `business_profile_id` links to the source profile and
  `project_id` to the project. Logical aliases map to existing fields (`advertisement_type`
  → `ad_type`, `image_path` → `image_rel_path`, `generation_status` → `status`,
  `is_favorite` → `is_saved`); copy fields (`headline`, `description`, `tagline`,
  `call_to_action`, `social_caption`) are views over the JSON `copy` column.
- `brand_kits` — per-user brand assets/colors/fonts, cascading to its uploaded assets.
- `uploaded_assets` — project/brand-kit files stored by path, with direct optional `owner_id`
  plus project/brand-kit ownership fallback; aliases `file_name`, `file_path`, `file_type`,
  `file_size`, `asset_category` map to the existing columns.
- `generation_history` — generation attempts linked to a project and optional advertisement.
- `ad_versions` and `feedback` — existing version history and feedback tables.

All foreign keys use `ON DELETE CASCADE` or `SET NULL` and SQLite enforces them with
`PRAGMA foreign_keys=ON` on every connection. Existing media files remain under `STORAGE_DIR` and
are served through the authenticated ownership-checked `/media/{path}` route.

## Inspect tables

Using the `sqlite3` CLI:

```bash
cd backend
sqlite3 database/adgenius.db ".tables"
sqlite3 database/adgenius.db ".schema users"
sqlite3 database/adgenius.db "SELECT id, display_name, plan FROM users;"
sqlite3 database/adgenius.db "SELECT version_num FROM alembic_version;"
```

Without the CLI:

```bash
cd backend
.venv/bin/python - <<'PY'
import sqlite3
db = sqlite3.connect("database/adgenius.db")
print([row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")])
print(db.execute("SELECT version_num FROM alembic_version").fetchall())
PY
```

## Database tests

`backend/tests/test_database.py` uses temporary SQLite files (never the development database)
to cover connection/pragmas, initialization, Alembic migration from scratch, CRUD, aliases,
relationships, foreign-key cascades and persistence after reopening the database.

```bash
cd backend
.venv/bin/python -m pytest -q tests/test_database.py
```
