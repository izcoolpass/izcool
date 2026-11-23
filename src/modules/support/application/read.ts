import { z } from "zod";
import { fail, ok, type Result } from "@/shared/kernel/result";
import type { AccountListQuery } from "../domain/account-list";
import { classifyAccountQuery, type AccountQuery } from "../domain/support";
import type { AccountDetail, AccountPage, AccountSummary, SupportActor, SupportDeps } from "./ports";

export const SEARCH_LIMIT = 30;

/** Text made only of digits, dots, dashes and spaces may be a CPF (a typo included): it is never sent back to the page. */
export function echoable(raw: string): string {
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
 * The search box. Text that is safe to show goes to the URL as `?q=` (the list filters and pages there), so
 * only a CPF-like entry is searched here: `results` stays null for everything else and the page navigates.
 * Finds accounts by e-mail (canonical form, D114), name, CPF (by its digest, never shown) or
 * member code. Null `results` when the box is empty or too short to search.
 */
export async function searchAccounts(deps: Pick<SupportDeps, "store" | "digest">, actor: SupportActor, rawQuery: string): Promise<Result<AccountSearchOutcome>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const query = classifyAccountQuery(rawQuery);
  const echo = echoable(rawQuery);
  if (!query || echo !== "") return ok({ results: null, kind: query?.kind ?? null, echo });
  const search = query.kind === "cpf" ? { kind: "cpf" as const, digest: deps.digest(query.digits, "cpf") } : query;
  return ok({ results: await deps.store.search(search), kind: query.kind, echo });
}

/** The account list the page shows by default: newest first, 25 per page, narrowed by the optional filter (same matching as the search). */
export async function listAccounts(deps: Pick<SupportDeps, "store" | "digest">, actor: SupportActor, params: AccountListQuery): Promise<Result<AccountPage>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const query = classifyAccountQuery(params.q);
  if (params.q !== "" && !query) return ok({ rows: [], total: 0, page: 1, pageCount: 1 });
  const filter = !query ? null : query.kind === "cpf" ? { kind: "cpf" as const, digest: deps.digest(query.digits, "cpf") } : query;
  return ok(await deps.store.list(filter, params.pagina));
}

/** D117 — one account with its profiles, cards, sessions, security events and audit. */
export async function accountDetail(deps: Pick<SupportDeps, "store">, actor: SupportActor, accountId: string): Promise<Result<AccountDetail>> {
  if (!actor.isSuperAdmin) return fail("FORBIDDEN");
  const id = z.uuid().safeParse(accountId);
  if (!id.success) return fail("NOT_FOUND", { message: "Não encontramos esta conta." });
  const detail = await deps.store.detail(id.data);
  return detail ? ok(detail) : fail("NOT_FOUND", { message: "Não encontramos esta conta." });
}
