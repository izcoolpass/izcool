// Connectivity check for DATABASE_URL (prints host and server version, never credentials).
// Usage: node --env-file=.env.local scripts/db-ping.mjs
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const { hostname, port } = new URL(url);
const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10 });
try {
  const [row] = await sql`select current_setting('server_version') as version, current_user as role`;
  console.log(`ok ${hostname}:${port} postgres ${row.version} as ${row.role}`);
} catch (error) {
  console.error(`failed ${hostname}:${port}: ${error.code ?? ""} ${error.message}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 2 });
}
