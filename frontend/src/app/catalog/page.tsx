"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Lock, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { CatalogSummary, VariableMeta } from "@/lib/types";

export default function CatalogPage() {
  const [catalog, setCatalog] = useState<CatalogSummary | null>(null);
  const [selectedDataset, setSelectedDataset] = useState("sakernas_202408");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [variables, setVariables] = useState<VariableMeta[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Katalog Variabel BPS</h1>
        <p className="text-sm text-slate-600 mt-1">
          Semantic catalog metadata murni dari <code className="font-mono text-xs">contracts/catalog.json</code> — nol baris data individu responden.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
          {error} — pastikan backend FastAPI berjalan di <code className="font-mono">{api.baseUrl}</code>.
        </div>
      )}

      {/* Dataset selector pills */}
      {catalog && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {catalog.datasets.map((ds) => {
            const active = selectedDataset === ds.id;
            return (
              <button
                key={ds.id}
                onClick={() => setSelectedDataset(ds.id)}
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  active
                    ? "border-civic-600 bg-civic-50/70 ring-1 ring-civic-600/20"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-civic-800">{ds.id}</span>
                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {ds.default_weight}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-1.5">
                  {ds.row_count.toLocaleString("id-ID")} baris · {ds.column_count} kolom
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari kode atau label variabel (mis. internet, R20A4, PKH, kalori)..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-civic-500/30"
          />
        </div>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="">Semua Role</option>
          <option value="dimension">Dimension (Kategori)</option>
          <option value="measure">Measure (Numerik)</option>
          <option value="weight">Weight (Penimbang)</option>
        </select>
        <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
          <Lock className="w-3 h-3 text-slate-400" />
          Kolom identifier disembunyikan otomatis
        </div>
      </div>

      {/* Variables Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 text-xs text-slate-600 flex items-center justify-between">
          <span>
            Menampilkan <strong>{variables.length}</strong> dari <strong>{totalMatched}</strong> variabel
          </span>
          {loading && <span className="text-civic-700">Memuat...</span>}
        </div>
        <div className="divide-y divide-slate-100">
          {variables.map((v) => {
            const hasValues = v.value_labels && Object.keys(v.value_labels).length > 0;
            const isOpen = expanded === v.name;
            return (
              <div key={v.name} className="px-4 py-3 hover:bg-slate-50/70 transition-colors">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="font-mono text-xs font-bold text-civic-800 bg-civic-50 px-2 py-0.5 rounded border border-civic-100 shrink-0">
                      {v.name}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">{v.label}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {v.source_document} · {v.data_type}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded bg-slate-100 text-slate-600">
                      {v.role}
                    </span>
                    <div className="w-20 hidden sm:block" title={`Missing: ${(v.null_rate * 100).toFixed(1)}%`}>
                      <div className="text-[10px] text-slate-400 text-right font-mono">
                        null {(v.null_rate * 100).toFixed(0)}%
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${Math.min(100, v.null_rate * 100)}%` }}
                        />
                      </div>
                    </div>
                    {hasValues && (
                      <button
                        onClick={() => setExpanded(isOpen ? null : v.name)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-civic-700 hover:text-civic-900"
                      >
                        Kode
                        {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
                {isOpen && hasValues && (
                  <div className="mt-2.5 ml-2 pl-3 border-l-2 border-civic-200 grid sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                    {Object.entries(v.value_labels).map(([k, lbl]) => (
                      <div key={k} className="text-[11px] text-slate-700">
                        <span className="font-mono font-semibold text-slate-900">{k}</span>: {lbl}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {!loading && variables.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500">
              Tidak ada variabel yang cocok dengan pencarian.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
