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

  // Create user state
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
    return <div className="p-8 text-sm text-slate-500">Memeriksa sesi...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white rounded-xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
        <ShieldCheck className="w-10 h-10 text-civic-700 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900">Akses Administrator Diperlukan</h1>
        <p className="text-sm text-slate-600">
          Masuk dengan akun <code className="font-mono text-xs">admin</code> Diskominfotik untuk mengelola Dataset Registry, ambang SDC, dan akun OPD.
        </p>
        <Link
          href="/login"
          className="inline-flex px-4 py-2 text-xs font-semibold text-white bg-civic-700 hover:bg-civic-800 rounded-lg"
        >
          Ke Halaman Login
        </Link>
      </div>
    );
  }

  if (user.role !== "admin") {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-rose-50 rounded-xl border border-rose-200 p-6 text-center space-y-2">
        <h1 className="text-base font-bold text-rose-900">Akses Dibatasi (403)</h1>
        <p className="text-xs text-rose-800">
          Halaman ini hanya tersedia untuk peran <strong>admin</strong>. Peran Anda saat ini: <code className="font-mono">{user.role}</code>.
        </p>
      </div>
    );
  }

  async function handleUpdateSdc(e: React.FormEvent) {
    e.preventDefault();
    setSdcMsg(null);
    try {
      const res = await api.updateSdcSettings(minN, warnN);
      setSdcMsg(`Berhasil diperbarui: n ≥ ${res.min_sample_threshold}, warning < ${res.low_sample_warning_threshold}`);
    } catch (err) {
      setSdcMsg(err instanceof Error ? err.message : "Gagal menyimpan pengaturan SDC");
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setUserMsg(null);
    try {
      const created = await api.createUser({ email, full_name: fullName, password, role, opd_name: opdName });
      setUserMsg(`Akun '${created.email}' (${created.role}) berhasil dibuat.`);
      setEmail("");
      setFullName("");
      setPassword("");
    } catch (err) {
      setUserMsg(err instanceof Error ? err.message : "Gagal membuat akun");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Admin &amp; Tata Kelola SPBE</h1>
        <p className="text-sm text-slate-600 mt-1">
          Dikelola melalui PostgreSQL 16 + <code className="font-mono text-xs">pgvector</code>.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-900">{error}</div>
      )}

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {[
            { label: "Total Kueri", val: summary.total_queries },
            { label: "Verified", val: summary.verified_count },
            { label: "Suppressed SDC", val: summary.partial_suppressed_count },
            { label: "Blocked Guardrail", val: summary.rejected_guardrail_count },
            { label: "Avg Latency (ms)", val: summary.avg_execution_ms },
            { label: "Feedback 👍 / 👎", val: `${summary.thumbs_up} / ${summary.thumbs_down}` },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
              <div className="text-xl font-bold font-mono text-slate-900 mt-1">{k.val}</div>
            </div>
          ))}
        </div>
      )}

      {/* Dataset Registry */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Database className="w-4 h-4 text-civic-700" />
          <h2 className="text-sm font-bold text-slate-900">Dataset Registry ({registry.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">ID Dataset</th>
                <th className="px-4 py-2.5 font-semibold">Survei</th>
                <th className="px-4 py-2.5 font-semibold">Periode</th>
                <th className="px-4 py-2.5 font-semibold text-right">Baris</th>
                <th className="px-4 py-2.5 font-semibold text-right">Kolom</th>
                <th className="px-4 py-2.5 font-semibold">Weight Default</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {registry.map((ds) => (
                <tr key={ds.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-semibold text-civic-800">{ds.id}</td>
                  <td className="px-4 py-2.5 uppercase text-[11px] text-slate-600">{ds.survey_family}</td>
                  <td className="px-4 py-2.5 font-mono">{ds.period}</td>
                  <td className="px-4 py-2.5 font-mono text-right">{ds.row_count.toLocaleString("id-ID")}</td>
                  <td className="px-4 py-2.5 font-mono text-right">{ds.column_count}</td>
                  <td className="px-4 py-2.5 font-mono">{ds.default_weight}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* SDC Settings */}
        <form onSubmit={handleUpdateSdc} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-civic-700" />
            <h2 className="text-sm font-bold text-slate-900">Kebijakan Ambang SDC</h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Min Sampel (Supresi)</label>
              <input
                type="number"
                min={10}
                max={500}
                value={minN}
                onChange={(e) => setMinN(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batas Warning</label>
              <input
                type="number"
                min={20}
                max={1000}
                value={warnN}
                onChange={(e) => setWarnN(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-civic-700 hover:bg-civic-800 rounded-lg">
            Simpan Kebijakan SDC
          </button>
          {sdcMsg && <div className="text-xs text-civic-800 font-medium">{sdcMsg}</div>}
        </form>

        {/* Create User */}
        <form onSubmit={handleCreateUser} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-civic-700" />
            <h2 className="text-sm font-bold text-slate-900">Tambah Akun OPD / Pengguna</h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              required
              type="text"
              placeholder="Nama lengkap"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              required
              type="email"
              placeholder="email@riau.go.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <input
              required
              type="password"
              minLength={8}
              placeholder="Password (min 8 karakter)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "analis_opd" | "pimpinan" | "admin")}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="analis_opd">analis_opd</option>
              <option value="pimpinan">pimpinan</option>
              <option value="admin">admin</option>
            </select>
          </div>
          <input
            required
            type="text"
            placeholder="Nama OPD"
            value={opdName}
            onChange={(e) => setOpdName(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-civic-700 hover:bg-civic-800 rounded-lg">
            Buat Akun
          </button>
          {userMsg && <div className="text-xs text-civic-800 font-medium">{userMsg}</div>}
        </form>
      </div>
    </div>
  );
}
