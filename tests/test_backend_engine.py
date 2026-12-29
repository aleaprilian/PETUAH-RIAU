"""Tests for Backend Verified Query Engine, SDC guardrails, security rules, and FastAPI."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.config import BackendConfig, get_backend_config
from backend.dsl_models import QueryDSL
from backend.engine import PolicyQueryEngine
from backend.main import app, get_engine
from backend.validator import DSLValidationError

REPO_ROOT = Path(__file__).resolve().parent.parent


def _make_engine(tmp_path: Path) -> PolicyQueryEngine:
    base = get_backend_config()
    if not base.duckdb_path.exists():
        pytest.skip("DuckDB lokal belum dibangun; jalankan `python -m etl.run_etl`.")
    cfg = BackendConfig(
        repo_root=base.repo_root,
        duckdb_path=base.duckdb_path,
        catalog_path=base.catalog_path,
        response_schema_path=base.response_schema_path,
        audit_db_path=tmp_path / "test_audit.db",
        database_url=None,
        db_pool_min=1,
        db_pool_max=2,
        jwt_secret_key="t" * 40,
        jwt_algorithm="HS256",
        jwt_expire_minutes=60,
        min_sample_threshold=30,
        low_sample_warning_threshold=50,
        default_province_code="14",
        cors_origins=("http://localhost:3000",),
    )
    return PolicyQueryEngine(cfg)


def test_execute_mock_query_dsl_on_duckdb(tmp_path: Path) -> None:
    engine = _make_engine(tmp_path)
    dsl_raw = json.loads((REPO_ROOT / "samples" / "mock_query_dsl.json").read_text(encoding="utf-8"))
    dsl = QueryDSL.model_validate(dsl_raw)

    res = engine.execute(
        question="Bandingkan pekerja pengguna internet tanpa jaminan kesehatan di Pekanbaru dan Meranti",
        dsl=dsl,
    )
    assert res["status"] in ("verified", "partial_suppressed")
    assert res["audit_trail"]["zero_raw_data_exposed"] is True
    assert len(res["rows"]) == 2
    assert {r["kode_wilayah"] for r in res["rows"]} == {"1471", "1410"}
    assert {c["variable"] for c in res["citations"]}.issuperset({"R20A4", "R25A"})

    logs = engine.audit.list_logs()
    assert len(logs) == 1
    assert logs[0]["response_id"] == res["response_id"]


def test_weighted_mean_and_median_susenas_blok43(tmp_path: Path) -> None:
    engine = _make_engine(tmp_path)
    mean_dsl = QueryDSL.model_validate(
        {
            "intent": "compare_regions",
            "datasets": ["susenas_blok43_202403"],
            "metric": {"type": "weighted_mean", "target_field": "KAPITA", "label": "Rata-rata pengeluaran per kapita"},
            "group_by": ["KODE_WILAYAH"],
            "limit": 12,
        }
    )
    res_mean = engine.execute("Rata-rata pengeluaran per kapita per kab/kota Riau", mean_dsl)
    assert res_mean["status"] == "verified"
    assert len(res_mean["rows"]) == 12
    assert all(r["metric_value"] > 0 for r in res_mean["rows"])

    med_dsl = QueryDSL.model_validate(
        {
            "intent": "aggregate_query",
            "datasets": ["susenas_blok43_202403"],
            "metric": {"type": "weighted_median", "target_field": "KALORI_KAP", "label": "Median kalori per kapita"},
        }
    )
    res_med = engine.execute("Median konsumsi kalori per kapita Riau", med_dsl)
    assert res_med["status"] == "verified"
    assert len(res_med["rows"]) == 1
    assert 1000 < res_med["rows"][0]["metric_value"] < 4000


def test_cross_survey_compare_aggregated_by_region(tmp_path: Path) -> None:
    engine = _make_engine(tmp_path)
    dsl = QueryDSL.model_validate(
        {
            "intent": "cross_survey_compare",
            "datasets": ["sakernas_202408", "susenas_blok43_202403"],
            "metric": {"type": "cross_survey_indicators", "label": "Digitalisasi kerja vs Pengeluaran per kapita"},
            "cross_survey_spec": {
                "join_level": "KODE_WILAYAH",
                "indicators": [
                    {
                        "alias": "internet_work_pct",
                        "dataset": "sakernas_202408",
                        "metric": {
                            "type": "weighted_percentage",
                            "numerator_condition": {
                                "logic": "AND",
                                "rules": [{"field": "R20A4", "op": "eq", "value": 1}],
                            },
                        },
                        "filters": [{"field": "R10A", "op": "eq", "value": 1}],
                    },
                    {
                        "alias": "avg_kapita",
                        "dataset": "susenas_blok43_202403",
                        "metric": {"type": "weighted_mean", "target_field": "KAPITA"},
                    },
                ],
            },
            "limit": 12,
        }
    )
    res = engine.execute("Bandingkan pekerja digital vs pengeluaran per kapita Riau", dsl)
    assert res["status"] == "verified"
    assert len(res["rows"]) == 12
    assert res["data_summary"]["cross_survey_note"] is not None
    assert "internet_work_pct" in res["rows"][0]
    assert "avg_kapita" in res["rows"][0]


def test_guardrail_blocks_restricted_identifiers_and_cross_join(tmp_path: Path) -> None:
    engine = _make_engine(tmp_path)

    # 1. Restricted identifier in group_by
    with pytest.raises(DSLValidationError) as exc1:
        engine.validate_and_compile(
            QueryDSL.model_validate(
                {
                    "intent": "aggregate_query",
                    "datasets": ["sakernas_202408"],
                    "metric": {"type": "weighted_count"},
                    "group_by": ["URUTAN"],
                }
            )
        )
    assert exc1.value.code == "RESTRICTED_IDENTIFIER_FORBIDDEN"

    # 2. Restricted identifier in filter
    with pytest.raises(DSLValidationError) as exc2:
        engine.execute(
            "Tampilkan baris URUT 1",
            QueryDSL.model_validate(
                {
                    "intent": "aggregate_query",
                    "datasets": ["susenas_rt_202403"],
                    "metric": {"type": "weighted_count"},
                    "filters": [{"field": "URUT", "op": "eq", "value": 1}],
                }
            ),
        )
    assert exc2.value.code == "RESTRICTED_IDENTIFIER_FORBIDDEN"
    # Blocked query must still be logged in audit trail
    assert engine.audit.list_logs()[0]["status"] == "rejected_guardrail"

    # 3. Cross-survey row-level mixing forbidden
    with pytest.raises(DSLValidationError) as exc3:
        engine.validate_and_compile(
            QueryDSL.model_validate(
                {
                    "intent": "aggregate_query",
                    "datasets": ["sakernas_202408", "susenas_rt_202403"],
                    "metric": {"type": "weighted_count"},
                }
            )
        )
    assert exc3.value.code == "CROSS_SURVEY_ROW_JOIN_FORBIDDEN"

    # 4. Invalid weight column for dataset
    with pytest.raises(DSLValidationError) as exc4:
        engine.validate_and_compile(
            QueryDSL.model_validate(
                {
                    "intent": "aggregate_query",
                    "datasets": ["sakernas_202408"],
                    "metric": {"type": "weighted_count", "weight_column": "WERT"},
                }
            )
        )
    assert exc4.value.code == "INVALID_WEIGHT_COLUMN"


def test_sql_injection_blocked_by_schema_and_parameters(tmp_path: Path) -> None:
    engine = _make_engine(tmp_path)

    # Field-level SQL injection rejected by Pydantic regex
    with pytest.raises(Exception):
        QueryDSL.model_validate(
            {
                "intent": "aggregate_query",
                "datasets": ["sakernas_202408"],
                "metric": {"type": "weighted_count"},
                "filters": [{"field": "R10A; DROP TABLE sakernas_202408;--", "op": "eq", "value": 1}],
            }
        )

    # Value-level SQL injection on string column safely parameterized -> 0 rows, no crash
    res = engine.execute(
        "Uji injeksi nilai filter",
        QueryDSL.model_validate(
            {
                "intent": "aggregate_query",
                "datasets": ["sakernas_202408"],
                "metric": {"type": "weighted_count"},
                "filters": [{"field": "KODE_KAB", "op": "eq", "value": "71' OR '1'='1"}],
            }
        ),
    )
    assert res["rows"] == [] or res["rows"][0]["sample_count"] == 0


def test_sdc_suppresses_small_cells(tmp_path: Path) -> None:
    engine = _make_engine(tmp_path)
    # Very narrow age + regency slice guaranteed to have small cells when grouped by umur
    dsl = QueryDSL.model_validate(
        {
            "intent": "aggregate_query",
            "datasets": ["sakernas_202408"],
            "metric": {"type": "weighted_count"},
            "filters": [
                {"field": "KODE_KAB", "op": "eq", "value": "10"},
                {"field": "K10", "op": "between", "value": [80, 95]},
            ],
            "group_by": ["K10"],
            "min_sample_threshold": 30,
        }
    )
    res = engine.execute("Uji supresi sel kecil SDC", dsl)
    assert res["rows"]
    small_rows = [r for r in res["rows"] if r["sample_count"] < 30]
    assert small_rows, "Expected at least one small cell (<30) to test SDC suppression"
    for sr in small_rows:
        assert sr["suppressed"] is True
        assert sr["reliability_flag"] == "suppressed_sdc"
        assert sr["metric_value"] is None
    assert res["status"] == "partial_suppressed"


def test_fastapi_endpoints_end_to_end(tmp_path: Path) -> None:
    engine = _make_engine(tmp_path)
    app.dependency_overrides[get_engine] = lambda: engine
    try:
        client = TestClient(app)

        assert client.get("/health").status_code == 200

        cat = client.get("/api/v1/catalog")
        assert cat.status_code == 200
        assert len(cat.json()["regions"]) == 12

        vars_resp = client.get("/api/v1/catalog/sakernas_202408/variables?q=internet&limit=20")
        assert vars_resp.status_code == 200
        assert vars_resp.json()["total_matched"] > 0

        # Restricted columns excluded by default
        all_vars = client.get("/api/v1/catalog/sakernas_202408/variables?limit=500").json()["variables"]
        assert "URUTAN" not in {v["name"] for v in all_vars}

        mock_dsl = json.loads((REPO_ROOT / "samples" / "mock_query_dsl.json").read_text(encoding="utf-8"))
        val_resp = client.post("/api/v1/query/validate", json=mock_dsl)
        assert val_resp.status_code == 200
        assert val_resp.json()["valid"] is True

        exec_resp = client.post(
            "/api/v1/query/execute",
            json={"question": "Cek pekerja digital Pekanbaru vs Meranti", "dsl": mock_dsl},
        )
        assert exec_resp.status_code == 200
        rid = exec_resp.json()["response_id"]

        # Blocked query returns HTTP 422
        bad_dsl = dict(mock_dsl)
        bad_dsl["group_by"] = ["PSU"]
        assert client.post("/api/v1/query/validate", json=bad_dsl).status_code == 422

        # Audit log & feedback
        assert len(client.get("/api/v1/audit/logs").json()["logs"]) == 1
        fb = client.post("/api/v1/audit/feedback", json={"response_id": rid, "rating": "up", "comment": "Akurat"})
        assert fb.status_code == 200
    finally:
        app.dependency_overrides.clear()
