import "server-only";
import { createHash } from "node:crypto";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import { signValue, verifyValue } from "@/shared/infrastructure/crypto/signed-value";
import { serverEnv } from "@/shared/infrastructure/env";
import type { ImportStore, ImportTokens, MembershipActor } from "../application/ports";
import { planImport } from "../domain/import-plan";
import { applyPlanSql, loadSnapshotSql, lockSchoolImports } from "./import-sql";
import { applyImportWithGuardians } from "./privileged-import-store";

const identity = (actor: MembershipActor) => ({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined });

/** Both phases run as the staff member's own session. Only a sheet with guardians (D135) goes through the privileged file, which switches back to that session for the member part. */
export const importStore: ImportStore = {
  async snapshot(schoolId, kind, mode, rows, actor) {
    return withUserTransaction(identity(actor), (tx) => loadSnapshotSql(executorOf(tx), schoolId, kind, mode, rows));
  },

  async apply(schoolId, meta, rows, errors, sealed, actor, guardians) {
    // D135: a sheet that names guardians also writes accounts and links, which only the privileged connection can.
    if (guardians && rows.some((r) => r.guardians?.length)) return applyImportWithGuardians(schoolId, meta, rows, errors, sealed, actor, guardians);
    return withUserTransaction(identity(actor), async (tx) => {
      const exec = executorOf(tx);
      await lockSchoolImports(exec, schoolId);
      const snapshot = await loadSnapshotSql(exec, schoolId, meta.kind, meta.mode, rows);
      const plan = planImport({ kind: meta.kind, mode: meta.mode, updateSuspended: meta.updateSuspended, total: meta.total, rows, errors, snapshot });
      if (plan.blocked) return { plan, jobId: null };
      return { plan, jobId: await applyPlanSql(exec, schoolId, meta, plan, sealed, actor.accountId) };
    });
  },
};

const PURPOSE = "member-import";

/** Signed with the cookie keyring (rotation-aware); the purpose keeps it from verifying as anything else. */
export const importTokens: ImportTokens = {
  sign: (value) => signValue(value, PURPOSE, serverEnv().COOKIE_KEYS, serverEnv().COOKIE_ACTIVE_KID),
  verify: (token) => verifyValue(token, PURPOSE, serverEnv().COOKIE_KEYS),
};

export const sha256Hex = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
