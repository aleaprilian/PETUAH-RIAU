"""Tests for security headers, rate limiting, Executive Brief export, and R20A4=3 codebook."""

from __future__ import annotations

import copy
import json
from pathlib import Path

from fastapi.testclient import TestClient

from backend.config import BackendConfig, get_backend_config
from backend.engine import PolicyQueryEngine
from backend.main import app, get_engine, rate_limiter

REPO_ROOT = Path(__file__).resolve().parent.parent


def _sqlite_engine(tmp_path: Path) -> PolicyQueryEngine:
    base = get_backend_config()
    cfg = BackendConfig(
        repo_root=base.repo_root,
        duckdb_path=base.duckdb_path,
        catalog_path=base.catalog_path,
        response_schema_path=base.response_schema_path,
        audit_db_path=tmp_path / "sec_audit.db",
        database_url=None,
        db_pool_min=1,
        db_pool_max=2,
        jwt_secret_key="s" * 40,
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
        min_sample_threshold=30,
        low_sample_warning_threshold=50,
        default_province_code="14",
        cors_origins=("http://localhost:3000",),
    )
    return PolicyQueryEngine(cfg)


def test_security_headers_attached(tmp_path: Path) -> None:
    rate_limiter.reset()
    engine = _sqlite_engine(tmp_path)
    app.dependency_overrides[get_engine] = lambda: engine
    try:
        client = TestClient(app)
        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.headers["X-Content-Type-Options"] == "nosniff"
        assert r_health.headers["X-Frame-Options"] == "DENY"
        assert "Referrer-Policy" in r_health.headers

        r_api = client.get("/api/v1/catalog")
        assert r_api.headers.get("Cache-Control") == "no-store"
    finally:
        app.dependency_overrides.clear()


def test_rate_limiter_blocks_login_burst(tmp_path: Path) -> None:
    rate_limiter.reset()
    engine = _sqlite_engine(tmp_path)
    app.dependency_overrides[get_engine] = lambda: engine
    try:
        client = TestClient(app)
        statuses = []
        for _ in range(11):
            resp = client.post(
                "/api/v1/auth/login",
                json={"email": "probe@example.com", "password": "wrong"},
            )
            statuses.append(resp.status_code)
        assert statuses[-1] == 429
    finally:
        rate_limiter.reset()
        app.dependency_overrides.clear()


def test_executive_brief_export_markdown_html_and_xss_escape() -> None:
    rate_limiter.reset()
    client = TestClient(app)
    mock = json.loads((REPO_ROOT / "samples" / "mock_insight_response.json").read_text(encoding="utf-8"))

    # Markdown export
    r_md = client.post("/api/v1/export/brief", json={"format": "markdown", "insight": mock})
    assert r_md.status_code == 200
    assert "Executive Brief" in r_md.text
    assert "Disupresi SDC" in r_md.text
    assert "attachment;" in r_md.headers.get("Content-Disposition", "")

    # HTML export escapes potential XSS in question/narrative
    xss_payload = copy.deepcopy(mock)
    xss_payload["question"] = "<script>alert('xss')</script> Pertanyaan uji"
    r_html = client.post("/api/v1/export/brief", json={"format": "html", "insight": xss_payload})
    assert r_html.status_code == 200
    assert "<script>" not in r_html.text
    assert "&lt;script&gt;" in r_html.text

    # Guardrail-rejected payloads cannot be exported
    bad = copy.deepcopy(mock)
    bad["status"] = "rejected_guardrail"
    r_bad = client.post("/api/v1/export/brief", json={"format": "html", "insight": bad})
    assert r_bad.status_code == 422


def test_mock_query_dsl_uses_correct_sakernas_r20a4_code() -> None:
    mock_dsl = json.loads((REPO_ROOT / "samples" / "mock_query_dsl.json").read_text(encoding="utf-8"))
    rules = mock_dsl["metric"]["numerator_condition"]["rules"]
    r20a4_rule = next(r for r in rules if r["field"] == "R20A4")
    # BPS Sakernas Agustus 2024 uses alternating coding: 3 = Ya, 4 = Tidak for R20A4
    assert r20a4_rule["value"] == 3
