// Domain
export { BRAND_SIZES, BRAND_SLOTS, DEFAULT_ICON_PATH, SLOT_META, brandIconUrl, brandSlotFor, isBrandSize, isBrandSlot, versionOfPrefix, type BrandSize, type BrandSlot } from "./domain/slots";

// Use cases (called by thin adapters in src/app with `brandDeps()` / `brandActor()`)
export { brandIconFile, listBrandIcons, resetBrandIcon, uploadBrandIcon, type BrandIconFile } from "./application/brand";
export type { BrandActor, BrandDeps, BrandIconRow } from "./application/ports";

// Infrastructure
export { brandActor, brandDeps } from "./infrastructure/wiring";
export { BRAND_ICONS_TAG, currentBrandIcons } from "./infrastructure/current-icons";
