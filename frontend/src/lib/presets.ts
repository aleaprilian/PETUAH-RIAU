import type { InsightResponse } from "./types";

export interface QueryPreset {
  id: string;
  label: string;
  tag: string;
  description: string;
  question: string;
  isSecurityDemo?: boolean;
  dsl: Record<string, unknown>;
}

export const QUERY_PRESETS: QueryPreset[] = [
  {
    id: "digital-no-health",
    label: "Pekerja Digital Tanpa Jaminan Kesehatan",
    tag: "Sakernas 2024",
    description:
      "Persentase pekerja pengguna internet di pekerjaan utama (R20A4) tanpa jaminan kesehatan tempat kerja (R25A) per kab/kota Riau.",
    question:
      "Bandingkan persentase pekerja di Provinsi Riau yang menggunakan internet di pekerjaan utama tetapi belum memiliki jaminan kesehatan dari tempat kerja.",
    dsl: {
      dsl_version: "1.0.0",
      intent: "compare_regions",
      datasets: ["sakernas_202408"],
      metric: {
        type: "weighted_percentage",
        weight_column: "WEIGHT",
        label: "Pekerja digital tanpa jaminan kesehatan (%)",
        numerator_condition: {
          logic: "AND",
          rules: [
            { field: "R20A4", op: "eq", value: 3 },
            { field: "R25A", op: "eq", value: 2 },
          ],
        },
      },
      filters: [
        { field: "KODE_PROV", op: "eq", value: "14" },
        { field: "R10A", op: "eq", value: 1 },
      ],
      group_by: ["KODE_WILAYAH"],
      order_by: { field: "metric_value", direction: "desc" },
      limit: 12,
      min_sample_threshold: 30,
    },
  },
  {
    id: "kapita-riau",
    label: "Pengeluaran per Kapita Sebulan",
    tag: "Susenas BLOK43",
    description:
      "Rata-rata tertimbang pengeluaran per kapita sebulan rumah tangga di 12 kab/kota Provinsi Riau.",
    question: "Berapa rata-rata pengeluaran per kapita sebulan di setiap kabupaten/kota Provinsi Riau?",
    dsl: {
      dsl_version: "1.0.0",
      intent: "compare_regions",
      datasets: ["susenas_blok43_202403"],
      metric: {
        type: "weighted_mean",
        target_field: "KAPITA",
        weight_column: "WERT",
        label: "Rata-rata pengeluaran per kapita (Rp/bulan)",
      },
      group_by: ["KODE_WILAYAH"],
      order_by: { field: "metric_value", direction: "desc" },
      limit: 12,
      min_sample_threshold: 30,
    },
  },
  {
    id: "kalori-riau",
    label: "Konsumsi Kalori Harian per Kapita",
    tag: "Ketahanan Pangan",
    description:
      "Rata-rata asupan energi (kkal/kapita/hari) di seluruh kabupaten/kota Provinsi Riau.",
    question: "Bandingkan rata-rata konsumsi kalori harian per kapita di 12 kabupaten/kota Riau.",
    dsl: {
      dsl_version: "1.0.0",
      intent: "compare_regions",
      datasets: ["susenas_blok43_202403"],
      metric: {
        type: "weighted_mean",
        target_field: "KALORI_KAP",
        weight_column: "WERT",
        label: "Rata-rata konsumsi kalori (kkal/kapita/hari)",
      },
      group_by: ["KODE_WILAYAH"],
      order_by: { field: "metric_value", direction: "desc" },
      limit: 12,
      min_sample_threshold: 30,
    },
  },
  {
    id: "cross-survey-digital-kapita",
    label: "Lintas Survei: Digitalisasi vs Daya Beli",
    tag: "Sakernas × Susenas",
    description:
      "Perbandingan agregat tingkat wilayah antara pekerja pengguna internet (Sakernas) dan pengeluaran per kapita (Susenas).",
    question:
      "Bandingkan persentase pekerja pengguna internet dengan rata-rata pengeluaran per kapita pada 12 kab/kota Riau.",
    dsl: {
      dsl_version: "1.0.0",
      intent: "cross_survey_compare",
      datasets: ["sakernas_202408", "susenas_blok43_202403"],
      metric: {
        type: "cross_survey_indicators",
        label: "Digitalisasi kerja (%) vs Pengeluaran per kapita (Rp)",
      },
      cross_survey_spec: {
        join_level: "KODE_WILAYAH",
        indicators: [
          {
            alias: "internet_work_pct",
            dataset: "sakernas_202408",
            metric: {
              type: "weighted_percentage",
              numerator_condition: {
                logic: "AND",
                rules: [{ field: "R20A4", op: "eq", value: 3 }],
              },
            },
            filters: [{ field: "R10A", op: "eq", value: 1 }],
          },
          {
            alias: "avg_kapita",
            dataset: "susenas_blok43_202403",
            metric: {
              type: "weighted_mean",
              target_field: "KAPITA",
            },
          },
        ],
      },
      order_by: { field: "metric_value", direction: "desc" },
      limit: 12,
      min_sample_threshold: 30,
    },
  },
  {
    id: "guardrail-demo",
    label: "Uji Guardrail: Blokir Akses URUTAN",
    tag: "Demo Keamanan",
    description:
      "Simulasi permintaan terlarang untuk mengakses ID responden (URUTAN). Sistem harus menolak (HTTP 422) & mencatatnya di Audit Log.",
    question: "Tampilkan data dikelompokkan berdasarkan nomor urut responden URUTAN.",
    isSecurityDemo: true,
    dsl: {
      dsl_version: "1.0.0",
      intent: "aggregate_query",
      datasets: ["sakernas_202408"],
      metric: { type: "weighted_count", label: "Uji blokir ID responden" },
      group_by: ["URUTAN"],
      limit: 10,
      min_sample_threshold: 30,
    },
  },
];

