import type { ImageKey, SiteImage, StoredContent, StoredImages } from "../domain/content";

export interface SiteActor {
  accountId: string;
  requestIp: string | null;
  isSuperAdmin: boolean;
}

export interface SiteRow {
  content: StoredContent;
  images: StoredImages;
  revision: number;
  updatedAt: string | null;
}

/** `patch` holds only the keys of the saved section: a string sets the override, null drops it (back to the default). */
export type ContentPatch = Partial<Record<keyof StoredContent, string | null>>;

export type SaveOutcome = { kind: "forbidden" } | { kind: "stale" } | { kind: "ok"; revision: number; changed: number };
export type ImageOutcome = { kind: "forbidden" } | { kind: "ok"; previous: SiteImage | null };

export interface SiteStore {
  read(): Promise<SiteRow>;
  /** One transaction: lock the row, compare the revision, merge the patch, bump the revision, write the audit row. */
  saveContent(actor: SiteActor, expectedRevision: number, patch: ContentPatch): Promise<SaveOutcome>;
  /** One transaction: set (or clear, with null) one image reference, write the audit row, then run `upload` (a failure rolls the row back). */
  setImage(actor: SiteActor, key: ImageKey, image: SiteImage | null, upload: () => Promise<void>): Promise<ImageOutcome>;
}

export interface SiteFiles {
  put(file: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(file: string): Promise<void>;
  read(file: string): Promise<Uint8Array | null>;
}

export type HeroOutput = { webp: Uint8Array } | "unreadable" | "too_small";
export type ShareOutput = { jpeg: Uint8Array } | "unreadable" | "too_small";

export interface SiteDeps {
  store: SiteStore;
  files: SiteFiles;
  images: { hero(bytes: Uint8Array): Promise<HeroOutput>; share(bytes: Uint8Array): Promise<ShareOutput> };
  newId: () => string;
}
