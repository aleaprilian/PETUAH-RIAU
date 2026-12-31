"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Briefcase,
  Database,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  ShieldCheck,
  UserCircle2,
  Wifi,
  X,
} from "lucide-react";
import { Suspense, useState } from "react";
import { useAuth } from "./AuthProvider";
import { PetuahLogo } from "./PetuahLogo";
import { formatRoleLabel } from "@/lib/uiPrefs";

const PRIMARY_NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tanya-data", label: "Tanya Data", icon: MessageSquare },
  { href: "/ekonomi-digital", label: "Ekonomi Digital", icon: Briefcase },
  { href: "/kesenjangan-digital", label: "Kesenjangan Digital", icon: Wifi },
  { href: "/media-literasi", label: "Media & Literasi", icon: Globe },
];

const ADMIN_NAV = [
  { href: "/admin?tab=dataset", label: "Manajemen Data", tab: "dataset", icon: Database },
  { href: "/admin?tab=kamus", label: "Kamus Data", tab: "kamus", icon: BookOpen },
  { href: "/admin?tab=audit", label: "Pengguna & Audit", tab: "audit", icon: ShieldCheck },
];

function AdminNavSection({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") || "dataset";
  return (
    <>
      <div className="mx-5 my-4 border-t border-petuah-border/70" />
      <div className="px-7 pb-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.7px] text-petuah-muted">
        Admin
      </div>
      {ADMIN_NAV.map((item) => {
        const Icon = item.icon;
        const active = pathname === "/admin" && activeTab === item.tab;
        return (
          <div key={item.href} className="relative px-4">
            <Link
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center gap-3 h-[42px] px-3.5 rounded-[8px] text-[13.5px] font-bold transition-colors ${
                active
                  ? "bg-petuah-navy text-white"
                  : "text-petuah-ink/85 hover:bg-petuah-tint hover:text-petuah-navy"
              }`}
            >
              <Icon className={`w-[17px] h-[17px] shrink-0 ${active ? "text-white" : "text-petuah-navy/70"}`} />
              <span className="truncate">{item.label}</span>
            </Link>
          </div>
        );
      })}
    </>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Standalone full-bleed layout on Login page
  if (pathname === "/login") {
    return <>{children}</>;
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      router.push("/tanya-data");
      return;
    }
    router.push(`/tanya-data?q=${encodeURIComponent(trimmed)}`);
  }

  function renderNavItem(item: { href: string; label: string; icon: typeof LayoutDashboard }) {
    const Icon = item.icon;
    const isAdminLink = item.href.startsWith("/admin");
    const active =
      item.href === "/"
        ? pathname === "/"
        : isAdminLink
          ? false
          : pathname.startsWith(item.href) || (item.href === "/tanya-data" && pathname.startsWith("/analyze"));

    return (
      <div key={item.href} className="relative px-4">
        {active && (
          <span
            aria-hidden
            className="absolute left-0 top-1 bottom-1 w-1 rounded-r-[4px] bg-petuah-cyan"
          />
        )}
        <Link
          href={item.href}
          onClick={() => setMobileOpen(false)}
          className={`flex items-center gap-3 h-[44px] px-3.5 rounded-[8px] text-[13.5px] font-bold transition-colors ${
            active
              ? "bg-petuah-blue text-white shadow-dash-sm"
              : "text-petuah-ink/85 hover:bg-petuah-tint hover:text-petuah-navy"
          }`}
        >
          <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? "text-white" : "text-petuah-navy/70"}`} />
          <span className="truncate">{item.label}</span>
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
    : "PT";

  const isAdmin = user?.role === "admin";

  return (
    <div className="min-h-screen flex bg-petuah-bg text-petuah-ink">
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 bg-petuah-navy/30 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar (240px) */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-[240px] shrink-0 bg-white border-r border-petuah-border/80 flex flex-col transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="h-[72px] px-5 flex items-center justify-between border-b border-petuah-border/50">
          <Link href="/" onClick={() => setMobileOpen(false)}>
            <PetuahLogo markSize={36} />
          </Link>
          <button
            className="lg:hidden text-petuah-muted hover:text-petuah-navy"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
          {PRIMARY_NAV.map(renderNavItem)}

          {/* Auto-visible exclusively for admin role */}
          {isAdmin && (
            <Suspense fallback={null}>
              <AdminNavSection pathname={pathname} onNavigate={() => setMobileOpen(false)} />
            </Suspense>
          )}
        </nav>

        {/* Footer: Profil + Keluar/Masuk */}
        <div className="border-t border-petuah-border/60 py-3 space-y-1">
          <div className="px-4">
            <Link
              href="/profil"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 h-[42px] px-3.5 rounded-[8px] text-[13.5px] font-bold transition-colors ${
                pathname === "/profil"
                  ? "bg-petuah-blue text-white"
                  : "text-petuah-ink/85 hover:bg-petuah-tint hover:text-petuah-navy"
              }`}
            >
              <UserCircle2 className={`w-[18px] h-[18px] ${pathname === "/profil" ? "text-white" : "text-petuah-navy/70"}`} />
              <span>Profil Akun</span>
            </Link>
          </div>
          {user ? (
            <button onClick={logout} className="w-full px-4">
              <span className="flex items-center gap-3 h-[42px] px-3.5 rounded-[8px] text-[13.5px] font-bold text-petuah-muted hover:bg-red-50 hover:text-red-700 transition-colors">
                <LogOut className="w-[18px] h-[18px]" />
                <span>Keluar</span>
              </span>
            </button>
          ) : (
            <div className="px-4">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 h-[42px] px-3.5 rounded-[8px] text-[13.5px] font-bold text-petuah-blue hover:bg-petuah-tint transition-colors"
              >
                <LogIn className="w-[18px] h-[18px]" />
                <span>Masuk</span>
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (zero notification bell, zero status clutter) */}
        <header className="no-print sticky top-0 z-20 h-[72px] bg-white border-b border-petuah-border/80 px-5 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              className="lg:hidden p-1.5 rounded-md text-petuah-navy hover:bg-petuah-bg"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <form onSubmit={handleSearch} className="relative w-full">
              <Search className="w-4 h-4 text-petuah-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari indikator atau wilayah Riau..."
                className="w-full h-[38px] pl-10 pr-4 rounded-[19px] bg-petuah-bg border border-petuah-inputBorder text-[13.5px] text-petuah-ink placeholder:text-petuah-muted/80 focus:outline-none focus:border-petuah-blue focus:ring-2 focus:ring-petuah-blue/15 transition-all"
              />
            </form>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <Link
                href="/profil"
                className="flex items-center gap-2.5 py-1.5 pl-1.5 pr-3 rounded-full hover:bg-petuah-tint transition-colors"
              >
                <div className="h-9 w-9 rounded-full bg-petuah-navy text-white font-extrabold text-[12.5px] flex items-center justify-center">
                  {initials}
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="text-[13px] font-bold text-petuah-navy max-w-[140px] truncate">
                    {user.full_name}
                  </div>
                  <div className="text-[11px] font-semibold text-petuah-muted">
                    {formatRoleLabel(user.role)}
                  </div>
                </div>
              </Link>
            ) : (
              <Link
                href="/login"
                className="px-4 py-2 rounded-[8px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold transition-colors"
              >
                Masuk
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 px-5 py-6 lg:px-8 lg:py-7 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
