import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeading, requireSession, SubmitForm } from "@/modules/identity";
import { completeActivationAction } from "../../actions";
import { SignedInAs } from "../../signed-in-as";

export const metadata: Metadata = { title: "Concluir ativação" };

/** Existing account opened the activation link: one confirmation binds the new card (US2.3). */
export default async function CompleteActivationPage() {
  const state = await requireSession();
  if (state.kind === "suspended") redirect("/acesso-negado?motivo=conta-suspensa");
  // A brand-new account finishes activation together with the password step.
  if (state.kind === "invited") redirect("/convite");

  return (
    <>
      <AuthHeading title="Adicionar a carteirinha à sua conta" description="Confirme para vincular a nova carteirinha à conta abaixo." />
      <SignedInAs email={state.context.account.email} />
      <SubmitForm action={completeActivationAction} label="Vincular carteirinha" errorTitle="Não foi possível vincular" />
    </>
  );
}
