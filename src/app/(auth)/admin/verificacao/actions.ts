"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { requireActor, type FormState } from "@/modules/identity";
import { confirmEnrollment, mfaDeps, recoverAccess, safeAdminNext, startEnrollment, verifyChallenge, type EnrollmentStart } from "@/modules/mfa";
import { requestContext } from "@/shared/infrastructure/http/request-context";
import { formText } from "@/shared/kernel/form-data";
import type { Result } from "@/shared/kernel/result";

/**
 * D120 second-step actions. They are super-admin-only but must work at aal1 (that is their job), so
 * they ask `requireActor` to skip the second-step redirect and nothing else.
 */

const ENROLL_PATH = "/admin/verificacao/ativar";

async function adminAtFirstStep() {
  return requireActor("admin", { skipAdminMfa: true });
}

export async function verifyChallengeAction(_: FormState, data: FormData): Promise<FormState> {
  const actor = await adminAtFirstStep();
  const result = await verifyChallenge(mfaDeps(), { accountId: actor.accountId }, { code: formText(data, "code") }, await requestContext());
  if (!result.success) {
    if (result.error.code === "PRECONDITION_FAILED") redirect(ENROLL_PATH);
    return result;
  }
  redirect(safeAdminNext(formText(data, "next")) as Route);
}

export async function startEnrollmentAction(): Promise<Result<EnrollmentStart>> {
  const actor = await adminAtFirstStep();
  return startEnrollment(mfaDeps(), { accountId: actor.accountId });
}

export async function confirmEnrollmentAction(_: FormState, data: FormData): Promise<FormState> {
  const actor = await adminAtFirstStep();
  return confirmEnrollment(mfaDeps(), { accountId: actor.accountId }, { factorId: formText(data, "factorId"), code: formText(data, "code") }, await requestContext());
}

export async function recoverAction(_: FormState, data: FormData): Promise<FormState> {
  const actor = await adminAtFirstStep();
  const result = await recoverAccess(mfaDeps(), { accountId: actor.accountId, sessionId: actor.sessionId }, { code: formText(data, "code") }, await requestContext());
  if (!result.success) return result;
  redirect(result.data.redirectTo as Route);
}
