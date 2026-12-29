"""Versioned SQL migration runner for PostgreSQL + pgvector.

Usage:
    python -m backend.db.migrate
"""

from __future__ import annotations

import hashlib
from pathlib import Path

import psycopg

from backend.config import get_backend_config

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"


def _checksum(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def run_migrations(database_url: str, migrations_dir: Path = MIGRATIONS_DIR) -> list[str]:
    """Apply pending *.sql migrations in lexical order and record checksums."""
    sql_files = sorted(migrations_dir.glob("*.sql"))
    if not sql_files:
        return []

    applied_now: list[str] = []
    with psycopg.connect(database_url, autocommit=False) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version TEXT PRIMARY KEY,
                    checksum TEXT NOT NULL,
                    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )
                """
            )
            conn.commit()

            cur.execute("SELECT version, checksum FROM schema_migrations")
            existing = {row[0]: row[1] for row in cur.fetchall()}

            for path in sql_files:
                version = path.name
                sql_text = path.read_text(encoding="utf-8")
                digest = _checksum(sql_text)

                if version in existing:
                    if existing[version] != digest:
                        raise RuntimeError(
                            f"Checksum migrasi '{version}' berubah setelah pernah diterapkan! "
                            "Buat file migrasi baru alih-alih mengubah migrasi lama."
                        )
                    continue

                cur.execute(sql_text)
                cur.execute(
                    "INSERT INTO schema_migrations (version, checksum) VALUES (%s, %s)",
                    (version, digest),
                )
                conn.commit()
                applied_now.append(version)

    return applied_now


def main() -> None:
    cfg = get_backend_config()
    if not cfg.database_url:
        raise RuntimeError(
            "DATABASE_URL belum diatur. Isi DATABASE_URL di .env mengarah ke PostgreSQL + pgvector."
        )
    applied = run_migrations(cfg.database_url)
    if applied:
        print(f"[MIGRATE] Migrasi berhasil diterapkan: {', '.join(applied)}")
    else:
        print("[MIGRATE] Database sudah mutakhir (tidak ada migrasi baru).")


if __name__ == "__main__":
    main()
