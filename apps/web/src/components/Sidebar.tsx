import type { ReactNode } from "react";
import { BarChart3, ChevronRight, Database, LayoutDashboard, MessageSquarePlus, MessagesSquare, ShieldCheck, Sparkles, Table2, Upload } from "lucide-react";

import type { Conversation } from "../api/client";
import type { ModelController } from "../hooks/useModelStatus";
import { cn } from "../lib/format";
import { modelDetail, modelMeta } from "./model/modelMeta";
import { ProgressBar, StatusDot } from "./ui";

export type View = "overview" | "chat" | "data" | "quality";

interface SidebarProps {
  view: View;
  onView: (view: View) => void;
  hasDataset: boolean;
  filename: string | null;
  conversations: Conversation[];
  conversationId?: string;
  onSelectConversation: (id: string | undefined) => void;
  onUpload: () => void;
  model: ModelController;
  onOpenModel: () => void;
  open: boolean;
  onClose: () => void;
}

const NAV: Array<{ view: View; label: string; icon: ReactNode }> = [
  { view: "overview", label: "Overview", icon: <LayoutDashboard className="size-4" /> },
  { view: "chat", label: "Ask AI", icon: <Sparkles className="size-4" /> },
  { view: "data", label: "Data explorer", icon: <Table2 className="size-4" /> },
  { view: "quality", label: "Data quality", icon: <ShieldCheck className="size-4" /> },
];

export default function Sidebar(props: SidebarProps) {
  const { view, onView, hasDataset, filename, conversations, conversationId, onSelectConversation, onUpload, model, onOpenModel, open, onClose } = props;
  const meta = modelMeta(model.status, model.apiOnline);
  const detail = modelDetail(model.status);
  const state = model.status?.state;

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={onClose} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-line bg-surface transition-transform duration-300 lg:static lg:translate-x-0",
          open ? "translate-x-0 shadow-pop" : "-translate-x-full",
        )}
      >
        {/* Brand */}
        <div className="flex h-14 items-center gap-2.5 px-4">
          <div className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-[#a78bfa] text-white shadow-[0_4px_12px_-2px] shadow-accent/40">
            <BarChart3 className="size-4" strokeWidth={2.5} />
          </div>
          <span className="text-[15px] font-semibold tracking-tight">Analyst</span>
          <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted ring-1 ring-line">LOCAL</span>
        </div>

        <div className="px-3">
          <button
            type="button"
            onClick={onUpload}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] ring-1 ring-line transition hover:bg-surface-2"
          >
            <span className="flex size-6 items-center justify-center rounded-md bg-surface-2 text-muted ring-1 ring-line">
              {hasDataset ? <Database className="size-3.5" /> : <Upload className="size-3.5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{filename ?? "Upload dataset"}</span>
              <span className="block text-[11px] text-muted">{hasDataset ? "Replace dataset" : "CSV, XLSX or Parquet"}</span>
            </span>
          </button>
        </div>

        <nav className="mt-5 space-y-0.5 px-3">
          <p className="mb-1.5 px-2.5 text-[11px] font-medium tracking-wide text-subtle uppercase">Workspace</p>
          {NAV.map((item) => (
            <button
              key={item.view}
              type="button"
              disabled={!hasDataset}
              onClick={() => {
                onView(item.view);
                onClose();
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40",
                view === item.view && hasDataset ? "bg-surface-2 text-fg ring-1 ring-line" : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              <span className={cn(view === item.view && hasDataset && "text-accent")}>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        {hasDataset && (
          <div className="mt-6 flex min-h-0 flex-1 flex-col px-3">
            <div className="mb-1.5 flex items-center justify-between px-2.5">
              <p className="text-[11px] font-medium tracking-wide text-subtle uppercase">Conversations</p>
              <button
                type="button"
                aria-label="New conversation"
                title="New conversation"
                onClick={() => {
                  onSelectConversation(undefined);
                  onView("chat");
                  onClose();
                }}
                className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-fg"
              >
                <MessageSquarePlus className="size-3.5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-2">
              {conversations.length === 0 && <p className="px-2.5 py-1 text-xs text-subtle">No conversations yet</p>}
              {conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => {
                    onSelectConversation(conversation.id);
                    onView("chat");
                    onClose();
                  }}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition",
                    conversation.id === conversationId ? "bg-accent-soft text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
                  )}
                >
                  <MessagesSquare className="size-3.5 shrink-0 opacity-70" />
                  <span className="truncate">{conversation.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {!hasDataset && <div className="flex-1" />}

        {/* Model status card */}
        <div className="border-t border-line p-3">
          <button type="button" onClick={onOpenModel} className="group w-full rounded-xl bg-surface-2 p-3 text-left ring-1 ring-line transition hover:ring-line-strong">
            <div className="flex items-center gap-2">
              <StatusDot tone={meta.tone} pulse={meta.pulse} />
              <span className="text-xs font-medium">{meta.label}</span>
              {detail && <span className="text-xs text-subtle tabular-nums">{detail}</span>}
              <ChevronRight className="ml-auto size-3.5 text-subtle transition group-hover:translate-x-0.5" />
            </div>
            <p className="mt-1 truncate font-mono text-xs text-muted">{model.status?.model ?? "AI model"}</p>
            {(state === "pulling" || state === "loading" || state === "connecting") && (
              <ProgressBar className="mt-2.5 h-1" value={state === "pulling" ? model.status!.progress : null} tone={state === "pulling" ? "info" : "accent"} />
            )}
            {state !== "ready" && !model.busy && (
              <p className="mt-2 text-[11px] font-medium text-accent">{state === "not_installed" ? "Download model →" : "Connect model →"}</p>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
