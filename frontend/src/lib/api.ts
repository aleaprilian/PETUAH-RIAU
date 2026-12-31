import type {
  AdminAuditSummary,
  AuditLogItem,
  CatalogSummary,
  DatasetSummary,
  HealthResponse,
  InsightResponse,
  UserProfile,
  VariableMeta,
} from "./types";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  code?: string;
  detail: unknown;

  constructor(status: number, message: string, detail?: unknown, code?: string) {
    super(message);
    this.status = status;
    this.detail = detail;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("pcr_access_token");
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  const authToken = token !== undefined ? token : getStoredToken();
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    let body: unknown = null;
    let message = `Request gagal (${res.status})`;
    let code: string | undefined;
    try {
      body = await res.json();
      if (body && typeof body === "object" && "detail" in body) {
        const d = (body as { detail: unknown }).detail;
        if (typeof d === "string") {
          message = d;
        } else if (d && typeof d === "object") {
          const dObj = d as { message?: string; code?: string };
          message = dObj.message || JSON.stringify(d);
          code = dObj.code;
        }
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiError(res.status, message, body, code);
  }

  return res.json() as Promise<T>;
}

export const api = {
  baseUrl: API_BASE,

  health: () => request<HealthResponse>("/health", {}, null),

  login: (email: string, password: string) =>
    request<{ access_token: string; token_type: string; user: UserProfile }>(
      "/api/v1/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      null
    ),

  me: (token?: string) => request<UserProfile>("/api/v1/auth/me", {}, token),

  getCatalog: () => request<CatalogSummary>("/api/v1/catalog"),

  getVariables: (
    datasetId: string,
    params: { q?: string; role?: string; includeRestricted?: boolean; limit?: number }
  ) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set("q", params.q);
    if (params.role) sp.set("role", params.role);
    if (params.includeRestricted) sp.set("include_restricted", "true");
    sp.set("limit", String(params.limit ?? 150));
    return request<{ dataset_id: string; total_matched: number; variables: VariableMeta[] }>(
      `/api/v1/catalog/${encodeURIComponent(datasetId)}/variables?${sp.toString()}`
    );
  },

  validateQuery: (dsl: Record<string, unknown>) =>
    request<{
      valid: boolean;
      datasets_used: string[];
      weight_columns: string[];
      unit: string;
      compiled_sql: string;
      param_count: number;
      guardrail_notes: string[];
    }>("/api/v1/query/validate", { method: "POST", body: JSON.stringify(dsl) }),

  executeQuery: (question: string, dsl: Record<string, unknown>, llmProvider = "guided_builder") =>
    request<InsightResponse>("/api/v1/query/execute", {
      method: "POST",
      body: JSON.stringify({ question, dsl, llm_provider: llmProvider }),
    }),

  getAuditLogs: (params: { limit?: number; status?: string } = {}) => {
    const sp = new URLSearchParams();
    sp.set("limit", String(params.limit ?? 30));
    if (params.status) sp.set("status", params.status);
    return request<{ count: number; logs: AuditLogItem[] }>(
      `/api/v1/audit/logs?${sp.toString()}`
    );
  },

  submitFeedback: (responseId: string, rating: "up" | "down", comment?: string) =>
    request<{ saved: boolean; response_id: string; rating: string }>("/api/v1/audit/feedback", {
      method: "POST",
      body: JSON.stringify({ response_id: responseId, rating, comment: comment || null }),
    }),

  // Admin endpoints (JWT role=admin)
  getAdminAuditSummary: () => request<AdminAuditSummary>("/api/v1/admin/audit/summary"),

  getAdminRegistry: () =>
    request<{ count: number; datasets: DatasetSummary[] }>("/api/v1/admin/registry"),

  updateSdcSettings: (minSampleThreshold: number, lowSampleWarningThreshold: number) =>
    request<{ updated: boolean; min_sample_threshold: number; low_sample_warning_threshold: number }>(
      "/api/v1/admin/settings/sdc",
      {
        method: "PUT",
        body: JSON.stringify({
          min_sample_threshold: minSampleThreshold,
          low_sample_warning_threshold: lowSampleWarningThreshold,
        }),
      }
    ),

  createUser: (payload: {
    email: string;
    full_name: string;
    password: string;
    role: "admin" | "analis_opd" | "pimpinan";
    opd_name: string;
  }) =>
    request<UserProfile>("/api/v1/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  exportBrief: async (insight: InsightResponse, format: "html" | "markdown") => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const authToken = getStoredToken();
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch(`${API_BASE}/api/v1/export/brief`, {
      method: "POST",
      headers,
      body: JSON.stringify({ format, insight }),
    });
    if (!res.ok) {
      throw new ApiError(res.status, `Gagal mengekspor Executive Brief (${res.status})`);
    }
    return res.text();
  },
};
