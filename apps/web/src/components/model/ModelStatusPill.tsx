import { ChevronDown } from "lucide-react";

import type { ModelController } from "../../hooks/useModelStatus";
import { cn } from "../../lib/format";
import { StatusDot } from "../ui";
import { modelDetail, modelMeta } from "./modelMeta";

export default function ModelStatusPill({ controller, onOpen }: { controller: ModelController; onOpen: () => void }) {
  const { status, apiOnline } = controller;
  const meta = modelMeta(status, apiOnline);
  const detail = modelDetail(status);
  const showProgress = status?.state === "pulling" && status.progress != null;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex h-9 items-center gap-2.5 overflow-hidden rounded-full bg-surface pr-2.5 pl-3 text-[13px] ring-1 ring-line-strong shadow-soft transition hover:bg-surface-2"
      aria-label={`AI model: ${meta.label}. Open model settings`}
    >
      <StatusDot tone={meta.tone} pulse={meta.pulse} />
      <span className="hidden max-w-40 truncate font-medium sm:inline">{status?.model ?? "AI model"}</span>
      <span className={cn("text-muted", "sm:before:mr-2 sm:before:text-subtle sm:before:content-['·']")}>
        {meta.label}
        {detail && <span className="ml-1 tabular-nums text-subtle">{detail}</span>}
      </span>
      <ChevronDown className="size-3.5 text-subtle transition group-hover:text-muted" />
      {showProgress && (
        <span className="absolute inset-x-0 bottom-0 h-0.5 bg-info/20">
          <span className="block h-full bg-info transition-[width] duration-500" style={{ width: `${(status.progress ?? 0) * 100}%` }} />
        </span>
      )}
    </button>
  );
}
