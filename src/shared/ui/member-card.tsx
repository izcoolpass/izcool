/* eslint-disable @next/next/no-img-element -- static SVG brand artwork from public/brand/ */
import type { CSSProperties } from "react";
import { brand } from "@/shared/config/brand";
import { Badge, type BadgeTone } from "./badge";
import { cn } from "./cn";

export type CardStatus =
  | "active"
  | "photo_missing"
  | "photo_pending"
  | "photo_rejected"
  | "suspended"
  | "expired"
  | "cancelled"
  | "graduated"
  | "dismissed";

export const CARD_STATUS: Record<
  CardStatus,
  { label: string; tone: BadgeTone }
> = {
  active: { label: "Ativa", tone: "success" },
  photo_missing: { label: "Sem foto", tone: "warning" },
  photo_pending: { label: "Foto em análise", tone: "warning" },
  photo_rejected: { label: "Foto reprovada", tone: "danger" },
  suspended: { label: "Suspensa", tone: "warning" },
  expired: { label: "Vencida", tone: "danger" },
  cancelled: { label: "Cancelada", tone: "danger" },
  graduated: { label: "Encerrada", tone: "neutral" },
  dismissed: { label: "Encerrada", tone: "neutral" },
};

export interface MemberCardProps {
  school: { name: string; accentColor: string; logoUrl?: string | null };
  member: {
    fullName: string;
    roleLabel: string;
    memberCode: string;
    maskedCpf: string;
    validUntil: string | null;
  };
  photoUrl?: string | null;
  /** When the school approved the photo shown ("dd/mm/aaaa"). */
  photoDate?: string | null;
  /** "Carteirinha de estudante" or "Carteirinha de funcionário". */
  title?: string;
  status: CardStatus;
  className?: string;
}

/**
 * White-label student card (manual § Carteirinha). A document: always the light island, never
 * inverts. The school color is identity only, never an action color.
 */
export function MemberCard({
  school,
  member,
  photoUrl,
  photoDate,
  title = "Carteirinha de estudante",
  status,
  className,
}: MemberCardProps) {
  const s = CARD_STATUS[status];
  return (
    <article
      aria-label={`Carteirinha de ${member.fullName}`}
      style={{ "--school-accent": school.accentColor } as CSSProperties}
      className={cn(
        "surface-light flex w-full max-w-(--container-credential) flex-col overflow-hidden rounded-sheet border border-neutral-200/60 bg-white shadow-credential",
        className,
      )}
    >
      <header className="flex items-center gap-2.5 bg-school-accent px-4 py-3.5 text-white">
        {school.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- private logo checked per request (D91); the optimizer would cache it for everyone
          <img
            src={school.logoUrl}
            alt=""
            className="size-8 rounded-control bg-white object-contain p-0.5"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-8 place-items-center rounded-control bg-white text-[15px] font-extrabold text-school-accent"
          >
            {school.name.slice(0, 1)}
          </span>
        )}
        <p className="flex-1 text-[17px] leading-tight font-extrabold tracking-[-0.01em]">
          {school.name}
          <small className="block text-[11px] font-medium tracking-[0.02em] opacity-90">
            {title}
          </small>
        </p>
      </header>

      <div className="flex flex-col items-center gap-1 px-4 pt-5 pb-4 text-center">
        <div className="mb-3 grid aspect-[4/5] w-44 max-w-full place-items-end overflow-hidden rounded-card bg-ice shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- private photo checked per request (D90); the optimizer would cache it for everyone
            <img
              src={photoUrl}
              alt={`Foto de ${member.fullName}`}
              className="size-full object-cover"
            />
          ) : (
            <img
              src="/brand/foto-placeholder.svg"
              alt=""
              className="size-full object-cover"
            />
          )}
        </div>
        <h2 className="font-display text-lg leading-6 font-bold tracking-[-0.01em] text-neutral-950">
          {member.fullName}
        </h2>
        <p className="text-xs text-neutral-600">
          {member.roleLabel} · {school.name}
        </p>
        <p
          className="tabular mt-2.5 text-code-lg text-school-accent"
          aria-label={`Código ${member.memberCode.split("").join(" ")}`}
        >
          {member.memberCode}
        </p>
        <dl className="tabular mt-1 flex flex-wrap justify-center gap-4 text-xs text-neutral-700">
          <div>
            <dt className="sr-only">CPF</dt>
            <dd>CPF {member.maskedCpf}</dd>
          </div>
          {member.validUntil ? (
            <div>
              <dt className="sr-only">Validade</dt>
              <dd>Válida até {member.validUntil}</dd>
            </div>
          ) : null}
          {photoDate ? (
            <div>
              <dt className="sr-only">Data da foto</dt>
              <dd>Foto de {photoDate}</dd>
            </div>
          ) : null}
        </dl>
        <div className="mt-3">
          <Badge
            tone={s.tone}
            icon={
              status === "active" ? (
                <img
                  src="/brand/selo-verificado.svg"
                  alt=""
                  className="size-3"
                />
              ) : undefined
            }
            className={status === "active" ? "text-night" : undefined}
          >
            {s.label}
          </Badge>
        </div>
      </div>
      <footer className="px-4 pt-2 pb-3 text-center text-[11px] font-medium text-neutral-600">
        {brand.poweredBy}
      </footer>
    </article>
  );
}
