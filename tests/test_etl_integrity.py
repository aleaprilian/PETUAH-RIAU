"""Integration checks on locally built DuckDB analytical views (skipped if not built)."""

from __future__ import annotations

import duckdb
import pytest

from etl.config import get_config


def _con_or_skip() -> duckdb.DuckDBPyConnection:
    cfg = get_config()
    if not cfg.duckdb_path.exists():
        pytest.skip("DuckDB lokal belum dibangun; jalankan `python -m etl.run_etl`.")
    return duckdb.connect(str(cfg.duckdb_path), read_only=True)


def test_riau_region_coverage_all_datasets() -> None:
    con = _con_or_skip()
    try:
        views = [
            "sakernas_202408",
            "susenas_rt_202403",
            "susenas_ind_202403",
            "susenas_mig_202403",
            "susenas_blok41_202403",
            "susenas_blok42_202403",
            "susenas_blok43_202403",
        ]
        for v in views:
            cnt_reg = con.execute(f"SELECT COUNT(DISTINCT KODE_WILAYAH) FROM {v}").fetchone()[0]
            null_name = con.execute(f"SELECT COUNT(*) FROM {v} WHERE NAMA_KAB IS NULL").fetchone()[0]
            assert cnt_reg == 12, f"{v}: expected 12 kab/kota Riau, got {cnt_reg}"
            assert null_name == 0, f"{v}: found {null_name} rows without NAMA_KAB mapping"
    finally:
        con.close()


def test_expected_row_counts_after_joins() -> None:
    con = _con_or_skip()
    try:
        expected = {
            "sakernas_202408": 18_752,
            "susenas_rt_202403": 8_334,
            "susenas_ind_202403": 30_655,
            "susenas_mig_202403": 8_334,
            "susenas_blok41_202403": 430_751,
            "susenas_blok42_202403": 341_860,
            "susenas_blok43_202403": 8_334,
        }
        for v, exp_n in expected.items():
            actual = con.execute(f"SELECT COUNT(*) FROM {v}").fetchone()[0]
            assert actual == exp_n, f"{v}: expected {exp_n}, got {actual}"
    finally:
        con.close()
