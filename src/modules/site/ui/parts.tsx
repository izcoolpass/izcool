import { ArrowRight, Check as CheckIcon, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/ui/cn";
import type { LinkTarget } from "../domain/links";
import { A } from "./links";

/** Band colours of a section, and the wave that closes it (the wave takes the colour of the NEXT section). */
export type Tone = "background" | "card" | "brand-soft" | "night" | "cobalt";
const BAND: Record<Tone, string> = {
  background: "bg-background",
  card: "bg-card",
  "brand-soft": "bg-brand-soft",
  night: "bg-linear-160 from-night to-night-2 text-white",
  cobalt: "bg-linear-160 from-cobalt to-cobalt-deep text-white",
};
const WAVE: Record<Tone, string> = { background: "bg-background", card: "bg-card", "brand-soft": "bg-brand-soft", night: "bg-night", cobalt: "bg-cobalt-deep" };

export function Wave({ to, className }: { to: Tone; className?: string }) {
  return <div aria-hidden className={cn("site-wave -mb-px w-full", WAVE[to], className)} />;
}

export const CONTAINER = "mx-auto w-full max-w-(--container-site) px-6 md:px-12";

/** A full-width band; `to` adds the wave toward the next section. */
export function Section({ tone = "background", to, className, children, id, labelledBy }: { tone?: Tone; to?: Tone; className?: string; children: ReactNode; id?: string; labelledBy?: string }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn("overflow-hidden", BAND[tone])}>
      <div className={cn(CONTAINER, "flex flex-col gap-7 pt-14 md:gap-12 md:pt-24", to ? "pb-12 md:pb-20" : "pb-14 md:pb-24", className)}>{children}</div>
      {to ? <Wave to={to} /> : null}
    </section>
  );
}

/**
 * Display text: "\n" is a hand-made line break and {braces} mark the highlighted words
 * (a mint pill on cobalt, mint text on night, cobalt text on light).
 */
export function Heading({ children, as: Tag = "h2", on = "light", size = "site-h2", className, id }: { children: string; as?: "h1" | "h2" | "h3"; on?: "light" | "night" | "cobalt"; size?: string; className?: string; id?: string }) {
  const lines = children.replace(/\}([.,!?:;]+)/g, "$1}").split("\n");
  const mark = { light: "text-brand-text", night: "text-mint", cobalt: "inline-block rounded-full bg-mint px-[0.22em] text-night" }[on];
  return (
    <Tag id={id} className={cn(size, on === "light" ? "text-foreground" : "text-white", className)}>
      {lines.map((line) => (
        <span key={line} className="block">
          {line.split(/(\{[^}]+\})/).filter(Boolean).map((part, i) => (part.startsWith("{") ? <span key={i} className={cn(mark, "whitespace-nowrap")}>{part.slice(1, -1)}</span> : part))}
        </span>
      ))}
    </Tag>
  );
}

export function Kicker({ children, on = "light" }: { children: string; on?: "light" | "dark" }) {
  return (
    <p className={cn("flex items-center gap-2 text-[13px] font-semibold", on === "light" ? "text-brand-text" : "text-white")}>
      <span aria-hidden className="size-2 rounded-full bg-mint" />
      {children}
    </p>
  );
}

export function SectionHead({ kicker, title, lead, on = "light", id, className }: { kicker?: string; title: string; lead?: string; on?: "light" | "dark"; id: string; className?: string }) {
  return (
    <div className={cn("flex max-w-190 flex-col gap-3.5 md:gap-4.5", className)}>
      {kicker ? <Kicker on={on}>{kicker}</Kicker> : null}
      <Heading id={id} on={on === "dark" ? "night" : "light"}>{title}</Heading>
      {lead ? <p className={cn("site-lead max-w-160", on === "dark" ? "text-white/85" : "text-muted-foreground")}>{lead}</p> : null}
    </div>
  );
}

const PILL: Record<string, string> = {
  mint: "bg-mint text-night hover:brightness-95",
  cobalt: "bg-brand text-brand-foreground hover:bg-brand-hover",
  ice: "bg-brand-soft text-brand-soft-foreground hover:bg-muted",
  ghost: "border-[1.5px] border-white/50 text-white hover:bg-white/10",
  white: "bg-white text-night hover:bg-ice",
  outline: "border-[1.5px] border-border-strong text-foreground hover:bg-subtle",
};

