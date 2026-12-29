"""In-memory semantic catalog loader for O(1) validation and citation lookup."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

NUMERIC_DUCKDB_TYPES = {
    "TINYINT",
    "SMALLINT",
    "INTEGER",
    "BIGINT",
    "HUGEINT",
    "UTINYINT",
    "USMALLINT",
    "UINTEGER",
    "UBIGINT",
    "FLOAT",
    "DOUBLE",
    "DECIMAL",
    "REAL",
}

FLOAT_DUCKDB_TYPES = {"FLOAT", "DOUBLE", "DECIMAL", "REAL"}


@dataclass(frozen=True)
class ColumnMeta:
    name: str
    label: str
    data_type: str
    role: str
    is_restricted: bool
    source_document: str
    value_labels: dict[str, str]
    null_rate: float

    @property
    def base_type(self) -> str:
        return self.data_type.split("(", 1)[0].strip().upper()

    @property
    def is_numeric(self) -> bool:
        return self.base_type in NUMERIC_DUCKDB_TYPES

    @property
    def is_float(self) -> bool:
        return self.base_type in FLOAT_DUCKDB_TYPES

    @property
    def is_string(self) -> bool:
        return self.base_type in {"VARCHAR", "TEXT", "STRING", "CHAR"}


@dataclass(frozen=True)
class DatasetMeta:
    id: str
    survey_family: str
    period: str
    title: str
    unit_of_analysis: str
    row_count: int
    column_count: int
    default_weight: str
    available_weights: tuple[str, ...]
    description: str
    columns: dict[str, ColumnMeta]


class SemanticCatalog:
    def __init__(self, raw: dict[str, Any]) -> None:
        self.raw = raw
        self.catalog_version: str = raw["catalog_version"]
        self.province_code: str = raw["province_code"]
        self.province_name: str = raw["province_name"]
        self.privacy_policy: dict[str, Any] = raw["privacy_policy"]
        self.regions: dict[str, str] = {
            r["kode_wilayah"]: r["nama_kab"] for r in raw.get("regions", [])
        }
        self.datasets: dict[str, DatasetMeta] = {}
        for ds_id, ds in raw.get("datasets", {}).items():
            cols: dict[str, ColumnMeta] = {}
            for c in ds.get("columns", []):
                cols[c["name"].upper()] = ColumnMeta(
                    name=c["name"].upper(),
                    label=c.get("label") or c["name"],
                    data_type=c.get("data_type") or "VARCHAR",
                    role=c.get("role") or "dimension",
                    is_restricted=bool(c.get("is_restricted", False)),
                    source_document=c.get("source_document") or "BPS Metadata",
                    value_labels={str(k): str(v) for k, v in (c.get("value_labels") or {}).items()},
                    null_rate=float(c.get("null_rate", 0.0)),
                )
            self.datasets[ds_id] = DatasetMeta(
                id=ds_id,
                survey_family=ds["survey_family"],
                period=ds["period"],
                title=ds["title"],
                unit_of_analysis=ds["unit_of_analysis"],
                row_count=int(ds["row_count"]),
                column_count=int(ds["column_count"]),
                default_weight=ds["default_weight"],
                available_weights=tuple(ds["available_weights"]),
                description=ds["description"],
                columns=cols,
            )

    @classmethod
    def from_file(cls, path: Path) -> "SemanticCatalog":
        if not path.exists():
            raise FileNotFoundError(
                f"Semantic catalog tidak ditemukan: {path}. Jalankan `python -m etl.run_etl` terlebih dahulu."
            )
        return cls(json.loads(path.read_text(encoding="utf-8")))

    def get_dataset(self, dataset_id: str) -> DatasetMeta | None:
        return self.datasets.get(dataset_id)

    def get_column(self, dataset_id: str, column_name: str) -> ColumnMeta | None:
        ds = self.datasets.get(dataset_id)
        if ds is None:
            return None
        return ds.columns.get(column_name.upper())

    def resolve_value_label(self, dataset_id: str, column_name: str, value: Any) -> str | None:
        if value is None:
            return None
        key = str(value).strip()
        col_up = column_name.upper()
        if col_up == "KODE_WILAYAH":
            return self.regions.get(key)
        col = self.get_column(dataset_id, col_up)
        if col is None:
            return None
        if key in col.value_labels:
            return col.value_labels[key]
        if key.isdigit() and str(int(key)) in col.value_labels:
            return col.value_labels[str(int(key))]
        return None
