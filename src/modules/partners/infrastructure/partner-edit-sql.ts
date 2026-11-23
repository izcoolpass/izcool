import { sql, type SQL } from "drizzle-orm";
import type { SqlExecutor } from "@/shared/infrastructure/db/executor";
import type { PartnerEditOutcome } from "../application/edit-ports";
import type { EditablePartner, PartnerChanges, PartnerEditPlan } from "../domain/partner-edit";

type Row = {
  trade_name: string; legal_name: string | null; cnpj: string | null; category_id: string; description: string | null;
  phone: string | null; whatsapp: string | null; instagram: string | null; website: string | null; avg_ticket: string | null;
};

const toEditable = (r: Row): EditablePartner => ({
  tradeName: r.trade_name, legalName: r.legal_name, cnpj: r.cnpj, categoryId: r.category_id, description: r.description,
  phone: r.phone, whatsapp: r.whatsapp, instagram: r.instagram, website: r.website, avgTicket: r.avg_ticket,
});

function partnerSets(c: PartnerChanges): SQL[] {
  const sets: SQL[] = [];
  if (c.tradeName !== undefined) sets.push(sql`trade_name = ${c.tradeName}`);
  if (c.legalName !== undefined) sets.push(sql`legal_name = ${c.legalName}`);
  if (c.cnpj !== undefined) sets.push(sql`cnpj = ${c.cnpj}`);
  if (c.categoryId !== undefined) sets.push(sql`category_id = ${c.categoryId}`);
  if (c.description !== undefined) sets.push(sql`description = ${c.description}`);
  if (c.phone !== undefined) sets.push(sql`phone = ${c.phone}`);
  if (c.whatsapp !== undefined) sets.push(sql`whatsapp = ${c.whatsapp}`);
  if (c.instagram !== undefined) sets.push(sql`instagram = ${c.instagram}`);
  if (c.website !== undefined) sets.push(sql`website = ${c.website}`);
  if (c.avgTicket !== undefined) sets.push(sql`avg_ticket = ${c.avgTicket}::numeric`);
  return sets;
}

/**
 * D133 — one support edit inside the caller's transaction, which runs as the super admin's own
 * session: RLS (`partners_update_admin`), the column grants and the partners guard re-check every
 * statement. A taken CNPJ raises 23505 (the store maps it to a field error).
 */
export async function editPartnerSql(
  tx: SqlExecutor,
  req: { partnerId: string; reason: string },
  decide: (current: EditablePartner, categoryNames: Readonly<Record<string, string>>) => PartnerEditPlan,
): Promise<Exclude<PartnerEditOutcome, { conflict: unknown }>> {
  const [row] = await tx.execute<Row>(sql`
    select trade_name, legal_name, cnpj, category_id, description, phone, whatsapp, instagram, website, avg_ticket::text as avg_ticket
      from app.partners where id = ${req.partnerId}::uuid for update`);
  if (!row) return "not_found";
  const categories = await tx.execute<{ id: string; name: string }>(sql`select id, name from app.partner_categories`);
  const plan = decide(toEditable(row), Object.fromEntries(categories.map((c) => [c.id, c.name])));
  if (!plan.ok) return { refusal: plan };

  const sets = partnerSets(plan.changes);
  const updated = await tx.execute(sql`update app.partners set ${sql.join(sets, sql`, `)} where id = ${req.partnerId}::uuid returning id`);
  if (updated.length === 0) return "not_found";
  await tx.execute(sql`select app.write_audit('support.partner_update', 'partner', ${req.partnerId}::uuid, null, ${req.partnerId}::uuid,
    ${JSON.stringify(plan.before)}::text::jsonb, ${JSON.stringify(plan.after)}::text::jsonb, ${req.reason})`);
  return { changed: Object.keys(plan.after) };
}
