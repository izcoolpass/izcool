import type { Metadata } from "next";
import { MemberDetailPage } from "../../_membros/detail-page";

export const metadata: Metadata = { title: "Funcionário" };

export default function Page({ params, searchParams }: PageProps<"/escola/funcionarios/[id]">) {
  return <MemberDetailPage kind="employee" params={params} searchParams={searchParams} />;
}
