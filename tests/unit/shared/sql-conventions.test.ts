import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((e) => {
    const full = join(dir, e);
    return statSync(full).isDirectory() ? files(full) : /\.tsx?$/.test(e) ? [full] : [];
  });
}

describe("SQL conventions", () => {
  it("JSON parameters are cast through text (postgres.js would double-encode a string typed as jsonb)", () => {
    const offenders = files(join(process.cwd(), "src")).flatMap((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .map((line, i) => ({ line, at: `${f}:${i + 1}` }))
        .filter(({ line }) => /\}::jsonb/.test(line) && !/::text::jsonb/.test(line))
        .map(({ at }) => at),
    );
    expect(offenders).toEqual([]);
  });
});
