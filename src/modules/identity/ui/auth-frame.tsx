import type { ReactNode } from "react";
import { brand } from "@/shared/config/brand";
import { Logo } from "@/shared/ui/brand";

/** Decorative student card for the hero (aria-hidden): two tilted cards and the "Desconto aprovado" chip with a menta dot. */
function HeroIllustration() {
  return (
    <div aria-hidden className="relative h-44 w-50">
      <div className="absolute top-0 left-12 h-44 w-32 rotate-6 rounded-sheet bg-white/20" />
      <div className="absolute top-0 left-6 flex h-44 w-32 -rotate-6 flex-col items-center gap-2 overflow-hidden rounded-sheet bg-white shadow-(--elevation-lg)">
        <span className="h-7 w-full bg-brand" />
        <span className="h-16 w-14 rounded-control bg-blue-100" />
        <span className="h-1.5 w-18 rounded-full bg-neutral-200" />
        <span className="h-1.5 w-13 rounded-full bg-neutral-200" />
        <span className="h-1.5 w-16 rounded-full bg-brand/80" />
      </div>
      <span className="absolute top-33 left-14 flex h-8 items-center gap-1.5 rounded-full bg-white px-3 whitespace-nowrap text-xs font-semibold text-night shadow-(--elevation-md)">
        <span className="size-2.5 rounded-full bg-mint" />
        Desconto aprovado
      </span>
    </div>
  );
}

/**
 * Frame for every sign-in flow. lg+: two halves, cobalt hero (white logo, card illustration, tagline) and the form.
 * Below lg: a 232 px cobalt band (white logo, tagline) that ends in a wave into the page. The form column is capped for one-handed use.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-2">
      <div className="hero-gradient relative flex h-58 flex-col items-center gap-3 overflow-hidden pt-14 lg:h-auto lg:justify-center lg:gap-7 lg:pt-0">
        <Logo width={152} on="cobalt" className="lg:hidden" />
        <Logo width={240} on="cobalt" className="hidden lg:block" />
        <div className="hidden lg:block">
          <HeroIllustration />
        </div>
        <p className="max-w-xs text-center text-label-md font-medium text-white lg:text-title-md lg:font-bold">
          {brand.tagline}
        </p>
        {/* public/brand/divisor-onda-topo.svg, inline because it fills with currentColor */}
        <svg
          aria-hidden
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-11 w-full text-background lg:hidden"
        >
          <path
            d="M0 40 C240 -2 480 -2 720 40 S1200 82 1440 40 L1440 80 L0 80 Z"
            fill="currentColor"
          />
        </svg>
      </div>
      <main
        id="conteudo"
        className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 pt-2 pb-16 lg:justify-center lg:px-8 lg:pt-8"
      >
        {children}
      </main>
    </div>
  );
}

export function AuthHeading({
  title,
  description,
}: {
  title: string;
  description?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-headline-sm">{title}</h1>
      {description ? (
        <p className="text-body-md text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}
