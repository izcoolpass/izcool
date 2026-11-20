import type { ReactNode } from "react";
import { AuthFrame } from "@/modules/identity";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthFrame>{children}</AuthFrame>;
}
