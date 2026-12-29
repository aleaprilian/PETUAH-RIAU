# ETL & Semantic Catalog (`etl/`) — Jalur RPL

Pipeline offline untuk mengolah mikrodata mentah `.dbf` (Sakernas Agustus 2024 & Susenas Maret 2024 Provinsi Riau) menjadi format kolumnar cepat (**Parquet + DuckDB**) serta menghasilkan **`contracts/catalog.json`** (metadata murni, tanpa baris data individu).

## Komponen
- `config.py` — pembacaan `.env` dan deteksi berkas sumber BPS.
- `dbf_reader.py` — pembaca biner dBASE III streaming ke `PyArrow` + kompresi Parquet (`ZSTD`).
- `convert_dbf.py` — konversi 9 berkas `.dbf` dan pembangunan *analytical views* DuckDB dengan:
  - Normalisasi geografis (`KODE_WILAYAH` 4 digit, `NAMA_KAB`, `TIPE_DAERAH`).
  - *Join integrity assertions* (Sakernas `part1` ↔ `part2` via `URUTAN`, Susenas `ind1` ↔ `ind2` via `(URUT, R401)` — bukan posisional!, `kor_rt` ↔ `blok43` via `URUT`).
  - Penyertaan kolom penimbang `WERT` & `WEIND` ke view `susenas_rt_202403` dan `susenas_ind_202403`.
- `build_catalog.py` — parser metadata `.xlsx`/`.xls` (`Layout Sakernas`, `Metadata KOR`, `Metadata BLOK41–43`, `Master Wilayah`) menjadi `contracts/catalog.json` dengan flag `is_restricted` untuk identifier individu & desain sampel.
- `run_etl.py` — CLI entrypoint tunggal.

## Cara Menjalankan
```powershell
python -m venv .venv
.\.venv\Scripts\pip.exe install -r etl/requirements.txt
.\.venv\Scripts\python.exe -m etl.run_etl
```

Gunakan `--skip-convert` bila file Parquet sudah ada dan hanya ingin membangun ulang DuckDB & `catalog.json`:
```powershell
.\.venv\Scripts\python.exe -m etl.run_etl --skip-convert
```
