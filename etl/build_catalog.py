"""Build Semantic Schema Catalog (`contracts/catalog.json`) from BPS Excel metadata.

IMPORTANT: Only schema metadata, official variable labels, value labels, and Master Wilayah
reference entries are written to `catalog.json`. Zero raw microdata rows are ever exported.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import duckdb
import openpyxl
import pandas as pd
import xlrd

# Exact date-of-birth & infant immunization dates (UU PDP high-risk quasi-identifiers)
QUASI_IDENTIFIER_DATE_COLUMNS = {
    "R406A",
    "R406B",
    "R406C",
    *{f"R1404{letter}_{part}" for letter in "ABCDEFGHIJKLMN" for part in ("TGL", "BLN", "THN")},
}

# Identifiers / sampling design / high-risk quasi-identifiers that must never be exposed or grouped directly.
RESTRICTED_COLUMNS = {
    "URUT",
    "URUTAN",
    "PSU",
    "SSU",
    "STRATA",
    "WI1",
    "WI2",
    "NUINFORT",
    "NUINFORT1",
    "NUINFOBAYI",
    "R410",
    "K1",
    "K11",
    "R401",
    "R502",
    "R503",
    "R2101B",
    *QUASI_IDENTIFIER_DATE_COLUMNS,
}

WEIGHT_COLUMNS = {"WEIGHT", "WERT", "WEIND", "FWT"}

GEO_DIMENSION_COLUMNS = {
    "KODE_WILAYAH",
    "NAMA_KAB",
    "TIPE_DAERAH",
    "KODE_PROV",
    "KODE_KAB",
    "KLASIFIKAS",
    "R101",
    "R102",
    "R105",
    "KABU",
}

STANDARD_SYNTHETIC_META: dict[str, dict[str, Any]] = {
    "KODE_WILAYAH": {
        "label": "Kode Wilayah Provinsi + Kabupaten/Kota (4 digit, ternormalisasi)",
        "role": "dimension",
        "source_document": "Master Wilayah.xlsx",
    },
    "NAMA_KAB": {
        "label": "Nama Kabupaten/Kota (hasil pemetaan Master Wilayah)",
        "role": "dimension",
        "source_document": "Master Wilayah.xlsx",
    },
    "TIPE_DAERAH": {
        "label": "Klasifikasi Perkotaan/Perdesaan (ternormalisasi)",
        "role": "dimension",
        "value_labels": {"1": "Perkotaan", "2": "Perdesaan"},
        "source_document": "Standardisasi ETL",
    },
}


def _clean_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, float) and val.is_integer():
        return str(int(val))
    return str(val).strip()


def _parse_sakernas_layout(xlsx_path: Path) -> tuple[dict[str, dict[str, Any]], str]:
    wb = openpyxl.load_workbook(xlsx_path, data_only=True, read_only=True)
    meta: dict[str, dict[str, Any]] = {}
    try:
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            for row_idx, row in enumerate(ws.iter_rows(values_only=True), start=1):
                if row_idx < 4 or not row or not row[0]:
                    continue
                code = _clean_str(row[0]).upper()
                if not code or code == "KODE VARIABEL":
                    continue
                label = _clean_str(row[1]) if len(row) > 1 else code
                meta.setdefault(
                    code,
                    {
                        "label": label,
                        "measurement_level": None,
                        "value_labels": {},
                        "source_document": xlsx_path.name,
                    },
                )
    finally:
        wb.close()
    return meta, xlsx_path.name


def _parse_xls_var_labels(sheet: xlrd.sheet.Sheet, source_name: str) -> dict[str, dict[str, Any]]:
    """Parse SPSS-exported VAR LABEL sheet from BPS .xls metadata."""
    meta: dict[str, dict[str, Any]] = {}
    header_row = None
    for r in range(min(10, sheet.nrows)):
        first = _clean_str(sheet.cell_value(r, 0)).lower()
        if first == "variable":
            header_row = r
            break
    if header_row is None:
        return meta

    headers = [_clean_str(sheet.cell_value(header_row, c)).lower() for c in range(sheet.ncols)]
    label_idx = headers.index("label") if "label" in headers else 2
    meas_idx = headers.index("measurement level") if "measurement level" in headers else None

    for r in range(header_row + 1, sheet.nrows):
        code = _clean_str(sheet.cell_value(r, 0)).upper()
        if not code:
            continue
        if code.startswith("VARIABLES IN THE WORKING FILE"):
            break
        label = _clean_str(sheet.cell_value(r, label_idx)) if label_idx < sheet.ncols else code
        meas = _clean_str(sheet.cell_value(r, meas_idx)) if (meas_idx is not None and meas_idx < sheet.ncols) else None
        meta[code] = {
            "label": label or code,
            "measurement_level": meas or None,
            "value_labels": {},
            "source_document": source_name,
        }
    return meta


def _parse_xls_var_values(sheet: xlrd.sheet.Sheet, start_row: int = 0) -> dict[str, dict[str, str]]:
    """Parse SPSS-exported VAR VALUE table (forward-fills merged variable names in col A)."""
    values: dict[str, dict[str, str]] = {}
    header_row = None
    for r in range(start_row, sheet.nrows):
        first = _clean_str(sheet.cell_value(r, 0)).lower()
        if first == "value":
            header_row = r
            break
    if header_row is None:
        return values

    current_var: str | None = None
    for r in range(header_row + 1, sheet.nrows):
        raw_var = _clean_str(sheet.cell_value(r, 0)).upper()
        if raw_var.startswith("VARIABLES IN THE WORKING FILE"):
            break
        if raw_var:
            current_var = raw_var
        if not current_var or sheet.ncols < 3:
            continue
        code_val = _clean_str(sheet.cell_value(r, 1))
        label_val = _clean_str(sheet.cell_value(r, 2))
        if code_val == "" and label_val == "":
            continue
        values.setdefault(current_var, {})[code_val] = label_val
    return values


def _parse_susenas_kor_xls(xls_path: Path) -> dict[str, dict[str, dict[str, Any]]]:
    wb = xlrd.open_workbook(str(xls_path))
    result: dict[str, dict[str, dict[str, Any]]] = {}
    mapping = [
        ("rt", "VAR LABEL KOR RT", "VAR VALUE KOR RT"),
        ("ind", "VAR LABEL KOR IND", "VAR VALUE KOR IND"),
        ("mig", "VAR LABEL KOR MIG", "VAR VALUE KOR MIG"),
    ]
    for key, label_sheet_name, value_sheet_name in mapping:
        lbl_meta = _parse_xls_var_labels(wb.sheet_by_name(label_sheet_name), xls_path.name)
        val_map = _parse_xls_var_values(wb.sheet_by_name(value_sheet_name))
        for var_code, vlabels in val_map.items():
            if var_code in lbl_meta:
                lbl_meta[var_code]["value_labels"] = vlabels
        result[key] = lbl_meta
    return result


def _parse_single_sheet_xls(xls_path: Path) -> dict[str, dict[str, Any]]:
    wb = xlrd.open_workbook(str(xls_path))
    sheet = wb.sheet_by_index(0)
    lbl_meta = _parse_xls_var_labels(sheet, xls_path.name)

    val_start = 0
    for r in range(sheet.nrows):
        if _clean_str(sheet.cell_value(r, 0)).lower() == "variable values":
            val_start = r
            break
    if val_start > 0:
        val_map = _parse_xls_var_values(sheet, start_row=val_start)
        for var_code, vlabels in val_map.items():
            if var_code in lbl_meta:
                lbl_meta[var_code]["value_labels"] = vlabels
    return lbl_meta


def _infer_role(col_name: str, duckdb_type: str, info: dict[str, Any]) -> str:
    if col_name in RESTRICTED_COLUMNS:
        return "restricted_id"
    if col_name in WEIGHT_COLUMNS:
        return "weight"
    if col_name in GEO_DIMENSION_COLUMNS:
        return "dimension"
    if info.get("role"):
        return str(info["role"])
    meas = (info.get("measurement_level") or "").lower()
    if meas == "scale":
        return "measure"
    if info.get("value_labels"):
        return "dimension"
    if duckdb_type in ("DOUBLE", "FLOAT") or col_name in {
        "FOOD",
        "NONFOOD",
        "EXPEND",
        "KAPITA",
        "KALORI_KAP",
        "PROTE_KAP",
        "LEMAK_KAP",
        "KARBO_KAP",
        "KALORI",
        "PROTEIN",
        "LEMAK",
        "KARBO",
        "SEBULAN",
        "R16_1",
        "R16_2",
        "R24C",
        "R59",
        "R60",
    }:
        return "measure"
    return "dimension"


def _summarize_column(
    con: duckdb.DuckDBPyConnection,
    view_name: str,
    col_name: str,
    duckdb_type: str,
    raw_info: dict[str, Any],
) -> dict[str, Any]:
    role = _infer_role(col_name, duckdb_type, raw_info)
    vlabels = raw_info.get("value_labels") or {}
    # Keep catalog compact: cap huge codebooks (like 514 regencies) if needed while preserving Riau
    if col_name in ("R102", "KABU") and len(vlabels) > 40:
        vlabels = {k: v for k, v in vlabels.items() if str(k).startswith("14") or len(str(k)) <= 2}

    entry: dict[str, Any] = {
        "name": col_name,
        "label": raw_info.get("label") or col_name,
        "data_type": duckdb_type,
        "role": role,
        "is_restricted": role == "restricted_id",
        "source_document": raw_info.get("source_document") or "BPS Metadata",
    }
    if vlabels:
        entry["value_labels"] = vlabels

    # Add lightweight non-disclosing summary: missing rate only (never sample raw values!)
    total, non_null = con.execute(
        f'SELECT COUNT(*), COUNT("{col_name}") FROM {view_name}'
    ).fetchone()
    entry["null_rate"] = round(1.0 - (non_null / total), 4) if total else 0.0
    return entry


def build_semantic_catalog(
    sources: dict[str, Path],
    duckdb_path: Path,
    catalog_path: Path,
    default_province_code: str = "14",
) -> dict[str, Any]:
    """Generate `contracts/catalog.json` combining BPS Excel metadata and DuckDB views."""
    sak_meta, _ = _parse_sakernas_layout(sources["meta_sakernas"])
    kor_meta = _parse_susenas_kor_xls(sources["meta_susenas_kor"])
    b41_meta = _parse_single_sheet_xls(sources["meta_susenas_blok41"])
    b42_meta = _parse_single_sheet_xls(sources["meta_susenas_blok42"])
    b43_meta = _parse_single_sheet_xls(sources["meta_susenas_blok43"])

    # Reference table for Riau 12 regencies/cities
    mw_df = pd.read_excel(sources["meta_master_wilayah"], dtype=str)
    mw_df["kdprov"] = mw_df["kdprov"].str.strip().str.zfill(2)
    mw_df["kdkab"] = mw_df["kdkab"].str.strip().str.zfill(2)
    riau_df = mw_df[mw_df["kdprov"] == default_province_code.zfill(2)].sort_values("kdkab")
    regions_riau = [
        {
            "kode_wilayah": f"{row.kdprov}{row.kdkab}",
            "kode_prov": row.kdprov,
            "kode_kab": row.kdkab,
            "nama_kab": row.nmkab.strip(),
        }
        for row in riau_df.itertuples(index=False)
    ]

    dataset_specs = [
        {
            "id": "sakernas_202408",
            "survey_family": "sakernas",
            "period": "2024-08",
            "title": "Sakernas Agustus 2024 (Provinsi Riau)",
            "unit_of_analysis": "individu",
            "default_weight": "WEIGHT",
            "available_weights": ["WEIGHT"],
            "description": (
                "Survei Angkatan Kerja Nasional Agustus 2024 (gabungan part1 & part2): "
                "ketenagakerjaan, pendidikan, pelatihan, digitalisasi kerja, jaminan sosial, "
                "Kartu Prakerja, dan pekerja migran luar negeri."
            ),
            "meta": sak_meta,
        },
        {
            "id": "susenas_rt_202403",
            "survey_family": "susenas",
            "period": "2024-03",
            "title": "Susenas Maret 2024 — KOR Rumah Tangga (Provinsi Riau)",
            "unit_of_analysis": "rumah_tangga",
            "default_weight": "WERT",
            "available_weights": ["WERT", "FWT"],
            "description": (
                "Karakteristik rumah tangga: kerawanan pangan (R1701–R1708), perumahan, "
                "air/sanitasi, akses kredit (KUR, PNM-Mekaar, pinjol), aset, bansos, dan UMKM."
            ),
            "meta": {**kor_meta["rt"], "WERT": b43_meta.get("WERT", {}), "WEIND": b43_meta.get("WEIND", {})},
        },
        {
            "id": "susenas_ind_202403",
            "survey_family": "susenas",
            "period": "2024-03",
            "title": "Susenas Maret 2024 — KOR Individu (Provinsi Riau)",
            "unit_of_analysis": "individu",
            "default_weight": "WEIND",
            "available_weights": ["WEIND", "FWT"],
            "description": (
                "Karakteristik individu (gabungan ind1 & ind2 via URUT + R401): kependudukan, "
                "pendidikan/KIP/PIP, perangkat & aktivitas digital, kriminalitas, kesehatan/BPJS, balita."
            ),
            "meta": {**kor_meta["ind"], "WERT": b43_meta.get("WERT", {}), "WEIND": b43_meta.get("WEIND", {})},
        },
        {
            "id": "susenas_mig_202403",
            "survey_family": "susenas",
            "period": "2024-03",
            "title": "Susenas Maret 2024 — KOR Migrasi (Provinsi Riau)",
            "unit_of_analysis": "rumah_tangga",
            "default_weight": "FWT",
            "available_weights": ["FWT"],
            "description": "Riwayat mantan anggota rumah tangga yang tinggal di luar negeri.",
            "meta": kor_meta["mig"],
        },
        {
            "id": "susenas_blok41_202403",
            "survey_family": "susenas",
            "period": "2024-03",
            "title": "Susenas Maret 2024 — Konsumsi Pangan BLOK41 (Provinsi Riau)",
            "unit_of_analysis": "rumah_tangga_x_komoditas",
            "default_weight": "WERT",
            "available_weights": ["WERT", "WEIND"],
            "description": "Rincian konsumsi dan pengeluaran komoditas pangan beserta kalori, protein, lemak, dan karbohidrat.",
            "meta": b41_meta,
        },
        {
            "id": "susenas_blok42_202403",
            "survey_family": "susenas",
            "period": "2024-03",
            "title": "Susenas Maret 2024 — Konsumsi Non-Pangan BLOK42 (Provinsi Riau)",
            "unit_of_analysis": "rumah_tangga_x_komoditas",
            "default_weight": "WERT",
            "available_weights": ["WERT", "WEIND"],
            "description": "Rincian pengeluaran bukan makanan rumah tangga.",
            "meta": b42_meta,
        },
        {
            "id": "susenas_blok43_202403",
            "survey_family": "susenas",
            "period": "2024-03",
            "title": "Susenas Maret 2024 — Ringkasan Pengeluaran & Gizi BLOK43 (Provinsi Riau)",
            "unit_of_analysis": "rumah_tangga",
            "default_weight": "WERT",
            "available_weights": ["WERT", "WEIND"],
            "description": "Ringkasan pengeluaran makanan, bukan makanan, total per kapita, serta asupan gizi per kapita sehari.",
            "meta": b43_meta,
        },
    ]

    con = duckdb.connect(str(duckdb_path), read_only=True)
    datasets_out: dict[str, Any] = {}
    try:
        for spec in dataset_specs:
            vid = spec["id"]
            row_count = int(con.execute(f"SELECT COUNT(*) FROM {vid}").fetchone()[0])
            col_rows = con.execute(f"DESCRIBE {vid}").fetchall()
            meta_map: dict[str, dict[str, Any]] = spec["meta"]

            columns_out: list[dict[str, Any]] = []
            for col_name, duckdb_type, *_ in col_rows:
                raw_info = STANDARD_SYNTHETIC_META.get(col_name) or meta_map.get(col_name) or {}
                columns_out.append(_summarize_column(con, vid, col_name, duckdb_type, raw_info))

            datasets_out[vid] = {
                "id": vid,
                "survey_family": spec["survey_family"],
                "period": spec["period"],
                "title": spec["title"],
                "unit_of_analysis": spec["unit_of_analysis"],
                "row_count": row_count,
                "column_count": len(columns_out),
                "default_weight": spec["default_weight"],
                "available_weights": spec["available_weights"],
                "description": spec["description"],
                "columns": columns_out,
            }
    finally:
        con.close()

    catalog = {
        "catalog_version": "1.0.0",
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "province_code": default_province_code.zfill(2),
        "province_name": "RIAU",
        "privacy_policy": {
            "contains_raw_microdata": False,
            "default_min_sample_threshold": 30,
            "restricted_columns": sorted(RESTRICTED_COLUMNS),
            "cross_survey_join_rule": (
                "Sakernas dan Susenas memiliki sampel berbeda. Penggabungan lintas survei "
                "dilarang dilakukan di level individu/baris dan hanya diizinkan pada level "
                "agregat wilayah (KODE_WILAYAH) atau klasifikasi daerah (TIPE_DAERAH)."
            ),
        },
        "regions": regions_riau,
        "datasets": datasets_out,
    }

    catalog_path.parent.mkdir(parents=True, exist_ok=True)
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    return catalog
