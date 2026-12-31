"""FastAPI application for PolicyCopilot Riau Verified Query Engine & SPBE Platform."""

from __future__ import annotations

import json
from functools import lru_cache
from typing import Any

import jwt
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jsonschema import Draft202012Validator, ValidationError as JsonSchemaValidationError

from backend.api_models import (
    AppendChatMessageRequest,
    CreateChatSessionRequest,
    CreateUserRequest,
    ExportBriefRequest,
    LoginRequest,
    UpdateSDCSettingsRequest,
)
from backend.auth import create_access_token, decode_access_token, hash_password, verify_password
from backend.brief_exporter import render_executive_brief_html, render_executive_brief_markdown
from backend.config import get_backend_config
from backend.db.repositories import PostgresRepository
from backend.dsl_models import FeedbackRequest, QueryDSL, QueryExecuteRequest
from backend.engine import PolicyQueryEngine
from backend.security import RateLimitMiddleware, SecurityHeadersMiddleware, SlidingWindowRateLimiter
from backend.validator import DSLValidationError

cfg = get_backend_config()
bearer_scheme = HTTPBearer(auto_error=False)
rate_limiter = SlidingWindowRateLimiter(
    rules={
        "/api/v1/auth/login": (10, 60),
        "/api/v1/query/execute": (30, 60),
    }
)

app = FastAPI(
    title="PolicyCopilot Riau — Verified Query Engine API",
    description=(
        "REST API statistik sektoral anti-halusinasi untuk Diskominfotik Provinsi Riau. "
        "Menjalankan Query DSL terverifikasi pada DuckDB read-only (OLAP) serta "
        "PostgreSQL 16 + pgvector (OLTP, Auth RBAC, Audit SPBE, Chat Sessions, dan Hybrid RAG)."
    ),
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(cfg.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware, limiter=rate_limiter)


@lru_cache(maxsize=1)
def get_engine() -> PolicyQueryEngine:
    return PolicyQueryEngine(get_backend_config())


def _require_postgres(engine: PolicyQueryEngine) -> PostgresRepository:
    if engine.repo is None:
        raise HTTPException(
            status_code=503,
            detail="Fitur ini memerlukan PostgreSQL + pgvector. Jalankan `docker compose up -d postgres` dan atur DATABASE_URL di .env.",
        )
    return engine.repo


def _require_jwt_secret(engine: PolicyQueryEngine) -> str:
    secret = engine.config.jwt_secret_key
    if not secret or len(secret) < 32 or secret.startswith("ganti_dengan_"):
        raise HTTPException(
            status_code=503,
            detail="JWT_SECRET_KEY belum dikonfigurasi dengan aman (minimal 32 karakter acak di .env).",
        )
    return secret


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any] | None:
    if credentials is None:
        return None
    secret = _require_jwt_secret(engine)
    try:
        payload = decode_access_token(credentials.credentials, secret, engine.config.jwt_algorithm)
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Token autentikasi tidak valid atau kedaluwarsa.") from exc
    return {
        "id": payload.get("sub"),
        "email": payload.get("email"),
        "role": payload.get("role"),
        "opd_name": payload.get("opd_name"),
    }


def require_user(user: dict[str, Any] | None = Depends(get_optional_user)) -> dict[str, Any]:
    if user is None:
        raise HTTPException(status_code=401, detail="Autentikasi diperlukan (Bearer JWT).")
    return user


