import type { Metadata, Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthHeading, requireActor, sessionState } from "@/modules/identity";
import { CodeForm, hasVerifiedFactor, mfaDeps, safeAdminNext } from "@/modules/mfa";
import { SignedInAs } from "../../signed-in-as";
import { verifyChallengeAction } from "./actions";

export const metadata: Metadata = { title: "Verificação em duas etapas" };

/** D120 — login step 2: the app code lifts the session to aal2. Opens at aal1; first-timers go to enrollment. */
export default async function VerificationPage({ searchParams }: PageProps<"/admin/verificacao">) {
  const params = await searchParams;
  const next = safeAdminNext(typeof params.next === "string" ? params.next : null);
  const actor = await requireActor("admin", { skipAdminMfa: true });
  const state = await sessionState();
  if (state.kind === "active" && state.claims.aal === "aal2") redirect(next as Route);

  if (!(await hasVerifiedFactor(mfaDeps()))) redirect(`/admin/verificacao/ativar?next=${encodeURIComponent(next)}` as Route);

  return (
    <>
      <SignedInAs email={actor.email} />
      <AuthHeading title="Verificação em duas etapas" description="Digite o código de 6 dígitos do seu app autenticador para abrir o painel." />
      <CodeForm action={verifyChallengeAction} label="Código do app" submitLabel="Verificar" hidden={{ next }} />
      <p className="text-center text-body-md text-muted-foreground">
        Perdeu o celular?{" "}
        <Link href="/admin/verificacao/recuperar" className="font-semibold text-brand-text">
          Usar um código de recuperação
        </Link>
      </p>
    </>
  );
}
