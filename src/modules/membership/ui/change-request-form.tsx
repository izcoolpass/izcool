"use client";

import { useActionState, useState } from "react";
import { Form } from "react-aria-components";
import { Button } from "@/shared/ui/button";
import { FormError, fieldErrors, type FormState } from "@/shared/ui/form-status";
import { MaskedField } from "@/shared/ui/masked-field";
import { SelectField } from "@/shared/ui/select-field";
import { TextField } from "@/shared/ui/text-field";
import { toast } from "@/shared/ui/toast-store";
import { CHANGE_FIELD_LABEL, type ChangeField } from "../domain/change-request";

/** US3.4 — the member asks the school to correct their name or CPF. The school decides. */
export function ChangeRequestForm({ action }: { action: (state: FormState, data: FormData) => Promise<FormState> }) {
  const [field, setField] = useState<ChangeField>("full_name");
  const [sent, setSent] = useState(0);
  const [state, submit, pending] = useActionState(async (previous: FormState, data: FormData) => {
    const result = await action(previous, data);
    if (result?.success) {
      toast.success("Pedido enviado. A escola vai conferir e responder.");
      setSent((n) => n + 1);
    }
    return result;
  }, null);

  return (
    <Form key={sent} action={submit} className="flex flex-col gap-4">
      <FormError state={state} title="Não foi possível enviar o pedido" />
      <SelectField
        name="field"
        label="O que está errado na carteirinha?"
        value={field}
        onChange={(v) => setField(v === "cpf" ? "cpf" : "full_name")}
        options={[
          { value: "full_name", label: CHANGE_FIELD_LABEL.full_name },
          { value: "cpf", label: CHANGE_FIELD_LABEL.cpf },
        ]}
        errors={fieldErrors(state, "field")}
      />
      {field === "cpf" ? (
        <MaskedField key="cpf" mask="cpf" name="value" label="CPF correto" autoComplete="off" errors={fieldErrors(state, "value")} />
      ) : (
        <TextField key="name" name="value" label="Nome completo correto" autoComplete="name" description="Escreva como está no seu documento." errors={fieldErrors(state, "value")} />
      )}
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          Enviar pedido
        </Button>
      </div>
    </Form>
  );
}
