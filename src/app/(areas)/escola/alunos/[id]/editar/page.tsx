import type { Metadata } from "next";
import { EditMemberPage } from "../../../_membros/edit-page";

export const metadata: Metadata = { title: "Editar aluno" };

export default function Page({ params }: PageProps<"/escola/alunos/[id]/editar">) {
  return <EditMemberPage kind="student" params={params} />;
}
