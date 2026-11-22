import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading, requireActor } from "@/modules/identity";
import { CodeForm } from "@/modules/mfa";
import { Alert } from "@/shared/ui/alert";
import { SignedInAs } from "../../../signed-in-as";
import { recoverAction } from "../actions";

export const metadata: Metadata = { title: "Código de recuperação" };

/** D120 — lost phone: one recovery code removes the old app, then a new one is registered. */
export default async function RecoveryPage() {
  const actor = await requireActor("admin", { skipAdminMfa: true });
  return (
    <>
      <SignedInAs email={actor.email} />
      <AuthHeading title="Usar um código de recuperação" description="Digite um dos 10 códigos que você guardou ao ativar a verificação." />
      <Alert tone="warning" title="Isso remove o app atual">
        Depois do código, você cadastra um app novo e recebe códigos novos. Os que sobraram deixam de valer.
      </Alert>
      <CodeForm action={recoverAction} kind="recovery" label="Código de recuperação" description="Formato XXXX-XXXX." submitLabel="Usar código" />
      <p className="text-center text-body-md text-muted-foreground">
        <Link href="/admin/verificacao" className="font-semibold text-brand-text">
          Voltar para o código do app
        </Link>
      </p>
    </>
  );
}
