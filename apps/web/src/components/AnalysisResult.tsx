import { lazy, Suspense, type ReactNode } from "react";
import { BarChart3, Calculator, ChevronRight, Database, FileText, FlaskConical, Info, MessageSquareText, ScanSearch, ShieldAlert, Sparkles } from "lucide-react";

import type { AnalysisResult as Result } from "../api/client";
import { formatNumber } from "../lib/format";
import DataTable from "./DataTable";
import { Badge, Skeleton } from "./ui";

// recharts is large; load it only when an answer contains a chart
const ChartCard = lazy(() => import("./ChartCard"));

const METHODS: Record<string, { label: string; icon: ReactNode }> = {
  analysis: { label: "Descriptive analysis", icon: <Calculator className="size-3" /> },
  sql: { label: "SQL query", icon: <Database className="size-3" /> },
  statistics: { label: "Statistical test", icon: <FlaskConical className="size-3" /> },
  anomaly: { label: "Anomaly detection", icon: <ShieldAlert className="size-3" /> },
  visualization: { label: "Visualization", icon: <BarChart3 className="size-3" /> },
  profile: { label: "Dataset profile", icon: <ScanSearch className="size-3" /> },
  report: { label: "Report", icon: <FileText className="size-3" /> },
  answer: { label: "Answer", icon: <MessageSquareText className="size-3" /> },
};

const TEST_NAMES: Record<string, string> = {
  shapiro_wilk: "Shapiro–Wilk normality",
  welch_t_test: "Welch two-sample t-test",
  pearson_correlation: "Pearson correlation",
};

export function MethodBadge({ method }: { method: string }) {
  const meta = METHODS[method] ?? { label: method, icon: <Sparkles className="size-3" /> };
  return (
    <Badge tone="accent">
      {meta.icon}
      {meta.label}
    </Badge>
  );
}

export default function AnalysisResult({ result }: { result: Result }) {
  const statistics = result.statistics as
    | { test?: string; statistic?: number; p_value?: number; effect_size?: number; assumptions?: string[] }
    | undefined;
  const hasTest = statistics && typeof statistics.p_value === "number";

  const hasContent = hasTest || result.anomalies || result.notice || result.sql || (result.chart && result.chart.type !== "table") || result.tables.length > 0;
  if (!hasContent) return null;

  return (
    <div className="mt-4 space-y-4">
      {result.notice && (
        <div className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-fg/80">
          <Info className="mt-px size-3.5 shrink-0 text-warning" />
          {result.notice}
        </div>
      )}

      {result.sql && (
        <details className="group/sql rounded-xl bg-surface-2/60 ring-1 ring-line">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs font-medium text-muted select-none hover:text-fg [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 transition group-open/sql:rotate-90" />
            <Database className="size-3" /> Query used
          </summary>
          <pre className="overflow-x-auto border-t border-line px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-fg/90">{result.sql}</pre>
        </details>
      )}

      {hasTest && (
        <div className="rounded-xl bg-surface-2 p-4 ring-1 ring-line">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">{TEST_NAMES[statistics.test ?? ""] ?? statistics.test}</p>
            <Badge tone={statistics.p_value! < 0.05 ? "success" : "neutral"}>
              {statistics.p_value! < 0.05 ? "Significant at α = 0.05" : "Not significant at α = 0.05"}
            </Badge>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Metric label="Statistic" value={formatNumber(statistics.statistic ?? NaN, 4)} />
            <Metric label="p-value" value={statistics.p_value! < 0.0001 ? "< 0.0001" : formatNumber(statistics.p_value!, 4)} />
            {typeof statistics.effect_size === "number" && <Metric label="Effect size (d)" value={formatNumber(statistics.effect_size, 3)} />}
          </div>
          {statistics.assumptions && statistics.assumptions.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {statistics.assumptions.map((assumption) => (
                <span key={assumption} className="rounded-md bg-surface px-2 py-0.5 text-[11px] text-muted ring-1 ring-line">{assumption}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {result.anomalies && (
        <div className="flex items-center gap-4 rounded-xl bg-surface-2 p-4 ring-1 ring-line">
          <div className="flex size-10 items-center justify-center rounded-xl bg-warning-soft text-warning">
            <ShieldAlert className="size-5" />
          </div>
          <div>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{formatNumber(result.anomalies.count)}</p>
            <p className="text-xs text-muted">
              potential anomalies · {result.anomalies.method.replaceAll("_", " ")}
              {result.anomalies.threshold ? ` · ${result.anomalies.threshold}` : ""}
            </p>
          </div>
        </div>
      )}

      {result.chart && result.chart.type !== "table" && (
        <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
          <ChartCard chart={result.chart} />
        </Suspense>
      )}

      {result.tables.map((table, index) => (
        <DataTable key={index} table={table} maxHeight="18rem" />
      ))}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-0.5 font-mono text-sm font-medium tabular-nums">{value}</p>
    </div>
  );
}
