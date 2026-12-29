"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import type { AuditLogItem } from "@/lib/types";

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadLogs() {
    setLoading(true);
    try {
      const res = await api.getAuditLogs({ limit: 50, status: statusFilter || undefined });
      setLogs(res.logs);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat audit log");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Audit Trail SPBE</h1>
          <p className="text-sm text-slate-600 mt-1">
            Catatan seluruh kueri terverifikasi, supresi SDC, serta upaya akses terlarang yang diblokir guardrail.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Status</option>
            <option value="verified">verified</option>
            <option value="partial_suppressed">partial_suppressed</option>
            <option value="rejected_guardrail">rejected_guardrail</option>
          </select>
          <button
            onClick={() => void loadLogs()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Muat Ulang
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
          {error}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="divide-y divide-slate-100">
          {logs.map((log) => {
            const expanded = openId === log.response_id;
            return (
              <div key={log.response_id} className="p-4 hover:bg-slate-50/70">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          log.status === "verified"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : log.status === "partial_suppressed"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {log.status}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">{log.response_id}</span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(log.timestamp_utc).toLocaleString("id-ID")}
                      </span>
                      {log.opd_name && (
                        <span className="text-[11px] text-civic-700 font-medium">{log.opd_name}</span>
                      )}
                    </div>
                    <div className="text-sm font-medium text-slate-900">{log.question}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      dataset: {log.datasets_used.join(", ")} · n={log.total_sample_n.toLocaleString("id-ID")} · {log.execution_ms.toFixed(1)} ms
                    </div>
                  </div>
                  <button
                    onClick={() => setOpenId(expanded ? null : log.response_id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-civic-700 hover:text-civic-900 shrink-0"
                  >
                    Inspeksi
                    {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
                {expanded && (
                  <div className="mt-3 grid lg:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-slate-500 mb-1">
                        Compiled SQL (Parameterized)
                      </div>
                      <pre className="p-3 rounded-lg bg-slate-900 text-teal-100 text-[11px] font-mono overflow-x-auto">
                        {log.compiled_sql}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-slate-500 mb-1">
                        Validated JSON DSL
                      </div>
                      <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-60">
                        {JSON.stringify(log.validated_dsl, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {!loading && logs.length === 0 && (
            <div className="p-10 text-center text-xs text-slate-500">
              Belum ada log kueri. Jalankan kueri di halaman <strong>Analitik &amp; Copilot</strong> untuk melihat catatan audit.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
