"""FastAPI application for PolicyCopilot Riau Verified Query Engine."""

from __future__ import annotations

from functools import lru_cache
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from backend.config import get_backend_config
from backend.dsl_models import FeedbackRequest, QueryDSL, QueryExecuteRequest
from backend.engine import PolicyQueryEngine
from backend.validator import DSLValidationError

cfg = get_backend_config()

app = FastAPI(
    title="PolicyCopilot Riau — Verified Query Engine API",
    description=(
        "REST API statistik sektoral anti-halusinasi untuk Diskominfotik Provinsi Riau. "
        "Menjalankan Query DSL terverifikasi pada DuckDB read-only dengan bobot penimbang "
        "resmi BPS, proteksi SDC, sitasi variabel, dan audit trail SPBE."
    ),
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(cfg.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def get_engine() -> PolicyQueryEngine:
    return PolicyQueryEngine(get_backend_config())


@app.get("/health", tags=["system"])
def health_check() -> dict[str, Any]:
    local_cfg = get_backend_config()
    return {
        "status": "ok",
        "service": "policycopilot-riau-backend",
        "duckdb_ready": local_cfg.duckdb_path.exists(),
        "catalog_ready": local_cfg.catalog_path.exists(),
        "min_sample_threshold": local_cfg.min_sample_threshold,
    }


@app.get("/api/v1/catalog", tags=["catalog"])
def get_catalog_summary(engine: PolicyQueryEngine = Depends(get_engine)) -> dict[str, Any]:
    cat = engine.catalog
    return {
        "catalog_version": cat.catalog_version,
        "province_code": cat.province_code,
        "province_name": cat.province_name,
        "privacy_policy": cat.privacy_policy,
        "regions": [{"kode_wilayah": k, "nama_kab": v} for k, v in sorted(cat.regions.items())],
        "datasets": [
            {
                "id": ds.id,
                "survey_family": ds.survey_family,
                "period": ds.period,
                "title": ds.title,
                "unit_of_analysis": ds.unit_of_analysis,
                "row_count": ds.row_count,
                "column_count": ds.column_count,
                "default_weight": ds.default_weight,
                "available_weights": list(ds.available_weights),
                "description": ds.description,
            }
            for ds in cat.datasets.values()
        ],
    }


@app.get("/api/v1/catalog/{dataset_id}/variables", tags=["catalog"])
def list_dataset_variables(
    dataset_id: str,
    q: str | None = Query(default=None, max_length=100),
    role: str | None = Query(default=None),
    include_restricted: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=500),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    ds = engine.catalog.get_dataset(dataset_id)
    if ds is None:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_id}' tidak ditemukan.")

    needle = q.strip().lower() if q else None
    items: list[dict[str, Any]] = []
    for col in ds.columns.values():
        if col.is_restricted and not include_restricted:
            continue
        if role and col.role != role:
            continue
        if needle and needle not in col.name.lower() and needle not in col.label.lower():
            continue
        items.append(
            {
                "name": col.name,
                "label": col.label,
                "data_type": col.data_type,
                "role": col.role,
                "is_restricted": col.is_restricted,
                "source_document": col.source_document,
                "value_labels": col.value_labels,
                "null_rate": col.null_rate,
            }
        )
    return {
        "dataset_id": ds.id,
        "total_matched": len(items),
        "variables": items[:limit],
    }


@app.post("/api/v1/query/validate", tags=["query"])
def validate_query(dsl: QueryDSL, engine: PolicyQueryEngine = Depends(get_engine)) -> dict[str, Any]:
    try:
        compiled, notes = engine.validate_and_compile(dsl)
    except DSLValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.to_dict()) from exc

    return {
        "valid": True,
        "datasets_used": compiled.datasets_used,
        "weight_columns": compiled.weight_columns,
        "unit": compiled.unit,
        "compiled_sql": compiled.sql,
        "param_count": len(compiled.params),
        "guardrail_notes": notes,
    }


@app.post("/api/v1/query/execute", tags=["query"])
def execute_query(req: QueryExecuteRequest, engine: PolicyQueryEngine = Depends(get_engine)) -> dict[str, Any]:
    try:
        return engine.execute(
            question=req.question,
            dsl=req.dsl,
            llm_provider=req.llm_provider,
        )
    except DSLValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.to_dict()) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/v1/audit/logs", tags=["audit"])
def get_audit_logs(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    logs = engine.audit.list_logs(limit=limit, offset=offset)
    return {"count": len(logs), "logs": logs}


@app.post("/api/v1/audit/feedback", tags=["audit"])
def submit_feedback(req: FeedbackRequest, engine: PolicyQueryEngine = Depends(get_engine)) -> dict[str, Any]:
    saved = engine.audit.add_feedback(req.response_id, req.rating, req.comment)
    if not saved:
        raise HTTPException(status_code=404, detail=f"response_id '{req.response_id}' tidak ditemukan.")
    return {"saved": True, "response_id": req.response_id, "rating": req.rating}
