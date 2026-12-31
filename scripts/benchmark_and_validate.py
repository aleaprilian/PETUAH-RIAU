"""Reproducible performance benchmark (raw DBF vs Parquet/DuckDB) & statistical validation.

Outputs ONLY aggregated metrics, timings, and storage sizes to `docs/BENCHMARK_AND_VALIDATION.md`.
ZERO raw respondent rows are ever written to the report.

Usage:
    python -m scripts.benchmark_and_validate
"""

from __future__ import annotations

import statistics
import time
from datetime import datetime, timezone
from pathlib import Path

import duckdb

from backend.config import get_backend_config
from backend.dsl_models import QueryDSL
from backend.engine import PolicyQueryEngine
from etl.config import discover_source_files, get_config as get_etl_config
from etl.dbf_reader import iter_dbf_tables

REPO_ROOT = Path(__file__).resolve().parent.parent
REPORT_PATH = REPO_ROOT / "docs" / "BENCHMARK_AND_VALIDATION.md"


def _time_raw_dbf_scan(dbf_path: Path, agg_col: str, runs: int = 3) -> tuple[float, int]:
    """Read raw DBF via streaming reader and compute unweighted sum/count of agg_col."""
    times: list[float] = []
    rows_seen = 0
    for _ in range(runs):
        t0 = time.perf_counter()
        total_rows = 0
        acc = 0.0
        for tbl in iter_dbf_tables(dbf_path, chunk_size=50_000):
            total_rows += tbl.num_rows
            if agg_col in tbl.column_names:
                col_sum = sum(v for v in tbl[agg_col].to_pylist() if isinstance(v, (int, float)))
                acc += col_sum
        elapsed_ms = (time.perf_counter() - t0) * 1000
        times.append(elapsed_ms)
        rows_seen = total_rows
    return round(statistics.median(times), 2), rows_seen


def _time_duckdb_query(duckdb_path: Path, sql: str, runs: int = 5) -> float:
    """Measure median execution time (ms) of a DuckDB analytical query."""
    times: list[float] = []
    con = duckdb.connect(str(duckdb_path), read_only=True)
    try:
        # Warm-up run
        con.execute(sql).fetchall()
        for _ in range(runs):
            t0 = time.perf_counter()
            con.execute(sql).fetchall()
            times.append((time.perf_counter() - t0) * 1000)
    finally:
        con.close()
    return round(statistics.median(times), 2)


def _time_dsl_pipeline(engine: PolicyQueryEngine, q: str, dsl_dict: dict, runs: int = 3) -> tuple[float, dict]:
    """Measure full PolicyQueryEngine pipeline (validate + compile + DuckDB + SDC + JSON Schema)."""
    dsl = QueryDSL.model_validate(dsl_dict)
    times: list[float] = []
    last_res: dict = {}
    for _ in range(runs):
        t0 = time.perf_counter()
        last_res = engine.execute(q, dsl, llm_provider="benchmark")
        times.append((time.perf_counter() - t0) * 1000)
    return round(statistics.median(times), 2), last_res


