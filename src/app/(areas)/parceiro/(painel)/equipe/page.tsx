import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireActor } from "@/modules/identity";
import { partnerActor, partnerLocations, partnerStaff, StaffList } from "@/modules/partners";
import { PageHeader } from "@/shared/ui/navigation";
import { resetPinAction, saveStaffAction, staffStatusAction } from "../actions";

export const metadata: Metadata = { title: "Atendentes" };

/** US6.5 — attendants identified by a 4-digit PIN at the counter. */
export default async function StaffPage() {
  const actor = partnerActor(await requireActor("parceiro"));
  if (!actor.partnerId) notFound();
  const viewer = { accountId: actor.accountId };
  const [staff, locations] = await Promise.all([partnerStaff(viewer, actor.partnerId), partnerLocations(viewer, actor.partnerId)]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Atendentes" description="Quem registra descontos no balcão. Cada registro fica no nome de quem o fez." />
      <StaffList staff={staff} locations={locations} actions={{ save: saveStaffAction, pin: resetPinAction, status: staffStatusAction }} />
    </div>
  );
}
