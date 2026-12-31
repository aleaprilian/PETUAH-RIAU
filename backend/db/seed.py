"""Seed dataset_registry from catalog.json and optionally create initial admin user.

Usage:
    python -m backend.db.seed
"""

from __future__ import annotations

import getpass
import os

from backend.auth import hash_password
from backend.catalog_loader import SemanticCatalog
from backend.config import get_backend_config
from backend.db.migrate import run_migrations
from backend.db.pool import create_pool
from backend.db.repositories import PostgresRepository


def main() -> None:
    cfg = get_backend_config()
    if not cfg.database_url:
        raise RuntimeError("DATABASE_URL belum diatur pada .env.")

    run_migrations(cfg.database_url)
    pool = create_pool(cfg.database_url, min_size=1, max_size=4)
    try:
        repo = PostgresRepository(pool)
        catalog = SemanticCatalog.from_file(cfg.catalog_path)
        n_ds = repo.sync_dataset_registry(catalog)
        print(f"[SEED] {n_ds} dataset berhasil disinkronkan ke dataset_registry.")

        admin_email = os.getenv("SEED_ADMIN_EMAIL", "admin@diskominfotik.riau.go.id").strip().lower()
        admin_name = os.getenv("SEED_ADMIN_NAME", "Admin Diskominfotik Riau").strip()
        existing = repo.get_user_by_email(admin_email)
        if existing:
            print(f"[SEED] Akun admin '{admin_email}' sudah ada (dilewati).")
            return

        admin_pw = os.getenv("SEED_ADMIN_PASSWORD", "").strip()
        if not admin_pw:
            admin_pw = getpass.getpass(f"Masukkan password untuk admin '{admin_email}': ").strip()
        if len(admin_pw) < 8:
            raise ValueError("Password admin minimal 8 karakter.")

        repo.create_user(
            email=admin_email,
            full_name=admin_name,
            password_hash=hash_password(admin_pw),
            role="admin",
            opd_name="Diskominfotik Provinsi Riau",
        )
        print(f"[SEED] Akun admin '{admin_email}' berhasil dibuat.")
    finally:
        pool.close()


if __name__ == "__main__":
    main()
