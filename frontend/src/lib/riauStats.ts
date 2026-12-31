// 100% DuckDB-verified Provinsi Riau 2024 weighted aggregate statistics (zero raw respondent rows).
// Sources: Susenas Maret 2024 (FWT, n=30.655 ind / 8.334 RT) & Sakernas Agustus 2024 (WEIGHT, n=18.752 ind 15+).

export interface RegionStat {
  kode: string;
  nama: string;
  short: string;
  // Susenas Individu (FWT)
  pop: number;
  internet: number;
  hp: number;
  komputer: number;
  medsos: number;
  berita: number;
  konten: number;
  // Sakernas (WEIGHT)
  pop15: number;
  working: number;
  pekerjaDigital: number;
  jualan: number;
  belanja: number;
  banking: number;
}

export type PetuahIndicatorKey =
  | "internet"
  | "pekerjaDigital"
  | "medsos"
  | "hp"
  | "belanja"
  | "banking"
  | "jualan"
  | "komputer"
  | "berita"
  | "konten";

export interface IndicatorMeta {
  key: PetuahIndicatorKey;
  label: string;
  shortLabel: string;
  unitLabel: string;
  theme: "Ekonomi Digital" | "Kesenjangan Digital" | "Media & Literasi";
  themeHref: string;
  countField: keyof RegionStat;
  denomField: keyof RegionStat;
  description: string;
}

export const REGION_STATS_2024: RegionStat[] = [
  { kode: "1471", nama: "Kota Pekanbaru", short: "Pekanbaru", pop: 1212318, internet: 1019598, hp: 911015, komputer: 258220, medsos: 825026, berita: 844530, konten: 151741, pop15: 759592, working: 457145, pekerjaDigital: 376089, jualan: 88953, belanja: 292686, banking: 275944 },
  { kode: "1473", nama: "Kota Dumai", short: "Dumai", pop: 319267, internet: 242642, hp: 226532, komputer: 32946, medsos: 171249, berita: 175660, konten: 9027, pop15: 243042, working: 138791, pekerjaDigital: 102232, jualan: 12400, belanja: 67074, banking: 55062 },
  { kode: "1409", nama: "Kab. Rokan Hilir", short: "Rokan Hilir", pop: 763165, internet: 590582, hp: 480694, komputer: 43752, medsos: 404954, berita: 381167, konten: 12952, pop15: 492600, working: 274674, pekerjaDigital: 160171, jualan: 21351, belanja: 139939, banking: 76893 },
  { kode: "1405", nama: "Kab. Siak", short: "Siak", pop: 525525, internet: 403127, hp: 382772, komputer: 55383, medsos: 302112, berita: 310681, konten: 12058, pop15: 353588, working: 212087, pekerjaDigital: 171847, jualan: 24219, belanja: 126909, banking: 104017 },
  { kode: "1402", nama: "Kab. Indragiri Hulu", short: "Inhu", pop: 457023, internet: 334724, hp: 302776, komputer: 30205, medsos: 252750, berita: 236162, konten: 5231, pop15: 344332, working: 196360, pekerjaDigital: 123291, jualan: 16568, belanja: 77074, banking: 64647 },
  { kode: "1404", nama: "Kab. Pelalawan", short: "Pelalawan", pop: 579154, internet: 422179, hp: 408093, komputer: 34275, medsos: 311613, berita: 303176, konten: 10426, pop15: 295241, working: 178055, pekerjaDigital: 115287, jualan: 15398, belanja: 108468, banking: 83660 },
  { kode: "1406", nama: "Kab. Kampar", short: "Kampar", pop: 920605, internet: 670712, hp: 646668, komputer: 51685, medsos: 485072, berita: 501523, konten: 31909, pop15: 650098, working: 342010, pekerjaDigital: 208994, jualan: 27969, belanja: 144111, banking: 148128 },
  { kode: "1408", nama: "Kab. Bengkalis", short: "Bengkalis", pop: 574962, internet: 409250, hp: 392735, komputer: 52915, medsos: 309923, berita: 323592, konten: 38420, pop15: 431131, working: 239828, pekerjaDigital: 170741, jualan: 31634, belanja: 120747, banking: 120555 },
  { kode: "1407", nama: "Kab. Rokan Hulu", short: "Rokan Hulu", pop: 788577, internet: 550783, hp: 515651, komputer: 51551, medsos: 386837, berita: 399129, konten: 22568, pop15: 439351, working: 262787, pekerjaDigital: 164367, jualan: 30461, belanja: 108603, banking: 88883 },
  { kode: "1410", nama: "Kab. Kep. Meranti", short: "Kep. Meranti", pop: 191497, internet: 127377, hp: 126099, komputer: 19200, medsos: 92131, berita: 93686, konten: 4733, pop15: 161404, working: 95365, pekerjaDigital: 44465, jualan: 5353, belanja: 39925, banking: 28142 },
  { kode: "1401", nama: "Kab. Kuantan Singingi", short: "Kuansing", pop: 324023, internet: 205706, hp: 229176, komputer: 24777, medsos: 162481, berita: 174484, konten: 7441, pop15: 261105, working: 153559, pekerjaDigital: 87169, jualan: 9888, belanja: 66410, banking: 58429 },
  { kode: "1403", nama: "Kab. Indragiri Hilir", short: "Inhil", pop: 725358, internet: 458609, hp: 446614, komputer: 40630, medsos: 330489, berita: 315133, konten: 23577, pop15: 514719, working: 307538, pekerjaDigital: 127915, jualan: 21612, belanja: 100872, banking: 71455 },
];

