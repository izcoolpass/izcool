import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/shared/ui/cn";
import type { SitePage } from "../domain/links";
import { SiteHeader } from "./header";
import { CONTAINER, Heading, Wave } from "./parts";

/** The cobalt hero: gradient, header, the wave toward the page, and the page's shapes behind the text (`visual`). */
export async function Hero({ active, visual, children, className }: { active?: SitePage; visual?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <header className={cn("relative isolate overflow-hidden bg-linear-160 from-cobalt to-cobalt-deep text-white", className)}>
      {visual}
      <SiteHeader {...(active ? { active } : {})} />
      <div className="relative z-10">{children}</div>
      <Wave to="background" className="absolute inset-x-0 bottom-0 z-20" />
    </header>
  );
}

/** Kicker pill, the page's only h1, lead and actions. `size` is the h1 type style. */
export function HeroBody({ kicker, title, lead, actions, extra, size = "site-title", className }: { kicker: string; title: string; lead?: string; actions?: ReactNode; extra?: ReactNode; size?: string; className?: string }) {
  return (
    <div className={cn(CONTAINER, "flex flex-col gap-5 pt-5 pb-24 md:gap-6.5 md:pt-14 md:pb-32", className)}>
      <p className="inline-flex h-9 w-fit items-center gap-2 rounded-full bg-white/18 px-3.5 text-[13px] font-semibold">
        <span aria-hidden className="size-2 rounded-full bg-mint" />
        {kicker}
      </p>
      <Heading as="h1" on="cobalt" size={cn(size, "max-w-175")}>{title}</Heading>
      {lead ? <p className="site-lead max-w-140 text-white/90">{lead}</p> : null}
      {actions ? <div className="flex flex-col gap-3 pt-1 md:flex-row md:flex-wrap md:pt-1.5">{actions}</div> : null}
      {extra}
    </div>
  );
}

/** Decorative shapes (mint circle, white dot). Hidden from assistive tech. */
export function HeroShapes({ phone = true }: { phone?: boolean }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 -z-10", !phone && "max-md:hidden")}>
      <span className="absolute -top-24 -right-14 size-50 rounded-full bg-mint md:-top-37 md:-right-20 md:size-110" />
      <span className="absolute top-35 right-8 size-4 rounded-full bg-white md:top-1/3 md:right-[min(28rem,38%)] md:size-8" />
    </div>
  );
}

/**
 * The arch ("porta") on the right of a desktop hero, rising from the page below. It sits in the content
 * column, takes the page colour and holds a mock. Phones do not get it (the mock would crowd the text).
 */
export function HeroArch({ children, width = "w-90", className }: { children: ReactNode; width?: string; className?: string }) {
  return (
    <div aria-hidden className={cn(CONTAINER, "pointer-events-none absolute inset-y-0 left-0 right-0 -z-10 mx-auto hidden md:block")}>
      <div className="relative h-full">
        <div className={cn("absolute top-36 right-0 bottom-0 flex flex-col items-center rounded-t-full bg-background px-6 pt-12", width, className)}>{children}</div>
      </div>
    </div>
  );
}

export interface HeroImage {
  src: string;
  alt: string;
}

/** D130: the hero picture the admin uploaded, in the arch's place. Not decorative: it carries the alt text the admin typed. */
export function HeroPhoto({ image, width = "w-90", className }: { image: HeroImage; width?: string; className?: string }) {
  return (
    <div className={cn(CONTAINER, "pointer-events-none absolute inset-y-0 left-0 right-0 -z-10 mx-auto hidden md:block")}>
      <div className="relative h-full">
        <div className={cn("absolute top-36 right-0 bottom-0 overflow-hidden rounded-t-full bg-background", width, className)}>
          <Image src={image.src} alt={image.alt} fill unoptimized sizes="400px" priority className="object-cover" />
        </div>
      </div>
    </div>
  );
}

/** Hero of a sub page: kicker, h1, lead, actions, and (desktop) an arch holding a mock. */
export async function SubHero({ active, kicker, title, lead, actions, arch, archWidth, image, className }: { active: SitePage; kicker: string; title: string; lead?: string; actions?: ReactNode; arch?: ReactNode; archWidth?: string; image?: HeroImage | undefined; className?: string }) {
  return (
    <Hero
      active={active}
      className={cn("md:min-h-155", className)}
      visual={
        <>
          <HeroShapes />
          {image ? <HeroPhoto image={image} {...(archWidth ? { width: archWidth } : {})} /> : arch ? <HeroArch {...(archWidth ? { width: archWidth } : {})}>{arch}</HeroArch> : null}
        </>
      }
    >
      <HeroBody kicker={kicker} title={title} {...(lead ? { lead } : {})} {...(actions ? { actions } : {})} size="site-title" />
    </Hero>
  );
}
