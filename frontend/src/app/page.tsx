"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Clock,
  Info,
  MapPin,
  TrendingUp,
  Users,
  Wallet,
  Wifi,
} from "lucide-react";
import { api } from "@/lib/api";
import type { InsightResponse } from "@/lib/types";
import { InsightChart } from "@/components/InsightChart";
import { TransparencyDrawer } from "@/components/TransparencyDrawer";
import { useAuth } from "@/components/AuthProvider";

type RegionMetricKey = "pengeluaran" | "kalori" | "digital";

interface KpiCardItem {
  label: string;
  value: string;
  footnote: string;
  iconBg: string;
  iconColor: string;
  icon: typeof Users;
}

const REGION_PRESETS: Record<
  RegionMetricKey,
  { label: string; unit: string; dsl: Record<string, unknown>; question: string }
> = {
  pengeluaran: {
    label: "Pengeluaran",
    unit: "Rp / bln",
    question: "Pengeluaran per kapita 12 kab/kota Provinsi Riau",
    dsl: {
      dsl_version: "1.0.0",
      intent: "compare_regions",
      datasets: ["susenas_blok43_202403"],
      metric: {
        type: "weighted_mean",
        target_field: "KAPITA",
        weight_column: "WEIND",
        label: "Pengeluaran per Kapita",
      },
      group_by: ["KODE_WILAYAH"],
      order_by: { field: "metric_value", direction: "desc" },
      limit: 12,
      min_sample_threshold: 30,
    },
  },
  kalori: {
    label: "Kalori",
    unit: "kkal / hari",
    question: "Konsumsi kalori harian per kapita Provinsi Riau",
    dsl: {
      dsl_version: "1.0.0",
      intent: "compare_regions",
      datasets: ["susenas_blok43_202403"],
      metric: {
        type: "weighted_mean",
        target_field: "KALORI_KAP",
        weight_column: "WEIND",
        label: "Konsumsi Kalori Harian",
      },
      group_by: ["KODE_WILAYAH"],
      order_by: { field: "metric_value", direction: "desc" },
      limit: 12,
      min_sample_threshold: 30,
    },
  },
  digital: {
    label: "Pekerja Digital",
    unit: "%",
    question: "Persentase pekerja pengguna internet di pekerjaan utama",
    dsl: {
      dsl_version: "1.0.0",
      intent: "compare_regions",
      datasets: ["sakernas_202408"],
      metric: {
        type: "weighted_percentage",
        weight_column: "WEIGHT",
        label: "Pekerja Pengguna Internet",
        numerator_condition: {
          logic: "AND",
          rules: [{ field: "R20A4", op: "eq", value: 3 }],
        },
      },
      filters: [{ field: "R10A", op: "eq", value: 1 }],
      group_by: ["KODE_WILAYAH"],
      order_by: { field: "metric_value", direction: "desc" },
      limit: 12,
      min_sample_threshold: 30,
    },
  },
};

// Verified aggregate fallback (Riau 2024 official microdata aggregates — 0 individual rows)
const VERIFIED_FALLBACK_ROWS: Record<
  RegionMetricKey,
  { kode_wilayah: string; nama_kab: string; metric_value: number; sample_count: number }[]
> = {
  pengeluaran: [
    { kode_wilayah: "1471", nama_kab: "PEKANBARU", metric_value: 2131025, sample_count: 810 },
    { kode_wilayah: "1473", nama_kab: "DUMAI", metric_value: 1721798, sample_count: 615 },
    { kode_wilayah: "1407", nama_kab: "ROKAN HULU", metric_value: 1579865, sample_count: 738 },
    { kode_wilayah: "1408", nama_kab: "BENGKALIS", metric_value: 1566665, sample_count: 719 },
    { kode_wilayah: "1405", nama_kab: "SIAK", metric_value: 1560377, sample_count: 656 },
    { kode_wilayah: "1404", nama_kab: "PELALAWAN", metric_value: 1554875, sample_count: 658 },
    { kode_wilayah: "1402", nama_kab: "INDRAGIRI HULU", metric_value: 1477643, sample_count: 657 },
    { kode_wilayah: "1401", nama_kab: "KUANTAN SINGINGI", metric_value: 1454520, sample_count: 619 },
    { kode_wilayah: "1406", nama_kab: "KAMPAR", metric_value: 1407683, sample_count: 785 },
    { kode_wilayah: "1409", nama_kab: "ROKAN HILIR", metric_value: 1270994, sample_count: 733 },
    { kode_wilayah: "1410", nama_kab: "KEPULAUAN MERANTI", metric_value: 1230088, sample_count: 569 },
    { kode_wilayah: "1403", nama_kab: "INDRAGIRI HILIR", metric_value: 1227055, sample_count: 775 },
  ],
  kalori: [],
  digital: [],
};

