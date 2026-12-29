# Backend Engine (`backend/`) — Jalur RPL

Layanan REST API (**FastAPI**) yang menjalankan **Verified Query DSL** secara aman, read-only, sadar bobot survei BPS, dan sesuai kontrak `contracts/insight_response.schema.json`.

## Arsitektur Modul
- `config.py` — konfigurasi `.env` (path DuckDB, catalog, SQLite audit log, ambang SDC).
- `catalog_loader.py` — pemuatan O(1) `contracts/catalog.json`.
- `dsl_models.py` — model Pydantic v2 ketat (`extra="forbid"`) sesuai `contracts/query_dsl.schema.json`.
- `validator.py` — validasi deterministik skema, larangan identifier individu (`URUT`, `URUTAN`, `PSU`, `SSU`, `STRATA`, dsb.), larangan *row-level join* lintas survei, validasi penimbang dan tipe data.
- `compiler.py` — kompilator SQL DuckDB berparameter (`?`) untuk `weighted_count`, `weighted_percentage`, `weighted_mean`, `weighted_sum`, `weighted_median`, dan `cross_survey_compare`.
- `sdc.py` — *Statistical Disclosure Control* (supresi sel `n < threshold`, penanda `low_sample_warning`, dan peringatan supresi sekunder).
- `audit.py` — pencatatan *audit trail* SPBE & umpan balik pengguna pada SQLite lokal.
- `engine.py` — orkestrasi eksekusi DuckDB `read_only=True`, penyusunan sitasi, validasi mandiri JSON Schema keluaran.
- `main.py` — endpoint FastAPI (OpenAPI tersedia di `/docs`).

## Endpoint Utama
- `GET /health`
- `GET /api/v1/catalog`
- `GET /api/v1/catalog/{dataset_id}/variables`
- `POST /api/v1/query/validate`
- `POST /api/v1/query/execute`
- `GET /api/v1/audit/logs`
- `POST /api/v1/audit/feedback`

## Menjalankan Server Lokal
```powershell
.\.venv\Scripts\pip.exe install -r backend/requirements.txt
.\.venv\Scripts\uvicorn.exe backend.main:app --reload --port 8000
```
Buka dokumentasi interaktif OpenAPI di `http://127.0.0.1:8000/docs`.
