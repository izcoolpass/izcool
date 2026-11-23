import type { Metadata, Route } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/modules/identity";
import { PartnerEditForm, partnerAdminDetail, partnerCategories } from "@/modules/partners";
import { BackLink, PageHeader } from "@/shared/ui/navigation";
import { adminEditPartnerAction } from "../../actions";

export const metadata: Metadata = { title: "Editar loja" };

/** D133 — the platform admin corrects a store's data, with a reason that stays in the history. */
export default async function AdminEditPartnerPage({ params }: PageProps<"/admin/parceiros/[id]/editar">) {
  const actor = await requireActor("admin");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const viewer = { accountId: actor.accountId };
  const [partner, categories] = await Promise.all([partnerAdminDetail(viewer, id.data), partnerCategories(viewer)]);
  if (!partner) notFound();
  const doneHref = `/admin/parceiros/${partner.id}` as Route;

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={doneHref}>{partner.tradeName}</BackLink>
      <PageHeader title="Editar loja" description="Edição de suporte. O logo e a capa ficam com o responsável pela loja." />
      <PartnerEditForm partner={partner} categories={categories} action={adminEditPartnerAction} doneHref={doneHref} />
    </div>
  );
}
