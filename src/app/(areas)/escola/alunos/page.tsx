import type { Metadata } from "next";
import { MembersListPage } from "../_membros/list-page";

export const metadata: Metadata = { title: "Alunos" };

export default function Page({ searchParams }: PageProps<"/escola/alunos">) {
  return <MembersListPage kind="student" searchParams={searchParams} />;
}
