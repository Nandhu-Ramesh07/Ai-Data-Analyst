import type { ReactNode } from "react";
import { AlertTriangle, ArrowRight, Columns3, Copy, Hash, Rows3, Sparkles, Type } from "lucide-react";

import type { Dataset } from "../../api/client";
import { cn, compactNumber, formatNumber } from "../../lib/format";
import DataTable from "../DataTable";
import { Badge, Button, Card, CardHeader } from "../ui";

interface OverviewProps {
  dataset: Dataset;
  onAsk: (question?: string) => void;
  onViewData: () => void;
}

export default function OverviewView({ dataset, onAsk, onViewData }: OverviewProps) {
  const { profile } = dataset;
  const totalCells = profile.rows * profile.columns;
  const missingCells = Object.values(profile.missing_values).reduce((sum, value) => sum + value, 0);
  const completeness = totalCells ? 1 - missingCells / totalCells : 1;
  const warnings = profile.quality_warnings ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 animate-fade-up">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{dataset.filename}</h1>
          <p className="mt-1 text-sm text-muted">
            {formatNumber(profile.rows)} rows · {profile.columns} columns · profiled automatically
          </p>
        </div>
        <Button variant="primary" icon={<Sparkles className="size-4" />} onClick={() => onAsk()}>
          Ask about this data
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Rows3 className="size-4" />} label="Rows" value={compactNumber(profile.rows)} hint={formatNumber(profile.rows)} delay={0} />
        <Stat icon={<Columns3 className="size-4" />} label="Columns" value={String(profile.columns)} hint={`${profile.numeric_columns.length} numeric · ${profile.categorical_columns.length} text`} delay={40} />
        <Stat
          icon={<Copy className="size-4" />}
          label="Duplicate rows"
          value={formatNumber(profile.duplicates)}
          hint={profile.rows ? `${((profile.duplicates / profile.rows) * 100).toFixed(1)}% of rows` : ""}
          tone={profile.duplicates > 0 ? "warning" : undefined}
          delay={80}
        />
        <Stat
          label="Completeness"
          value={`${(completeness * 100).toFixed(1)}%`}
          hint={`${formatNumber(missingCells)} missing cells`}
          tone={completeness < 0.9 ? "warning" : "success"}
          ring={completeness}
          delay={120}
        />
      </div>

      {warnings.length > 0 && (
        <div className="rounded-2xl bg-warning-soft p-4 ring-1 ring-warning/25 animate-fade-up">
          <p className="flex items-center gap-2 text-sm font-medium text-warning">
            <AlertTriangle className="size-4" /> {warnings.length} quality {warnings.length === 1 ? "warning" : "warnings"}
          </p>
          <ul className="mt-2 space-y-1 pl-6 text-[13px] text-fg/80">
            {warnings.map((warning) => (
              <li key={warning} className="list-disc marker:text-warning">{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <Card className="animate-fade-up">
        <CardHeader title="Columns" description="Type, cardinality and completeness for every field" />
        <div className="grid gap-px overflow-hidden rounded-b-2xl bg-line sm:grid-cols-2 xl:grid-cols-3">
          {profile.column_names.map((column) => {
            const numeric = profile.numeric_columns.includes(column);
            const missingPct = profile.missing_percentages[column] ?? 0;
            const info = profile.column_profiles?.[column];
            return (
              <div key={column} className="bg-surface p-4">
                <div className="flex items-center gap-2">
                  <span className={cn("flex size-6 items-center justify-center rounded-md", numeric ? "bg-info-soft text-info" : "bg-accent-soft text-accent")}>
                    {numeric ? <Hash className="size-3.5" /> : <Type className="size-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium" title={column}>{column}</span>
                  <span className="font-mono text-[11px] text-subtle">{profile.dtypes[column]}</span>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-3">
                    <div className={cn("h-full rounded-full", missingPct > 20 ? "bg-warning" : "bg-success")} style={{ width: `${100 - missingPct}%` }} />
                  </div>
                  <span className="w-12 text-right text-[11px] text-muted tabular-nums">{(100 - missingPct).toFixed(0)}%</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-muted">
                  <span>{info ? `${formatNumber(info.distinct)} distinct` : numeric ? "Numeric" : "Categorical"}</span>
                  {info?.sample_values?.length ? (
                    <span className="ml-3 truncate font-mono text-[11px] text-subtle" title={info.sample_values.join(", ")}>
                      {info.sample_values.slice(0, 3).join(", ")}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="animate-fade-up">
        <CardHeader
          title="Preview"
          description="First rows of the dataset"
          actions={
            <Button size="sm" variant="ghost" onClick={onViewData}>
              Explore <ArrowRight className="size-3.5" />
            </Button>
          }
        />
        <div className="p-4">
          <DataTable table={dataset.preview} rowNumbers maxHeight="20rem" />
        </div>
      </Card>
    </div>
  );
}

function Stat({ icon, label, value, hint, tone, ring, delay }: { icon?: ReactNode; label: string; value: string; hint?: string; tone?: "warning" | "success"; ring?: number; delay: number }) {
  return (
    <div className="animate-fade-up" style={{ animationDelay: `${delay}ms` }}>
    <Card className="h-full p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13px] text-muted">
            {icon}
            {label}
          </p>
          <p className="mt-2 text-[28px] leading-none font-semibold tracking-tight tabular-nums">{value}</p>
          {hint && <p className="mt-2 truncate text-xs text-subtle">{hint}</p>}
        </div>
        {ring != null && <Ring value={ring} tone={tone ?? "success"} />}
        {ring == null && tone === "warning" && <Badge tone="warning">Review</Badge>}
      </div>
    </Card>
    </div>
  );
}

function Ring({ value, tone }: { value: number; tone: "warning" | "success" }) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg viewBox="0 0 40 40" className="size-11 shrink-0 -rotate-90">
      <circle cx="20" cy="20" r={radius} fill="none" strokeWidth="4" className="stroke-surface-3" />
      <circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - value)}
        className={cn("transition-[stroke-dashoffset] duration-700", tone === "warning" ? "stroke-warning" : "stroke-success")}
      />
    </svg>
  );
}
