import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { toLogoWebp } from "@/shared/infrastructure/image/logo";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import type { LocationStore, PartnerProfileStore, PartnershipStore, StaffStore } from "../application/ports";
import { conflictOf, pgErrorOf } from "./pg-errors";
import { PARTNER_LOGO_MIN_SOURCE, PARTNER_LOGO_OUTPUT } from "../domain/profile";
import {
  changePartnershipSql, createLocationSql, createStaffSql, isCurrentLogoSql, removeLocationSql, setLogoSql, setStaffPinSql, setStaffStatusSql,
  updateLocationSql, updateProfileSql, updateStaffSql,
} from "./partner-sql";

const identity = (actor: { accountId: string; requestIp: string | null }) => ({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined });

async function withConflict<T>(work: () => Promise<T>): Promise<T | { conflict: Record<string, string[]> }> {
  try {
    return await work();
  } catch (error) {
    const conflict = conflictOf(error);
    if (conflict) return conflict;
    throw error;
  }
}

/** Every write runs as the owner's own session, so RLS and the guard triggers stand under the use case. */
export const partnerProfileStore: PartnerProfileStore = {
  update: (actor, input) => withConflict(() => withUserTransaction(identity(actor), (tx) => updateProfileSql(executorOf(tx), actor.partnerId, input))),

  setLogo: (actor, path, upload) =>
    withUserTransaction(identity(actor), async (tx) => {
      const outcome = await setLogoSql(executorOf(tx), actor.partnerId, path);
      if (outcome !== "not_found") await upload();
      return outcome;
    }),

  isCurrentLogo: (viewer, partnerId, path) => withUserTransaction(identity(viewer), (tx) => isCurrentLogoSql(executorOf(tx), partnerId, path)),
};

export const locationStore: LocationStore = {
  create: (actor, input) => withUserTransaction(identity(actor), (tx) => createLocationSql(executorOf(tx), actor.partnerId, input)),
  update: (actor, id, input) => withUserTransaction(identity(actor), (tx) => updateLocationSql(executorOf(tx), actor.partnerId, id, input)),
  remove: (actor, id) => withUserTransaction(identity(actor), (tx) => removeLocationSql(executorOf(tx), actor.partnerId, id)),
};

export const staffStore: StaffStore = {
  create: (actor, input) => withConflict(() => withUserTransaction(identity(actor), (tx) => createStaffSql(executorOf(tx), actor.partnerId, input))),
  update: (actor, id, input) => withConflict(() => withUserTransaction(identity(actor), (tx) => updateStaffSql(executorOf(tx), actor.partnerId, id, input))),
  setPin: (actor, id, pinDigest) => withConflict(() => withUserTransaction(identity(actor), (tx) => setStaffPinSql(executorOf(tx), actor.partnerId, id, pinDigest))),
  setStatus: (actor, id, status) => withConflict(() => withUserTransaction(identity(actor), (tx) => setStaffStatusSql(executorOf(tx), actor.partnerId, id, status))),
};

export const partnershipStore: PartnershipStore = {
  async change(actor, partnershipId, side, decide) {
    try {
      return await withUserTransaction(identity(actor), (tx) => changePartnershipSql(executorOf(tx), partnershipId, side, decide));
    } catch (error) {
      // The guard trigger refused a transition the use case table allowed: same answer, nothing changed.
      if (pgErrorOf(error).hint === "partnership_transition") return "refused";
      throw error;
    }
  },
};

export const partnerLogoProcessor = {
  logo: (bytes: Uint8Array) => toLogoWebp(bytes, { size: PARTNER_LOGO_OUTPUT, minSide: PARTNER_LOGO_MIN_SOURCE }),
};
