"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Download,
  Globe,
  Map as MapIcon,
  Smartphone,
  Table2,
  Wifi,
} from "lucide-react";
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
import { RiauMap } from "@/components/RiauMap";
import { PdfPreviewModal, type PdfReportPayload } from "@/components/PdfPreviewModal";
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
import { getDefaultDashboardView, type DefaultDashboardView } from "@/lib/uiPrefs";

const KPI_KEYS: { key: PetuahIndicatorKey; icon: typeof Wifi; bg: string; color: string }[] = [
  { key: "internet", icon: Wifi, bg: "bg-petuah-tint", color: "text-petuah-blue" },
  { key: "pekerjaDigital", icon: Briefcase, bg: "bg-[#E6F0FC]", color: "text-petuah-navy" },
  { key: "medsos", icon: Globe, bg: "bg-[#E4F4FC]", color: "text-petuah-cyan" },
  { key: "hp", icon: Smartphone, bg: "bg-petuah-tint", color: "text-petuah-blue" },
];

export default function DashboardPage() {
  const [viewMode, setViewMode] = useState<DefaultDashboardView>("peta");
  const [selectedIndicator, setSelectedIndicator] = useState<PetuahIndicatorKey>("internet");
  const [selectedRegionCode, setSelectedRegionCode] = useState<string>("1471");
  const [pdfOpen, setPdfOpen] = useState(false);

  useEffect(() => {
    setViewMode(getDefaultDashboardView());
  }, []);

  const sortedRegions = useMemo(
    () => getSortedByIndicator(selectedIndicator),
    [selectedIndicator]
  );

  const selectedRegion = useMemo(
    () => REGION_STATS_2024.find((r) => r.kode === selectedRegionCode) || REGION_STATS_2024[0],
    [selectedRegionCode]
  );

  const selectedRank = useMemo(
    () => sortedRegions.findIndex((r) => r.kode === selectedRegion.kode) + 1,
    [sortedRegions, selectedRegion]
  );

  const riauAvg = getStatPct(RIAU_TOTAL_2024, selectedIndicator);
  const meta = INDICATORS[selectedIndicator];

  const chartData = useMemo(
    () =>
      sortedRegions.map((r) => ({
        name: r.short,
        kode: r.kode,
        pct: Number(r.pct.toFixed(1)),
        count: r.count,
      })),
    [sortedRegions]
  );

  const pdfPayload: PdfReportPayload = useMemo(
    () => ({
      title: "Ringkasan Statistik Digital Provinsi Riau",
      subtitle: "4 indikator utama Diskominfotik pada 12 kabupaten/kota Provinsi Riau (2024).",
      period: "2024",
      kpis: KPI_KEYS.map(({ key }) => ({
        label: INDICATORS[key].shortLabel,
        value: fmtPct(getStatPct(RIAU_TOTAL_2024, key)),
        note: INDICATORS[key].theme,
      })),
      table: {
        title: "Matriks 4 Indikator Digital Kabupaten/Kota",
        headers: ["Wilayah", "Akses Internet", "Pekerja Digital", "Media Sosial", "Miliki HP"],
        rows: getSortedByIndicator("internet").map((r) => [
          r.nama,
          `${fmtPct(getStatPct(r, "internet"))} (${fmtInt(getStatCount(r, "internet"))})`,
          `${fmtPct(getStatPct(r, "pekerjaDigital"))} (${fmtInt(getStatCount(r, "pekerjaDigital"))})`,
          `${fmtPct(getStatPct(r, "medsos"))} (${fmtInt(getStatCount(r, "medsos"))})`,
          `${fmtPct(getStatPct(r, "hp"))} (${fmtInt(getStatCount(r, "hp"))})`,
        ]),
        footer: [
          "Provinsi Riau",
          fmtPct(getStatPct(RIAU_TOTAL_2024, "internet")),
          fmtPct(getStatPct(RIAU_TOTAL_2024, "pekerjaDigital")),
          fmtPct(getStatPct(RIAU_TOTAL_2024, "medsos")),
          fmtPct(getStatPct(RIAU_TOTAL_2024, "hp")),
        ],
      },
      insights: [
        `${sortedRegions[0].nama} tertinggi untuk ${meta.label} (${fmtPct(sortedRegions[0].pct)}), sedangkan ${sortedRegions[sortedRegions.length - 1].nama} terendah (${fmtPct(sortedRegions[sortedRegions.length - 1].pct)}).`,
        `Rata-rata estimasi tertimbang Provinsi Riau untuk ${meta.label} sebesar ${fmtPct(riauAvg)} (${fmtInt(getStatCount(RIAU_TOTAL_2024, selectedIndicator))} ${meta.unitLabel}).`,
      ],
    }),
    [sortedRegions, meta, riauAvg, selectedIndicator]
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] lg:text-[30px] font-extrabold text-petuah-navy tracking-tight">
            Dashboard Provinsi Riau
          </h1>
          <p className="text-[13px] font-semibold text-petuah-muted mt-1">
            Ringkasan indikator digital 12 kabupaten/kota · Data 2024
          </p>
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

      {/* 4 Pure Kominfo KPI Cards (no green trend arrows, matching theme subtitles) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {KPI_KEYS.map(({ key, icon: Icon, bg, color }) => {
          const item = INDICATORS[key];
          const active = selectedIndicator === key;
          return (
            <button
              key={key}
              onClick={() => setSelectedIndicator(key)}
              className={`text-left rounded-[14px] bg-white p-5 border transition-all shadow-dash-sm ${
                active
                  ? "border-petuah-blue ring-2 ring-petuah-blue/15"
                  : "border-petuah-border/70 hover:border-petuah-blue/50"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[13px] font-bold text-petuah-muted">{item.label}</div>
                  <div className="text-[28px] font-extrabold text-petuah-navy tabular-nums leading-tight">
                    {fmtPct(getStatPct(RIAU_TOTAL_2024, key))}
                  </div>
                </div>
                <div className={`h-12 w-12 rounded-[14px] ${bg} ${color} flex items-center justify-center shrink-0`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-3 text-[12px] font-semibold text-petuah-blue flex items-center justify-between">
                <span>{item.theme}</span>
                <span className="text-petuah-muted tabular-nums">
                  {fmtInt(getStatCount(RIAU_TOTAL_2024, key))} {item.unitLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Interactive Card: [Peta | Tabel | Grafik] */}
      <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash overflow-hidden">
        <div className="px-5 py-4 border-b border-petuah-border/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[16px] font-bold text-petuah-navy">
              {viewMode === "tabel" ? "Perbandingan 4 Indikator Utama" : `${meta.label} — Sebaran Wilayah`}
            </h2>
            {viewMode !== "tabel" && (
              <select
                value={selectedIndicator}
                onChange={(e) => setSelectedIndicator(e.target.value as PetuahIndicatorKey)}
                aria-label="Pilih indikator"
                className="h-[34px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[12.5px] font-bold text-petuah-navy focus:outline-none focus:border-petuah-blue"
              >
                {KPI_KEYS.map(({ key }) => (
                  <option key={key} value={key}>
                    {INDICATORS[key].label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="inline-flex p-1 rounded-[9px] bg-petuah-head border border-petuah-border/80">
            {[
              { id: "peta", label: "Peta", icon: MapIcon },
              { id: "tabel", label: "Tabel", icon: Table2 },
              { id: "grafik", label: "Grafik", icon: BarChart3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setViewMode(tab.id as DefaultDashboardView)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[12.5px] font-bold transition-colors ${
                    active
                      ? "bg-petuah-blue text-white shadow-sm"
                      : "text-petuah-muted hover:text-petuah-navy"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Peta View */}
        {viewMode === "peta" && (
          <div className="p-5 grid xl:grid-cols-[1.45fr_0.95fr] gap-6 items-start">
            <RiauMap
              indicator={selectedIndicator}
              selectedCode={selectedRegionCode}
              onSelect={setSelectedRegionCode}
            />

            {/* Right Detail + All 12 Ranking Card */}
            <div className="space-y-4">
              <div className="rounded-[12px] bg-petuah-tint/70 border border-petuah-border p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wide text-petuah-blue">
                      Peringkat #{selectedRank} dari 12 Wilayah
                    </div>
                    <h3 className="text-[18px] font-extrabold text-petuah-navy mt-0.5">
                      {selectedRegion.nama}
                    </h3>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-[24px] font-extrabold text-petuah-navy leading-none">
                      {fmtPct(getStatPct(selectedRegion, selectedIndicator))}
                    </div>
                    <div className="text-[11.5px] font-semibold text-petuah-muted mt-1">
                      {fmtInt(getStatCount(selectedRegion, selectedIndicator))} {meta.unitLabel}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-petuah-border/70 flex items-center justify-between text-[12px] font-semibold text-petuah-muted">
                  <span>Rata-rata Provinsi Riau: {fmtPct(riauAvg)}</span>
                  <Link href={meta.themeHref} className="text-petuah-blue font-bold hover:underline">
                    Lihat {meta.theme} →
                  </Link>
                </div>
              </div>

              <div className="rounded-[12px] border border-petuah-border/80 overflow-hidden">
                <div className="px-4 py-2.5 bg-petuah-head border-b border-petuah-border/70 flex items-center justify-between text-[12px] font-bold text-petuah-navy">
                  <span>Peringkat 12 Kabupaten/Kota</span>
                  <span>{meta.shortLabel}</span>
                </div>
                <div className="divide-y divide-petuah-border/45 max-h-[340px] overflow-y-auto">
                  {sortedRegions.map((r, i) => {
                    const active = r.kode === selectedRegionCode;
                    return (
                      <button
                        key={r.kode}
                        onClick={() => setSelectedRegionCode(r.kode)}
                        className={`w-full px-4 py-2 flex items-center justify-between gap-2 text-left text-[12.5px] transition-colors ${
                          active ? "bg-petuah-blue text-white" : "hover:bg-petuah-tint/60 text-petuah-ink"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-5 text-[11.5px] font-extrabold tabular-nums ${
                              active ? "text-white/85" : "text-petuah-muted"
                            }`}
                          >
                            {i + 1}
                          </span>
                          <span className="font-bold truncate">{r.nama}</span>
                        </div>
                        <span className="font-extrabold tabular-nums shrink-0">
                          {fmtPct(r.pct)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tabel View (pure clean text matrix, zero inline bars, zero n/Valid) */}
        {viewMode === "tabel" && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left">
              <thead>
                <tr className="bg-petuah-head text-petuah-navy border-b border-petuah-border/70">
                  <th className="py-3.5 px-5 text-[12.5px] font-bold">Wilayah</th>
                  {KPI_KEYS.map(({ key }) => (
                    <th key={key} className="py-3.5 px-5 text-[12.5px] font-bold text-right">
                      {INDICATORS[key].shortLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-petuah-border/50">
                {getSortedByIndicator("internet").map((r) => (
                  <tr key={r.kode} className="hover:bg-petuah-tint/40 transition-colors">
                    <td className="py-3 px-5 text-[13.5px] font-bold text-petuah-ink">{r.nama}</td>
                    {KPI_KEYS.map(({ key }) => (
                      <td key={key} className="py-3 px-5 text-right tabular-nums">
                        <div className="text-[13.5px] font-bold text-petuah-navy">
                          {fmtInt(getStatCount(r, key))} {INDICATORS[key].unitLabel}
                        </div>
                        <div className="text-[12px] font-semibold text-petuah-muted mt-0.5">
                          {fmtPct(getStatPct(r, key))}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-petuah-tint border-t-2 border-petuah-border text-petuah-navy">
                  <td className="py-3.5 px-5 text-[13.5px] font-extrabold">Provinsi Riau</td>
                  {KPI_KEYS.map(({ key }) => (
                    <td key={key} className="py-3.5 px-5 text-right tabular-nums">
                      <div className="text-[13.5px] font-extrabold">
                        {fmtInt(getStatCount(RIAU_TOTAL_2024, key))} {INDICATORS[key].unitLabel}
                      </div>
                      <div className="text-[12px] font-bold text-petuah-blue mt-0.5">
                        {fmtPct(getStatPct(RIAU_TOTAL_2024, key))}
                      </div>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Grafik View */}
        {viewMode === "grafik" && (
          <div className="p-5 sm:p-6">
            <div className="h-[440px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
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
                      `${fmtPct(Number(val))} (${fmtInt(item.payload.count)} ${meta.unitLabel})`,
                      meta.label,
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
                  <Bar
                    dataKey="pct"
                    radius={[0, 6, 6, 0]}
                    barSize={21}
                    onClick={(d) => {
                      if (d?.kode) setSelectedRegionCode(String(d.kode));
                    }}
                    className="cursor-pointer"
                  >
                    {chartData.map((row) => (
                      <Cell
                        key={row.kode}
                        fill={
                          row.kode === selectedRegionCode
                            ? "#1F2A6B"
                            : row.pct >= riauAvg
                              ? "#154B96"
                              : "#4DA9E0"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </section>

      <PdfPreviewModal open={pdfOpen} report={pdfPayload} onClose={() => setPdfOpen(false)} />
    </div>
  );
}
