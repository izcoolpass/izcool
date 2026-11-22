"use client";

import { LogoUpload } from "@/shared/ui/logo-upload";
import type { FormState } from "@/shared/ui/form-status";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

const COPY = {
  title: "Logo da escola",
  help: "PNG, JPG ou WebP com fundo transparente, até 2 MB. O logo aparece inteiro, num quadrado branco.",
  alt: "Logo atual da escola",
  updated: "A carteirinha já mostra o logo novo.",
} as const;

/** D91 — the school logo (the card shows it on a white tile). */
export function LogoForm({ logoUrl, upload, remove, disabled, note }: { logoUrl: string | null; upload: Action; remove: Action; disabled: boolean; note?: string }) {
  return <LogoUpload logoUrl={logoUrl} upload={upload} remove={remove} disabled={disabled} copy={COPY} note={note} />;
}
