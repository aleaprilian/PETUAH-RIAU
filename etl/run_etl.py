"""CLI entrypoint for PolicyCopilot Riau offline ETL pipeline.

Usage:
    python -m etl.run_etl
    python -m etl.run_etl --skip-convert
"""

from __future__ import annotations

import argparse
import time

from etl.build_catalog import build_semantic_catalog
from etl.config import discover_source_files, get_config
from etl.convert_dbf import build_duckdb, convert_all_dbf


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Convert Sakernas & Susenas DBF files to Parquet/DuckDB and build catalog.json"
    )
    parser.add_argument(
        "--skip-convert",
        action="store_true",
        help="Gunakan file Parquet yang sudah ada dan bangun ulang DuckDB + catalog.json saja.",
    )
    args = parser.parse_args()

    t_start = time.perf_counter()
    cfg = get_config()
    print(f"[ETL] Sumber BPS   : {cfg.source_dir}")
    print(f"[ETL] Parquet dir  : {cfg.parquet_dir}")
    print(f"[ETL] DuckDB path  : {cfg.duckdb_path}")
    print(f"[ETL] Catalog path : {cfg.catalog_path}")

    sources = discover_source_files(cfg.source_dir)
    print(f"[ETL] Ditemukan {len(sources)} berkas sumber (9 DBF + 6 metadata Excel).")

    # Step 1: DBF -> Parquet
    stats = convert_all_dbf(sources, cfg.parquet_dir, overwrite=not args.skip_convert)
    total_dbf = sum(s.dbf_mb for s in stats)
    total_pq = sum(s.parquet_mb for s in stats)
    print("\n[ETL] Hasil konversi DBF -> Parquet (ZSTD):")
    for s in stats:
        ratio = (s.parquet_mb / s.dbf_mb * 100) if s.dbf_mb else 0
        print(
            f"  - {s.name:<18} | {s.rows:>8,} rows | {s.columns:>3} cols | "
            f"{s.dbf_mb:>6.2f} MB -> {s.parquet_mb:>5.2f} MB ({ratio:>4.1f}%) | {s.seconds:>5.2f}s"
        )
    print(f"  TOTAL: {total_dbf:.2f} MB -> {total_pq:.2f} MB")

    # Step 2: Build DuckDB analytical views + join integrity assertions
    t_db = time.perf_counter()
    counts = build_duckdb(
        sources=sources,
        parquet_dir=cfg.parquet_dir,
        duckdb_path=cfg.duckdb_path,
        default_province_code=cfg.default_province_code,
    )
    print(f"\n[ETL] DuckDB analytical views berhasil dibangun ({time.perf_counter() - t_db:.2f}s):")
    for view_name, cnt in counts.items():
        print(f"  - {view_name:<24} : {cnt:>8,} rows")

    # Step 3: Build Semantic Schema Catalog JSON (metadata only — zero raw rows!)
    t_cat = time.perf_counter()
    catalog = build_semantic_catalog(
        sources=sources,
        duckdb_path=cfg.duckdb_path,
        catalog_path=cfg.catalog_path,
        default_province_code=cfg.default_province_code,
    )
    print(
        f"\n[ETL] Semantic catalog selesai ({time.perf_counter() - t_cat:.2f}s): "
        f"{len(catalog['datasets'])} dataset, {len(catalog['regions'])} kab/kota Riau -> {cfg.catalog_path}"
    )
    print(f"[ETL] SELESAI dalam {time.perf_counter() - t_start:.2f}s.")


if __name__ == "__main__":
    main()
