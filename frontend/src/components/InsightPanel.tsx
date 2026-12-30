"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  Code2,
  Download,
  FileJson,
  FileText,
  Printer,
  ShieldAlert,
  Table as TableIcon,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { api } from "@/lib/api";
import type { InsightResponse } from "@/lib/types";
import { InsightChart } from "./InsightChart";

type TabKey = "citations" | "table" | "sql" | "dsl";

function downloadSafeCSV(data: InsightResponse) {
  const keys = data.columns?.length
    ? data.columns.map((c) => c.key)
    : Object.keys(data.rows[0] || {});
  const header = keys.join(",");
  const lines = data.rows.map((row) =>
    keys
      .map((k) => {
        const val = row[k];
        if (val === null || val === undefined) return "";
        const str = String(val).replace(/"/g, '""');
        return str.includes(",") || str.includes('"') ? `"${str}"` : str;
      })
      .join(",")
  );
  const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${data.response_id}_agregat_aman.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function InsightPanel({ data }: { data: InsightResponse }) {
  const [tab, setTab] = useState<TabKey>("citations");
  const [feedbackSent, setFeedbackSent] = useState<"up" | "down" | null>(null);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"html" | "markdown" | null>(null);

  const isMock = data.audit_trail.llm_provider === "mock";

  async function handleExportBrief(format: "html" | "markdown") {
    setExporting(format);
    setFeedbackError(null);
    try {
      const content = await api.exportBrief(data, format);
      const mime = format === "html" ? "text/html;charset=utf-8;" : "text/markdown;charset=utf-8;";
      const ext = format === "html" ? "html" : "md";
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${data.response_id}_executive_brief.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : "Gagal mengekspor Executive Brief");
    } finally {
      setExporting(null);
    }
  }

  async function handleFeedback(rating: "up" | "down") {
    if (isMock) {
      setFeedbackSent(rating);
      return;
    }
    setFeedbackError(null);
    try {
      await api.submitFeedback(data.response_id, rating, feedbackComment || undefined);
      setFeedbackSent(rating);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : "Gagal mengirim umpan balik");
    }
  }

  const statusBadge =
    data.status === "verified" ? (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" /> Verified
      </span>
    ) : data.status === "partial_suppressed" ? (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
        <AlertTriangle className="w-3.5 h-3.5" /> Partial Suppressed (SDC)
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <ShieldAlert className="w-3.5 h-3.5" /> {data.status}
      </span>
    );

  return (
    <div className="space-y-5">
      {/* Main Result Card */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              {statusBadge}
              <span className="text-[11px] font-mono text-slate-500">{data.response_id}</span>
              <span className="text-[11px] text-slate-400">·</span>
              <span className="text-[11px] font-mono text-slate-500">
                {data.audit_trail.execution_ms.toFixed(1)} ms
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900">
              {data.visual_recommendation.title}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{data.narrative}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => downloadSafeCSV(data)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> CSV Aman
            </button>
            <button
              disabled={exporting !== null}
              onClick={() => void handleExportBrief("markdown")}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" /> Brief .md
            </button>
            <button
              disabled={exporting !== null}
              onClick={() => void handleExportBrief("html")}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-civic-700 hover:bg-civic-800 rounded-lg transition-colors disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" /> {exporting === "html" ? "Menyiapkan..." : "Brief HTML/PDF"}
            </button>
          </div>
        </div>

        {/* Metadata Metric Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 bg-slate-50/70 border-b border-slate-200">
          <div className="px-5 py-3">
            <div className="text-[11px] font-medium text-slate-500">Dataset</div>
            <div className="text-xs font-mono font-semibold text-slate-900 mt-0.5 truncate">
              {data.data_summary.datasets_used.join(", ")}
            </div>
          </div>
          <div className="px-5 py-3">
            <div className="text-[11px] font-medium text-slate-500">Penimbang Survei</div>
            <div className="text-xs font-mono font-semibold text-civic-700 mt-0.5">
              {data.data_summary.weight_columns?.join(", ") || "-"}
            </div>
          </div>
          <div className="px-5 py-3">
            <div className="text-[11px] font-medium text-slate-500">Total Sampel (n)</div>
            <div className="text-xs font-mono font-semibold text-slate-900 mt-0.5">
              {data.data_summary.total_sample_n.toLocaleString("id-ID")} observasi
            </div>
          </div>
          <div className="px-5 py-3">
            <div className="text-[11px] font-medium text-slate-500">Proteksi SDC</div>
            <div className="text-xs font-mono font-semibold text-slate-900 mt-0.5">
              n ≥ {data.data_summary.min_sample_threshold} ({data.data_summary.suppressed_rows} disupresi)
            </div>
          </div>
        </div>

        {/* Guardrail Notes */}
        {(data.guardrail_notes.length > 0 || data.data_summary.cross_survey_note) && (
          <div className="px-5 py-3 bg-amber-50/70 border-b border-amber-100 space-y-1">
            {data.data_summary.cross_survey_note && (
              <div className="text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
                <span>{data.data_summary.cross_survey_note}</span>
              </div>
            )}
            {data.guardrail_notes.map((note, idx) => (
              <div key={idx} className="text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
                <span>{note}</span>
              </div>
            ))}
          </div>
        )}

        {/* Adaptive Visualization */}
        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-700">
              Visualisasi Rekomendasi:{" "}
              <span className="font-mono text-civic-700">{data.visual_recommendation.chart_type}</span>
            </span>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              {data.visual_recommendation.reason}
            </span>
          </div>
          <InsightChart data={data} />
        </div>
      </section>

      {/* Transparency & Audit Tabs ("Kenapa Angka Ini?") */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {[
              { id: "citations", label: "Sitasi & Variabel", icon: BookMarked },
              { id: "table", label: `Tabel Data (${data.rows.length})`, icon: TableIcon },
              { id: "sql", label: "SQL DuckDB", icon: Code2 },
              { id: "dsl", label: "JSON DSL", icon: FileJson },
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id as TabKey)}
                  className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? "border-civic-700 text-civic-800"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
          <div className="text-[11px] font-medium text-slate-500 pr-2 py-2">
            Panel Transparansi — Kenapa Angka Ini?
          </div>
        </div>

        <div className="p-5">
          {tab === "citations" && (
            <div className="grid sm:grid-cols-2 gap-3">
              {data.citations.map((c, idx) => (
                <div
                  key={`${c.dataset}-${c.variable}-${idx}`}
                  className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-civic-800 bg-civic-50 px-2 py-0.5 rounded border border-civic-100">
                      {c.variable}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">{c.dataset}</span>
                  </div>
                  <div className="text-xs font-medium text-slate-800">{c.label}</div>
                  {c.definition_excerpt && (
                    <div className="text-[11px] text-slate-600">{c.definition_excerpt}</div>
                  )}
                  <div className="text-[11px] text-slate-400">Sumber: {c.source_document}</div>
                </div>
              ))}
            </div>
          )}

          {tab === "table" && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    {(data.columns || []).map((col) => (
                      <th key={col.key} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((row, idx) => (
                    <tr
                      key={idx}
                      className={row.suppressed ? "bg-rose-50/40 text-slate-500" : "hover:bg-slate-50"}
                    >
                      {(data.columns || []).map((col) => {
                        const v = row[col.key];
                        if (col.key === "reliability_flag") {
                          return (
                            <td key={col.key} className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  v === "reliable"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : v === "low_sample_warning"
                                      ? "bg-amber-50 text-amber-800"
                                      : "bg-rose-100 text-rose-700"
                                }`}
                              >
                                {String(v)}
                              </span>
                            </td>
                          );
                        }
                        return (
                          <td
                            key={col.key}
                            className={`px-3 py-2 whitespace-nowrap ${
                              col.role === "metric" || col.role === "count" ? "font-mono" : ""
                            }`}
                          >
                            {v === null || v === undefined
                              ? row.suppressed
                                ? "Disupresi"
                                : "-"
                              : typeof v === "number"
                                ? new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(v)
                                : String(v)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === "sql" && (
            <pre className="p-4 rounded-lg bg-slate-900 text-teal-100 text-xs font-mono overflow-x-auto leading-relaxed">
              {data.audit_trail.compiled_sql}
            </pre>
          )}

          {tab === "dsl" && (
            <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
              {JSON.stringify(data.audit_trail.validated_dsl, null, 2)}
            </pre>
          )}
        </div>

        {/* Feedback Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            {feedbackSent
              ? "Terima kasih — umpan balik dicatat ke Audit Log SPBE."
              : "Apakah hasil statistik ini jelas dan sesuai kebutuhan analisis?"}
          </div>
          <div className="flex items-center gap-2">
            {!feedbackSent && (
              <input
                type="text"
                placeholder="Catatan singkat (opsional)"
                value={feedbackComment}
                onChange={(e) => setFeedbackComment(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic-500/30 w-44 sm:w-56"
              />
            )}
            <button
              disabled={feedbackSent !== null}
              onClick={() => handleFeedback("up")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                feedbackSent === "up"
                  ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-emerald-50 hover:text-emerald-700"
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" /> Akurat
            </button>
            <button
              disabled={feedbackSent !== null}
              onClick={() => handleFeedback("down")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                feedbackSent === "down"
                  ? "bg-rose-100 text-rose-800 border-rose-300"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-rose-50 hover:text-rose-700"
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" /> Koreksi
            </button>
          </div>
          {feedbackError && (
            <div className="w-full text-xs text-rose-600">{feedbackError}</div>
          )}
        </div>
      </section>
    </div>
  );
}
