import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthHeading, NewPasswordForm, requireSession } from "@/modules/identity";
import { resetPasswordAction } from "../actions";
import { SignedInAs } from "../signed-in-as";

export const metadata: Metadata = { title: "Criar nova senha" };

export default async function ResetPasswordPage() {
  const state = await requireSession();
  if (state.kind === "suspended") redirect("/acesso-negado?motivo=conta-suspensa");
  if (state.kind === "invited") redirect("/convite");

  return (
    <>
      <AuthHeading title="Criar nova senha" />
      <SignedInAs email={state.context.account.email} />
      <NewPasswordForm
        action={resetPasswordAction}
        submitLabel="Salvar nova senha"
        errorExtra={
          <Link href="/esqueci-senha" className="mt-1 block">
            Pedir um novo link
          </Link>
        }
      />
    </>
  );
}
