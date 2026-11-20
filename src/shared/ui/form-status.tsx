import type { ReactNode } from "react";
import type { Result } from "@/shared/kernel/result";
import { Alert } from "./alert";

export type FormState = Result<unknown> | null;

/** Field errors of a failed action, by field name. */
export function fieldErrors(state: FormState, name: string): string[] | undefined {
  return state && !state.success ? state.error.fields?.[name] : undefined;
}

/**
 * The form-level message of a failed action. Field-only validation failures are shown next to the
 * fields instead, so this renders nothing for them.
 */
export function FormError({ state, title = "Não foi possível continuar", children }: { state: FormState; title?: string; children?: ReactNode }) {
  if (!state || state.success) return null;
  const { code, message, fields } = state.error;
  const fieldOnly = code === "VALIDATION_FAILED" && fields && !fields._form && Object.keys(fields).length > 0;
  if (fieldOnly) return null;
  return (
    <Alert tone={code === "RATE_LIMITED" ? "warning" : "danger"} title={title}>
      {message}
      {children}
    </Alert>
  );
}
