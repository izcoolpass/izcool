import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireActor } from "@/modules/identity";
import { InviteStoreForm, partnerCategories, schoolPartnerships, SchoolPartnerList, schoolPartnersActor } from "@/modules/partners";
import { Alert } from "@/shared/ui/alert";
import { PageHeader } from "@/shared/ui/navigation";
import { inviteStoreAction, schoolPartnershipAction } from "../actions";

export const metadata: Metadata = { title: "Lojas parceiras" };

/** US6.1/US6.2 — the coordination invites stores and manages the parcerias of its school. */
export default async function SchoolPartnersPage() {
  const actor = schoolPartnersActor(await requireActor("escola"));
  if (!actor.schoolId) notFound();
  const viewer = { accountId: actor.accountId };
  const [partnerships, categories] = await Promise.all([schoolPartnerships(viewer, actor.schoolId), partnerCategories(viewer)]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Lojas parceiras" description="Convide as lojas que dão desconto aos alunos e funcionários da escola." />
      {actor.isCoordinator ? (
        <InviteStoreForm categories={categories} action={inviteStoreAction} />
      ) : (
        <Alert tone="info" title="Somente a coordenação convida e gerencia lojas">
          Você pode ver as lojas parceiras. Para convidar ou pausar uma loja, fale com a coordenação da escola.
        </Alert>
      )}
      <SchoolPartnerList partnerships={partnerships} action={schoolPartnershipAction} canManage={actor.isCoordinator} />
    </div>
  );
}
