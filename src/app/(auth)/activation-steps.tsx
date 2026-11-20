import { Steps } from "@/shared/ui/feedback";

const STEPS = [{ label: "Código da escola" }, { label: "Link no e-mail" }, { label: "Sua senha" }, { label: "Foto" }] as const;

/** Where a student is on the way to the card: code → e-mail link → password → photo. */
export function ActivationSteps({ current }: { current: 0 | 2 }) {
  return (
    <nav aria-label="Etapas da ativação">
      <Steps steps={STEPS} current={current} />
    </nav>
  );
}
