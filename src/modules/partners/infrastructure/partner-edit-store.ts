import "server-only";
import { sql } from "drizzle-orm";
import { auditHistory } from "@/shared/infrastructure/db/audit-history";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withUserTransaction, type SessionIdentity } from "@/shared/infrastructure/db/session";
import type { PartnerAdminDetail, PartnerEditStore } from "../application/edit-ports";
import { PARTNER_EDIT_ACTIONS, toPartnerEditEntry } from "../domain/partner-edit";
import type { StoreStatusName } from "../application/read-models";
import { editPartnerSql } from "./partner-edit-sql";
import { conflictOf } from "./pg-errors";

export const partnerEditStore: PartnerEditStore = {
  async edit(request, decide, actor) {
    try {
      return await withUserTransaction({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined }, (tx) => editPartnerSql(executorOf(tx), request, decide));
    } catch (error) {
      const found = conflictOf(error);
      if (found) return found;
      throw error;
    }
  },

  async history(viewer, partnerId) {
    return (await auditHistory(viewer, "partner", partnerId, PARTNER_EDIT_ACTIONS)).map(toPartnerEditEntry);
  },
};

/** The store as the platform admin sees it (RLS: `visible_partner_ids` is every store for a super admin). */
export async function partnerAdminDetail(viewer: SessionIdentity, partnerId: string): Promise<PartnerAdminDetail | null> {
  const [row] = await withUserTransaction(viewer, (tx) =>
    tx.execute<Record<string, string | number | null>>(sql`
      select p.id, p.trade_name, p.legal_name, p.cnpj, p.category_id, c.name as category_name, p.description, p.phone, p.whatsapp, p.instagram,
             p.website, p.avg_ticket::text as avg_ticket, p.status::text as status, p.created_at::text as created_at,
             (select count(*)::int from app.partnerships ps where ps.partner_id = p.id and ps.status = 'active') as schools,
             (select count(*)::int from app.redemptions r where r.partner_id = p.id and r.status = 'approved' and r.created_at > now() - interval '30 days') as redemptions
        from app.partners p join app.partner_categories c on c.id = p.category_id
       where p.id = ${partnerId}::uuid`),
  );
  if (!row) return null;
  const text = (v: string | number | null | undefined) => (v === null || v === undefined ? null : String(v));
  return {
    id: String(row.id), tradeName: String(row.trade_name), legalName: text(row.legal_name), cnpj: text(row.cnpj), categoryId: String(row.category_id),
    categoryName: String(row.category_name), description: text(row.description), phone: text(row.phone), whatsapp: text(row.whatsapp),
    instagram: text(row.instagram), website: text(row.website), avgTicket: text(row.avg_ticket), status: String(row.status) as StoreStatusName,
    createdAt: String(row.created_at), schools: Number(row.schools), redemptions30d: Number(row.redemptions),
  };
}
