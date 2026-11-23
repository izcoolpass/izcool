"use client";

import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { Button, Disclosure, DisclosurePanel, Heading } from "react-aria-components";

/**
 * Filters that fold away. The header button names the section and, with the panel closed, repeats the
 * active filters in one line. Starts open only when `defaultExpanded` (the URL carries non-default
 * filters); each GET submit reloads the page, so the rule is applied again on every view.
 */
export function CollapsibleFilters({ summary, defaultExpanded, children }: { summary: string; defaultExpanded: boolean; children: ReactNode }) {
  return (
    <Disclosure defaultExpanded={defaultExpanded} className="group flex flex-col rounded-card bg-card shadow-sm ring-1 ring-card-ring">
      <Heading className="m-0 text-base">
        <Button
          slot="trigger"
          className="flex min-h-11 w-full items-center gap-3 rounded-card px-4 py-2 text-left outline-none data-focus-visible:outline-2 data-focus-visible:-outline-offset-2 data-focus-visible:outline-focus pointer-coarse:min-h-12"
        >
          <SlidersHorizontal aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="text-label-md font-semibold">Filtros</span>
          <span className="min-w-0 flex-1 truncate text-label-sm text-muted-foreground group-data-[expanded]:hidden">{summary}</span>
          <ChevronDown aria-hidden className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-data-[expanded]:rotate-180" />
        </Button>
      </Heading>
      <DisclosurePanel>
        <div className="flex flex-col gap-3 px-4 pb-4">{children}</div>
      </DisclosurePanel>
    </Disclosure>
  );
}
