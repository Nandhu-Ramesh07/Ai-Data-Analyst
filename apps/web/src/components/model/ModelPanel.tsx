import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Check, Cpu, Download, HardDrive, Loader2, Plug, Power, RefreshCw, Server, Terminal, Timer, X } from "lucide-react";

import type { ModelController } from "../../hooks/useModelStatus";
import { cn, formatBytes, formatDuration, relativeTime } from "../../lib/format";
import { Badge, Button, IconButton, ProgressBar, StatusDot } from "../ui";
import { connectionSteps, modelMeta, sameModel, type StepState } from "./modelMeta";

interface ModelPanelProps {
  open: boolean;
  onClose: () => void;
  controller: ModelController;
}

const stepIcon: Record<StepState, ReactNode> = {
  done: <Check className="size-3.5" strokeWidth={3} />,
  active: <Loader2 className="size-3.5 animate-spin" />,
  failed: <X className="size-3.5" strokeWidth={3} />,
  pending: <span className="size-1.5 rounded-full bg-current" />,
};

const stepClasses: Record<StepState, string> = {
  done: "bg-success text-white",
  active: "bg-accent-soft text-accent ring-1 ring-accent/30",
  failed: "bg-danger text-white",
  pending: "bg-surface-2 text-subtle ring-1 ring-line",
};