export const RIAU_TOTAL_2024: RegionStat = REGION_STATS_2024.reduce(
  (acc, r) => ({
    kode: "1400",
    nama: "Provinsi Riau",
    short: "Riau",
    pop: acc.pop + r.pop,
    internet: acc.internet + r.internet,
    hp: acc.hp + r.hp,
    komputer: acc.komputer + r.komputer,
    medsos: acc.medsos + r.medsos,
    berita: acc.berita + r.berita,
    konten: acc.konten + r.konten,
    pop15: acc.pop15 + r.pop15,
    working: acc.working + r.working,
    pekerjaDigital: acc.pekerjaDigital + r.pekerjaDigital,
    jualan: acc.jualan + r.jualan,
    belanja: acc.belanja + r.belanja,
    banking: acc.banking + r.banking,
  }),
  {
    kode: "1400",
    nama: "Provinsi Riau",
    short: "Riau",
    pop: 0,
    internet: 0,
    hp: 0,
    komputer: 0,
    medsos: 0,
    berita: 0,
    konten: 0,
    pop15: 0,
    working: 0,
    pekerjaDigital: 0,
    jualan: 0,
    belanja: 0,
    banking: 0,
  }
);

export const INDICATORS: Record<PetuahIndicatorKey, IndicatorMeta> = {
  internet: {
    key: "internet",
    label: "Akses Internet",
    shortLabel: "Akses Internet",
    unitLabel: "jiwa",
    theme: "Kesenjangan Digital",
    themeHref: "/kesenjangan-digital",
    countField: "internet",
    denomField: "pop",
    description: "Persentase estimasi penduduk yang mengakses internet.",
  },
  pekerjaDigital: {
    key: "pekerjaDigital",
    label: "Pekerja Digital",
    shortLabel: "Pekerja Digital",
    unitLabel: "orang",
    theme: "Ekonomi Digital",
    themeHref: "/ekonomi-digital",
    countField: "pekerjaDigital",
    denomField: "working",
    description: "Persentase pekerja yang memanfaatkan internet di pekerjaan utama.",
  },
  medsos: {
    key: "medsos",
    label: "Media Sosial",
    shortLabel: "Media Sosial",
    unitLabel: "jiwa",
    theme: "Media & Literasi",
    themeHref: "/media-literasi",
    countField: "medsos",
    denomField: "pop",
    description: "Persentase estimasi penduduk yang memakai internet untuk media sosial.",
  },
  hp: {
    key: "hp",
    label: "Miliki HP",
    shortLabel: "Miliki HP",
    unitLabel: "jiwa",
    theme: "Kesenjangan Digital",
    themeHref: "/kesenjangan-digital",
    countField: "hp",
    denomField: "pop",
    description: "Persentase estimasi penduduk yang memiliki telepon seluler.",
  },
  belanja: {
    key: "belanja",
    label: "Belanja Online",
    shortLabel: "Belanja Online",
    unitLabel: "orang",
    theme: "Ekonomi Digital",
    themeHref: "/ekonomi-digital",
    countField: "belanja",
    denomField: "pop15",
    description: "Persentase penduduk 15+ yang membeli barang/jasa melalui internet.",
  },
  banking: {
    key: "banking",
    label: "Internet Banking",
    shortLabel: "Internet Banking",
    unitLabel: "orang",
    theme: "Ekonomi Digital",
    themeHref: "/ekonomi-digital",
    countField: "banking",
    denomField: "pop15",
    description: "Persentase penduduk 15+ yang memakai layanan perbankan digital.",
  },
  jualan: {
    key: "jualan",
    label: "Jualan Online",
    shortLabel: "Jualan Online",
    unitLabel: "orang",
    theme: "Ekonomi Digital",
    themeHref: "/ekonomi-digital",
    countField: "jualan",
    denomField: "pop15",
    description: "Persentase penduduk 15+ yang menjual barang/jasa melalui internet.",
  },
  komputer: {
    key: "komputer",
    label: "Pakai Komputer",
    shortLabel: "Komputer",
    unitLabel: "jiwa",
    theme: "Kesenjangan Digital",
    themeHref: "/kesenjangan-digital",
    countField: "komputer",
    denomField: "pop",
    description: "Persentase estimasi penduduk yang menggunakan PC, laptop, atau tablet.",
  },
  berita: {
    key: "berita",
    label: "Info & Berita",
    shortLabel: "Info & Berita",
    unitLabel: "jiwa",
    theme: "Media & Literasi",
    themeHref: "/media-literasi",
    countField: "berita",
    denomField: "pop",
    description: "Persentase estimasi penduduk yang mencari informasi atau berita daring.",
  },
  konten: {
    key: "konten",
    label: "Konten Digital",
    shortLabel: "Konten Digital",
    unitLabel: "jiwa",
    theme: "Media & Literasi",
    themeHref: "/media-literasi",
    countField: "konten",
    denomField: "pop",
    description: "Persentase estimasi penduduk yang membuat konten digital.",
  },
};

