"""Configuration and file discovery for the PolicyCopilot Riau ETL pipeline."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(REPO_ROOT / ".env")


def _resolve_path(env_key: str, default: str) -> Path:
    raw = os.getenv(env_key, default)
    p = Path(raw)
    return p if p.is_absolute() else (REPO_ROOT / p).resolve()


@dataclass(frozen=True)
class ETLConfig:
    repo_root: Path
    source_dir: Path
    parquet_dir: Path
    duckdb_path: Path
    catalog_path: Path
    default_province_code: str


def get_config() -> ETLConfig:
    return ETLConfig(
        repo_root=REPO_ROOT,
        source_dir=_resolve_path("BPS_SOURCE_DIR", "../Transaksi #1400-39555"),
        parquet_dir=_resolve_path("PARQUET_DIR", "./data/processed/parquet"),
        duckdb_path=_resolve_path("DUCKDB_PATH", "./data/processed/policy_copilot.duckdb"),
        catalog_path=_resolve_path("CATALOG_PATH", "./contracts/catalog.json"),
        default_province_code=os.getenv("DEFAULT_PROVINCE_CODE", "14").zfill(2),
    )


def find_single_file(directory: Path, pattern: str) -> Path:
    matches = sorted(directory.glob(pattern))
    if not matches:
        raise FileNotFoundError(f"Tidak menemukan berkas '{pattern}' di {directory}")
    if len(matches) > 1:
        raise RuntimeError(
            f"Ditemukan lebih dari satu berkas '{pattern}' di {directory}: {[m.name for m in matches]}"
        )
    return matches[0]


def discover_source_files(source_dir: Path) -> dict[str, Path]:
    """Locate all expected Sakernas & Susenas DBF and metadata files."""
    if not source_dir.exists():
        raise FileNotFoundError(
            f"Folder sumber BPS tidak ditemukan: {source_dir}. "
            "Atur BPS_SOURCE_DIR di .env ke lokasi folder 'Transaksi #1400-39555'."
        )

    sak_data = source_dir / "Data" / "Sakernas Agustus 2024"
    ssn_kor = source_dir / "Data" / "Susenas Maret 2024" / "KOR"
    ssn_kp = source_dir / "Data" / "Susenas Maret 2024" / "Konsumsi dan Pengeluaran"

    sak_admin = source_dir / "Administrasi" / "Sakernas Agustus 2024" / "Layout Sakernas Agustus 2024"
    ssn_admin = source_dir / "Administrasi" / "Susenas Maret 2024" / "Layout dan Kuesioner"

    return {
        # Raw DBF tables
        "sakernas_part1": find_single_file(sak_data, "*sak202408_part1.dbf"),
        "sakernas_part2": find_single_file(sak_data, "*sak202408_part2.dbf"),
        "susenas_kor_rt": find_single_file(ssn_kor, "*kor_rt.dbf"),
        "susenas_kor_ind1": find_single_file(ssn_kor, "*kor_ind1.dbf"),
        "susenas_kor_ind2": find_single_file(ssn_kor, "*kor_ind2.dbf"),
        "susenas_kor_mig": find_single_file(ssn_kor, "*kor_mig.dbf"),
        "susenas_blok41": find_single_file(ssn_kp, "*blok41.dbf"),
        "susenas_blok42": find_single_file(ssn_kp, "*blok42.dbf"),
        "susenas_blok43": find_single_file(ssn_kp, "*blok43.dbf"),
        # Metadata Excel files
        "meta_master_wilayah": find_single_file(sak_admin, "Master Wilayah.xlsx"),
        "meta_sakernas": find_single_file(sak_admin, "Layout Sakernas Agustus 2024.xlsx"),
        "meta_susenas_kor": find_single_file(ssn_admin, "Metadata KOR*.xls"),
        "meta_susenas_blok41": find_single_file(ssn_admin, "Metadata BLOK41*.xls"),
        "meta_susenas_blok42": find_single_file(ssn_admin, "Metadata BLOK42*.xls"),
        "meta_susenas_blok43": find_single_file(ssn_admin, "Metadata BLOK43*.xls"),
    }
