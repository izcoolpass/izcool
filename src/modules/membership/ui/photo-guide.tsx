import { Check } from "lucide-react";

const TIPS = [
  "Rosto de frente, centralizado, ocupando boa parte da foto.",
  "Lugar claro, de preferência com luz de frente. Nada de contraluz.",
  "Sem boné, chapéu, capuz ou óculos escuros.",
  "Só você na foto, sem filtro nem edição.",
  "Fundo simples. Uma parede lisa é perfeita.",
] as const;

/** Framing guide shown BEFORE the member picks a file (PRD §4.3). The cut is 4:5 around the face. */
export function PhotoGuide() {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div aria-hidden className="relative mx-auto grid aspect-[4/5] w-28 shrink-0 place-items-center rounded-card bg-subtle ring-1 ring-border">
        <span className="h-3/5 w-1/2 rounded-full border-2 border-dashed border-brand" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-body-md font-semibold">Como tirar a foto certa</p>
        <ul className="flex flex-col gap-1.5 text-body-md">
          {TIPS.map((tip) => (
            <li key={tip} className="flex gap-2">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-approved" />
              {tip}
            </li>
          ))}
        </ul>
        <p className="text-label-sm text-muted-foreground">
          A foto é cortada no formato da carteirinha, com o rosto no centro. Você vê o resultado antes de enviar para a escola.
        </p>
      </div>
    </div>
  );
}
