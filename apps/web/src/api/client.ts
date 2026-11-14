export type Cell = string | number | boolean | null;

export interface Table {
  columns: string[];
  rows: Cell[][];
}

export interface Profile {
  rows: number;
  columns: number;
  duplicates: number;
  column_names: string[];
  numeric_columns: string[];
  categorical_columns: string[];
  missing_values: Record<string, number>;
  missing_percentages: Record<string, number>;
  dtypes: Record<string, string>;
  column_profiles?: Record<string, { distinct: number; missing: number; sample_values: string[] }>;
  quality_warnings?: string[];
}

export interface Chart {
  type: "bar" | "line" | "histogram" | "table";
  title: string;
  x?: string;
  y?: string;
  data: Table;
}

export interface AnalysisResult {
  conversation_id: string;
  method: string;
  message: string;
  tables: Table[];
  chart?: Chart;
  profile?: Profile;
  statistics?: Record<string, unknown>;
  anomalies?: { count: number; method: string; threshold?: string };
  /** Read-only SQL the answer was computed with, when a query ran */
  sql?: string;
  /** "llm" when the model planned the analysis, "heuristic" for keyword routing */
  planner?: "llm" | "heuristic" | "instant";
  /** Shown when the answer had to fall back (e.g. the model is offline) */
  notice?: string;
}

export interface Conversation { id: string; dataset_id: string; title: string; created_at?: string }
export interface StoredMessage { id: string; role: "user" | "assistant"; content: string; result?: AnalysisResult; created_at?: string }

export interface Dataset {
  id: string;
  filename: string;
  profile: Profile;
  preview: Table;
  numeric_stats: Table | null;
}

export interface Health {
  model: string;
  state: ModelState;
  // null while the model is still connecting / loading
  model_ready: boolean | null;
}

export type ModelState =
  | "idle"
  | "connecting"
  | "offline"
  | "not_installed"
  | "pulling"
  | "loading"
  | "ready"
  | "error";

export interface InstalledModel {
  name: string;
  size: number | null;
  parameter_size: string | null;
  quantization: string | null;
  family: string | null;
  digest?: string | null;
}

export interface LoadedModel {
  name: string;
  size: number | null;
  size_vram: number | null;
  expires_at: string | null;
}

export interface ModelStatus {
  state: ModelState;
  model: string;
  host: string;
  message: string;
  /** 0..1 while downloading, otherwise null */
  progress: number | null;
  elapsed_seconds: number | null;
  /** null when not probed (a background job owns the connection) */
  service_online: boolean | null;
  installed_models: InstalledModel[];
  loaded: LoadedModel | null;
  updated_at: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init);

  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;

    try {
      const body = await response.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // keep the status text
    }

    throw new Error(detail);
  }

  return response.json() as Promise<T>;
}

export function getHealth(): Promise<Health> {
  return request<Health>("/health");
}

export function getModelStatus(): Promise<ModelStatus> {
  return request<ModelStatus>("/llm/status");
}

function postJson<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
}

export function connectModel(model?: string, pullIfMissing = false): Promise<ModelStatus> {
  return postJson("/llm/connect", { model, pull_if_missing: pullIfMissing });
}

export function pullModel(model?: string): Promise<ModelStatus> {
  return postJson("/llm/pull", { model });
}

export function disconnectModel(): Promise<ModelStatus> {
  return postJson("/llm/disconnect");
}

export function uploadDataset(file: File): Promise<Dataset> {
  const form = new FormData();
  form.append("file", file);

  return request<Dataset>("/datasets", { method: "POST", body: form });
}

export function getDataset(id: string): Promise<Dataset> {
  return request<Dataset>(`/datasets/${id}`);
}

export async function askQuestion(id: string, question: string, conversationId?: string): Promise<AnalysisResult> {
  return request<AnalysisResult>(`/datasets/${id}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, conversation_id: conversationId }),
  });
}

export async function downloadReport(id: string, conversationId?: string): Promise<void> {
  const response = await fetch(`/api/datasets/${id}/reports${conversationId ? `?conversation_id=${encodeURIComponent(conversationId)}` : ""}`, { method: "POST" });
  if (!response.ok) throw new Error("Could not generate report");
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "analysis-report.pdf";
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function getConversations(datasetId: string): Promise<Conversation[]> {
  return request(`/datasets/${datasetId}/conversations`);
}

export function getConversationMessages(datasetId: string, conversationId: string): Promise<StoredMessage[]> {
  return request(`/datasets/${datasetId}/conversations/${conversationId}`);
}
