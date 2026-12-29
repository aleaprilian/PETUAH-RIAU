# PolicyCopilot Riau

> **Asisten Analitik Kebijakan Daerah Berbasis *Hybrid RAG* (`pgvector`), *Verified Query DSL*, Pemodelan Cerdas, dan Visualisasi Adaptif pada Data Sakernas & Susenas Provinsi Riau**

![Status](https://img.shields.io/badge/status-active%20development-0ea5e9)
![Collaboration](https://img.shields.io/badge/team-RPL%20%2B%20KCV-0f766e)
![Backend](https://img.shields.io/badge/backend-FastAPI%20%7C%20DuckDB%20%7C%20pgvector-16a34a)
![Frontend](https://img.shields.io/badge/frontend-Next.js%2015%20%7C%20TypeScript-111827)
![Privacy](https://img.shields.io/badge/privacy-Zero%20Raw%20Data%20to%20LLM-dc2626)

---

## 1. Tentang Proyek

**PolicyCopilot Riau** adalah proyek **Kerja Praktek (KP)** di **Diskominfotik** yang dikembangkan secara kolaboratif oleh mahasiswa **Rekayasa Perangkat Lunak (RPL)** dan **Komputasi Cerdas dan Visualisasi (KCV)**.

Sistem ini dirancang untuk mendukung ekosistem **Satu Data Daerah** dan **SPBE** dengan membantu pimpinan daerah, analis OPD, dan administrator mengakses statistik dari mikrodata **Sakernas Agustus 2024** dan **Susenas Maret 2024** Provinsi Riau secara cepat, akurat, aman secara privasi, dan dapat diaudit:

* **Akurat secara statistik** — seluruh angka dihitung oleh **DuckDB** menggunakan bobot penimbang resmi BPS (`WEIGHT` / `WERT` / `WEIND` / `FWT`), bukan dikarang LLM.
* **Aman secara privasi (UU PDP & aturan BPS)** — menerapkan *Zero Raw Data to LLM*, pemisahan OLAP lokal vs OLTP, dan *Statistical Disclosure Control* (SDC).
* **Transparan & siap audit SPBE** — setiap kueri mencatat JSON DSL tervalidasi, SQL terkompilasi berparameter, sitasi variabel resmi, jumlah sampel `n`, dan status reliabilitas.
* **Siap multi-user & multi-OPD** — dilengkapi autentikasi **JWT + RBAC** (`admin`, `analis_opd`, `pimpinan`), *dataset registry*, dan *multi-session chat* di **PostgreSQL 16 + `pgvector`**.

### Status Implementasi Saat Ini

| Modul | Jalur | Status | Ringkasan |
| :--- | :---: | :---: | :--- |
| **Kontrak JSON Bersama (`contracts/`)** | RPL + KCV | Selesai | `catalog.json`, `query_dsl.schema.json`, `insight_response.schema.json` |
| **ETL & Semantic Catalog (`etl/`)** | RPL | Selesai | 9 DBF → Parquet ZSTD (**236,63 MB → 11,41 MB**), 8 views DuckDB, `catalog.json` (0 baris mikrodata) |
| **Verified Query Engine & API (`backend/`)** | RPL | Selesai | Validator Pydantic, Weighted SQL Compiler, SDC Guardrail, OpenAPI FastAPI |
| **PostgreSQL 16 + `pgvector` & Auth RBAC** | RPL | Selesai | Docker Compose, 9 tabel + index `GIN`/`HNSW`, JWT/bcrypt, Hybrid RRF Search, Dataset Registry |
| **Web App (`frontend/`)** | RPL (+ KCV) | Selesai (MVP) | Next.js 15, Template Kebijakan, Guided Builder, JSON DSL Editor, Panel Transparansi, Katalog, Audit, Admin |
| **CI & Governance (`.github/`)** | RPL | Selesai | GitHub Actions (Privacy Guard, syntax, `pytest`), ruleset `main`, alur `feat/* → dev → main` |
| **Hybrid RAG & LLM Planner (`ai_rag/`)** | KCV | Berikutnya | Chunking PDF BPS → `document_chunks` (`pgvector`) + translasi Bahasa Indonesia → JSON DSL |
| **ML Analytics & SHAP (`ml_analytics/`)** | KCV | Berikutnya | Klasterisasi tipologi 12 kab/kota Riau / prediksi kerentanan + *Explainable AI* (SHAP) |
| **Visualisasi Lanjutan (`viz/`)** | KCV | Berikutnya | Peta choropleth GeoJSON 12 kab/kota Riau & grafik kontribusi SHAP |

---

## 2. Nilai Kebaruan & 5 Prinsip Utama

1. **Zero Raw Data to LLM** — LLM hanya membaca *schema metadata*, potongan definisi dokumen BPS, dan hasil agregat yang sudah disaring. Baris mikrodata individu (`.dbf`) **tidak pernah** dikirim ke model bahasa atau disimpan di PostgreSQL.
2. **Verified Query DSL (Bukan SQL Bebas)** — LLM tidak diizinkan menulis atau mengeksekusi SQL mentah. Seluruh kueri wajib berbentuk **JSON Query DSL terstruktur**, divalidasi ketat oleh `Pydantic v2`, lalu dikompilasi ke SQL DuckDB berparameter (`?`).
3. **Survey-Weight-Aware Engine** — *Compiler* otomatis memakai penimbang resmi (`WEIGHT` untuk Sakernas; `WERT`/`WEIND`/`FWT` untuk Susenas) dan memblokir *row-level join* lintas survei.
4. **Statistical Disclosure Control (SDC) Guardrail** — sel agregat dengan jumlah observasi mentah `n < threshold` (default `30`, dapat diubah dinamis oleh `admin`) otomatis disupresi, dilengkapi penanda `low_sample_warning` serta peringatan risiko supresi sekunder.
5. **Hybrid Database Architecture (OLAP + OLTP + Vector)** — menggabungkan **DuckDB + Parquet** untuk analitik kolumnar berkecepatan tinggi dengan **PostgreSQL 16 + `pgvector`** untuk data transaksional, RBAC, audit SPBE, dan *Hybrid Search* RAG dalam satu layanan *self-hosted*.

---

## 3. Cakupan Dataset (Provinsi Riau — Kode `14`)

Mencakup seluruh **12 kabupaten/kota** Provinsi Riau (`1401` Kuantan Singingi s.d. `1410` Kep. Meranti, `1471` Kota Pekanbaru, dan `1473` Kota Dumai).

| Dataset | Berkas / View DuckDB | Baris | Kolom | Penimbang | Ukuran DBF → Parquet | Cakupan Utama |
| :--- | :--- | ---: | ---: | :--- | :---: | :--- |
| **Sakernas Agt 2024** | `sakernas_202408` *(part1 + part2)* | 18.752 | 289 | `WEIGHT` | 9,52 MB → 1,06 MB | Ketenagakerjaan, pendidikan, pelatihan, magang, disabilitas, digitalisasi kerja, KBLI/KBJI, upah, jaminan sosial, K3, **Kartu Prakerja**, pekerja migran |
| **Susenas Mar 2024** | `susenas_rt_202403` | 8.334 | 193 | `WERT` / `FWT` | 5,98 MB → 0,32 MB | Kerawanan pangan (`R1701–R1708`), hunian/sanitasi/air/listrik, inklusi keuangan (KUR, PNM-Mekaar, pinjol), aset, **bansos** (PKH, BPNT, BLT Desa), UMKM |
| **Susenas Mar 2024** | `susenas_ind_202403` *(ind1 + ind2)* | 30.655 | 286 | `WEIND` | 22,49 MB → 1,38 MB | Kependudukan, pendidikan (KIP/PIP), perangkat & aktivitas digital, kriminalitas, kesehatan/BPJS, balita |
| **Susenas Mar 2024** | `susenas_mig_202403` | 8.334 | 49 | `FWT` | 1,45 MB → 0,16 MB | Riwayat migrasi rumah tangga |
| **Susenas Mar 2024** | `susenas_blok41_202403` | 430.751 | 27 | `WERT` / `WEIND` | 125,29 MB → 5,62 MB | Konsumsi pangan per komoditas + kalori, protein, lemak, karbohidrat |
| **Susenas Mar 2024** | `susenas_blok42_202403` | 341.860 | 26 | `WERT` / `WEIND` | 70,10 MB → 2,16 MB | Konsumsi & pengeluaran bukan makanan |
| **Susenas Mar 2024** | `susenas_blok43_202403` | 8.334 | 21 | `WERT` / `WEIND` | 1,80 MB → 0,71 MB | Ringkasan pengeluaran & konsumsi gizi per kapita |
| **Total** | **9 DBF → 7 Analytical Views** | — | — | — | **236,63 MB → 11,41 MB** | **Hemat 95,2% ruang (kompresi ZSTD)** |

> **Catatan Metodologis Penting:**
> * Join internal `susenas_kor_ind1` ↔ `kor_ind2` **tidak urut posisional**, sehingga ETL menggabungkannya secara ketat dengan kunci `(URUT, R401)` beserta *integrity assertion*.
> * Sakernas dan Susenas adalah dua survei berbeda (sampel berbeda), sehingga **dilarang di-*join* per individu (`URUT`/`URUTAN`)**. Integrasi lintas survei hanya diizinkan pada level agregat wilayah (`KODE_WILAYAH`) atau klasifikasi daerah (`TIPE_DAERAH`).
> * Kode kabupaten/kota dinormalisasi menjadi `KODE_WILAYAH` 4 digit (`1401`–`1473`) + `NAMA_KAB` pada seluruh view DuckDB.

---

## 4. Arsitektur Sistem

```mermaid
flowchart TD
    subgraph Ingestion ["1. Offline Ingestion Pipeline (etl/)"]
        A["File DBF Sakernas & Susenas (Lokal)"] --> B["Streaming Binary DBF Reader -> Parquet ZSTD & DuckDB"]
        C["Metadata XLS/XLSX & Master Wilayah"] --> D["contracts/catalog.json (0 baris mikrodata)"]
        E["Kuesioner & Konsep Definisi PDF"] --> F["Chunking & Embedding (KCV) -> document_chunks (pgvector)"]
    end

    subgraph Runtime ["2. Online Verified Query & SPBE Pipeline"]
        U["Pengguna OPD / Pimpinan / Admin (Next.js 15)"] --> API["FastAPI Backend + JWT/RBAC"]
        API --> RAG["Hybrid RAG: FTS (GIN) + Cosine (HNSW) via RRF"]
        F --> RAG
        D --> RAG
        RAG --> PLAN["LLM Planner (KCV) / Guided Builder / JSON DSL"]
        PLAN --> VAL["Pydantic Validator & Cross-Survey Guardrail"]
        VAL --> COMP["Weighted SQL Compiler (Parameterized ?)"]
        COMP --> OLAP["DuckDB Engine (Read-Only, Parquet Lokal)"]
        B --> OLAP
        OLAP --> SDC["SDC Guardrail (n >= threshold, secondary check)"]
        SDC --> OUT["InsightResponse: Chart + Sitasi + SQL + DSL + CSV Aman"]
    end

    subgraph OLTP ["3. PostgreSQL 16 + pgvector (Self-Hosted Docker)"]
        PG["users · chat_sessions · chat_messages · audit_logs · feedback · dataset_registry · app_settings · document_chunks"]
    end

    API <--> PG
    OUT --> API
```

---

## 5. Arsitektur Database (OLAP vs OLTP + `pgvector`)

Mengapa memisahkan **DuckDB** dan **PostgreSQL + `pgvector`**?
* **DuckDB + Parquet (OLAP):** dirancang untuk *columnar scan* & agregasi tertimbang (`SUM(WEIGHT)`) atas tabel lebar (289 kolom) dan ratusan ribu baris (`BLOK41` 430rb baris) secara instan tanpa overhead *row-store* maupun migrasi kolom kaku tiap tahun survei.
* **PostgreSQL 16 + `pgvector` (OLTP + Vector RAG):** satu layanan *self-hosted* standar pemerintahan yang menangani konkurensi *multi-user*, **Auth RBAC**, **multi-session chat**, **audit log SPBE**, **dataset registry**, **pengaturan SDC dinamis**, sekaligus **Hybrid Search RAG** (`content_tsv` + `vector(768)`) tanpa menambah ChromaDB/Qdrant terpisah. *(Mode fallback SQLite tetap tersedia otomatis bila `DATABASE_URL` kosong — berguna untuk CI/unit test cepat.)*

```mermaid
erDiagram
    USERS ||--o{ CHAT_SESSIONS : "memiliki"
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : "berisi"
    CHAT_MESSAGES }o--o| AUDIT_LOGS : "merujuk"
    AUDIT_LOGS ||--o{ FEEDBACK : "menerima"
    DATASET_REGISTRY ||--o{ DOCUMENT_CHUNKS : "menjelaskan"

    USERS {
        uuid id PK
        text email UK
        text full_name
        text password_hash "bcrypt"
        text role "admin | analis_opd | pimpinan"
        text opd_name
        boolean is_active
    }
    CHAT_SESSIONS {
        uuid id PK
        uuid user_id FK
        text title
        timestamptz updated_at
    }
    CHAT_MESSAGES {
        uuid id PK
        uuid session_id FK
        text sender "user | assistant"
        text content
        text response_id FK
    }
    AUDIT_LOGS {
        text response_id PK
        uuid user_id FK
        text opd_name
        text status "verified | partial_suppressed | rejected_guardrail"
        jsonb datasets_used
        jsonb validated_dsl
        text compiled_sql
        double execution_ms
        boolean zero_raw_data_exposed
    }
    FEEDBACK {
        bigint id PK
        text response_id FK
        uuid user_id FK
        text rating "up | down"
        text comment
    }
    DATASET_REGISTRY {
        text id PK
        text survey_family "sakernas | susenas"
        text period
        bigint row_count
        integer column_count
        text default_weight
        jsonb available_weights
    }
    APP_SETTINGS {
        text key PK
        jsonb value "min_sample_threshold, warning"
        uuid updated_by FK
    }
    DOCUMENT_CHUNKS {
        uuid id PK
        text dataset_id FK
        text source_document
        text variable_code
        text content
        tsvector content_tsv "GIN index (simple)"
        vector embedding "vector(768) HNSW cosine"
    }
```

> **Catatan:** Migrasi ber-versi disimpan di `backend/db/migrations/001_initial_pgvector.sql` (dilacak tabel `schema_migrations` dengan checksum SHA-256).

---

## 6. Alur Kerja Sistem & Contoh Query DSL

1. **Input Pengguna** melalui halaman `/` (Template Kebijakan, Guided Query Builder, Editor JSON DSL, dan ke depan Chat Hybrid RAG KCV).
2. **Validasi Deterministik** (`backend/validator.py`): mengecek keberadaan kolom di `catalog.json`, memblokir identifier/desain sampel (`URUT`, `URUTAN`, `PSU`, `SSU`, `STRATA`, dsb.), melarang *row-level join* lintas survei, serta memvalidasi penimbang & tipe data.
3. **Kompilasi SQL Berparameter** (`backend/compiler.py`): mendukung `weighted_count`, `weighted_percentage`, `weighted_mean`, `weighted_sum`, `weighted_median`, dan `cross_survey_compare` (CTE independen per survei digabung pada `KODE_WILAYAH` / `TIPE_DAERAH`).
4. **Eksekusi DuckDB Read-Only** + **SDC Guardrail** (`backend/sdc.py`): sel `n < threshold` disupresi (`metric_value = null`, `suppressed = true`), band peringatan `low_sample_warning`, dan peringatan risiko supresi sekunder.
5. **Audit Trail & Visualisasi:** keluaran divalidasi mandiri terhadap `contracts/insight_response.schema.json`, dicatat ke PostgreSQL `audit_logs` (termasuk upaya yang diblokir `rejected_guardrail`), lalu dirender dengan **Recharts** + **Panel Transparansi ("Kenapa Angka Ini?")** dan ekspor CSV aman.

**Contoh `query_dsl` valid** (tersedia di `samples/mock_query_dsl.json`):
```json
{
  "dsl_version": "1.0.0",
  "intent": "compare_regions",
  "datasets": ["sakernas_202408"],
  "metric": {
    "type": "weighted_percentage",
    "weight_column": "WEIGHT",
    "label": "Pekerja digital tanpa jaminan kesehatan (%)",
    "numerator_condition": {
      "logic": "AND",
      "rules": [
        { "field": "R20A4", "op": "eq", "value": 1 },
        { "field": "R25A", "op": "eq", "value": 2 }
      ]
    }
  },
  "filters": [
    { "field": "KODE_PROV", "op": "eq", "value": "14" },
    { "field": "R10A", "op": "eq", "value": 1 }
  ],
  "group_by": ["KODE_WILAYAH"],
  "order_by": { "field": "metric_value", "direction": "desc" },
  "limit": 12,
  "min_sample_threshold": 30
}
```

---

## 7. Kolaborasi Tim (RPL + KCV) & Kontrak Integrasi

```mermaid
flowchart LR
    subgraph RPL ["Jalur RPL (Sistem & Data)"]
        A["ETL DBF -> Parquet/DuckDB"] --> B["catalog.json"]
        D["Validator, Compiler & SDC"] --> E["DuckDB + PostgreSQL pgvector"]
        E --> F["FastAPI + Auth RBAC + UI Shell + CI"]
    end

    subgraph KCV ["Jalur KCV (Cerdas & Visual)"]
        G["Hybrid RAG (pgvector) + LLM Planner"] --> H["JSON Query DSL"]
        I["ML Clustering / Risk + SHAP"]
        J["Adaptive Chart & Choropleth Riau"]
    end

    B -- "Kontrak 1: Semantic Catalog" --> G
    H -- "Kontrak 2: query_dsl.schema.json" --> D
    E -- "Kontrak 3: insight_response.json" --> J
    E -- "Fitur Agregat Aman" --> I
    I --> J
    J --> F
```

* **Kontrak bersama (`contracts/`):** `catalog.json`, `query_dsl.schema.json`, dan `insight_response.schema.json`.
* **Panduan Hybrid RAG `pgvector` untuk KCV:** lihat [ai_rag/PGVECTOR_GUIDE.md](ai_rag/PGVECTOR_GUIDE.md).

---

## 8. Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **OLAP & ETL** | Python 3.11, `struct` + NumPy (streaming DBF reader), PyArrow, Apache Parquet (ZSTD), **DuckDB 2.x**, pandas/openpyxl/xlrd |
| **OLTP & Vector DB** | **PostgreSQL 16 + `pgvector`** (`GIN` FTS + `HNSW` cosine + RRF), `psycopg 3` + `psycopg-pool` *(SQLite fallback untuk CI/unit test)* |
| **Backend & Security** | **FastAPI**, Pydantic v2, JSON Schema Draft 2020-12, `PyJWT`, `bcrypt` |
| **Frontend** | **Next.js 15** (App Router), React 19, TypeScript, Tailwind CSS v3.4, **Recharts**, Lucide Icons |
| **AI / ML / Viz *(KCV)*** | Hybrid RAG (`pgvector` + `tsvector`), Adapter LLM (Cloud API / Ollama lokal), scikit-learn, SHAP, GeoJSON Riau |
| **Infra & CI** | Docker & Docker Compose, **GitHub Actions** (Privacy Guard, syntax check, `pytest`), Ruleset branch protection |

---

## 9. Struktur Repository

```text
PolicyCopilot-Riau/
├── .github/
│   ├── workflows/ci.yml              # Privacy guard, compileall, & pytest otomatis
│   └── pull_request_template.md
├── contracts/                        # 3 kontrak JSON bersama (RPL & KCV)
│   ├── catalog.json                  # Metadata resmi Sakernas & Susenas (0 baris mikrodata)
│   ├── query_dsl.schema.json
│   └── insight_response.schema.json
├── etl/                              # [RPL] Streaming DBF -> Parquet/DuckDB & catalog builder
├── backend/                          # [RPL] FastAPI, Verified Query Engine, Auth JWT/RBAC, SDC
│   └── db/
│       ├── migrations/001_initial_pgvector.sql
│       ├── pool.py · migrate.py · seed.py · repositories.py
├── ai_rag/                           # [KCV] Hybrid RAG + LLM Planner (PGVECTOR_GUIDE.md)
├── ml_analytics/                     # [KCV] Clustering wilayah & prediksi kerentanan + SHAP
├── viz/                              # [KCV] Rekomendasi grafik lanjutan & GeoJSON Riau
├── frontend/                         # Next.js 15 Web App (/, /catalog, /audit, /admin, /login)
├── samples/                          # Mock DSL & mock insight response (sintetis, aman Git)
├── tests/                            # Unit, kontrak, integritas ETL, keamanan, SDC, & pgvector test
├── docs/                             # Dokumentasi tambahan KP
├── data/                             # [GITIGNORED] Mikrodata DBF, Parquet, DuckDB, SQLite lokal
├── docker-compose.yml                # Service PostgreSQL 16 + pgvector (127.0.0.1)
├── pyproject.toml                    # Konfigurasi pytest pythonpath
├── CONTRIBUTING.md                   # Aturan branching feat/* -> dev -> main
├── .env.example
├── .gitignore
└── README.md
```

---

## 10. Alur Branching & CI

Detail lengkap tersedia di [CONTRIBUTING.md](CONTRIBUTING.md):

```text
main          (terlindungi Ruleset — hanya menerima PR dari dev + CI hijau)
  └── dev     (branch integrasi harian — menerima PR dari branch fitur)
        ├── feat/postgres-pgvector
        ├── feat/frontend-ui
        ├── feat/ai-rag-*      (KCV)
        ├── feat/ml-*          (KCV)
        └── feat/viz-*         (KCV)
```

* GitHub Actions (`Contracts, Syntax, Privacy & Tests`) otomatis **menggagalkan PR** jika file `.dbf`, `.parquet`, `.duckdb`, `.sav`, `.dta`, `.key`, `.pem`, atau `.env` ikut terlacak di Git.

---

## 11. Panduan Menjalankan Secara Lokal

### Prasyarat
* Python **3.11+**, Node.js **20+/22+**, dan **Docker Desktop**.
* Berkas mikrodata lokal Sakernas Agustus 2024 & Susenas Maret 2024 di luar Git (mis. `../Transaksi #1400-39555`).

### 1. Clone & Siapkan Environment
```powershell
git clone https://github.com/aleaprilian/PolicyCopilot-Riau.git
cd PolicyCopilot-Riau
Copy-Item .env.example .env
```
Generate password alfanumerik aman & `JWT_SECRET_KEY` (minimal 32 karakter):
```powershell
python -c "import secrets; print('PG_PW=' + secrets.token_hex(16)); print('JWT=' + secrets.token_hex(32))"
```
Sesuaikan nilai di `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `DATABASE_URL`, `JWT_SECRET_KEY`).

> **Tips bentrok port di Windows:** Bila komputer sudah memiliki service PostgreSQL lokal di port `5432`, gunakan **`POSTGRES_PORT=5433`** dan arahkan `DATABASE_URL` ke `127.0.0.1:5433`.

### 2. Setup Python Venv & Bangun Data OLAP (DuckDB + Parquet)
```powershell
python -m venv .venv
.\.venv\Scripts\pip.exe install -r etl/requirements.txt -r backend/requirements.txt
.\.venv\Scripts\python.exe -m etl.run_etl
```

### 3. Nyalakan PostgreSQL 16 + `pgvector`, Migrasi & Seed Admin
```powershell
docker compose up -d postgres
.\.venv\Scripts\python.exe -m backend.db.migrate
.\.venv\Scripts\python.exe -m backend.db.seed
```

### 4. Jalankan Backend API (Terminal 1)
```powershell
.\.venv\Scripts\uvicorn.exe backend.main:app --reload --host 127.0.0.1 --port 8000
```
Dokumentasi OpenAPI interaktif tersedia di `http://127.0.0.1:8000/docs`.

### 5. Jalankan Frontend Next.js (Terminal 2)
```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```
Buka **`http://localhost:3000`** *(gunakan `localhost` agar cocok dengan `CORS_ORIGINS=http://localhost:3000`)*.

### 6. Menjalankan Pengujian Otomatis
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
*(Untuk mengikutsertakan uji live PostgreSQL + `pgvector`, set env `TEST_DATABASE_URL` terlebih dahulu.)*

---

## 12. Tim Pengembang

* **Rekayasa Perangkat Lunak (RPL):** [@aleaprilian](https://github.com/aleaprilian) — Arsitektur Sistem, ETL & Semantic Layer, Verified Query Engine, PostgreSQL + `pgvector`, Auth JWT/RBAC, SDC Guardrail, CI & Integrasi Web.
* **Komputasi Cerdas & Visualisasi (KCV):** [@m-yvemofirmansyah](https://github.com/m-yvemofirmansyah) — Hybrid RAG & NLP Evaluation, Pemodelan ML/XAI (SHAP), dan Visualisasi Adaptif / Peta Riau.

---

## 13. Disclaimer

Proyek ini dikembangkan untuk keperluan akademik **Kerja Praktek (KP)** di **Diskominfotik**. Data mikro Sakernas Agustus 2024 dan Susenas Maret 2024 bersumber dari **Badan Pusat Statistik (BPS)** dan digunakan sesuai ketentuan layanan mikrodata; repository ini **tidak mendistribusikan ulang** data mentah individu.
