import "server-only";
import { sql } from "drizzle-orm";
import { after } from "next/server";
import { deliverNoticeRow } from "@/modules/security";
import { digest } from "@/shared/infrastructure/crypto/pii";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { serverEnv } from "@/shared/infrastructure/env";
import { log } from "@/shared/infrastructure/logger";
import { runOutbox } from "@/shared/infrastructure/privileged-outbox-worker";
import type { ContactNotice } from "../application/contact";

/** `YYYYMMDDHH` in UTC: the same message inside the same hour is one mail. */
const hour = (now: Date) => now.toISOString().slice(0, 13).replace(/[-T]/g, "");

/**
 * Queues the contact mail (outbox topic `email.notice`, the same delivery as every other notice) and kicks
 * delivery once the response is sent, so the team does not wait for the daily job. The row holds the visitor's
 * text until it is delivered and for 30 days after (the outbox purge); nothing about it is logged.
 */
export async function queueContactNotice(notice: ContactNotice): Promise<boolean> {
  const dedupeKey = `site_contact:${digest(notice.dedupeSeed, serverEnv().PII_HMAC_KEY, "rate_limit").slice(0, 40)}:${hour(new Date())}`;
  const rows = await withSystemTransaction({ actorAccountId: null, purpose: "site contact: enqueue" }, (tx) =>
    tx.execute<{ id: number }>(sql`insert into app.outbox (topic, payload, dedupe_key)
      values ('email.notice', ${JSON.stringify(notice.payload)}::text::jsonb, ${dedupeKey})
      on conflict (dedupe_key) do nothing
      returning id`),
  );
  if (rows.length === 0) return false;
  try {
    after(() => runOutbox({ "email.notice": deliverNoticeRow }, { limit: 5, topics: ["email.notice"], newestFirst: true }).catch((error: unknown) => log.error("contact delivery kick failed", {}, error)));
  } catch {
    // Outside a request scope the next scheduled run delivers it.
  }
  return true;
}
