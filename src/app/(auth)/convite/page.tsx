import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthHeading, NewPasswordForm, requireSession } from "@/modules/identity";
import { brand } from "@/shared/config/brand";
import { acceptInviteAction } from "../actions";
import { ActivationSteps } from "../activation-steps";
import { SignedInAs } from "../signed-in-as";

export const metadata: Metadata = { title: "Ativar conta" };

export default async function InvitePage() {
  const state = await requireSession();
  if (state.kind === "suspended") redirect("/acesso-negado?motivo=conta-suspensa");
  if (state.kind === "active") redirect("/escolher-perfil");

  // Staff invitations have no card to activate: the student path is shown only to accounts without a role.
  const isStudentPath = !state.context.profiles.some((p) => p.kind === "role");

  return (
    <>
      {isStudentPath ? <ActivationSteps current={2} /> : null}
      <AuthHeading title="Crie sua senha" description={`Último passo para ativar sua conta no ${brand.name}.`} />
      <SignedInAs email={state.context.account.email} />
      <NewPasswordForm
        action={acceptInviteAction}
        submitLabel="Ativar minha conta"
        withTerms
        errorExtra={
          <Link href="/convite/pendente" className="mt-1 block">
            Como pedir um novo link
          </Link>
        }
      />
    </>
  );
}
