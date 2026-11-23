import type { RateLimiter, SecurityEventSink } from "@/modules/security";
import type { AcceptedPlan, AddGuardianInput, GuardianRelationship, GuardianshipStatus, KnownAccount } from "../domain/guardianship";

/** School staff acting on their own school: `schoolId` comes from the active profile, never from input. */
export interface GuardianActor {
  accountId: string;
  requestIp: string | null;
  schoolId: string | null;
}

export type ScopedActor = GuardianActor & { schoolId: string };

export type AddOutcome =
  | { kind: "created"; status: "active" | "invited" }
  | { kind: "member_not_found" }
  | { kind: "adult" }
  | { kind: "limit" }
  | { kind: "duplicate" }
  | { kind: "own_account" };

export type RevokeOutcome = "ok" | "not_found";
export type ResendOutcome = "ok" | "not_found" | "not_invited";

export interface GuardianRow {
  id: string;
  guardianName: string;
  /** Already masked: the full address never leaves the server. */
  maskedEmail: string;
  relationship: GuardianRelationship;
  status: Exclude<GuardianshipStatus, "revoked">;
}

export interface GuardianshipStore {
  /** The account behind this e-mail by canonical comparison (D114), or null. */
  accountByEmail(email: string): Promise<KnownAccount>;
  /**
   * ONE transaction: lock the student (of THIS school), check room and duplicates, create the account
   * when new, insert the link, queue the invite or the notice and write the audit.
   */
  add(actor: ScopedActor, input: AddGuardianInput, plan: AcceptedPlan, accountId: string | null): Promise<AddOutcome>;
  /** ONE transaction: the link of a student of this school becomes revoked (reason required) + audit. */
  revoke(actor: ScopedActor, guardianshipId: string, reason: string): Promise<RevokeOutcome>;
  /** ONE transaction: cancels the pending invites of the account and queues a new one. Only for a link still invited. */
  resend(actor: ScopedActor, guardianshipId: string): Promise<ResendOutcome>;
}

/** Creates the Auth user (unconfirmed, no e-mail: the invite goes out from the outbox after commit). */
export interface GuardianAuthUsers {
  ensureUser(email: string, fullName: string): Promise<string | null>;
}

export interface GuardianshipDeps {
  store: GuardianshipStore;
  authUsers: GuardianAuthUsers;
  limiter: RateLimiter;
  events: SecurityEventSink;
  outbox: { deliverSoon(): void };
  /** D121: the demo only holds fictitious e-mails. */
  demo: boolean;
}
