import "server-only";
import { log } from "@/shared/infrastructure/logger";
import { storageBucket } from "@/shared/infrastructure/supabase/privileged-storage";
import { BRAND_SIZES, iconObjectPath } from "../domain/slots";
import type { BrandFiles } from "../application/ports";

/** Private bucket `site-assets` (D130): only the server writes and reads; `/api/brand-icon` is the public face. */
const bucket = () => storageBucket("site-assets");

export const brandFiles: BrandFiles = {
  async put(prefix, icons) {
    for (const size of BRAND_SIZES) {
      const { error } = await bucket().upload(iconObjectPath(prefix, size), icons[size], { contentType: "image/png", upsert: false, cacheControl: "31536000" });
      if (error) throw new Error(`storage upload failed: ${error.message}`);
    }
  },

  async removePrefix(prefix) {
    const { error } = await bucket().remove(BRAND_SIZES.map((size) => iconObjectPath(prefix, size)));
    if (error) throw new Error(`storage remove failed: ${error.message}`);
  },

  async read(path) {
    const { data, error } = await bucket().download(path);
    if (error || !data) {
      log.warn("brand icon read failed", { reason: error?.message ?? "no data" });
      return null;
    }
    return new Uint8Array(await data.arrayBuffer());
  },
};
