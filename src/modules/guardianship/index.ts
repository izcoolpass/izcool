// Domain
export { GUARDIAN_LIMIT, maskEmail, RELATIONSHIP_LABEL, RELATIONSHIPS, type GuardianRelationship } from "./domain/guardianship";

// Use cases (called by thin Server Action adapters in src/app)
export { addGuardian, resendGuardianInvite, revokeGuardian } from "./application/guardians";
export type { GuardianRow } from "./application/ports";

// Reads and wiring
export { memberGuardians } from "./infrastructure/guardian-queries";
export { guardianActor, guardianshipDeps } from "./infrastructure/wiring";

// UI
export { GuardiansCard } from "./ui/guardians-card";
