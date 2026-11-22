import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { AuthHeading, requireActor, sessionState } from "@/modules/identity";
import { EnrollFlow, hasVerifiedFactor, mfaDeps, safeAdminNext } from "@/modules/mfa";
import { SignedInAs } from "../../../signed-in-as";
import { confirmEnrollmentAction, startEnrollmentAction } from "../actions";

export const metadata: Metadata = { title: "Ativar verificação em duas etapas" };

/**
 * D120 — first access (or after a recovery code): QR code, first code, then the ten recovery codes.
 * The first code makes the factor active AND the session aal2 inside the action response, which
 * re-renders this page: it must keep rendering the same `EnrollFlow` (never redirect then), or the
 * recovery codes, held in its client state, would vanish before the admin could save them.
 */
export default async function EnrollPage({ searchParams }: PageProps<"/admin/verificacao/ativar">) {
  const params = await searchParams;
  const next = safeAdminNext(typeof params.next === "string" ? params.next : null);
  const actor = await requireActor("admin", { skipAdminMfa: true });
  const active = await hasVerifiedFactor(mfaDeps());
  const state = await sessionState();
  const secondStepDone = state.kind === "active" && state.claims.aal === "aal2";
  // An active factor on a session that has not used it yet goes to the code page, not to a new enrollment.
  if (active && !secondStepDone) redirect(`/admin/verificacao?next=${encodeURIComponent(next)}` as Route);

  return (
    <>
      <SignedInAs email={actor.email} />
      <AuthHeading
        title="Ative a verificação em duas etapas"
        description="O painel do super admin pede um código do seu celular a cada login. Leva um minuto."
      />
      <EnrollFlow start={startEnrollmentAction} confirm={confirmEnrollmentAction} doneHref={next} alreadyActive={active} />
    </>
  );
}
