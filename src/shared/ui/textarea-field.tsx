"use client";

import { useState, type ReactNode } from "react";
import { TextArea, TextField as AriaTextField, type TextFieldProps } from "react-aria-components";
import { cn } from "./cn";
import { FieldErrors, FieldHelp, FieldLabel, fieldClass, inputClass } from "./field-parts";

export interface TextareaFieldProps extends Omit<TextFieldProps, "className" | "children" | "isInvalid"> {
  label: ReactNode;
  description?: ReactNode;
  errors?: string[] | undefined;
  optional?: boolean;
  placeholder?: string;
  rows?: number;
  /** Shows a live "n/max" counter when set (e.g. 280 for rejection notes). */
  maxLength?: number;
  className?: string;
}

export function TextareaField({ label, description, errors, optional, placeholder, rows = 4, maxLength, className, defaultValue, onChange, ...props }: TextareaFieldProps) {
  const [length, setLength] = useState(() => (defaultValue ?? "").length);
  const invalid = Boolean(errors && errors.length > 0);
  return (
    <AriaTextField
      {...props}
      defaultValue={defaultValue}
      maxLength={maxLength}
      isInvalid={invalid}
      validationBehavior="aria"
      onChange={(v) => {
        setLength(v.length);
        onChange?.(v);
      }}
      className={cn(fieldClass, className)}
    >
      <FieldLabel optional={optional}>{label}</FieldLabel>
      <TextArea placeholder={placeholder} rows={rows} className={cn(inputClass, "h-auto min-h-24 resize-y py-2.5 leading-[22px]")} />
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <FieldHelp>{description}</FieldHelp>
          <FieldErrors errors={errors} />
        </div>
        {maxLength ? (
          <span aria-hidden className="tabular shrink-0 text-xs text-muted-foreground">
            {length}/{maxLength}
          </span>
        ) : null}
      </div>
    </AriaTextField>
  );
}
