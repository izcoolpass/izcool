"use client";

import type { ReactNode } from "react";
import { Radio as AriaRadio, RadioGroup as AriaRadioGroup, type RadioGroupProps as AriaRadioGroupProps, type RadioProps } from "react-aria-components";
import { cn } from "./cn";
import { FieldErrors, FieldHelp, FieldLabel } from "./field-parts";

export interface RadioGroupProps extends Omit<AriaRadioGroupProps, "className" | "children" | "isInvalid"> {
  label: ReactNode;
  description?: ReactNode;
  errors?: string[] | undefined;
  children: ReactNode;
  layout?: "stack" | "grid";
  className?: string;
}

export function RadioGroup({ label, description, errors, children, layout = "stack", className, ...props }: RadioGroupProps) {
  return (
    <AriaRadioGroup {...props} isInvalid={Boolean(errors?.length)} validationBehavior="aria" className={cn("flex flex-col gap-2", className)}>
      <FieldLabel>{label}</FieldLabel>
      <FieldHelp>{description}</FieldHelp>
      <div className={layout === "grid" ? "grid gap-3 sm:grid-cols-2" : "flex flex-col gap-2"}>{children}</div>
      <FieldErrors errors={errors} />
    </AriaRadioGroup>
  );
}

export function Radio({ children, className, ...props }: Omit<RadioProps, "className" | "children"> & { children: ReactNode; className?: string }) {
  return (
    <AriaRadio {...props} className={cn("group flex min-h-6 cursor-pointer items-start gap-2.5 text-[15px] leading-[22px] data-disabled:cursor-not-allowed data-disabled:text-muted-foreground", className)}>
      <span
        aria-hidden
        className={cn(
          "mt-px size-5 shrink-0 rounded-full border-[1.5px] border-border-strong bg-card transition-[border-width,border-color]",
          "group-data-selected:border-[6px] group-data-selected:border-brand",
          "group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus",
          "group-data-disabled:border-border group-data-disabled:bg-muted",
        )}
      />
      <span>{children}</span>
    </AriaRadio>
  );
}

export interface RadioCardProps extends Omit<RadioProps, "className" | "children"> {
  title: ReactNode;
  description?: ReactNode;
  /** Right-aligned emphasis, e.g. "20% OFF". */
  emphasis?: ReactNode;
  /** `approved` is the counter's green selection (manual § RadioCard). */
  tone?: "brand" | "approved";
  icon?: ReactNode;
  className?: string;
}

export function RadioCard({ title, description, emphasis, tone = "brand", icon, className, ...props }: RadioCardProps) {
  return (
    <AriaRadio
      {...props}
      className={cn(
        "group flex cursor-pointer items-start gap-3 rounded-card border border-border bg-card p-4 transition-colors",
        "data-hovered:border-border-strong data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-focus",
        tone === "brand"
          ? "data-selected:border-[1.5px] data-selected:border-brand data-selected:bg-brand-soft data-selected:p-[15.5px]"
          : "data-selected:border-[1.5px] data-selected:border-approved-fill data-selected:bg-approved-fill/10 data-selected:p-[15.5px]",
        "data-disabled:cursor-not-allowed data-disabled:opacity-60",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 size-5 shrink-0 rounded-full border-[1.5px] border-border-strong bg-card",
          tone === "brand" ? "group-data-selected:border-[6px] group-data-selected:border-brand" : "group-data-selected:border-[6px] group-data-selected:border-green-700",
        )}
      />
      {icon ? <span className="text-brand-text [&_svg]:size-5">{icon}</span> : null}
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-label-md">{title}</span>
        {description ? <span className="text-body-md text-muted-foreground">{description}</span> : null}
      </span>
      {emphasis ? <span className="tabular font-bold text-brand-text">{emphasis}</span> : null}
    </AriaRadio>
  );
}
