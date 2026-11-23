"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { FormError, type FormState } from "@/shared/ui/form-status";

export interface AcceptanceItem {
  /** `docType|version`: what the person says they read. */
  key: string;
  title: string;
  /** The server-rendered text, shown in a scrollable region. */
  content: ReactNode;
}

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** One "Li e aceito" per document; the server re-checks that every pending version is among them. */
export function AcceptanceForm({ action, items, next }: { action: Action; items: AcceptanceItem[]; next: string | null }) {
  const [state, submit, pending] = useActionState(action, null);
  return (
    <form action={submit} className="flex flex-col gap-6">
      <FormError state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {items.map((item) => (
        <section key={item.key} aria-labelledby={`aceite-${item.key.split("|")[0]}`} className="flex flex-col gap-3">
          <h2 id={`aceite-${item.key.split("|")[0]}`} className="text-title-md">
            {item.title}
          </h2>
          <div
            role="region"
            aria-label={`Texto de ${item.title}`}
            // Keyboard users must be able to scroll the text.
            tabIndex={0}
            className="max-h-72 overflow-y-auto rounded-card border border-border bg-card p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {item.content}
          </div>
          <Checkbox name="doc" value={item.key} isRequired>
            Li e aceito
          </Checkbox>
        </section>
      ))}
      <Button type="submit" size="lg" block loading={pending}>
        Aceitar e continuar
      </Button>
    </form>
  );
}
