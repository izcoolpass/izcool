import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthHeading, LoginForm, sessionState } from "@/modules/identity";
import { SavedCardEraser } from "@/modules/membership";
import { brand } from "@/shared/config/brand";
import { currentHostKind } from "@/shared/infrastructure/http/current-host";
import { safeReturnPath } from "@/shared/kernel/return-path";
import { Alert } from "@/shared/ui/alert";
import { loginAction } from "../actions";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeReturnPath(typeof params.next === "string" ? params.next : null);
  if ((await sessionState()).kind === "active") redirect((await currentHostKind()) === "admin" ? "/admin" : "/escolher-perfil");

  return (
    <>
      <AuthHeading title={`Boas-vindas ao ${brand.name}`} description="Acesse sua conta para continuar." />
      {/* D93: signed out on this phone, so no saved card stays behind. */}
      <SavedCardEraser />
      {params.motivo === "sessao-encerrada" ? (
        <Alert tone="info" title="Sua sessão terminou">
          Por segurança, entre de novo. Isso acontece quando a senha muda ou a conta é encerrada em outro aparelho.
        </Alert>
      ) : null}
      <LoginForm action={loginAction} next={next} />
      <p className="text-center text-body-md text-muted-foreground">
        Recebeu um código da escola?{" "}
        <Link href="/ativar" className="font-semibold text-brand-text">
          Ativar com código
        </Link>
      </p>
      <p className="text-center text-label-sm font-normal text-muted-foreground">
        Ao entrar, você concorda com os{" "}
        <Link href="/termos" className="underline underline-offset-2">
          termos de uso
        </Link>
        .
      </p>
    </>
  );
}
