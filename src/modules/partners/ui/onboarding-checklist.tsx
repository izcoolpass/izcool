import { Circle, CircleCheck, Rocket } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Alert } from "@/shared/ui/alert";
import { ButtonLink } from "@/shared/ui/button-link";
import { Card, CardHeader } from "@/shared/ui/card";
import { ProgressBar } from "@/shared/ui/feedback";
import type { Onboarding } from "../domain/onboarding";
import { FirstStepsToast } from "./first-steps-toast-effect";

/** The store's first steps: how far along it is, what each open step needs, and one button for the next one. */
export function OnboardingChecklist({ onboarding, partnerId }: { onboarding: Onboarding; partnerId?: string }) {
  const { steps, doneCount, next } = onboarding;
  return (
    <Card aria-labelledby="primeiros-passos">
      {partnerId ? <FirstStepsToast partnerId={partnerId} allDone={next === null} /> : null}
      <CardHeader
        id="primeiros-passos"
        title="Primeiros passos"
        description={next ? `${doneCount} de ${steps.length} passos feitos. Falta pouco para registrar o primeiro desconto.` : "Tudo pronto: a loja já pode registrar descontos."}
      />
      <div className="mt-3">
        <ProgressBar label="Passos feitos" value={doneCount} max={steps.length} />
      </div>
      <ul className="mt-3 flex flex-col divide-y divide-border">
        {steps.map((step) => (
          <li key={step.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            {step.done ? <CircleCheck aria-hidden className="size-5 shrink-0 text-approved" /> : <Circle aria-hidden className="size-5 shrink-0 text-subtle-foreground" />}
            <div className="min-w-48 flex-1">
              <Link href={step.href as Route} className={step.done ? "text-body-md text-muted-foreground no-underline hover:underline" : "text-body-md font-semibold no-underline hover:underline"}>
                {step.label}
                <span className="sr-only">{step.done ? " (feito)" : " (pendente)"}</span>
              </Link>
              {step.done ? null : <p className="text-body-md text-muted-foreground">{step.hint}</p>}
            </div>
            {step.id === next?.id ? <ButtonLink href={step.href as Route} size="sm">Fazer agora</ButtonLink> : null}
          </li>
        ))}
      </ul>
      {next ? null : (
        <Alert
          tone="success"
          title="A loja está pronta"
          className="mt-3"
          action={<ButtonLink href="/parceiro/balcao" size="sm"><Rocket aria-hidden />Abrir o balcão</ButtonLink>}
        >
          Quando um aluno chegar, abra o turno com o PIN do atendente e registre o desconto.
        </Alert>
      )}
    </Card>
  );
}
