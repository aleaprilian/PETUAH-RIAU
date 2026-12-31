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
      setError(e instanceof Error ? e.message : "Gagal memuat riwayat");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] lg:text-[32px] font-bold text-dash-ink tracking-[-0.11px]">
          Riwayat
        </h1>
        <div className="flex items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-[36px] px-3 text-[13px] font-semibold bg-white border border-dash-inputBorder rounded-[6px]"
          >
            <option value="">Semua Status</option>
            <option value="verified">Valid</option>
            <option value="partial_suppressed">Disupresi</option>
            <option value="rejected_guardrail">Diblokir</option>
          </select>
          <button
            onClick={() => void loadLogs()}
            className="inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-[6px] bg-white border border-dash-inputBorder text-[13px] font-semibold text-dash-ink hover:bg-dash-bg"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Segarkan
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-[12px] bg-dash-amberBg text-[13px] font-semibold text-amber-900">
          {error}
        </div>
      )}

      <div className="bg-white rounded-[14px] shadow-dash p-6">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left">
            <thead>
              <tr className="bg-dash-tablehead text-dash-ink">
                <th className="py-3.5 px-4 text-[13px] font-bold rounded-l-[12px]">Pertanyaan</th>
                <th className="py-3.5 px-4 text-[13px] font-bold">Waktu</th>
                <th className="py-3.5 px-4 text-[13px] font-bold">Sampel</th>
                <th className="py-3.5 px-4 text-[13px] font-bold text-center">Status</th>
                <th className="py-3.5 px-4 text-[13px] font-bold text-right rounded-r-[12px]">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dash-border/60">
              {logs.map((log) => {
                const expanded = openId === log.response_id;
                const pill =
                  log.status === "verified"
                    ? { bg: "bg-dash-green", text: "Valid" }
                    : log.status === "partial_suppressed"
                      ? { bg: "bg-dash-amber", text: "Disupresi" }
                      : { bg: "bg-dash-red", text: "Diblokir" };
                return (
                  <tr key={log.response_id} className="hover:bg-dash-bg/50">
                    <td colSpan={5} className="p-0">
                      <div className="grid grid-cols-[1.8fr_1fr_0.6fr_0.8fr_0.5fr] items-center gap-2 py-4 px-4">
                        <div className="text-[14px] font-semibold text-dash-ink/90 truncate">
                          {log.question}
                        </div>
                        <div className="text-[12px] text-dash-muted tabular-nums">
                          {new Date(log.timestamp_utc).toLocaleString("id-ID")}
                        </div>
                        <div className="text-[13px] font-semibold tabular-nums text-dash-ink/80">
                          {log.total_sample_n.toLocaleString("id-ID")}
                        </div>
                        <div className="text-center">
                          <span className={`inline-flex items-center justify-center min-w-[84px] h-[26px] px-3 rounded-[13.5px] text-[12px] font-bold text-white ${pill.bg}`}>
                            {pill.text}
                          </span>
                        </div>
                        <div className="text-right">
                          <button
                            onClick={() => setOpenId(expanded ? null : log.response_id)}
                            className="inline-flex items-center gap-1 text-[12px] font-bold text-dash-blue"
                          >
                            SQL
                            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      {expanded && (
                        <div className="px-4 pb-4 grid lg:grid-cols-2 gap-3">
                          <pre className="p-3.5 rounded-[10px] bg-[#1F2430] text-emerald-200 text-[11px] font-mono overflow-x-auto">
                            {log.compiled_sql}
                          </pre>
                          <pre className="p-3.5 rounded-[10px] bg-[#1F2430] text-slate-100 text-[11px] font-mono overflow-x-auto max-h-52">
                            {JSON.stringify(log.validated_dsl, null, 2)}
                          </pre>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!loading && logs.length === 0 && (
            <div className="py-12 text-center text-[13px] text-dash-muted">
              Belum ada riwayat kueri.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
