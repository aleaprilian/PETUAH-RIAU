# Panduan Hybrid RAG dengan PostgreSQL + `pgvector` (Jalur KCV)

Repository ini memakai **PostgreSQL 16 + `pgvector`** sebagai **satu-satunya** database operasional & *vector store* (tidak perlu install ChromaDB atau Qdrant terpisah).

## 1. Menjalankan PostgreSQL + `pgvector` Lokal
```powershell
docker compose up -d postgres
.\.venv\Scripts\python.exe -m backend.db.migrate
.\.venv\Scripts\python.exe -m backend.db.seed
```

## 2. Tabel Knowledge Base (`document_chunks`)
Didefinisikan di [001_initial_pgvector.sql](../backend/db/migrations/001_initial_pgvector.sql):
* `dataset_id` — relasi opsional ke `dataset_registry` (mis. `sakernas_202408`).
* `source_document` — nama PDF kuesioner/konsep definisi BPS.
* `section_title`, `variable_code`, `page_number` — untuk sitasi akurat ke UI!
* `content` — potongan teks definisi (dilarang memasukkan baris responden individu!).
* `content_tsv` — kolom `TSVECTOR` otomatis (index **GIN**) untuk pencarian leksikal/keyword.
* `embedding` — kolom `vector(768)` (index **HNSW cosine**) untuk pencarian semantik.

> **Catatan dimensi embedding:** Default kolom saat ini **768 dimensi** (cocok untuk `intfloat/multilingual-e5-base`, `nomic-embed-text`, atau `text-embedding-004`). Bila memilih model berdimensi lain (mis. 384 / 1024 / 1536), kabari tim RPL agar dibuatkan file migrasi `002_*.sql` baru — **jangan edit migrasi `001`**.

## 3. Contoh Pemakaian dari Python (Repository Sudah Siap!)
```python
from backend.config import get_backend_config
from backend.db.pool import create_pool
from backend.db.repositories import PostgresRepository

cfg = get_backend_config()
pool = create_pool(cfg.database_url)
repo = PostgresRepository(pool)

# Simpan potongan PDF + embedding
repo.insert_document_chunk(
    dataset_id="sakernas_202408",
    source_document="Kuesioner Sakernas Agustus 2024.pdf",
    variable_code="R20A4",
    section_title="Pemanfaatan Teknologi Digital",
    page_number=12,
    content="Penggunaan internet di pekerjaan utama selama sebulan terakhir.",
    embedding=vec_768,  # list[float] panjang 768
)

# Hybrid Search (FTS + pgvector cosine digabung dengan Reciprocal Rank Fusion / RRF)
results = repo.hybrid_search_chunks(
    query_text="pekerja pakai internet saat bekerja",
    query_embedding=query_vec_768,
    dataset_id="sakernas_202408",
    top_k=5,
)
pool.close()
```

## 4. Evaluasi IR yang Disarankan untuk Laporan KCV
Bandingkan 3 mode pada *Golden Test Set*:
1. **Lexical-only** (`query_embedding=None`, hanya `content_tsv`).
2. **Vector-only** (`embedding <=> query_vec`).
3. **Hybrid RRF** (`repo.hybrid_search_chunks(...)`) — ukur **`Recall@K`** & **`MRR`**.
