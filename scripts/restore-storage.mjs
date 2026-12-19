import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const root = path.resolve(process.env.BACKUP_STORAGE_DIR || "backup/storage");
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const sha256 = value => createHash("sha256").update(value).digest("hex");
function safeSource(bucket, objectPath) {
  const bucketRoot = path.resolve(root, bucket);
  const target = path.resolve(bucketRoot, ...objectPath.split("/"));
  if (!target.startsWith(bucketRoot + path.sep)) throw new Error("Unsafe storage object path.");
  return target;
}

const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
if (manifest.version !== 1 || !Array.isArray(manifest.buckets) || !Array.isArray(manifest.files)) {
  throw new Error("Storage backup manifest is invalid.");
}
const { data: existingBuckets, error: listError } = await supabase.storage.listBuckets();
if (listError) throw new Error("Could not inspect restore buckets: " + listError.message);
const existing = new Set((existingBuckets || []).map(bucket => bucket.name));

for (const bucket of manifest.buckets) {
  if (existing.has(bucket.name)) continue;
  const { error } = await supabase.storage.createBucket(bucket.name, {
    public: bucket.public,
    fileSizeLimit: bucket.fileSizeLimit ?? undefined,
    allowedMimeTypes: bucket.allowedMimeTypes ?? undefined
  });
  if (error && !/already exists/i.test(error.message)) throw new Error("Could not create bucket " + bucket.name + ": " + error.message);
}

let restored = 0;
for (const file of manifest.files) {
  const source = safeSource(file.bucket, file.path);
  const bytes = await readFile(source);
  if (bytes.length !== file.size || sha256(bytes) !== file.sha256) {
    throw new Error("Backup object checksum mismatch: " + file.bucket + "/" + file.path);
  }
  const storage = supabase.storage.from(file.bucket);
  const { error: uploadError } = await storage.upload(file.path, bytes, {
    upsert: true,
    contentType: file.contentType || "application/octet-stream"
  });
  if (uploadError) throw new Error("Storage restore upload failed for " + file.bucket + "/" + file.path + ": " + uploadError.message);

  const { data: restoredBlob, error: verifyError } = await storage.download(file.path);
  if (verifyError || !restoredBlob) throw new Error("Storage restore verification failed for " + file.bucket + "/" + file.path);
  const restoredBytes = Buffer.from(await restoredBlob.arrayBuffer());
  if (sha256(restoredBytes) !== file.sha256) throw new Error("Restored object checksum mismatch: " + file.bucket + "/" + file.path);
  restored++;
}
process.stdout.write("Storage restore verified: " + restored + "/" + manifest.files.length + " objects.\n");
