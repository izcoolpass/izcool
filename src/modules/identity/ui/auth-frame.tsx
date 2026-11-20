import { CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { brand } from "@/shared/config/brand";

/** Decorative student card for the hero (manual § Login "Ilustração"). */
function HeroIllustration() {
  return (
    <div aria-hidden className="relative grid place-items-center">
      <div className="col-start-1 row-start-1 h-44 w-32 translate-x-8 -translate-y-1 rotate-6 rounded-sheet bg-white/20" />
      <div className="col-start-1 row-start-1 flex h-44 w-32 -rotate-6 flex-col items-center gap-2 overflow-hidden rounded-sheet bg-white shadow-(--elevation-lg)">
        <span className="h-7 w-full bg-brand" />
        <span className="h-16 w-14 rounded-control bg-blue-100" />
        <span className="h-1.5 w-18 rounded-full bg-neutral-200" />
        <span className="h-1.5 w-13 rounded-full bg-neutral-200" />
        <span className="h-1.5 w-16 rounded-full bg-brand/80" />
      </div>
      <span className="col-start-1 row-start-1 flex translate-x-14 translate-y-20 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-approved shadow-(--elevation-md)">
        <CircleCheck className="size-4" />
        Desconto aprovado
      </span>
    </div>
  );
}

/**
 * Frame for every sign-in flow: gradient hero with the illustrated card, form column capped for
 * one-handed use. Below lg the hero shrinks to a band on top.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-2">
      <div className="relative grid h-56 place-items-center overflow-hidden bg-linear-to-br from-blue-500 via-blue-700 to-blue-950 lg:h-auto">
        <div aria-hidden className="hero-stripes absolute inset-0" />
        <div className="relative flex flex-col items-center gap-8">
          <HeroIllustration />
          <p className="hidden max-w-xs text-center text-title-md text-white lg:block">{brand.tagline}</p>
        </div>
      </div>
      <main id="conteudo" className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 pt-8 pb-16 lg:justify-center lg:px-8">
        <div className="flex items-center gap-2">
          <span aria-hidden className="grid size-8 place-items-center rounded-control bg-brand text-[17px] font-extrabold text-white">
            {brand.name.slice(0, 1)}
          </span>
          <span className="text-xl font-extrabold tracking-[-0.02em] text-brand-text">{brand.name}</span>
        </div>
        {children}
      </main>
    </div>
  );
}

export function AuthHeading({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-headline-sm">{title}</h1>
      {description ? <p className="text-body-md text-muted-foreground">{description}</p> : null}
    </div>
  );
}
