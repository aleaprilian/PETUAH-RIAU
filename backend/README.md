# Backend Engine (`backend/`) — Jalur RPL

Layanan REST API (**FastAPI**) dengan arsitektur **Hybrid Database**:
- **OLAP:** DuckDB + Apache Parquet (read-only, mikrodata Sakernas & Susenas lokal).
- **OLTP + Vector RAG:** **PostgreSQL 16 + `pgvector`** (users/RBAC, multi-session chat, audit trail SPBE, dataset registry, dan Hybrid Search `content_tsv` + `vector(768)`).
- *Fallback SQLite* tetap tersedia untuk unit test cepat & CI tanpa container Docker.

## Arsitektur Modul
- `config.py` — konfigurasi `.env` (DuckDB, catalog, Postgres pool, JWT, SDC).
- `auth.py` — hashing password (`bcrypt`) & pembuatan/validasi JWT (`PyJWT`).
- `db/migrations/001_initial_pgvector.sql` — skema lengkap + index `GIN` (FTS) & `HNSW` (`pgvector`).
- `db/migrate.py` & `db/seed.py` — migration runner ber-checksum & seeder `dataset_registry` + admin awal.
- `db/repositories.py` — `PostgresRepository` (Auth, Chat Sessions, Audit SPBE, Registry, Hybrid RRF Search).
- `catalog_loader.py`, `dsl_models.py`, `validator.py`, `compiler.py`, `sdc.py`, `engine.py` — Verified Query Engine + SDC guardrail.
- `api_models.py` & `main.py` — endpoint FastAPI (OpenAPI di `/docs`).

## Setup PostgreSQL + `pgvector` Lokal
```powershell
docker compose up -d postgres
.\.venv\Scripts\python.exe -m backend.db.migrate
.\.venv\Scripts\python.exe -m backend.db.seed
```

## Menjalankan Server Lokal
```powershell
.\.venv\Scripts\uvicorn.exe backend.main:app --reload --port 8000
```
Dokumentasi interaktif OpenAPI: `http://127.0.0.1:8000/docs`.
