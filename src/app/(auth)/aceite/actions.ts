"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { areaOf, homeFor, requireSession, type FormState } from "@/modules/identity";
import { acceptDocuments, pendingAcceptances, privacyDeps } from "@/modules/privacy";
import { acceptanceReturnPath } from "@/shared/kernel/acceptance-path";
import { formText } from "@/shared/kernel/form-data";
import { fail } from "@/shared/kernel/result";
import { requestContext } from "@/shared/infrastructure/http/request-context";

/** Thin adapter: the account comes from the session; the form only says which versions were read. */
export async function acceptDocumentsAction(_: FormState, data: FormData): Promise<FormState> {
  const state = await requireSession();
  if (state.kind !== "active") redirect("/escolher-perfil");
  const accountId = state.claims.accountId;
  const deps = privacyDeps();
  const pending = await pendingAcceptances(deps, accountId);
  const next = acceptanceReturnPath(formText(data, "next"));
  const resolution = state.resolution;
  const destination = (next ?? (resolution.kind === "selected" ? homeFor(areaOf(resolution.profile), null) : "/escolher-perfil")) as Route;
  // A double submit or a second tab already accepted everything: nothing left to ask, carry on.
  if (pending.length === 0) redirect(destination);
  const chosen = data.getAll("doc").filter((v): v is string => typeof v === "string");
  const accepted = pending.filter((doc) => chosen.includes(`${doc.docType}|${doc.version}`));
  if (accepted.length < pending.length) {
    return fail("VALIDATION_FAILED", { message: "Marque “Li e aceito” em todos os documentos para continuar." });
  }
  const result = await acceptDocuments(deps, accountId, accepted.map(({ docType, version }) => ({ docType, version })), await requestContext());
  if (!result.success) return result;
  redirect(destination);
}
