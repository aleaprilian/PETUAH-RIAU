"use client";

import { useState } from "react";
import { Download, Printer, X } from "lucide-react";
import { PetuahLogo } from "./PetuahLogo";
import { api } from "@/lib/api";
import type { InsightResponse } from "@/lib/types";

export interface PdfReportSection {
  heading: string;
  items: { label: string; value: string; sub?: string }[];
}

export interface PdfTableBlock {
  title: string;
  headers: string[];
  rows: string[][];
  footer?: string[];
}

export interface PdfReportPayload {
  title: string;
  subtitle: string;
  period?: string;
  kpis?: { label: string; value: string; note?: string }[];
  table?: PdfTableBlock;
  insights?: string[];
  insightResponse?: InsightResponse;
}

export function PdfPreviewModal({
  open,
  report,
  onClose,
}: {
  open: boolean;
  report: PdfReportPayload | null;
  onClose: () => void;
}) {
  const [includeKpi, setIncludeKpi] = useState(true);
  const [includeTable, setIncludeTable] = useState(true);
  const [includeInsights, setIncludeInsights] = useState(true);
  const [exporting, setExporting] = useState(false);

  if (!open || !report) return null;

  async function handlePrint() {
    window.print();
  }

  async function handleBackendBrief() {
    if (!report?.insightResponse) return;
    setExporting(true);
    try {
      const htmlContent = await api.exportBrief(report.insightResponse, "html");
      const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${report.insightResponse.response_id}_petuah.html`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  const today = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="no-print fixed inset-0 bg-petuah-navy/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-[920px] max-h-[90vh] bg-white rounded-[16px] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="no-print px-6 py-4 border-b border-petuah-border flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-petuah-navy">Pratinjau Unduh PDF</h2>
            <p className="text-[12px] text-petuah-muted">
              Akses unduh laporan tersedia untuk seluruh pengguna (Admin, Analis Data, Pimpinan, dan Pengguna).
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-petuah-muted hover:bg-petuah-bg hover:text-petuah-navy"
            aria-label="Tutup pratinjau PDF"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-petuah-bg p-5 lg:p-6 grid lg:grid-cols-[230px_1fr] gap-5">
          {/* Controls */}
          <aside className="no-print bg-white rounded-[12px] border border-petuah-border/80 p-4 h-fit space-y-4">
            <div className="text-[12px] font-bold uppercase tracking-wide text-petuah-navy">
              Bagian Laporan
            </div>
            <div className="space-y-2.5 text-[13px] font-semibold text-petuah-ink">
              {report.kpis && report.kpis.length > 0 && (
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeKpi}
                    onChange={(e) => setIncludeKpi(e.target.checked)}
                    className="h-4 w-4 rounded border-petuah-inputBorder text-petuah-blue focus:ring-petuah-blue"
                  />
                  <span>Ringkasan Indikator</span>
                </label>
              )}
              {report.table && (
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTable}
                    onChange={(e) => setIncludeTable(e.target.checked)}
                    className="h-4 w-4 rounded border-petuah-inputBorder text-petuah-blue focus:ring-petuah-blue"
                  />
                  <span>Tabel Kabupaten/Kota</span>
                </label>
              )}
              {report.insights && report.insights.length > 0 && (
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInsights}
                    onChange={(e) => setIncludeInsights(e.target.checked)}
                    className="h-4 w-4 rounded border-petuah-inputBorder text-petuah-blue focus:ring-petuah-blue"
                  />
                  <span>Ringkasan Temuan</span>
                </label>
              )}
            </div>

            <div className="pt-3 border-t border-petuah-border/70 text-[11px] leading-relaxed text-petuah-muted">
              Hanya memuat angka agregat estimasi tertimbang Provinsi Riau. Tidak memuat data individu responden.
            </div>
          </aside>

          {/* A4 Preview Sheet */}
          <div className="print-sheet bg-white rounded-[10px] border border-petuah-border shadow-dash-sm p-6 lg:p-8 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-petuah-navy">
              <div className="space-y-2">
                <PetuahLogo markSize={34} />
                <div className="text-[11px] font-semibold text-petuah-muted">
                  Diskominfotik Provinsi Riau · Periode {report.period || "2024"}
                </div>
              </div>
              <div className="text-right text-[11px] text-petuah-muted shrink-0">
                <div className="font-bold text-petuah-navy uppercase tracking-wide">Laporan Statistik</div>
                <div className="mt-0.5">{today}</div>
              </div>
            </div>

            <div>
              <h3 className="text-[18px] font-extrabold text-petuah-navy">{report.title}</h3>
              <p className="text-[12px] text-petuah-muted mt-0.5">{report.subtitle}</p>
            </div>

            {includeKpi && report.kpis && report.kpis.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {report.kpis.map((k) => (
                  <div
                    key={k.label}
                    className="rounded-[8px] border border-petuah-border bg-petuah-head/50 px-3 py-2.5"
                  >
                    <div className="text-[10.5px] font-semibold text-petuah-muted">{k.label}</div>
                    <div className="text-[16px] font-extrabold text-petuah-navy tabular-nums mt-0.5">
                      {k.value}
                    </div>
                    {k.note && <div className="text-[10px] text-petuah-muted mt-0.5">{k.note}</div>}
                  </div>
                ))}
              </div>
            )}

            {includeTable && report.table && (
              <div className="space-y-2">
                <div className="text-[12px] font-bold text-petuah-navy">{report.table.title}</div>
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-petuah-head text-petuah-navy">
                      {report.table.headers.map((h, i) => (
                        <th
                          key={h}
                          className={`py-2 px-2.5 border border-petuah-border font-bold ${
                            i === 0 ? "text-left" : "text-right"
                          }`}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.table.rows.map((r, ri) => (
                      <tr key={ri} className={ri % 2 === 1 ? "bg-petuah-bg/50" : "bg-white"}>
                        {r.map((cell, ci) => (
                          <td
                            key={ci}
                            className={`py-1.5 px-2.5 border border-petuah-border/80 tabular-nums ${
                              ci === 0 ? "text-left font-semibold text-petuah-ink" : "text-right text-petuah-ink/90"
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {report.table.footer && (
                      <tr className="bg-petuah-tint font-bold text-petuah-navy">
                        {report.table.footer.map((cell, ci) => (
                          <td
                            key={ci}
                            className={`py-2 px-2.5 border border-petuah-border tabular-nums ${
                              ci === 0 ? "text-left" : "text-right"
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {includeInsights && report.insights && report.insights.length > 0 && (
              <div className="rounded-[8px] border border-petuah-border bg-petuah-tint/60 p-3.5 space-y-1.5">
                <div className="text-[12px] font-bold text-petuah-navy">Temuan Kunci</div>
                <ul className="list-disc list-inside space-y-1 text-[11.5px] text-petuah-ink/90">
                  {report.insights.map((ins, i) => (
                    <li key={i}>{ins}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="pt-3 border-t border-petuah-border/70 flex flex-wrap justify-between gap-2 text-[10px] text-petuah-muted">
              <span>PETUAH — Peta Statistik &amp; Ulasan Daerah Provinsi Riau</span>
              <span>Estimasi populasi tertimbang · Data agregat Provinsi Riau</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="no-print px-6 py-4 border-t border-petuah-border bg-white flex flex-wrap items-center justify-end gap-2.5">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-[8px] border border-petuah-border text-[13px] font-semibold text-petuah-muted hover:bg-petuah-bg"
          >
            Batal
          </button>
          {report.insightResponse && (
            <button
              disabled={exporting}
              onClick={() => void handleBackendBrief()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] border border-petuah-blue text-[13px] font-bold text-petuah-blue hover:bg-petuah-tint disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              {exporting ? "Menyiapkan..." : "Unduh HTML"}
            </button>
          )}
          <button
            onClick={() => void handlePrint()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold shadow-dash-sm"
          >
            <Printer className="w-4 h-4" />
            Unduh PDF Sekarang
          </button>
        </div>
      </div>
    </div>
  );
}
