import { CheckCircle2, CircleDashed, Hash, Type } from "lucide-react";

import type { Dataset } from "../../api/client";
import { cn, formatNumber } from "../../lib/format";
import { Badge, Card, CardHeader } from "../ui";

export default function QualityView({ dataset }: { dataset: Dataset }) {
  const { profile } = dataset;
  const missing = profile.column_names
    .map((column) => ({ column, count: profile.missing_values[column] ?? 0, pct: profile.missing_percentages[column] ?? 0 }))
    .sort((a, b) => b.pct - a.pct);
  const withMissing = missing.filter((item) => item.count > 0);

  return (
    <div className="space-y-6">
      <div className="animate-fade-up">
        <h1 className="text-2xl font-semibold tracking-tight">Data quality</h1>
        <p className="mt-1 text-sm text-muted">Missing values and inferred types across all columns.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="animate-fade-up xl:col-span-3">
          <CardHeader
            icon={<CircleDashed className="size-4" />}
            title="Missing values"
            description={withMissing.length ? `${withMissing.length} of ${profile.columns} columns have gaps` : "Every column is complete"}
          />
          <div className="divide-y divide-line">
            {withMissing.length === 0 && (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-success">
                <CheckCircle2 className="size-4" /> No missing values found.
              </p>
            )}
            {withMissing.map((item) => (
              <div key={item.column} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_4.5rem] items-center gap-4 px-5 py-2.5">
                <span className="truncate text-[13px] font-medium" title={item.column}>{item.column}</span>
                <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                  <div
                    className={cn("h-full rounded-full", item.pct > 40 ? "bg-danger" : item.pct > 10 ? "bg-warning" : "bg-info")}
                    style={{ width: `${Math.max(item.pct, 1)}%` }}
                  />
                </div>
                <span className="text-right text-xs text-muted tabular-nums">
                  {item.pct.toFixed(1)}% <span className="text-subtle">({formatNumber(item.count)})</span>
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="animate-fade-up xl:col-span-2">
          <CardHeader icon={<Type className="size-4" />} title="Data types" description="Inferred by pandas on load" />
          <ul className="divide-y divide-line">
            {Object.entries(profile.dtypes).map(([column, dtype]) => {
              const numeric = profile.numeric_columns.includes(column);
              return (
                <li key={column} className="flex items-center gap-3 px-5 py-2.5">
                  {numeric ? <Hash className="size-3.5 text-info" /> : <Type className="size-3.5 text-accent" />}
                  <span className="min-w-0 flex-1 truncate text-[13px]">{column}</span>
                  <Badge tone={numeric ? "info" : "accent"} className="font-mono">{dtype}</Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
