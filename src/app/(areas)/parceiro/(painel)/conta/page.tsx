import type { Metadata } from "next";
import { AccountPage } from "../../../../_shell/account-page";

export const metadata: Metadata = { title: "Minha conta" };

/** US2.5 — the person's own data, profiles and password, inside this area's shell. */
export default function Page() {
  return <AccountPage area="parceiro" />;
}
