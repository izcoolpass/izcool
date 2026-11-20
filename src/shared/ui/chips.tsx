"use client";

import type { ReactNode } from "react";
import { ToggleButton, ToggleButtonGroup, type Key } from "react-aria-components";
import { cn } from "./cn";

export interface ChipOption {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
}

interface GroupProps {
  "aria-label": string;
  options: readonly ChipOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

function toValue(keys: Set<Key>): string | undefined {
  const [first] = keys;
  return first === undefined ? undefined : String(first);
}

/** Filter chips (single choice). 36px, 44px on touch (manual § Chips). */
export function ChipGroup({ options, value, onChange, className, ...aria }: GroupProps) {
  return (
    <ToggleButtonGroup
      {...aria}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const next = toValue(keys);
        if (next) onChange(next);
      }}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {options.map((o) => (
        <ToggleButton
          key={o.value}
          id={o.value}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm text-foreground pointer-coarse:h-11",
            "data-hovered:bg-subtle data-focus-visible:outline-2 data-focus-visible:outline-offset-2 data-focus-visible:outline-focus",
            "data-selected:border-brand data-selected:bg-brand-soft data-selected:font-semibold data-selected:text-brand-soft-foreground [&_svg]:size-4",
          )}
        >
          {o.icon}
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/** Segmented control for 2–4 views of the same thing (manual § Segmented). */
export function Segmented({ options, value, onChange, className, ...aria }: GroupProps) {
  return (
    <ToggleButtonGroup
      {...aria}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const next = toValue(keys);
        if (next) onChange(next);
      }}
      className={cn("inline-flex gap-0.5 rounded-[10px] bg-muted p-[3px]", className)}
    >
      {options.map((o) => (
        <ToggleButton
          key={o.value}
          id={o.value}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium text-foreground [&_svg]:size-3.5",
            "data-focus-visible:outline-2 data-focus-visible:outline-focus",
            "data-selected:bg-card data-selected:font-semibold data-selected:shadow-[0_1px_3px_rgb(0_0_0/0.12)]",
          )}
        >
          {o.icon}
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
