import { z } from "zod";
import { fail, ok, type Result } from "@/shared/kernel/result";
import { classifyAccountQuery, type AccountQuery } from "../domain/support";
import type { AccountDetail, AccountSummary, SupportActor, SupportDeps } from "./ports";

export const SEARCH_LIMIT = 30;

/** Text made only of digits, dots, dashes and spaces may be a CPF (a typo included): it is never sent back to the page. */
function echoable(raw: string): string {
  const text = raw.trim().slice(0, 120);
  return /^[\d.\-\s]{6,}$/.test(text) ? "" : text;
}

/** What the search screen needs back: the hits and how to describe the query WITHOUT echoing a CPF. */
export interface AccountSearchOutcome {
  results: AccountSummary[] | null;
  kind: AccountQuery["kind"] | null;
  /** The text to put back in the box; empty for a CPF (digits never travel back to the page). */
  echo: string;
}

/**
 * D117 — finds accounts by e-mail (canonical form, D114), name, CPF (by its digest, never shown) or
 * member code. Null `results` when the box is empty or too short to search.
 */
export async function searchAccounts(deps: Pick<SupportDeps, "store" | "digest">, actor: SupportActor, rawQuery: string): Promise<Result<AccountSearchOutcome>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const query = classifyAccountQuery(rawQuery);
  const echo = echoable(rawQuery);
  if (!query) return ok({ results: null, kind: null, echo });
  const search = query.kind === "cpf" ? { kind: "cpf" as const, digest: deps.digest(query.digits, "cpf") } : query;
  return ok({ results: await deps.store.search(search), kind: query.kind, echo });
}

/** D117 — one account with its profiles, cards, sessions, security events and audit. */
export async function accountDetail(deps: Pick<SupportDeps, "store">, actor: SupportActor, accountId: string): Promise<Result<AccountDetail>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const id = z.uuid().safeParse(accountId);
  if (!id.success) return fail("NOT_FOUND", { message: "Não encontramos esta conta." });
  const detail = await deps.store.detail(id.data);
  return detail ? ok(detail) : fail("NOT_FOUND", { message: "Não encontramos esta conta." });
}
