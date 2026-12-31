"""Parameterized DuckDB SQL compiler for validated PolicyCopilot QueryDSL."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from backend.catalog_loader import ColumnMeta, SemanticCatalog
from backend.dsl_models import ConditionGroup, FilterRule, QueryDSL

# Only safe double-quoted DuckDB identifiers emitted from validated catalog names
def _q(ident: str) -> str:
    return '"' + ident.replace('"', '""') + '"'


def _coerce_param(col: ColumnMeta, val: Any) -> Any:
    if val is None:
        return None
    if col.is_numeric:
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return val
        s = str(val).strip()
        if col.is_float:
            return float(s)
        f = float(s)
        return int(f) if f.is_integer() else f
    if col.is_string:
        s = str(val).strip()
        # Normalize 1-digit integer passed for 2-char zero-padded BPS geo codes
        if col.name in ("KODE_PROV", "KODE_KAB") and s.isdigit() and len(s) == 1:
            return s.zfill(2)
        return s
    return val


@dataclass(frozen=True)
class CompiledQuery:
    sql: str
    params: list[Any]
    datasets_used: list[str]
    weight_columns: list[str]
    columns_meta: list[dict[str, str | None]]
    unit: str
    metric_keys: list[str]
    group_by_fields: list[str]
    is_cross_survey: bool
    indicator_sample_keys: dict[str, str]  # metric_key -> sample_count column key


class WeightedSQLCompiler:
    def __init__(self, catalog: SemanticCatalog) -> None:
        self.catalog = catalog

    def _compile_rule(
        self,
        dataset_id: str,
        rule: FilterRule,
        params: list[Any],
        table_alias: str | None = None,
    ) -> str:
        col = self.catalog.get_column(dataset_id, rule.field)
        assert col is not None, f"Validator must verify column {rule.field} exists"
        col_sql = f"{table_alias}.{_q(col.name)}" if table_alias else _q(col.name)

        if rule.op == "is_not_null":
            return f"{col_sql} IS NOT NULL"

        if rule.op in ("eq", "neq", "gt", "gte", "lt", "lte"):
            op_map = {
                "eq": "=",
                "neq": "!=",
                "gt": ">",
                "gte": ">=",
                "lt": "<",
                "lte": "<=",
            }
            params.append(_coerce_param(col, rule.value))
            return f"{col_sql} {op_map[rule.op]} ?"

        if rule.op in ("in", "not_in"):
            assert isinstance(rule.value, list)
            placeholders = ", ".join("?" for _ in rule.value)
            for v in rule.value:
                params.append(_coerce_param(col, v))
            sql_op = "IN" if rule.op == "in" else "NOT IN"
            return f"{col_sql} {sql_op} ({placeholders})"

        if rule.op == "between":
            assert isinstance(rule.value, list) and len(rule.value) == 2
            params.append(_coerce_param(col, rule.value[0]))
            params.append(_coerce_param(col, rule.value[1]))
            return f"{col_sql} BETWEEN ? AND ?"

        raise ValueError(f"Operator tidak didukung: {rule.op}")

    def _compile_condition_group(
        self,
        dataset_id: str,
        group: ConditionGroup,
        params: list[Any],
        table_alias: str | None = None,
    ) -> str:
        parts: list[str] = []
        for r in group.rules:
            if isinstance(r, ConditionGroup):
                parts.append(f"({self._compile_condition_group(dataset_id, r, params, table_alias)})")
            else:
                parts.append(self._compile_rule(dataset_id, r, params, table_alias))
        joiner = f" {group.logic} "
        return joiner.join(parts)

    def _build_where_clause(
        self,
        dataset_id: str,
        filters: list[FilterRule],
        params: list[Any],
    ) -> str:
        if not filters:
            return ""
        conds = [self._compile_rule(dataset_id, r, params) for r in filters]
        return "WHERE " + " AND ".join(conds)

    def _metric_expression(
        self,
        dataset_id: str,
        metric_type: str,
        weight_col: str,
        target_field: str | None,
        numerator_condition: ConditionGroup | None,
        params: list[Any],
    ) -> tuple[str, str, str]:
        """Return (metric_sql, sample_count_sql, unit) for non-median aggregations."""
        w = f"COALESCE(CAST({_q(weight_col)} AS DOUBLE), 0.0)"

        if metric_type == "weighted_count":
            return f"ROUND(SUM({w}), 2)", "COUNT(*)", "estimasi populasi/RT tertimbang"

        if metric_type == "weighted_percentage":
            assert numerator_condition is not None
            cond_sql = self._compile_condition_group(dataset_id, numerator_condition, params)
            expr = (
                f"ROUND(100.0 * SUM(CASE WHEN ({cond_sql}) THEN {w} ELSE 0.0 END) "
                f"/ NULLIF(SUM({w}), 0.0), 2)"
            )
            return expr, "COUNT(*)", "persen (%)"

        if metric_type == "weighted_mean":
            assert target_field is not None
            t = f"CAST({_q(target_field)} AS DOUBLE)"
            expr = (
                f"ROUND(SUM(CASE WHEN {_q(target_field)} IS NOT NULL THEN {t} * {w} ELSE 0.0 END) "
                f"/ NULLIF(SUM(CASE WHEN {_q(target_field)} IS NOT NULL THEN {w} ELSE 0.0 END), 0.0), 2)"
            )
            return expr, f"COUNT({_q(target_field)})", "rata-rata tertimbang"

        if metric_type == "weighted_sum":
            assert target_field is not None
            t = f"CAST({_q(target_field)} AS DOUBLE)"
            expr = f"ROUND(SUM(CASE WHEN {_q(target_field)} IS NOT NULL THEN {t} * {w} ELSE 0.0 END), 2)"
            return expr, f"COUNT({_q(target_field)})", "total tertimbang"

        raise ValueError(f"Metric type tidak didukung di _metric_expression: {metric_type}")

    def compile(self, dsl: QueryDSL) -> CompiledQuery:
        if dsl.intent == "cross_survey_compare":
            return self._compile_cross_survey(dsl)
        return self._compile_single_dataset(dsl)

    def _compile_single_dataset(self, dsl: QueryDSL) -> CompiledQuery:
        ds_id = dsl.datasets[0]
        ds = self.catalog.get_dataset(ds_id)
        assert ds is not None
        weight_col = dsl.metric.weight_column or ds.default_weight
        params: list[Any] = []

        group_cols = list(dsl.group_by)
        include_nama_kab = "KODE_WILAYAH" in group_cols and "NAMA_KAB" not in group_cols and ds.columns.get("NAMA_KAB") is not None

        if dsl.metric.type == "weighted_median":
            return self._compile_weighted_median(dsl, ds_id, weight_col, group_cols, include_nama_kab)

        metric_sql, count_sql, unit = self._metric_expression(
            ds_id,
            dsl.metric.type,
            weight_col,
            dsl.metric.target_field,
            dsl.metric.numerator_condition,
            params,
        )
        where_sql = self._build_where_clause(ds_id, dsl.filters, params)

        select_parts: list[str] = []
        group_parts: list[str] = []
        columns_meta: list[dict[str, str | None]] = []

        for g in group_cols:
            select_parts.append(f"{_q(g)} AS {g.lower()}")
            group_parts.append(_q(g))
            col_meta = self.catalog.get_column(ds_id, g)
            columns_meta.append(
                {
                    "key": g.lower(),
                    "label": col_meta.label if col_meta else g,
                    "role": "dimension",
                    "unit": None,
                }
            )
            if g == "KODE_WILAYAH" and include_nama_kab:
                select_parts.append("MAX(\"NAMA_KAB\") AS nama_kab")
                columns_meta.append(
                    {
                        "key": "nama_kab",
                        "label": "Kabupaten/Kota",
                        "role": "dimension",
                        "unit": None,
                    }
                )

        select_parts.append(f"{metric_sql} AS metric_value")
        select_parts.append(f"{count_sql} AS sample_count")

        metric_label = dsl.metric.label or f"{dsl.metric.type} ({dsl.metric.target_field or ds_id})"
        columns_meta.extend(
            [
                {"key": "metric_value", "label": metric_label, "role": "metric", "unit": unit},
                {"key": "sample_count", "label": "Jumlah Sampel (n)", "role": "count", "unit": "observasi"},
                {"key": "reliability_flag", "label": "Status Reliabilitas", "role": "flag", "unit": None},
            ]
        )

        sql = f"SELECT {', '.join(select_parts)} FROM {_q(ds_id)}"
        if where_sql:
            sql += f" {where_sql}"
        if group_parts:
            sql += f" GROUP BY {', '.join(group_parts)}"

        order_field = "metric_value"
        order_dir = "DESC"
        if dsl.order_by is not None:
            order_dir = dsl.order_by.direction.upper()
            if dsl.order_by.field == "group_key" and group_cols:
                order_field = group_cols[0].lower()
            elif dsl.order_by.field == "sample_count":
                order_field = "sample_count"
            else:
                order_field = "metric_value"
        if group_parts:
            sql += f" ORDER BY {order_field} {order_dir} NULLS LAST"
        sql += f" LIMIT {int(dsl.limit)}"

        return CompiledQuery(
            sql=sql,
            params=params,
            datasets_used=[ds_id],
            weight_columns=[weight_col],
            columns_meta=columns_meta,
            unit=unit,
            metric_keys=["metric_value"],
            group_by_fields=group_cols,
            is_cross_survey=False,
            indicator_sample_keys={"metric_value": "sample_count"},
        )

    def _compile_weighted_median(
        self,
        dsl: QueryDSL,
        ds_id: str,
        weight_col: str,
        group_cols: list[str],
        include_nama_kab: bool,
    ) -> CompiledQuery:
        assert dsl.metric.target_field is not None
        target = dsl.metric.target_field
        params: list[Any] = []
        where_sql = self._build_where_clause(ds_id, dsl.filters, params)

        base_filter = f"{_q(target)} IS NOT NULL AND COALESCE(CAST({_q(weight_col)} AS DOUBLE), 0.0) > 0"
        combined_where = f"{where_sql} AND {base_filter}" if where_sql else f"WHERE {base_filter}"

        grp_select = [f"{_q(g)} AS {g.lower()}" for g in group_cols]
        if include_nama_kab:
            grp_select.append('"NAMA_KAB" AS nama_kab')
        grp_keys = [g.lower() for g in group_cols]
        part_clause = f"PARTITION BY {', '.join(grp_keys)}" if grp_keys else ""
        order_clause = f"ORDER BY {', '.join(grp_keys)}, val" if grp_keys else "ORDER BY val"

        select_parts = [g for g in grp_keys]
        if include_nama_kab:
            select_parts.append("MAX(nama_kab) AS nama_kab")
        select_parts.append("ROUND(MIN(val), 2) AS metric_value")
        select_parts.append("MAX(sample_count) AS sample_count")

        grp_base_sql = (", " + ", ".join(grp_select)) if grp_select else ""
        group_by_outer = f"GROUP BY {', '.join(grp_keys)}" if grp_keys else ""

        order_field = "metric_value"
        order_dir = "DESC"
        if dsl.order_by is not None:
            order_dir = dsl.order_by.direction.upper()
            if dsl.order_by.field == "group_key" and grp_keys:
                order_field = grp_keys[0]
            elif dsl.order_by.field == "sample_count":
                order_field = "sample_count"

        sql = (
            f"WITH base AS ("
            f"SELECT CAST({_q(target)} AS DOUBLE) AS val, "
            f"CAST({_q(weight_col)} AS DOUBLE) AS w"
            f"{grp_base_sql} "
            f"FROM {_q(ds_id)} {combined_where}"
            f"), ordered AS ("
            f"SELECT val, w{', ' + ', '.join(grp_keys) if grp_keys else ''}"
            f"{', nama_kab' if include_nama_kab else ''}, "
            f"SUM(w) OVER ({part_clause + ' ' if part_clause else ''}ORDER BY val ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cum_w, "
            f"SUM(w) OVER ({part_clause}) AS tot_w, "
            f"COUNT(*) OVER ({part_clause}) AS sample_count "
            f"FROM base"
            f") "
            f"SELECT {', '.join(select_parts)} FROM ordered "
            f"WHERE cum_w >= 0.5 * tot_w "
            f"{group_by_outer}"
        )
        if grp_keys:
            sql += f" ORDER BY {order_field} {order_dir} NULLS LAST"
        sql += f" LIMIT {int(dsl.limit)}"

        columns_meta: list[dict[str, str | None]] = []
        for g in group_cols:
            cm = self.catalog.get_column(ds_id, g)
            columns_meta.append({"key": g.lower(), "label": cm.label if cm else g, "role": "dimension", "unit": None})
            if g == "KODE_WILAYAH" and include_nama_kab:
                columns_meta.append({"key": "nama_kab", "label": "Kabupaten/Kota", "role": "dimension", "unit": None})
        columns_meta.extend(
            [
                {
                    "key": "metric_value",
                    "label": dsl.metric.label or f"Median tertimbang {target}",
                    "role": "metric",
                    "unit": "median tertimbang",
                },
                {"key": "sample_count", "label": "Jumlah Sampel (n)", "role": "count", "unit": "observasi"},
                {"key": "reliability_flag", "label": "Status Reliabilitas", "role": "flag", "unit": None},
            ]
        )

        return CompiledQuery(
            sql=sql,
            params=params,
            datasets_used=[ds_id],
            weight_columns=[weight_col],
            columns_meta=columns_meta,
            unit="median tertimbang",
            metric_keys=["metric_value"],
            group_by_fields=group_cols,
            is_cross_survey=False,
            indicator_sample_keys={"metric_value": "sample_count"},
        )

    def _compile_cross_survey(self, dsl: QueryDSL) -> CompiledQuery:
        assert dsl.cross_survey_spec is not None
        join_col = dsl.cross_survey_spec.join_level
        params: list[Any] = []
        ctes: list[str] = []
        union_parts: list[str] = []
        select_parts: list[str] = [f"k.join_key AS {join_col.lower()}"]
        join_clauses: list[str] = []
        weights_used: list[str] = []
        datasets_used: list[str] = []
        metric_keys: list[str] = []
        indicator_sample_keys: dict[str, str] = {}

        columns_meta: list[dict[str, str | None]] = [
            {
                "key": join_col.lower(),
                "label": "Kode Wilayah" if join_col == "KODE_WILAYAH" else "Tipe Daerah",
                "role": "dimension",
                "unit": None,
            }
        ]
        if join_col == "KODE_WILAYAH":
            select_parts.append("w.nama_kab AS nama_kab")
            columns_meta.append(
                {"key": "nama_kab", "label": "Kabupaten/Kota", "role": "dimension", "unit": None}
            )

        sample_exprs: list[str] = []

        for idx, ind in enumerate(dsl.cross_survey_spec.indicators):
            ds = self.catalog.get_dataset(ind.dataset)
            assert ds is not None
            wcol = ds.default_weight
            if ind.dataset not in datasets_used:
                datasets_used.append(ind.dataset)
            if wcol not in weights_used:
                weights_used.append(wcol)

            # Compile SELECT metric expression BEFORE WHERE clause so `?` param order matches SQL text!
            metric_sql, count_sql, unit = self._metric_expression(
                ind.dataset,
                ind.metric.type,
                wcol,
                ind.metric.target_field,
                ind.metric.numerator_condition,
                params,
            )
            where_sql = self._build_where_clause(ind.dataset, ind.filters, params)
            cte_name = f"ind_{idx}"
            ctes.append(
                f"{cte_name} AS ("
                f"SELECT {_q(join_col)} AS join_key, "
                f"{metric_sql} AS {ind.alias}, "
                f"{count_sql} AS sample_count_{ind.alias} "
                f"FROM {_q(ind.dataset)} {where_sql} "
                f"GROUP BY {_q(join_col)}"
                f")"
            )
            union_parts.append(f"SELECT join_key FROM {cte_name}")
            join_clauses.append(f"LEFT JOIN {cte_name} ON k.join_key = {cte_name}.join_key")
            select_parts.append(f"{cte_name}.{ind.alias} AS {ind.alias}")
            select_parts.append(f"COALESCE({cte_name}.sample_count_{ind.alias}, 0) AS sample_count_{ind.alias}")
            sample_exprs.append(f"COALESCE({cte_name}.sample_count_{ind.alias}, 0)")

            metric_keys.append(ind.alias)
            indicator_sample_keys[ind.alias] = f"sample_count_{ind.alias}"
            columns_meta.append({"key": ind.alias, "label": f"{ind.alias} ({ind.dataset})", "role": "metric", "unit": unit})
            columns_meta.append(
                {
                    "key": f"sample_count_{ind.alias}",
                    "label": f"Sampel {ind.alias} (n)",
                    "role": "count",
                    "unit": "observasi",
                }
            )

        # Conservative overall sample_count = minimum across indicators
        min_sample_sql = f"LEAST({', '.join(sample_exprs)})" if len(sample_exprs) > 1 else sample_exprs[0]
        select_parts.append(f"{min_sample_sql} AS sample_count")
        columns_meta.append(
            {"key": "sample_count", "label": "Sampel Minimum Lintas Survei (n)", "role": "count", "unit": "observasi"}
        )
        columns_meta.append({"key": "reliability_flag", "label": "Status Reliabilitas", "role": "flag", "unit": None})

        ctes.append(f"keys AS ({' UNION '.join(union_parts)})")

        wilayah_join = "LEFT JOIN dim_wilayah w ON k.join_key = w.kode_wilayah" if join_col == "KODE_WILAYAH" else ""
        order_field = join_col.lower()
        order_dir = "ASC"
        if dsl.order_by is not None:
            order_dir = dsl.order_by.direction.upper()
            if dsl.order_by.field == "metric_value":
                order_field = metric_keys[0]
            elif dsl.order_by.field == "sample_count":
                order_field = "sample_count"

        sql = (
            f"WITH {', '.join(ctes)} "
            f"SELECT {', '.join(select_parts)} "
            f"FROM keys k {wilayah_join} {' '.join(join_clauses)} "
            f"ORDER BY {order_field} {order_dir} NULLS LAST "
            f"LIMIT {int(dsl.limit)}"
        )

        return CompiledQuery(
            sql=sql,
            params=params,
            datasets_used=datasets_used,
            weight_columns=weights_used,
            columns_meta=columns_meta,
            unit="multi-indikator (lintas survei)",
            metric_keys=metric_keys,
            group_by_fields=[join_col],
            is_cross_survey=True,
            indicator_sample_keys=indicator_sample_keys,
        )
