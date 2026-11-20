import type { Metadata } from "next";
import { requireActor } from "@/modules/identity";
import { SchoolForm, schoolFormOptions } from "@/modules/tenancy";
import { BackLink, PageHeader } from "@/shared/ui/navigation";
import { createSchoolAction } from "../../actions";

export const metadata: Metadata = { title: "Nova escola" };

/** Stitch 3 — the school and its first coordinator are born together. */
export default async function NewSchoolPage() {
  const actor = await requireActor("admin");
  const options = await schoolFormOptions({ accountId: actor.accountId });
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/admin/escolas">Escolas</BackLink>
      <PageHeader title="Nova escola" description="A escola e o primeiro coordenador nascem juntos, numa operação só." />
      <SchoolForm action={createSchoolAction} options={options} />
    </div>
  );
}
