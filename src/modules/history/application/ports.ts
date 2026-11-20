import type { RateLimiter, SecurityEventSink } from "@/modules/security";
import type { MemberHistory, StoreFilters, StoreHistory } from "../domain/types";

/** Reads, as the caller's own session (RLS stays the second lock). Rows are always newest first. */
export interface HistoryStore {
  memberUses(viewer: { accountId: string }, card: { memberId: string; schoolId: string }, limit: number, offset: number): Promise<MemberHistory>;
  storeUses(viewer: { accountId: string }, partnerId: string, filters: StoreFilters, limit: number, offset: number): Promise<StoreHistory>;
}

export interface HistoryDeps {
  store: HistoryStore;
  limiter: RateLimiter;
  events: SecurityEventSink;
  now: () => Date;
  /** The zone whose calendar days the store owner's range is read in (the stores' schools may differ). */
  defaultTimeZone: string;
}

/** The member whose card is open: `card` is null on any other profile. Both ids come from the session, never from input. */
export interface MemberViewer {
  accountId: string;
  card: { memberId: string; schoolId: string } | null;
}

/** The owner of the active store: `partnerId` comes from the profile, never from input. */
export interface StoreViewer {
  accountId: string;
  requestIp: string | null;
  partnerId: string | null;
}
