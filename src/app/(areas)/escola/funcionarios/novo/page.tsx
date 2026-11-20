import type { Metadata } from "next";
import { NewMemberPage } from "../../_membros/new-page";

export const metadata: Metadata = { title: "Novo funcionário" };

export default function Page() {
  return <NewMemberPage kind="employee" />;
}
