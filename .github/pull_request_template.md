## Ringkasan Perubahan
- 

## Jalur / Modul Terdampak
- [ ] `contracts/` *(perubahan kontrak JSON sudah didiskusikan RPL + KCV)*
- [ ] `etl/` (RPL)
- [ ] `backend/` (RPL)
- [ ] `ai_rag/` (KCV)
- [ ] `ml_analytics/` (KCV)
- [ ] `viz/` (KCV)
- [ ] `frontend/` (Kolaborasi)
- [ ] `docs/` / lainnya

## Checklist Sebelum Merge
- [ ] Branch target sesuai alur (`feat/*` → `dev`, atau `dev` → `main`)
- [ ] Tidak ada file mikrodata BPS (`.dbf`, `.parquet`, `.duckdb`), `.env`, atau data individu yang ikut ter-commit
- [ ] Pengujian lokal (`pytest -v`) lulus
- [ ] Jika menyentuh `QueryDSL` atau `InsightResponse`, contoh di `samples/` tetap valid
