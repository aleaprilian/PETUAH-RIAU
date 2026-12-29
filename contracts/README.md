# Kontrak Integrasi (`contracts/`)

Folder ini berisi **sumber kebenaran tunggal (*single source of truth*)** antara jalur **RPL** dan **KCV**.
Setiap perubahan skema di sini **wajib melalui diskusi/PR bersama** agar tidak mematahkan modul lain.

| Berkas | Pembuat Utama | Konsumen Utama | Fungsi |
| :--- | :--- | :--- | :--- |
| `catalog.json` | RPL (`etl/build_catalog.py`) | KCV (`ai_rag/`, `ml_analytics/`) & RPL (`backend/`) | Katalog metadata resmi variabel Sakernas & Susenas Riau 2024 (bebas mikrodata) |
| `query_dsl.schema.json` | Bersama (RPL + KCV) | KCV (LLM Planner) → RPL (Validator & Compiler) | Format kueri JSON terstruktur yang menggantikan SQL bebas |
| `insight_response.schema.json` | Bersama (RPL + KCV) | RPL (Backend Engine) → KCV (Adaptive Viz) & UI | Format respons agregat aman (dengan status SDC, sitasi, ML insight, audit trail) |
