"""Orchestrator for validated, read-only, SDC-guarded DuckDB execution."""

from __future__ import annotations

import json
import time
import uuid
from datetime import datetime, timezone
from typing import Any

import duckdb
from jsonschema import Draft202012Validator

from backend.audit import AuditLogger
from backend.catalog_loader import SemanticCatalog
from backend.compiler import CompiledQuery, WeightedSQLCompiler
from backend.config import BackendConfig
from backend.db.pool import create_pool
from backend.db.repositories import PostgresRepository
from backend.dsl_models import QueryDSL
from backend.sdc import apply_sdc
from backend.validator import DSLValidationError, extract_referenced_variables, validate_dsl


class PolicyQueryEngine:
    def __init__(self, config: BackendConfig) -> None:
        self.config = config
        self.catalog = SemanticCatalog.from_file(config.catalog_path)
        self.compiler = WeightedSQLCompiler(self.catalog)
        self.pg_pool = None
        self.repo: PostgresRepository | None = None
        if config.uses_postgres and config.database_url:
            self.pg_pool = create_pool(
                config.database_url,
                min_size=config.db_pool_min,
                max_size=config.db_pool_max,
            )
            self.repo = PostgresRepository(self.pg_pool)
            self.audit: Any = self.repo
        else:
            self.audit = AuditLogger(config.audit_db_path)

        schema = json.loads(config.response_schema_path.read_text(encoding="utf-8"))
        self._response_validator = Draft202012Validator(schema)

    def close(self) -> None:
        if self.pg_pool is not None:
            self.pg_pool.close()

    def _effective_thresholds(self) -> tuple[int, int]:
        min_n = self.config.min_sample_threshold
        warn_n = self.config.low_sample_warning_threshold
        if self.repo is not None:
            try:
                cfg_min = self.repo.get_setting("min_sample_threshold")
                cfg_warn = self.repo.get_setting("low_sample_warning_threshold")
                if isinstance(cfg_min, (int, float)):
                    min_n = int(cfg_min)
                if isinstance(cfg_warn, (int, float)):
                    warn_n = int(cfg_warn)
            except Exception:
                pass
        return min_n, max(warn_n, min_n + 20)

    def _log_audit(
        self,
        *,
        user_id: str | None,
        opd_name: str | None,
        **kwargs: Any,
    ) -> None:
        if self.repo is not None:
            self.repo.log_query(user_id=user_id, opd_name=opd_name, **kwargs)
        else:
            self.audit.log_query(**kwargs)

    def validate_and_compile(self, dsl: QueryDSL) -> tuple[CompiledQuery, list[str]]:
        notes = validate_dsl(dsl, self.catalog)
        compiled = self.compiler.compile(dsl)
        return compiled, notes

    def _build_citations(self, dsl: QueryDSL) -> list[dict[str, str | None]]:
        refs = extract_referenced_variables(dsl)
        citations: list[dict[str, str | None]] = []
        for ds_id, var_name in refs:
            col = self.catalog.get_column(ds_id, var_name)
            if col is None:
                continue
            citations.append(
                {
                    "dataset": ds_id,
                    "variable": col.name,
                    "label": col.label,
                    "definition_excerpt": None,  # Populated by KCV Hybrid RAG layer when connected
                    "source_document": col.source_document,
                }
            )
        return citations

    def _recommend_visual(self, dsl: QueryDSL, compiled: CompiledQuery, rows: list[dict[str, Any]]) -> dict[str, Any]:
        """Deterministic baseline visual recommender (replaceable by KCV `viz/` engine)."""
        title = dsl.metric.label or f"Hasil Analitik ({', '.join(compiled.datasets_used)})"
        if not rows:
            return {
                "chart_type": "table",
                "title": title,
                "subtitle": "Tidak ada baris yang memenuhi filter.",
                "x_field": None,
                "y_fields": compiled.metric_keys,
                "color_palette": "colorblind_safe_teal_amber",
                "reason": "Hasil kosong ditampilkan dalam bentuk tabel.",
            }
        if len(rows) == 1 and not compiled.group_by_fields:
            return {
                "chart_type": "kpi_card",
                "title": title,
                "subtitle": f"Penimbang: {', '.join(compiled.weight_columns)}",
                "x_field": None,
                "y_fields": compiled.metric_keys,
                "color_palette": "colorblind_safe_teal_amber",
                "reason": "Agregasi tunggal paling jelas ditampilkan sebagai KPI card.",
            }
        if compiled.is_cross_survey and "KODE_WILAYAH" in compiled.group_by_fields:
            return {
                "chart_type": "scatter" if len(compiled.metric_keys) == 2 else "table",
                "title": title,
                "subtitle": "Perbandingan indikator lintas survei pada level kabupaten/kota.",
                "x_field": compiled.metric_keys[0],
                "y_fields": compiled.metric_keys[1:] if len(compiled.metric_keys) > 1 else compiled.metric_keys,
                "color_palette": "colorblind_safe_teal_amber",
                "reason": "Dua indikator lintas survei antar wilayah ideal dianalisis dengan scatter plot.",
            }
        if "KODE_WILAYAH" in compiled.group_by_fields:
            return {
                "chart_type": "horizontal_bar",
                "title": title,
                "subtitle": f"Satuan: {compiled.unit} | Penimbang: {', '.join(compiled.weight_columns)}",
                "x_field": "nama_kab",
                "y_fields": compiled.metric_keys,
                "color_palette": "colorblind_safe_teal_amber",
                "reason": "Perbandingan kategori kabupaten/kota Riau mudah dibaca dengan horizontal bar chart.",
            }
        x_field = compiled.group_by_fields[0].lower() if compiled.group_by_fields else None
        return {
            "chart_type": "bar",
            "title": title,
            "subtitle": f"Satuan: {compiled.unit} | Penimbang: {', '.join(compiled.weight_columns)}",
            "x_field": x_field,
            "y_fields": compiled.metric_keys,
            "color_palette": "colorblind_safe_teal_amber",
            "reason": "Distribusi agregat kategorikal sesuai untuk bar chart.",
        }

    def _build_narrative(
        self,
        compiled: CompiledQuery,
        rows: list[dict[str, Any]],
        suppressed_rows: int,
    ) -> str:
        if not rows:
            return "Tidak ditemukan data yang memenuhi kriteria filter pada dataset terpilih."
        valid_rows = [r for r in rows if not r.get("suppressed")]
        if not valid_rows:
            return (
                f"Seluruh {len(rows)} baris hasil kueri disupresi oleh SDC guardrail karena "
                "jumlah sampel mentah berada di bawah ambang batas keamanan privasi."
            )
        if not compiled.group_by_fields and len(valid_rows) == 1:
            r = valid_rows[0]
            val = r.get(compiled.metric_keys[0])
            return (
                f"Estimasi tertimbang ({', '.join(compiled.weight_columns)}) menghasilkan nilai "
                f"{val} ({compiled.unit}) dari total sampel mentah n = {r['sample_count']:,}."
            )
        mkey = compiled.metric_keys[0]
        label_key = "nama_kab" if "nama_kab" in valid_rows[0] else compiled.group_by_fields[0].lower()
        numeric_valid = [r for r in valid_rows if r.get(mkey) is not None]
        if numeric_valid:
            top = max(numeric_valid, key=lambda x: x[mkey])
            low = min(numeric_valid, key=lambda x: x[mkey])
            extra = (
                f" Sebanyak {suppressed_rows} kelompok disupresi SDC." if suppressed_rows > 0 else ""
            )
            return (
                f"Dari {len(rows)} kelompok pada {', '.join(compiled.datasets_used)} "
                f"(penimbang: {', '.join(compiled.weight_columns)}), nilai tertinggi indikator '{mkey}' "
                f"terdapat pada {top.get(label_key)} ({top[mkey]}) dan terendah pada "
                f"{low.get(label_key)} ({low[mkey]}).{extra}"
            )
        return f"Kueri mengembalikan {len(rows)} baris agregat terverifikasi."

    def execute(
        self,
        question: str,
        dsl: QueryDSL,
        llm_provider: str | None = "direct_dsl",
        user_id: str | None = None,
        opd_name: str | None = None,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()
        response_id = f"pcr-{uuid.uuid4().hex[:12]}"
        ts = datetime.now(timezone.utc).isoformat()

        try:
            compiled, val_notes = self.validate_and_compile(dsl)
        except DSLValidationError as exc:
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
            self._log_audit(
                user_id=user_id,
                opd_name=opd_name,
                response_id=response_id,
                timestamp_utc=ts,
                question=question,
                status="rejected_guardrail",
                datasets_used=list(dsl.datasets),
                validated_dsl=dsl.model_dump(mode="json"),
                compiled_sql=f"-- REJECTED ({exc.code}): {exc.message}",
                execution_ms=elapsed_ms,
                total_sample_n=0,
                suppressed_rows=0,
                llm_provider=llm_provider,
            )
            raise

        if not self.config.duckdb_path.exists():
            raise FileNotFoundError(
                f"Database DuckDB tidak ditemukan di {self.config.duckdb_path}. "
                "Jalankan `python -m etl.run_etl` terlebih dahulu."
            )

        con = duckdb.connect(str(self.config.duckdb_path), read_only=True)
        try:
            cur = con.execute(compiled.sql, compiled.params)
            col_names = [desc[0] for desc in cur.description]
            raw_tuples = cur.fetchall()
        finally:
            con.close()

        raw_rows: list[dict[str, Any]] = []
        for tup in raw_tuples:
            row_dict = {col_names[i]: tup[i] for i in range(len(col_names))}
            if not compiled.is_cross_survey:
                for g in compiled.group_by_fields:
                    if g == "KODE_WILAYAH":
                        continue
                    vlab = self.catalog.resolve_value_label(compiled.datasets_used[0], g, row_dict.get(g.lower()))
                    if vlab is not None:
                        row_dict[f"{g.lower()}_label"] = vlab
            elif "TIPE_DAERAH" in compiled.group_by_fields:
                vlab = self.catalog.resolve_value_label(
                    compiled.datasets_used[0], "TIPE_DAERAH", row_dict.get("tipe_daerah")
                )
                if vlab is not None:
                    row_dict["tipe_daerah_label"] = vlab
            raw_rows.append(row_dict)

        server_min_n, server_warn_n = self._effective_thresholds()
        threshold = max(dsl.min_sample_threshold, server_min_n)
        sdc_res = apply_sdc(
            raw_rows=raw_rows,
            metric_keys=compiled.metric_keys,
            indicator_sample_keys=compiled.indicator_sample_keys,
            min_sample_threshold=threshold,
            low_sample_warning_threshold=server_warn_n,
            is_cross_survey=compiled.is_cross_survey,
        )

        guardrail_notes = [*val_notes, *sdc_res.notes]
        if dsl.min_sample_threshold < server_min_n:
            guardrail_notes.append(
                f"Ambang batas minimum sampel dinaikkan ke {threshold} sesuai kebijakan server."
            )

        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        cross_note = (
            "Integrasi lintas Sakernas & Susenas dilakukan pada level agregat wilayah/tipe daerah."
            if compiled.is_cross_survey
            else None
        )

        response: dict[str, Any] = {
            "response_id": response_id,
            "status": sdc_res.status,
            "question": question,
            "narrative": self._build_narrative(compiled, sdc_res.rows, sdc_res.suppressed_rows),
            "guardrail_notes": guardrail_notes,
            "data_summary": {
                "datasets_used": compiled.datasets_used,
                "weight_columns": compiled.weight_columns,
                "unit": compiled.unit,
                "total_sample_n": sdc_res.total_sample_n,
                "suppressed_rows": sdc_res.suppressed_rows,
                "min_sample_threshold": threshold,
                "cross_survey_note": cross_note,
            },
            "columns": compiled.columns_meta,
            "rows": sdc_res.rows,
            "citations": self._build_citations(dsl),
            "visual_recommendation": self._recommend_visual(dsl, compiled, sdc_res.rows),
            "ml_insights": None,
            "audit_trail": {
                "timestamp_utc": ts,
                "execution_ms": elapsed_ms,
                "validated_dsl": dsl.model_dump(mode="json"),
                "compiled_sql": compiled.sql,
                "llm_provider": llm_provider,
                "zero_raw_data_exposed": True,
            },
        }

        self._response_validator.validate(response)

        self._log_audit(
            user_id=user_id,
            opd_name=opd_name,
            response_id=response_id,
            timestamp_utc=ts,
            question=question,
            status=sdc_res.status,
            datasets_used=compiled.datasets_used,
            validated_dsl=dsl.model_dump(mode="json"),
            compiled_sql=compiled.sql,
            execution_ms=elapsed_ms,
            total_sample_n=sdc_res.total_sample_n,
            suppressed_rows=sdc_res.suppressed_rows,
            llm_provider=llm_provider,
        )
        return response
