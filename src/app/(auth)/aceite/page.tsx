import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { areaOf, AuthHeading, homeFor, requireSession, SubmitForm } from "@/modules/identity";
import { LegalText, pendingAcceptances, privacyDeps } from "@/modules/privacy";
import { acceptanceReturnPath } from "@/shared/kernel/acceptance-path";
import { formatDate } from "@/shared/ui/format";
import { signOutAction } from "../actions";
import { AcceptanceForm, type AcceptanceItem } from "./acceptance-form";
import { acceptDocumentsAction } from "./actions";

export const metadata: Metadata = { title: "Aceitar documentos" };

/** D126 gate: the documents this account has not accepted yet (new version or first time). */
export default async function AcceptancePage({ searchParams }: PageProps<"/aceite">) {
  const params = await searchParams;
  const next = acceptanceReturnPath(typeof params.next === "string" ? params.next : null);
  const state = await requireSession();
  if (state.kind === "suspended") redirect("/acesso-negado?motivo=conta-suspensa");
  if (state.kind === "invited") redirect("/convite");

  const pending = await pendingAcceptances(privacyDeps(), state.claims.accountId);
  if (pending.length === 0) {
    const { resolution } = state;
    redirect((next ?? (resolution.kind === "selected" ? homeFor(areaOf(resolution.profile), null) : "/escolher-perfil")) as Route);
  }

  const items: AcceptanceItem[] = pending.map((doc) => ({
    key: `${doc.docType}|${doc.version}`,
    title: doc.title,
    content: (
      <>
        <p className="mb-3 text-label-sm font-normal text-muted-foreground">Versão de {formatDate(doc.effectiveAt)}</p>
        <LegalText body={doc.body ?? ""} headingOffset={1} />
      </>
    ),
  }));

  return (
    <>
      <AuthHeading title="Atualizamos nossos documentos" description="Atualizamos estes documentos. Para continuar usando o Izcool pass, leia e aceite." />
      <AcceptanceForm action={acceptDocumentsAction} items={items} next={next} />
      <SubmitForm action={signOutAction} label="Sair" variant="ghost" />
    </>
  );
}
