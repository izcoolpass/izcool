import { cn } from "./cn";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Initials avatar (photos only appear on the card and at the counter, never in lists — D39). */
export function Avatar({ name, size = "md", className }: { name: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const dims = { sm: "size-7 text-[11px]", md: "size-9 text-[13px]", lg: "size-12 text-base" }[size];
  return (
    <span aria-hidden className={cn("inline-grid shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand-soft-foreground", dims, className)}>
      {initials(name)}
    </span>
  );
}
