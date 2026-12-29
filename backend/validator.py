"""Deterministic schema, methodology, and privacy validator for QueryDSL."""

from __future__ import annotations

import re
from dataclasses import dataclass

from backend.catalog_loader import ColumnMeta, SemanticCatalog
from backend.dsl_models import ConditionGroup, FilterRule, QueryDSL

FIELD_NAME_RE = re.compile(r"^[A-Z][A-Z0-9_]*$")
WEIGHT_COLUMNS = {"WEIGHT", "WERT", "WEIND", "FWT"}


@dataclass(frozen=True)
class DSLValidationError(Exception):
    code: str
    message: str
    field: str | None = None

    def to_dict(self) -> dict[str, str | None]:
        return {"code": self.code, "message": self.message, "field": self.field}


def _check_column_usable(catalog: SemanticCatalog, dataset_id: str, field_name: str, context: str) -> ColumnMeta:
    if not FIELD_NAME_RE.match(field_name):
        raise DSLValidationError(
            code="INVALID_FIELD_SYNTAX",
            message=f"Nama kolom '{field_name}' pada {context} tidak valid.",
            field=field_name,
        )
    col = catalog.get_column(dataset_id, field_name)
    if col is None:
        raise DSLValidationError(
            code="UNKNOWN_COLUMN",
            message=f"Kolom '{field_name}' tidak ditemukan pada dataset '{dataset_id}' ({context}).",
            field=field_name,
        )
    if col.is_restricted:
        raise DSLValidationError(
            code="RESTRICTED_IDENTIFIER_FORBIDDEN",
            message=(
                f"Akses kolom identifier/desain sampel '{field_name}' dilarang oleh kebijakan "
                "privasi mikrodata BPS."
            ),
            field=field_name,
        )
    return col


def _validate_filter_rule(catalog: SemanticCatalog, dataset_id: str, rule: FilterRule, context: str) -> None:
    col = _check_column_usable(catalog, dataset_id, rule.field, context)

    if rule.op == "is_not_null":
        if rule.value is not None:
            raise DSLValidationError(
                code="INVALID_FILTER_VALUE",
                message=f"Operator 'is_not_null' pada '{rule.field}' harus bernilai null.",
                field=rule.field,
            )
        return

    if rule.value is None:
        raise DSLValidationError(
            code="INVALID_FILTER_VALUE",
            message=f"Operator '{rule.op}' pada '{rule.field}' tidak boleh bernilai null.",
            field=rule.field,
        )

    if rule.op in ("in", "not_in"):
        if not isinstance(rule.value, list) or len(rule.value) == 0:
            raise DSLValidationError(
                code="INVALID_FILTER_VALUE",
                message=f"Operator '{rule.op}' pada '{rule.field}' wajib berupa array tidak kosong.",
                field=rule.field,
            )
        items = rule.value
    elif rule.op == "between":
        if not isinstance(rule.value, list) or len(rule.value) != 2:
            raise DSLValidationError(
                code="INVALID_FILTER_VALUE",
                message=f"Operator 'between' pada '{rule.field}' wajib berupa array berisi 2 nilai.",
                field=rule.field,
            )
        items = rule.value
    else:
        if isinstance(rule.value, list):
            raise DSLValidationError(
                code="INVALID_FILTER_VALUE",
                message=f"Operator '{rule.op}' pada '{rule.field}' hanya menerima nilai skalar.",
                field=rule.field,
            )
        items = [rule.value]

    if col.is_numeric:
        for item in items:
            if isinstance(item, bool):
                raise DSLValidationError(
                    code="TYPE_MISMATCH",
                    message=f"Kolom numerik '{rule.field}' tidak menerima nilai boolean.",
                    field=rule.field,
                )
            if isinstance(item, str):
                try:
                    float(item.strip())
                except ValueError as exc:
                    raise DSLValidationError(
                        code="TYPE_MISMATCH",
                        message=f"Nilai '{item}' tidak valid untuk kolom numerik '{rule.field}'.",
                        field=rule.field,
                    ) from exc
    elif rule.op in ("gt", "gte", "lt", "lte", "between"):
        raise DSLValidationError(
            code="OPERATOR_TYPE_MISMATCH",
            message=f"Operator rentang '{rule.op}' hanya diperbolehkan untuk kolom numerik (bukan '{rule.field}').",
            field=rule.field,
        )


def _validate_condition_group(
    catalog: SemanticCatalog,
    dataset_id: str,
    group: ConditionGroup,
    context: str,
    depth: int = 0,
) -> None:
    if depth > 4:
        raise DSLValidationError(
            code="CONDITION_TOO_DEEP",
            message="Kedalaman kondisi bersarang melebihi batas maksimum (4 tingkat).",
        )
    for rule in group.rules:
        if isinstance(rule, ConditionGroup):
            _validate_condition_group(catalog, dataset_id, rule, context, depth=depth + 1)
        else:
            _validate_filter_rule(catalog, dataset_id, rule, context)


