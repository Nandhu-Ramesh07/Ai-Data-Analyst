import { BrainCircuit, ChartNoAxesCombined, FileText, LockKeyhole } from "lucide-react";

import FileUpload from "../FileUpload";

const FEATURES = [
  { icon: <ChartNoAxesCombined className="size-4" />, title: "Instant profiling", text: "Schema, missing values, duplicates and quality warnings in seconds." },
  { icon: <BrainCircuit className="size-4" />, title: "Ask in plain English", text: "Statistics, anomaly detection, charts and read-only SQL." },
  { icon: <FileText className="size-4" />, title: "Shareable reports", text: "Export any conversation as a polished PDF report." },
  { icon: <LockKeyhole className="size-4" />, title: "Private by design", text: "Runs fully on your machine with a local model." },
];

export default function WelcomeView({ onFile, uploading, error }: { onFile: (file: File) => void; uploading: boolean; error: string | null }) {
  return (
    <div className="relative">
      <div className="bg-grid pointer-events-none absolute inset-x-0 -top-14 h-80" />
      <div className="bg-glow pointer-events-none absolute inset-x-0 -top-14 h-80" />

      <div className="relative mx-auto max-w-3xl px-4 pt-14 pb-16 sm:pt-20">
        <div className="text-center animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-xs font-medium text-muted ring-1 ring-line shadow-soft">
            <span className="size-1.5 rounded-full bg-accent" />
            Local AI data analyst
          </span>
          <h1 className="mt-5 text-4xl font-semibold tracking-[-0.035em] text-balance sm:text-5xl">
            Turn any spreadsheet into
            <span className="bg-gradient-to-r from-accent to-[#c084fc] bg-clip-text text-transparent"> answers</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-pretty text-muted">
            Upload a dataset to get an automated profile, then ask questions. Every calculation runs in trusted Python and SQL on your machine.
          </p>
        </div>

        <div className="mt-10 animate-fade-up [animation-delay:80ms]">
          <FileUpload onFile={onFile} uploading={uploading} error={error} />
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-2">
          {FEATURES.map((feature, index) => (
            <div
              key={feature.title}
              className="flex gap-3 rounded-xl bg-surface/60 p-4 ring-1 ring-line animate-fade-up"
              style={{ animationDelay: `${140 + index * 50}ms` }}
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">{feature.icon}</div>
              <div>
                <p className="text-sm font-medium">{feature.title}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-muted">{feature.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
