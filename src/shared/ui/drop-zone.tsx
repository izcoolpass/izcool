"use client";

import { Upload } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button as AriaButton, DropZone as AriaDropZone, FileTrigger, type FileDropItem } from "react-aria-components";
import { cn } from "./cn";

export interface DropZoneProps {
  /** Name of the hidden file input submitted with the form. */
  name: string;
  /** MIME types and/or extensions (".csv"). Browsers report CSV inconsistently, so extensions count. */
  accept: readonly string[];
  maxBytes: number;
  title: ReactNode;
  hint: ReactNode;
  onFile?: (file: File | null) => void;
  errors?: string[] | undefined;
  formatError?: string;
}

/**
 * Dashed drop area (manual § Upload). The chosen file is placed into a real <input type=file>
 * so plain Server Action forms receive it. Size/type checks here are UX only — the server
 * sniffs magic bytes and re-encodes every upload (V16).
 */
export function DropZone({ name, accept, maxBytes, title, hint, onFile, errors, formatError = "Formato não aceito. Envie JPG, PNG ou WebP." }: DropZoneProps) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  const take = (file: File | null) => {
    setClientError(null);
    const accepted = (f: File) => accept.includes(f.type) || accept.some((a) => a.startsWith(".") && f.name.toLowerCase().endsWith(a));
    if (file && !accepted(file)) return setClientError(formatError);
    if (file && file.size > maxBytes) return setClientError(`Arquivo grande demais. O limite é ${Math.round(maxBytes / 1024 / 1024)} MB.`);
    if (input.current) {
      const dt = new DataTransfer();
      if (file) dt.items.add(file);
      input.current.files = dt.files;
    }
    setFileName(file?.name ?? null);
    onFile?.(file);
  };

  const messages = clientError ? [clientError] : (errors ?? []);
  return (
    <div className="flex flex-col gap-2">
      <AriaDropZone
        getDropOperation={(types) => (accept.some((t) => types.has(t)) || accept.some((a) => a.startsWith(".")) ? "copy" : "cancel")}
        onDrop={async (e) => {
          const item = e.items.find((i): i is FileDropItem => i.kind === "file");
          take(item ? await item.getFile() : null);
        }}
        className={cn(
          "flex flex-col items-center gap-2 rounded-card border-[1.5px] border-dashed border-border-strong bg-subtle px-5 py-8 text-center text-sm text-subtle-foreground transition-colors",
          "data-drop-target:border-brand data-drop-target:bg-brand-soft data-drop-target:text-brand-soft-foreground",
          messages.length > 0 && "border-denied-fill",
        )}
      >
        <Upload aria-hidden className="size-7 text-brand-text" />
        <FileTrigger acceptedFileTypes={[...accept]} onSelect={(files) => take(files?.[0] ?? null)}>
          <AriaButton className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-text underline underline-offset-2 outline-none data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-focus">
            {title}
          </AriaButton>
        </FileTrigger>
        <p>{fileName ? `Selecionado: ${fileName}` : hint}</p>
      </AriaDropZone>
      <input ref={input} type="file" name={name} accept={accept.join(",")} hidden tabIndex={-1} aria-hidden />
      {messages.length > 0 ? (
        <p role="alert" className="text-[13px] text-denied">
          {messages.join(" ")}
        </p>
      ) : null}
    </div>
  );
}
