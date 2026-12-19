import { createCipheriv, randomBytes, scrypt as scryptCallback } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const scrypt = promisify(scryptCallback);
const MAGIC = Buffer.from("KOJABK01");
const KEY_BYTES = 32;
const SCRYPT_OPTIONS = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function encryptBackup(input, passphrase) {
  if (typeof passphrase !== "string" || Buffer.byteLength(passphrase, "utf8") < 32) {
    throw new Error("Backup encryption key must contain at least 32 UTF-8 bytes.");
  }
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await scrypt(passphrase, salt, KEY_BYTES, SCRYPT_OPTIONS);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(input), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, salt, iv, tag, ciphertext]);
}

async function main() {
  const [, , inputPath, outputPath] = process.argv;
  if (!inputPath || !outputPath) throw new Error("Usage: node scripts/encrypt-backup.mjs <input> <output>");
  const passphrase = process.env.KOJACHEE_BACKUP_ENCRYPTION_KEY;
  if (!passphrase) throw new Error("KOJACHEE_BACKUP_ENCRYPTION_KEY is required.");
  const encrypted = await encryptBackup(await readFile(inputPath), passphrase);
  await writeFile(outputPath, encrypted, { mode: 0o600 });
  process.stdout.write("Encrypted backup written.\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
