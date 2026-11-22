"use client";

import { useActionState, useState } from "react";
import { Form } from "react-aria-components";
import { DEMO_PERSONAS } from "@/shared/domain/demo";
import { Button } from "@/shared/ui/button";
import { FormError, type FormState } from "@/shared/ui/form-status";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** D121 — one button per demo persona. The form sends the persona key only, never an e-mail or a password. */
export function DemoLoginForm({ action }: { action: Action }) {
  const [state, submit, pending] = useActionState(action, null);
  const [choice, setChoice] = useState<string | null>(null);
  return (
    <Form action={submit} className="flex flex-col gap-3">
      <FormError state={state} title="Não foi possível entrar" />
      {DEMO_PERSONAS.map((persona) => (
        <Button
          key={persona.key}
          type="submit"
          name="persona"
          value={persona.key}
          size="lg"
          block
          variant={persona.key === "aluno" ? "primary" : "outline"}
          loading={pending && choice === persona.key}
          isDisabled={pending && choice !== persona.key}
          onPress={() => setChoice(persona.key)}
        >
          {persona.label}
        </Button>
      ))}
    </Form>
  );
}