def require_admin(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Akses khusus administrator Diskominfotik.")
    return user


# ------------------------------------------------------------------
# System
# ------------------------------------------------------------------
@app.get("/health", tags=["system"])
def health_check(engine: PolicyQueryEngine = Depends(get_engine)) -> dict[str, Any]:
    local_cfg = engine.config
    return {
        "status": "ok",
        "service": "policycopilot-riau-backend",
        "olap_duckdb_ready": local_cfg.duckdb_path.exists(),
        "catalog_ready": local_cfg.catalog_path.exists(),
        "oltp_backend": "postgres_pgvector" if engine.repo is not None else "sqlite_fallback",
        "min_sample_threshold": local_cfg.min_sample_threshold,
    }


# ------------------------------------------------------------------
# Auth & Users (RBAC)
# ------------------------------------------------------------------
@app.post("/api/v1/auth/login", tags=["auth"])
def login(req: LoginRequest, engine: PolicyQueryEngine = Depends(get_engine)) -> dict[str, Any]:
    repo = _require_postgres(engine)
    secret = _require_jwt_secret(engine)
    user = repo.get_user_by_email(req.email)
    if user is None or not user["is_active"] or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email atau password salah.")

    token = create_access_token(
        subject_user_id=user["id"],
        email=user["email"],
        role=user["role"],
        opd_name=user["opd_name"],
        secret_key=secret,
        algorithm=engine.config.jwt_algorithm,
        expire_minutes=engine.config.jwt_expire_minutes,
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "email": user["email"],
            "full_name": user["full_name"],
            "role": user["role"],
            "opd_name": user["opd_name"],
        },
    }


