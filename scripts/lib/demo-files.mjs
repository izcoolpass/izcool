// Storage helpers of the demo scripts (D122). The three private buckets are written by the server only
// (service key) and Supabase blocks direct SQL deletes on storage.objects, so every removal goes through
// the Storage API.
export const DEMO_BUCKETS = ["member-photos", "school-logos", "partner-logos"];

const PAGE = 1000;
const REMOVE_BATCH = 100;

/** Every object path of a bucket (files live one folder deep: `<owner id>/<file id>.webp`). Empty when the bucket does not exist. */
export async function listBucketPaths(storage, bucket) {
  const paths = [];
  const walk = async (prefix) => {
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await storage.from(bucket).list(prefix, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
      if (error) {
        if (/not found/i.test(error.message)) return;
        throw new Error(`storage list failed (${bucket}): ${error.message}`);
      }
      for (const entry of data) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.id === null) await walk(path);
        else paths.push(path);
      }
      if (data.length < PAGE) return;
    }
  };
  await walk("");
  return paths;
}

/** Removes the given paths in batches; returns how many were removed. */
export async function removePaths(storage, bucket, paths) {
  let removed = 0;
  for (let i = 0; i < paths.length; i += REMOVE_BATCH) {
    const batch = paths.slice(i, i + REMOVE_BATCH);
    const { error } = await storage.from(bucket).remove(batch);
    if (error) throw new Error(`storage remove failed (${bucket}): ${error.message}`);
    removed += batch.length;
  }
  return removed;
}

/** Deletes every object of the three demo buckets. */
export async function emptyDemoBuckets(storage) {
  const removed = {};
  for (const bucket of DEMO_BUCKETS) removed[bucket] = await removePaths(storage, bucket, await listBucketPaths(storage, bucket));
  return removed;
}

/** Uploads WebP files the way the app's file stores do and remembers them, so a failed or dry run can remove them. */
export function uploadTracker(storage) {
  const uploaded = [];
  return {
    uploaded,
    async put(bucket, path, webp) {
      const { error } = await storage.from(bucket).upload(path, webp, { contentType: "image/webp", upsert: false, cacheControl: "600" });
      if (error) throw new Error(`storage upload failed (${bucket}): ${error.message}`);
      uploaded.push({ bucket, path });
    },
    async removeAll() {
      let count = 0;
      for (const bucket of DEMO_BUCKETS) {
        const paths = uploaded.filter((u) => u.bucket === bucket).map((u) => u.path);
        count += await removePaths(storage, bucket, paths);
      }
      uploaded.length = 0;
      return count;
    },
  };
}
