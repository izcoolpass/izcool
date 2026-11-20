import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { firstValues, historyDeps, memberHistory, MemberHistoryView, memberViewer } from "@/modules/history";
import { requireActor } from "@/modules/identity";
import { PageHeader } from "@/shared/ui/navigation";

export const metadata: Metadata = { title: "Histórico" };

/** US9.1 — what the member saved, use by use. Only the card in use: never a dependent's. */
export default async function MemberHistoryPage({ searchParams }: PageProps<"/carteirinha/historico">) {
  const actor = await requireActor("membro");
  const result = await memberHistory(historyDeps(), memberViewer(actor), firstValues(await searchParams));
  if (!result.success) notFound();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Histórico" description="Cada benefício que você usou nas lojas parceiras e quanto você economizou." />
      <MemberHistoryView {...result.data} />
    </div>
  );
}
