# Panduan Kontribusi — PolicyCopilot Riau

Panduan ringkas kolaborasi **RPL (`@aleaprilian`)** dan **KCV (`@m-yvemofirmansyah`)**.

## 1. Alur Branching

```text
main          (stabil & terlindungi — hanya menerima PR dari dev)
  └── dev     (integrasi harian — menerima PR dari branch fitur)
        ├── feat/backend-*   (RPL)
        ├── feat/frontend-*  (RPL / KCV)
        ├── feat/ai-rag-*    (KCV)
        ├── feat/ml-*        (KCV)
        └── feat/viz-*       (KCV)
```

* **Jangan push langsung ke `main`.**
* Buat branch fitur baru dari `dev`, lalu buka **Pull Request** ke `dev`.
* Setelah integrasi stabil dan CI hijau, buka Pull Request dari `dev` ke `main`.

## 2. Aturan Kontrak Bersama (`contracts/`)
* `contracts/catalog.json`, `contracts/query_dsl.schema.json`, dan `contracts/insight_response.schema.json` adalah kontrak antara backend (RPL) dan AI/Visualisasi (KCV).
* Setiap perubahan skema wajib didiskusikan bersama dan lolos `pytest -v`.

## 3. Keamanan Data BPS (Wajib)
* **Dilarang keras** meng-commit file `.dbf`, `.parquet`, `.duckdb`, `.env`, atau data baris individu responden.
* CI otomatis menolak PR jika berkas terlarang terdeteksi di Git.

## 4. Menjalankan Cek Lokal Sebelum Push
```powershell
.\.venv\Scripts\python.exe -m compileall -q etl backend tests
.\.venv\Scripts\python.exe -m pytest -v
```
