import { defineConfig } from "drizzle-kit";

// Migrations use the direct connection (session features, no pooler limits); runtime uses the pooler.
const url = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DIRECT_DATABASE_URL or DATABASE_URL must be set");

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema/index.ts",
  out: "./supabase/migrations",
  dbCredentials: { url },
  schemaFilter: ["app"],
  // Supabase roles (anon, authenticated, service_role…) already exist; policies reference them.
  entities: { roles: { provider: "supabase" } },
  migrations: { prefix: "supabase" },
  strict: true,
  verbose: true,
});
