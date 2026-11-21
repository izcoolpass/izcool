"use client";

import { useActionState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { FormError, fieldErrors, type FormState } from "@/shared/ui/form-status";
import { keepFormSubmit } from "@/shared/ui/keep-form";
import { MaskedField } from "@/shared/ui/masked-field";
import { TextField } from "@/shared/ui/text-field";
import { toast } from "@/shared/ui/toast-store";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** The person's name and phone. The e-mail is the login: it has its own block (AccountEmail). */
export function AccountProfileForm({ action, fullName, phone }: { action: Action; fullName: string; phone: string }) {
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
      <Button type="submit" loading={pending} className="self-start">
        Salvar dados
      </Button>
    </form>
  );
}
