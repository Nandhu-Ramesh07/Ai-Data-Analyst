import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertCircle, ArrowUp, BarChart3, Check, Copy, FlaskConical, Loader2, RotateCcw, ScanSearch, ShieldAlert, Sparkles } from "lucide-react";

import type { AnalysisResult, Dataset } from "../../api/client";
import type { ModelController } from "../../hooks/useModelStatus";
import { cn } from "../../lib/format";
import AnalysisResultView, { MethodBadge } from "../AnalysisResult";
import { modelMeta } from "../model/modelMeta";
import { Kbd, StatusDot } from "../ui";

export interface ChatMessage {
  role: "user" | "assistant" | "error";
  content: string;
  result?: AnalysisResult;
  question?: string;
}

interface ChatViewProps {
  dataset: Dataset;
  messages: ChatMessage[];
  sending: boolean;
  onSend: (question: string) => void;
  model: ModelController;
  onOpenModel: () => void;
  draft: string;
  onDraft: (value: string) => void;
}

function suggestions(dataset: Dataset) {
  const { numeric_columns: numeric, categorical_columns: categorical } = dataset.profile;
  const list = [
    { icon: <ScanSearch className="size-4" />, title: "Profile data quality", prompt: "Give me an overview of data quality, missing values and duplicates" },
    { icon: <ShieldAlert className="size-4" />, title: "Find anomalies", prompt: "Find outliers and unusual rows in this dataset" },
  ];
  if (numeric.length && categorical.length) {
    list.splice(1, 0, { icon: <BarChart3 className="size-4" />, title: `Chart ${numeric[0]} by ${categorical[0]}`, prompt: `Plot average ${numeric[0]} by ${categorical[0]}` });
  } else if (numeric.length) {
    list.splice(1, 0, { icon: <BarChart3 className="size-4" />, title: `Distribution of ${numeric[0]}`, prompt: `Plot the distribution of ${numeric[0]}` });
  }
  if (numeric.length >= 2) {
    list.push({ icon: <FlaskConical className="size-4" />, title: "Correlation matrix", prompt: `Test the correlation between ${numeric.slice(0, 4).join(", ")}` });
  } else if (numeric.length === 1) {
    list.push({ icon: <FlaskConical className="size-4" />, title: `Is ${numeric[0]} normal?`, prompt: `Test normality of ${numeric[0]}` });
  }
  return list.slice(0, 4);
}