def main() -> None:
    etl_cfg = get_etl_config()
    be_cfg = get_backend_config()
    sources = discover_source_files(etl_cfg.source_dir)

    # 1. Storage comparison (DBF vs ZSTD Parquet)
    storage_keys = [
        "sakernas_part1",
        "sakernas_part2",
        "susenas_kor_rt",
        "susenas_kor_ind1",
        "susenas_kor_ind2",
        "susenas_kor_mig",
        "susenas_blok41",
        "susenas_blok42",
        "susenas_blok43",
    ]
    storage_rows: list[tuple[str, float, float, float]] = []
    tot_dbf = 0.0
    tot_pq = 0.0
    for k in storage_keys:
        dbf_mb = sources[k].stat().st_size / (1024 * 1024)
        pq_mb = (etl_cfg.parquet_dir / f"{k}.parquet").stat().st_size / (1024 * 1024)
        saving = (1 - pq_mb / dbf_mb) * 100 if dbf_mb else 0.0
        storage_rows.append((k, dbf_mb, pq_mb, saving))
        tot_dbf += dbf_mb
        tot_pq += pq_mb

    # 2. Query latency benchmark: raw DBF scan vs DuckDB/Parquet
    bench_cases = [
        (
            "Sakernas Agt 2024 (part1, 18.752 baris)",
            sources["sakernas_part1"],
            "R16_1",
            "SELECT KODE_WILAYAH, COUNT(*), SUM(WEIGHT) FROM sakernas_202408 GROUP BY KODE_WILAYAH",
        ),
        (
            "Susenas KOR IND1 (30.655 baris)",
            sources["susenas_kor_ind1"],
            "R407",
            "SELECT R102, COUNT(*), AVG(R407) FROM raw_susenas_kor_ind1 GROUP BY R102",
        ),
        (
            "Susenas BLOK42 (341.860 baris)",
            sources["susenas_blok42"],
            "SEBULAN",
            "SELECT KODE_WILAYAH, COUNT(*), SUM(SEBULAN * WERT) FROM susenas_blok42_202403 GROUP BY KODE_WILAYAH",
        ),
        (
            "Susenas BLOK41 (430.751 baris)",
            sources["susenas_blok41"],
            "KALORI",
            "SELECT KODE_WILAYAH, COUNT(*), SUM(KALORI * WERT) FROM susenas_blok41_202403 GROUP BY KODE_WILAYAH",
        ),
    ]
    perf_rows: list[tuple[str, int, float, float, float]] = []
    for label, dbf_path, col, duck_sql in bench_cases:
        dbf_ms, n_rows = _time_raw_dbf_scan(dbf_path, col, runs=3)
        duck_ms = _time_duckdb_query(be_cfg.duckdb_path, duck_sql, runs=5)
        speedup = dbf_ms / duck_ms if duck_ms > 0 else 0.0
        perf_rows.append((label, n_rows, dbf_ms, duck_ms, speedup))

    # 3. Full Verified Query Engine pipeline benchmark (using SQLite tmp audit for cleanliness)
    from backend.config import BackendConfig
    import tempfile

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        bench_cfg = BackendConfig(
            repo_root=be_cfg.repo_root,
            duckdb_path=be_cfg.duckdb_path,
            catalog_path=be_cfg.catalog_path,
            response_schema_path=be_cfg.response_schema_path,
            audit_db_path=Path(td) / "bench_audit.db",
            database_url=None,
            db_pool_min=1,
            db_pool_max=2,
            jwt_secret_key="b" * 40,
            jwt_algorithm="HS256",
            jwt_expire_minutes=60,
            min_sample_threshold=30,
            low_sample_warning_threshold=50,
            default_province_code="14",
            cors_origins=("http://localhost:3000",),
        )
        engine = PolicyQueryEngine(bench_cfg)

        e2e_cases = [
            (
                "Sakernas — % Pekerja Digital Tanpa Jaminan Kesehatan (12 Kab/Kota)",
                {
                    "intent": "compare_regions",
                    "datasets": ["sakernas_202408"],
                    "metric": {
                        "type": "weighted_percentage",
                        "weight_column": "WEIGHT",
                        "numerator_condition": {
                            "logic": "AND",
                            "rules": [
                                {"field": "R20A4", "op": "eq", "value": 3},
                                {"field": "R25A", "op": "eq", "value": 2},
                            ],
                        },
                    },
                    "filters": [{"field": "R10A", "op": "eq", "value": 1}],
                    "group_by": ["KODE_WILAYAH"],
                    "limit": 12,
                },
            ),
            (
                "Susenas BLOK43 — Rata-rata Pengeluaran per Kapita (12 Kab/Kota)",
                {
                    "intent": "compare_regions",
                    "datasets": ["susenas_blok43_202403"],
                    "metric": {"type": "weighted_mean", "target_field": "KAPITA"},
                    "group_by": ["KODE_WILAYAH"],
                    "limit": 12,
                },
            ),
            (
                "Susenas BLOK43 — Median Kalori per Kapita (Provinsi Riau)",
                {
                    "intent": "aggregate_query",
                    "datasets": ["susenas_blok43_202403"],
                    "metric": {"type": "weighted_median", "target_field": "KALORI_KAP"},
                },
            ),
            (
                "Cross-Survey — Sakernas (Internet Kerja) x Susenas (KAPITA)",
                {
                    "intent": "cross_survey_compare",
                    "datasets": ["sakernas_202408", "susenas_blok43_202403"],
                    "metric": {"type": "cross_survey_indicators"},
                    "cross_survey_spec": {
                        "join_level": "KODE_WILAYAH",
                        "indicators": [
                            {
                                "alias": "internet_work_pct",
                                "dataset": "sakernas_202408",
                                "metric": {
                                    "type": "weighted_percentage",
                                    "numerator_condition": {
                                        "logic": "AND",
                                        "rules": [{"field": "R20A4", "op": "eq", "value": 3}],
                                    },
                                },
                                "filters": [{"field": "R10A", "op": "eq", "value": 1}],
                            },
                            {
                                "alias": "avg_kapita",
                                "dataset": "susenas_blok43_202403",
                                "metric": {"type": "weighted_mean", "target_field": "KAPITA"},
                            },
                        ],
                    },
                    "limit": 12,
                },
            ),
        ]

        e2e_rows: list[tuple[str, float, str, int]] = []
        for label, dsl in e2e_cases:
            ms, res = _time_dsl_pipeline(engine, label, dsl, runs=3)
            e2e_rows.append((label, ms, res["status"], res["data_summary"]["total_sample_n"]))

        # 4. Statistical validation aggregates (Riau 2024 — weighted vs unweighted comparison!)
        con = duckdb.connect(str(be_cfg.duckdb_path), read_only=True)
        try:
            stat_checks = con.execute(
                """
                SELECT
                    COUNT(*)::BIGINT AS rt_n,
                    ROUND(SUM(WERT), 0)::BIGINT AS est_total_rt,
                    ROUND(SUM(WEIND), 0)::BIGINT AS est_total_jiwa,
                    ROUND(AVG(KAPITA), 2) AS unweighted_kapita,
                    ROUND(SUM(KAPITA * WERT) / SUM(WERT), 2) AS weighted_rt_kapita,
                    ROUND(SUM(KAPITA * WEIND) / SUM(WEIND), 2) AS weighted_ind_kapita,
                    ROUND(SUM(KALORI_KAP * WEIND) / SUM(WEIND), 2) AS weighted_kalori_kap,
                    ROUND(SUM(PROTE_KAP * WEIND) / SUM(WEIND), 2) AS weighted_protein_kap
                FROM susenas_blok43_202403
                """
            ).fetchone()
            sak_checks = con.execute(
                """
                SELECT
                    COUNT(*)::BIGINT AS ind_n,
                    ROUND(SUM(WEIGHT), 0)::BIGINT AS est_pop_15plus_or_samp,
                    ROUND(100.0 * SUM(CASE WHEN R10A = 1 THEN WEIGHT ELSE 0 END) / SUM(WEIGHT), 2) AS pct_bekerja_r10a,
                    ROUND(100.0 * SUM(CASE WHEN R10A = 1 AND R20A4 = 3 THEN WEIGHT ELSE 0 END)
                        / NULLIF(SUM(CASE WHEN R10A = 1 THEN WEIGHT ELSE 0 END), 0), 2) AS pct_pekerja_internet_r20a4
                FROM sakernas_202408
                """
            ).fetchone()
            # Top/bottom 3 regencies by weighted expenditure per capita (WEIND) — safe aggregates only
            top_kab = con.execute(
                """
                SELECT KODE_WILAYAH, NAMA_KAB,
                       COUNT(*) AS n,
                       ROUND(SUM(KAPITA * WEIND) / SUM(WEIND), 2) AS kapita_weind
                FROM susenas_blok43_202403
                GROUP BY KODE_WILAYAH, NAMA_KAB
                ORDER BY kapita_weind DESC
                """
            ).fetchall()
        finally:
            con.close()

    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    lines = [
        "# Benchmark Performa & Validasi Statistik — PolicyCopilot Riau",
        "",
        f"> Dihasilkan secara otomatis oleh `python -m scripts.benchmark_and_validate` pada **{ts}**.",
        "> Seluruh angka di bawah merupakan **metrik performa dan agregat tingkat provinsi/kabupaten** — **0 baris mikrodata individu**.",
        "",
        "---",
        "",
        "## 1. Perbandingan Ukuran Penyimpanan (`.dbf` Mentah vs Apache Parquet ZSTD)",
        "",
        "| Tabel | DBF Mentah (MB) | Parquet ZSTD (MB) | Penghematan |",
        "| :--- | ---: | ---: | ---: |",
    ]
    for name, dbf_mb, pq_mb, saving in storage_rows:
        lines.append(f"| `{name}` | {dbf_mb:.2f} | {pq_mb:.2f} | {saving:.1f}% |")
    tot_save = (1 - tot_pq / tot_dbf) * 100 if tot_dbf else 0.0
    lines.append(f"| **TOTAL (9 tabel)** | **{tot_dbf:.2f}** | **{tot_pq:.2f}** | **{tot_save:.1f}%** |")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 2. Benchmark Latensi Pemindaian & Agregasi (`.dbf` vs DuckDB/Parquet)",
            "",
            "Median waktu dari 3 eksekusi pemindaian DBF streaming dibandingkan 5 eksekusi kueri agregasi DuckDB *(setelah warm-up)*:",
            "",
            "| Dataset | Jumlah Baris | Scan DBF (ms) | DuckDB + Parquet (ms) | Speedup |",
            "| :--- | ---: | ---: | ---: | ---: |",
        ]
    )
    for label, n_rows, dbf_ms, duck_ms, speedup in perf_rows:
        lines.append(f"| {label} | {n_rows:,} | {dbf_ms:,.2f} | {duck_ms:,.2f} | **{speedup:,.1f}x** |")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 3. Latensi End-to-End *Verified Query Engine* (Validasi → SQL → DuckDB → SDC → JSON Schema → Audit)",
            "",
            "| Skenario Kueri | Median Latensi (ms) | Status | Total Sampel (`n`) |",
            "| :--- | ---: | :---: | ---: |",
        ]
    )
    for label, ms, status, n_tot in e2e_rows:
        lines.append(f"| {label} | {ms:,.2f} | `{status}` | {n_tot:,} |")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 4. Validasi Kewajaran Statistik & Dampak Pembobotan (Provinsi Riau 2024)",
            "",
            "Bagian ini digunakan untuk **verifikasi silang** terhadap publikasi resmi **BPS Provinsi Riau 2024** (*Provinsi Riau Dalam Angka / Susenas & Sakernas 2024*).",
            "",
            "### A. Susenas Maret 2024 (`susenas_blok43_202403`)",
            "| Indikator | Nilai | Catatan Metodologis |",
            "| :--- | ---: | :--- |",
            f"| Jumlah sampel rumah tangga (`n`) | {stat_checks[0]:,} | Observasi mentah |",
            f"| Estimasi rumah tangga Riau (`SUM(WERT)`) | {stat_checks[1]:,} | Menggunakan penimbang rumah tangga `WERT` |",
            f"| Estimasi penduduk Riau (`SUM(WEIND)`) | {stat_checks[2]:,} | Menggunakan penimbang individu `WEIND` |",
            f"| Rata-rata `KAPITA` **tanpa penimbang** | Rp {stat_checks[3]:,.2f} | Pembanding bias non-tertimbang |",
            f"| Rata-rata `KAPITA` **tertimbang `WERT`** | Rp {stat_checks[4]:,.2f} | Level rumah tangga |",
            f"| Rata-rata `KAPITA` **tertimbang `WEIND`** | Rp {stat_checks[5]:,.2f} | Level penduduk *(acuan umum BPS per kapita)* |",
            f"| Rata-rata konsumsi kalori (`WEIND`) | {stat_checks[6]:,.2f} kkal/hari | Bandingkan terhadap standar kecukupan energi 2.100 kkal |",
            f"| Rata-rata konsumsi protein (`WEIND`) | {stat_checks[7]:,.2f} gram/hari | Bandingkan terhadap standar kecukupan protein 57 gram |",
            "",
            "### B. Sakernas Agustus 2024 (`sakernas_202408`)",
            "| Indikator | Nilai | Catatan |",
            "| :--- | ---: | :--- |",
            f"| Jumlah sampel individu (`n`) | {sak_checks[0]:,} | Observasi mentah |",
            f"| Estimasi populasi tertimbang (`SUM(WEIGHT)`) | {sak_checks[1]:,} | Penimbang resmi `WEIGHT` |",
            f"| Proporsi bekerja (`R10A = 1`, tertimbang) | {sak_checks[2]:.2f}% | Dari seluruh individu dalam sampel tertimbang |",
            f"| Pekerja pengguna internet di pekerjaan utama (`R20A4 = 3`, kode Ya Sakernas) | {sak_checks[3]:.2f}% | Bersyarat `R10A = 1` *(catatan: BPS memakai kode selang-seling `3=Ya, 4=Tidak` pada `R20A2`/`R20A4`)* |",
            "",
            "### C. Peringkat Pengeluaran per Kapita (Tertimbang `WEIND`) — 12 Kab/Kota Riau",
            "| Peringkat | Kode Wilayah | Kabupaten/Kota | Sampel RT (`n`) | Pengeluaran per Kapita (Rp/bln) |",
            "| :---: | :---: | :--- | ---: | ---: |",
        ]
    )
    for rank, (kw, nm, n_rt, val) in enumerate(top_kab, start=1):
        lines.append(f"| {rank} | `{kw}` | {nm} | {n_rt:,} | Rp {val:,.2f} |")

    lines.extend(
        [
            "",
            "> **Catatan Audit Metodologi untuk Laporan KP:** Perbedaan antara nilai `KAPITA` tanpa penimbang vs tertimbang `WERT`/`WEIND` membuktikan mengapa *Survey-Weight-Aware Query Compiler* pada PolicyCopilot Riau krusial untuk mencegah bias estimasi statistik. Cocokkan kolom **Bandingkan** di atas dengan rilis Berita Resmi Statistik (BRS) BPS Provinsi Riau 2024 saat penulisan Bab Pengujian.",
            "",
        ]
    )

    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"[BENCHMARK] Laporan selesai ditulis ke: {REPORT_PATH}")
    print(f"[BENCHMARK] Total storage: {tot_dbf:.2f} MB -> {tot_pq:.2f} MB ({tot_save:.1f}% saved)")
    for label, n_rows, dbf_ms, duck_ms, speedup in perf_rows:
        print(f"  - {label}: DBF {dbf_ms:.1f} ms vs DuckDB {duck_ms:.2f} ms ({speedup:.1f}x faster)")


if __name__ == "__main__":
    main()
