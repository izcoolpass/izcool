"use client";

import { KeyRound } from "lucide-react";
import { useActionState, useEffect } from "react";
import { Form } from "react-aria-components";
import { Button } from "@/shared/ui/button";
import { FormError, fieldErrors, type FormState } from "@/shared/ui/form-status";
import { TextField } from "@/shared/ui/text-field";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** One code field and one button: the app code at login, a recovery code, or the proof for "new codes". */
export function CodeForm({ action, label, description, submitLabel, kind = "totp", hidden = {}, onSuccess }: {
  action: Action;
  label: string;
  description?: string;
  submitLabel: string;
  kind?: "totp" | "recovery";
  hidden?: Record<string, string>;
  /** Called with the action's data when it succeeds without navigating away. */
  onSuccess?: (data: unknown) => void;
}) {
  const [state, submit, pending] = useActionState(action, null);
  useEffect(() => {
    if (state?.success) onSuccess?.(state.data);
  }, [state, onSuccess]);
  const totp = kind === "totp";
  return (
    <Form action={submit} className="flex flex-col gap-4">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <FormError state={state} />
      <TextField
        name="code"
        label={label}
        {...(description ? { description } : {})}
        size="lg"
        autoFocus
        spellCheck="false"
        autoComplete={totp ? "one-time-code" : "off"}
        inputMode={totp ? "numeric" : "text"}
        {...(totp ? { maxLength: 7 } : { maxLength: 20 })}
        leadingIcon={<KeyRound />}
        errors={fieldErrors(state, "code")}
      />
      <Button type="submit" size="lg" block loading={pending}>
        {submitLabel}
      </Button>
    </Form>
  );
}
