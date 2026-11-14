import type { ModelState, ModelStatus } from "../../api/client";
import { formatDuration } from "../../lib/format";
import type { Tone } from "../ui";

export interface ModelMeta {
  tone: Tone;
  label: string;
  pulse: boolean;
}

const META: Record<ModelState, ModelMeta> = {
  idle: { tone: "neutral", label: "Not connected", pulse: false },
  connecting: { tone: "warning", label: "Connecting", pulse: true },
  offline: { tone: "danger", label: "Service offline", pulse: false },
  not_installed: { tone: "warning", label: "Model not installed", pulse: false },
  pulling: { tone: "info", label: "Downloading", pulse: true },
  loading: { tone: "warning", label: "Loading model", pulse: true },
  ready: { tone: "success", label: "Ready", pulse: false },
  error: { tone: "danger", label: "Error", pulse: false },
};

export function modelMeta(status: ModelStatus | null, apiOnline: boolean): ModelMeta {
  if (!apiOnline) return { tone: "danger", label: "API unreachable", pulse: false };
  if (!status) return { tone: "neutral", label: "Checking…", pulse: true };
  return META[status.state];
}

/** Short secondary line for compact displays: "42%", "12s", etc. */
export function modelDetail(status: ModelStatus | null): string {
  if (!status) return "";
  if (status.state === "pulling" && status.progress != null) return `${Math.round(status.progress * 100)}%`;
  if ((status.state === "loading" || status.state === "connecting") && status.elapsed_seconds) {
    return formatDuration(status.elapsed_seconds);
  }
  return "";
}

export type StepState = "done" | "active" | "pending" | "failed";

export interface Step {
  key: string;
  title: string;
  description: string;
  state: StepState;
}

/** The connection pipeline the UI walks the user through. */
export function connectionSteps(status: ModelStatus | null, apiOnline: boolean): Step[] {
  const state = status?.state;
  const host = status?.host ?? "localhost:11434";
  const model = status?.model ?? "model";

  const api: StepState = apiOnline ? "done" : "failed";

  let service: StepState = "pending";
  if (!apiOnline) service = "pending";
  else if (state === "connecting") service = "active";
  else if (state === "offline") service = "failed";
  else if (state && state !== "idle") service = "done";
  else if (status?.service_online) service = "done";

  let installed: StepState = "pending";
  if (state === "not_installed") installed = "failed";
  else if (state === "pulling") installed = "active";
  else if (state === "loading" || state === "ready") installed = "done";
  else if (state === "error" && service === "done") installed = "done";
  else if (state === "idle" && status?.installed_models.some((m) => sameModel(m.name, model))) installed = "done";

  let loaded: StepState = "pending";
  if (state === "loading") loaded = "active";
  else if (state === "ready") loaded = "done";
  else if (state === "error") loaded = "failed";

  return [
    { key: "api", title: "Analysis API", description: apiOnline ? "FastAPI backend is online" : "Backend not reachable on port 8000", state: api },
    { key: "service", title: "AI service", description: `Ollama at ${host}`, state: service },
    { key: "installed", title: "Model available", description: state === "pulling" ? `Downloading ${model}` : `${model} weights on disk`, state: installed },
    { key: "loaded", title: "Loaded in memory", description: state === "ready" ? "Warm and ready to answer" : "Weights loaded into RAM / VRAM", state: loaded },
  ];
}

export function sameModel(a: string, b: string) {
  const norm = (name: string) => (name.includes(":") ? name : `${name}:latest`);
  return norm(a) === norm(b);
}