export default function ModelPanel({ open, onClose, controller }: ModelPanelProps) {
  const { status, apiOnline, busy, actionError } = controller;
  const meta = modelMeta(status, apiOnline);
  const steps = connectionSteps(status, apiOnline);
  const panelRef = useRef<HTMLDivElement>(null);

  const [selected, setSelected] = useState<string>("");
  const [custom, setCustom] = useState("");

  useEffect(() => {
    if (open && status && !selected) setSelected(status.model);
  }, [open, status, selected]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const target = custom.trim() || selected || status?.model || "";
  const installed = status?.installed_models ?? [];
  const targetInstalled = installed.some((model) => sameModel(model.name, target));
  const isCurrent = !!status && sameModel(status.model, target);
  const isReady = status?.state === "ready";

  const models = useMemo(() => {
    const list = [...installed];
    if (status && !list.some((m) => sameModel(m.name, status.model))) {
      list.unshift({ name: status.model, size: null, parameter_size: null, quantization: null, family: null });
    }
    return list;
  }, [installed, status]);

  if (!open) return null;

  const showProgress = status && (busy || status.state === "pulling");
  const offline = !apiOnline || status?.state === "offline";

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="model-panel-title">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px] animate-fade-up" onClick={onClose} />

      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative flex h-full w-full max-w-[440px] flex-col bg-surface shadow-pop ring-1 ring-line outline-none animate-slide-in"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Cpu className="size-4" />
            </div>
            <div>
              <h2 id="model-panel-title" className="text-[15px] font-semibold tracking-tight">AI model</h2>
              <p className="text-xs text-muted">Connect and manage the local language model</p>
            </div>
          </div>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Live status */}
          <section className="relative overflow-hidden rounded-2xl bg-surface-2 p-4 ring-1 ring-line">
            <div className="bg-glow pointer-events-none absolute inset-0 opacity-70" />
            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate font-mono text-[13px] text-muted">{status?.model ?? "—"}</span>
                <Badge tone={meta.tone}>
                  <StatusDot tone={meta.tone} pulse={meta.pulse} />
                  {meta.label}
                </Badge>
              </div>
              <p className="mt-3 text-[15px] leading-snug font-medium">
                {!apiOnline ? "Cannot reach the analysis API." : (status?.message ?? "Checking model status…")}
              </p>
              {showProgress && (
                <div className="mt-4 space-y-1.5">
                  <ProgressBar value={status.state === "pulling" ? status.progress : null} tone={status.state === "pulling" ? "info" : "accent"} />
                  <div className="flex justify-between text-xs text-muted tabular-nums">
                    <span>
                      {status.state === "pulling" && status.progress != null
                        ? `${Math.round(status.progress * 100)}% downloaded`
                        : status.state === "loading"
                          ? "Large models can take a minute to load"
                          : "Please wait…"}
                    </span>
                    <span>{formatDuration(status.elapsed_seconds)}</span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Pipeline */}
          <section>
            <h3 className="mb-3 text-xs font-medium tracking-wide text-subtle uppercase">Connection</h3>
            <ol className="relative space-y-0">
              {steps.map((step, index) => (
                <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
                  {index < steps.length - 1 && (
                    <span className={cn("absolute top-6 left-[11px] h-[calc(100%-16px)] w-px", step.state === "done" ? "bg-success/40" : "bg-line-strong")} />
                  )}
                  <span className={cn("relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full", stepClasses[step.state])}>{stepIcon[step.state]}</span>
                  <div className="min-w-0 pt-0.5">
                    <p className={cn("text-sm font-medium", step.state === "pending" && "text-muted")}>{step.title}</p>
                    <p className="truncate text-xs text-muted">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Runtime details */}
          {status?.loaded && (
            <section className="grid grid-cols-2 gap-2">
              <Detail icon={<HardDrive className="size-3.5" />} label="Memory" value={formatBytes(status.loaded.size_vram || status.loaded.size)} hint={status.loaded.size_vram ? "GPU" : "System RAM"} />
              <Detail icon={<Timer className="size-3.5" />} label="Stays warm" value={relativeTime(status.loaded.expires_at) || "—"} hint="Keep-alive" />
            </section>
          )}

          {/* Model picker */}
          {apiOnline && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-medium tracking-wide text-subtle uppercase">Model</h3>
                <button type="button" onClick={controller.refresh} className="inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
                  <RefreshCw className="size-3" /> Refresh
                </button>
              </div>

              <div className="space-y-1.5">
                {models.length === 0 && (
                  <p className="rounded-xl bg-surface-2 px-3 py-3 text-[13px] text-muted ring-1 ring-line">
                    {status?.service_online === false ? "Start Ollama to see installed models." : "No models installed yet."}
                  </p>
                )}
                {models.map((model) => {
                  const active = !custom.trim() && sameModel(model.name, selected);
                  const isInstalled = installed.some((m) => sameModel(m.name, model.name));
                  const loadedDigest = installed.find((m) => status?.loaded && sameModel(m.name, status.loaded.name))?.digest;
                  const isLoaded = !!status?.loaded && (sameModel(status.loaded.name, model.name) || (!!loadedDigest && loadedDigest === model.digest));
                  return (
                    <button
                      key={model.name}
                      type="button"
                      onClick={() => {
                        setSelected(model.name);
                        setCustom("");
                      }}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ring-1 transition",
                        active ? "bg-accent-soft ring-accent/40" : "bg-surface ring-line hover:bg-surface-2",
                      )}
                    >
                      <span className={cn("flex size-4 shrink-0 items-center justify-center rounded-full ring-1", active ? "bg-accent ring-accent" : "ring-line-strong")}>
                        {active && <span className="size-1.5 rounded-full bg-white" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-[13px] font-medium">{model.name}</span>
                        <span className="block text-xs text-muted">
                          {[model.parameter_size, model.quantization, model.size ? formatBytes(model.size) : null].filter(Boolean).join(" · ") ||
                            (isInstalled ? "Installed" : "Not installed")}
                        </span>
                      </span>
                      {isLoaded && <Badge tone="success">Loaded</Badge>}
                      {!isInstalled && <Badge tone="warning">Missing</Badge>}
                    </button>
                  );
                })}
              </div>

              <label className="mt-3 block">
                <span className="mb-1.5 block text-xs text-muted">Or pull another model from the Ollama library</span>
                <input
                  value={custom}
                  onChange={(event) => setCustom(event.target.value)}
                  placeholder="e.g. llama3.2:3b"
                  className="h-9 w-full rounded-lg bg-surface px-3 font-mono text-[13px] ring-1 ring-line-strong outline-none placeholder:text-subtle focus:ring-2 focus:ring-accent"
                />
              </label>
            </section>
          )}

          {offline && <Troubleshoot apiOnline={apiOnline} model={target} />}

          {actionError && (
            <p className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] text-danger">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {actionError}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 border-t border-line bg-surface px-5 py-4">
          {isReady && isCurrent ? (
            <>
              <Button variant="danger" icon={<Power className="size-4" />} onClick={controller.disconnect}>
                Unload
              </Button>
              <Button className="flex-1" icon={<RefreshCw className="size-4" />} onClick={() => controller.connect(target)}>
                Reload
              </Button>
            </>
          ) : targetInstalled || (status?.state === "offline" && !custom.trim()) || !apiOnline ? (
            <Button
              variant="primary"
              className="flex-1"
              loading={busy}
              disabled={!apiOnline || !target}
              icon={<Plug className="size-4" />}
              onClick={() => controller.connect(target)}
            >
              {busy ? "Working…" : status?.state === "offline" ? "Retry connection" : "Connect & load"}
            </Button>
          ) : (
            <Button variant="primary" className="flex-1" loading={busy} disabled={!target} icon={<Download className="size-4" />} onClick={() => controller.pull(target)}>
              {busy ? "Working…" : `Download & load`}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Detail({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2.5 ring-1 ring-line">
      <p className="flex items-center gap-1.5 text-xs text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold tabular-nums">{value}</p>
      <p className="text-[11px] text-subtle">{hint}</p>
    </div>
  );
}

function Troubleshoot({ apiOnline, model }: { apiOnline: boolean; model: string }) {
  const commands = apiOnline ? ["ollama serve", `ollama pull ${model}`] : ["npm run dev"];
  return (
    <section className="rounded-xl bg-warning-soft p-3.5 ring-1 ring-warning/25">
      <p className="flex items-center gap-2 text-[13px] font-medium text-warning">
        {apiOnline ? <Server className="size-4" /> : <Terminal className="size-4" />}
        {apiOnline ? "Start the Ollama service" : "Start the backend"}
      </p>
      <p className="mt-1 text-xs text-muted">
        {apiOnline ? "Ollama must be running locally. In a terminal, run:" : "The FastAPI server isn't responding. From the project root, run:"}
      </p>
      <div className="mt-2 space-y-1">
        {commands.map((command) => (
          <code key={command} className="block rounded-lg bg-surface px-2.5 py-1.5 font-mono text-xs ring-1 ring-line">
            <span className="text-subtle select-none">$ </span>
            {command}
          </code>
        ))}
      </div>
    </section>
  );
}