export default function ChatView({ dataset, messages, sending, onSend, model, onOpenModel, draft, onDraft }: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const prompts = useMemo(() => suggestions(dataset), [dataset]);
  const meta = modelMeta(model.status, model.apiOnline);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    if (!sending) return;
    setElapsed(0);
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [sending]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "0px";
    input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
  }, [draft]);

  useEffect(() => inputRef.current?.focus(), []);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const question = draft.trim();
    if (!question || sending) return;
    onSend(question);
    onDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  const empty = messages.length === 0 && !sending;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
          {empty ? (
            <div className="pt-6 text-center sm:pt-14 animate-fade-up">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-[#a78bfa] text-white shadow-[0_8px_24px_-6px] shadow-accent/50">
                <Sparkles className="size-5" />
              </div>
              <h2 className="mt-5 text-2xl font-semibold tracking-tight">What would you like to know?</h2>
              <p className="mt-2 text-sm text-muted">
                Ask about <span className="font-medium text-fg">{dataset.filename}</span> in plain English, or paste a <code className="rounded bg-surface-2 px-1 font-mono text-xs">```sql</code> SELECT query.
              </p>
              <div className="mt-8 grid gap-2.5 text-left sm:grid-cols-2">
                {prompts.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => onSend(item.prompt)}
                    disabled={sending}
                    className="group flex items-start gap-3 rounded-xl bg-surface p-3.5 ring-1 ring-line shadow-soft transition hover:-translate-y-0.5 hover:ring-accent/40 hover:shadow-card"
                  >
                    <span className="mt-0.5 text-muted transition group-hover:text-accent">{item.icon}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{item.prompt}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((message, index) => (
                <Message key={index} message={message} onRetry={message.question ? () => onSend(message.question!) : undefined} />
              ))}
              {sending && <Thinking elapsed={elapsed} />}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 bg-gradient-to-t from-bg via-bg to-transparent px-4 pt-2 pb-4 sm:px-6">
        <form onSubmit={submit} className="mx-auto w-full max-w-3xl">
          <div className="rounded-2xl bg-surface p-2 ring-1 ring-line-strong shadow-card">
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              onChange={(event) => onDraft(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={sending ? "Working on your question…" : "Ask a question about your data…"}
              className="block max-h-[180px] w-full resize-none border-0 bg-transparent px-2.5 py-2 text-[15px] shadow-none outline-none ring-0 placeholder:text-subtle focus:outline-none focus:ring-0 focus-visible:outline-none"
            />
            <div className="flex items-center justify-between gap-2 px-1 pt-1">
              <button type="button" onClick={onOpenModel} className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs text-muted transition hover:bg-surface-2 hover:text-fg">
                <StatusDot tone={meta.tone} pulse={meta.pulse} />
                <span className="font-mono">{model.status?.model ?? "model"}</span>
                <span className="text-subtle">· {meta.label}</span>
              </button>
              <div className="flex items-center gap-3">
                <span className="hidden items-center gap-1 text-[11px] text-subtle sm:flex">
                  <Kbd>Enter</Kbd> send · <Kbd>Shift</Kbd>+<Kbd>Enter</Kbd> newline
                </span>
                <button
                  type="submit"
                  aria-label={sending ? "Working" : "Send"}
                  disabled={sending || !draft.trim()}
                  className={cn(
                    "flex size-8 items-center justify-center rounded-lg transition",
                    sending ? "bg-accent-soft text-accent" : "bg-accent text-accent-fg hover:bg-accent-hover disabled:bg-surface-3 disabled:text-subtle",
                  )}
                >
                  {sending ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" strokeWidth={2.5} />}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function Message({ message, onRetry }: { message: ChatMessage; onRetry?: () => void }) {
  const [copied, setCopied] = useState(false);

  if (message.role === "user") {
    return (
      <div className="flex justify-end animate-fade-up">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] whitespace-pre-wrap text-accent-fg shadow-soft">{message.content}</div>
      </div>
    );
  }

  if (message.role === "error") {
    return (
      <div className="flex gap-3 animate-fade-up">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger">
          <AlertCircle className="size-4" />
        </div>
        <div className="min-w-0 flex-1 rounded-xl bg-danger-soft px-4 py-3 ring-1 ring-danger/20">
          <p className="text-sm font-medium text-danger">Analysis failed</p>
          <p className="mt-0.5 text-[13px] text-fg/80">{message.content}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-danger hover:underline">
              <RotateCcw className="size-3" /> Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div className="group flex gap-3 animate-fade-up">
      <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-[#a78bfa] text-white">
        <Sparkles className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        {message.result && (
          <div className="mb-2">
            <MethodBadge method={message.result.method} />
          </div>
        )}
        <div className="markdown">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
        </div>
        {message.result && <AnalysisResultView result={message.result} />}
        <div className="mt-2 flex opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <button type="button" onClick={copy} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-fg">
            {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    </div>
  );
}

const THINKING_STEPS = ["Reading your question", "Planning the analysis", "Crunching the numbers", "Writing the answer"];

function Thinking({ elapsed }: { elapsed: number }) {
  // The request is a single call, so steps advance on a timer as a progress cue
  const step = elapsed < 3 ? 0 : elapsed < 8 ? 1 : elapsed < 14 ? 2 : 3;
  return (
    <div className="flex gap-3 animate-fade-up" role="status" aria-live="polite">
      <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-[#a78bfa] text-white">
        <Loader2 className="size-3.5 animate-spin" />
      </div>
      <div className="min-w-0 flex-1 rounded-xl bg-surface px-4 py-3 ring-1 ring-line shadow-soft">
        <div className="flex items-center gap-2 text-sm font-medium">
          <span className="flex gap-1">
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="size-1.5 rounded-full bg-accent animate-breathe" style={{ animationDelay: `${dot * 160}ms` }} />
            ))}
          </span>
          {THINKING_STEPS[step]}…
          <span className="ml-auto tabular-nums text-xs font-normal text-subtle">{elapsed}s</span>
        </div>
        <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-surface-3 progress-indeterminate" />
        <ol className="mt-3 space-y-1.5">
          {THINKING_STEPS.map((label, index) => (
            <li key={label} className={cn("flex items-center gap-2 text-xs transition", index < step ? "text-muted" : index === step ? "text-fg" : "text-subtle")}>
              {index < step ? (
                <Check className="size-3 text-success" />
              ) : index === step ? (
                <Loader2 className="size-3 animate-spin text-accent" />
              ) : (
                <span className="size-3 rounded-full ring-1 ring-line-strong ring-inset" />
              )}
              {label}
            </li>
          ))}
        </ol>
        {elapsed >= 25 && <p className="mt-3 text-xs text-subtle">Local models can take a minute, especially on the first question while the model loads.</p>}
      </div>
    </div>
  );
}
