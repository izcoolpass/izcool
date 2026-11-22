import type { Metadata } from "next";
import { requireActor } from "@/modules/identity";
import { MfaAccountPanel, mfaDeps, readMfaStatus } from "@/modules/mfa";
import { AccountPage, Section } from "../../../_shell/account-page";
import { regenerateRecoveryCodesAction } from "./actions";

export const metadata: Metadata = { title: "Minha conta" };

/** US2.5 — the person's own data, profiles and password, plus the second step (D120), inside this area's shell. */
export default async function Page({ searchParams }: { searchParams: Promise<{ email?: string | string[] }> }) {
  const actor = await requireActor("admin");
  const status = await readMfaStatus(mfaDeps(), { accountId: actor.accountId });
  const mfa = (
    <Section id="verificacao" title="Verificação em duas etapas" description="Um código do app autenticador, além da senha, a cada login no painel.">
      <MfaAccountPanel status={status} regenerate={regenerateRecoveryCodesAction} />
    </Section>
  );
  return <AccountPage area="admin" emailOutcome={(await searchParams).email} after={mfa} />;
}