/** The site's button link. Radius 8; the pill shape (`round`) is only for the home hero (PRINCIPIOS §8). */
export function Pill({ to, kind = "cobalt", size = "lg", round, block, children }: { to: LinkTarget; kind?: keyof typeof PILL; size?: "sm" | "md" | "lg"; round?: boolean; block?: boolean; children: ReactNode }) {
  const height = { sm: "h-11 px-5 text-[15px]", md: "h-12 px-6 text-base", lg: "h-13 px-6.5 text-base" }[size];
  return (
    <A to={to} className={cn("inline-flex items-center justify-center gap-2 whitespace-nowrap font-display font-bold no-underline transition-colors", height, round ? "rounded-full" : "rounded-control", PILL[kind], block && "w-full md:w-auto")}>
      {children}
    </A>
  );
}

export function ArrowLink({ to, children, on = "light" }: { to: LinkTarget; children: string; on?: "light" | "dark" }) {
  return (
    <A to={to} className={cn("inline-flex min-h-11 items-center gap-2 font-display text-base font-bold no-underline", on === "dark" ? "text-white" : "text-brand-text")}>
      {children}
      <ArrowRight aria-hidden className="size-4.5" />
    </A>
  );
}

const CHIP_SIZE = { 44: "size-11 [&_svg]:size-5", 48: "size-12 [&_svg]:size-5.5", 52: "size-13 [&_svg]:size-6", 72: "size-18 [&_svg]:size-8", 88: "size-22 [&_svg]:size-10" } as const;
const CHIP_TONE = { soft: "bg-brand-soft text-brand-soft-foreground", mint: "bg-mint text-night", brand: "bg-brand text-brand-foreground", glass: "bg-white/15 text-white" } as const;

export function IconChip({ icon: Icon, size = 52, tone = "soft", className }: { icon: LucideIcon; size?: keyof typeof CHIP_SIZE; tone?: keyof typeof CHIP_TONE; className?: string }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full", CHIP_SIZE[size], CHIP_TONE[tone], className)}>
      <Icon />
    </span>
  );
}

/** A number in a circle (the brand keeps numbers in circles). */
export function Num({ n, className }: { n: number | string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-13 shrink-0 place-items-center rounded-full bg-brand font-display text-2xl font-extrabold text-brand-foreground", className)}>
      {n}
    </span>
  );
}

/** A card with an icon chip, a title and text. `dark` is the translucent card used on night bands. */
export function Feature({ icon, top, title, children, tone = "card", as: Tag = "h3" }: { icon?: LucideIcon; top?: ReactNode; title: string; children: ReactNode; tone?: "card" | "background" | "dark"; as?: "h3" | "h4" }) {
  return (
    <div className={cn("flex flex-col gap-3.5 rounded-3xl p-5.5 md:p-7", tone === "dark" ? "bg-white/8 ring-1 ring-white/16" : cn("shadow-sm ring-1 ring-card-ring", tone === "card" ? "bg-card" : "bg-background"))}>
      {top ?? (icon ? <IconChip icon={icon} /> : null)}
      <Tag className={cn("font-display text-xl leading-6.5 font-bold md:text-[22px]", tone === "dark" && "text-white")}>{title}</Tag>
      <p className={cn("site-body", tone === "dark" ? "text-white/85" : "text-muted-foreground")}>{children}</p>
    </div>
  );
}

/** A mint-dot check line. */
export function Check({ children, on = "light" }: { children: ReactNode; on?: "light" | "dark" }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-mint text-night">
        <CheckIcon className="size-3.5 stroke-[3]" />
      </span>
      <span className={cn("site-body", on === "dark" ? "text-white/90" : "text-foreground")}>{children}</span>
    </li>
  );
}

export const Checks = ({ children }: { children: ReactNode }) => <ul className="flex flex-col gap-3.5">{children}</ul>;

/** Equal-height card row: a column on a phone, `cols` columns from md. */
export function Grid({ cols, children, className }: { cols: 2 | 3 | 4; children: ReactNode; className?: string }) {
  const c = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-2 lg:grid-cols-4" }[cols];
  return <div className={cn("grid grid-cols-1 gap-4 md:gap-6", c, className)}>{children}</div>;
}

/** Two columns on desktop (text + mock), stacked on a phone. `reverse` puts the mock first on desktop. */
export function Split({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-8 md:flex-row md:items-center md:justify-between md:gap-20", className)}>{children}</div>;
}
