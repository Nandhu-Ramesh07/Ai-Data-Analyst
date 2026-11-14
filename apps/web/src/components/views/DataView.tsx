import { Sigma, Table2 } from "lucide-react";

import type { Dataset } from "../../api/client";
import DataTable from "../DataTable";
import { Card, CardHeader } from "../ui";

export default function DataView({ dataset }: { dataset: Dataset }) {
  return (
    <div className="space-y-6">
      <div className="animate-fade-up">
        <h1 className="text-2xl font-semibold tracking-tight">Data explorer</h1>
        <p className="mt-1 text-sm text-muted">Sample rows and summary statistics for numeric columns.</p>
      </div>

      <Card className="animate-fade-up">
        <CardHeader icon={<Table2 className="size-4" />} title="Sample rows" description={`Showing ${dataset.preview.rows.length} of ${dataset.profile.rows.toLocaleString()} rows`} />
        <div className="p-4">
          <DataTable table={dataset.preview} rowNumbers />
        </div>
      </Card>

      {dataset.numeric_stats && (
        <Card className="animate-fade-up">
          <CardHeader icon={<Sigma className="size-4" />} title="Numeric statistics" description="count, mean, std, min, quartiles and max" />
          <div className="p-4">
            <DataTable table={dataset.numeric_stats} stickyFirst />
          </div>
        </Card>
      )}
    </div>
  );
}
