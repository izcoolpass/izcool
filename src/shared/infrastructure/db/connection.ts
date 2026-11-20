import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@db/schema";
import { serverEnv } from "../env";
import { countStatement, tripCountingEnabled } from "./trips";

export type Database = PostgresJsDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

let cached: { client: postgres.Sql; db: Database } | undefined;

/**
 * One small pool per server instance. DATABASE_URL is the Supabase Shared Pooler in transaction
 * mode, which does not support prepared statements (`prepare: false`, per Supabase's Drizzle guide).
 */
function connect() {
  if (!cached) {
    const client = postgres(serverEnv().DATABASE_URL, {
      prepare: false,
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
      connection: { application_name: "izcool-pass-app" },
    });
    const logger = tripCountingEnabled() ? { logQuery: countStatement } : false;
    cached = { client, db: drizzle(client, { schema, casing: "snake_case", logger }) };
  }
  return cached;
}

export function database(): Database {
  return connect().db;
}

/** For graceful shutdown in scripts/tests. */
export async function closeDatabase(): Promise<void> {
  if (cached) {
    await cached.client.end({ timeout: 5 });
    cached = undefined;
  }
}
