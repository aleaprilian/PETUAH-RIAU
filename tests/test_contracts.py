"""Validate shared JSON contracts and mock fixtures."""

from __future__ import annotations

import json
from pathlib import Path

from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parent.parent
CONTRACTS_DIR = REPO_ROOT / "contracts"
SAMPLES_DIR = REPO_ROOT / "samples"


def _load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def test_query_dsl_schema_is_valid_and_matches_mock() -> None:
    schema = _load_json(CONTRACTS_DIR / "query_dsl.schema.json")
    Draft202012Validator.check_schema(schema)
    mock = _load_json(SAMPLES_DIR / "mock_query_dsl.json")
    Draft202012Validator(schema).validate(mock)


def test_insight_response_schema_is_valid_and_matches_mock() -> None:
    schema = _load_json(CONTRACTS_DIR / "insight_response.schema.json")
    Draft202012Validator.check_schema(schema)
    mock = _load_json(SAMPLES_DIR / "mock_insight_response.json")
    Draft202012Validator(schema).validate(mock)


def test_catalog_contains_no_microdata_and_marks_restricted_ids() -> None:
    catalog_path = CONTRACTS_DIR / "catalog.json"
    if not catalog_path.exists():
        return
    catalog = _load_json(catalog_path)
    assert catalog["province_code"] == "14"
    assert catalog["privacy_policy"]["contains_raw_microdata"] is False
    assert len(catalog["regions"]) == 12

    expected_datasets = {
        "sakernas_202408",
        "susenas_rt_202403",
        "susenas_ind_202403",
        "susenas_mig_202403",
        "susenas_blok41_202403",
        "susenas_blok42_202403",
        "susenas_blok43_202403",
    }
    assert set(catalog["datasets"].keys()) == expected_datasets

    # Ensure primary identifiers are flagged restricted
    for ds_id, ds in catalog["datasets"].items():
        restricted = {c["name"] for c in ds["columns"] if c["is_restricted"]}
        if ds_id == "sakernas_202408":
            assert {"URUTAN", "PSU", "STRATA"}.issubset(restricted)
        else:
            assert "URUT" in restricted
        if ds_id == "susenas_ind_202403":
            assert {"R406A", "R406B", "R406C", "R1404A_TGL", "R1404N_THN"}.issubset(restricted)
            assert "R407" not in restricted  # Age in years remains safe for aggregate analysis
