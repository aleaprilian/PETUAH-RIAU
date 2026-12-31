import { ThemePageView } from "@/components/ThemePageView";
import { URBAN_RURAL_COMPARE } from "@/lib/riauStats";

export default function EkonomiDigitalPage() {
  return (
    <ThemePageView
      title="Ekonomi Digital"
      subtitle="Pemanfaatan internet untuk pekerjaan, belanja daring, perbankan digital, dan penjualan di Provinsi Riau · 2024"
      indicators={["pekerjaDigital", "belanja", "banking", "jualan"]}
      urbanRural={URBAN_RURAL_COMPARE.ekonomi}
      findings={[
        "Kota Pekanbaru mencatat persentase pekerja digital tertinggi (82,3% atau 376.089 orang), diikuti Kab. Siak (81,0%).",
        "Dari jumlah absolut, Kab. Kampar berada di peringkat kedua pekerja digital terbanyak di Riau (208.994 orang).",
        "Penggunaan pekerja digital dan internet banking di wilayah perkotaan jauh lebih tinggi dibanding perdesaan (selisih masing-masing 22,5 poin dan 13,4 poin).",
      ]}
    />
  );
}
