import type { Cell, Table } from "../api/client";
import { cn } from "../lib/format";

function formatCell(value: Cell) {
  if (value === null || value === "") return <span className="text-subtle">—</span>;
  if (typeof value === "boolean") return <span className="font-mono text-xs">{String(value)}</span>;
  if (typeof value === "number" && !Number.isInteger(value)) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
  }
  if (typeof value === "number") return value.toLocaleString();
  return String(value);
}

interface DataTableProps {
  table: Table;
  maxHeight?: string;
  rowNumbers?: boolean;
  className?: string;
  /** first column rendered as a label column (e.g. describe() index) */
  stickyFirst?: boolean;
}

export default function DataTable({ table, maxHeight = "28rem", rowNumbers, className, stickyFirst }: DataTableProps) {
  return (
    <div className={cn("overflow-auto rounded-xl ring-1 ring-line", className)} style={{ maxHeight }}>
      <table className="min-w-full border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            {rowNumbers && <th className="sticky top-0 z-10 w-10 border-b border-line bg-surface-2 px-3 py-2.5 text-right text-xs font-medium text-subtle">#</th>}
            {table.columns.map((column, index) => (
              <th
                key={index}
                className={cn(
                  "sticky top-0 z-10 border-b border-line bg-surface-2 px-3 py-2.5 text-left text-xs font-medium whitespace-nowrap text-muted",
                  stickyFirst && index === 0 && "left-0 z-20",
                )}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="group">
              {rowNumbers && <td className="border-b border-line px-3 py-2 text-right text-xs text-subtle tabular-nums group-last:border-0">{rowIndex + 1}</td>}
              {row.map((value, cellIndex) => (
                <td
                  key={cellIndex}
                  className={cn(
                    "border-b border-line bg-surface px-3 py-2 whitespace-nowrap transition-colors group-last:border-0 group-hover:bg-surface-2",
                    typeof value === "number" && "text-right font-[450] tabular-nums",
                    stickyFirst && cellIndex === 0 && "sticky left-0 font-medium",
                  )}
                >
                  {formatCell(value)}
                </td>
              ))}
            </tr>
          ))}
          {table.rows.length === 0 && (
            <tr>
              <td colSpan={table.columns.length + (rowNumbers ? 1 : 0)} className="px-3 py-6 text-center text-muted">
                No rows
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
