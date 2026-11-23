import type { ReactNode } from "react";
import { requireAcceptance } from "../../_shell/acceptance-gate";
import { AreaLayout } from "../../_shell/area-layout";

export default async function Layout({ children }: { children: ReactNode }) {
  await requireAcceptance("escola");
  return <AreaLayout area="escola" wide>{children}</AreaLayout>;
}
