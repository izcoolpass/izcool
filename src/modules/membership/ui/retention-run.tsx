"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import type { Result } from "@/shared/kernel/result";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { FormError } from "@/shared/ui/form-status";
import { formatInteger } from "@/shared/ui/format";
import { toast } from "@/shared/ui/toast-store";
import type { RetentionReport } from "../application/erasure";

type RunAction = () => Promise<Result<RetentionReport>>;

const cards = (n: number) => (n === 1 ? "1 cadastro" : `${formatInteger(n)} cadastros`);

/** What a finished run left to do: files the bucket refused, or candidates beyond one run. */
function Leftovers({ report }: { report: RetentionReport }) {
  if (report.filesPending === 0 && report.accountsPending === 0 && !report.remaining) return null;
  return (
    <Alert tone="warning" title="O expurgo não terminou tudo">
      {report.remaining ? <p>Ainda há cadastros vencidos: cada rodada apaga no máximo 100. Rode de novo.</p> : null}
      {report.filesPending > 0 ? <p>{formatInteger(report.filesPending)} arquivo(s) de foto não saíram do armazenamento. Os dados já foram apagados; avise o suporte.</p> : null}
      {report.accountsPending > 0 ? <p>{formatInteger(report.accountsPending)} conta(s) de acesso não foram apagadas do login. Os cadastros já foram apagados; avise o suporte.</p> : null}
    </Alert>
  );
}

/** "Apagar os N cadastros vencidos" behind a confirmation (D60: manual in the pilot). */
export function RetentionRun({ count, action }: { count: number; action: RunAction }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<Result<RetentionReport> | null>(null);
  const [pending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      const result = await action();
      setState(result);
      if (result.success) {
        setOpen(false);
        toast.success(result.data.erased === 0 ? "Nenhum cadastro precisou ser apagado." : `${cards(result.data.erased)} apagado(s).`);
      }
    });

  const label = count === 1 ? "Apagar o cadastro vencido" : `Apagar os ${formatInteger(count)} cadastros vencidos`;
  return (
    <div className="flex flex-col gap-3">
      {state?.success ? <Leftovers report={state.data} /> : null}
      {count > 0 ? (
        <div>
          <Button variant="danger" onPress={() => setOpen(true)}>
            <Trash2 aria-hidden />
            {label}
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        title={`Apagar ${cards(count)} de vez?`}
        description="Não dá para desfazer."
        confirmLabel="Apagar cadastros"
        pending={pending}
        onConfirm={run}
      >
        <div className="flex flex-col gap-3 text-body-md">
          <FormError state={state} title="Não foi possível apagar" />
          <p>Saem o cadastro, a foto, os dados de aluno ou funcionário e os dependentes ligados a cada um.</p>
          <p>Fica só a lápide, com uma marca cifrada do CPF (nunca o CPF), e o histórico de validações, sem dono.</p>
        </div>
      </ConfirmDialog>
    </div>
  );
}
