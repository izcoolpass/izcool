import type { Metadata } from "next";
import { headers } from "next/headers";
import { brandIconUrl, brandSlotFor, currentBrandIcons, versionOfPrefix, type BrandSlot } from "@/modules/brand";
import { serverEnv } from "@/shared/infrastructure/env";
import { requestHostKind } from "@/shared/infrastructure/http/request-host";

/** The slot of the CURRENT request (D131) and the upload id of its icons (null = the shipped ones). `test` wins over the address. */
export async function currentBrandSlot(): Promise<{ slot: BrandSlot; version: string | null }> {
  const env = serverEnv();
  const slot = brandSlotFor(requestHostKind(await headers(), env), env.APP_ENV);
  const row = (await currentBrandIcons()).find((r) => r.slot === slot);
  return { slot, version: row ? versionOfPrefix(row.filePrefix) : null };
}

/**
 * `metadata.icons` for the request. The file conventions (`app/icon.svg`, `favicon.ico`, `apple-icon.png`) are gone on
 * purpose: they would add their own <link> tags next to these. The shipped defaults live in `public/icons/default`.
 */
export async function brandIconsMetadata(): Promise<NonNullable<Metadata["icons"]>> {
  const { slot, version } = await currentBrandSlot();
  return {
    icon: [
      { url: brandIconUrl(slot, "32", version), sizes: "32x32", type: "image/png" },
      { url: brandIconUrl(slot, "192", version), sizes: "192x192", type: "image/png" },
    ],
    shortcut: [{ url: brandIconUrl(slot, "32", version), type: "image/png" }],
    apple: [{ url: brandIconUrl(slot, "180", version), sizes: "180x180", type: "image/png" }],
  };
}
