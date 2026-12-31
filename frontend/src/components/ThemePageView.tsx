"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BarChart3, Download, Table2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  INDICATORS,
  REGION_STATS_2024,
  RIAU_TOTAL_2024,
  fmtInt,
  fmtPct,
  getSortedByIndicator,
  getStatCount,
  getStatPct,
  type PetuahIndicatorKey,
} from "@/lib/riauStats";
import { PdfPreviewModal, type PdfReportPayload } from "./PdfPreviewModal";

interface UrbanRuralRow {
  label: string;
  perkotaan: number;
  perdesaan: number;
}

interface PurposeRow {
  label: string;
  count: number;
  pct: number;
}

export function ThemePageView({
  title,
  subtitle,
  indicators,
  urbanRural,
  purposes,
  findings,
}: {
  title: string;
  subtitle: string;
  indicators: PetuahIndicatorKey[];
  urbanRural?: UrbanRuralRow[];
  purposes?: PurposeRow[];
  findings: string[];
}) {
  const [viewMode, setViewMode] = useState<"tabel" | "grafik">("tabel");
  const [chartIndicator, setChartIndicator] = useState<PetuahIndicatorKey>(indicators[0]);
  const [pdfOpen, setPdfOpen] = useState(false);

  const primarySorted = useMemo(
    () => getSortedByIndicator(indicators[0]),
    [indicators]
  );

  const chartRows = useMemo(
    () =>
      getSortedByIndicator(chartIndicator).map((r) => ({
        name: r.short,
        fullName: r.nama,
        pct: Number(r.pct.toFixed(1)),
        count: r.count,
      })),
    [chartIndicator]
  );

  const riauAvg = getStatPct(RIAU_TOTAL_2024, chartIndicator);

  const pdfPayload: PdfReportPayload = useMemo(
    () => ({
      title,
      subtitle,
      period: "2024",
      kpis: indicators.map((key) => ({
        label: INDICATORS[key].shortLabel,
        value: fmtPct(getStatPct(RIAU_TOTAL_2024, key)),
        note: `${fmtInt(getStatCount(RIAU_TOTAL_2024, key))} ${INDICATORS[key].unitLabel}`,
      })),
      table: {
        title: `Sebaran ${title} per Kabupaten/Kota (Provinsi Riau 2024)`,
        headers: ["Wilayah", ...indicators.map((k) => INDICATORS[k].shortLabel)],
        rows: primarySorted.map((r) => [
          r.nama,
          ...indicators.map((k) => `${fmtPct(getStatPct(r, k))} (${fmtInt(getStatCount(r, k))})`),
        ]),
        footer: [
          "Provinsi Riau",
          ...indicators.map(
            (k) => `${fmtPct(getStatPct(RIAU_TOTAL_2024, k))} (${fmtInt(getStatCount(RIAU_TOTAL_2024, k))})`
          ),
        ],
      },
      insights: findings,
    }),
    [title, subtitle, indicators, primarySorted, findings]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] lg:text-[30px] font-extrabold text-petuah-navy tracking-tight">
            {title}
          </h1>
          <p className="text-[13px] font-semibold text-petuah-muted mt-1">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setPdfOpen(true)}
            className="inline-flex items-center gap-2 h-[38px] px-4 rounded-[8px] border border-petuah-border bg-white text-[13px] font-bold text-petuah-navy hover:bg-petuah-tint transition-colors"
          >
            <Download className="w-4 h-4 text-petuah-blue" />
            Unduh PDF
          </button>
          <Link
            href="/tanya-data"
            className="inline-flex items-center gap-1.5 h-[38px] px-4 rounded-[8px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold shadow-dash-sm transition-colors"
          >
            Tanya Data
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Main Card: Tabel | Grafik */}
      <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash overflow-hidden">
        <div className="px-5 py-4 border-b border-petuah-border/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-[16px] font-bold text-petuah-navy">
              {viewMode === "tabel" ? "Rincian per Kabupaten/Kota" : `Grafik ${INDICATORS[chartIndicator].label}`}
            </h2>
            {viewMode === "grafik" && (
              <select
                value={chartIndicator}
                onChange={(e) => setChartIndicator(e.target.value as PetuahIndicatorKey)}
                aria-label="Pilih indikator grafik"
                className="h-[34px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[12.5px] font-bold text-petuah-navy focus:outline-none focus:border-petuah-blue"
              >
                {indicators.map((k) => (
                  <option key={k} value={k}>
                    {INDICATORS[k].label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="inline-flex p-1 rounded-[9px] bg-petuah-head border border-petuah-border/80">
            <button
              onClick={() => setViewMode("grafik")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12.5px] font-bold transition-colors ${
                viewMode === "grafik"
                  ? "bg-petuah-blue text-white shadow-sm"
                  : "text-petuah-muted hover:text-petuah-navy"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Grafik
            </button>
            <button
              onClick={() => setViewMode("tabel")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12.5px] font-bold transition-colors ${
                viewMode === "tabel"
                  ? "bg-petuah-blue text-white shadow-sm"
                  : "text-petuah-muted hover:text-petuah-navy"
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Tabel
            </button>
          </div>
        </div>

        {viewMode === "tabel" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="bg-petuah-head text-petuah-navy border-b border-petuah-border/70">
                  <th className="py-3.5 px-5 text-[12.5px] font-bold">Wilayah</th>
                  {indicators.map((k) => (
                    <th key={k} className="py-3.5 px-5 text-[12.5px] font-bold text-right">
                      {INDICATORS[k].shortLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-petuah-border/50">
                {primarySorted.map((r) => (
                  <tr key={r.kode} className="hover:bg-petuah-tint/40 transition-colors">
                    <td className="py-3 px-5 text-[13.5px] font-bold text-petuah-ink">{r.nama}</td>
                    {indicators.map((k) => (
                      <td key={k} className="py-3 px-5 text-right tabular-nums">
                        <div className="text-[13.5px] font-bold text-petuah-navy">
                          {fmtInt(getStatCount(r, k))} {INDICATORS[k].unitLabel}
                        </div>
                        <div className="text-[12px] font-semibold text-petuah-muted mt-0.5">
                          {fmtPct(getStatPct(r, k))}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-petuah-tint border-t-2 border-petuah-border text-petuah-navy">
                  <td className="py-3.5 px-5 text-[13.5px] font-extrabold">Provinsi Riau</td>
                  {indicators.map((k) => (
                    <td key={k} className="py-3.5 px-5 text-right tabular-nums">
                      <div className="text-[13.5px] font-extrabold">
                        {fmtInt(getStatCount(RIAU_TOTAL_2024, k))} {INDICATORS[k].unitLabel}
                      </div>
                      <div className="text-[12px] font-bold text-petuah-blue mt-0.5">
                        {fmtPct(getStatPct(RIAU_TOTAL_2024, k))}
                      </div>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="p-5 sm:p-6">
            <div className="h-[430px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartRows}
                  layout="vertical"
                  margin={{ top: 8, right: 32, bottom: 8, left: 24 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2EBF5" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11.5, fill: "#5B6B82", fontWeight: 600 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={96}
                    tick={{ fontSize: 12, fill: "#16213E", fontWeight: 700 }}
                  />
                  <Tooltip
                    formatter={(val: unknown, _n, item) => [
                      `${fmtPct(Number(val))} (${fmtInt(item.payload.count)} ${INDICATORS[chartIndicator].unitLabel})`,
                      INDICATORS[chartIndicator].label,
                    ]}
                    contentStyle={{
                      borderRadius: "10px",
                      border: "1px solid #C8DCEF",
                      fontSize: "12.5px",
                    }}
                  />
                  <ReferenceLine
                    x={Number(riauAvg.toFixed(1))}
                    stroke="#1F2A6B"
                    strokeDasharray="4 4"
                    label={{
                      value: `Riau ${fmtPct(riauAvg)}`,
                      position: "top",
                      fill: "#1F2A6B",
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  />
                  <Bar dataKey="pct" radius={[0, 6, 6, 0]} barSize={20}>
                    {chartRows.map((row, idx) => (
                      <Cell
                        key={row.name}
                        fill={idx === 0 ? "#1F2A6B" : row.pct >= riauAvg ? "#154B96" : "#4DA9E0"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 text-[11.5px] font-semibold text-petuah-muted">
              Menampilkan estimasi populasi tertimbang untuk {REGION_STATS_2024.length} kabupaten/kota Provinsi Riau.
            </div>
          </div>
        )}
      </section>

      {/* Lower Cards: Urban/Rural OR Internet Purposes + Temuan Kunci */}
      <div className="grid lg:grid-cols-[1.25fr_0.95fr] gap-6">
        {urbanRural && (
          <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-bold text-petuah-navy">Perkotaan vs Perdesaan</h2>
              <div className="flex items-center gap-4 text-[12px] font-semibold text-petuah-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-petuah-blue" /> Perkotaan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-petuah-cyan" /> Perdesaan
                </span>
              </div>
            </div>

            <div className="space-y-4">
              {urbanRural.map((row) => (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-bold text-petuah-ink">{row.label}</span>
                    <span className="text-[12px] font-semibold text-petuah-muted tabular-nums">
                      Selisih {fmtPct(Math.abs(row.perkotaan - row.perdesaan))}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2.5 rounded-full bg-petuah-head overflow-hidden">
                        <div
                          className="h-full rounded-full bg-petuah-blue"
                          style={{ width: `${Math.min(100, row.perkotaan)}%` }}
                        />
                      </div>
                      <span className="w-12 text-right text-[12px] font-bold text-petuah-navy tabular-nums">
                        {fmtPct(row.perkotaan)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-2.5 rounded-full bg-petuah-head overflow-hidden">
                        <div
                          className="h-full rounded-full bg-petuah-cyan"
                          style={{ width: `${Math.min(100, row.perdesaan)}%` }}
                        />
                      </div>
                      <span className="w-12 text-right text-[12px] font-semibold text-petuah-muted tabular-nums">
                        {fmtPct(row.perdesaan)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {purposes && (
          <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-5 sm:p-6 space-y-4">
            <h2 className="text-[16px] font-bold text-petuah-navy">Tujuan Pakai Internet</h2>
            <div className="space-y-2.5">
              {purposes.map((p) => (
                <div key={p.label} className="grid grid-cols-[155px_1fr_54px] items-center gap-3 text-[12.5px]">
                  <span className="font-semibold text-petuah-ink truncate">{p.label}</span>
                  <div className="h-2.5 rounded-full bg-petuah-head overflow-hidden">
                    <div
                      className="h-full rounded-full bg-petuah-blue"
                      style={{ width: `${Math.min(100, (p.pct / 70) * 100)}%` }}
                    />
                  </div>
                  <span className="text-right font-bold text-petuah-navy tabular-nums">
                    {fmtPct(p.pct)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-5 sm:p-6 space-y-4">
          <h2 className="text-[16px] font-bold text-petuah-navy">Temuan Kunci</h2>
          <ul className="space-y-3">
            {findings.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-3 p-3.5 rounded-[10px] bg-petuah-tint/70 border border-petuah-border/60"
              >
                <span className="h-6 w-6 rounded-full bg-petuah-navy text-white text-[11.5px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span className="text-[13px] font-semibold text-petuah-ink leading-relaxed">
                  {item}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <PdfPreviewModal open={pdfOpen} report={pdfPayload} onClose={() => setPdfOpen(false)} />
    </div>
  );
}
