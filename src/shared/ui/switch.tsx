"use client";

import type { ReactNode } from "react";
import { Switch as AriaSwitch, type SwitchProps as AriaSwitchProps } from "react-aria-components";
import { cn } from "./cn";

/** 44×26 track, green when on (manual § Switch). A switch applies immediately — no save button. */
export function Switch({ children, className, ...props }: Omit<AriaSwitchProps, "className" | "children"> & { children: ReactNode; className?: string }) {
  return (
    <AriaSwitch {...props} className={cn("group inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] data-disabled:cursor-not-allowed data-disabled:opacity-60", className)}>
      <span
        aria-hidden
        className={cn(
          "relative h-[26px] w-11 shrink-0 rounded-full bg-border-strong transition-colors duration-200 ease-enter",
          "group-data-selected:bg-approved-fill",
          "group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-focus",
          "after:absolute after:top-[3px] after:left-[3px] after:size-5 after:rounded-full after:bg-white after:shadow-[0_1px_3px_rgb(0_0_0/0.2)]",
          "after:transition-transform after:duration-200 after:ease-enter group-data-selected:after:translate-x-[18px]",
        )}
      />
      <span>{children}</span>
    </AriaSwitch>
  );
}
