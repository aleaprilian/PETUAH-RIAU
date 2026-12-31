"use client";

import { useMemo } from "react";
import { RIAU_MAP_HEIGHT, RIAU_MAP_REGIONS, RIAU_MAP_WIDTH } from "@/lib/riauMapData";
import {
  CHOROPLETH_STOPS,
  RIAU_TOTAL_2024,
  REGION_STATS_2024,
  fmtPct,
  getRampColor,
  getStatPct,
  type PetuahIndicatorKey,
} from "@/lib/riauStats";

interface CalloutPos {
  lx: number;
  ly: number;
  anchor: "start" | "middle" | "end";
}

// Leader-line callouts for compact/island jurisdictions so labels never overlap
const CALLOUTS: Record<string, CalloutPos> = {
  "1471": { lx: 22, ly: 396, anchor: "start" },   // Kota Pekanbaru
  "1473": { lx: 274, ly: 86, anchor: "start" },   // Kota Dumai
  "1410": { lx: 432, ly: 214, anchor: "start" },  // Kep. Meranti
};

export function RiauMap({
  indicator,
  selectedCode,
  onSelect,
}: {
  indicator: PetuahIndicatorKey;
  selectedCode: string;
  onSelect: (bpsCode: string) => void;
}) {
  const { minVal, maxVal, avgVal, statsByCode } = useMemo(() => {
    const map = new Map<string, number>();
    let min = Infinity;
    let max = -Infinity;
    for (const r of REGION_STATS_2024) {
      const v = getStatPct(r, indicator);
      map.set(r.kode, v);
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return {
      minVal: min,
      maxVal: max,
      avgVal: getStatPct(RIAU_TOTAL_2024, indicator),
      statsByCode: map,
    };
  }, [indicator]);

  const avgPosPct = Math.min(96, Math.max(4, ((avgVal - minVal) / Math.max(maxVal - minVal, 0.01)) * 100));

  return (
    <div className="space-y-4">
      <div className="w-full rounded-[12px] bg-[#F7FAFE] border border-petuah-border/70 p-2 sm:p-3 overflow-hidden">
        <svg
          viewBox={`0 0 ${RIAU_MAP_WIDTH} ${RIAU_MAP_HEIGHT}`}
          className="w-full h-auto max-h-[470px] mx-auto select-none"
          role="img"
          aria-label="Peta interaktif Provinsi Riau 12 kabupaten/kota"
        >
          {RIAU_MAP_REGIONS.map((reg) => {
            const val = statsByCode.get(reg.bps) ?? 0;
            const { fill } = getRampColor(val, minVal, maxVal);
            const isSelected = reg.bps === selectedCode;
            return (
              <path
                key={reg.bps}
                d={reg.d}
                fill={fill}
                stroke={isSelected ? "#1F2A6B" : "#FFFFFF"}
                strokeWidth={isSelected ? 2.6 : 1.1}
                className="cursor-pointer transition-all duration-150 hover:opacity-90"
                onClick={() => onSelect(reg.bps)}
              >
                <title>
                  {reg.name}: {fmtPct(val)}
                </title>
              </path>
            );
          })}

          {/* In-polygon labels (2-line: percentage on top, region name below) */}
          {RIAU_MAP_REGIONS.map((reg) => {
            if (CALLOUTS[reg.bps]) return null;
            const val = statsByCode.get(reg.bps) ?? 0;
            const { darkText } = getRampColor(val, minVal, maxVal);
            const textColor = darkText ? "#16213E" : "#FFFFFF";
            return (
              <g
                key={`lbl-${reg.bps}`}
                className="pointer-events-none"
                textAnchor="middle"
              >
                <text
                  x={reg.cx}
                  y={reg.cy - 2}
                  fontSize="11.5"
                  fontWeight="800"
                  fill={textColor}
                >
                  {fmtPct(val)}
                </text>
                <text
                  x={reg.cx}
                  y={reg.cy + 10.5}
                  fontSize="9.2"
                  fontWeight="700"
                  fill={textColor}
                  opacity={0.92}
                >
                  {reg.short}
                </text>
              </g>
            );
          })}

          {/* Leader-line callouts for Pekanbaru, Dumai, Kep. Meranti */}
          {RIAU_MAP_REGIONS.filter((reg) => CALLOUTS[reg.bps]).map((reg) => {
            const c = CALLOUTS[reg.bps];
            const val = statsByCode.get(reg.bps) ?? 0;
            const isSelected = reg.bps === selectedCode;
            return (
              <g
                key={`call-${reg.bps}`}
                className="cursor-pointer"
                onClick={() => onSelect(reg.bps)}
              >
                <line
                  x1={reg.cx}
                  y1={reg.cy}
                  x2={c.lx + (reg.bps === "1471" ? 56 : -6)}
                  y2={c.ly}
                  stroke={isSelected ? "#1F2A6B" : "#154B96"}
                  strokeWidth={isSelected ? 1.8 : 1.1}
                  strokeDasharray="3 2"
                />
                <circle cx={reg.cx} cy={reg.cy} r={3.5} fill="#FFFFFF" stroke="#1F2A6B" strokeWidth={1.6} />
                <rect
                  x={reg.bps === "1471" ? c.lx - 8 : c.lx - 6}
                  y={c.ly - 17}
                  width={reg.bps === "1410" ? 100 : 104}
                  height={32}
                  rx={6}
                  fill={isSelected ? "#1F2A6B" : "#FFFFFF"}
                  stroke={isSelected ? "#1F2A6B" : "#C8DCEF"}
                  strokeWidth={1.1}
                />
                <text
                  x={c.lx + 2}
                  y={c.ly - 3}
                  fontSize="11"
                  fontWeight="800"
                  fill={isSelected ? "#FFFFFF" : "#1F2A6B"}
                  textAnchor={c.anchor}
                >
                  {fmtPct(val)}
                </text>
                <text
                  x={c.lx + 2}
                  y={c.ly + 9}
                  fontSize="9"
                  fontWeight="700"
                  fill={isSelected ? "#DCEEFB" : "#5B6B82"}
                  textAnchor={c.anchor}
                >
                  {reg.bps === "1471" ? "Kota Pekanbaru" : reg.bps === "1473" ? "Kota Dumai" : "Kep. Meranti"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Compact proportional horizontal gradient bar */}
      <div className="px-1 space-y-1.5">
        <div className="relative h-2.5 rounded-full overflow-visible" style={{
          background: `linear-gradient(90deg, ${CHOROPLETH_STOPS.join(", ")})`,
        }}>
          <div
            className="absolute -top-1.5 h-5 w-0.5 bg-petuah-navy rounded-full shadow"
            style={{ left: `${avgPosPct}%` }}
            title={`Rata-rata Provinsi Riau: ${fmtPct(avgVal)}`}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-semibold text-petuah-muted tabular-nums">
          <span>Terendah: {fmtPct(minVal)}</span>
          <span className="text-petuah-navy font-bold">Rata-rata Riau: {fmtPct(avgVal)}</span>
          <span>Tertinggi: {fmtPct(maxVal)}</span>
        </div>
      </div>
    </div>
  );
}
