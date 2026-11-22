import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** Imports that only infrastructure code may touch (plan §3: the browser never talks to the DB). */
const dataAccessPackages = [
  { name: "@supabase/supabase-js", message: "Only infrastructure adapters may use Supabase clients." },
  { name: "@supabase/ssr", message: "Only infrastructure adapters may use Supabase clients." },
  { name: "postgres", message: "Only src/shared/infrastructure/db may open DB connections." },
];

/**
 * The two privileged CLIENTS (owner DB transaction, Auth Admin API). Module adapters that use them
 * are named `privileged-*.ts` and are composed by the module's own wiring like any adapter.
 */
const privilegedPattern = {
  group: ["**/db/privileged", "**/db/privileged.*", "**/supabase/privileged-*"],
  message: "The privileged (service-role) client may only be imported from */infrastructure/privileged*.ts.",
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts", "playwright-report/**"]),
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-imports": ["error", { paths: dataAccessPackages, patterns: [privilegedPattern] }],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "Raw HTML is forbidden (XSS). Render text through React.",
        },
      ],
    },
  },
  {
    // Infrastructure layers are where data access lives.
    files: ["src/shared/infrastructure/**", "src/modules/*/infrastructure/**", "db/**", "tests/**", "scripts/**"],
    rules: { "no-restricted-imports": ["error", { patterns: [privilegedPattern] }] },
  },
  {
    // Privileged adapters themselves (and the tests that exercise them).
    files: [
      "src/shared/infrastructure/supabase/privileged*.ts",
      "src/shared/infrastructure/privileged*.ts",
      "src/shared/infrastructure/db/**",
      "src/modules/*/infrastructure/privileged*.ts",
      "tests/**",
      "scripts/**",
    ],
    rules: { "no-restricted-imports": "off" },
  },
]);
