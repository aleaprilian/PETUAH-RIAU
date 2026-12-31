"use client";

import { useState } from "react";
import {
  AlertCircle,
  Code2,
  Play,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { MOCK_FALLBACK_RESPONSE, QUERY_PRESETS, type QueryPreset } from "@/lib/presets";
import type { InsightResponse } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import { InsightPanel } from "@/components/InsightPanel";

type Mode = "presets" | "builder" | "dsl_json";

export default function AnalyzePage() {
  const { backendOnline } = useAuth();
  const [mode, setMode] = useState<Mode>("presets");
  const [question, setQuestion] = useState(QUERY_PRESETS[0].question);
  const [result, setResult] = useState<InsightResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<{ code?: string; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const [datasetId, setDatasetId] = useState("susenas_blok43_202403");
  const [metricType, setMetricType] = useState<"weighted_mean" | "weighted_median" | "weighted_count">("weighted_mean");
  const [targetField, setTargetField] = useState("KAPITA");
  const [groupBy, setGroupBy] = useState<string>("KODE_WILAYAH");
  const [limit, setLimit] = useState(12);

  const [dslText, setDslText] = useState(JSON.stringify(QUERY_PRESETS[0].dsl, null, 2));
  const [validateSqlPreview, setValidateSqlPreview] = useState<string | null>(null);

  async function runQuery(qText: string, dsl: Record<string, unknown>, provider: string) {
    setLoading(true);
    setErrorMsg(null);
    setValidateSqlPreview(null);
    setQuestion(qText);
    try {
      const res = await api.executeQuery(qText, dsl, provider);
      setResult(res);
    } catch (err) {
      setResult(null);
      if (err instanceof ApiError) {
        setErrorMsg({ code: err.code, message: err.message });
      } else {
        setErrorMsg({ message: err instanceof Error ? err.message : "Gagal menghubungi API backend." });
      }
    } finally {
      setLoading(false);
    }
  }

  function handlePresetClick(preset: QueryPreset) {
    setDslText(JSON.stringify(preset.dsl, null, 2));
    void runQuery(preset.question, preset.dsl, preset.isSecurityDemo ? "security_demo" : "preset_builder");
  }

  function buildGuidedDsl(): Record<string, unknown> {
    return {
      dsl_version: "1.0.0",
      intent: groupBy === "KODE_WILAYAH" ? "compare_regions" : "aggregate_query",
      datasets: [datasetId],
      metric:
        metricType === "weighted_count"
          ? { type: "weighted_count", label: `Estimasi Jumlah (${datasetId})` }
          : {
              type: metricType,
              target_field: targetField.trim().toUpperCase(),
              label: `${targetField.trim().toUpperCase()}`,
            },
      filters: [],
      group_by: groupBy === "NONE" ? [] : [groupBy],
      order_by: { field: "metric_value", direction: "desc" },
      limit,
      min_sample_threshold: 30,
    };
  }

  async function handleValidateRawDsl() {
    setErrorMsg(null);
    setValidateSqlPreview(null);
    try {
      const parsed = JSON.parse(dslText) as Record<string, unknown>;
      const res = await api.validateQuery(parsed);
      setValidateSqlPreview(res.compiled_sql);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg({ code: err.code, message: err.message });
      } else {
        setErrorMsg({ message: "Format JSON DSL tidak valid." });
      }
    }
  }

  async function handleExecuteRawDsl() {
    try {
      const parsed = JSON.parse(dslText) as Record<string, unknown>;
      await runQuery(question || "Kueri JSON DSL kustom", parsed, "direct_dsl");
    } catch {
      setErrorMsg({ message: "Format JSON DSL tidak valid." });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] lg:text-[32px] font-bold text-dash-ink tracking-[-0.11px]">
          Tanya Data
        </h1>
        {!backendOnline && (
          <button
            onClick={() => {
              setErrorMsg(null);
              setResult(MOCK_FALLBACK_RESPONSE);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-[12px] font-bold text-amber-800 bg-dash-amberBg rounded-[8px] hover:brightness-95 transition"
          >
            <WifiOff className="w-3.5 h-3.5" /> Pratinjau Mock
          </button>
        )}
      </div>

      {/* Mode Switcher Card */}
      <section className="bg-white rounded-[14px] shadow-dash overflow-hidden">
        <div className="px-6 border-b border-dash-border/70 flex items-center gap-6 overflow-x-auto">
          {[
            { id: "presets", label: "Template Cepat", icon: Sparkles },
            { id: "builder", label: "Susun Kueri", icon: SlidersHorizontal },
            { id: "dsl_json", label: "Mode DSL", icon: Code2 },
          ].map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setMode(m.id as Mode)}
                className={`inline-flex items-center gap-2 py-4 text-[14px] font-bold border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? "border-dash-blue text-dash-blue"
                    : "border-transparent text-dash-muted hover:text-dash-ink"
                }`}
              >
                <Icon className="w-4 h-4" />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="p-6">
          {mode === "presets" && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {QUERY_PRESETS.map((p) => (
                <button
                  key={p.id}
                  disabled={loading}
                  onClick={() => handlePresetClick(p)}
                  className={`text-left p-5 rounded-[12px] border transition-all group ${
                    p.isSecurityDemo
                      ? "border-rose-200 bg-rose-50/40 hover:border-dash-red"
                      : "border-dash-border/70 bg-dash-bg/40 hover:border-dash-blue hover:bg-white hover:shadow-dash-sm"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        p.isSecurityDemo
                          ? "bg-dash-red text-white"
                          : "bg-dash-blueTint text-dash-blue"
                      }`}
                    >
                      {p.tag}
                    </span>
                    {p.isSecurityDemo ? (
                      <ShieldAlert className="w-4 h-4 text-dash-red" />
                    ) : (
                      <Play className="w-3.5 h-3.5 text-dash-muted group-hover:text-dash-blue" />
                    )}
                  </div>
                  <div className="text-[15px] font-bold text-dash-ink leading-snug">{p.label}</div>
                </button>
              ))}
            </div>
          )}

          {mode === "builder" && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[12px] font-bold text-dash-ink/75 mb-1.5">Dataset</label>
                  <select
                    value={datasetId}
                    onChange={(e) => {
                      setDatasetId(e.target.value);
                      if (e.target.value === "susenas_blok43_202403") setTargetField("KAPITA");
                      if (e.target.value === "susenas_ind_202403") setTargetField("R407");
                      if (e.target.value === "sakernas_202408") setTargetField("R16_1");
                    }}
                    className="w-full h-[40px] px-3 text-[13px] font-semibold bg-dash-bg border border-dash-inputBorder rounded-[8px] focus:outline-none focus:border-dash-blue"
                  >
                    <option value="susenas_blok43_202403">Susenas BLOK43</option>
                    <option value="susenas_rt_202403">Susenas KOR RT</option>
                    <option value="susenas_ind_202403">Susenas KOR Individu</option>
                    <option value="sakernas_202408">Sakernas Agt 2024</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-dash-ink/75 mb-1.5">Perhitungan</label>
                  <select
                    value={metricType}
                    onChange={(e) =>
                      setMetricType(e.target.value as "weighted_mean" | "weighted_median" | "weighted_count")
                    }
                    className="w-full h-[40px] px-3 text-[13px] font-semibold bg-dash-bg border border-dash-inputBorder rounded-[8px] focus:outline-none focus:border-dash-blue"
                  >
                    <option value="weighted_mean">Rata-rata</option>
                    <option value="weighted_median">Median</option>
                    <option value="weighted_count">Jumlah Estimasi</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-dash-ink/75 mb-1.5">Variabel</label>
                  <input
                    type="text"
                    disabled={metricType === "weighted_count"}
                    value={metricType === "weighted_count" ? "" : targetField}
                    onChange={(e) => setTargetField(e.target.value)}
                    placeholder="KAPITA, R407, R16_1"
                    className="w-full h-[40px] px-3 text-[13px] font-mono bg-dash-bg border border-dash-inputBorder rounded-[8px] disabled:opacity-50 focus:outline-none focus:border-dash-blue"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-bold text-dash-ink/75 mb-1.5">Kelompok</label>
                  <select
                    value={groupBy}
                    onChange={(e) => setGroupBy(e.target.value)}
                    className="w-full h-[40px] px-3 text-[13px] font-semibold bg-dash-bg border border-dash-inputBorder rounded-[8px] focus:outline-none focus:border-dash-blue"
                  >
                    <option value="KODE_WILAYAH">Kabupaten / Kota</option>
                    <option value="TIPE_DAERAH">Kota vs Desa</option>
                    <option value="NONE">Total Provinsi</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-[12px] text-dash-muted font-semibold">
                  <span>Batas:</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value) || 12)}
                    className="w-16 h-[32px] px-2 bg-dash-bg border border-dash-inputBorder rounded-[6px] font-mono text-[12px]"
                  />
                </div>
                <button
                  disabled={loading}
                  onClick={() => {
                    const built = buildGuidedDsl();
                    setDslText(JSON.stringify(built, null, 2));
                    const qLabel =
                      metricType === "weighted_count"
                        ? `Estimasi jumlah pada ${datasetId}`
                        : `${metricType} ${targetField.toUpperCase()} (${datasetId})`;
                    void runQuery(qLabel, built, "guided_builder");
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-dash-blue hover:bg-dash-blueHover rounded-[8px] shadow-dash-sm disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" />
                  {loading ? "Memproses..." : "Tampilkan"}
                </button>
              </div>
            </div>
          )}

          {mode === "dsl_json" && (
            <div className="space-y-3">
              <textarea
                rows={11}
                value={dslText}
                onChange={(e) => setDslText(e.target.value)}
                spellCheck={false}
                className="w-full p-4 rounded-[12px] bg-[#1F2430] text-slate-100 font-mono text-[12px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-dash-blue"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => void handleValidateRawDsl()}
                  className="px-4 py-2 text-[13px] font-bold text-dash-ink bg-dash-bg hover:bg-dash-tablehead border border-dash-inputBorder rounded-[8px]"
                >
                  Cek SQL
                </button>
                <button
                  disabled={loading}
                  onClick={() => void handleExecuteRawDsl()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-[13px] font-bold text-white bg-dash-blue hover:bg-dash-blueHover rounded-[8px] disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" /> Jalankan
                </button>
              </div>
              {validateSqlPreview && (
                <pre className="p-3.5 rounded-[10px] bg-dash-mintBg/60 text-emerald-950 font-mono text-[11px] whitespace-pre-wrap">
                  {validateSqlPreview}
                </pre>
              )}
            </div>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-[14px] bg-white shadow-dash p-5 flex items-start gap-3 border-l-4 border-dash-red">
          {errorMsg.code ? (
            <ShieldAlert className="w-5 h-5 text-dash-red shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-dash-amber shrink-0 mt-0.5" />
          )}
          <div>
            <div className="text-[14px] font-bold text-dash-ink">
              {errorMsg.code ? `Diblokir (${errorMsg.code})` : "Gagal Memproses"}
            </div>
            <div className="text-[13px] text-dash-muted mt-0.5">{errorMsg.message}</div>
          </div>
        </div>
      )}

      {loading && (
        <div className="bg-white rounded-[14px] shadow-dash p-10 text-center text-[14px] text-dash-muted">
          Memproses data...
        </div>
      )}

      {!loading && result && <InsightPanel data={result} />}
    </div>
  );
}
