import type { GuardianFacts } from "../domain/import-guardians";

/** An address with no account yet: the import creates the Auth user before its transaction (the Auth API is not transactional). */
export interface GuardianAccountRequest {
  /** Canonical e-mail (D114): the key of everything that follows. */
  key: string;
  email: string;
  name: string;
}

/** D135 — what the student import needs from the guardian side. The links themselves are written inside the import's own transaction. */
export interface GuardianImportPort {
  /** Read-only facts (links, accounts, school day) for the dry run and the pre-apply plan; scoped to the school. */
  facts(schoolId: string, memberIds: readonly string[], emails: readonly string[], actorAccountId: string): Promise<GuardianFacts>;
  /** Auth user ids for addresses without an account (reuses one left by an earlier attempt). Canonical e-mail → id; an address that failed is absent. */
  ensureAccounts(accounts: readonly GuardianAccountRequest[]): Promise<ReadonlyMap<string, string>>;
  /** After commit: send the invites and notices queued in the outbox. */
  deliverSoon(): void;
  /** D121: the demo only holds fictitious e-mails. */
  demo: boolean;
}
