import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import { requireActor } from "@/modules/identity";
import { SoonTag } from "@/shared/ui/badge";
import { EmptyState } from "@/shared/ui/feedback";
import { PageHeader } from "@/shared/ui/navigation";

export const metadata: Metadata = { title: "Financeiro" };

/** Billing is a backlog seam (D73): tables exist, no charging yet. */
export default async function FinancePage() {
  await requireActor("admin");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Financeiro" description="Planos das escolas e pacotes de dependentes." />
      <EmptyState
        icon={<Wallet />}
        title="Cobrança automática chega em breve"
        reason="No piloto, os planos são combinados por contrato. Quando a cobrança entrar, mensalidades, pagamentos e inadimplência aparecem aqui."
        action={<SoonTag />}
      />
    </div>
  );
}
