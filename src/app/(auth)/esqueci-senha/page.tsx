import type { Metadata } from "next";
import { AuthHeading, RecoveryForm } from "@/modules/identity";
import { BackLink } from "@/shared/ui/navigation";
import { recoveryAction } from "../actions";

export const metadata: Metadata = { title: "Esqueci minha senha" };

export default function ForgotPasswordPage() {
  return (
    <>
      <BackLink href="/login">Entrar</BackLink>
      <AuthHeading title="Esqueci minha senha" description="Informe seu e-mail ou CPF. Se houver uma conta, enviamos um link para criar uma senha nova." />
      <RecoveryForm action={recoveryAction} />
    </>
  );
}
