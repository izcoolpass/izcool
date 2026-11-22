import { Info } from "lucide-react";
import { DEMO_BANNER_TEXT } from "@/shared/domain/demo";

/**
 * D121: fixed, non-dismissable strip on every page of the demo. It sits in the normal flow above the
 * page (it pushes the layout down, never overlays it). Status = color + icon + text.
 */
export function DemoBanner() {
  return (
    <div role="status" className="flex min-h-11 items-center justify-center gap-2 bg-brand-soft px-4 py-2 text-center text-body-md font-semibold text-brand-soft-foreground">
      <Info aria-hidden className="size-4 shrink-0" />
      <p>{DEMO_BANNER_TEXT}</p>
    </div>
  );
}
