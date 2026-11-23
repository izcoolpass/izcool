/**
 * D131: the icon of each address. Four slots; the one that applies to a request is decided here, pure, so it is unit-tested.
 * `test` wins over everything: in the test environment every address shows it, so testers can tell the environment apart.
 */
export const BRAND_SLOTS = ["app", "admin", "test", "marketing"] as const;
export type BrandSlot = (typeof BRAND_SLOTS)[number];

/** `maskable` is the Android adaptive icon (logo at 80% on the brand background). */
export const BRAND_SIZES = ["32", "180", "192", "512", "maskable"] as const;
export type BrandSize = (typeof BRAND_SIZES)[number];

export const isBrandSlot = (value: string): value is BrandSlot => (BRAND_SLOTS as readonly string[]).includes(value);
export const isBrandSize = (value: string): value is BrandSize => (BRAND_SIZES as readonly string[]).includes(value);

export const SLOT_META: Record<BrandSlot, { label: string; address: string }> = {
  app: { label: "App", address: "app.izcool.com.br" },
  admin: { label: "Admin", address: "admin.izcool.com.br" },
  test: { label: "Teste", address: "qualquer endereço do ambiente de teste" },
  marketing: { label: "Site", address: "izcool.com.br" },
};

/** The host kind is a string here on purpose: the domain does not import `shared/config`. */
export function brandSlotFor(hostKind: string, appEnv: string): BrandSlot {
  if (appEnv === "test") return "test";
  if (hostKind === "marketing") return "marketing";
  if (hostKind === "admin") return "admin";
  return "app";
}

/** Files that ship with the app, used when a slot has no upload. */
export const DEFAULT_ICON_PATH: Record<BrandSize, string> = {
  "32": "/icons/default/icon-32.png",
  "180": "/icons/default/apple-icon.png",
  "192": "/icons/icon-192.png",
  "512": "/icons/icon-512.png",
  maskable: "/icons/maskable-512.png",
};

/** Where the browser asks for an icon: the upload (`version` makes the URL immutable) or the shipped default. */
export function brandIconUrl(slot: BrandSlot, size: BrandSize, version?: string | null): string {
  // No upload: point at the shipped file itself. A redirect would be rewritten to https:// by the CSP's
  // upgrade-insecure-requests and costs a round trip on every page.
  return version ? `/api/brand-icon/${slot}/${size}?v=${version}` : DEFAULT_ICON_PATH[size];
}

/** Upload id of a stored prefix (`brand/<slot>/<id>`). */
export const versionOfPrefix = (prefix: string): string => prefix.slice(prefix.lastIndexOf("/") + 1);

export const iconObjectPath = (prefix: string, size: BrandSize): string => `${prefix}/${size}.png`;

export const ICON_MAX_BYTES = 2 * 1024 * 1024;
export const ICON_MIN_SIDE = 512;
