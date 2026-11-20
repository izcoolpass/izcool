"use client";

import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { FieldError, Label, Text } from "react-aria-components";
import { cn } from "./cn";

/** Shared field chrome (manual § Campos): label above, 8px rhythm, help 13px, error with icon. */
export const inputClass = cn(
  "w-full h-11 rounded-control border border-border bg-card px-3 text-base text-foreground",
  "outline-none transition-colors duration-[120ms] placeholder:text-placeholder",
  "hover:border-border-strong data-hovered:border-border-strong",
  "focus:border-focus focus:shadow-[inset_0_0_0_0.5px_var(--focus)] data-focused:border-focus data-focused:shadow-[inset_0_0_0_0.5px_var(--focus)]",
  "aria-invalid:border-denied-fill data-invalid:border-denied-fill",
  "disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed",
  "read-only:bg-subtle read-only:text-subtle-foreground",
);

export function FieldLabel({ children, optional }: { children: ReactNode; optional?: boolean }) {
  return (
    <Label className="text-sm font-medium leading-[18px]">
      {children}
      {optional ? <span className="font-normal text-muted-foreground"> (opcional)</span> : null}
    </Label>
  );
}

export function FieldHelp({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <Text slot="description" className="text-[13px] leading-[18px] text-muted-foreground">
      {children}
    </Text>
  );
}

/** Renders server-side (or client) errors under the control, linked via aria-describedby. */
export function FieldErrors({ errors }: { errors?: string[] | undefined }) {
  return (
    <FieldError className="flex items-start gap-1.5 text-[13px] leading-[18px] text-denied">
      {({ validationErrors }) => {
        const messages = errors && errors.length > 0 ? errors : validationErrors;
        if (messages.length === 0) return null;
        return (
          <>
            <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
            <span>{messages.join(" ")}</span>
          </>
        );
      }}
    </FieldError>
  );
}

export const fieldClass = "flex min-w-0 flex-col gap-2";
