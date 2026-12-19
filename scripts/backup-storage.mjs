import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const root = path.resolve(process.env.BACKUP_STORAGE_DIR || "backup/storage");
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const manifest = { version: 1, createdAt: new Date().toISOString(), buckets: [], files: [] };
const sha256 = value => createHash("sha256").update(value).digest("hex");

function safeTarget(bucket, objectPath) {
  const bucketRoot = path.resolve(root, bucket);
  const target = path.resolve(bucketRoot, ...objectPath.split("/"));
  if (!target.startsWith(bucketRoot + path.sep)) throw new Error("Unsafe storage object path.");
  return target;
}

async function walkBucket(bucket, prefix = "") {
  const storage = supabase.storage.from(bucket);
  let offset = 0;
  const pageSize = 1000;
  while (true) {
    const { data, error } = await storage.list(prefix, {
      limit: pageSize,
      offset,
      sortBy: { column: "name", order: "asc" }
    });
    if (error) throw new Error("Storage listing failed for " + bucket + "/" + prefix + ": " + error.message);
    const entries = data || [];
    if (!entries.length) break;

    for (const entry of entries) {
      if (!entry.name || entry.name === "." || entry.name === "..") continue;
      const objectPath = prefix ? prefix + "/" + entry.name : entry.name;
      if (entry.id === null) {
        await walkBucket(bucket, objectPath);
        continue;
      }

      const { data: blob, error: downloadError } = await storage.download(objectPath);
      if (downloadError || !blob) {
        throw new Error("Storage download failed for " + bucket + "/" + objectPath + ": " + (downloadError?.message || "empty response"));
      }
      const bytes = Buffer.from(await blob.arrayBuffer());
      const target = safeTarget(bucket, objectPath);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, bytes);
      manifest.files.push({
        bucket,
        path: objectPath,
        size: bytes.length,
        sha256: sha256(bytes),
        contentType: entry.metadata?.mimetype || "application/octet-stream"
      });
    }

    offset += entries.length;
    if (entries.length < pageSize) break;
  }
}

const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
if (bucketError) throw new Error("Could not list Storage buckets: " + bucketError.message);
for (const bucket of buckets || []) {
  manifest.buckets.push({
    name: bucket.name,
    public: Boolean(bucket.public),
    fileSizeLimit: bucket.file_size_limit ?? null,
    allowedMimeTypes: bucket.allowed_mime_types ?? null
  });
  await walkBucket(bucket.name);
}
await mkdir(root, { recursive: true });
await writeFile(path.join(root, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
process.stdout.write("Storage backup complete: " + manifest.buckets.length + " buckets, " + manifest.files.length + " objects.\n");
