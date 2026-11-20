"use client";

import { Lock } from "lucide-react";
import { useActionState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { FormError, fieldErrors, type FormState } from "@/shared/ui/form-status";
import { keepFormSubmit } from "@/shared/ui/keep-form";
import { MaskedField } from "@/shared/ui/masked-field";
import { TextField } from "@/shared/ui/text-field";
import { toast } from "@/shared/ui/toast-store";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** The login e-mail: wraps instead of clipping, and looks read-only (no input chrome, lock icon). */
function ReadOnlyEmail({ email }: { email: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p id="email-label" className="flex items-baseline justify-between gap-2 text-sm font-medium leading-[18px]">
        E-mail de acesso
        <span className="text-label-sm font-normal text-muted-foreground">Somente leitura</span>
      </p>
      <p className="flex items-start gap-2 rounded-control border border-dashed border-border bg-subtle px-3 py-2.5 text-body-md text-subtle-foreground">
        <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{email}</span>
      </p>
      <p className="text-label-sm text-muted-foreground">É com ele que você entra. Para trocar, fale com a plataforma.</p>
    </div>
  );
}

/** The person's name and phone. The e-mail is the login: shown, not editable here. */
export function AccountProfileForm({ action, fullName, email, phone }: { action: Action; fullName: string; email: string; phone: string }) {
  const [state, submit, pending] = useActionState(async (previous: FormState, data: FormData) => {
    const result = await action(previous, data);
    if (result?.success) toast.success("Dados salvos.");
    return result;
  }, null);
  const [, startTransition] = useTransition();
  return (
    <form onSubmit={keepFormSubmit(submit, startTransition)} className="flex flex-col gap-4">
      <FormError state={state} />
      <TextField name="fullName" label="Nome" autoComplete="name" defaultValue={fullName} errors={fieldErrors(state, "fullName")} />
      <MaskedField mask="phone" name="phone" label="Seu telefone" optional description="Só para a plataforma falar com você." autoComplete="tel-national" defaultValue={phone} errors={fieldErrors(state, "phone")} />
      <ReadOnlyEmail email={email} />
      <Button type="submit" loading={pending} className="self-start">
        Salvar dados
      </Button>
    </form>
  );
}
