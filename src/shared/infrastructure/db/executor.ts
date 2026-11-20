import type { SQL } from "drizzle-orm";
import type { Transaction } from "./connection";

/**
 * Anything that can run a statement inside the caller's transaction: a Drizzle transaction in the
 * app, or the rolled-back harness transaction in integration tests. Transaction-scoped SQL helpers
 * take this instead of opening their own transaction.
 */
export interface SqlExecutor {
  execute<T extends Record<string, unknown> = Record<string, unknown>>(query: SQL): PromiseLike<T[]>;
}

/** Adapts a Drizzle transaction (whose rows are postgres.js RowLists) to `SqlExecutor`. */
export function executorOf(tx: Transaction): SqlExecutor {
  return {
    async execute<T extends Record<string, unknown>>(query: SQL): Promise<T[]> {
      return (await tx.execute(query)) as unknown as T[];
    },
  };
}
