"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Download, KeyRound, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PdfPreviewModal, type PdfReportPayload } from "@/components/PdfPreviewModal";
import {
  formatRoleLabel,
  getDefaultDashboardView,
  setDefaultDashboardView,
  type DefaultDashboardView,
} from "@/lib/uiPrefs";
import {
  INDICATORS,
  RIAU_TOTAL_2024,
  fmtInt,
  fmtPct,
  getSortedByIndicator,
  getStatCount,
  getStatPct,
} from "@/lib/riauStats";

export default function ProfilPage() {
  const { user } = useAuth();
  const [defaultView, setDefaultView] = useState<DefaultDashboardView>("peta");
  const [savedPref, setSavedPref] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);

  useEffect(() => {
    setDefaultView(getDefaultDashboardView());
  }, []);

  function handleSaveView(view: DefaultDashboardView) {
    setDefaultView(view);
    setDefaultDashboardView(view);
    setSavedPref(true);
    setTimeout(() => setSavedPref(false), 1800);
  }

  function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg("Permintaan ubah kata sandi disiapkan (hubungkan endpoint auth password pada backend untuk produksi).");
  }

  const displayName = user?.full_name || "Pengguna Publik";
  const displayEmail = user?.email || "publik@riau.go.id";
  const displayOpd = user?.opd_name || "Provinsi Riau";
  const initials = displayName
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  const sampleReport: PdfReportPayload = {
    title: "Ringkasan Statistik Digital Provinsi Riau",
    subtitle: "Laporan ringkas yang dapat diunduh seluruh peran akun PETUAH.",
    period: "2024",
    kpis: (["internet", "pekerjaDigital", "medsos", "hp"] as const).map((k) => ({
      label: INDICATORS[k].shortLabel,
      value: fmtPct(getStatPct(RIAU_TOTAL_2024, k)),
      note: `${fmtInt(getStatCount(RIAU_TOTAL_2024, k))} ${INDICATORS[k].unitLabel}`,
    })),
    table: {
      title: "Top 6 Kabupaten/Kota — Akses Internet 2024",
      headers: ["Wilayah", "Akses Internet", "Estimasi (jiwa)"],
      rows: getSortedByIndicator("internet")
        .slice(0, 6)
        .map((r) => [r.nama, fmtPct(r.pct), fmtInt(r.count)]),
    },
  };

  return (
    <div className="space-y-6 max-w-[920px]">
      <div>
        <h1 className="text-[26px] lg:text-[30px] font-extrabold text-petuah-navy tracking-tight">
          Profil Akun
        </h1>
        <p className="text-[13px] font-semibold text-petuah-muted mt-1">
          Kelola preferensi tampilan dashboard dan informasi akun Anda.
        </p>
      </div>

      {/* Account Header Card */}
      <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-petuah-navy text-white text-[22px] font-extrabold flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[19px] font-extrabold text-petuah-navy">{displayName}</h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-petuah-tint text-petuah-blue text-[11.5px] font-extrabold border border-petuah-border">
                <ShieldCheck className="w-3.5 h-3.5" />
                {formatRoleLabel(user?.role)}
              </span>
            </div>
            <div className="text-[13px] font-semibold text-petuah-muted">
              {displayEmail} · {displayOpd}
            </div>
          </div>
        </div>

        <button
          onClick={() => setPdfOpen(true)}
          className="inline-flex items-center gap-2 h-[38px] px-4 rounded-[8px] border border-petuah-border bg-white text-[13px] font-bold text-petuah-navy hover:bg-petuah-tint"
        >
          <Download className="w-4 h-4 text-petuah-blue" />
          Unduh Laporan PDF
        </button>
      </section>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Default View Preference */}
        <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-6 space-y-4">
          <div>
            <h3 className="text-[16px] font-bold text-petuah-navy">Tampilan Default Dashboard</h3>
            <p className="text-[12.5px] text-petuah-muted mt-1">
              Pilih mode tampilan yang pertama kali dibuka pada halaman Dashboard.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {(["peta", "tabel", "grafik"] as DefaultDashboardView[]).map((v) => {
              const active = defaultView === v;
              return (
                <button
                  key={v}
                  onClick={() => handleSaveView(v)}
                  className={`h-[44px] rounded-[9px] text-[13px] font-bold capitalize border transition-colors ${
                    active
                      ? "bg-petuah-blue text-white border-petuah-blue shadow-dash-sm"
                      : "bg-petuah-bg text-petuah-navy border-petuah-border hover:bg-petuah-tint"
                  }`}
                >
                  {v}
                </button>
              );
            })}
          </div>
          {savedPref && (
            <div className="inline-flex items-center gap-1.5 text-[12px] font-bold text-emerald-700">
              <Check className="w-4 h-4" /> Preferensi tersimpan di browser ini.
            </div>
          )}
          <div className="pt-2 border-t border-petuah-border/60 text-[12px] text-petuah-muted">
            Hak akses <strong>Unduh PDF</strong> aktif untuk seluruh peran akun (Admin, Analis Data,
            Pimpinan, dan Pengguna).
          </div>
        </section>

        {/* Change Password */}
        <form
          onSubmit={handlePasswordSubmit}
          className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-6 space-y-3.5"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-petuah-blue" />
            <h3 className="text-[16px] font-bold text-petuah-navy">Ubah Kata Sandi</h3>
          </div>
          {user ? (
            <>
              <input
                type="password"
                placeholder="Kata sandi saat ini"
                required
                className="w-full h-[40px] px-3.5 rounded-[9px] bg-petuah-bg border border-petuah-inputBorder text-[13px]"
              />
              <input
                type="password"
                placeholder="Kata sandi baru (minimal 8 karakter)"
                minLength={8}
                required
                className="w-full h-[40px] px-3.5 rounded-[9px] bg-petuah-bg border border-petuah-inputBorder text-[13px]"
              />
              <button
                type="submit"
                className="h-[40px] px-5 rounded-[9px] bg-petuah-navy hover:bg-petuah-blue text-white text-[13px] font-bold transition-colors"
              >
                Simpan Kata Sandi
              </button>
              {pwMsg && <p className="text-[12px] font-semibold text-petuah-blue">{pwMsg}</p>}
            </>
          ) : (
            <div className="space-y-3 pt-1">
              <p className="text-[13px] text-petuah-muted">
                Masuk dengan akun terdaftar untuk mengelola kata sandi dan hak akses Anda.
              </p>
              <Link
                href="/login"
                className="inline-flex h-[40px] items-center px-5 rounded-[9px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold"
              >
                Masuk ke Akun
              </Link>
            </div>
          )}
        </form>
      </div>

      <PdfPreviewModal open={pdfOpen} report={sampleReport} onClose={() => setPdfOpen(false)} />
    </div>
  );
}
