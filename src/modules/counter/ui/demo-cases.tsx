"use client";

import { FlaskConical, Info } from "lucide-react";
import { maskCpf } from "@/shared/domain/cpf";
import { DEMO_COUNTER_CASES, DEMO_PIN_NOTE } from "@/shared/domain/demo";
import { Button } from "@/shared/ui/button";

/** D122, demo only: the PIN of the demo attendant, shown on the shift-open screen. Icon + text, never colour alone. */
export function DemoPinNote() {
  return (
    <p role="note" className="flex min-h-11 items-center justify-center gap-2 rounded-card bg-brand-soft px-4 py-2 text-center text-body-md font-semibold text-brand-soft-foreground">
      <Info aria-hidden className="size-4 shrink-0" />
      {DEMO_PIN_NOTE}
    </p>
  );
}

/**
 * D122, demo only: "Casos para testar". One button per fixed card; pressing it fills the CPF field.
 * Collapsed by default so it never pushes the field off a phone screen.
 */
export function DemoCases({ onPick }: { onPick: (cpf: string) => void }) {
  return (
    <details className="rounded-card bg-card ring-1 ring-card-ring">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-2 text-body-md font-semibold">
        <FlaskConical aria-hidden className="size-4 shrink-0 text-brand" />
        Casos para testar
      </summary>
      <ul className="flex flex-col gap-2 px-3 pb-3">
        {DEMO_COUNTER_CASES.map((item) => (
          <li key={item.key}>
            <Button variant="secondary" block className="h-auto min-h-11 flex-col items-start gap-0.5 py-2 text-left" onPress={() => onPick(item.cpf)}>
              <span className="text-body-md font-semibold">{item.label}</span>
              <span className="text-label-md font-normal text-muted-foreground">
                {item.expected === item.label ? maskCpf(item.cpf) : `${item.expected} · ${maskCpf(item.cpf)}`}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
