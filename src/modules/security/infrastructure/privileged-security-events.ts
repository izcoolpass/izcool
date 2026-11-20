import "server-only";
import { sql } from "drizzle-orm";
import { sha256Hex } from "@/shared/infrastructure/crypto/timing-safe";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { log } from "@/shared/infrastructure/logger";
import { scrub, scrubDeep } from "@/shared/infrastructure/logger/scrub";
import type { SecurityEvent, SecurityEventSink } from "../application/ports";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidOrNull = (v: string | null | undefined) => (v && UUID.test(v) ? v : null);

/**
 * Writes to `app.security_events` through `app_private.log_security_event`, which folds repeats of
 * the same fingerprint within an hour. Everything is scrubbed (V13). Logging must never break the
 * request that triggered it, so failures only go to the server log.
 */
export const dbSecurityEvents: SecurityEventSink = {
  async record(event: SecurityEvent): Promise<void> {
    const message = event.message ? scrub(event.message).slice(0, 500) : null;
    // Paths and user agents are attacker-controlled text too: a CPF or email typed into a URL must
    // not reach the table in clear (INPUT-2).
    const path = event.path ? scrub(event.path).slice(0, 300) : null;
    const userAgent = event.userAgent ? scrub(event.userAgent).slice(0, 500) : null;
    const fingerprint = sha256Hex([event.kind, event.ip ?? "", path ?? "", message ?? ""].join("|"));
    const metadata = JSON.stringify(scrubDeep(event.metadata ?? {}));
    const method = event.method && /^[A-Z]{3,7}$/.test(event.method) ? event.method : null;
    const status = event.statusCode && event.statusCode >= 100 && event.statusCode <= 599 ? event.statusCode : null;
    try {
      await withSystemTransaction({ actorAccountId: uuidOrNull(event.actorAccountId), requestIp: event.ip ?? undefined, purpose: "security event" }, (tx) =>
        tx.execute(sql`select app_private.log_security_event(
          ${event.kind}, ${event.severity ?? "info"}::app.security_severity, ${status}::smallint, ${fingerprint},
          ${uuidOrNull(event.actorAccountId)}::uuid, ${uuidOrNull(event.schoolId)}::uuid, ${uuidOrNull(event.partnerId)}::uuid,
          ${event.ip ?? null}::inet, ${userAgent}, ${method}, ${path},
          ${message}, ${event.digest?.slice(0, 64) ?? null}, ${metadata}::text::jsonb)`),
      );
    } catch (error) {
      log.error("security event not recorded", { kind: event.kind }, error);
    }
  },
};
