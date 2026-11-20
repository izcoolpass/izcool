"use client";

import { Ban } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { FormError, fieldErrors, type FormState } from "@/shared/ui/form-status";
import { keepFormSubmit } from "@/shared/ui/keep-form";
import { Modal } from "@/shared/ui/modal";
import { TextareaField } from "@/shared/ui/textarea-field";
import { toast } from "@/shared/ui/toast-store";
import type { ReviewStatus } from "../domain/types";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** Approve in one click; refuse with a reason the store reads (the DB requires it). Any decision can be revisited. */
export function ReviewButtons({ benefitId, approval, title, action }: { benefitId: string; approval: ReviewStatus; title: string; action: Action }) {
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  const [state, run, pending] = useActionState(async (previous: FormState, data: FormData) => {
    const result = await action(previous, data);
    if (result?.success) {
      setOpen(false);
      toast.success(data.get("decision") === "approved" ? "Oferta aprovada." : "Oferta recusada. A loja vê o motivo.");
    }
    return result;
  }, null);

  const approve = () => {
    const data = new FormData();
    data.set("benefitId", benefitId);
    data.set("decision", "approved");
    data.set("note", "");
    startTransition(() => run(data));
  };

  return (
    <>
      {approval !== "approved" ? <Button size="sm" loading={pending && !open} onPress={approve}>Aprovar</Button> : null}
      {approval !== "rejected" ? <Button size="sm" variant="danger-ghost" onPress={() => setOpen(true)}>Recusar</Button> : null}
      {!open && state && !state.success ? <span role="alert" className="max-w-56 text-label-sm text-denied">{state.error.message}</span> : null}
      <Modal isOpen={open} onOpenChange={setOpen} title="Recusar a oferta?" description={title} icon={<Ban />} dismissable={!pending}>
        <form onSubmit={keepFormSubmit(run, startTransition)} className="flex flex-col gap-4">
          <input type="hidden" name="benefitId" value={benefitId} />
          <input type="hidden" name="decision" value="rejected" />
          <FormError state={state} />
          <TextareaField name="note" label="Motivo — a loja lê isto" rows={3} maxLength={280} errors={fieldErrors(state, "note")} description="Diga o que ajustar para a oferta ser aprovada." />
          <div className="flex flex-wrap justify-end gap-2 pb-6">
            <Button variant="secondary" onPress={() => setOpen(false)} isDisabled={pending}>Voltar</Button>
            <Button type="submit" variant="danger" loading={pending}>Recusar oferta</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
