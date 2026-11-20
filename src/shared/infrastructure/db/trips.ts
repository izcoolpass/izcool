import "server-only";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { headers } from "next/headers";
import { after } from "next/server";
import { cache } from "react";
import { serverEnv } from "../env";
import { log } from "../logger";

/**
 * Dev/test instrument: how many times one page render waited on the database, logged once per
 * request as `db trips` (scripts/perf-pages.mjs reads these lines). Statements sent in the same
 * tick travel pipelined and count as ONE trip; `begin` and `commit` are a trip each.
 * Off in production and during `next build`. Only counts inside a React render: actions and route
 * handlers have no request-scoped `cache`, so they are skipped rather than miscounted.
 */
interface Tally {
  trips: number;
  statements: number;
  transactions: number;
  batchOpen: boolean;
  reporting: boolean;
}

let enabled: boolean | undefined;

export function tripCountingEnabled(): boolean {
  enabled ??= serverEnv().APP_ENV !== "production" && process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD;
  return enabled;
}

const tallyOf = cache((): Tally => ({ trips: 0, statements: 0, transactions: 0, batchOpen: false, reporting: false }));

function currentTally(): Tally | null {
  if (!tripCountingEnabled()) return null;
  const tally = tallyOf();
  // Outside a render `cache` does not memoize, so two calls return two objects.
  if (tally !== tallyOf()) return null;
  if (!tally.reporting) {
    tally.reporting = true;
    try {
      const path = headers().then(
        (h) => (h.get("x-pathname") ?? "?").split("?")[0]!,
        () => "?",
      );
      after(async () => {
        log.info("db trips", { path: await path, trips: tally.trips, statements: tally.statements, transactions: tally.transactions });
      });
    } catch {
      return null;
    }
  }
  return tally;
}

/** A transaction costs two trips of its own: `begin` and `commit`. */
export function countTransaction(): void {
  const tally = currentTally();
  if (!tally) return;
  tally.transactions += 1;
  tally.trips += 2;
}

/** Called by Drizzle's logger as each statement is sent. */
export function countStatement(): void {
  const tally = currentTally();
  if (!tally) return;
  tally.statements += 1;
  if (tally.batchOpen) return;
  tally.trips += 1;
  tally.batchOpen = true;
  setImmediate(() => {
    tally.batchOpen = false;
  });
}
