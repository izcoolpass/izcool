import { CircleCheck } from "lucide-react";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/shared/ui/cn";
import { MemberCard } from "@/shared/ui/member-card";

/** The example school used in every mock: the card is the school's, not izcool's (white label). */
export const SCHOOL_COLOURS = ["#c8102e", "#0a7a5a", "#6a2cc4"] as const;

/** A student card in a school's colour, with fictional data. Decorative: the real card is a document of the app. */
export function SchoolCard({ width, accent = SCHOOL_COLOURS[0], school = "Colégio Aurora", name = "Ana Beatriz Lima", code = "AB12-CD34" }: { width: number; accent?: string; school?: string; name?: string; code?: string }) {
  return (
    <div aria-hidden style={{ width, "--institution": accent } as CSSProperties} className="max-w-full">
      <MemberCard
        school={{ name: school, accentColor: accent }}
        member={{ fullName: name, roleLabel: "Aluno", memberCode: code, maskedCpf: "***.456.789-**", validUntil: "31/12/2026" }}
        status="active"
      />
    </div>
  );
}

/** A floating white chip over a mock: a coloured dot or a check, a label and a line of detail. */
export function Chip({ label, detail, dot, className }: { label: string; detail: string; dot?: string; className?: string }) {
  return (
    <div aria-hidden className={cn("flex items-center gap-2.5 rounded-full bg-white py-2.5 pr-4 pl-3.5 shadow-md", className)}>
      {dot ? (
        <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: dot }} />
      ) : (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-mint text-night">
          <CircleCheck className="size-4" />
        </span>
      )}
      <span className="flex flex-col">
        <span className="text-[13px] leading-4 font-semibold text-night">{label}</span>
        <span className="text-xs leading-4 text-neutral-700">{detail}</span>
      </span>
    </div>
  );
}

/** Zeca on a night circle (the official SVG). One per page at most. */
export function ZecaAvatar({ size, className }: { size: number; className?: string }) {
  return (
    <span aria-hidden style={{ width: size, height: size }} className={cn("grid shrink-0 place-items-center rounded-full bg-night", className)}>
      <Image src="/brand/zeca.svg" alt="" width={Math.round(size * 0.8)} height={Math.round(size * 0.93)} className="h-auto" style={{ width: Math.round(size * 0.8) }} />
    </span>
  );
}

/** Zeca's cobalt speech balloon: a kicker, an optional title and the message. */
export function Balloon({ kicker = "Zeca avisa", title, children, check, className }: { kicker?: string; title?: string; children: ReactNode; check?: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5 rounded-[1.25rem] bg-cobalt px-5 py-4 text-white", className)}>
      <p className="flex items-center gap-2 text-[13px] font-semibold">
        {check ? <CircleCheck aria-hidden className="size-4" /> : <span aria-hidden className="size-2 rounded-full bg-mint" />}
        {kicker}
      </p>
      {title ? <p className="font-display text-lg leading-6.5 font-bold md:text-xl">{title}</p> : null}
      <p className="text-[15px] leading-6 font-medium md:text-[17px] md:leading-6.5">{children}</p>
    </div>
  );
}
