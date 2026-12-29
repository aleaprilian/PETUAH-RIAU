-- ==============================================================================
-- PolicyCopilot Riau — Migration 001: OLTP + Hybrid RAG (pgvector)
-- ==============================================================================
-- Catatan privasi: Tidak ada baris mikrodata responden BPS yang disimpan di sini.
-- Seluruh data responden tetap berada lokal pada Parquet + DuckDB (read-only).
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Tracking versi migrasi SQL
CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    checksum TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Pengguna & Role-Based Access Control (Multi-OPD Diskominfotik)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'analis_opd', 'pimpinan')),
    opd_name TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Sesi percakapan multi-session
CREATE TABLE IF NOT EXISTS chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_updated
    ON chat_sessions (user_id, updated_at DESC);

-- 4. Log Audit SPBE (termasuk kueri yang diblokir guardrail)
CREATE TABLE IF NOT EXISTS audit_logs (
    response_id TEXT PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    opd_name TEXT,
    timestamp_utc TIMESTAMPTZ NOT NULL DEFAULT now(),
    question TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('verified', 'partial_suppressed', 'rejected_guardrail', 'error')),
    datasets_used JSONB NOT NULL,
    validated_dsl JSONB NOT NULL,
    compiled_sql TEXT NOT NULL,
    execution_ms DOUBLE PRECISION NOT NULL CHECK (execution_ms >= 0),
    total_sample_n INTEGER NOT NULL DEFAULT 0 CHECK (total_sample_n >= 0),
    suppressed_rows INTEGER NOT NULL DEFAULT 0 CHECK (suppressed_rows >= 0),
    llm_provider TEXT,
    zero_raw_data_exposed BOOLEAN NOT NULL DEFAULT TRUE CHECK (zero_raw_data_exposed = TRUE)
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp
    ON audit_logs (timestamp_utc DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_status
    ON audit_logs (status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
    ON audit_logs (user_id) WHERE user_id IS NOT NULL;

-- 5. Pesan dalam sesi percakapan
CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    sender TEXT NOT NULL CHECK (sender IN ('user', 'assistant')),
    content TEXT NOT NULL,
    response_id TEXT REFERENCES audit_logs(response_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
    ON chat_messages (session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_response_id
    ON chat_messages (response_id) WHERE response_id IS NOT NULL;

-- 6. Umpan balik pengguna (thumbs up / down)
CREATE TABLE IF NOT EXISTS feedback (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    response_id TEXT NOT NULL REFERENCES audit_logs(response_id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    rating TEXT NOT NULL CHECK (rating IN ('up', 'down')),
    comment TEXT,
    created_at_utc TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_feedback_response_id
    ON feedback (response_id);
CREATE INDEX IF NOT EXISTS idx_feedback_user_id
    ON feedback (user_id) WHERE user_id IS NOT NULL;

-- 7. Registrasi dataset survei (siap multi-tahun: 2024, 2025, 2026)
CREATE TABLE IF NOT EXISTS dataset_registry (
    id TEXT PRIMARY KEY,
    survey_family TEXT NOT NULL CHECK (survey_family IN ('sakernas', 'susenas')),
    period TEXT NOT NULL,
    title TEXT NOT NULL,
    unit_of_analysis TEXT NOT NULL,
    row_count BIGINT NOT NULL CHECK (row_count >= 0),
    column_count INTEGER NOT NULL CHECK (column_count >= 0),
    default_weight TEXT NOT NULL,
    available_weights JSONB NOT NULL,
    description TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Konfigurasi dinamis aplikasi (mis. ambang batas SDC oleh admin)
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO app_settings (key, value) VALUES
    ('min_sample_threshold', '30'::jsonb),
    ('low_sample_warning_threshold', '50'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 9. Hybrid RAG Knowledge Base (untuk jalur KCV: BM25/FTS + pgvector cosine)
-- Menggunakan konfigurasi 'simple' agar aman pada image PostgreSQL 16 standar.
CREATE TABLE IF NOT EXISTS document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_id TEXT REFERENCES dataset_registry(id) ON DELETE SET NULL,
    source_document TEXT NOT NULL,
    section_title TEXT,
    variable_code TEXT,
    page_number INTEGER,
    content TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    content_tsv TSVECTOR GENERATED ALWAYS AS (
        to_tsvector(
            'simple',
            coalesce(variable_code, '') || ' ' || coalesce(section_title, '') || ' ' || content
        )
    ) STORED,
    embedding vector(768),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_document_chunks_tsv
    ON document_chunks USING GIN (content_tsv);
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
    ON document_chunks USING HNSW (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_document_chunks_dataset_var
    ON document_chunks (dataset_id, variable_code);
