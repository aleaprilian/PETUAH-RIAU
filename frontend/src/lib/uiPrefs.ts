import type { UserRole } from "./types";

export type DefaultDashboardView = "peta" | "tabel" | "grafik";

const VIEW_PREF_KEY = "petuah_default_dashboard_view";

export function getDefaultDashboardView(): DefaultDashboardView {
  if (typeof window === "undefined") return "peta";
  const val = window.localStorage.getItem(VIEW_PREF_KEY);
  if (val === "peta" || val === "tabel" || val === "grafik") return val;
  return "peta";
}

export function setDefaultDashboardView(view: DefaultDashboardView) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VIEW_PREF_KEY, view);
}

export function formatRoleLabel(role?: UserRole | null): string {
  if (role === "admin") return "Admin";
  if (role === "analis_opd") return "Analis Data";
  if (role === "pimpinan") return "Pimpinan";
  return "Pengguna";
}

export function isAnalystOrAdmin(role?: UserRole | null): boolean {
  return role === "admin" || role === "analis_opd";
}
