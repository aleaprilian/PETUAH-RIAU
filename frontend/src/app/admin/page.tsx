"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Database, ShieldCheck, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import type { AdminAuditSummary, DatasetSummary } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";

export default function AdminPage() {
  const { user, loadingAuth } = useAuth();
  const [summary, setSummary] = useState<AdminAuditSummary | null>(null);
  const [registry, setRegistry] = useState<DatasetSummary[]>([]);
  const [minN, setMinN] = useState(30);
  const [warnN, setWarnN] = useState(50);
  const [sdcMsg, setSdcMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"analis_opd" | "pimpinan" | "admin">("analis_opd");
  const [opdName, setOpdName] = useState("Bappeda Provinsi Riau");
  const [userMsg, setUserMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    Promise.all([api.getAdminAuditSummary(), api.getAdminRegistry()])
      .then(([s, r]) => {
        setSummary(s);
        setRegistry(r.datasets);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat data admin"));
  }, [user]);

  if (loadingAuth) {
    return <div className="p-8 text-[14px] text-dash-muted">Memeriksa sesi...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white rounded-[14px] shadow-dash p-8 text-center space-y-4">
        <div className="h-14 w-14 rounded-[20px] bg-dash-blueTint text-dash-blue flex items-center justify-center mx-auto">
          <ShieldCheck className="w-7 h-7" />
        </div>
        <h1 className="text-[20px] font-bold text-dash-ink">Khusus Administrator</h1>
        <p className="text-[13px] text-dash-muted">Masuk untuk mengelola dataset &amp; akun OPD.</p>
        <Link
          href="/login"
          className="inline-flex px-5 py-2.5 rounded-[8px] bg-dash-blue hover:bg-dash-blueHover text-white text-[13px] font-bold"
        >
          Masuk
        </Link>
      </div>
    );
  }

  if (user.role !== "admin") {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white rounded-[14px] shadow-dash p-6 text-center space-y-2 border-t-4 border-dash-red">
        <h1 className="text-[18px] font-bold text-dash-ink">Akses Dibatasi</h1>
        <p className="text-[13px] text-dash-muted">Peran Anda: {user.role}</p>
      </div>
    );
  }

  async function handleUpdateSdc(e: React.FormEvent) {
    e.preventDefault();
    setSdcMsg(null);
    try {
      const res = await api.updateSdcSettings(minN, warnN);
      setSdcMsg(`Disimpan: n ≥ ${res.min_sample_threshold}, peringatan < ${res.low_sample_warning_threshold}`);
    } catch (err) {
      setSdcMsg(err instanceof Error ? err.message : "Gagal menyimpan");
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
      setUserMsg(err instanceof Error ? err.message : "Gagal membuat akun");
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-[28px] lg:text-[32px] font-bold text-dash-ink tracking-[-0.11px]">
        Admin
      </h1>

      {error && (
        <div className="p-4 rounded-[12px] bg-dash-coralBg text-[13px] font-semibold text-rose-900">
          {error}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[
            { label: "Total Kueri", val: summary.total_queries },
            { label: "Valid", val: summary.verified_count },
            { label: "Disupresi", val: summary.partial_suppressed_count },
            { label: "Diblokir", val: summary.rejected_guardrail_count },
            { label: "Latensi (ms)", val: summary.avg_execution_ms },
            { label: "👍 / 👎", val: `${summary.thumbs_up} / ${summary.thumbs_down}` },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-[14px] shadow-dash-sm p-5">
              <div className="text-[12px] font-semibold text-dash-muted">{k.label}</div>
              <div className="text-[22px] font-bold tabular-nums text-dash-ink mt-1">{k.val}</div>
            </div>
          ))}
        </div>
      )}

      <section className="bg-white rounded-[14px] shadow-dash p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-dash-blue" />
          <h2 className="text-[18px] font-bold text-dash-ink">Dataset ({registry.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left">
            <thead>
              <tr className="bg-dash-tablehead text-dash-ink">
                <th className="py-3 px-4 text-[13px] font-bold rounded-l-[12px]">ID</th>
                <th className="py-3 px-4 text-[13px] font-bold">Periode</th>
                <th className="py-3 px-4 text-[13px] font-bold text-right">Baris</th>
                <th className="py-3 px-4 text-[13px] font-bold text-right">Kolom</th>
                <th className="py-3 px-4 text-[13px] font-bold rounded-r-[12px]">Penimbang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dash-border/60 text-[13px]">
              {registry.map((ds) => (
                <tr key={ds.id} className="hover:bg-dash-bg/50">
                  <td className="py-3.5 px-4 font-mono font-bold text-dash-blue">{ds.id}</td>
                  <td className="py-3.5 px-4 font-mono text-dash-ink/80">{ds.period}</td>
                  <td className="py-3.5 px-4 tabular-nums text-right">{ds.row_count.toLocaleString("id-ID")}</td>
                  <td className="py-3.5 px-4 tabular-nums text-right">{ds.column_count}</td>
                  <td className="py-3.5 px-4 font-mono">{ds.default_weight}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={handleUpdateSdc} className="bg-white rounded-[14px] shadow-dash p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-dash-blue" />
            <h2 className="text-[18px] font-bold text-dash-ink">Batas Privasi (SDC)</h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-bold text-dash-muted mb-1">Min Sampel</label>
              <input
                type="number"
                min={10}
                max={500}
                value={minN}
                onChange={(e) => setMinN(Number(e.target.value))}
                className="w-full h-[40px] px-3 text-[13px] font-mono bg-dash-bg border border-dash-inputBorder rounded-[8px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-bold text-dash-muted mb-1">Batas Terbatas</label>
              <input
                type="number"
                min={20}
                max={1000}
                value={warnN}
                onChange={(e) => setWarnN(Number(e.target.value))}
                className="w-full h-[40px] px-3 text-[13px] font-mono bg-dash-bg border border-dash-inputBorder rounded-[8px]"
              />
            </div>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-[8px] bg-dash-blue hover:bg-dash-blueHover text-white text-[13px] font-bold">
            Simpan
          </button>
          {sdcMsg && <div className="text-[12px] font-semibold text-dash-green">{sdcMsg}</div>}
        </form>

        <form onSubmit={handleCreateUser} className="bg-white rounded-[14px] shadow-dash p-6 space-y-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-dash-blue" />
            <h2 className="text-[18px] font-bold text-dash-ink">Tambah Akun</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              required
              type="text"
              placeholder="Nama lengkap"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-[40px] px-3 text-[13px] bg-dash-bg border border-dash-inputBorder rounded-[8px]"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-[40px] px-3 text-[13px] bg-dash-bg border border-dash-inputBorder rounded-[8px]"
            />
            <input
              required
              type="password"
              minLength={8}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-[40px] px-3 text-[13px] bg-dash-bg border border-dash-inputBorder rounded-[8px]"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "analis_opd" | "pimpinan" | "admin")}
              className="h-[40px] px-3 text-[13px] font-semibold bg-dash-bg border border-dash-inputBorder rounded-[8px]"
            >
              <option value="analis_opd">Analis OPD</option>
              <option value="pimpinan">Pimpinan</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <input
            required
            type="text"
            placeholder="Instansi / OPD"
            value={opdName}
            onChange={(e) => setOpdName(e.target.value)}
            className="w-full h-[40px] px-3 text-[13px] bg-dash-bg border border-dash-inputBorder rounded-[8px]"
          />
          <button type="submit" className="px-5 py-2.5 rounded-[8px] bg-dash-blue hover:bg-dash-blueHover text-white text-[13px] font-bold">
            Buat Akun
          </button>
          {userMsg && <div className="text-[12px] font-semibold text-dash-green">{userMsg}</div>}
        </form>
      </div>
    </div>
  );
}
