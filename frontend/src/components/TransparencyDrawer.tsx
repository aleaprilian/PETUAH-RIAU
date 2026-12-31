"use client";

import { useState } from "react";
import {
  BookMarked,
  Code2,
  Download,
  FileJson,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { InsightResponse } from "@/lib/types";

type DrawerTab = "sumber" | "sql" | "dsl";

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
  a.download = `${data.response_id}_agregat.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function TransparencyDrawer({
  open,
  data,
  onClose,
}: {
  open: boolean;
  data: InsightResponse | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<DrawerTab>("sumber");
  const [fb, setFb] = useState<"up" | "down" | null>(null);

  if (!open || !data) return null;

  const isMock = data.audit_trail.llm_provider === "mock";

  async function sendFeedback(rating: "up" | "down") {
    if (!data) return;
    if (isMock) {
      setFb(rating);
      return;
    }
    try {
      await api.submitFeedback(data.response_id, rating);
      setFb(rating);
    } catch {
      setFb(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-dash-ink/30 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-[460px] h-full bg-white shadow-2xl flex flex-col">
        <div className="px-6 py-5 border-b border-dash-border/70 flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-bold text-dash-ink">Sumber &amp; Verifikasi</h2>
            <p className="text-[12px] text-dash-muted font-mono mt-0.5">{data.response_id}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-dash-muted hover:bg-dash-bg hover:text-dash-ink"
            aria-label="Tutup panel sumber"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary chips */}
        <div className="px-6 py-4 bg-dash-bg/70 border-b border-dash-border/60 grid grid-cols-3 gap-3 text-center">
          <div className="bg-white rounded-[10px] py-2.5 px-2 shadow-dash-sm">
            <div className="text-[11px] font-semibold text-dash-muted">Sampel</div>
            <div className="text-[14px] font-bold font-mono text-dash-ink mt-0.5">
              {data.data_summary.total_sample_n.toLocaleString("id-ID")}
            </div>
          </div>
          <div className="bg-white rounded-[10px] py-2.5 px-2 shadow-dash-sm">
            <div className="text-[11px] font-semibold text-dash-muted">Bobot</div>
            <div className="text-[14px] font-bold font-mono text-dash-blue mt-0.5">
              {data.data_summary.weight_columns?.[0] || "-"}
            </div>
          </div>
          <div className="bg-white rounded-[10px] py-2.5 px-2 shadow-dash-sm">
            <div className="text-[11px] font-semibold text-dash-muted">Disupresi</div>
            <div className="text-[14px] font-bold font-mono text-dash-ink mt-0.5">
              {data.data_summary.suppressed_rows}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-dash-border/70 flex gap-5">
          {[
            { id: "sumber", label: "Variabel", icon: BookMarked },
            { id: "sql", label: "SQL", icon: Code2 },
            { id: "dsl", label: "DSL", icon: FileJson },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as DrawerTab)}
                className={`inline-flex items-center gap-1.5 py-3 text-[13px] font-bold border-b-2 transition-colors ${
                  active
                    ? "border-dash-blue text-dash-blue"
                    : "border-transparent text-dash-muted hover:text-dash-ink"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {tab === "sumber" && (
            <>
              <div className="text-[12px] text-dash-muted bg-dash-bg rounded-[10px] p-3">
                Dataset: <span className="font-mono font-semibold text-dash-ink">{data.data_summary.datasets_used.join(", ")}</span>
              </div>
              {data.citations.map((c, idx) => (
                <div key={idx} className="rounded-[10px] border border-dash-border/70 p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[12px] font-bold text-dash-blue bg-dash-blueTint px-2 py-0.5 rounded">
                      {c.variable}
                    </span>
                    <span className="text-[11px] font-mono text-dash-muted">{c.dataset}</span>
                  </div>
                  <div className="text-[13px] font-semibold text-dash-ink">{c.label}</div>
                  <div className="text-[11px] text-dash-muted">{c.source_document}</div>
                </div>
              ))}
            </>
          )}

          {tab === "sql" && (
            <pre className="p-4 rounded-[12px] bg-[#1F2430] text-emerald-200 font-mono text-[11px] leading-relaxed overflow-x-auto whitespace-pre-wrap">
              {data.audit_trail.compiled_sql}
            </pre>
          )}

          {tab === "dsl" && (
            <pre className="p-4 rounded-[12px] bg-[#1F2430] text-slate-100 font-mono text-[11px] leading-relaxed overflow-x-auto">
              {JSON.stringify(data.audit_trail.validated_dsl, null, 2)}
            </pre>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-dash-border/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => void sendFeedback("up")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-[12px] font-bold transition-colors ${
                fb === "up"
                  ? "bg-dash-green text-white"
                  : "bg-dash-bg text-dash-ink hover:bg-dash-mintBg"
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" /> Akurat
            </button>
            <button
              onClick={() => void sendFeedback("down")}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] text-[12px] font-bold transition-colors ${
                fb === "down"
                  ? "bg-dash-red text-white"
                  : "bg-dash-bg text-dash-ink hover:bg-dash-coralBg"
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" /> Koreksi
            </button>
          </div>
          <button
            onClick={() => downloadSafeCSV(data)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] bg-dash-blue hover:bg-dash-blueHover text-white text-[12px] font-bold transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> Unduh CSV
          </button>
        </div>
      </aside>
    </div>
  );
}
