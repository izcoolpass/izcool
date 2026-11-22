import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireActor } from "@/modules/identity";
import { AccountSearch, supportActor } from "@/modules/support";
import { PageHeader } from "@/shared/ui/navigation";
import { searchAccountsAction } from "./actions";

export const metadata: Metadata = { title: "Contas" };

/** D117 — find a person's account to help with a support request. Super admin only; the search itself is an action. */
export default async function AccountsPage() {
  const actor = supportActor(await requireActor("admin"));
  if (!actor.isSuperAdmin) notFound();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Contas" description="Encontre a conta de uma pessoa para ajudar com senha, e-mail ou acesso. Cada ação fica registrada na auditoria." />
      <AccountSearch action={searchAccountsAction} />
    </div>
  );
}