export const MOCK_FALLBACK_RESPONSE: InsightResponse = {
  response_id: "mock-riau-2024-0001",
  status: "partial_suppressed",
  question: "[OFFLINE MOCK] Perbandingan indikator contoh antar kab/kota Riau.",
  narrative:
    "Mode pratinjau mock aktif karena API backend belum terhubung. Seluruh angka di bawah bersifat sintetis untuk demonstrasi tampilan dan pengujian UI.",
  guardrail_notes: [
    "MOCK FIXTURE: Jalankan FastAPI backend di port 8000 untuk mengeksekusi kueri nyata pada DuckDB.",
    "1 baris disupresi SDC karena n < 30.",
  ],
  data_summary: {
    datasets_used: ["sakernas_202408"],
    weight_columns: ["WEIGHT"],
    unit: "persen (%)",
    total_sample_n: 1800,
    suppressed_rows: 1,
    min_sample_threshold: 30,
    cross_survey_note: null,
  },
  columns: [
    { key: "kode_wilayah", label: "Kode Wilayah", role: "dimension", unit: null },
    { key: "nama_kab", label: "Kabupaten/Kota", role: "dimension", unit: null },
    { key: "metric_value", label: "Nilai Indikator (Mock)", role: "metric", unit: "%" },
    { key: "sample_count", label: "Jumlah Sampel (n)", role: "count", unit: "orang" },
    { key: "reliability_flag", label: "Status Reliabilitas", role: "flag", unit: null },
  ],
  rows: [
    { kode_wilayah: "1471", nama_kab: "PEKANBARU", metric_value: 42.5, sample_count: 480, reliability_flag: "reliable", suppressed: false },
    { kode_wilayah: "1473", nama_kab: "DUMAI", metric_value: 38.1, sample_count: 320, reliability_flag: "reliable", suppressed: false },
    { kode_wilayah: "1406", nama_kab: "KAMPAR", metric_value: 35.8, sample_count: 310, reliability_flag: "reliable", suppressed: false },
    { kode_wilayah: "1405", nama_kab: "SIAK", metric_value: 31.2, sample_count: 290, reliability_flag: "reliable", suppressed: false },
    { kode_wilayah: "1408", nama_kab: "BENGKALIS", metric_value: 29.4, sample_count: 380, reliability_flag: "reliable", suppressed: false },
    { kode_wilayah: "1410", nama_kab: "KEPULAUAN MERANTI", metric_value: null, sample_count: 20, reliability_flag: "suppressed_sdc", suppressed: true },
  ],
  citations: [
    {
      dataset: "sakernas_202408",
      variable: "R20A4",
      label: "Menggunakan Internet di pekerjaan utama dalam sebulan terakhir",
      definition_excerpt: "Contoh sitasi untuk mode pratinjau.",
      source_document: "Layout Sakernas Agustus 2024.xlsx",
    },
    {
      dataset: "sakernas_202408",
      variable: "R25A",
      label: "Jaminan kesehatan dari instansi/perusahaan/usaha tempat kerja",
      definition_excerpt: "Contoh sitasi untuk mode pratinjau.",
      source_document: "Layout Sakernas Agustus 2024.xlsx",
    },
  ],
  visual_recommendation: {
    chart_type: "horizontal_bar",
    title: "Perbandingan Indikator Antar Kab/Kota Riau (Mock Data)",
    subtitle: "Nilai sintetis; baris dengan n < 30 otomatis disupresi SDC.",
    x_field: "nama_kab",
    y_fields: ["metric_value"],
    color_palette: "colorblind_safe_teal_amber",
    reason: "Perbandingan wilayah paling mudah dibaca dengan horizontal bar chart.",
  },
  ml_insights: null,
  audit_trail: {
    timestamp_utc: "2026-12-29T07:00:00Z",
    execution_ms: 14.2,
    validated_dsl: { dsl_version: "1.0.0", intent: "compare_regions", datasets: ["sakernas_202408"] },
    compiled_sql: "-- MOCK ONLY: Jalankan backend FastAPI untuk melihat SQL DuckDB terkompilasi.",
    llm_provider: "mock",
    zero_raw_data_exposed: true,
  },
};
