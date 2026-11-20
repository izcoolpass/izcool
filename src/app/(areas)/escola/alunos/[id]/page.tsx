import type { Metadata } from "next";
import { MemberDetailPage } from "../../_membros/detail-page";

export const metadata: Metadata = { title: "Aluno" };

export default function Page({ params, searchParams }: PageProps<"/escola/alunos/[id]">) {
  return <MemberDetailPage kind="student" params={params} searchParams={searchParams} />;
}
