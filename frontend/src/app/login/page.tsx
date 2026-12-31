"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock, Mail } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PetuahLogo } from "@/components/PetuahLogo";
import { RIAU_MAP_HEIGHT, RIAU_MAP_REGIONS, RIAU_MAP_WIDTH } from "@/lib/riauMapData";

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
      setError(err instanceof Error ? err.message : "Email atau kata sandi tidak sesuai.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.08fr_0.92fr] bg-petuah-bg">
      {/* Left Hero Panel: Diskominfotik Navy -> Blue gradient + Riau 12-kab/kota silhouette watermark */}
      <div
        className="relative hidden lg:flex flex-col justify-between p-12 overflow-hidden text-white"
        style={{
          background: "linear-gradient(145deg, #1F2A6B 0%, #154B96 58%, #1A96D6 100%)",
        }}
      >
        {/* Real Riau Silhouette Watermark */}
        <svg
          viewBox={`0 0 ${RIAU_MAP_WIDTH} ${RIAU_MAP_HEIGHT}`}
          className="absolute right-[-70px] bottom-[-40px] w-[560px] h-auto opacity-[0.14] pointer-events-none select-none"
          aria-hidden="true"
        >
          {RIAU_MAP_REGIONS.map((reg) => (
            <path
              key={reg.bps}
              d={reg.d}
              fill="#FFFFFF"
              stroke="#1F2A6B"
              strokeWidth="1.2"
            />
          ))}
        </svg>

        <div className="relative z-10">
          <PetuahLogo inverted markSize={44} />
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <h1 className="text-[36px] font-extrabold leading-tight tracking-tight">
            Peta Statistik &amp; Ulasan Daerah Provinsi Riau
          </h1>
          <p className="text-[15px] leading-relaxed text-white/80 font-medium">
            Akses dashboard sebaran indikator digital 12 kabupaten/kota, tanya data dalam bahasa
            Indonesia, dan unduh laporan PDF secara aman.
          </p>
          <div className="pt-2 flex flex-wrap gap-2.5 text-[12px] font-bold">
            <span className="px-3 py-1.5 rounded-full bg-white/15 border border-white/25">
              12 Kabupaten / Kota
            </span>
            <span className="px-3 py-1.5 rounded-full bg-white/15 border border-white/25">
              Ekonomi &amp; Literasi Digital
            </span>
            <span className="px-3 py-1.5 rounded-full bg-white/15 border border-white/25">
              Data Agregat Aman
            </span>
          </div>
        </div>

        <div className="relative z-10 text-[12px] font-semibold text-white/70">
          Dinas Komunikasi, Informatika dan Statistik Provinsi Riau
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[420px] bg-white rounded-[18px] border border-petuah-border/80 shadow-dash p-8 space-y-6">
          <div className="lg:hidden pb-2">
            <PetuahLogo markSize={38} />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-[24px] font-extrabold text-petuah-navy">Masuk ke PETUAH</h2>
            <p className="text-[13px] font-semibold text-petuah-muted">
              Sistem otomatis menyesuaikan menu sesuai peran akun Anda.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-bold text-petuah-navy">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-petuah-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-[44px] pl-10 pr-3.5 text-[13.5px] bg-petuah-bg border border-petuah-inputBorder rounded-[10px] focus:outline-none focus:border-petuah-blue focus:ring-2 focus:ring-petuah-blue/15"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12.5px] font-bold text-petuah-navy">Kata Sandi</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-petuah-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full h-[44px] pl-10 pr-3.5 text-[13.5px] bg-petuah-bg border border-petuah-inputBorder rounded-[10px] focus:outline-none focus:border-petuah-blue focus:ring-2 focus:ring-petuah-blue/15"
                />
              </div>
            </div>

            {error && (
              <div className="text-[12.5px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-[9px] px-3.5 py-2.5">
                {error}
              </div>
            )}

            <button
              disabled={loading}
              type="submit"
              className="w-full h-[44px] text-[14px] font-bold text-white bg-petuah-blue hover:bg-petuah-blueHover rounded-[10px] shadow-dash-sm transition-colors disabled:opacity-60"
            >
              {loading ? "Memverifikasi..." : "Masuk"}
            </button>
          </form>

          <button
            type="button"
            onClick={() => router.push("/")}
            className="w-full h-[40px] rounded-[10px] border border-petuah-border text-[13px] font-bold text-petuah-navy hover:bg-petuah-tint transition-colors"
          >
            Lanjutkan sebagai Pengguna Publik
          </button>
        </div>
      </div>
    </div>
  );
}
