"""SQLite audit log & user feedback persistence for SPBE transparency."""

from __future__ import annotations

import contextlib
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


class AuditLogger:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        con = sqlite3.connect(str(self.db_path))
        con.row_factory = sqlite3.Row
        return con

    def _init_schema(self) -> None:
        with contextlib.closing(self._connect()) as con:
            with con:
                con.execute(
                    """
                    CREATE TABLE IF NOT EXISTS audit_logs (
                        response_id TEXT PRIMARY KEY,
                        timestamp_utc TEXT NOT NULL,
                        question TEXT NOT NULL,
                        status TEXT NOT NULL,
                        datasets_json TEXT NOT NULL,
                        validated_dsl_json TEXT NOT NULL,
                        compiled_sql TEXT NOT NULL,
                        execution_ms REAL NOT NULL,
                        total_sample_n INTEGER NOT NULL,
                        suppressed_rows INTEGER NOT NULL,
                        llm_provider TEXT,
                        zero_raw_data_exposed INTEGER NOT NULL DEFAULT 1
                    )
                    """
                )
                con.execute(
                    """
                    CREATE TABLE IF NOT EXISTS feedback (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        response_id TEXT NOT NULL,
                        rating TEXT NOT NULL CHECK(rating IN ('up', 'down')),
                        comment TEXT,
                        created_at_utc TEXT NOT NULL,
                        FOREIGN KEY (response_id) REFERENCES audit_logs(response_id)
                    )
                    """
                )

    def log_query(
        self,
        *,
        response_id: str,
        timestamp_utc: str,
        question: str,
        status: str,
        datasets_used: list[str],
        validated_dsl: dict[str, Any],
        compiled_sql: str,
        execution_ms: float,
        total_sample_n: int,
        suppressed_rows: int,
        llm_provider: str | None,
    ) -> None:
        with contextlib.closing(self._connect()) as con:
            with con:
                con.execute(
                    """
                    INSERT INTO audit_logs (
                        response_id, timestamp_utc, question, status, datasets_json,
                        validated_dsl_json, compiled_sql, execution_ms,
                        total_sample_n, suppressed_rows, llm_provider, zero_raw_data_exposed
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
                    """,
                    (
                        response_id,
                        timestamp_utc,
                        question,
                        status,
                        json.dumps(datasets_used, ensure_ascii=False),
                        json.dumps(validated_dsl, ensure_ascii=False),
                        compiled_sql,
                        float(execution_ms),
                        int(total_sample_n),
                        int(suppressed_rows),
                        llm_provider,
                    ),
                )

    def list_logs(self, limit: int = 20, offset: int = 0) -> list[dict[str, Any]]:
        with contextlib.closing(self._connect()) as con:
            rows = con.execute(
                """
                SELECT * FROM audit_logs
                ORDER BY timestamp_utc DESC
                LIMIT ? OFFSET ?
                """,
                (int(limit), int(offset)),
            ).fetchall()
        results: list[dict[str, Any]] = []
        for r in rows:
            results.append(
                {
                    "response_id": r["response_id"],
                    "timestamp_utc": r["timestamp_utc"],
                    "question": r["question"],
                    "status": r["status"],
                    "datasets_used": json.loads(r["datasets_json"]),
                    "validated_dsl": json.loads(r["validated_dsl_json"]),
                    "compiled_sql": r["compiled_sql"],
                    "execution_ms": r["execution_ms"],
                    "total_sample_n": r["total_sample_n"],
                    "suppressed_rows": r["suppressed_rows"],
                    "llm_provider": r["llm_provider"],
                    "zero_raw_data_exposed": bool(r["zero_raw_data_exposed"]),
                }
            )
        return results

    def add_feedback(self, response_id: str, rating: str, comment: str | None = None) -> bool:
        with contextlib.closing(self._connect()) as con:
            with con:
                exists = con.execute(
                    "SELECT 1 FROM audit_logs WHERE response_id = ?", (response_id,)
                ).fetchone()
                if exists is None:
                    return False
                con.execute(
                    """
                    INSERT INTO feedback (response_id, rating, comment, created_at_utc)
                    VALUES (?, ?, ?, ?)
                    """,
                    (response_id, rating, comment, datetime.now(timezone.utc).isoformat()),
                )
        return True
