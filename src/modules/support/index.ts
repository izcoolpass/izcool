// Domain
export { classifyAccountQuery, escapeLike, ROLE_LABEL, type AccountQuery, type AccountStatus } from "./domain/support";

// Use cases
export { resendInvite, setAccountStatus, sendPasswordReset, signOutEverywhere } from "./application/account-actions";
export { changeEmailAssisted } from "./application/email-change";
export { accountDetail, searchAccounts, type AccountSearchOutcome } from "./application/read";
export { unlockAttempts } from "./application/unlock";
export type { AccountDetail, AccountSummary, SupportActor, SupportDeps, SupportStore } from "./application/ports";

// Wiring
export { supportActor, supportDeps } from "./infrastructure/wiring";

// UI
export { AccountActions, type AccountActionHandlers } from "./ui/account-actions";
export { AccountActivity, AccountFacts, AccountProfiles } from "./ui/account-detail-sections";
export { AccountSearch, type SearchAction, type SearchState } from "./ui/account-search";
export { AccountResults, AccountStatusBadge } from "./ui/account-views";
