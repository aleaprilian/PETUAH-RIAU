"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { InsightResponse } from "@/lib/types";

const PRIMARY = "#4880FF";
const PRIMARY_LIGHT = "#7AA4FF";
const AMBER = "#FCBE2D";
const MUTED = "#D5D9E2";

function formatNumber(val: unknown): string {
  if (typeof val !== "number" || Number.isNaN(val)) return "-";
  if (Math.abs(val) >= 1000) {
    return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(val);
  }
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(val);
}

export function InsightChart({ data }: { data: InsightResponse }) {
  const { visual_recommendation: vis, rows, data_summary } = data;
  const xKey = vis.x_field || "nama_kab";
  const yKey = vis.y_fields[0] || "metric_value";

  if (!rows.length) {
    return (
      <div className="h-56 flex items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
        Tidak ada baris yang memenuhi kriteria filter.
      </div>
    );
  }

  if (vis.chart_type === "kpi_card" || (rows.length === 1 && !vis.x_field)) {
    const row = rows[0];
    const value = row[yKey];
    return (
      <div className="rounded-xl border border-civic-100 bg-gradient-to-br from-civic-50 to-white p-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-civic-700">
            {vis.title}
          </div>
          <div className="mt-2 text-4xl font-bold text-slate-900 font-mono">
            {row.suppressed ? "Disupresi SDC" : formatNumber(value)}
          </div>
          <div className="mt-1 text-sm text-slate-600">
            Satuan: {data_summary.unit} · Penimbang: {data_summary.weight_columns.join(", ")}
          </div>
        </div>
        <div className="text-xs text-slate-600 bg-white px-3 py-2 rounded-lg border border-slate-200">
          Sampel mentah: <span className="font-mono font-semibold">n = {row.sample_count.toLocaleString("id-ID")}</span>
        </div>
      </div>
    );
  }

  // Scatter plot for 2-indicator cross-survey comparison
  if (vis.chart_type === "scatter" && vis.y_fields.length >= 1 && vis.x_field) {
    const scatterData = rows
      .filter((r) => !r.suppressed && typeof r[vis.x_field!] === "number" && typeof r[vis.y_fields[0]] === "number")
      .map((r) => ({
        label: String(r.nama_kab || r.kode_wilayah || r.tipe_daerah_label || ""),
        x: Number(r[vis.x_field!]),
        y: Number(r[vis.y_fields[0]]),
        n: r.sample_count,
      }));

    if (scatterData.length === 0) {
      return (
        <div className="h-56 flex items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">
          Data scatter tersupresi SDC atau tidak cukup untuk ditampilkan.
        </div>
      );
    }

    return (
      <div className="w-full h-80">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 16, right: 24, bottom: 20, left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis
              type="number"
              dataKey="x"
              name={vis.x_field}
              tick={{ fontSize: 11, fill: "#475569" }}
              label={{ value: vis.x_field, position: "insideBottom", offset: -12, fontSize: 11, fill: "#334155" }}
            />
            <YAxis
              type="number"
              dataKey="y"
              name={vis.y_fields[0]}
              tick={{ fontSize: 11, fill: "#475569" }}
              tickFormatter={formatNumber}
              width={78}
            />
            <ZAxis type="number" dataKey="n" range={[60, 220]} />
            <Tooltip
              cursor={{ strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as { label: string; x: number; y: number; n: number };
                return (
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs space-y-1">
                    <div className="font-bold text-slate-900">{d.label}</div>
                    <div className="text-slate-600">
                      {vis.x_field}: <span className="font-mono font-semibold text-civic-700">{formatNumber(d.x)}</span>
                    </div>
                    <div className="text-slate-600">
                      {vis.y_fields[0]}: <span className="font-mono font-semibold text-amberwarn-600">{formatNumber(d.y)}</span>
                    </div>
                    <div className="text-slate-400">n min = {d.n.toLocaleString("id-ID")}</div>
                  </div>
                );
              }}
            />
            <Scatter data={scatterData} fill={PRIMARY} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // Bar / Horizontal Bar
  const chartRows = rows.map((r) => {
    const labelRaw = r[xKey] ?? r.nama_kab ?? r.tipe_daerah_label ?? r.kode_wilayah ?? "-";
    return {
      name: String(labelRaw),
      value: r.suppressed ? 0 : typeof r[yKey] === "number" ? Number(r[yKey]) : 0,
      rawValue: r[yKey],
      n: r.sample_count,
      flag: r.reliability_flag,
      suppressed: r.suppressed,
    };
  });

  if (vis.chart_type === "horizontal_bar" || chartRows.length > 6) {
    const height = Math.max(260, chartRows.length * 32 + 40);
    return (
      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartRows} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 11, fill: "#475569" }} tickFormatter={formatNumber} />
            <YAxis
              type="category"
              dataKey="name"
              width={140}
              tick={{ fontSize: 11, fill: "#1E293B" }}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof chartRows)[number];
                return (
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs space-y-1">
                    <div className="font-bold text-slate-900">{d.name}</div>
                    <div className="text-slate-700 font-mono">
                      {d.suppressed ? "Disupresi SDC (n < threshold)" : formatNumber(d.rawValue)}
                    </div>
                    <div className="text-slate-500">Sampel n = {d.n.toLocaleString("id-ID")} · {d.flag}</div>
                  </div>
                );
              }}
            />
            <Bar dataKey="value" radius={[0, 4, 4, 0]}>
              {chartRows.map((entry, idx) => (
                <Cell
                  key={`cell-${idx}`}
                  fill={
                    entry.suppressed
                      ? MUTED
                      : entry.flag === "low_sample_warning"
                        ? AMBER
                        : idx === 0
                          ? PRIMARY
                          : PRIMARY_LIGHT
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartRows} margin={{ top: 12, right: 20, bottom: 16, left: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#1E293B" }} />
          <YAxis tick={{ fontSize: 11, fill: "#475569" }} tickFormatter={formatNumber} width={72} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as (typeof chartRows)[number];
              return (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-md text-xs space-y-1">
                  <div className="font-bold text-slate-900">{d.name}</div>
                  <div className="text-slate-700 font-mono">
                    {d.suppressed ? "Disupresi SDC" : formatNumber(d.rawValue)}
                  </div>
                  <div className="text-slate-500">n = {d.n.toLocaleString("id-ID")}</div>
                </div>
              );
            }}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]}>
            {chartRows.map((entry, idx) => (
              <Cell
                key={`cell-${idx}`}
                fill={entry.suppressed ? MUTED : entry.flag === "low_sample_warning" ? AMBER : PRIMARY}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
