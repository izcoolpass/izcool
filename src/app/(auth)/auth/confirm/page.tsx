import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeading, sessionState, SubmitForm } from "@/modules/identity";
import { Alert } from "@/shared/ui/alert";
import { confirmLinkAction } from "../../actions";

export const metadata: Metadata = { title: "Continuar", referrer: "no-referrer" };

const COPY: Record<string, { title: string; description: string }> = {
  invite: { title: "Ative sua conta", description: "Toque em Continuar para criar sua senha." },
  recovery: { title: "Criar nova senha", description: "Toque em Continuar para escolher uma senha nova." },
  magiclink: { title: "Confirmar seu e-mail", description: "Toque em Continuar para vincular sua carteirinha." },
  email_change: { title: "Confirmar novo e-mail", description: "Toque em Continuar para usar este endereço no seu acesso." },
};

/**
 * Interstitial for emailed links (V30). Opening the URL does nothing by itself — mail scanners that
 * pre-fetch links cannot burn the one-time token, and nobody is signed in without pressing the button.
 * When this browser is already signed in, it says so first (AUTH-8): a link sent by someone else
 * would otherwise swap the visitor into the sender's account without notice.
 */
export default async function ConfirmLinkPage({ searchParams }: PageProps<"/auth/confirm">) {
  const params = await searchParams;
  const tokenHash = typeof params.token_hash === "string" ? params.token_hash : null;
  const type = typeof params.type === "string" ? params.type : null;
  const copy = type && Object.hasOwn(COPY, type) ? COPY[type] : undefined;
  if (!tokenHash || !copy || !type) redirect("/link-expirado");
  const state = await sessionState();
  const current = state.kind === "anonymous" || state.kind === "revoked" ? null : state.context.account.email;

  return (
    <>
      <AuthHeading title={copy.title} description={copy.description} />
      {current ? (
        <Alert tone="warning" title={<>Você está conectado como <span className="break-all">{current}</span>.</>}>
          Ao continuar, você entra com a conta deste link. Se o link não foi enviado para você, não continue.
        </Alert>
      ) : null}
      <SubmitForm action={confirmLinkAction} fields={{ tokenHash, type }} label="Continuar" />
    </>
  );
}
