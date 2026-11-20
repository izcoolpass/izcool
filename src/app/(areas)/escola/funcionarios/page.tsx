import type { Metadata } from "next";
import { MembersListPage } from "../_membros/list-page";

export const metadata: Metadata = { title: "Funcionários" };

export default function Page({ searchParams }: PageProps<"/escola/funcionarios">) {
  return <MembersListPage kind="employee" searchParams={searchParams} />;
}