export const URBAN_RURAL_COMPARE = {
  ekonomi: [
    { label: "Pekerja Digital", perkotaan: 77.9, perdesaan: 55.4 },
    { label: "Belanja Online", perkotaan: 32.5, perdesaan: 25.0 },
    { label: "Internet Banking", perkotaan: 31.5, perdesaan: 18.1 },
    { label: "Jualan Online", perkotaan: 8.4, perdesaan: 4.6 },
  ],
  kesenjangan: [
    { label: "Akses Internet", perkotaan: 79.7, perdesaan: 69.6 },
    { label: "Miliki HP", perkotaan: 72.0, perdesaan: 66.4 },
    { label: "PC / Laptop RT", perkotaan: 27.8, perdesaan: 11.5 },
    { label: "Pakai Komputer", perkotaan: 15.0, perdesaan: 5.6 },
  ],
  media: [
    { label: "Info & Berita", perkotaan: 62.4, perdesaan: 50.0 },
    { label: "Media Sosial", perkotaan: 61.8, perdesaan: 49.8 },
    { label: "Konten Digital", perkotaan: 6.6, perdesaan: 3.0 },
  ],
};

export const INTERNET_PURPOSES = [
  { label: "Hiburan", count: 4856889, pct: 65.8 },
  { label: "Informasi & Berita", count: 4058922, pct: 55.0 },
  { label: "Media Sosial", count: 4034638, pct: 54.7 },
  { label: "Info Barang & Jasa", count: 1199360, pct: 16.2 },
  { label: "Pembelian Barang/Jasa", count: 936424, pct: 12.7 },
  { label: "E-mail", count: 520420, pct: 7.1 },
  { label: "Belajar Online", count: 481291, pct: 6.5 },
  { label: "Fasilitas Finansial", count: 455903, pct: 6.2 },
  { label: "Konten Digital", count: 330083, pct: 4.5 },
  { label: "Penjualan Barang/Jasa", count: 171313, pct: 2.3 },
  { label: "Work from Home", count: 59234, pct: 0.8 },
];

export const CHOROPLETH_STOPS = ["#DCEEFB", "#9FD0F0", "#4DA9E0", "#154B96", "#1F2A6B"] as const;

export function getStatCount(r: RegionStat, key: PetuahIndicatorKey): number {
  return Number(r[INDICATORS[key].countField]);
}

export function getStatPct(r: RegionStat, key: PetuahIndicatorKey): number {
  const meta = INDICATORS[key];
  const denom = Number(r[meta.denomField]);
  if (!denom) return 0;
  return (Number(r[meta.countField]) / denom) * 100;
}

export function fmtInt(n: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Math.round(n));
}

export function fmtPct(n: number, digits = 1): string {
  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n)}%`;
}

export function getRampColor(value: number, min: number, max: number): { fill: string; darkText: boolean } {
  const span = Math.max(max - min, 0.0001);
  const ratio = Math.min(1, Math.max(0, (value - min) / span));
  if (ratio < 0.2) return { fill: CHOROPLETH_STOPS[0], darkText: true };
  if (ratio < 0.4) return { fill: CHOROPLETH_STOPS[1], darkText: true };
  if (ratio < 0.6) return { fill: CHOROPLETH_STOPS[2], darkText: true };
  if (ratio < 0.8) return { fill: CHOROPLETH_STOPS[3], darkText: false };
  return { fill: CHOROPLETH_STOPS[4], darkText: false };
}

export function getSortedByIndicator(key: PetuahIndicatorKey) {
  return [...REGION_STATS_2024]
    .map((r) => ({ ...r, pct: getStatPct(r, key), count: getStatCount(r, key) }))
    .sort((a, b) => b.pct - a.pct);
}
