import type { ReactNode } from "react";
import { requireAcceptance } from "../../../_shell/acceptance-gate";
import { AreaLayout } from "../../../_shell/area-layout";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireAcceptance("parceiro");
  return <AreaLayout area="parceiro" wide>{children}</AreaLayout>;
}
