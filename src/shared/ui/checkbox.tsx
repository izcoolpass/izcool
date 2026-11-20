"use client";

import { Check, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { Checkbox as AriaCheckbox, type CheckboxProps as AriaCheckboxProps } from "react-aria-components";
import { cn } from "./cn";

export interface CheckboxProps extends Omit<AriaCheckboxProps, "className" | "children"> {
  children: ReactNode;
  description?: ReactNode;
  className?: string;
}

/** 20px box, 6px radius, brand fill when checked (manual § Checkbox). Always use this wrapper so FormData gets the value. */
export function Checkbox({ children, description, className, ...props }: CheckboxProps) {
  return (
    <AriaCheckbox
      {...props}
      className={cn(
        "group flex min-h-6 cursor-pointer items-start gap-2.5 text-[15px] leading-[22px]",
        "data-disabled:cursor-not-allowed data-disabled:text-muted-foreground",
        className,
      )}
    >
      {({ isSelected, isIndeterminate }) => (
        <>
          <span
            aria-hidden
            className={cn(
              "mt-px grid size-5 shrink-0 place-items-center rounded-md border-[1.5px] border-border-strong bg-card text-white transition-colors",
              "group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus",
              "group-data-invalid:border-denied-fill",
              (isSelected || isIndeterminate) && "border-brand bg-brand",
              "group-data-disabled:border-border group-data-disabled:bg-muted",
            )}
          >
            {isIndeterminate ? <Minus className="size-3.5 stroke-[3.2]" /> : isSelected ? <Check className="size-3.5 stroke-[3.2]" /> : null}
          </span>
          <span className="flex flex-col">
            <span>{children}</span>
            {description ? <small className="text-[13px] leading-[18px] text-muted-foreground">{description}</small> : null}
          </span>
        </>
      )}
    </AriaCheckbox>
  );
}
