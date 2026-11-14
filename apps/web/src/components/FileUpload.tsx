import { forwardRef, useImperativeHandle, useRef, useState, type DragEvent } from "react";
import { FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";

import { cn } from "../lib/format";

const ACCEPTED = [".csv", ".xlsx", ".parquet"];

export interface FileUploadHandle {
  open: () => void;
}

interface FileUploadProps {
  onFile: (file: File) => void;
  uploading: boolean;
  error: string | null;
  /** "hero" renders the large drop zone; "hidden" only exposes the picker */
  variant?: "hero" | "hidden";
}

function isAccepted(file: File) {
  const name = file.name.toLowerCase();
  return ACCEPTED.some((ext) => name.endsWith(ext));
}

const FileUpload = forwardRef<FileUploadHandle, FileUploadProps>(function FileUpload({ onFile, uploading, error, variant = "hero" }, ref) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  useImperativeHandle(ref, () => ({ open: () => inputRef.current?.click() }));

  function handle(file: File | undefined) {
    if (!file) return;
    if (!isAccepted(file)) {
      setLocalError("Unsupported file type. Use CSV, Excel (.xlsx) or Parquet.");
      return;
    }
    setLocalError(null);
    setPending(file.name);
    onFile(file);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    handle(event.dataTransfer.files[0]);
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPTED.join(",")}
      className="hidden"
      onChange={(event) => {
        handle(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  if (variant === "hidden") return input;

  const shownError = localError ?? error;

  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        disabled={uploading}
        className={cn(
          "group relative flex w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl border border-dashed px-6 py-12 text-center transition-all duration-200",
          dragging ? "scale-[1.01] border-accent bg-accent-soft" : "border-line-strong bg-surface hover:border-accent/50 hover:bg-surface-2/60",
          "disabled:cursor-wait",
        )}
      >
        <div
          className={cn(
            "flex size-14 items-center justify-center rounded-2xl bg-surface ring-1 ring-line shadow-card transition-transform duration-200",
            dragging ? "scale-110 text-accent" : "text-muted group-hover:-translate-y-0.5 group-hover:text-accent",
          )}
        >
          {uploading ? <Loader2 className="size-6 animate-spin text-accent" /> : <UploadCloud className="size-6" />}
        </div>
        <div>
          <p className="text-[15px] font-semibold tracking-tight">
            {uploading ? `Profiling ${pending ?? "dataset"}…` : dragging ? "Release to upload" : "Drop your dataset here"}
          </p>
          <p className="mt-1 text-sm text-muted">
            {uploading ? "Reading rows, inferring types and checking quality" : (
              <>
                or <span className="font-medium text-accent">browse files</span> · up to 100 MB
              </>
            )}
          </p>
        </div>
        <div className="flex gap-1.5">
          {["CSV", "XLSX", "PARQUET"].map((format) => (
            <span key={format} className="inline-flex items-center gap-1 rounded-md bg-surface-2 px-2 py-1 text-[11px] font-medium text-muted ring-1 ring-line">
              <FileSpreadsheet className="size-3" />
              {format}
            </span>
          ))}
        </div>
      </button>
      {input}
      {shownError && <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{shownError}</p>}
    </div>
  );
});

export default FileUpload;
