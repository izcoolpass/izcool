import "server-only";
import { sql } from "drizzle-orm";
import { executorOf, type SqlExecutor } from "@/shared/infrastructure/db/executor";
import { withUserTransaction, type SessionIdentity } from "@/shared/infrastructure/db/session";
import type { MemberCardView } from "../application/read-models";
import { cardState } from "../domain/card";
import type { MemberStatus, RegistrableKind } from "../domain/member";
import { logoUrl } from "@/shared/domain/school-logo";
import { photoUrl } from "../domain/photo";
import { maskedCpfOf } from "./cpf-crypto";

export type CardRecord = {
  full_name: string; kind: RegistrableKind | "dependent"; member_code: string; cpf_ciphertext: string; status: MemberStatus;
  valid_until: string | null; expired: boolean; school_name: string; brand_color: string; logo_path: string | null; whatsapp_number: string | null;
  photo_id: string | null; photo_approved_at: string | null; photo_pending: boolean; photo_rejected: boolean;
};

/**
 * US4.1 — the member's own card, as their session (RLS: own card and its school only), in one round
 * trip. "Expired" is decided in the school's time zone; only the approved photo is ever shown.
 */
export async function memberCard(viewer: SessionIdentity, memberId: string): Promise<MemberCardView | null> {
  const row = await withUserTransaction(viewer, (tx) => memberCardSql(executorOf(tx), memberId));
  return row ? toView(row) : null;
}

/** The card row inside the caller's transaction (RLS decides visibility: null when not theirs). */
export async function memberCardSql(tx: SqlExecutor, memberId: string): Promise<CardRecord | null> {
  const [row] = await tx.execute<CardRecord>(sql`
      select m.full_name, m.kind, m.member_code, m.cpf_ciphertext, m.status, m.valid_until::text as valid_until,
             coalesce(m.valid_until < (now() at time zone s.time_zone)::date, false) as expired,
             s.name as school_name, ss.brand_color, ss.logo_path, ss.whatsapp_number,
             ap.id as photo_id, ap.reviewed_at::text as photo_approved_at,
             exists (select 1 from app.member_photos p where p.member_id = m.id and p.is_current and p.status = 'pending') as photo_pending,
             exists (select 1 from app.member_photos p where p.member_id = m.id and p.status = 'rejected') as photo_rejected
        from app.members m
        join app.schools s on s.id = m.school_id
        -- Every school gets its settings row together with the school (brand colour is NOT NULL).
        join app.school_settings ss on ss.school_id = m.school_id
        left join app.member_photos ap on ap.member_id = m.id and ap.is_current and ap.status = 'approved'
       where m.id = ${memberId}`);
  return row ?? null;
}

export function toView(row: CardRecord): MemberCardView {
  return {
    fullName: row.full_name,
    kind: row.kind,
    memberCode: row.member_code,
    cpfMasked: maskedCpfOf(row.cpf_ciphertext),
    validUntil: row.valid_until,
    schoolName: row.school_name,
    brandColor: row.brand_color,
    schoolLogoUrl: row.logo_path ? logoUrl(row.logo_path) : null,
    schoolWhatsapp: row.whatsapp_number,
    photoUrl: row.photo_id ? photoUrl(row.photo_id) : null,
    photoApprovedAt: row.photo_approved_at,
    state: cardState({
      status: row.status,
      expired: row.expired,
      photo: { approved: row.photo_id !== null, pending: row.photo_pending, rejected: row.photo_rejected },
    }),
  };
}
