/**
 * Layer boundaries (plan §3, Blueprint §3.2):
 *   app → modules/<m>/index.ts → application → domain
 *   infrastructure implements application ports; domain is pure.
 */
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "domain-is-pure",
      comment: "domain may only import shared/kernel and shared/domain (and itself).",
      severity: "error",
      from: { path: "^src/(modules/[^/]+|shared)/domain/" },
      to: {
        path: "^src/",
        pathNot: ["^src/shared/(kernel|domain)/", "^src/modules/([^/]+)/domain/"],
      },
    },
    {
      name: "domain-no-io-packages",
      severity: "error",
      from: { path: "^src/(modules/[^/]+|shared)/domain/" },
      to: { dependencyTypes: ["npm"], pathNot: ["node_modules/zod/"] },
    },
    {
      name: "application-not-to-infrastructure",
      comment: "use cases depend on ports, never on adapters.",
      severity: "error",
      from: { path: "^src/modules/[^/]+/application/" },
      to: { path: "^src/(modules/[^/]+|shared)/infrastructure/", pathNot: ["^src/shared/infrastructure/env/"] },
    },
    {
      name: "modules-only-via-public-api",
      comment: "outside a module, import it only through modules/<m>/index.ts.",
      severity: "error",
      from: { path: "^src/(app|modules/([^/]+))/" },
      to: {
        path: "^src/modules/([^/]+)/.+",
        pathNot: ["^src/modules/([^/]+)/index\\.tsx?$", "^src/modules/$2/"],
      },
    },
    {
      name: "shared-ui-not-to-infrastructure",
      severity: "error",
      from: { path: "^src/shared/ui/" },
      to: { path: "^src/(modules|shared/infrastructure)/" },
    },
    {
      name: "shared-not-to-modules",
      severity: "error",
      from: { path: "^src/shared/" },
      to: { path: "^src/modules/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(\\.next|node_modules)/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default"] },
  },
};
