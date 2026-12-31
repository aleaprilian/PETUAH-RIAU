"""Repository classes backed by PostgreSQL + pgvector (users, chat, audit, registry, RAG)."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from backend.catalog_loader import SemanticCatalog


class PostgresRepository:
    def __init__(self, pool: ConnectionPool) -> None:
        self.pool = pool

    # ------------------------------------------------------------------
    # Users & Auth
    # ------------------------------------------------------------------
    def create_user(
        self,
        *,
        email: str,
        full_name: str,
        password_hash: str,
        role: str,
        opd_name: str,
    ) -> dict[str, Any]:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    """
                    INSERT INTO users (email, full_name, password_hash, role, opd_name)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING id::text, email, full_name, role, opd_name, is_active, created_at
                    """,
                    (email.strip().lower(), full_name.strip(), password_hash, role, opd_name.strip()),
                )
                row = cur.fetchone()
            conn.commit()
        assert row is not None
        row["created_at"] = row["created_at"].isoformat()
        return row

    def get_user_by_email(self, email: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    """
                    SELECT id::text, email, full_name, password_hash, role, opd_name, is_active, created_at
                    FROM users
                    WHERE email = %s
                    """,
                    (email.strip().lower(),),
                )
                return cur.fetchone()

    def get_user_by_id(self, user_id: str) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    """
                    SELECT id::text, email, full_name, role, opd_name, is_active, created_at
                    FROM users
                    WHERE id = %s::uuid
                    """,
                    (user_id,),
                )
                row = cur.fetchone()
        if row:
            row["created_at"] = row["created_at"].isoformat()
        return row

    # ------------------------------------------------------------------
    # Audit Logs & Feedback (compatible with AuditLogger interface)
    # ------------------------------------------------------------------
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
        user_id: str | None = None,
        opd_name: str | None = None,
    ) -> None:
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO audit_logs (
                        response_id, user_id, opd_name, timestamp_utc, question, status,
                        datasets_used, validated_dsl, compiled_sql, execution_ms,
                        total_sample_n, suppressed_rows, llm_provider, zero_raw_data_exposed
                    ) VALUES (
                        %s, %s::uuid, %s, %s::timestamptz, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s, TRUE
                    )
                    """,
                    (
                        response_id,
                        user_id,
                        opd_name,
                        timestamp_utc,
                        question,
                        status,
                        Jsonb(datasets_used),
                        Jsonb(validated_dsl),
                        compiled_sql,
                        float(execution_ms),
                        int(total_sample_n),
                        int(suppressed_rows),
                        llm_provider,
                    ),
                )
            conn.commit()

    def list_logs(
        self,
        limit: int = 20,
        offset: int = 0,
        status: str | None = None,
        user_id: str | None = None,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if status:
            clauses.append("status = %s")
            params.append(status)
        if user_id:
            clauses.append("user_id = %s::uuid")
            params.append(user_id)
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        params.extend([int(limit), int(offset)])

        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    f"""
                    SELECT
                        response_id, user_id::text, opd_name, timestamp_utc, question, status,
                        datasets_used, validated_dsl, compiled_sql, execution_ms,
                        total_sample_n, suppressed_rows, llm_provider, zero_raw_data_exposed
                    FROM audit_logs
                    {where_sql}
                    ORDER BY timestamp_utc DESC
                    LIMIT %s OFFSET %s
                    """,
                    params,
                )
                rows = cur.fetchall()
        for r in rows:
            r["timestamp_utc"] = r["timestamp_utc"].isoformat()
        return rows

    def get_audit_summary(self) -> dict[str, Any]:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    """
                    SELECT
                        COUNT(*)::int AS total_queries,
                        COUNT(*) FILTER (WHERE status = 'verified')::int AS verified_count,
                        COUNT(*) FILTER (WHERE status = 'partial_suppressed')::int AS partial_suppressed_count,
                        COUNT(*) FILTER (WHERE status = 'rejected_guardrail')::int AS rejected_guardrail_count,
                        ROUND(COALESCE(AVG(execution_ms), 0)::numeric, 2)::float AS avg_execution_ms
                    FROM audit_logs
                    """
                )
                summary = cur.fetchone() or {}
                cur.execute(
                    """
                    SELECT
                        COUNT(*) FILTER (WHERE rating = 'up')::int AS thumbs_up,
                        COUNT(*) FILTER (WHERE rating = 'down')::int AS thumbs_down
                    FROM feedback
                    """
                )
                fb = cur.fetchone() or {}
        return {**summary, **fb}

    def add_feedback(
        self,
        response_id: str,
        rating: str,
        comment: str | None = None,
        user_id: str | None = None,
    ) -> bool:
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1 FROM audit_logs WHERE response_id = %s", (response_id,))
                if cur.fetchone() is None:
                    return False
                cur.execute(
                    """
                    INSERT INTO feedback (response_id, user_id, rating, comment, created_at_utc)
                    VALUES (%s, %s::uuid, %s, %s, %s)
                    """,
                    (response_id, user_id, rating, comment, datetime.now(timezone.utc)),
                )
            conn.commit()
        return True

    # ------------------------------------------------------------------
    # Multi-Session Chat
    # ------------------------------------------------------------------
    def create_chat_session(self, user_id: str, title: str) -> dict[str, Any]:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    """
                    INSERT INTO chat_sessions (user_id, title)
                    VALUES (%s::uuid, %s)
                    RETURNING id::text, user_id::text, title, created_at, updated_at
                    """,
                    (user_id, title.strip()),
                )
                row = cur.fetchone()
            conn.commit()
        assert row is not None
        row["created_at"] = row["created_at"].isoformat()
        row["updated_at"] = row["updated_at"].isoformat()
        return row

    def list_chat_sessions(self, user_id: str, limit: int = 30) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    """
                    SELECT id::text, user_id::text, title, created_at, updated_at
                    FROM chat_sessions
                    WHERE user_id = %s::uuid
                    ORDER BY updated_at DESC
                    LIMIT %s
                    """,
                    (user_id, int(limit)),
                )
                rows = cur.fetchall()
        for r in rows:
            r["created_at"] = r["created_at"].isoformat()
            r["updated_at"] = r["updated_at"].isoformat()
        return rows

    def get_chat_messages(self, session_id: str, user_id: str) -> list[dict[str, Any]] | None:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    "SELECT 1 FROM chat_sessions WHERE id = %s::uuid AND user_id = %s::uuid",
                    (session_id, user_id),
                )
                if cur.fetchone() is None:
                    return None
                cur.execute(
                    """
                    SELECT id::text, session_id::text, sender, content, response_id, created_at
                    FROM chat_messages
                    WHERE session_id = %s::uuid
                    ORDER BY created_at ASC
                    """,
                    (session_id,),
                )
                rows = cur.fetchall()
        for r in rows:
            r["created_at"] = r["created_at"].isoformat()
        return rows

    def append_chat_message(
        self,
        session_id: str,
        user_id: str,
        sender: str,
        content: str,
        response_id: str | None = None,
    ) -> dict[str, Any] | None:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    "SELECT 1 FROM chat_sessions WHERE id = %s::uuid AND user_id = %s::uuid",
                    (session_id, user_id),
                )
                if cur.fetchone() is None:
                    return None
                cur.execute(
                    """
                    INSERT INTO chat_messages (session_id, sender, content, response_id)
                    VALUES (%s::uuid, %s, %s, %s)
                    RETURNING id::text, session_id::text, sender, content, response_id, created_at
                    """,
                    (session_id, sender, content, response_id),
                )
                row = cur.fetchone()
                cur.execute(
                    "UPDATE chat_sessions SET updated_at = now() WHERE id = %s::uuid",
                    (session_id,),
                )
            conn.commit()
        assert row is not None
        row["created_at"] = row["created_at"].isoformat()
        return row

    def delete_chat_session(self, session_id: str, user_id: str) -> bool:
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM chat_sessions WHERE id = %s::uuid AND user_id = %s::uuid",
                    (session_id, user_id),
                )
                deleted = cur.rowcount > 0
            conn.commit()
        return deleted

    # ------------------------------------------------------------------
    # Dataset Registry & App Settings (SPBE Governance)
    # ------------------------------------------------------------------
    def sync_dataset_registry(self, catalog: SemanticCatalog) -> int:
        count = 0
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                for ds in catalog.datasets.values():
                    cur.execute(
                        """
                        INSERT INTO dataset_registry (
                            id, survey_family, period, title, unit_of_analysis,
                            row_count, column_count, default_weight, available_weights,
                            description, is_active, synced_at
                        ) VALUES (
                            %s, %s, %s, %s, %s,
                            %s, %s, %s, %s,
                            %s, TRUE, now()
                        )
                        ON CONFLICT (id) DO UPDATE SET
                            title = EXCLUDED.title,
                            row_count = EXCLUDED.row_count,
                            column_count = EXCLUDED.column_count,
                            default_weight = EXCLUDED.default_weight,
                            available_weights = EXCLUDED.available_weights,
                            description = EXCLUDED.description,
                            synced_at = now()
                        """,
                        (
                            ds.id,
                            ds.survey_family,
                            ds.period,
                            ds.title,
                            ds.unit_of_analysis,
                            ds.row_count,
                            ds.column_count,
                            ds.default_weight,
                            Jsonb(list(ds.available_weights)),
                            ds.description,
                        ),
                    )
                    count += 1
            conn.commit()
        return count

    def list_dataset_registry(self) -> list[dict[str, Any]]:
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    """
                    SELECT id, survey_family, period, title, unit_of_analysis,
                           row_count, column_count, default_weight, available_weights,
                           description, is_active, synced_at
                    FROM dataset_registry
                    ORDER BY survey_family, id
                    """
                )
                rows = cur.fetchall()
        for r in rows:
            r["synced_at"] = r["synced_at"].isoformat()
        return rows

    def get_setting(self, key: str) -> Any | None:
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT value FROM app_settings WHERE key = %s", (key,))
                row = cur.fetchone()
                return row[0] if row else None

    def set_setting(self, key: str, value: Any, updated_by: str | None = None) -> None:
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO app_settings (key, value, updated_by, updated_at)
                    VALUES (%s, %s, %s::uuid, now())
                    ON CONFLICT (key) DO UPDATE SET
                        value = EXCLUDED.value,
                        updated_by = EXCLUDED.updated_by,
                        updated_at = now()
                    """,
                    (key, Jsonb(value), updated_by),
                )
            conn.commit()

    # ------------------------------------------------------------------
    # Hybrid RAG Search (BM25/FTS + pgvector cosine via RRF)
    # ------------------------------------------------------------------
    def insert_document_chunk(
        self,
        *,
        dataset_id: str | None,
        source_document: str,
        content: str,
        embedding: list[float] | None = None,
        section_title: str | None = None,
        variable_code: str | None = None,
        page_number: int | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> str:
        with self.pool.connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO document_chunks (
                        dataset_id, source_document, section_title, variable_code,
                        page_number, content, metadata, embedding
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id::text
                    """,
                    (
                        dataset_id,
                        source_document,
                        section_title,
                        variable_code,
                        page_number,
                        content,
                        Jsonb(metadata or {}),
                        embedding,
                    ),
                )
                row = cur.fetchone()
            conn.commit()
        assert row is not None
        return row[0]

    def hybrid_search_chunks(
        self,
        *,
        query_text: str,
        query_embedding: list[float] | None = None,
        dataset_id: str | None = None,
        top_k: int = 8,
    ) -> list[dict[str, Any]]:
        """Search knowledge base using full-text + optional pgvector cosine fused with RRF."""
        ds_filter = "AND dataset_id = %s" if dataset_id else ""
        if query_embedding is None:
            params: list[Any] = [query_text, query_text]
            if dataset_id:
                params.append(dataset_id)
            params.append(int(top_k))
            sql = f"""
                SELECT id::text, dataset_id, source_document, section_title, variable_code,
                       page_number, content, metadata,
                       ts_rank_cd(content_tsv, plainto_tsquery('simple', %s))::float AS score
                FROM document_chunks
                WHERE content_tsv @@ plainto_tsquery('simple', %s) {ds_filter}
                ORDER BY score DESC
                LIMIT %s
            """
        else:
            vec_literal = "[" + ",".join(f"{float(v):.8f}" for v in query_embedding) + "]"
            params = [query_text, query_text]
            if dataset_id:
                params.append(dataset_id)
            params.append(vec_literal)
            if dataset_id:
                params.append(dataset_id)
            params.extend([int(top_k)])
            sql = f"""
                WITH fts AS (
                    SELECT id, ROW_NUMBER() OVER (
                        ORDER BY ts_rank_cd(content_tsv, plainto_tsquery('simple', %s)) DESC
                    ) AS rank_fts
                    FROM document_chunks
                    WHERE content_tsv @@ plainto_tsquery('simple', %s) {ds_filter}
                    LIMIT 30
                ),
                vec AS (
                    SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> %s::vector) AS rank_vec
                    FROM document_chunks
                    WHERE embedding IS NOT NULL {ds_filter}
                    LIMIT 30
                ),
                fused AS (
                    SELECT
                        COALESCE(fts.id, vec.id) AS id,
                        (COALESCE(1.0 / (60 + fts.rank_fts), 0.0)
                         + COALESCE(1.0 / (60 + vec.rank_vec), 0.0))::float AS score
                    FROM fts
                    FULL OUTER JOIN vec ON fts.id = vec.id
                )
                SELECT d.id::text, d.dataset_id, d.source_document, d.section_title,
                       d.variable_code, d.page_number, d.content, d.metadata, f.score
                FROM fused f
                JOIN document_chunks d ON d.id = f.id
                ORDER BY f.score DESC
                LIMIT %s
            """
        with self.pool.connection() as conn:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(sql, params)
                return cur.fetchall()
