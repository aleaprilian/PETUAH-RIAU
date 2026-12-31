export type UserRole = "admin" | "analis_opd" | "pimpinan" | "pengguna";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  opd_name: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  olap_duckdb_ready: boolean;
  catalog_ready: boolean;
  oltp_backend: string;
  min_sample_threshold: number;
}

export interface DatasetSummary {
  id: string;
  survey_family: "sakernas" | "susenas";
  period: string;
  title: string;
  unit_of_analysis: string;
  row_count: number;
  column_count: number;
  default_weight: string;
  available_weights: string[];
  description: string;
  is_active?: boolean;
  synced_at?: string;
}

export interface RegionRef {
  kode_wilayah: string;
  nama_kab: string;
}

export interface CatalogSummary {
  catalog_version: string;
  province_code: string;
  province_name: string;
  privacy_policy: {
    contains_raw_microdata: boolean;
    default_min_sample_threshold: number;
    restricted_columns: string[];
    cross_survey_join_rule: string;
  };
  regions: RegionRef[];
  datasets: DatasetSummary[];
}

export interface VariableMeta {
  name: string;
  label: string;
  data_type: string;
  role: "dimension" | "measure" | "weight" | "restricted_id";
  is_restricted: boolean;
  source_document: string;
  value_labels: Record<string, string>;
  null_rate: number;
}

export interface InsightColumn {
  key: string;
  label: string;
  role: "dimension" | "metric" | "count" | "flag";
  unit: string | null;
}

export interface InsightRow {
  sample_count: number;
  reliability_flag: "reliable" | "low_sample_warning" | "suppressed_sdc";
  suppressed: boolean;
  [key: string]: string | number | boolean | null | undefined;
}

export interface CitationItem {
  dataset: string;
  variable: string;
  label: string;
  definition_excerpt: string | null;
  source_document: string;
}

export interface VisualRecommendation {
  chart_type:
    | "bar"
    | "horizontal_bar"
    | "stacked_bar"
    | "choropleth_riau"
    | "scatter"
    | "radar"
    | "shap_bar"
    | "kpi_card"
    | "table";
  title: string;
  subtitle: string | null;
  x_field: string | null;
  y_fields: string[];
  color_palette: string;
  reason: string;
}

export interface InsightResponse {
  response_id: string;
  status: "verified" | "partial_suppressed" | "rejected_guardrail" | "error";
  question: string;
  narrative: string;
  guardrail_notes: string[];
  data_summary: {
    datasets_used: string[];
    weight_columns: string[];
    unit: string;
    total_sample_n: number;
    suppressed_rows: number;
    min_sample_threshold: number;
    cross_survey_note: string | null;
  };
  columns: InsightColumn[];
  rows: InsightRow[];
  citations: CitationItem[];
  visual_recommendation: VisualRecommendation;
  ml_insights: Record<string, unknown> | null;
  audit_trail: {
    timestamp_utc: string;
    execution_ms: number;
    validated_dsl: Record<string, unknown>;
    compiled_sql: string;
    llm_provider: string | null;
    zero_raw_data_exposed: boolean;
  };
}

export interface AuditLogItem {
  response_id: string;
  user_id?: string | null;
  opd_name?: string | null;
  timestamp_utc: string;
  question: string;
  status: string;
  datasets_used: string[];
  validated_dsl: Record<string, unknown>;
  compiled_sql: string;
  execution_ms: number;
  total_sample_n: number;
  suppressed_rows: number;
  llm_provider: string | null;
  zero_raw_data_exposed: boolean;
}

export interface AdminAuditSummary {
  total_queries: number;
  verified_count: number;
  partial_suppressed_count: number;
  rejected_guardrail_count: number;
  avg_execution_ms: number;
  thumbs_up: number;
  thumbs_down: number;
}
