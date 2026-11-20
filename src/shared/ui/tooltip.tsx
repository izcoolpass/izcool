"use client";

import type { ReactElement, ReactNode } from "react";
import { Tooltip as AriaTooltip, TooltipTrigger } from "react-aria-components";

/** Ink bubble, 12px. Only on focusable elements, never the only place information lives (manual § Tooltip). */
export function Tooltip({ content, children }: { content: ReactNode; children: ReactElement }) {
  return (
    <TooltipTrigger delay={400}>
      {children}
      <AriaTooltip offset={8} className="z-(--z-popover) max-w-60 rounded-md bg-neutral-950 px-2.5 py-1.5 text-xs font-medium text-white shadow-md">
        {content}
      </AriaTooltip>
    </TooltipTrigger>
  );
}
