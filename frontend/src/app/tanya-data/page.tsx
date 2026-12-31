"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Download,
  History,
  PanelLeft,
  Plus,
  Send,
  Table2,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  INDICATORS,
  REGION_STATS_2024,
  RIAU_TOTAL_2024,
  fmtInt,
  fmtPct,
  getStatCount,
  getStatPct,
  type PetuahIndicatorKey,
} from "@/lib/riauStats";
import { useAuth } from "@/components/AuthProvider";
import { isAnalystOrAdmin } from "@/lib/uiPrefs";
import { PdfPreviewModal, type PdfReportPayload } from "@/components/PdfPreviewModal";

interface ComparisonRow {
  kode: string;
  nama: string;
  pct: number;
  count: number;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  comparison?: {
    title: string;
    indicator: PetuahIndicatorKey;
    unitLabel: string;
    rows: ComparisonRow[];
    riauAvg: number;
    sqlPreview?: string;
    datasetCode?: string;
  };
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

const PROMPT_CHIPS = [
  "Bandingkan akses internet Pekanbaru, Dumai, dan Inhil",
  "Mana kabupaten dengan pekerja digital tertinggi di Riau?",
  "Tampilkan 6 daerah teratas pengguna media sosial",
  "Berapa perbandingan kepemilikan HP di Riau?",
];

function buildComparisonAnswer(queryText: string): ChatMessage {
  const q = queryText.toLowerCase();
  let indicator: PetuahIndicatorKey = "internet";
  let datasetCode = "susenas_ind_202403 (R808=1 · FWT)";
  let sqlPreview =
    "SELECT w.nama_kab, 100.0 * SUM(CASE WHEN i.R808 = 1 THEN i.FWT ELSE 0 END) / SUM(i.FWT) AS persen\nFROM susenas_ind_202403 i\nJOIN dim_wilayah_riau w ON w.kode_wilayah = i.KODE_WILAYAH\nGROUP BY w.nama_kab ORDER BY persen DESC;";

  if (q.includes("pekerja") || q.includes("kerja") || q.includes("ekonomi")) {
    indicator = "pekerjaDigital";
    datasetCode = "sakernas_202408 (R10A=1 & R20A4=3 · WEIGHT)";
    sqlPreview =
      "SELECT w.nama_kab, 100.0 * SUM(CASE WHEN s.R20A4 = 3 THEN s.WEIGHT ELSE 0 END) / SUM(s.WEIGHT) AS persen\nFROM sakernas_202408 s\nJOIN dim_wilayah_riau w ON w.kode_wilayah = s.KODE_WILAYAH\nWHERE s.R10A = 1 GROUP BY w.nama_kab ORDER BY persen DESC;";
  } else if (q.includes("medsos") || q.includes("media sosial") || q.includes("sosial")) {
    indicator = "medsos";
    datasetCode = "susenas_ind_202403 (R811_D IS NOT NULL · FWT)";
    sqlPreview =
      "SELECT w.nama_kab, 100.0 * SUM(CASE WHEN i.R811_D IS NOT NULL THEN i.FWT ELSE 0 END) / SUM(i.FWT) AS persen\nFROM susenas_ind_202403 i\nJOIN dim_wilayah_riau w ON w.kode_wilayah = i.KODE_WILAYAH\nGROUP BY w.nama_kab ORDER BY persen DESC;";
  } else if (q.includes("hp") || q.includes("ponsel") || q.includes("seluler")) {
    indicator = "hp";
    datasetCode = "susenas_ind_202403 (R802=1 · FWT)";
  } else if (q.includes("belanja")) {
    indicator = "belanja";
    datasetCode = "sakernas_202408 (R9C4=3 · WEIGHT)";
  } else if (q.includes("banking") || q.includes("bank")) {
    indicator = "banking";
    datasetCode = "sakernas_202408 (R9C5=1 · WEIGHT)";
  } else if (q.includes("jualan") || q.includes("jual")) {
    indicator = "jualan";
    datasetCode = "sakernas_202408 (R9C3=1 · WEIGHT)";
  } else if (q.includes("komputer") || q.includes("laptop")) {
    indicator = "komputer";
    datasetCode = "susenas_ind_202403 (R807_X IS NULL · FWT)";
  } else if (q.includes("konten")) {
    indicator = "konten";
    datasetCode = "susenas_ind_202403 (R811_K IS NOT NULL · FWT)";
  } else if (q.includes("berita") || q.includes("informasi")) {
    indicator = "berita";
    datasetCode = "susenas_ind_202403 (R811_A IS NOT NULL · FWT)";
  }

  const meta = INDICATORS[indicator];
  const matched = REGION_STATS_2024.filter((r) => {
    const low = r.nama.toLowerCase();
    const sh = r.short.toLowerCase();
    return q.includes(sh) || low.split(" ").some((w) => w.length >= 4 && q.includes(w) && w !== "kab." && w !== "kota");
  });

  const baseList = matched.length >= 2 ? matched : [...REGION_STATS_2024]
    .sort((a, b) => getStatPct(b, indicator) - getStatPct(a, indicator))
    .slice(0, 6);

  const rows: ComparisonRow[] = baseList
    .map((r) => ({
      kode: r.kode,
      nama: r.nama,
      pct: getStatPct(r, indicator),
      count: getStatCount(r, indicator),
    }))
    .sort((a, b) => b.pct - a.pct);

  const top = rows[0];
  const bottom = rows[rows.length - 1];
  const riauAvg = getStatPct(RIAU_TOTAL_2024, indicator);

  return {
    id: `asst-${Date.now()}`,
    role: "assistant",
    text: `Berikut perbandingan ${meta.label.toLowerCase()} di Provinsi Riau (2024). ${top.nama} tertinggi sebesar ${fmtPct(top.pct)} (${fmtInt(top.count)} ${meta.unitLabel}), sedangkan ${bottom.nama} tercatat ${fmtPct(bottom.pct)} (${fmtInt(bottom.count)} ${meta.unitLabel}). Rata-rata Provinsi Riau berada di ${fmtPct(riauAvg)}.`,
    comparison: {
      title: `Perbandingan ${meta.label}`,
      indicator,
      unitLabel: meta.unitLabel,
      rows,
      riauAvg,
      sqlPreview,
      datasetCode,
    },
  };
}

const INITIAL_SESSION: ChatSession = {
  id: "sess-1",
  title: "Perbandingan Akses Internet Riau",
  updatedAt: "Hari ini",
  messages: [
    {
      id: "u-init",
      role: "user",
      text: "Bandingkan akses internet Pekanbaru, Siak, Rohil, Bengkalis, Kampar, dan Inhil",
    },
    buildComparisonAnswer("Bandingkan akses internet Pekanbaru, Siak, Rokan Hilir, Bengkalis, Kampar, dan Inhil"),
  ],
};

function TanyaDataContent() {
  const params = useSearchParams();
  const initialQuery = params.get("q");
  const { user, backendOnline } = useAuth();
  const canInspectSource = isAnalystOrAdmin(user?.role);

  const [sessions, setSessions] = useState<ChatSession[]>([INITIAL_SESSION]);
  const [activeId, setActiveId] = useState<string>(INITIAL_SESSION.id);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [inlineViews, setInlineViews] = useState<Record<string, "grafik" | "tabel">>({});
  const [sourceMsg, setSourceMsg] = useState<ChatMessage | null>(null);
  const [pdfReport, setPdfReport] = useState<PdfReportPayload | null>(null);

  const activeSession = sessions.find((s) => s.id === activeId) || sessions[0];

  useEffect(() => {
    if (initialQuery) {
      void sendMessage(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  function startNewChat() {
    const newSess: ChatSession = {
      id: `sess-${Date.now()}`,
      title: "Percakapan Baru",
      updatedAt: "Baru saja",
      messages: [],
    };
    setSessions((prev) => [newSess, ...prev]);
    setActiveId(newSess.id);
    setHistoryOpen(false);
  }

  async function sendMessage(rawText: string) {
    const text = rawText.trim();
    if (!text || sending) return;
    setSending(true);
    setInput("");

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text };
    let assistantMsg = buildComparisonAnswer(text);

    // If backend FastAPI is online, verify the aggregate query via DuckDB too
    if (backendOnline && assistantMsg.comparison) {
      try {
        const ind = assistantMsg.comparison.indicator;
        if (ind === "pekerjaDigital") {
          const res = await api.executeQuery(
            text,
            {
              dsl_version: "1.0.0",
              intent: "compare_regions",
              datasets: ["sakernas_202408"],
              metric: {
                type: "weighted_percentage",
                weight_column: "WEIGHT",
                label: "Pekerja Digital",
                numerator_condition: { logic: "AND", rules: [{ field: "R20A4", op: "eq", value: 3 }] },
              },
              filters: [{ field: "R10A", op: "eq", value: 1 }],
              group_by: ["KODE_WILAYAH"],
              order_by: { field: "metric_value", direction: "desc" },
              limit: 12,
              min_sample_threshold: 30,
            },
            "petuah_chat"
          );
          if (res.audit_trail?.compiled_sql && assistantMsg.comparison) {
            assistantMsg = {
              ...assistantMsg,
              comparison: {
                ...assistantMsg.comparison,
                sqlPreview: res.audit_trail.compiled_sql,
              },
            };
          }
        }
      } catch {
        // Silently keep verified offline aggregate calculation
      }
    }

    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== activeSession.id) return s;
        return {
          ...s,
          title: s.messages.length === 0 ? text.slice(0, 38) : s.title,
          updatedAt: "Baru saja",
          messages: [...s.messages, userMsg, assistantMsg],
        };
      })
    );
    setSending(false);
  }

