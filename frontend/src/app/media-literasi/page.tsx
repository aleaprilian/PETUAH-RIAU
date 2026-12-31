import { ThemePageView } from "@/components/ThemePageView";
import { INTERNET_PURPOSES } from "@/lib/riauStats";

export default function MediaLiterasiPage() {
  return (
    <ThemePageView
      title="Media & Literasi"
      subtitle="Pola pemanfaatan media sosial, akses informasi berita, konten digital, dan tujuan internet di Provinsi Riau · 2024"
      indicators={["medsos", "berita", "konten"]}
      purposes={INTERNET_PURPOSES}
      findings={[
        "Tiga tujuan utama penggunaan internet di Riau adalah Hiburan (65,8%), Informasi & Berita (55,0%), dan Media Sosial (54,7%).",
        "Sebanyak 330.083 jiwa (4,5%) di Riau aktif membuat konten digital, dengan konsentrasi terbesar di Kota Pekanbaru (151.741 jiwa) dan Kab. Bengkalis (38.420 jiwa).",
        "Pemanfaatan internet produktif seperti belajar online (6,5%) dan work from home (0,8%) masih berpeluang besar untuk ditingkatkan.",
      ]}
    />
  );
}
