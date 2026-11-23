import type { BrandSize, BrandSlot } from "../domain/slots";

export interface BrandActor {
  accountId: string;
  requestIp: string | null;
  isSuperAdmin: boolean;
}

export interface BrandIconRow {
  slot: BrandSlot;
  /** `brand/<slot>/<upload id>` in the `site-assets` bucket. */
  filePrefix: string;
  updatedAt: string;
}

export type IconSet = Record<BrandSize, Uint8Array>;
export type IconOutput = { icons: IconSet } | "unreadable" | "too_small" | "not_square";

export type SetOutcome = { kind: "forbidden" } | { kind: "ok"; previous: string | null };
export type ClearOutcome = { kind: "forbidden" } | { kind: "not_found" } | { kind: "ok"; previous: string };

export interface BrandStore {
  list(): Promise<BrandIconRow[]>;
  /** One transaction: upsert the slot, write the audit row, then run `upload` (a failure rolls the row back). */
  set(actor: BrandActor, slot: BrandSlot, prefix: string, upload: () => Promise<void>): Promise<SetOutcome>;
  clear(actor: BrandActor, slot: BrandSlot): Promise<ClearOutcome>;
}

export interface BrandFiles {
  put(prefix: string, icons: IconSet): Promise<void>;
  removePrefix(prefix: string): Promise<void>;
  read(path: string): Promise<Uint8Array | null>;
}

export interface BrandDeps {
  store: BrandStore;
  files: BrandFiles;
  images: { icons(bytes: Uint8Array): Promise<IconOutput> };
  newId: () => string;
}
