"use client";

import type { ReactNode } from "react";
import { Input, TextField as AriaTextField, type TextFieldProps as AriaTextFieldProps } from "react-aria-components";
import { cn } from "./cn";
import { FieldErrors, FieldHelp, FieldLabel, fieldClass, inputClass } from "./field-parts";

export interface TextFieldProps extends Omit<AriaTextFieldProps, "className" | "children" | "isInvalid"> {
  label: ReactNode;
  description?: ReactNode;
  /** Server-side errors for this field (from the action's `fields`). */
  errors?: string[] | undefined;
  optional?: boolean;
  placeholder?: string;
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
  size?: "md" | "lg";
  inputClassName?: string;
  className?: string;
}

/** Text input with label, help and error (manual § Campos). Mark optional fields, not required ones. */
export function TextField({
  label,
  description,
  errors,
  optional,
  placeholder,
  leadingIcon,
  trailing,
  size = "md",
  inputClassName,
  className,
  ...props
}: TextFieldProps) {
  const invalid = Boolean(errors && errors.length > 0);
  return (
    <AriaTextField {...props} isInvalid={invalid} validationBehavior="aria" className={cn(fieldClass, className)}>
      <FieldLabel optional={optional}>{label}</FieldLabel>
      <div className="relative flex items-center">
        {leadingIcon ? (
          <span aria-hidden className="pointer-events-none absolute left-3 text-muted-foreground [&_svg]:size-5">
            {leadingIcon}
          </span>
        ) : null}
        <Input
          placeholder={placeholder}
          className={cn(inputClass, size === "lg" && "h-12 rounded-card", leadingIcon && "pl-10", trailing && "pr-12", inputClassName)}
        />
        {trailing ? <span className="absolute right-1">{trailing}</span> : null}
      </div>
      <FieldHelp>{description}</FieldHelp>
      <FieldErrors errors={errors} />
    </AriaTextField>
  );
}
