import type { Metadata } from "next";
import { EditMemberPage } from "../../../_membros/edit-page";

export const metadata: Metadata = { title: "Editar funcionário" };

export default function Page({ params }: PageProps<"/escola/funcionarios/[id]/editar">) {
  return <EditMemberPage kind="employee" params={params} />;
}