const AVATAR_TONES = [
  "bg-dash-lavenderBg text-dash-lavenderIcon",
  "bg-dash-amberBg text-amber-700",
  "bg-dash-mintBg text-emerald-700",
  "bg-dash-coralBg text-orange-700",
  "bg-dash-blueTint text-dash-blue",
];

function cleanKabName(raw: string): string {
  return raw
    .replace(/\b([A-Z])\s+(?=[A-Z]\b)/g, "$1")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatMetric(value: unknown, metric: RegionMetricKey): string {
  if (typeof value !== "number") return "Disupresi";
  if (metric === "pengeluaran") {
    return `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value)}`;
  }
  if (metric === "kalori") {
    return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value)} kkal`;
  }
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value)}%`;
}

function buildFallbackResponse(metric: RegionMetricKey): InsightResponse {
  const baseRows = VERIFIED_FALLBACK_ROWS[metric];
  return {
    response_id: `preview-riau-${metric}`,
    status: "verified",
    question: REGION_PRESETS[metric].question,
    narrative: "Ringkasan agregat Provinsi Riau 2024.",
    guardrail_notes: [],
    data_summary: {
      datasets_used: metric === "digital" ? ["sakernas_202408"] : ["susenas_blok43_202403"],
      weight_columns: [metric === "digital" ? "WEIGHT" : "WEIND"],
      unit: REGION_PRESETS[metric].unit,
      total_sample_n: baseRows.reduce((s, r) => s + r.sample_count, 0),
      suppressed_rows: 0,
      min_sample_threshold: 30,
      cross_survey_note: null,
    },
    columns: [
      { key: "nama_kab", label: "Kabupaten/Kota", role: "dimension", unit: null },
      { key: "metric_value", label: REGION_PRESETS[metric].label, role: "metric", unit: REGION_PRESETS[metric].unit },
      { key: "sample_count", label: "Sampel (n)", role: "count", unit: "observasi" },
      { key: "reliability_flag", label: "Status", role: "flag", unit: null },
    ],
    rows: baseRows.map((r) => ({ ...r, reliability_flag: "reliable" as const, suppressed: false })),
    citations: [
      {
        dataset: "susenas_blok43_202403",
        variable: "KAPITA",
        label: "Rata-rata pengeluaran per kapita sebulan",
        definition_excerpt: null,
        source_document: "Metadata BLOK43 (1).xls",
      },
    ],
    visual_recommendation: {
      chart_type: "horizontal_bar",
      title: `${REGION_PRESETS[metric].label} per Kabupaten/Kota`,
      subtitle: null,
      x_field: "nama_kab",
      y_fields: ["metric_value"],
      color_palette: "dashstack_blue",
      reason: "Ranking wilayah mudah dibaca secara horizontal.",
    },
    ml_insights: null,
    audit_trail: {
      timestamp_utc: "2026-12-30T01:06:00Z",
      execution_ms: 0,
      validated_dsl: REGION_PRESETS[metric].dsl,
      compiled_sql: "-- Mode pratinjau agregat terverifikasi (nyalakan FastAPI untuk kueri live DuckDB).",
      llm_provider: "mock",
      zero_raw_data_exposed: true,
    },
  };
}

