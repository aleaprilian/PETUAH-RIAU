"""Convert Sakernas & Susenas DBF files to Parquet and build analytical DuckDB views."""

from __future__ import annotations

import time
from dataclasses import dataclass
from pathlib import Path

import duckdb
import pandas as pd

from etl.dbf_reader import dbf_to_parquet

RAW_TABLE_KEYS = [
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


@dataclass(frozen=True)
class ConversionStat:
    name: str
    rows: int
    columns: int
    dbf_mb: float
    parquet_mb: float
    seconds: float


def convert_all_dbf(
    sources: dict[str, Path],
    parquet_dir: Path,
    overwrite: bool = True,
) -> list[ConversionStat]:
    """Convert every discovered DBF file into compressed Parquet."""
    parquet_dir.mkdir(parents=True, exist_ok=True)
    stats: list[ConversionStat] = []

    for key in RAW_TABLE_KEYS:
        dbf_path = sources[key]
        pq_path = parquet_dir / f"{key}.parquet"

        t0 = time.perf_counter()
        if pq_path.exists() and not overwrite:
            con = duckdb.connect(":memory:")
            rows = int(con.execute("SELECT COUNT(*) FROM read_parquet(?)", [str(pq_path)]).fetchone()[0])
            cols = len(con.execute("DESCRIBE SELECT * FROM read_parquet(?)", [str(pq_path)]).fetchall())
            con.close()
        else:
            rows, cols = dbf_to_parquet(dbf_path, pq_path)
        elapsed = time.perf_counter() - t0

        stats.append(
            ConversionStat(
                name=key,
                rows=rows,
                columns=cols,
                dbf_mb=round(dbf_path.stat().st_size / (1024 * 1024), 2),
                parquet_mb=round(pq_path.stat().st_size / (1024 * 1024), 2),
                seconds=round(elapsed, 2),
            )
        )
    return stats


def _get_columns(con: duckdb.DuckDBPyConnection, relation: str) -> list[str]:
    return [row[0] for row in con.execute(f"DESCRIBE {relation}").fetchall()]


def _sql_quote(path: Path) -> str:
    return "'" + str(path.resolve()).replace("\\", "/").replace("'", "''") + "'"


def build_duckdb(
    sources: dict[str, Path],
    parquet_dir: Path,
    duckdb_path: Path,
    default_province_code: str = "14",
) -> dict[str, int]:
    """Create DuckDB database with raw views, normalized analytical views, and integrity checks."""
    duckdb_path.parent.mkdir(parents=True, exist_ok=True)
    if duckdb_path.exists():
        duckdb_path.unlink()

    con = duckdb.connect(str(duckdb_path))
    try:
        # 1. Load Master Wilayah dimension table
        mw_df = pd.read_excel(sources["meta_master_wilayah"], dtype=str)
        mw_df = mw_df.rename(
            columns={
                "kdprov": "kode_prov",
                "kdkab": "kode_kab",
                "nmprov": "nama_prov",
                "nmkab": "nama_kab",
            }
        )
        for c in ("kode_prov", "kode_kab", "nama_prov", "nama_kab"):
            mw_df[c] = mw_df[c].astype(str).str.strip()
        mw_df["kode_prov"] = mw_df["kode_prov"].str.zfill(2)
        mw_df["kode_kab"] = mw_df["kode_kab"].str.zfill(2)
        mw_df["kode_wilayah"] = mw_df["kode_prov"] + mw_df["kode_kab"]

        con.register("mw_tmp", mw_df)
        con.execute("CREATE TABLE dim_wilayah AS SELECT * FROM mw_tmp")
        con.unregister("mw_tmp")

        prov = default_province_code.zfill(2).replace("'", "")
        con.execute(
            f"CREATE VIEW dim_wilayah_riau AS "
            f"SELECT * FROM dim_wilayah WHERE kode_prov = '{prov}' ORDER BY kode_wilayah"
        )

        # 2. Register raw Parquet views
        for key in RAW_TABLE_KEYS:
            pq_path = parquet_dir / f"{key}.parquet"
            if not pq_path.exists():
                raise FileNotFoundError(f"Parquet belum tersedia: {pq_path}")
            con.execute(f"CREATE VIEW raw_{key} AS SELECT * FROM read_parquet({_sql_quote(pq_path)})")

        # 3. Integrity assertions before building joined analytical views
        sak_p1_n = int(con.execute("SELECT COUNT(*) FROM raw_sakernas_part1").fetchone()[0])
        sak_p2_n = int(con.execute("SELECT COUNT(*) FROM raw_sakernas_part2").fetchone()[0])
        sak_join_n = int(
            con.execute(
                "SELECT COUNT(*) FROM raw_sakernas_part1 p1 "
                "INNER JOIN raw_sakernas_part2 p2 ON p1.URUTAN = p2.URUTAN"
            ).fetchone()[0]
        )
        if not (sak_p1_n == sak_p2_n == sak_join_n):
            raise ValueError(
                f"Integritas join Sakernas gagal: part1={sak_p1_n}, part2={sak_p2_n}, inner_join={sak_join_n}"
            )

        ind1_n = int(con.execute("SELECT COUNT(*) FROM raw_susenas_kor_ind1").fetchone()[0])
        ind2_n = int(con.execute("SELECT COUNT(*) FROM raw_susenas_kor_ind2").fetchone()[0])
        ind_join_n = int(
            con.execute(
                "SELECT COUNT(*) FROM raw_susenas_kor_ind1 i1 "
                "INNER JOIN raw_susenas_kor_ind2 i2 ON i1.URUT = i2.URUT AND i1.R401 = i2.R401"
            ).fetchone()[0]
        )
        if not (ind1_n == ind2_n == ind_join_n):
            raise ValueError(
                f"Integritas join Susenas IND gagal: ind1={ind1_n}, ind2={ind2_n}, inner_join={ind_join_n}"
            )

        rt_n = int(con.execute("SELECT COUNT(*) FROM raw_susenas_kor_rt").fetchone()[0])
        b43_n = int(con.execute("SELECT COUNT(*) FROM raw_susenas_blok43").fetchone()[0])
        rt_b43_n = int(
            con.execute(
                "SELECT COUNT(*) FROM raw_susenas_kor_rt r "
                "INNER JOIN raw_susenas_blok43 b ON r.URUT = b.URUT"
            ).fetchone()[0]
        )
        if not (rt_n == b43_n == rt_b43_n):
            raise ValueError(
                f"Integritas join Susenas RT/BLOK43 gagal: rt={rt_n}, blok43={b43_n}, inner_join={rt_b43_n}"
            )

        # 4. Build unified analytical views with standardized geography & survey weights
        sak_p1_cols = set(_get_columns(con, "raw_sakernas_part1"))
        sak_p2_extra = [c for c in _get_columns(con, "raw_sakernas_part2") if c not in sak_p1_cols]
        sak_p2_select = ", ".join(f'p2."{c}"' for c in sak_p2_extra)
        con.execute(
            f"""
            CREATE VIEW sakernas_202408 AS
            SELECT
                p1.*,
                {sak_p2_select},
                LPAD(TRIM(CAST(p1.KODE_PROV AS VARCHAR)), 2, '0')
                    || LPAD(TRIM(CAST(p1.KODE_KAB AS VARCHAR)), 2, '0') AS KODE_WILAYAH,
                w.nama_kab AS NAMA_KAB,
                CAST(p1.KLASIFIKAS AS INTEGER) AS TIPE_DAERAH
            FROM raw_sakernas_part1 p1
            INNER JOIN raw_sakernas_part2 p2 ON p1.URUTAN = p2.URUTAN
            LEFT JOIN dim_wilayah w
                ON w.kode_wilayah = (
                    LPAD(TRIM(CAST(p1.KODE_PROV AS VARCHAR)), 2, '0')
                    || LPAD(TRIM(CAST(p1.KODE_KAB AS VARCHAR)), 2, '0')
                )
            """
        )

        # Susenas KOR RT enriched with WERT & WEIND from BLOK43 (matched strictly on URUT)
        rt_cols = set(_get_columns(con, "raw_susenas_kor_rt"))
        b43_rt_extra = [c for c in ("WERT", "WEIND") if c not in rt_cols]
        b43_rt_select = ", ".join(f'b."{c}"' for c in b43_rt_extra)
        con.execute(
            f"""
            CREATE VIEW susenas_rt_202403 AS
            SELECT
                r.*,
                {b43_rt_select},
                LPAD(TRIM(CAST(r.R101 AS VARCHAR)), 2, '0')
                    || LPAD(TRIM(CAST(r.R102 AS VARCHAR)), 2, '0') AS KODE_WILAYAH,
                w.nama_kab AS NAMA_KAB,
                CAST(r.R105 AS INTEGER) AS TIPE_DAERAH
            FROM raw_susenas_kor_rt r
            INNER JOIN raw_susenas_blok43 b ON r.URUT = b.URUT
            LEFT JOIN dim_wilayah w
                ON w.kode_wilayah = (
                    LPAD(TRIM(CAST(r.R101 AS VARCHAR)), 2, '0')
                    || LPAD(TRIM(CAST(r.R102 AS VARCHAR)), 2, '0')
                )
            """
        )

        # Susenas KOR IND joined explicitly on (URUT, R401) — never positional!
        ind1_cols = set(_get_columns(con, "raw_susenas_kor_ind1"))
        ind2_extra = [c for c in _get_columns(con, "raw_susenas_kor_ind2") if c not in ind1_cols]
        ind2_select = ", ".join(f'i2."{c}"' for c in ind2_extra)
        b43_ind_extra = [c for c in ("WERT", "WEIND") if c not in ind1_cols and c not in ind2_extra]
        b43_ind_select = (", " + ", ".join(f'b."{c}"' for c in b43_ind_extra)) if b43_ind_extra else ""
        con.execute(
            f"""
            CREATE VIEW susenas_ind_202403 AS
            SELECT
                i1.*,
                {ind2_select}
                {b43_ind_select},
                LPAD(TRIM(CAST(i1.R101 AS VARCHAR)), 2, '0')
                    || LPAD(TRIM(CAST(i1.R102 AS VARCHAR)), 2, '0') AS KODE_WILAYAH,
                w.nama_kab AS NAMA_KAB,
                CAST(i1.R105 AS INTEGER) AS TIPE_DAERAH
            FROM raw_susenas_kor_ind1 i1
            INNER JOIN raw_susenas_kor_ind2 i2 ON i1.URUT = i2.URUT AND i1.R401 = i2.R401
            INNER JOIN raw_susenas_blok43 b ON i1.URUT = b.URUT
            LEFT JOIN dim_wilayah w
                ON w.kode_wilayah = (
                    LPAD(TRIM(CAST(i1.R101 AS VARCHAR)), 2, '0')
                    || LPAD(TRIM(CAST(i1.R102 AS VARCHAR)), 2, '0')
                )
            """
        )

        # Remaining Susenas tables with standardized geography columns
        for view_name, raw_name in [
            ("susenas_mig_202403", "raw_susenas_kor_mig"),
            ("susenas_blok41_202403", "raw_susenas_blok41"),
            ("susenas_blok42_202403", "raw_susenas_blok42"),
            ("susenas_blok43_202403", "raw_susenas_blok43"),
        ]:
            con.execute(
                f"""
                CREATE VIEW {view_name} AS
                SELECT
                    t.*,
                    LPAD(TRIM(CAST(t.R101 AS VARCHAR)), 2, '0')
                        || LPAD(TRIM(CAST(t.R102 AS VARCHAR)), 2, '0') AS KODE_WILAYAH,
                    w.nama_kab AS NAMA_KAB,
                    CAST(t.R105 AS INTEGER) AS TIPE_DAERAH
                FROM {raw_name} t
                LEFT JOIN dim_wilayah w
                    ON w.kode_wilayah = (
                        LPAD(TRIM(CAST(t.R101 AS VARCHAR)), 2, '0')
                        || LPAD(TRIM(CAST(t.R102 AS VARCHAR)), 2, '0')
                    )
                """
            )

        # Verify analytical view counts
        view_names = [
            "sakernas_202408",
            "susenas_rt_202403",
            "susenas_ind_202403",
            "susenas_mig_202403",
            "susenas_blok41_202403",
            "susenas_blok42_202403",
            "susenas_blok43_202403",
            "dim_wilayah_riau",
        ]
        counts: dict[str, int] = {}
        for v in view_names:
            counts[v] = int(con.execute(f"SELECT COUNT(*) FROM {v}").fetchone()[0])
        return counts
    finally:
        con.close()
