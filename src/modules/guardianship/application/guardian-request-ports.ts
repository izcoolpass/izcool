import type { RateLimiter, SecurityEventSink } from "@/modules/security";
import type { GuardianRelationship } from "../domain/guardianship";
import type { ClaimGuardianInput, RequestStatus, RequestVerdict } from "../domain/guardian-request";
import type { ScopedActor } from "./ports";

/** Any signed-in account asking for itself: the id comes from the session, never from the form. */
export interface ClaimActor {
  accountId: string;
  requestIp: string | null;
}

/** One request of the account, as the requester sees it. Only the child's first name leaves the server. */
export interface OwnGuardianRequest {
  id: string;
  childFirstName: string;
  schoolName: string;
  relationship: GuardianRelationship;
  status: RequestStatus;
  reason: string | null;
  createdAt: string;
}

/** One pending request, as the school sees it. The e-mail is already masked. */
export interface PendingGuardianRequest {
  id: string;
  studentName: string;
  memberCode: string;
  requesterName: string;
  maskedEmail: string;
  relationship: GuardianRelationship;
  createdAt: string;
  /** D99: the deciding person is the requester, or the student is in their own household. */
  ownHousehold: boolean;
}

export type ApproveOutcome = "ok" | "not_found" | "already_decided" | "own_household" | "requester_unavailable" | Exclude<RequestVerdict, "ok">;
export type RejectOutcome = "ok" | "not_found" | "already_decided" | "own_household";
export type CancelOutcome = "ok" | "not_found";

export interface GuardianRequestStore {
  /**
   * ONE transaction: finds the student by card code and birth date, checks every rule and creates the
   * pending request. Returns nothing about the match: the caller always answers the same.
   */
  submit(actor: ClaimActor, input: ClaimGuardianInput): Promise<void>;
  /** The account's requests of the last 90 days, newest first. */
  listOwn(accountId: string): Promise<OwnGuardianRequest[]>;
  /** ONE transaction: the account cancels its own pending request + audit. */
  cancel(actor: ClaimActor, requestId: string): Promise<CancelOutcome>;
  /**
   * ONE transaction: lock the student and the request (of THIS school), re-check every rule and the
   * maximum of two, create the ACTIVE link, mark the request approved, audit and queue the notice.
   */
  approve(actor: ScopedActor, requestId: string): Promise<ApproveOutcome>;
  /** ONE transaction: mark the request rejected (reason required) + audit + notice. */
  reject(actor: ScopedActor, requestId: string, reason: string): Promise<RejectOutcome>;
}

export interface GuardianRequestDeps {
  store: GuardianRequestStore;
  limiter: RateLimiter;
  events: SecurityEventSink;
  outbox: { deliverSoon(): void };
}
