# PolicyCopilot Riau

> **Asisten Analitik Kebijakan Daerah Berbasis *Hybrid RAG*, *Verified Query DSL*, Pemodelan Cerdas, dan Visualisasi Adaptif pada Data Sakernas & Susenas Provinsi Riau**

![Status](https://img.shields.io/badge/status-in%20development-blue)
![Collaboration](https://img.shields.io/badge/team-RPL%20%2B%20KCV-0ea5e9)
![Stack](https://img.shields.io/badge/stack-FastAPI%20%7C%20DuckDB%20%7C%20Next.js-16a34a)
![Privacy](https://img.shields.io/badge/privacy-Zero%20Raw%20Data%20to%20LLM-dc2626)

---

## 1. Tentang Proyek

**PolicyCopilot Riau** adalah proyek **Kerja Praktek (KP)** di **Diskominfotik** yang dikembangkan secara kolaboratif oleh mahasiswa **Rekayasa Perangkat Lunak (RPL)** dan **Komputasi Cerdas dan Visualisasi (KCV)**.

Sistem ini dirancang untuk mendukung ekosistem **Satu Data Daerah** dan **SPBE** dengan membantu pimpinan daerah, analis, dan staf OPD mengajukan pertanyaan statistik dalam bahasa alami (Bahasa Indonesia) terhadap mikrodata **Sakernas Agustus 2024** dan **Susenas Maret 2024** Provinsi Riau — sekaligus menjamin bahwa setiap angka yang ditampilkan:

* **Akurat & terverifikasi secara statistik** (menggunakan penimbang resmi survei, bukan dihitung/dikarang oleh LLM).
* **Aman secara privasi** (tidak pernah mengirimkan baris data individu ke LLM dan menerapkan *Statistical Disclosure Control* / SDC).
* **Transparan & dapat diaudit** (menyertakan kueri terverifikasi, kode variabel, definisi resmi kuesioner BPS, jumlah sampel `n`, serta *audit trail*).
* **Cerdas & informatif** (dilengkapi modul analitik ML/XAI serta rekomendasi visualisasi adaptif yang sesuai struktur data).

---

## 2. Nilai Kebaruan & Prinsip Utama

Berbeda dari dashboard statis atau chatbot *Text-to-SQL* konvensional yang rawan halusinasi, PolicyCopilot Riau mengusung 5 prinsip desain:

1. **Zero Raw Data to LLM** — LLM hanya membaca *metadata skema*, potongan dokumen definisi BPS, dan hasil agregat yang sudah disaring. Baris mikrodata individu (`.dbf`) **tidak pernah** dikirim ke model bahasa.
2. **Verified Query DSL (Bukan SQL Bebas)** — LLM tidak diizinkan menghasilkan atau mengeksekusi SQL mentah. LLM hanya menghasilkan **JSON Query DSL terstruktur** yang divalidasi secara ketat oleh backend (`Pydantic`) sebelum dikompilasi ke SQL DuckDB berparameter.
3. **Survey-Weight-Aware Engine** — *Query compiler* secara otomatis menyertakan bobot penimbang resmi (`WEIGHT` untuk Sakernas; `WERT`/`WEIND` untuk Susenas) dan melarang *row-level join* lintas survei.
4. **Statistical Disclosure Control (SDC) Guardrail** — Setiap sel agregat dengan jumlah observasi terlalu kecil (default `n < 30`) otomatis disembunyikan atau diberi peringatan reliabilitas (*low-sample warning*) untuk mencegah risiko re-identifikasi.
5. **Hybrid Intelligent Analytics & Adaptive Visualization** — Terintegrasi dengan modul pemodelan cerdas (klasterisasi tipologi wilayah / prediksi kerentanan + *Explainable AI* / SHAP) dan penentuan tipe grafik otomatis yang jujur secara visual.

---

## 3. Cakupan Dataset

Seluruh dataset mencakup **Provinsi Riau (kode wilayah `14`)** pada **12 kabupaten/kota** (`1401` Kuantan Singingi s.d. `1410` Kep. Meranti, `1471` Kota Pekanbaru, dan `1473` Kota Dumai).

| Dataset | Berkas / Tabel | Jumlah Baris | Kolom | Penimbang | Cakupan Utama |
| :--- | :--- | ---: | ---: | :--- | :--- |
| **Sakernas Agt 2024** | `part1` | 18.752 | 254 | `WEIGHT` | Ketenagakerjaan, pendidikan/jurusan, pelatihan, magang, disabilitas, literasi & adopsi digital di tempat kerja, KBLI/KBJI, upah, jam kerja, kontrak, jaminan sosial, K3, komuter |
| **Sakernas Agt 2024** | `part2` | 18.752 | 39 | `WEIGHT` | Kegiatan seminggu terakhir, modul **Kartu Prakerja**, pekerja migran luar negeri |
| **Susenas Mar 2024** | `KOR RT` | 8.334 | 188 | `WERT` / `FWT` | Kerawanan pangan (`R1701–R1708`), hunian/air/sanitasi/listrik, kredit/inklusi keuangan (KUR, PNM-Mekaar, pinjol), aset, **bansos** (PKH, BPNT, BLT Desa, bantuan pangan), UMKM |
| **Susenas Mar 2024** | `KOR IND1` & `IND2` | 30.655 | 178 & 114 | `WEIND` | Kependudukan, pendidikan (KIP/PIP), perangkat & aktivitas digital, kriminalitas, kesehatan/BPJS, balita |
| **Susenas Mar 2024** | `KOR MIG` | 8.334 | 46 | `WERT` | Riwayat migrasi rumah tangga |
| **Susenas Mar 2024** | `BLOK41` *(lanjutan)* | 430.751 | 24 | `WERT` / `WEIND` | Konsumsi pangan per komoditas + kalori, protein, lemak, karbohidrat |
| **Susenas Mar 2024** | `BLOK42` *(lanjutan)* | 341.860 | 23 | `WERT` / `WEIND` | Konsumsi & pengeluaran non-pangan |
| **Susenas Mar 2024** | `BLOK43` | 8.334 | 18 | `WERT` / `WEIND` | Ringkasan pengeluaran & konsumsi gizi per kapita rumah tangga |

**Dokumen Metadata & Knowledge Base RAG:**
* *Layout* & metadata variabel (`.xlsx` / `.xls`), `Master Wilayah.xlsx`.
* Kuesioner Sakernas Agustus 2024, `VSEN24.K`, `VSEN24.KP`, kode negara, konsep & definisi Kartu Prakerja, serta penjelasan data yang tidak didiseminasikan.

> **Catatan Metodologis Penting:** Sakernas dan Susenas merupakan dua survei berbeda dengan sampel yang berbeda. Oleh karena itu, **keduanya tidak boleh di-*join* per individu (`URUT`/`URUTAN`)**. Integrasi lintas survei dilakukan secara sah pada **level agregat wilayah atau kohor** (mis. `kabupaten/kota`, `perkotaan/perdesaan`, atau kelompok umur/pendidikan).

> **Peringatan Privasi:** Repository ini **tidak menyimpan** file mikrodata mentah (`.dbf`), hasil konversi (`.parquet` / `.duckdb`), maupun data individu responden. Semua berkas data disimpan secara lokal dan dikecualikan melalui `.gitignore`.

---

## 4. Arsitektur Sistem

```mermaid
flowchart TD
    subgraph Ingestion ["1. Offline Ingestion Pipeline"]
        A["File DBF Sakernas & Susenas (Lokal)"] --> B["ETL Polars -> Parquet & DuckDB"]
        C["Metadata XLS/XLSX & Master Wilayah"] --> D["Semantic Schema Catalog JSON"]
        E["Kuesioner & Konsep Definisi PDF"] --> F["Chunking & Indexing -> Hybrid Store"]
    end

    subgraph Runtime ["2. Online Verified Query Pipeline"]
        U["Pertanyaan Pengguna (OPD / Pimpinan)"] --> G["Hybrid Retriever (BM25 + Dense Vector)"]
        D --> G
        F --> G
        G --> H["LLM Planner (Output: JSON Query DSL)"]
        H --> I["Validator Pydantic & Cross-Survey Guardrail"]
        I --> J["Weighted SQL Compiler (WEIGHT / WERT / WEIND)"]
        J --> K["DuckDB Execution Engine"]
        B --> K
        K --> L["SDC Privacy & Reliability Guardrail"]
        L --> M["ML & XAI Tool (Clustering / Risk Scoring + SHAP)"]
        L --> N["LLM Narrator (Hanya Melihat Agregat Aman)"]
        M --> O["Adaptive Visualization Engine (Chart & Peta Riau)"]
        N --> O
        O --> P["Respons: Narasi + Visual + Sitasi + Audit Trail"]
    end

    P --> Q["Audit Log Database (SQLite / PostgreSQL)"]
```

---

## 5. Alur Kerja Sistem

### A. Tahap Persiapan (*Offline Pipeline*)
1. **Konversi Data Kolumnar**: Skrip ETL membaca berkas `.dbf` Sakernas & Susenas menggunakan Python (`dbfread`/Polars), melakukan standarisasi nama kolom dan tipe data, lalu menyimpannya sebagai **Parquet** yang di-query lewat **DuckDB**.
2. **Pembuatan Semantic Catalog**: Skrip mengekstrak kode variabel, label resmi, nilai kategori, serta kolom penimbang dari berkas metadata Excel dan `Master Wilayah.xlsx` menjadi `contracts/catalog.json`.
3. **Indexing Knowledge Base**: Dokumen PDF kuesioner dan konsep definisi dipotong (*semantic chunking*) berdasarkan blok/nomor rincian, lalu diindeks untuk pencarian hibrida (*BM25 + dense embedding*).

### B. Tahap Eksekusi Pertanyaan (*Online Pipeline*)
1. **Penerimaan Pertanyaan**: Pengguna mengetik pertanyaan kebijakan dalam bahasa alami melalui antarmuka web.
2. **Hybrid Retrieval**: Sistem mengambil variabel paling relevan dari `catalog.json` dan definisi resmi dari indeks PDF BPS.
3. **Perencanaan Kueri (DSL Generation)**: LLM menghasilkan **JSON Query DSL terstruktur** — bukan SQL bebas. Jika pertanyaan meminta *insight* lanjutan (mis. pengelompokan kab/kota atau faktor pendorong kerentanan), planner memanggil *tool* ML yang terdaftar.
4. **Validasi & Guardrail Metodologi**: Backend (`Pydantic`) memeriksa:
   * Semua *field* dan operator valid serta ada di katalog.
   * Tidak ada permintaan kolom terlarang/identifier individu (`URUT`, `URUTAN`, `PSU`, `SSU`).
   * Tidak ada pencampuran baris antara tabel Sakernas dan Susenas.
5. **Kompilasi & Eksekusi Tertimbang**: Compiler menghasilkan SQL DuckDB berparameter dengan pembobotan otomatis (`SUM(WEIGHT)` / `SUM(WERT)` / `SUM(WEIND)`) sekaligus menghitung jumlah observasi mentah (`n`).
6. **Penyaringan Privasi (SDC) & Reliabilitas**: Baris agregat dengan `n < 30` (ambang batas dapat dikonfigurasi) disupresi/ditandai peringatan keandalan sebelum dikirim ke tahap narasi dan visualisasi.
7. **Narasi, Visualisasi Adaptif & Audit Trail**:
   * Modul narrator menyusun jawaban formal Bahasa Indonesia yang **hanya merujuk pada tabel agregat aman**.
   * Modul visualisasi memilih tipe grafik terbaik secara otomatis (bar, stacked bar, quadrant scatter, radar, choropleth 12 kab/kota Riau, atau grafik kontribusi SHAP).
   * UI menampilkan panel **Transparansi & Sumber Data** (definisi resmi variabel, SQL terkompilasi, penimbang yang dipakai, dan `n`) serta menyimpan log kueri ke basis data audit.

### C. Contoh Alur Konkret

**Pertanyaan pengguna:**
> *"Bandingkan persentase pekerja di Kota Pekanbaru dan Kab. Kepulauan Meranti yang menggunakan internet di pekerjaan utama tetapi belum memiliki jaminan kesehatan dari tempat kerja."*

**1. JSON Query DSL yang dihasilkan LLM:**
```json
{
  "dataset": "sakernas_202408",
  "metric": "weighted_percentage",
  "weight_column": "WEIGHT",
  "filters": [
    { "field": "KODE_PROV", "op": "eq", "value": "14" },
    { "field": "KODE_KAB", "op": "in", "value": ["71", "10"] },
    { "field": "R10A", "op": "eq", "value": 1 }
  ],
  "group_by": ["KODE_KAB"],
  "condition": {
    "logic": "AND",
    "rules": [
      { "field": "R20A4", "op": "eq", "value": 1 },
      { "field": "R25A", "op": "eq", "value": 2 }
    ]
  },
  "min_sample_threshold": 30
}
```

**2. Output ke pengguna:**
* Ringkasan narasi terverifikasi (angka berasal dari DuckDB).
* Grafik perbandingan Pekanbaru vs Kepulauan Meranti dengan penanda reliabilitas sampel.
* Sitasi resmi definisi variabel `R10A`, `R20A4`, dan `R25A` dari kuesioner Sakernas Agustus 2024.
* Audit trail lengkap (JSON DSL, SQL DuckDB terkompilasi, bobot `WEIGHT`, dan jumlah observasi `n`).

---

## 6. Kolaborasi Tim (RPL + KCV) & Kontrak Integrasi

Agar pengembangan berjalan paralel tanpa *bottleneck*, arsitektur dipisahkan dengan **3 kontrak JSON bersama**:

```mermaid
flowchart LR
    subgraph RPL ["Jalur RPL (Sistem & Data)"]
        A["ETL DBF -> Parquet/DuckDB"] --> B["catalog.json"]
        D["Validator & Weighted Compiler"] --> E["DuckDB + SDC Guardrail"]
        E --> F["FastAPI + Audit Log + Docker"]
    end

    subgraph KCV ["Jalur KCV (Cerdas & Visual)"]
        G["Hybrid RAG + LLM Planner"] --> H["JSON Query DSL"]
        I["ML Clustering / SHAP Tool"]
        J["Adaptive Chart & GeoJSON Engine"]
    end

    B -- "Kontrak 1: Semantic Catalog" --> G
    H -- "Kontrak 2: query_dsl.schema.json" --> D
    E -- "Kontrak 3: insight_response.json" --> J
    E -- "Data / Fitur Terkelola" --> I
    I --> J
    J --> F
```

| Domain | Fokus Utama | Tanggung Jawab Teknis |
| :--- | :--- | :--- |
| **RPL** *(Rekayasa Perangkat Lunak)* | Arsitektur, Data Engineering, Verifikasi & Platform | ETL `.dbf` → Parquet/DuckDB, `catalog.json`, skema & validator JSON DSL, *weighted SQL compiler*, SDC guardrail, FastAPI, *audit trail*, integrasi frontend, pengujian keamanan/performa, Docker Compose |
| **KCV** *(Komputasi Cerdas & Visualisasi)* | AI/NLP, Pemodelan ML & Visual Analytics | *Chunking* & *hybrid retrieval* (BM25 + vector) dokumen BPS, *prompt engineering* DSL & evaluasi IR/NLP, modul *clustering* tipologi 12 kab/kota Riau / prediksi kerentanan + **SHAP**, *adaptive chart recommendation* & peta choropleth Riau |

**3 Kontrak Bersama (folder `contracts/`):**
1. `catalog.json` — kamus metadata resmi seluruh variabel, label, kategori, dan kolom penimbang.
2. `query_dsl.schema.json` — kontrak format kueri antara LLM planner (KCV) dan validator/compiler (RPL).
3. `insight_response.schema.json` — format keluaran agregat aman + hasil ML/SHAP + rekomendasi visual + sitasi ke UI.

---

## 7. Tech Stack

| Lapisan | Teknologi | Peran |
| :--- | :--- | :--- |
| **Data & ETL** | Python, Polars, `dbfread`, **DuckDB**, Apache Parquet | Pemrosesan cepat ratusan MB mikrodata `.dbf` tanpa overhead DB server berat |
| **Backend & Validation** | **FastAPI**, Pydantic v2 | REST API (OpenAPI), validasi ketat Query DSL, *audit trail*, SDC guardrail |
| **RAG & AI** | ChromaDB / Qdrant, BM25, Adapter LLM (Cloud API / Ollama lokal) | Hybrid retrieval dokumen BPS & fleksibilitas deployment *on-premise* |
| **ML & Visualisasi** | scikit-learn, LightGBM/XGBoost, **SHAP**, GeoJSON | Klasterisasi wilayah, pemodelan kerentanan explainable, peta Riau |
| **Frontend** | **Next.js (TypeScript)**, Tailwind CSS, ECharts / Recharts | Antarmuka chat analitik, visualisasi adaptif, panel transparansi, katalog variabel |
| **Database Audit** | SQLite (dev) / PostgreSQL (staging/prod) | Penyimpanan riwayat kueri, DSL, SQL, sitasi, dan umpan balik pengguna |
| **Deployment** | Docker & Docker Compose | Kemudahan replikasi dan deployment di lingkungan Diskominfotik |

---

## 8. Rencana Struktur Repository

```text
PolicyCopilot-Riau/
├── contracts/                  # Kontrak JSON Schema bersama (RPL & KCV)
│   ├── catalog.json            # Dihasilkan ETL dari metadata BPS (non-mikrodata)
│   ├── query_dsl.schema.json
│   └── insight_response.schema.json
├── etl/                        # [RPL] Pipeline DBF -> Parquet/DuckDB & metadata parser
├── backend/                    # [RPL] FastAPI, Pydantic DSL validator, weighted compiler, SDC, audit log
├── ai_rag/                     # [KCV] PDF chunking, hybrid retrieval, LLM planner & evaluator
├── ml_analytics/               # [KCV] Clustering tipologi wilayah, model risiko & SHAP
├── viz/                        # [KCV] Adaptive chart recommendation & GeoJSON Riau helpers
├── frontend/                   # [Kolaborasi] Web UI (Next.js + ECharts/Recharts)
├── samples/                    # Data mock/agregat sintetis untuk development & demo aman
├── tests/                      # Unit test, uji DSL, uji SDC/security, benchmark performa
├── docs/                       # Proposal KP, diagram arsitektur, panduan instalasi & evaluasi
├── data/                       # [GITIGNORED] Mikrodata DBF, Parquet, DuckDB & indeks lokal
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

---

## 9. Strategi Pengujian & Evaluasi

* **Akurasi AI & Retrieval (KCV):** Evaluasi pada *Golden Test Set* (25–30 pertanyaan kebijakan berjenjang) menggunakan metrik `Recall@K`, `MRR`, *DSL Validity / Exact-Match Rate*, dan *Faithfulness*.
* **Validasi Statistik (RPL):** Verifikasi silang 5–10 indikator keluaran sistem terhadap angka publikasi resmi **BPS Provinsi Riau 2024**.
* **Keamanan & Privasi (RPL):** Uji *prompt injection*, upaya akses kolom individu (`URUT`/`URUTAN`), larangan *row-level join* Sakernas–Susenas, dan kepatuhan ambang supresi SDC (`n < 30`).
* **Performa (RPL):** Benchmark latensi pembacaan langsung `.dbf` dibandingkan Parquet/DuckDB.
* **Kegunaan & Visual (RPL + KCV):** Uji penerimaan pengguna (UAT / *task completion* & SUS) bersama staf Diskominfotik.

---

## 10. Roadmap Pengembangan (6 Minggu)

| Minggu | Target RPL | Target KCV | Sinkronisasi Tim |
| :---: | :--- | :--- | :--- |
| **1** | Setup repo, `.gitignore`, ETL `.dbf` → Parquet/DuckDB, `catalog.json` | Ekstraksi & *chunking* PDF BPS, eksplorasi fitur ML & GeoJSON Riau | Finalisasi 3 kontrak JSON & *mock fixture* |
| **2** | Validator Pydantic, *Weighted SQL Compiler*, SDC Guardrail + unit test | Hybrid RAG (BM25 + Vector) & *prompt* JSON DSL generator | Uji *end-to-end* 10 pertanyaan dasar |
| **3** | FastAPI endpoints, *Audit Trail*, integrasi *tool* ML | Training & evaluasi clustering/model kerentanan + SHAP + rule chart | Integrasi *tool* ML ke Copilot |
| **4** | Integrasi UI chat, panel Audit/Sumber, halaman Katalog Variabel | Integrasi komponen visualisasi adaptif, peta choropleth & grafik SHAP | Uji staging lokal terpadu |
| **5** | Uji keamanan/SDC, benchmark performa, validasi ke publikasi BPS | Evaluasi *Golden Test Set* & keterbacaan visualisasi | UAT singkat bersama Diskominfotik |
| **6** | Finalisasi Docker Compose, dokumentasi arsitektur & API | Finalisasi laporan eksperimen AI/ML & panduan interpretasi visual | Gladi bersih demo & serah terima |

---

## 11. Kebijakan Keamanan Data & `.gitignore`

Pastikan aturan berikut **wajib aktif** sebelum melakukan *commit* pertama:

```gitignore
# Mikrodata & hasil olahan lokal (DILARANG masuk repository publik)
data/
Transaksi*/
*.dbf
*.DBF
*.parquet
*.duckdb
*.duckdb.wal
*.sav
*.dta

# Vector DB lokal & file sensitif
chroma_db/
.env
*.key

# Python / Node artifacts
__pycache__/
.venv/
node_modules/
.next/
```

---

## 12. Panduan Menjalankan Secara Lokal *(Rencana Alur)*

> *Bagian ini akan diperbarui seiring penyelesaian masing-masing modul.*

1. **Clone repository:**
   ```bash
   git clone https://github.com/aleaprilian/PolicyCopilot-Riau.git
   cd PolicyCopilot-Riau
   ```
2. **Siapkan berkas data secara lokal** (di luar Git) ke dalam folder `data/raw/` sesuai struktur transaksi Sakernas Agustus 2024 & Susenas Maret 2024.
3. **Salin konfigurasi environment:**
   ```bash
   cp .env.example .env
   ```
4. **Jalankan pipeline ETL & indexing** *(akan disediakan pada folder `etl/` dan `ai_rag/`)* untuk membentuk berkas Parquet/DuckDB, `contracts/catalog.json`, dan indeks vektor PDF.
5. **Jalankan seluruh layanan via Docker Compose** *(setelah konfigurasi `docker-compose.yml` selesai)*:
   ```bash
   docker compose up --build
   ```

---

## 13. Tim Pengembang

* **Rekayasa Perangkat Lunak (RPL):** [@aleaprilian](https://github.com/aleaprilian) — Arsitektur Sistem, ETL & Semantic Layer, Verified Query Engine, SDC Guardrail, API & Deployment.
* **Komputasi Cerdas & Visualisasi (KCV):** [@m-yvemofirmansyah](https://github.com/m-yvemofirmansyah) — Hybrid RAG & NLP Evaluation, Pemodelan ML/XAI (SHAP), dan Visualisasi Adaptif.

---

## 14. Disclaimer

Proyek ini dikembangkan untuk keperluan akademik **Kerja Praktek (KP)** di **Diskominfotik**. Data mikro Sakernas Agustus 2024 dan Susenas Maret 2024 bersumber dari **Badan Pusat Statistik (BPS)** dan digunakan sesuai ketentuan layanan mikrodata; repository ini **tidak mendistribusikan ulang** data mentah individu.