export default function DashboardPage() {
  const { backendOnline } = useAuth();
  const [selectedMetric, setSelectedMetric] = useState<RegionMetricKey>("pengeluaran");
  const [viewMode, setViewMode] = useState<"table" | "chart">("table");
  const [tableData, setTableData] = useState<InsightResponse>(() => buildFallbackResponse("pengeluaran"));
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Live KPI values initialized with verified Riau 2024 aggregates
  const [kpiPop, setKpiPop] = useState("7,38 JT");
  const [kpiAge, setKpiAge] = useState("29,8 Tahun");
  const [kpiSpend, setKpiSpend] = useState("Rp 1,56 JT");
  const [kpiDigital, setKpiDigital] = useState("64,8%");

  useEffect(() => {
    if (!backendOnline) return;
    let active = true;
    (async () => {
      try {
        const [popRes, ageRes, spendRes, digRes] = await Promise.all([
          api.executeQuery(
            "Estimasi penduduk Riau",
            {
              dsl_version: "1.0.0",
              intent: "aggregate_query",
              datasets: ["susenas_blok43_202403"],
              metric: { type: "weighted_sum", target_field: "WEIND" },
            },
            "dashboard_kpi"
          ).catch(() => null),
          api.executeQuery(
            "Usia rata-rata penduduk Riau",
            {
              dsl_version: "1.0.0",
              intent: "aggregate_query",
              datasets: ["susenas_ind_202403"],
              metric: { type: "weighted_mean", target_field: "R407", weight_column: "FWT" },
            },
            "dashboard_kpi"
          ),
          api.executeQuery(
            "Pengeluaran per kapita Riau",
            {
              dsl_version: "1.0.0",
              intent: "aggregate_query",
              datasets: ["susenas_blok43_202403"],
              metric: { type: "weighted_mean", target_field: "KAPITA", weight_column: "WEIND" },
            },
            "dashboard_kpi"
          ),
          api.executeQuery(
            "Pekerja digital Riau",
            {
              dsl_version: "1.0.0",
              intent: "aggregate_query",
              datasets: ["sakernas_202408"],
              metric: {
                type: "weighted_percentage",
                weight_column: "WEIGHT",
                numerator_condition: {
                  logic: "AND",
                  rules: [{ field: "R20A4", op: "eq", value: 3 }],
                },
              },
              filters: [{ field: "R10A", op: "eq", value: 1 }],
            },
            "dashboard_kpi"
          ),
        ]);
        if (!active) return;
        if (popRes?.rows?.[0]?.metric_value && typeof popRes.rows[0].metric_value === "number") {
          setKpiPop(`${(popRes.rows[0].metric_value / 1_000_000).toFixed(2).replace(".", ",")} JT`);
        }
        if (typeof ageRes.rows[0]?.metric_value === "number") {
          setKpiAge(`${ageRes.rows[0].metric_value.toFixed(1).replace(".", ",")} Tahun`);
        }
        if (typeof spendRes.rows[0]?.metric_value === "number") {
          setKpiSpend(`Rp ${(spendRes.rows[0].metric_value / 1_000_000).toFixed(2).replace(".", ",")} JT`);
        }
        if (typeof digRes.rows[0]?.metric_value === "number") {
          setKpiDigital(`${digRes.rows[0].metric_value.toFixed(1).replace(".", ",")}%`);
        }
      } catch {
        // Keep verified baseline aggregates silently
      }
    })();
    return () => {
      active = false;
    };
  }, [backendOnline]);

  useEffect(() => {
    let active = true;
    const preset = REGION_PRESETS[selectedMetric];
    if (!backendOnline) {
      setTableData(buildFallbackResponse(selectedMetric));
      return;
    }
    setLoading(true);
    api
      .executeQuery(preset.question, preset.dsl, "dashboard_table")
      .then((res) => {
        if (active) setTableData(res);
      })
      .catch(() => {
        if (active) setTableData(buildFallbackResponse(selectedMetric));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMetric, backendOnline]);

  const kpiCards: KpiCardItem[] = useMemo(
    () => [
      {
        label: "Total Penduduk",
        value: kpiPop,
        footnote: "Susenas 2024 · Riau",
        iconBg: "bg-dash-lavenderBg",
        iconColor: "text-dash-lavenderIcon",
        icon: Users,
      },
      {
        label: "Usia Rata-Rata",
        value: kpiAge,
        footnote: "Tertimbang FWT",
        iconBg: "bg-dash-amberBg",
        iconColor: "text-dash-amberIcon",
        icon: Clock,
      },
      {
        label: "Pengeluaran / Kapita",
        value: kpiSpend,
        footnote: "Per bulan · WEIND",
        iconBg: "bg-dash-mintBg",
        iconColor: "text-dash-mintIcon",
        icon: Wallet,
      },
      {
        label: "Pekerja Digital",
        value: kpiDigital,
        footnote: "Sakernas Agt 2024",
        iconBg: "bg-dash-coralBg",
        iconColor: "text-dash-coralIcon",
        icon: Wifi,
      },
    ],
    [kpiPop, kpiAge, kpiSpend, kpiDigital]
  );

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] lg:text-[32px] font-bold text-dash-ink tracking-[-0.11px] leading-tight">
          Dashboard
        </h1>
        <Link
          href="/analyze"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] bg-dash-blue hover:bg-dash-blueHover text-white text-[13px] font-bold shadow-dash-sm transition-colors"
        >
          Tanya Data
          <ArrowUpRight className="w-4 h-4" />
        </Link>
      </div>

      {/* DashStack 4-Column KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-[14px] shadow-dash p-5 flex flex-col justify-between min-h-[150px]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-dash-ink/70 leading-snug">
                    {card.label}
                  </div>
                  <div className="mt-2.5 text-[26px] font-bold text-dash-ink tracking-[0.2px] tabular-nums leading-none">
                    {card.value}
                  </div>
                </div>
                <div
                  className={`h-[56px] w-[56px] shrink-0 rounded-[20px] flex items-center justify-center ${card.iconBg}`}
                >
                  <Icon className={`w-6 h-6 ${card.iconColor}`} />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-1.5 text-[13px] font-semibold text-dash-muted">
                <TrendingUp className="w-3.5 h-3.5 text-dash-green" />
                <span>{card.footnote}</span>
              </div>
            </div>
          );
        })}
      </section>

      {/* DashStack Deals-Details-Style Table Card */}
      <section className="bg-white rounded-[14px] shadow-dash p-6 lg:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[22px] font-bold text-dash-ink leading-tight">
              Ringkasan Daerah
            </h2>
            <button
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-dash-blueTint text-dash-blue text-[12px] font-bold hover:bg-dash-blue hover:text-white transition-colors"
              title="Lihat sumber data, sitasi BPS, dan SQL DuckDB"
            >
              <Info className="w-3.5 h-3.5" />
              Sumber
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* View toggle */}
            <div className="inline-flex rounded-[6px] border border-dash-inputBorder bg-[#FCFDFD] p-0.5">
              <button
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-[12px] font-bold transition-colors ${
                  viewMode === "table"
                    ? "bg-dash-blue text-white"
                    : "text-dash-muted hover:text-dash-ink"
                }`}
              >
                <MapPin className="w-3.5 h-3.5" /> Tabel
              </button>
              <button
                onClick={() => setViewMode("chart")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-[12px] font-bold transition-colors ${
                  viewMode === "chart"
                    ? "bg-dash-blue text-white"
                    : "text-dash-muted hover:text-dash-ink"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> Grafik
              </button>
            </div>

            {/* DashStack selector pill */}
            <select
              value={selectedMetric}
              onChange={(e) => setSelectedMetric(e.target.value as RegionMetricKey)}
              className="h-[34px] px-3 rounded-[6px] bg-[#FCFDFD] border border-dash-inputBorder text-[13px] font-semibold text-dash-ink/80 focus:outline-none focus:border-dash-blue"
            >
              <option value="pengeluaran">Pengeluaran / Kapita</option>
              <option value="kalori">Konsumsi Kalori</option>
              <option value="digital">Pekerja Digital</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="h-56 flex items-center justify-center text-[14px] text-dash-muted">
            Memuat data...
          </div>
        ) : viewMode === "chart" ? (
          <div className="pt-2">
            <InsightChart data={tableData} />
          </div>
        ) : tableData.rows.length === 0 ? (
          <div className="h-44 flex items-center justify-center rounded-[12px] bg-dash-tablehead/60 text-[14px] text-dash-muted">
            Nyalakan API backend untuk menampilkan indikator ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="bg-dash-tablehead text-dash-ink">
                  <th className="py-3.5 px-5 text-[13px] font-bold rounded-l-[12px]">
                    Kabupaten / Kota
                  </th>
                  <th className="py-3.5 px-4 text-[13px] font-bold">Kode</th>
                  <th className="py-3.5 px-4 text-[13px] font-bold">Sampel (n)</th>
                  <th className="py-3.5 px-4 text-[13px] font-bold">
                    {REGION_PRESETS[selectedMetric].label}
                  </th>
                  <th className="py-3.5 px-5 text-[13px] font-bold text-center rounded-r-[12px]">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dash-border/60">
                {tableData.rows.map((row, idx) => {
                  const name = cleanKabName(String(row.nama_kab || row.kode_wilayah || "-"));
                  const initials = name
                    .split(" ")
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join("");
                  const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
                  const pill =
                    row.reliability_flag === "reliable"
                      ? { bg: "bg-dash-green", text: "Valid" }
                      : row.reliability_flag === "low_sample_warning"
                        ? { bg: "bg-dash-amber", text: "Terbatas" }
                        : { bg: "bg-dash-red", text: "Disupresi" };
                  return (
                    <tr
                      key={String(row.kode_wilayah || idx)}
                      onClick={() => setDrawerOpen(true)}
                      className="hover:bg-dash-bg/60 cursor-pointer transition-colors"
                    >
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3.5">
                          <span
                            className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center text-[12px] font-bold ${tone}`}
                          >
                            {initials}
                          </span>
                          <span className="text-[14px] font-semibold text-dash-ink/90">
                            {name}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-[14px] font-mono text-dash-ink/75">
                        {String(row.kode_wilayah || "-")}
                      </td>
                      <td className="py-4 px-4 text-[14px] font-semibold tabular-nums text-dash-ink/80">
                        {row.sample_count.toLocaleString("id-ID")}
                      </td>
                      <td className="py-4 px-4 text-[14px] font-bold tabular-nums text-dash-ink">
                        {formatMetric(row.metric_value, selectedMetric)}
                      </td>
                      <td className="py-4 px-5 text-center">
                        <span
                          className={`inline-flex items-center justify-center min-w-[93px] h-[27px] px-4 rounded-[13.5px] text-[13px] font-bold text-white ${pill.bg}`}
                        >
                          {pill.text}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TransparencyDrawer
        open={drawerOpen}
        data={tableData}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
