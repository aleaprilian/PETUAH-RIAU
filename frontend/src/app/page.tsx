"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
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

export default function HomePage() {
  const { backendOnline } = useAuth();
  const [mode, setMode] = useState<Mode>("presets");
  const [question, setQuestion] = useState(QUERY_PRESETS[0].question);
  const [result, setResult] = useState<InsightResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<{ code?: string; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  // Guided Builder state
  const [datasetId, setDatasetId] = useState("susenas_blok43_202403");
  const [metricType, setMetricType] = useState<"weighted_mean" | "weighted_median" | "weighted_count">("weighted_mean");
  const [targetField, setTargetField] = useState("KAPITA");
  const [groupBy, setGroupBy] = useState<string>("KODE_WILAYAH");
  const [limit, setLimit] = useState(12);

  // Advanced JSON DSL editor state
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
        setErrorMsg({ message: err instanceof Error ? err.message : "Gagal menghubungi backend API." });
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
    const dsl: Record<string, unknown> = {
      dsl_version: "1.0.0",
      intent: groupBy === "KODE_WILAYAH" ? "compare_regions" : "aggregate_query",
      datasets: [datasetId],
      metric:
        metricType === "weighted_count"
          ? { type: "weighted_count", label: `Jumlah tertimbang (${datasetId})` }
          : {
              type: metricType,
              target_field: targetField.trim().toUpperCase(),
              label: `${metricType} ${targetField.trim().toUpperCase()}`,
            },
      filters: [],
      group_by: groupBy === "NONE" ? [] : [groupBy],
      order_by: { field: "metric_value", direction: "desc" },
      limit,
      min_sample_threshold: 30,
    };
    return dsl;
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
      {/* Header Hero */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Analitik Kebijakan Terverifikasi
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Setiap angka dihitung langsung oleh <span className="font-semibold">DuckDB</span> menggunakan bobot resmi BPS, dijaga guardrail <span className="font-semibold">SDC</span>, dan dicatat ke <span className="font-semibold">PostgreSQL</span>.
          </p>
        </div>
        {!backendOnline && (
          <button
            onClick={() => {
              setErrorMsg(null);
              setResult(MOCK_FALLBACK_RESPONSE);
            }}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors self-start"
          >
            <WifiOff className="w-3.5 h-3.5" /> Muat Pratinjau Mock
          </button>
        )}
      </div>

      {/* Mode Switcher & Query Workspace */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-slate-50/50">
          {[
            { id: "presets", label: "Template Kebijakan Riau", icon: Sparkles },
            { id: "builder", label: "Guided Query Builder", icon: SlidersHorizontal },
            { id: "dsl_json", label: "Editor JSON DSL (KCV/Dev)", icon: CheckCircle2 },
          ].map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setMode(m.id as Mode)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? "border-civic-700 text-civic-800 bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {mode === "presets" && (
            <div className="space-y-4">
              <div className="rounded-lg border border-civic-100 bg-civic-50/60 px-4 py-3 text-xs text-civic-900 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-civic-700" />
                <div>
                  <span className="font-semibold">Status integrasi AI/LLM (Jalur KCV):</span>{" "}
                  Pipeline Hybrid RAG (<code className="font-mono">pgvector</code>) sedang dikerjakan pada <code className="font-mono">ai_rag/</code>. Sementara ini gunakan template kebijakan nyata di bawah, <strong>Guided Query Builder</strong>, atau editor JSON DSL yang sudah langsung mengeksekusi DuckDB.
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {QUERY_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    disabled={loading}
                    onClick={() => handlePresetClick(p)}
                    className={`text-left p-4 rounded-xl border transition-all group ${
                      p.isSecurityDemo
                        ? "border-rose-200 bg-rose-50/40 hover:border-rose-400 hover:bg-rose-50"
                        : "border-slate-200 bg-white hover:border-civic-500 hover:shadow-sm"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                          p.isSecurityDemo
                            ? "bg-rose-100 text-rose-700"
                            : "bg-civic-50 text-civic-700"
                        }`}
                      >
                        {p.tag}
                      </span>
                      {p.isSecurityDemo ? (
                        <ShieldAlert className="w-4 h-4 text-rose-500" />
                      ) : (
                        <Play className="w-3.5 h-3.5 text-slate-400 group-hover:text-civic-700" />
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-900 leading-snug">{p.label}</div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{p.description}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === "builder" && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Dataset</label>
                  <select
                    value={datasetId}
                    onChange={(e) => {
                      setDatasetId(e.target.value);
                      if (e.target.value === "susenas_blok43_202403") setTargetField("KAPITA");
                      if (e.target.value === "sakernas_202408") setTargetField("R16_1");
                    }}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic-500/30"
                  >
                    <option value="susenas_blok43_202403">Susenas BLOK43 (Pengeluaran & Gizi)</option>
                    <option value="susenas_rt_202403">Susenas KOR RT</option>
                    <option value="susenas_ind_202403">Susenas KOR Individu</option>
                    <option value="sakernas_202408">Sakernas Agustus 2024</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Metode Agregasi</label>
                  <select
                    value={metricType}
                    onChange={(e) =>
                      setMetricType(e.target.value as "weighted_mean" | "weighted_median" | "weighted_count")
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic-500/30"
                  >
                    <option value="weighted_mean">Rata-rata Tertimbang</option>
                    <option value="weighted_median">Median Tertimbang</option>
                    <option value="weighted_count">Jumlah Populasi/RT Tertimbang</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Variabel Target {metricType === "weighted_count" && "(Opsional)"}
                  </label>
                  <input
                    type="text"
                    disabled={metricType === "weighted_count"}
                    value={metricType === "weighted_count" ? "" : targetField}
                    onChange={(e) => setTargetField(e.target.value)}
                    placeholder="cth. KAPITA, KALORI_KAP, R16_1"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-civic-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kelompokkan Menurut</label>
                  <select
                    value={groupBy}
                    onChange={(e) => setGroupBy(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic-500/30"
                  >
                    <option value="KODE_WILAYAH">Kabupaten/Kota (12 wilayah Riau)</option>
                    <option value="TIPE_DAERAH">Perkotaan vs Perdesaan</option>
                    <option value="NONE">Agregat Provinsi Riau (1 KPI)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span>Batas baris:</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={limit}
                    onChange={(e) => setLimit(Number(e.target.value) || 12)}
                    className="w-16 px-2 py-1 border border-slate-300 rounded font-mono text-xs"
                  />
                  <span className="text-slate-400">· SDC default server: n ≥ 30</span>
                </div>
                <button
                  disabled={loading}
                  onClick={() => {
                    const built = buildGuidedDsl();
                    setDslText(JSON.stringify(built, null, 2));
                    const qLabel =
                      metricType === "weighted_count"
                        ? `Hitung estimasi jumlah tertimbang pada ${datasetId}`
                        : `Hitung ${metricType} variabel ${targetField.toUpperCase()} pada ${datasetId}`;
                    void runQuery(qLabel, built, "guided_builder");
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-civic-700 hover:bg-civic-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" />
                  {loading ? "Menjalankan..." : "Jalankan Kueri Terverifikasi"}
                </button>
              </div>
            </div>
          )}

          {mode === "dsl_json" && (
            <div className="space-y-3">
              <textarea
                rows={12}
                value={dslText}
                onChange={(e) => setDslText(e.target.value)}
                spellCheck={false}
                className="w-full p-3.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-civic-500"
              />
              <div className="flex flex-wrap items-center gap-2 justify-end">
                <button
                  onClick={() => void handleValidateRawDsl()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Validasi & Preview SQL
                </button>
                <button
                  disabled={loading}
                  onClick={() => void handleExecuteRawDsl()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-civic-700 hover:bg-civic-800 rounded-lg disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" /> Eksekusi JSON DSL
                </button>
              </div>
              {validateSqlPreview && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-1.5">
                  <div className="text-xs font-semibold text-emerald-800">
                    Valid — SQL DuckDB Terkompilasi:
                  </div>
                  <pre className="text-[11px] font-mono text-emerald-950 whitespace-pre-wrap">
                    {validateSqlPreview}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Guardrail / Error Alert */}
      {errorMsg && (
        <div
          className={`rounded-xl border p-4 flex items-start gap-3 ${
            errorMsg.code
              ? "bg-rose-50 border-rose-200 text-rose-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          {errorMsg.code ? (
            <ShieldAlert className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
          )}
          <div className="space-y-1">
            <div className="text-sm font-bold">
              {errorMsg.code ? `Ditolak Guardrail (${errorMsg.code})` : "Gagal Memproses Kueri"}
            </div>
            <div className="text-xs leading-relaxed">{errorMsg.message}</div>
            {errorMsg.code && (
              <div className="text-[11px] text-rose-700">
                Upaya ini otomatis tercatat pada halaman <strong>Audit Trail SPBE</strong> dengan status <code className="font-mono">rejected_guardrail</code>.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Results */}
      {loading && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Memvalidasi DSL &amp; menjalankan kueri tertimbang di DuckDB...
        </div>
      )}

      {!loading && result && <InsightPanel data={result} />}
    </div>
  );
}
