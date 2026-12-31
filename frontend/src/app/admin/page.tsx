"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { AdminAuditSummary, AuditLogItem, CatalogSummary, DatasetSummary, VariableMeta } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";

type AdminTab = "dataset" | "kamus" | "audit";

const DEFAULT_DATASETS_2024 = [
  { id: "sakernas_202408", label: "Sakernas Agustus 2024", period: "202408", rows: 18752, cols: 289, weight: "WEIGHT" },
  { id: "susenas_ind_202403", label: "Susenas KOR Individu Maret 2024", period: "202403", rows: 30655, cols: 286, weight: "FWT" },
  { id: "susenas_rt_202403", label: "Susenas KOR Rumah Tangga Maret 2024", period: "202403", rows: 8334, cols: 193, weight: "FWT" },
  { id: "susenas_blok43_202403", label: "Susenas BLOK43 Pengeluaran Maret 2024", period: "202403", rows: 8334, cols: 21, weight: "WEIND" },
];

const CURATED_DICTIONARY = [
  { code: "R808", dataset: "susenas_ind", label: "Mengakses internet 3 bulan terakhir", coding: "1=Ya, 5=Tidak", status: "Aktif" },
  { code: "R802", dataset: "susenas_ind", label: "Memiliki/menguasai telepon seluler", coding: "1=Ya, 5=Tidak", status: "Aktif" },
  { code: "R807_X", dataset: "susenas_ind", label: "Tidak menggunakan komputer/laptop/tablet", coding: "NULL=Pakai, X=Tidak", status: "Aktif" },
  { code: "R811_D", dataset: "susenas_ind", label: "Tujuan internet: Media sosial/jejaring sosial", coding: "D=Ya, NULL=Tidak", status: "Aktif" },
  { code: "R20A4", dataset: "sakernas", label: "Menggunakan internet di pekerjaan utama", coding: "3=Ya, 4=Tidak*", status: "Aktif" },
  { code: "R9C3", dataset: "sakernas", label: "Internet untuk penjualan barang/jasa", coding: "1=Ya, 2=Tidak", status: "Aktif" },
  { code: "R9C4", dataset: "sakernas", label: "Internet untuk pembelian barang/jasa", coding: "3=Ya, 4=Tidak*", status: "Aktif" },
  { code: "R9C5", dataset: "sakernas", label: "Internet untuk internet banking", coding: "1=Ya, 2=Tidak", status: "Aktif" },
  { code: "FWT", dataset: "susenas", label: "Faktor penimbang resmi Susenas (Individu & RT)", coding: "Numerik positif", status: "Penimbang" },
  { code: "WEIGHT", dataset: "sakernas", label: "Faktor penimbang resmi Sakernas", coding: "Numerik positif", status: "Penimbang" },
  { code: "R406A–C", dataset: "susenas_ind", label: "Tanggal, bulan, tahun lahir lengkap", coding: "Quasi-identifier", status: "Dilindungi" },
];

const SIMULATED_IMPORT_COLUMNS = [
  { code: "R808", label: "Akses internet 3 bulan terakhir", category: "Aman", note: "Terdeteksi otomatis ke Kesenjangan Digital" },
  { code: "R811_D", label: "Penggunaan media sosial", category: "Aman", note: "Terdeteksi otomatis ke Media & Literasi" },
  { code: "R20A4", label: "Internet di pekerjaan utama", category: "Perlu Cek", note: "Periksa skema kode alternatif (3=Ya, 4=Tidak)" },
  { code: "R406A–C", label: "Tanggal lahir lengkap responden", category: "Diblokir", note: "Quasi-identifier PII — otomatis dikecualikan" },
  { code: "NIK / URUT", label: "Penanda identitas langsung individu", category: "Diblokir", note: "Data pribadi dilarang masuk agregasi publik" },
];

const RBAC_MATRIX = [
  { role: "Admin", dashboard: true, tanya: true, pdf: true, sumberSql: true, kelola: true },
  { role: "Analis Data", dashboard: true, tanya: true, pdf: true, sumberSql: true, kelola: false },
  { role: "Pimpinan", dashboard: true, tanya: true, pdf: true, sumberSql: false, kelola: false },
  { role: "Pengguna", dashboard: true, tanya: true, pdf: true, sumberSql: false, kelola: false },
];

function AdminContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = (searchParams.get("tab") as AdminTab) || "dataset";
  const [activeTab, setActiveTab] = useState<AdminTab>(tabParam);

  const { user, loadingAuth } = useAuth();
  const [summary, setSummary] = useState<AdminAuditSummary | null>(null);
  const [registry, setRegistry] = useState<DatasetSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [catalog, setCatalog] = useState<CatalogSummary | null>(null);
  const [vars, setVars] = useState<VariableMeta[]>([]);
  const [varQuery, setVarQuery] = useState("");
  const [selectedDs, setSelectedDs] = useState("sakernas_202408");
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [minN, setMinN] = useState(30);
  const [warnN, setWarnN] = useState(50);
  const [sdcMsg, setSdcMsg] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"analis_opd" | "pimpinan" | "admin">("analis_opd");
  const [opdName, setOpdName] = useState("Diskominfotik Provinsi Riau");
  const [userMsg, setUserMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(tabParam);
  }, [tabParam]);

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    api.getAdminAuditSummary().then(setSummary).catch(() => null);
    api.getAdminRegistry().then((r) => setRegistry(r.datasets)).catch(() => null);
    api.getAuditLogs({ limit: 25 }).then((r) => setAuditLogs(r.logs)).catch(() => null);
    api.getCatalog().then(setCatalog).catch(() => null);
  }, [user]);

  useEffect(() => {
    if (!user || user.role !== "admin" || activeTab !== "kamus") return;
    api
      .getVariables(selectedDs, { q: varQuery, limit: 40 })
      .then((r) => setVars(r.variables))
      .catch(() => setVars([]));
  }, [user, activeTab, selectedDs, varQuery]);

  const datasetRows = useMemo(() => {
    if (registry.length > 0) return registry;
    return DEFAULT_DATASETS_2024.map((d) => ({
      id: d.id,
      survey_family: d.id.startsWith("sakernas") ? ("sakernas" as const) : ("susenas" as const),
      period: d.period,
      title: d.label,
      unit_of_analysis: d.id.includes("rt") || d.id.includes("blok43") ? "rumah_tangga" : "individu",
      row_count: d.rows,
      column_count: d.cols,
      default_weight: d.weight,
      available_weights: [d.weight],
      description: d.label,
    }));
  }, [registry]);

  if (loadingAuth) {
    return <div className="p-8 text-[14px] text-petuah-muted">Memeriksa sesi...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white rounded-[16px] border border-petuah-border shadow-dash p-8 text-center space-y-4">
        <div className="h-14 w-14 rounded-[16px] bg-petuah-tint text-petuah-navy flex items-center justify-center mx-auto">
          <ShieldCheck className="w-7 h-7" />
        </div>
        <h1 className="text-[20px] font-extrabold text-petuah-navy">Area Khusus Admin</h1>
        <p className="text-[13px] text-petuah-muted">
          Masuk dengan akun Admin untuk mengelola dataset, kamus data, dan audit privasi.
        </p>
        <Link
          href="/login"
          className="inline-flex h-[40px] items-center px-5 rounded-[9px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold"
        >
          Masuk
        </Link>
      </div>
    );
  }

  if (user.role !== "admin") {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white rounded-[16px] border border-red-200 shadow-dash p-7 text-center space-y-2">
        <h1 className="text-[18px] font-extrabold text-petuah-navy">Akses Dibatasi</h1>
        <p className="text-[13px] text-petuah-muted">Halaman ini khusus akun dengan peran Admin.</p>
      </div>
    );
  }

  function switchTab(t: AdminTab) {
    setActiveTab(t);
    router.replace(`/admin?tab=${t}`);
  }

  async function handleUpdateSdc(e: React.FormEvent) {
    e.preventDefault();
    setSdcMsg(null);
    try {
      const res = await api.updateSdcSettings(minN, warnN);
      setSdcMsg(`Disimpan: n ≥ ${res.min_sample_threshold}, peringatan < ${res.low_sample_warning_threshold}`);
    } catch (err) {
      setSdcMsg(err instanceof Error ? err.message : "Gagal menyimpan.");
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setUserMsg(null);
    try {
      const created = await api.createUser({ email, full_name: fullName, password, role, opd_name: opdName });
      setUserMsg(`Akun '${created.email}' berhasil dibuat.`);
      setEmail("");
      setFullName("");
      setPassword("");
    } catch (err) {
      setUserMsg(err instanceof Error ? err.message : "Gagal membuat akun.");
    }
  }

  function exportSafeSummary(ds: DatasetSummary) {
    const csv = `dataset_id,periode,jumlah_baris,jumlah_kolom,penimbang\n${ds.id},${ds.period},${ds.row_count},${ds.column_count},${ds.default_weight}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ds.id}_ringkasan_agregat.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] lg:text-[30px] font-extrabold text-petuah-navy tracking-tight">
            Panel Admin PETUAH
          </h1>
          <p className="text-[13px] font-semibold text-petuah-muted mt-1">
            Manajemen dataset multi-periode, kamus data resmi, kontrol akses, dan audit privasi.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-[10px] bg-white border border-petuah-border shadow-dash-sm">
          {[
            { id: "dataset", label: "Manajemen Data", icon: Database },
            { id: "kamus", label: "Kamus Data", icon: BookOpen },
            { id: "audit", label: "Pengguna & Audit", icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => switchTab(t.id as AdminTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] text-[12.5px] font-bold transition-colors ${
                  active ? "bg-petuah-navy text-white" : "text-petuah-muted hover:text-petuah-navy"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Manajemen Data */}
      {activeTab === "dataset" && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash-sm p-5">
              <div className="text-[12.5px] font-bold text-petuah-muted">Dataset Aktif</div>
              <div className="text-[28px] font-extrabold text-petuah-navy tabular-nums mt-1">
                {catalog?.datasets.length || 7}
              </div>
              <div className="text-[11.5px] font-semibold text-petuah-blue mt-1">
                Sakernas &amp; Susenas terdaftar
              </div>
            </div>
            <div className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash-sm p-5">
              <div className="text-[12.5px] font-bold text-petuah-muted">Periode Survei</div>
              <div className="text-[28px] font-extrabold text-petuah-navy tabular-nums mt-1">2</div>
              <div className="text-[11.5px] font-semibold text-petuah-blue mt-1">
                202403 (Susenas) · 202408 (Sakernas)
              </div>
            </div>
            <div className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash-sm p-5">
              <div className="text-[12.5px] font-bold text-petuah-muted">Kolom Dilindungi</div>
              <div className="text-[28px] font-extrabold text-petuah-navy tabular-nums mt-1">
                {catalog?.privacy_policy.restricted_columns.length || 45}
              </div>
              <div className="text-[11.5px] font-semibold text-amber-700 mt-1">
                Otomatis diblokir dari agregasi publik
              </div>
            </div>
          </div>

          {/* Impor & Pemilahan Otomatis */}
          <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-extrabold text-petuah-navy">
                  Impor &amp; Pemilahan Otomatis (Multi-Periode)
                </h2>
                <p className="text-[12.5px] text-petuah-muted mt-0.5">
                  Mendukung impor mandiri periode baru (mis. 2025) dengan pemilahan kolom aman vs data pribadi secara otomatis.
                </p>
              </div>
              <button
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-2 h-[38px] px-4 rounded-[8px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold shadow-dash-sm"
              >
                <Upload className="w-4 h-4" />
                Tinjau Simulasi Impor 2025
              </button>
            </div>

            <div className="grid md:grid-cols-3 gap-3.5">
              {[
                { step: "1", title: "Unggah Berkas", desc: "Pilih file survei periode baru (DBF/CSV/Parquet) beserta metadata." },
                { step: "2", title: "Pemilahan Otomatis", desc: "Sistem mendeteksi penimbang, indikator digital, dan memblokir PII." },
                { step: "3", title: "Tinjau & Publikasi", desc: "Admin memeriksa kolom perlu cek lalu mengaktifkan periode baru." },
              ].map((s) => (
                <div key={s.step} className="rounded-[12px] bg-petuah-tint/60 border border-petuah-border/70 p-4 space-y-1.5">
                  <span className="inline-flex h-6 w-6 rounded-full bg-petuah-navy text-white text-[11.5px] font-extrabold items-center justify-center">
                    {s.step}
                  </span>
                  <div className="text-[13.5px] font-bold text-petuah-navy">{s.title}</div>
                  <p className="text-[12px] text-petuah-muted leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Registered Datasets Table */}
          <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash overflow-hidden">
            <div className="px-6 py-4 border-b border-petuah-border/70">
              <h2 className="text-[16px] font-bold text-petuah-navy">Dataset Terdaftar (2024)</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left">
                <thead>
                  <tr className="bg-petuah-head text-petuah-navy border-b border-petuah-border/70">
                    <th className="py-3 px-5 text-[12.5px] font-bold">Dataset</th>
                    <th className="py-3 px-5 text-[12.5px] font-bold">Periode</th>
                    <th className="py-3 px-5 text-[12.5px] font-bold text-right">Baris</th>
                    <th className="py-3 px-5 text-[12.5px] font-bold text-right">Kolom</th>
                    <th className="py-3 px-5 text-[12.5px] font-bold">Penimbang</th>
                    <th className="py-3 px-5 text-[12.5px] font-bold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-petuah-border/50 text-[13px]">
                  {datasetRows.map((ds) => (
                    <tr key={ds.id} className="hover:bg-petuah-tint/35">
                      <td className="py-3.5 px-5">
                        <div className="font-mono font-bold text-petuah-blue text-[12.5px]">{ds.id}</div>
                        <div className="text-[12px] text-petuah-muted">{ds.title}</div>
                      </td>
                      <td className="py-3.5 px-5 font-mono font-semibold text-petuah-ink">{ds.period}</td>
                      <td className="py-3.5 px-5 text-right tabular-nums font-bold text-petuah-navy">
                        {ds.row_count.toLocaleString("id-ID")}
                      </td>
                      <td className="py-3.5 px-5 text-right tabular-nums font-semibold text-petuah-ink">
                        {ds.column_count}
                      </td>
                      <td className="py-3.5 px-5 font-mono font-bold text-petuah-navy">{ds.default_weight}</td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => exportSafeSummary(ds)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] border border-petuah-border text-[11.5px] font-bold text-petuah-navy hover:bg-petuah-tint"
                          >
                            <Download className="w-3.5 h-3.5 text-petuah-blue" /> Ekspor
                          </button>
                          <button
                            onClick={() => {
                              setSelectedDs(ds.id);
                              switchTab("kamus");
                            }}
                            className="px-2.5 py-1.5 rounded-[7px] bg-petuah-tint text-[11.5px] font-bold text-petuah-blue hover:bg-petuah-blue hover:text-white transition-colors"
                          >
                            Kamus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* SDC Guardrail Threshold */}
          <form onSubmit={handleUpdateSdc} className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-6 space-y-4 max-w-xl">
            <h2 className="text-[16px] font-bold text-petuah-navy">Batas Privasi Sampel Minimum (SDC)</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-bold text-petuah-muted mb-1">Min. Sampel (n)</label>
                <input
                  type="number"
                  min={10}
                  max={500}
                  value={minN}
                  onChange={(e) => setMinN(Number(e.target.value))}
                  className="w-full h-[40px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg font-mono text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-bold text-petuah-muted mb-1">Batas Peringatan</label>
                <input
                  type="number"
                  min={20}
                  max={1000}
                  value={warnN}
                  onChange={(e) => setWarnN(Number(e.target.value))}
                  className="w-full h-[40px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg font-mono text-[13px]"
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="h-[38px] px-5 rounded-[8px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold"
              >
                Simpan Aturan
              </button>
              {sdcMsg && <span className="text-[12px] font-semibold text-emerald-700">{sdcMsg}</span>}
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: Kamus Data */}
      {activeTab === "kamus" && (
        <div className="space-y-6">
          <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash overflow-hidden">
            <div className="px-6 py-4 border-b border-petuah-border/70 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-bold text-petuah-navy">Referensi Kode Resmi Utama</h2>
                <p className="text-[12px] text-petuah-muted">
                  Tanda (*) menandakan pengkodean bergantian BPS (3=Ya, 4=Tidak).
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11.5px] font-bold text-amber-800">
                <Lock className="w-3.5 h-3.5" /> Khusus Admin &amp; Analis Data
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-[13px]">
                <thead>
                  <tr className="bg-petuah-head text-petuah-navy border-b border-petuah-border/70">
                    <th className="py-3 px-5 font-bold">Kode</th>
                    <th className="py-3 px-5 font-bold">Dataset</th>
                    <th className="py-3 px-5 font-bold">Definisi Resmi</th>
                    <th className="py-3 px-5 font-bold">Nilai Kode</th>
                    <th className="py-3 px-5 font-bold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-petuah-border/50">
                  {CURATED_DICTIONARY.map((d) => (
                    <tr key={d.code} className="hover:bg-petuah-tint/35">
                      <td className="py-3 px-5 font-mono font-bold text-petuah-blue">{d.code}</td>
                      <td className="py-3 px-5 font-mono text-[12px] text-petuah-muted">{d.dataset}</td>
                      <td className="py-3 px-5 font-semibold text-petuah-ink">{d.label}</td>
                      <td className="py-3 px-5 font-mono text-[12px] text-petuah-navy">{d.coding}</td>
                      <td className="py-3 px-5 text-center">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            d.status === "Dilindungi"
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : d.status === "Penimbang"
                                ? "bg-petuah-tint text-petuah-navy border border-petuah-border"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          {d.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {vars.length > 0 && (
            <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={selectedDs}
                  onChange={(e) => setSelectedDs(e.target.value)}
                  className="h-[38px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[12.5px] font-bold"
                >
                  {DEFAULT_DATASETS_2024.map((d) => (
                    <option key={d.id} value={d.id}>{d.id}</option>
                  ))}
                </select>
                <input
                  value={varQuery}
                  onChange={(e) => setVarQuery(e.target.value)}
                  placeholder="Cari variabel di katalog backend..."
                  className="flex-1 min-w-[200px] h-[38px] px-3.5 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[13px]"
                />
              </div>
              <div className="divide-y divide-petuah-border/50 max-h-[340px] overflow-y-auto">
                {vars.map((v) => (
                  <div key={v.name} className="py-2.5 flex items-center justify-between gap-3 text-[12.5px]">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono font-bold text-petuah-blue shrink-0">{v.name}</span>
                      <span className="text-petuah-ink truncate">{v.label}</span>
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-petuah-head text-petuah-muted shrink-0">
                      {v.role}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: Pengguna & Audit */}
      {activeTab === "audit" && (
        <div className="space-y-6">
          {summary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: "Total Kueri", val: summary.total_queries },
                { label: "Terverifikasi", val: summary.verified_count },
                { label: "Disupresi SDC", val: summary.partial_suppressed_count },
                { label: "Ditolak Guardrail", val: summary.rejected_guardrail_count },
              ].map((k) => (
                <div key={k.label} className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash-sm p-5">
                  <div className="text-[12px] font-bold text-petuah-muted">{k.label}</div>
                  <div className="text-[26px] font-extrabold text-petuah-navy tabular-nums mt-1">{k.val}</div>
                </div>
              ))}
            </div>
          )}

          {/* RBAC Matrix — ALL 4 roles include Unduh PDF! */}
          <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash overflow-hidden">
            <div className="px-6 py-4 border-b border-petuah-border/70">
              <h2 className="text-[16px] font-bold text-petuah-navy">Matriks Hak Akses (RBAC)</h2>
              <p className="text-[12px] text-petuah-muted">
                Seluruh peran termasuk Pengguna memiliki hak akses penuh untuk Unduh PDF.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-center text-[13px]">
                <thead>
                  <tr className="bg-petuah-head text-petuah-navy border-b border-petuah-border/70">
                    <th className="py-3 px-5 text-left font-bold">Peran</th>
                    <th className="py-3 px-4 font-bold">Dashboard &amp; Tema</th>
                    <th className="py-3 px-4 font-bold">Tanya Data</th>
                    <th className="py-3 px-4 font-bold">Unduh PDF</th>
                    <th className="py-3 px-4 font-bold">Sumber / SQL</th>
                    <th className="py-3 px-4 font-bold">Kelola Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-petuah-border/50">
                  {RBAC_MATRIX.map((r) => (
                    <tr key={r.role}>
                      <td className="py-3 px-5 text-left font-bold text-petuah-navy">{r.role}</td>
                      {[r.dashboard, r.tanya, r.pdf, r.sumberSql, r.kelola].map((ok, i) => (
                        <td key={i} className="py-3 px-4">
                          {ok ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                          ) : (
                            <span className="text-petuah-muted font-bold">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid lg:grid-cols-[1.25fr_0.95fr] gap-6">
            {/* Audit Log */}
            <section className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash overflow-hidden">
              <div className="px-6 py-4 border-b border-petuah-border/70">
                <h2 className="text-[16px] font-bold text-petuah-navy">Log Audit Query &amp; Privasi</h2>
              </div>
              <div className="divide-y divide-petuah-border/50">
                {(auditLogs.length > 0
                  ? auditLogs.slice(0, 6).map((l) => ({
                      id: l.response_id,
                      q: l.question,
                      ok: l.status === "verified",
                      badge: l.status === "verified" ? "Terverifikasi" : "Ditolak (n < 30)",
                    }))
                  : [
                      { id: "aud-1", q: "Bandingkan akses internet Pekanbaru dan Inhil", ok: true, badge: "Terverifikasi" },
                      { id: "aud-2", q: "Sebaran pinjaman online per kecamatan", ok: false, badge: "Ditolak (n < 30)" },
                    ]
                ).map((item) => (
                  <div key={item.id} className="px-6 py-3.5 flex items-center justify-between gap-3 text-[13px]">
                    <span className="font-semibold text-petuah-ink truncate">{item.q}</span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                        item.ok
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-red-50 text-red-700 border border-red-200"
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Create User Form */}
            <form
              onSubmit={handleCreateUser}
              className="bg-white rounded-[14px] border border-petuah-border/70 shadow-dash p-6 space-y-3"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-petuah-blue" />
                <h2 className="text-[16px] font-bold text-petuah-navy">Tambah Akun</h2>
              </div>
              <input
                required
                placeholder="Nama lengkap"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-[38px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[13px]"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-[38px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[13px]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  type="password"
                  minLength={8}
                  placeholder="Kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-[38px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[13px]"
                />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as "analis_opd" | "pimpinan" | "admin")}
                  className="h-[38px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[13px] font-bold"
                >
                  <option value="analis_opd">Analis Data</option>
                  <option value="pimpinan">Pimpinan</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <input
                required
                placeholder="Instansi / OPD"
                value={opdName}
                onChange={(e) => setOpdName(e.target.value)}
                className="w-full h-[38px] px-3 rounded-[8px] border border-petuah-inputBorder bg-petuah-bg text-[13px]"
              />
              <button
                type="submit"
                className="h-[38px] px-5 rounded-[8px] bg-petuah-blue hover:bg-petuah-blueHover text-white text-[13px] font-bold"
              >
                Buat Akun
              </button>
              {userMsg && <div className="text-[12px] font-semibold text-emerald-700">{userMsg}</div>}
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tinjau Kolom Impor */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-petuah-navy/40" onClick={() => setImportModalOpen(false)} />
          <div className="relative z-10 w-full max-w-[680px] bg-white rounded-[16px] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-petuah-border flex items-center justify-between">
              <div>
                <h3 className="text-[17px] font-extrabold text-petuah-navy">
                  Tinjau Hasil Pemilahan Kolom (Simulasi 2025)
                </h3>
                <p className="text-[12px] text-petuah-muted">
                  Contoh pemilahan otomatis sebelum mengaktifkan periode survei baru.
                </p>
              </div>
              <button
                onClick={() => setImportModalOpen(false)}
                className="p-1.5 rounded-lg text-petuah-muted hover:bg-petuah-bg"
                aria-label="Tutup modal impor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 divide-y divide-petuah-border/60 max-h-[60vh] overflow-y-auto">
              {SIMULATED_IMPORT_COLUMNS.map((c) => (
                <div key={c.code} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12.5px] font-bold text-petuah-navy">{c.code}</span>
                      <span className="text-[13px] font-bold text-petuah-ink">{c.label}</span>
                    </div>
                    <p className="text-[12px] text-petuah-muted mt-0.5">{c.note}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                      c.category === "Aman"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : c.category === "Perlu Cek"
                          ? "bg-amber-50 text-amber-800 border border-amber-200"
                          : "bg-red-50 text-red-700 border border-red-200"
                    }`}
                  >
                    {c.category === "Aman" ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : c.category === "Perlu Cek" ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    )}
                    {c.category}
                  </span>
                </div>
              ))}
            </div>
            <div className="px-6 py-4 border-t border-petuah-border bg-petuah-bg flex items-center justify-end gap-2.5">
              <button
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-[8px] border border-petuah-border bg-white text-[13px] font-bold text-petuah-navy"
              >
                Tutup
              </button>
              <button
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-[8px] bg-petuah-navy text-white text-[13px] font-bold"
              >
                Mengerti (Simulasi)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="p-8 text-[14px] text-petuah-muted">Memuat panel admin...</div>}>
      <AdminContent />
    </Suspense>
  );
}