@app.get("/api/v1/auth/me", tags=["auth"])
def get_me(
    current_user: dict[str, Any] = Depends(require_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    db_user = repo.get_user_by_id(current_user["id"])
    if db_user is None or not db_user["is_active"]:
        raise HTTPException(status_code=401, detail="Akun tidak aktif atau tidak ditemukan.")
    return db_user


@app.post("/api/v1/admin/users", tags=["admin"])
def create_user(
    req: CreateUserRequest,
    _admin: dict[str, Any] = Depends(require_admin),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    if repo.get_user_by_email(req.email) is not None:
        raise HTTPException(status_code=409, detail=f"Email '{req.email}' sudah terdaftar.")
    return repo.create_user(
        email=req.email,
        full_name=req.full_name,
        password_hash=hash_password(req.password),
        role=req.role,
        opd_name=req.opd_name,
    )


# ------------------------------------------------------------------
# Catalog
# ------------------------------------------------------------------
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


# ------------------------------------------------------------------
# Verified Query Engine (OLAP DuckDB + SDC Guardrail)
# ------------------------------------------------------------------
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
def execute_query(
    req: QueryExecuteRequest,
    user: dict[str, Any] | None = Depends(get_optional_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    try:
        return engine.execute(
            question=req.question,
            dsl=req.dsl,
            llm_provider=req.llm_provider,
            user_id=user["id"] if user else None,
            opd_name=user["opd_name"] if user else None,
        )
    except DSLValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.to_dict()) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


# ------------------------------------------------------------------
# Multi-Session Chat (PostgreSQL)
# ------------------------------------------------------------------
@app.post("/api/v1/chat/sessions", tags=["chat"])
def create_chat_session(
    req: CreateChatSessionRequest,
    user: dict[str, Any] = Depends(require_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    return repo.create_chat_session(user["id"], req.title)


@app.get("/api/v1/chat/sessions", tags=["chat"])
def list_chat_sessions(
    limit: int = Query(default=30, ge=1, le=100),
    user: dict[str, Any] = Depends(require_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    sessions = repo.list_chat_sessions(user["id"], limit=limit)
    return {"count": len(sessions), "sessions": sessions}


@app.get("/api/v1/chat/sessions/{session_id}/messages", tags=["chat"])
def get_chat_messages(
    session_id: str,
    user: dict[str, Any] = Depends(require_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    messages = repo.get_chat_messages(session_id, user["id"])
    if messages is None:
        raise HTTPException(status_code=404, detail="Sesi chat tidak ditemukan.")
    return {"session_id": session_id, "messages": messages}


@app.post("/api/v1/chat/sessions/{session_id}/messages", tags=["chat"])
def append_chat_message(
    session_id: str,
    req: AppendChatMessageRequest,
    user: dict[str, Any] = Depends(require_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    msg = repo.append_chat_message(
        session_id=session_id,
        user_id=user["id"],
        sender=req.sender,
        content=req.content,
        response_id=req.response_id,
    )
    if msg is None:
        raise HTTPException(status_code=404, detail="Sesi chat tidak ditemukan.")
    return msg


@app.delete("/api/v1/chat/sessions/{session_id}", tags=["chat"])
def delete_chat_session(
    session_id: str,
    user: dict[str, Any] = Depends(require_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    if not repo.delete_chat_session(session_id, user["id"]):
        raise HTTPException(status_code=404, detail="Sesi chat tidak ditemukan.")
    return {"deleted": True, "session_id": session_id}


# ------------------------------------------------------------------
# Audit Trail, Feedback & Admin Governance (SPBE)
# ------------------------------------------------------------------
@app.get("/api/v1/audit/logs", tags=["audit"])
def get_audit_logs(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    status: str | None = Query(default=None),
    user: dict[str, Any] | None = Depends(get_optional_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    if engine.repo is not None:
        # In Postgres mode non-admins only see their own logs if authenticated
        uid_filter = None if (user is None or user.get("role") == "admin") else user["id"]
        logs = engine.repo.list_logs(limit=limit, offset=offset, status=status, user_id=uid_filter)
    else:
        logs = engine.audit.list_logs(limit=limit, offset=offset)
    return {"count": len(logs), "logs": logs}


@app.post("/api/v1/audit/feedback", tags=["audit"])
def submit_feedback(
    req: FeedbackRequest,
    user: dict[str, Any] | None = Depends(get_optional_user),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    if engine.repo is not None:
        saved = engine.repo.add_feedback(
            req.response_id, req.rating, req.comment, user_id=user["id"] if user else None
        )
    else:
        saved = engine.audit.add_feedback(req.response_id, req.rating, req.comment)
    if not saved:
        raise HTTPException(status_code=404, detail=f"response_id '{req.response_id}' tidak ditemukan.")
    return {"saved": True, "response_id": req.response_id, "rating": req.rating}


@app.get("/api/v1/admin/audit/summary", tags=["admin"])
def get_admin_audit_summary(
    _admin: dict[str, Any] = Depends(require_admin),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    return repo.get_audit_summary()


@app.get("/api/v1/admin/registry", tags=["admin"])
def get_admin_dataset_registry(
    _admin: dict[str, Any] = Depends(require_admin),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    datasets = repo.list_dataset_registry()
    return {"count": len(datasets), "datasets": datasets}


@app.put("/api/v1/admin/settings/sdc", tags=["admin"])
def update_sdc_settings(
    req: UpdateSDCSettingsRequest,
    admin: dict[str, Any] = Depends(require_admin),
    engine: PolicyQueryEngine = Depends(get_engine),
) -> dict[str, Any]:
    repo = _require_postgres(engine)
    if req.low_sample_warning_threshold < req.min_sample_threshold:
        raise HTTPException(
            status_code=422,
            detail="low_sample_warning_threshold tidak boleh lebih kecil dari min_sample_threshold.",
        )
    repo.set_setting("min_sample_threshold", req.min_sample_threshold, updated_by=admin["id"])
    repo.set_setting("low_sample_warning_threshold", req.low_sample_warning_threshold, updated_by=admin["id"])
    return {
        "updated": True,
        "min_sample_threshold": req.min_sample_threshold,
        "low_sample_warning_threshold": req.low_sample_warning_threshold,
    }


# ------------------------------------------------------------------
# Deterministic Executive Brief Export (Markdown / Print-ready HTML)
# ------------------------------------------------------------------
@app.post("/api/v1/export/brief", tags=["export"])
def export_executive_brief(req: ExportBriefRequest) -> PlainTextResponse:
    local_cfg = get_backend_config()
    schema = json.loads(local_cfg.response_schema_path.read_text(encoding="utf-8"))
    try:
        Draft202012Validator(schema).validate(req.insight)
    except JsonSchemaValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail={"code": "INVALID_INSIGHT_PAYLOAD", "message": exc.message},
        ) from exc

    if req.insight.get("status") == "rejected_guardrail":
        raise HTTPException(
            status_code=422,
            detail={"code": "EXPORT_FORBIDDEN", "message": "Hasil yang ditolak guardrail tidak dapat diekspor sebagai Executive Brief."},
        )

    rid = str(req.insight["response_id"]).replace('"', "")
    if req.format == "markdown":
        content = render_executive_brief_markdown(req.insight)
        return PlainTextResponse(
            content=content,
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{rid}_executive_brief.md"'},
        )
    content = render_executive_brief_html(req.insight)
    return PlainTextResponse(
        content=content,
        media_type="text/html; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{rid}_executive_brief.html"'},
    )
