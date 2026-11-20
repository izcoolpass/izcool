import { Share } from "lucide-react";
import type { ReactNode } from "react";
import { Alert } from "../alert";

/** The three iOS steps, shared by the dialog and the "Minha conta" section. */
export function IosSteps({ needsSafari }: { needsSafari: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {needsSafari ? (
        <Alert tone="warning" title="Abra esta página no Safari">
          Neste navegador o iPhone não permite salvar o app. Abra o endereço no Safari e siga os passos.
        </Alert>
      ) : null}
      <ol className="flex flex-col gap-3 text-body-md">
        <Step n={1}>
          Toque em <strong>Compartilhar</strong> <Share aria-hidden className="inline size-4 align-text-bottom" /> na barra do navegador.
        </Step>
        <Step n={2}>
          Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
        </Step>
        <Step n={3}>
          Toque em <strong>Adicionar</strong>. O ícone aparece na tela inicial.
        </Step>
      </ol>
    </div>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-label-md font-semibold text-brand-soft-foreground">
        {n}
      </span>
      <span className="min-w-0 pt-0.5">{children}</span>
    </li>
  );
}
