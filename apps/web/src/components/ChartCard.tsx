import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { Chart } from "../api/client";
import { useCssVars } from "../hooks/useCssVars";
import { formatNumber } from "../lib/format";

function histogram(values: number[], bins = 20) {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return [{ label: formatNumber(min), value: values.length }];
  const width = (max - min) / bins;
  const counts = new Array(bins).fill(0);
  for (const value of values) counts[Math.min(bins - 1, Math.floor((value - min) / width))] += 1;
  return counts.map((count, index) => ({ label: formatNumber(min + index * width, 2), value: count }));
}

export default function ChartCard({ chart }: { chart: Chart }) {
  const colors = useCssVars(["--accent", "--muted", "--line", "--surface", "--fg", "--line-strong"]);

  const data = useMemo(() => {
    if (chart.type === "histogram") {
      const values = chart.data.rows.map((row) => Number(row[0])).filter(Number.isFinite);
      return histogram(values);
    }
    // Line charts show a full time series; bar charts stay readable at 20 categories
    return chart.data.rows.slice(0, chart.type === "line" ? 200 : 20).map((row) => ({ label: String(row[0]), value: Number(row[1]) }));
  }, [chart]);

  const tick = { fill: colors["--muted"], fontSize: 11 };

  return (
    <div className="rounded-xl bg-surface-2/50 p-4 ring-1 ring-line">
      <p className="text-sm font-medium">{chart.title}</p>
      <p className="text-xs text-muted">{chart.type === "histogram" ? `Frequency of ${chart.x}` : `${chart.y} by ${chart.x}`}</p>
      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          {chart.type === "line" ? (
            <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid vertical={false} stroke={colors["--line"]} />
            <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: colors["--line-strong"] }} interval="preserveStartEnd" minTickGap={12} />
            <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(value: number) => formatNumber(value, 1)} width={56} />
            <Tooltip
              cursor={{ stroke: colors["--line-strong"] }}
              formatter={(value: number) => [formatNumber(value, 3), chart.type === "histogram" ? "Count" : chart.y ?? "Value"]}
              contentStyle={{
                background: colors["--surface"],
                border: `1px solid ${colors["--line-strong"]}`,
                borderRadius: 10,
                fontSize: 12,
                color: colors["--fg"],
                boxShadow: "0 12px 32px -12px rgb(0 0 0 / 0.3)",
              }}
              labelStyle={{ color: colors["--muted"], marginBottom: 2 }}
            />
            <Line type="monotone" dataKey="value" stroke={colors["--accent"]} strokeWidth={2} dot={data.length <= 40} animationDuration={600} />
            </LineChart>
          ) : (
          <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -12 }} barCategoryGap={chart.type === "histogram" ? 1 : "20%"}>
            <CartesianGrid vertical={false} stroke={colors["--line"]} />
            <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: colors["--line-strong"] }} interval="preserveStartEnd" minTickGap={12} />
            <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(value: number) => formatNumber(value, 1)} width={56} />
            <Tooltip
              cursor={{ fill: colors["--line"] }}
              formatter={(value: number) => [formatNumber(value, 3), chart.type === "histogram" ? "Count" : chart.y ?? "Value"]}
              contentStyle={{
                background: colors["--surface"],
                border: `1px solid ${colors["--line-strong"]}`,
                borderRadius: 10,
                fontSize: 12,
                color: colors["--fg"],
                boxShadow: "0 12px 32px -12px rgb(0 0 0 / 0.3)",
              }}
              labelStyle={{ color: colors["--muted"], marginBottom: 2 }}
            />
            <Bar dataKey="value" fill={colors["--accent"]} radius={[4, 4, 0, 0]} maxBarSize={48} animationDuration={600} />
          </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
