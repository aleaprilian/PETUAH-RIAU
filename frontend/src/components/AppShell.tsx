"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Database,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "./AuthProvider";

const NAV_ITEMS = [
  { href: "/", label: "Analitik & Copilot", icon: BarChart3 },
  { href: "/catalog", label: "Katalog Variabel", icon: BookOpen },
  { href: "/audit", label: "Audit Trail SPBE", icon: ClipboardList },
  { href: "/admin", label: "Admin & Registry", icon: Database },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout, health, backendOnline } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-civic-700 text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 leading-tight">
                PolicyCopilot Riau
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Satu Data · Diskominfotik
              </div>
            </div>
          </Link>
          <button
            className="lg:hidden text-slate-500 hover:text-slate-900"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-civic-50 text-civic-800 border border-civic-100"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? "text-civic-700" : "text-slate-400"}`} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* System Status */}
        <div className="px-4 py-3 mx-3 mb-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-medium">API Backend</span>
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${
                backendOnline ? "text-emerald-700" : "text-rose-600"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              {backendOnline ? "Online" : "Offline"}
            </span>
          </div>
          {health && (
            <>
              <div className="flex items-center justify-between text-slate-600">
                <span>OLAP</span>
                <span className="font-mono text-[11px]">
                  {health.olap_duckdb_ready ? "DuckDB Ready" : "Missing"}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>OLTP / RAG</span>
                <span className="font-mono text-[11px]">
                  {health.oltp_backend === "postgres_pgvector" ? "pgvector" : "SQLite"}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>SDC Threshold</span>
                <span className="font-mono text-[11px]">n ≥ {health.min_sample_threshold}</span>
              </div>
            </>
          )}
        </div>

        {/* Auth footer */}
        <div className="p-3 border-t border-slate-200">
          {user ? (
            <div className="space-y-2">
              <div className="px-2">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {user.full_name}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{user.opd_name}</div>
                <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded bg-civic-50 text-civic-700 border border-civic-100">
                  {user.role}
                </span>
              </div>
              <button
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" /> Keluar
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-civic-700 hover:bg-civic-800 rounded-lg transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" /> Masuk Akun OPD
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 bg-white/90 backdrop-blur border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 hidden sm:block">
              Sakernas Agustus 2024 &amp; Susenas Maret 2024 ·{" "}
              <span className="font-semibold text-slate-700">Provinsi Riau (12 Kab/Kota)</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              Zero Raw Data to LLM
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
