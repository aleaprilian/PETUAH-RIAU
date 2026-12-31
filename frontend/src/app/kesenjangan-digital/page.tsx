import { ThemePageView } from "@/components/ThemePageView";
import { URBAN_RURAL_COMPARE } from "@/lib/riauStats";

export default function KesenjanganDigitalPage() {
  return (
    <ThemePageView
      title="Kesenjangan Digital"
      subtitle="Sebaran akses internet, kepemilikan telepon seluler, dan penggunaan komputer di 12 kabupaten/kota Riau · 2024"
      indicators={["internet", "hp", "komputer"]}
      urbanRural={URBAN_RURAL_COMPARE.kesenjangan}
      findings={[
        "Akses internet tertinggi berada di Kota Pekanbaru (84,1% atau 1.019.598 jiwa) dan terendah di Kab. Indragiri Hilir (63,2% atau 458.609 jiwa).",
        "Selisih akses internet Perkotaan vs Perdesaan sebesar 10,1 poin (79,7% vs 69,6%), sedangkan kepemilikan HP relatif lebih merata (72,0% vs 66,4%).",
        "Kesenjangan paling lebar terlihat pada perangkat komputer: kepemilikan PC/laptop rumah tangga di perkotaan (27,8%) lebih dari dua kali lipat perdesaan (11,5%).",
      ]}
    />
  );
}
