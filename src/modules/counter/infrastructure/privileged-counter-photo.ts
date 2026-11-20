import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withSystemTransaction } from "@/shared/infrastructure/db/privileged";
import { log } from "@/shared/infrastructure/logger";
import { storageBucket } from "@/shared/infrastructure/supabase/privileged-storage";
import { counterPhotoPathSql } from "./counter-sql";

/** The bytes of one member photo for the counter: the file is only reached through a SQL check that this store may see it. */
export async function readCounterPhoto(partnerId: string, photoId: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const path = await withSystemTransaction({ actorAccountId: null, purpose: "counter: photo check" }, (tx) => counterPhotoPathSql(executorOf(tx), partnerId, photoId));
  if (!path) return null;
  const { data, error } = await storageBucket("member-photos").download(path);
  if (error || !data) {
    log.warn("counter photo read failed", { reason: error?.message ?? "no data" });
    return null;
  }
  return new Uint8Array(await data.arrayBuffer());
}
