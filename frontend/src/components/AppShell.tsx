"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  ClipboardList,
  Database,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "./AuthProvider";

const PRIMARY_NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/analyze", label: "Tanya Data", icon: Sparkles },
  { href: "/catalog", label: "Variabel", icon: BookOpen },
  { href: "/audit", label: "Riwayat", icon: ClipboardList },
];

const MANAGE_NAV = [{ href: "/admin", label: "Admin", icon: Database }];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, health, backendOnline } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      router.push("/catalog");
      return;
    }
    router.push(`/catalog?q=${encodeURIComponent(trimmed)}`);
  }

  function renderNavItem(item: { href: string; label: string; icon: typeof LayoutDashboard }) {
    const Icon = item.icon;
    const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
    return (
      <div key={item.href} className="relative px-6">
        {/* DashStack left-edge active indicator bar */}
        {active && (
          <span
            aria-hidden
            className="absolute left-0 top-0 bottom-0 w-1.5 rounded-r-[4px] bg-dash-blue"
          />
        )}
        <Link
          href={item.href}
          onClick={() => setMobileOpen(false)}
          className={`flex items-center gap-3.5 h-[48px] px-4 rounded-[6px] text-[14px] font-semibold tracking-[0.2px] transition-colors ${
            active
              ? "bg-dash-blue text-white shadow-dash-sm"
              : "text-dash-ink hover:bg-dash-bg"
          }`}
        >
          <Icon className={`w-[18px] h-[18px] ${active ? "text-white" : "text-dash-ink/80"}`} />
          <span>{item.label}</span>
        </Link>
      </div>
    );
  }

  const initials = user
    ? user.full_name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || "")
        .join("")
    : "OP";

  return (
    <div className="min-h-screen flex bg-dash-bg text-dash-ink">
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-dash-ink/30 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* DashStack Left Sidebar (240px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[240px] shrink-0 bg-white border-r border-dash-border flex flex-col transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-[70px] px-6 flex items-center justify-between">
          <Link href="/" className="text-[20px] font-extrabold tracking-tight leading-none">
            <span className="text-dash-blue">Policy</span>
            <span className="text-dash-ink">Copilot</span>
          </Link>
          <button
            className="lg:hidden text-dash-ink/70 hover:text-dash-ink"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 py-2 space-y-1 overflow-y-auto">
          {PRIMARY_NAV.map(renderNavItem)}

          <div className="my-4 border-t border-dash-border/70" />
          <div className="px-10 pb-1 text-[11px] font-bold uppercase tracking-[0.4px] text-dash-ink/50">
            Kelola
          </div>
          {MANAGE_NAV.map(renderNavItem)}
        </nav>

        {/* Bottom minimal status & auth */}
        <div className="border-t border-dash-border/70 py-4 space-y-1">
          <div className="px-10 pb-2 flex items-center gap-2 text-[12px] font-semibold text-dash-muted">
            <span
              className={`h-2 w-2 rounded-full ${
                backendOnline ? "bg-dash-green" : "bg-dash-red"
              }`}
            />
            <span>
              {backendOnline
                ? `Online · n ≥ ${health?.min_sample_threshold ?? 30}`
                : "Mode Pratinjau"}
            </span>
          </div>

          {user ? (
            <button
              onClick={logout}
              className="w-full px-6"
            >
              <span className="flex items-center gap-3.5 h-[44px] px-4 rounded-[6px] text-[14px] font-semibold text-dash-ink hover:bg-dash-bg transition-colors">
                <LogOut className="w-[18px] h-[18px] text-dash-ink/80" />
                Keluar
              </span>
            </button>
          ) : (
            <div className="px-6">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3.5 h-[44px] px-4 rounded-[6px] text-[14px] font-semibold text-dash-ink hover:bg-dash-bg transition-colors"
              >
                <LogIn className="w-[18px] h-[18px] text-dash-ink/80" />
                Masuk
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* DashStack Top Bar (70px) */}
        <header className="sticky top-0 z-20 h-[70px] bg-white border-b border-dash-border px-5 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              className="lg:hidden p-1.5 rounded-md text-dash-ink hover:bg-dash-bg"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <form onSubmit={handleSearch} className="relative w-full">
              <Search className="w-4 h-4 text-dash-ink/40 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari variabel..."
                className="w-full h-[38px] pl-10 pr-4 rounded-[19px] bg-dash-bg border-[0.6px] border-dash-inputBorder text-[14px] text-dash-ink placeholder:text-dash-ink/45 focus:outline-none focus:border-dash-blue focus:ring-2 focus:ring-dash-blue/15 transition-all"
              />
            </form>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <Link
              href="/audit"
              className="relative p-1.5 text-dash-blue hover:bg-dash-blueTint rounded-full transition-colors"
              title="Riwayat Audit"
            >
              <Bell className="w-5 h-5" />
              <span
                className={`absolute top-1 right-1 h-2 w-2 rounded-full ${
                  backendOnline ? "bg-dash-green" : "bg-dash-amber"
                }`}
              />
            </Link>

            {user ? (
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-dash-lavenderBg text-dash-lavenderIcon font-bold text-sm flex items-center justify-center">
                  {initials}
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="text-[14px] font-bold text-[#404040] max-w-[140px] truncate">
                    {user.full_name}
                  </div>
                  <div className="text-[12px] font-semibold text-[#565656] capitalize">
                    {user.role.replace("_", " ")}
                  </div>
                </div>
              </div>
            ) : (
              <Link
                href="/login"
                className="px-4 py-2 rounded-[8px] bg-dash-blue hover:bg-dash-blueHover text-white text-[13px] font-bold transition-colors"
              >
                Masuk
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 px-5 py-6 lg:px-8 lg:py-7 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
