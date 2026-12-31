# Frontend Web (`frontend/`) — Next.js + TypeScript + Tailwind + Recharts

Antarmuka web **PolicyCopilot Riau** yang terhubung langsung ke REST API FastAPI (`backend/`) dengan palet *civic teal/amber* yang ramah *colorblind*.

## Halaman Utama
- **`/` (`Analitik & Copilot`)** — 5 template kebijakan nyata Provinsi Riau (termasuk demo blokir `URUTAN`), **Guided Query Builder**, **Editor JSON DSL** (dengan tombol *Validasi & Preview SQL*), visualisasi adaptif (`Recharts`), dan **Panel Transparansi ("Kenapa Angka Ini?")** lengkap dengan sitasi BPS, ekspor CSV aman, SQL DuckDB, JSON DSL, serta feedback 👍/👎.
- **`/catalog`** — pencarian & filter variabel di seluruh 7 dataset Sakernas/Susenas (*null-rate bar* & *value labels*).
- **`/audit`** — Audit Trail SPBE (termasuk kueri `rejected_guardrail`).
- **`/admin`** — khusus `role: admin`: ringkasan statistik audit, Dataset Registry, pengaturan ambang SDC dinamis, dan pembuatan akun OPD.
- **`/login`** — autentikasi JWT (`POST /api/v1/auth/login`).

## Menjalankan Lokal
```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```
Buka `http://localhost:3000` (pastikan FastAPI backend juga berjalan di `http://127.0.0.1:8000`).

> **Catatan untuk jalur KCV:** Komponen visualisasi adaptif lanjutan (seperti peta choropleth 12 kab/kota Riau & grafik kontribusi SHAP) dapat ditambahkan langsung di `src/components/InsightChart.tsx` mengikuti `contracts/insight_response.schema.json`.
