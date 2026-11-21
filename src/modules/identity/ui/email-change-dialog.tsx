"use client";

import { Mail } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { FormError, fieldErrors, type FormState } from "@/shared/ui/form-status";
import { keepFormSubmit } from "@/shared/ui/keep-form";
import { Modal } from "@/shared/ui/modal";
import { PasswordField } from "@/shared/ui/password-field";
import { TextField } from "@/shared/ui/text-field";
import { toast } from "@/shared/ui/toast-store";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/**
 * D115 — the person changes their own login e-mail. Needs the current password; Auth mails a link to
 * the new address and nothing changes until it is opened. One change per 30 days: inside that window
 * the button is disabled and says when the next change opens (`nextAllowedLabel`, dd/mm/aaaa).
 */
export function EmailChangeDialog({ action, nextAllowedLabel }: { action: Action; nextAllowedLabel: string | null }) {
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  const [state, submit, pending] = useActionState(async (previous: FormState, data: FormData) => {
    const result = await action(previous, data);
    if (result?.success) {
      setOpen(false);
      const sentTo = (result.data as { sentTo?: string } | undefined)?.sentTo ?? "o novo e-mail";
      toast.success(`Enviamos um link para ${sentTo}. Abra para confirmar a troca.`);
    }
    return result;
  }, null);

  return (
    <>
      <Button variant="secondary" size="md" className="self-start" isDisabled={nextAllowedLabel !== null} onPress={() => setOpen(true)}>
        Trocar e-mail
      </Button>
      {nextAllowedLabel ? <p className="text-label-sm text-muted-foreground">Próxima troca liberada em {nextAllowedLabel}.</p> : null}
      <Modal isOpen={open} onOpenChange={setOpen} title="Trocar e-mail de acesso" icon={<Mail />} tone="brand" dismissable={!pending}>
        <form onSubmit={keepFormSubmit(submit, startTransition)} className="flex flex-col gap-4">
          <Alert tone="info" title="Confirme pelo novo e-mail">
            Enviaremos um link de confirmação para o novo e-mail. A troca só vale depois que você abrir o link. Você pode trocar o e-mail uma vez a cada 30 dias.
          </Alert>
          <FormError state={state} />
          <TextField name="email" type="email" label="Novo e-mail" autoComplete="email" isRequired errors={fieldErrors(state, "email")} />
          <PasswordField name="currentPassword" label="Senha atual" errors={fieldErrors(state, "currentPassword")} />
          <div className="flex flex-wrap justify-end gap-2 pb-6">
            <Button variant="secondary" onPress={() => setOpen(false)} isDisabled={pending}>
              Voltar
            </Button>
            <Button type="submit" variant="primary" loading={pending}>
              Enviar link de confirmação
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
