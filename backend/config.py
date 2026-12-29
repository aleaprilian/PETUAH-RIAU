"""Backend configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(REPO_ROOT / ".env")


def _resolve_path(env_key: str, default: str) -> Path:
    raw = os.getenv(env_key, default)
    p = Path(raw)
    return p if p.is_absolute() else (REPO_ROOT / p).resolve()


def _resolve_sqlite_path(url_or_path: str) -> Path:
    raw = url_or_path.strip()
    if raw.startswith("sqlite:///"):
        raw = raw[len("sqlite:///") :]
    p = Path(raw)
    return p if p.is_absolute() else (REPO_ROOT / p).resolve()


@dataclass(frozen=True)
class BackendConfig:
    repo_root: Path
    duckdb_path: Path
    catalog_path: Path
    response_schema_path: Path
    audit_db_path: Path
    min_sample_threshold: int
    low_sample_warning_threshold: int
    default_province_code: str
    cors_origins: tuple[str, ...]


def get_backend_config() -> BackendConfig:
    min_n = int(os.getenv("MIN_SAMPLE_THRESHOLD", "30"))
    warn_n = max(min_n + 20, int(os.getenv("LOW_SAMPLE_WARNING_THRESHOLD", "50")))
    cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:3000")
    origins = tuple(o.strip() for o in cors_raw.split(",") if o.strip())
    return BackendConfig(
        repo_root=REPO_ROOT,
        duckdb_path=_resolve_path("DUCKDB_PATH", "./data/processed/policy_copilot.duckdb"),
        catalog_path=_resolve_path("CATALOG_PATH", "./contracts/catalog.json"),
        response_schema_path=REPO_ROOT / "contracts" / "insight_response.schema.json",
        audit_db_path=_resolve_sqlite_path(os.getenv("AUDIT_DB_URL", "sqlite:///./data/audit_log.db")),
        min_sample_threshold=min_n,
        low_sample_warning_threshold=warn_n,
        default_province_code=os.getenv("DEFAULT_PROVINCE_CODE", "14").zfill(2),
        cors_origins=origins,
    )