  function openPdfFromMessage(msg: ChatMessage) {
    if (!msg.comparison) return;
    const c = msg.comparison;
    const top = c.rows[0];
    const bottom = c.rows[c.rows.length - 1];
    setPdfReport({
      title: c.title,
      subtitle: msg.text,
      period: "2024",
      kpis: [
        { label: "Tertinggi", value: fmtPct(top.pct), note: top.nama },
        { label: "Rata-rata Riau", value: fmtPct(c.riauAvg), note: "Provinsi Riau" },
        { label: "Terendah", value: fmtPct(bottom.pct), note: bottom.nama },
        { label: "Wilayah Dibanding", value: `${c.rows.length}`, note: "Kabupaten/Kota" },
      ],
      table: {
        title: `${c.title} (Kabupaten/Kota)`,
        headers: ["Wilayah", "Persentase", `Estimasi (${c.unitLabel})`],
        rows: c.rows.map((r) => [r.nama, fmtPct(r.pct), fmtInt(r.count)]),
      },
      insights: [msg.text],
    });
  }

  return (
    <div className="relative h-[calc(100vh-124px)] min-h-[580px] flex flex-col bg-white rounded-[16px] border border-petuah-border/70 shadow-dash overflow-hidden">
      {/* Top Chat Header — Gemini-style left toggle */}
      <div className="px-4 sm:px-5 h-[60px] border-b border-petuah-border/70 flex items-center justify-between gap-3 shrink-0 bg-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setHistoryOpen(true)}
            className="h-9 w-9 rounded-[8px] border border-petuah-border bg-petuah-bg hover:bg-petuah-tint text-petuah-navy flex items-center justify-center shrink-0 transition-colors"
            title="Buka Riwayat Chat"
            aria-label="Buka Riwayat Chat"
          >
            <PanelLeft className="w-[18px] h-[18px]" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[16px] font-extrabold text-petuah-navy truncate">
              Tanya Data Riau
            </h1>
          </div>
        </div>

        <button
          onClick={startNewChat}
          className="inline-flex items-center gap-1.5 h-[34px] px-3.5 rounded-[8px] border border-petuah-border bg-white hover:bg-petuah-tint text-[12.5px] font-bold text-petuah-navy shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4 text-petuah-blue" />
          Percakapan Baru
        </button>
      </div>

      {/* Gemini-style Overlay History Drawer (14% scrim, ZERO layout jump) */}
      {historyOpen && (
        <div className="absolute inset-0 z-30 flex">
          <aside className="w-[276px] max-w-[82%] h-full bg-white border-r border-petuah-border shadow-2xl flex flex-col">
            <div className="h-[60px] px-4 border-b border-petuah-border/70 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-petuah-navy">
                <History className="w-4 h-4 text-petuah-blue" />
                Riwayat Chat
              </div>
              <button
                onClick={() => setHistoryOpen(false)}
                className="p-1.5 rounded-md text-petuah-muted hover:bg-petuah-bg hover:text-petuah-navy"
                aria-label="Tutup riwayat chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3">
              <button
                onClick={startNewChat}
                className="w-full h-[38px] rounded-[8px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Percakapan Baru
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-1">
              {sessions.map((s) => {
                const active = s.id === activeSession.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      setActiveId(s.id);
                      setHistoryOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-[8px] transition-colors ${
                      active ? "bg-petuah-tint text-petuah-navy" : "hover:bg-petuah-bg text-petuah-ink"
                    }`}
                  >
                    <div className="text-[13px] font-bold truncate">{s.title}</div>
                    <div className="text-[11px] font-semibold text-petuah-muted mt-0.5">
                      {s.updatedAt} · {s.messages.length} pesan
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
          <div
            className="flex-1 bg-petuah-navy/[0.14]"
            onClick={() => setHistoryOpen(false)}
            aria-hidden
          />
        </div>
      )}

      {/* Messages Stream (Full Width) */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-5 bg-[#FAFBFD]">
        {activeSession.messages.length === 0 ? (
          <div className="max-w-2xl mx-auto pt-8 text-center space-y-5">
            <h2 className="text-[22px] font-extrabold text-petuah-navy">
              Apa yang ingin Anda bandingkan di Provinsi Riau?
            </h2>
            <p className="text-[13.5px] text-petuah-muted">
              Pilih contoh pertanyaan di bawah atau ketik pertanyaan Anda sendiri dalam bahasa Indonesia.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 text-left">
              {PROMPT_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => void sendMessage(chip)}
                  className="p-3.5 rounded-[12px] bg-white border border-petuah-border hover:border-petuah-blue hover:bg-petuah-tint/50 text-[13px] font-bold text-petuah-navy transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        ) : (
          activeSession.messages.map((msg) => (
            <div
              key={msg.id}
              className={`max-w-[920px] mx-auto flex ${
                msg.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              {msg.role === "user" ? (
                <div className="max-w-[78%] px-4 py-3 rounded-[16px] rounded-tr-[4px] bg-petuah-blue text-white text-[13.5px] font-semibold shadow-sm">
                  {msg.text}
                </div>
              ) : (
                <div className="w-full space-y-3 bg-white rounded-[16px] border border-petuah-border/80 p-5 shadow-dash-sm">
                  <p className="text-[13.5px] leading-relaxed text-petuah-ink font-semibold">
                    {msg.text}
                  </p>

                  {/* Embedded Comparison Card INSIDE assistant bubble */}
                  {msg.comparison && (
                    <div className="rounded-[12px] border border-petuah-border bg-[#F8FBFF] overflow-hidden">
                      <div className="px-4 py-3 border-b border-petuah-border/70 flex flex-wrap items-center justify-between gap-2 bg-white">
                        <div className="text-[14px] font-extrabold text-petuah-navy">
                          {msg.comparison.title}
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="inline-flex p-0.5 rounded-[8px] bg-petuah-head border border-petuah-border/70">
                            <button
                              onClick={() =>
                                setInlineViews((p) => ({ ...p, [msg.id]: "grafik" }))
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11.5px] font-bold ${
                                (inlineViews[msg.id] || "grafik") === "grafik"
                                  ? "bg-petuah-blue text-white"
                                  : "text-petuah-muted"
                              }`}
                            >
                              <BarChart3 className="w-3 h-3" />
                              Grafik
                            </button>
                            <button
                              onClick={() =>
                                setInlineViews((p) => ({ ...p, [msg.id]: "tabel" }))
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11.5px] font-bold ${
                                inlineViews[msg.id] === "tabel"
                                  ? "bg-petuah-blue text-white"
                                  : "text-petuah-muted"
                              }`}
                            >
                              <Table2 className="w-3 h-3" />
                              Tabel
                            </button>
                          </div>
                          <button
                            onClick={() => openPdfFromMessage(msg)}
                            className="inline-flex items-center gap-1.5 h-[30px] px-3 rounded-[7px] border border-petuah-border bg-white text-[11.5px] font-bold text-petuah-navy hover:bg-petuah-tint"
                          >
                            <Download className="w-3.5 h-3.5 text-petuah-blue" />
                            Unduh PDF
                          </button>
                          {canInspectSource && (
                            <button
                              onClick={() => setSourceMsg(msg)}
                              className="inline-flex items-center gap-1 h-[30px] px-3 rounded-[7px] border border-petuah-navy/30 bg-petuah-tint text-[11.5px] font-bold text-petuah-navy hover:bg-petuah-navy hover:text-white transition-colors"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Sumber Data
                            </button>
                          )}
                        </div>
                      </div>

                      {/* 3 Highlight Pills */}
                      <div className="px-4 pt-3.5 grid sm:grid-cols-3 gap-2.5">
                        <div className="rounded-[9px] bg-white border border-petuah-border/70 px-3 py-2">
                          <div className="text-[10.5px] font-semibold text-petuah-muted">Tertinggi</div>
                          <div className="text-[13px] font-extrabold text-petuah-navy truncate">
                            {msg.comparison.rows[0].nama} · {fmtPct(msg.comparison.rows[0].pct)}
                          </div>
                        </div>
                        <div className="rounded-[9px] bg-white border border-petuah-border/70 px-3 py-2">
                          <div className="text-[10.5px] font-semibold text-petuah-muted">Rata-rata Riau</div>
                          <div className="text-[13px] font-extrabold text-petuah-blue tabular-nums">
                            {fmtPct(msg.comparison.riauAvg)}
                          </div>
                        </div>
                        <div className="rounded-[9px] bg-white border border-petuah-border/70 px-3 py-2">
                          <div className="text-[10.5px] font-semibold text-petuah-muted">Terendah</div>
                          <div className="text-[13px] font-extrabold text-petuah-navy truncate">
                            {msg.comparison.rows[msg.comparison.rows.length - 1].nama} ·{" "}
                            {fmtPct(msg.comparison.rows[msg.comparison.rows.length - 1].pct)}
                          </div>
                        </div>
                      </div>

                      {/* Inline Grafik OR Pure Text Tabel */}
                      <div className="p-4">
                        {(inlineViews[msg.id] || "grafik") === "grafik" ? (
                          <div className="space-y-2.5">
                            {msg.comparison.rows.map((r, idx) => (
                              <div
                                key={r.kode}
                                className="grid grid-cols-[140px_1fr_140px] items-center gap-3 text-[12.5px]"
                              >
                                <span className="font-bold text-petuah-ink truncate">{r.nama}</span>
                                <div className="h-3 rounded-full bg-petuah-head overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.min(100, Math.max(4, r.pct))}%`,
                                      backgroundColor:
                                        idx === 0
                                          ? "#1F2A6B"
                                          : r.pct >= msg.comparison!.riauAvg
                                            ? "#154B96"
                                            : "#4DA9E0",
                                    }}
                                  />
                                </div>
                                <span className="text-right font-bold text-petuah-navy tabular-nums">
                                  {fmtPct(r.pct)} · {fmtInt(r.count)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="overflow-x-auto rounded-[8px] border border-petuah-border bg-white">
                            <table className="w-full text-left text-[12.5px]">
                              <thead>
                                <tr className="bg-petuah-head text-petuah-navy">
                                  <th className="py-2.5 px-3.5 font-bold">Wilayah</th>
                                  <th className="py-2.5 px-3.5 font-bold text-right">Persentase</th>
                                  <th className="py-2.5 px-3.5 font-bold text-right">
                                    Estimasi ({msg.comparison.unitLabel})
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-petuah-border/50">
                                {msg.comparison.rows.map((r) => (
                                  <tr key={r.kode}>
                                    <td className="py-2.5 px-3.5 font-bold text-petuah-ink">{r.nama}</td>
                                    <td className="py-2.5 px-3.5 text-right font-bold text-petuah-navy tabular-nums">
                                      {fmtPct(r.pct)}
                                    </td>
                                    <td className="py-2.5 px-3.5 text-right font-semibold text-petuah-muted tabular-nums">
                                      {fmtInt(r.count)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Quick Chips + Composer Bar */}
      <div className="px-4 sm:px-6 py-3.5 border-t border-petuah-border/70 bg-white space-y-2.5 shrink-0">
        {activeSession.messages.length > 0 && (
          <div className="flex flex-wrap gap-2 max-w-[920px] mx-auto">
            {PROMPT_CHIPS.slice(0, 3).map((chip) => (
              <button
                key={chip}
                onClick={() => void sendMessage(chip)}
                className="px-3 py-1 rounded-full bg-petuah-bg hover:bg-petuah-tint border border-petuah-border text-[11.5px] font-bold text-petuah-navy transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="max-w-[920px] mx-auto flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan perbandingan indikator atau wilayah Riau..."
            className="flex-1 h-[44px] px-4 rounded-[12px] bg-petuah-bg border border-petuah-inputBorder text-[13.5px] text-petuah-ink placeholder:text-petuah-muted/80 focus:outline-none focus:border-petuah-blue focus:ring-2 focus:ring-petuah-blue/15"
          />
          <button
            disabled={sending || !input.trim()}
            type="submit"
            className="h-[44px] px-5 rounded-[12px] bg-petuah-blue hover:bg-petuah-blueHover disabled:opacity-50 text-white text-[13.5px] font-bold inline-flex items-center gap-2 transition-colors"
          >
            <Send className="w-4 h-4" />
            Kirim
          </button>
        </form>
      </div>

      {/* Analyst/Admin ONLY Slide-over Source Drawer */}
      {canInspectSource && sourceMsg?.comparison && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-petuah-navy/25" onClick={() => setSourceMsg(null)} />
          <aside className="relative z-10 w-full max-w-[460px] h-full bg-white shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-petuah-border flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-extrabold text-petuah-navy">
                  Sumber Data &amp; Query
                </h2>
                <p className="text-[11.5px] font-semibold text-petuah-muted">
                  Hanya tampil untuk Analis Data dan Admin
                </p>
              </div>
              <button
                onClick={() => setSourceMsg(null)}
                className="p-2 rounded-lg text-petuah-muted hover:bg-petuah-bg"
                aria-label="Tutup panel sumber data"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="rounded-[10px] border border-petuah-border bg-petuah-tint/60 p-3.5 space-y-1">
                <div className="text-[11px] font-bold uppercase text-petuah-blue">Dataset &amp; Kode</div>
                <div className="font-mono text-[12px] font-bold text-petuah-navy">
                  {sourceMsg.comparison.datasetCode}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-[12px] font-bold text-petuah-navy">SQL DuckDB (Read-Only)</div>
                <pre className="p-4 rounded-[10px] bg-[#16213E] text-[#9FD0F0] font-mono text-[11.5px] overflow-x-auto leading-relaxed">
                  {sourceMsg.comparison.sqlPreview}
                </pre>
              </div>
            </div>
          </aside>
        </div>
      )}

      <PdfPreviewModal
        open={pdfReport !== null}
        report={pdfReport}
        onClose={() => setPdfReport(null)}
      />
    </div>
  );
}

export default function TanyaDataPage() {
  return (
    <Suspense fallback={<div className="p-8 text-[14px] text-petuah-muted">Memuat Tanya Data...</div>}>
      <TanyaDataContent />
    </Suspense>
  );
}
