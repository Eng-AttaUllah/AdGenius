"""Safe SQLite backup helpers.

Uses SQLite's online backup API so WAL-mode databases are copied consistently
and an existing production file is never overwritten.
"""

from __future__ import annotations

import logging
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from app.config import get_settings

logger = logging.getLogger(__name__)


class DatabaseBackupError(RuntimeError):
    """Raised when a SQLite backup cannot be created or verified."""


def _unique_backup_path(source: Path, backup_dir: Path) -> Path:
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    suffix = source.suffix or ".db"
    base_name = f"{source.stem}-{timestamp}"
    candidate = backup_dir / f"{base_name}{suffix}"
    counter = 1
    while candidate.exists():
        candidate = backup_dir / f"{base_name}-{counter}{suffix}"
        counter += 1
    return candidate


def backup_sqlite_database(source_path: Path, backup_dir: Path) -> Path:
    """Create an integrity-checked SQLite backup without touching the source."""
    source = Path(source_path).expanduser()
    if not source.exists():
        raise DatabaseBackupError(f"SQLite database does not exist: {source}")
    if not source.is_file():
        raise DatabaseBackupError(f"SQLite database path is not a file: {source}")

    target_dir = Path(backup_dir).expanduser()
    target_dir.mkdir(parents=True, exist_ok=True)
    destination = _unique_backup_path(source, target_dir)

    source_connection: sqlite3.Connection | None = None
    destination_connection: sqlite3.Connection | None = None
    try:
        source_connection = sqlite3.connect(str(source), timeout=30)
        destination_connection = sqlite3.connect(str(destination), timeout=30)
        source_connection.backup(destination_connection)
        result = destination_connection.execute("PRAGMA integrity_check").fetchone()
        if not result or result[0] != "ok":
            detail = result[0] if result else "no result"
            raise DatabaseBackupError(
                f"SQLite backup integrity check failed for {destination}: {detail}"
            )
    except DatabaseBackupError:
        raise
    except sqlite3.Error as exc:
        raise DatabaseBackupError(
            f"SQLite backup failed for {source}: {exc}"
        ) from exc
    finally:
        if destination_connection is not None:
            destination_connection.close()
        if source_connection is not None:
            source_connection.close()

    logger.info("Created SQLite backup: %s", destination)
    return destination


def backup_configured_database() -> Path:
    """Back up the database currently selected by application settings."""
    settings = get_settings()
    source = settings.database_file_path
    backup_dir = settings.database_backup_path
    if source is None or backup_dir is None:
        raise DatabaseBackupError(
            "DATABASE_URL must be a file-backed SQLite URL to create a backup."
        )
    return backup_sqlite_database(source, backup_dir)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    print(backup_configured_database())
