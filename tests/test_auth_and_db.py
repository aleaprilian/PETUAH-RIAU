"""Tests for Auth JWT/bcrypt, migration SQL hygiene, and optional live Postgres+pgvector checks."""

from __future__ import annotations

import os
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient

from backend.auth import create_access_token, decode_access_token, hash_password, verify_password
from backend.config import BackendConfig, get_backend_config
from backend.db.migrate import run_migrations
from backend.db.pool import create_pool
from backend.db.repositories import PostgresRepository
from backend.engine import PolicyQueryEngine
from backend.main import app, get_engine

MIGRATION_001 = Path(__file__).resolve().parent.parent / "backend" / "db" / "migrations" / "001_initial_pgvector.sql"


def test_bcrypt_and_jwt_roundtrip() -> None:
    pw = "DiskominfotikRiau#2026"
    hashed = hash_password(pw)
    assert hashed != pw
    assert verify_password(pw, hashed) is True
    assert verify_password("wrong-password", hashed) is False

    secret = "x" * 48
    token = create_access_token(
        subject_user_id="11111111-1111-1111-1111-111111111111",
        email="admin@diskominfotik.riau.go.id",
        role="admin",
        opd_name="Diskominfotik Provinsi Riau",
        secret_key=secret,
        expire_minutes=30,
    )
    decoded = decode_access_token(token, secret)
    assert decoded["role"] == "admin"
    assert decoded["opd_name"] == "Diskominfotik Provinsi Riau"

    with pytest.raises(jwt.PyJWTError):
        decode_access_token(token, "y" * 48)


def test_migration_sql_contains_expected_tables_and_pgvector_indexes() -> None:
    sql = MIGRATION_001.read_text(encoding="utf-8")
    for required in [
        "CREATE EXTENSION IF NOT EXISTS vector;",
        "CREATE TABLE IF NOT EXISTS users",
        "CREATE TABLE IF NOT EXISTS chat_sessions",
        "CREATE TABLE IF NOT EXISTS chat_messages",
        "CREATE TABLE IF NOT EXISTS audit_logs",
        "CREATE TABLE IF NOT EXISTS feedback",
        "CREATE TABLE IF NOT EXISTS dataset_registry",
        "CREATE TABLE IF NOT EXISTS app_settings",
        "CREATE TABLE IF NOT EXISTS document_chunks",
        "USING GIN (content_tsv)",
        "USING HNSW (embedding vector_cosine_ops)",
        "to_tsvector(\n            'simple'",
    ]:
        assert required in sql, f"Missing expected clause in migration: {required}"


def test_auth_and_admin_endpoints_reject_unauthenticated_requests(tmp_path: Path) -> None:
    base = get_backend_config()
    cfg = BackendConfig(
        repo_root=base.repo_root,
        duckdb_path=base.duckdb_path,
        catalog_path=base.catalog_path,
        response_schema_path=base.response_schema_path,
        audit_db_path=tmp_path / "audit.db",
        database_url=None,
        db_pool_min=1,
        db_pool_max=2,
        jwt_secret_key="a" * 40,
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
        min_sample_threshold=30,
        low_sample_warning_threshold=50,
        default_province_code="14",
        cors_origins=("http://localhost:3000",),
    )
    engine = PolicyQueryEngine(cfg)
    app.dependency_overrides[get_engine] = lambda: engine
    try:
        client = TestClient(app)
        assert client.get("/health").json()["oltp_backend"] == "sqlite_fallback"
        assert client.get("/api/v1/chat/sessions").status_code == 401
        assert client.get("/api/v1/admin/audit/summary").status_code == 401
    finally:
        app.dependency_overrides.clear()


def test_live_postgres_pgvector_integration_if_configured() -> None:
    db_url = os.getenv("TEST_DATABASE_URL", "").strip()
    if not db_url:
        pytest.skip("TEST_DATABASE_URL tidak diset; lewati uji live PostgreSQL + pgvector.")

    run_migrations(db_url)
    pool = create_pool(db_url, min_size=1, max_size=2)
    try:
        repo = PostgresRepository(pool)
        # Hybrid RAG smoke test with 768-dim embedding
        vec = [0.01] * 768
        chunk_id = repo.insert_document_chunk(
            dataset_id=None,
            source_document="TEST_DOC.pdf",
            variable_code="R20A4",
            content="Penggunaan internet di pekerjaan utama selama sebulan terakhir.",
            embedding=vec,
        )
        hits = repo.hybrid_search_chunks(query_text="internet pekerjaan", query_embedding=vec, top_k=3)
        assert any(h["id"] == chunk_id for h in hits)
    finally:
        pool.close()
