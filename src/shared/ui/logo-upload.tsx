"use client";

import { CircleAlert, ImageUp, Trash2 } from "lucide-react";
import { useActionState } from "react";
import { Form } from "react-aria-components";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { withSuccessToast } from "@/shared/ui/action-toast";
import { FormError, fieldErrors, type FormState } from "@/shared/ui/form-status";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

export interface LogoUploadCopy {
  title: string;
  help: string;
  alt: string;
  updated: string;
}

/** D91 — the logo goes through the server pipeline; shown whole on a white tile. Used by schools and stores. */
export function LogoUpload({ logoUrl, upload, remove, disabled, copy, note }: { logoUrl: string | null; upload: Action; remove: Action; disabled: boolean; copy: LogoUploadCopy; note?: string }) {
  const [sent, send, sending] = useActionState(upload, null);
  const [removed, drop, dropping] = useActionState(withSuccessToast(remove, "Logo removido."), null);
  const problem = fieldErrors(sent, "logo");
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm leading-[18px] font-medium">{copy.title}</p>
      <p id="logo-help" className="text-[13px] leading-[18px] text-muted-foreground">{copy.help}</p>
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-control bg-white ring-1 ring-border">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- private logo checked per request (D91); the optimizer would cache it for everyone
            <img src={logoUrl} alt={copy.alt} className="size-full object-contain p-1" />
          ) : (
            <span className="text-label-sm text-subtle-foreground">Sem logo</span>
          )}
        </span>
        {disabled ? (
          note ? <p className="text-[13px] leading-[18px] text-muted-foreground">{note}</p> : null
        ) : (
          <div className="flex flex-wrap gap-2">
            <Form action={send} className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="logo-file">Arquivo do logo</label>
              <input id="logo-file" name="logo" type="file" aria-describedby="logo-help" accept="image/png,image/jpeg,image/webp" required className="max-w-56 text-label-sm file:mr-2 file:min-h-11 file:rounded-control file:border-0 file:bg-subtle file:px-3 file:font-semibold" />
              <Button type="submit" variant="secondary" loading={sending}>
                <ImageUp aria-hidden />
                {logoUrl ? "Trocar logo" : "Enviar logo"}
              </Button>
            </Form>
            {logoUrl ? (
              <Form action={drop}>
                <Button type="submit" variant="danger-ghost" loading={dropping}>
                  <Trash2 aria-hidden />
                  Remover
                </Button>
              </Form>
            ) : null}
          </div>
        )}
      </div>
      {problem?.length ? (
        <p role="alert" className="flex items-start gap-1.5 text-[13px] leading-[18px] text-denied">
          <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          {problem.join(" ")}
        </p>
      ) : null}
      <FormError state={sent} title="Não foi possível enviar o logo" />
      <FormError state={removed} title="Não foi possível remover o logo" />
      {sent?.success ? <Alert tone="success" title="Logo atualizado">{copy.updated}</Alert> : null}
    </div>
  );
}
