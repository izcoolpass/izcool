import type { ReactNode } from "react";
import { AreaLayout } from "../../_shell/area-layout";

export default function Layout({ children }: { children: ReactNode }) {
  return <AreaLayout area="admin" wide>{children}</AreaLayout>;
}