def _validate_metric_for_dataset(
    catalog: SemanticCatalog,
    dataset_id: str,
    metric_type: str,
    target_field: str | None,
    numerator_condition: ConditionGroup | None,
    context: str,
) -> None:
    if metric_type == "weighted_percentage":
        if numerator_condition is None:
            raise DSLValidationError(
                code="MISSING_NUMERATOR_CONDITION",
                message=f"Metrik 'weighted_percentage' pada {context} wajib menyertakan 'numerator_condition'.",
            )
        _validate_condition_group(catalog, dataset_id, numerator_condition, f"{context}.numerator_condition")
        return

    if metric_type in ("weighted_mean", "weighted_sum", "weighted_median"):
        if not target_field:
            raise DSLValidationError(
                code="MISSING_TARGET_FIELD",
                message=f"Metrik '{metric_type}' pada {context} wajib menyertakan 'target_field'.",
            )
        col = _check_column_usable(catalog, dataset_id, target_field, f"{context}.target_field")
        if col.role == "weight" or col.name in WEIGHT_COLUMNS:
            raise DSLValidationError(
                code="WEIGHT_AS_TARGET_FORBIDDEN",
                message=f"Kolom penimbang '{target_field}' tidak boleh dijadikan target agregasi.",
                field=target_field,
            )
        if not col.is_numeric:
            raise DSLValidationError(
                code="NON_NUMERIC_TARGET",
                message=f"Kolom target '{target_field}' bertipe {col.data_type}; metrik '{metric_type}' butuh kolom numerik.",
                field=target_field,
            )
        return

    if metric_type == "weighted_count":
        if target_field:
            _check_column_usable(catalog, dataset_id, target_field, f"{context}.target_field")
        return


def validate_dsl(dsl: QueryDSL, catalog: SemanticCatalog) -> list[str]:
    """Validate QueryDSL against catalog, privacy rules, and survey methodology.

    Returns a list of non-blocking guardrail/methodology notes.
    Raises DSLValidationError if any hard rule is violated.
    """
    notes: list[str] = []

    if dsl.intent in ("ml_cluster_regions", "ml_risk_explanation"):
        raise DSLValidationError(
            code="ML_TOOL_NOT_CONNECTED",
            message=(
                f"Intent '{dsl.intent}' menunggu integrasi modul pemodelan cerdas dari jalur KCV (`ml_analytics/`)."
            ),
        )

    # Check unique datasets & existence
    if len(set(dsl.datasets)) != len(dsl.datasets):
        raise DSLValidationError(code="DUPLICATE_DATASET", message="Daftar 'datasets' tidak boleh duplikat.")

    dataset_metas = []
    for ds_id in dsl.datasets:
        meta = catalog.get_dataset(ds_id)
        if meta is None:
            raise DSLValidationError(
                code="UNKNOWN_DATASET",
                message=f"Dataset '{ds_id}' tidak terdaftar di semantic catalog.",
                field="datasets",
            )
        dataset_metas.append(meta)

    families = {m.survey_family for m in dataset_metas}

    # Hard methodology guardrail: forbid row-level join across Sakernas and Susenas
    if len(families) > 1 and dsl.intent != "cross_survey_compare":
        raise DSLValidationError(
            code="CROSS_SURVEY_ROW_JOIN_FORBIDDEN",
            message=(
                "Penggabungan baris lintas survei (Sakernas & Susenas) dilarang karena berasal dari "
                "sampel berbeda. Gunakan intent 'cross_survey_compare' dengan agregasi per wilayah/tipe daerah."
            ),
            field="intent",
        )

    if dsl.intent == "cross_survey_compare":
        if dsl.cross_survey_spec is None:
            raise DSLValidationError(
                code="MISSING_CROSS_SURVEY_SPEC",
                message="Intent 'cross_survey_compare' wajib menyertakan 'cross_survey_spec'.",
                field="cross_survey_spec",
            )
        if dsl.metric.type != "cross_survey_indicators":
            raise DSLValidationError(
                code="METRIC_INTENT_MISMATCH",
                message="Intent 'cross_survey_compare' wajib menggunakan metric.type='cross_survey_indicators'.",
                field="metric.type",
            )
        join_level = dsl.cross_survey_spec.join_level
        seen_aliases: set[str] = set()
        for idx, ind in enumerate(dsl.cross_survey_spec.indicators):
            if ind.alias in seen_aliases:
                raise DSLValidationError(
                    code="DUPLICATE_INDICATOR_ALIAS",
                    message=f"Alias indikator '{ind.alias}' digunakan lebih dari sekali.",
                    field="cross_survey_spec.indicators",
                )
            seen_aliases.add(ind.alias)
            if ind.dataset not in dsl.datasets:
                raise DSLValidationError(
                    code="INDICATOR_DATASET_MISMATCH",
                    message=f"Dataset '{ind.dataset}' pada indikator '{ind.alias}' harus tercantum di 'datasets'.",
                    field="cross_survey_spec.indicators",
                )
            _check_column_usable(catalog, ind.dataset, join_level, f"cross_survey_spec.join_level[{idx}]")
            _validate_metric_for_dataset(
                catalog,
                ind.dataset,
                ind.metric.type,
                ind.metric.target_field,
                ind.metric.numerator_condition,
                f"indicators[{ind.alias}]",
            )
            for rule in ind.filters:
                _validate_filter_rule(catalog, ind.dataset, rule, f"indicators[{ind.alias}].filters")

        notes.append(
            f"Perbandingan lintas survei dilakukan secara agregat pada level '{join_level}' "
            "(bukan penggabungan responden individu)."
        )
        return notes

    # Single-dataset intents (aggregate_query / compare_regions)
    if len(dsl.datasets) != 1:
        raise DSLValidationError(
            code="MULTIPLE_DATASETS_NOT_ALLOWED",
            message=f"Intent '{dsl.intent}' hanya mendukung 1 dataset. Untuk lintas survei gunakan 'cross_survey_compare'.",
            field="datasets",
        )

    ds = dataset_metas[0]
    if dsl.metric.type in ("cross_survey_indicators", "cluster_profile"):
        raise DSLValidationError(
            code="METRIC_INTENT_MISMATCH",
            message=f"Metrik '{dsl.metric.type}' tidak sesuai untuk intent '{dsl.intent}'.",
            field="metric.type",
        )

    if dsl.metric.weight_column and dsl.metric.weight_column not in ds.available_weights:
        raise DSLValidationError(
            code="INVALID_WEIGHT_COLUMN",
            message=(
                f"Penimbang '{dsl.metric.weight_column}' tidak valid untuk '{ds.id}'. "
                f"Pilihan yang tersedia: {', '.join(ds.available_weights)}."
            ),
            field="metric.weight_column",
        )

    _validate_metric_for_dataset(
        catalog,
        ds.id,
        dsl.metric.type,
        dsl.metric.target_field,
        dsl.metric.numerator_condition,
        "metric",
    )

    for rule in dsl.filters:
        _validate_filter_rule(catalog, ds.id, rule, "filters")

    if len(set(dsl.group_by)) != len(dsl.group_by):
        raise DSLValidationError(code="DUPLICATE_GROUP_BY", message="Kolom pada 'group_by' tidak boleh duplikat.")

    for gb in dsl.group_by:
        col = _check_column_usable(catalog, ds.id, gb, "group_by")
        if col.role == "weight" or col.name in WEIGHT_COLUMNS:
            raise DSLValidationError(
                code="WEIGHT_AS_GROUP_FORBIDDEN",
                message=f"Kolom penimbang '{gb}' tidak boleh dipakai pada 'group_by'.",
                field=gb,
            )
        if col.is_float:
            raise DSLValidationError(
                code="CONTINUOUS_GROUP_BY_FORBIDDEN",
                message=(
                    f"Kolom numerik kontinu '{gb}' ({col.data_type}) tidak diperbolehkan pada 'group_by' "
                    "untuk mencegah sel mikro dan risiko re-identifikasi."
                ),
                field=gb,
            )

    if dsl.intent == "compare_regions" and not any(g in ("KODE_WILAYAH", "KODE_KAB", "NAMA_KAB", "TIPE_DAERAH") for g in dsl.group_by):
        notes.append("Intent 'compare_regions' disarankan menyertakan 'KODE_WILAYAH' atau 'TIPE_DAERAH' pada group_by.")

    return notes


