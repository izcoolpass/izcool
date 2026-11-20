"use client";

import { useActionState, useEffect, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import type { ButtonVariantProps } from "@/shared/ui/button-variants";
import { FormError, type FormState } from "@/shared/ui/form-status";
import { toast } from "@/shared/ui/toast-store";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/**
 * A one-button form (Continue, Confirm, Sign out, pick a profile). Hidden fields carry the payload;
 * the pending state disables the button while the action runs.
 */
export function SubmitForm({ action, fields = {}, label, variant, size = "lg", block = true, errorTitle, successMessage }: {
  action: Action;
  fields?: Record<string, string>;
  label: ReactNode;
  variant?: ButtonVariantProps["variant"];
  size?: ButtonVariantProps["size"];
  block?: boolean;
  errorTitle?: string;
  /** Toast shown when the action succeeds without navigating away. */
  successMessage?: string;
}) {
  const [state, submit, pending] = useActionState(action, null);
  useEffect(() => {
    if (state?.success && successMessage) toast.success(successMessage);
  }, [state, successMessage]);
  return (
    <form action={submit} className="flex flex-col gap-3">
      <FormError state={state} {...(errorTitle ? { title: errorTitle } : {})} />
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" variant={variant} size={size} block={block} loading={pending}>
        {label}
      </Button>
    </form>
  );
}
