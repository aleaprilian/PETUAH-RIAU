"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("admin@diskominfotik.riau.go.id");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-[420px] mx-auto mt-10 bg-white rounded-[16px] shadow-dash p-8 space-y-6">
      <div className="text-center space-y-1.5">
        <div className="text-[24px] font-extrabold tracking-tight">
          <span className="text-dash-blue">Policy</span>
          <span className="text-dash-ink">Copilot</span>
        </div>
        <p className="text-[13px] font-semibold text-dash-muted">Masuk ke akun Anda</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-[13px] font-bold text-dash-ink/80 mb-1.5">Email</label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-[44px] px-3.5 text-[14px] bg-dash-bg border border-dash-inputBorder rounded-[8px] focus:outline-none focus:border-dash-blue focus:ring-2 focus:ring-dash-blue/15"
          />
        </div>
        <div>
          <label className="block text-[13px] font-bold text-dash-ink/80 mb-1.5">Password</label>
          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-[44px] px-3.5 text-[14px] bg-dash-bg border border-dash-inputBorder rounded-[8px] focus:outline-none focus:border-dash-blue focus:ring-2 focus:ring-dash-blue/15"
          />
        </div>

        {error && (
          <div className="text-[12px] font-semibold text-dash-red bg-dash-coralBg rounded-[8px] px-3 py-2">
            {error}
          </div>
        )}

        <button
          disabled={loading}
          type="submit"
          className="w-full h-[44px] text-[14px] font-bold text-white bg-dash-blue hover:bg-dash-blueHover rounded-[8px] shadow-dash-sm transition-colors disabled:opacity-60"
        >
          {loading ? "Memverifikasi..." : "Masuk"}
        </button>
      </form>
    </div>
  );
}