def _collect_condition_fields(group: ConditionGroup, out: set[str]) -> None:
    for rule in group.rules:
        if isinstance(rule, ConditionGroup):
            _collect_condition_fields(rule, out)
        else:
            out.add(rule.field)


def extract_referenced_variables(dsl: QueryDSL) -> list[tuple[str, str]]:
    """Return ordered unique list of (dataset_id, variable_name) referenced by the DSL."""
    seen: set[tuple[str, str]] = set()
    ordered: list[tuple[str, str]] = []

    def add(ds_id: str, field_name: str) -> None:
        key = (ds_id, field_name.upper())
        if key not in seen:
            seen.add(key)
            ordered.append(key)

    if dsl.intent == "cross_survey_compare" and dsl.cross_survey_spec is not None:
        join_col = dsl.cross_survey_spec.join_level
        for ind in dsl.cross_survey_spec.indicators:
            add(ind.dataset, join_col)
            if ind.metric.target_field:
                add(ind.dataset, ind.metric.target_field)
            if ind.metric.numerator_condition:
                fset: set[str] = set()
                _collect_condition_fields(ind.metric.numerator_condition, fset)
                for f in sorted(fset):
                    add(ind.dataset, f)
            for r in ind.filters:
                add(ind.dataset, r.field)
        return ordered

    ds_id = dsl.datasets[0]
    if dsl.metric.target_field:
        add(ds_id, dsl.metric.target_field)
    if dsl.metric.numerator_condition:
        fset = set()
        _collect_condition_fields(dsl.metric.numerator_condition, fset)
        for f in sorted(fset):
            add(ds_id, f)
    for r in dsl.filters:
        add(ds_id, r.field)
    for g in dsl.group_by:
        add(ds_id, g)
    return ordered
