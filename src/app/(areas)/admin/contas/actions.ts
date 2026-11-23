"use server";

import { revalidatePath } from "next/cache";
import { requireActor, type FormState } from "@/modules/identity";
import { changeEmailAssisted, resendInvite, searchAccounts, sendPasswordReset, setAccountStatus, signOutEverywhere, supportActor, supportDeps, unlockAttempts, type AccountSearchOutcome } from "@/modules/support";
import { formText } from "@/shared/kernel/form-data";
import type { Result } from "@/shared/kernel/result";

/**
 * Super admin support actions (D116, D117). Each one re-derives the actor, hands the raw form to its
 * use case and refreshes the detail page; hidden fields are only identifiers.
 */

type Fields = readonly string[];

async function run<T>(data: FormData, fields: Fields, handler: (raw: Record<string, string>, actor: ReturnType<typeof supportActor>) => Promise<Result<T>>): Promise<FormState> {
  const actor = supportActor(await requireActor("admin"));
  const raw = Object.fromEntries(fields.map((f) => [f, formText(data, f)]));
  const result = await handler(raw, actor);
  if (result.success) revalidatePath(`/admin/contas/${raw.accountId ?? ""}`);
  return result;
}

const BASE = ["accountId", "reason"] as const;

export async function sendPasswordResetAction(_: FormState, data: FormData): Promise<FormState> {
  return run(data, [...BASE, "adminPassword"], (raw, actor) => sendPasswordReset(supportDeps(), actor, raw));
}

export async function signOutEverywhereAction(_: FormState, data: FormData): Promise<FormState> {
  return run(data, BASE, (raw, actor) => signOutEverywhere(supportDeps(), actor, raw));
}

export async function changeEmailAction(_: FormState, data: FormData): Promise<FormState> {
  return run(data, [...BASE, "adminPassword", "email"], (raw, actor) => changeEmailAssisted(supportDeps(), actor, raw));
}

export async function setAccountStatusAction(_: FormState, data: FormData): Promise<FormState> {
  return run(data, [...BASE, "adminPassword", "status"], (raw, actor) => setAccountStatus(supportDeps(), actor, raw));
}

export async function resendInviteAction(_: FormState, data: FormData): Promise<FormState> {
  return run(data, BASE, (raw, actor) => resendInvite(supportDeps(), actor, raw));
}

export async function unlockAttemptsAction(_: FormState, data: FormData): Promise<FormState> {
  return run(data, BASE, (raw, actor) => unlockAttempts(supportDeps(), actor, raw));
}

/** A CPF-like search is an action, not a GET: the digits never reach the URL or the logs. Safe text is sent back so the page can filter the list by `?q=`. */
export async function searchAccountsAction(data: FormData): Promise<Result<AccountSearchOutcome>> {
  const actor = supportActor(await requireActor("admin"));
  return searchAccounts(supportDeps(), actor, formText(data, "q"));
}
