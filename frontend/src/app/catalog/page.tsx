"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronUp, Lock, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { CatalogSummary, VariableMeta } from "@/lib/types";

function CatalogContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "";

  const [catalog, setCatalog] = useState<CatalogSummary | null>(null);
  const [selectedDataset, setSelectedDataset] = useState("sakernas_202408");
  const [q, setQ] = useState(initialQ);
  const [role, setRole] = useState("");
  const [variables, setVariables] = useState<VariableMeta[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setQ(initialQ);
  }, [initialQ]);

  useEffect(() => {
    api
      .getCatalog()
      .then((c) => setCatalog(c))
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat katalog"));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .getVariables(selectedDataset, { q, role: role || undefined, limit: 150 })
        .then((res) => {
          if (!active) return;
          setVariables(res.variables);
          setTotalMatched(res.total_matched);
          setError(null);
        })
        .catch((e) => {
          if (active) setError(e instanceof Error ? e.message : "Gagal memuat variabel");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [selectedDataset, q, role]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] lg:text-[32px] font-bold text-dash-ink tracking-[-0.11px]">
          Variabel
        </h1>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white shadow-dash-sm text-[12px] font-semibold text-dash-muted">
          <Lock className="w-3.5 h-3.5 text-dash-blue" />
          ID pribadi disembunyikan
        </span>
      </div>

      {error && (
        <div className="p-4 rounded-[12px] bg-dash-amberBg text-[13px] font-semibold text-amber-900">
          {error}
        </div>
      )}

      {catalog && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {catalog.datasets.map((ds) => {
            const active = selectedDataset === ds.id;
            return (
              <button
                key={ds.id}
                onClick={() => setSelectedDataset(ds.id)}
                className={`text-left p-4 rounded-[14px] transition-all ${
                  active
                    ? "bg-dash-blue text-white shadow-dash"
                    : "bg-white text-dash-ink shadow-dash-sm hover:shadow-dash"
                }`}
              >
                <div className="font-mono text-[12px] font-bold truncate">{ds.id}</div>
                <div className={`text-[12px] mt-1 font-semibold ${active ? "text-white/80" : "text-dash-muted"}`}>
                  {ds.row_count.toLocaleString("id-ID")} baris · {ds.column_count} kolom
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="bg-white rounded-[14px] shadow-dash p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-dash-ink/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari kode atau label..."
              className="w-full h-[38px] pl-10 pr-4 rounded-[19px] bg-dash-bg border-[0.6px] border-dash-inputBorder text-[13px] focus:outline-none focus:border-dash-blue"
            />
          </div>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="h-[38px] px-3 rounded-[8px] bg-[#FCFDFD] border border-dash-inputBorder text-[13px] font-semibold"
          >
            <option value="">Semua Tipe</option>
            <option value="dimension">Kategori</option>
            <option value="measure">Numerik</option>
            <option value="weight">Penimbang</option>
          </select>
          <span className="text-[12px] font-semibold text-dash-muted">
            {loading ? "Memuat..." : `${variables.length} / ${totalMatched}`}
          </span>
        </div>

        <div className="divide-y divide-dash-border/60">
          {variables.map((v) => {
            const hasValues = v.value_labels && Object.keys(v.value_labels).length > 0;
            const isOpen = expanded === v.name;
            return (
              <div key={v.name} className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="font-mono text-[12px] font-bold text-dash-blue bg-dash-blueTint px-2.5 py-1 rounded-[6px] shrink-0">
                      {v.name}
                    </span>
                    <span className="text-[14px] font-semibold text-dash-ink/90 truncate">
                      {v.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-dash-tablehead text-[11px] font-bold text-dash-muted">
                      {v.role}
                    </span>
                    {hasValues && (
                      <button
                        onClick={() => setExpanded(isOpen ? null : v.name)}
                        className="inline-flex items-center gap-1 text-[12px] font-bold text-dash-blue"
                      >
                        Kode
                        {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
                {isOpen && hasValues && (
                  <div className="mt-3 ml-2 pl-4 border-l-2 border-dash-blue/30 grid sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                    {Object.entries(v.value_labels).map(([k, lbl]) => (
                      <div key={k} className="text-[12px] text-dash-muted">
                        <span className="font-mono font-bold text-dash-ink">{k}</span>: {lbl}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {!loading && variables.length === 0 && (
            <div className="py-10 text-center text-[13px] text-dash-muted">
              Tidak ada variabel yang cocok.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense fallback={<div className="p-8 text-[14px] text-dash-muted">Memuat variabel...</div>}>
      <CatalogContent />
    </Suspense>
  );
}
