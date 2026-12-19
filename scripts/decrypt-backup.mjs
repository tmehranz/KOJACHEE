import { createDecipheriv, scrypt as scryptCallback } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const scrypt = promisify(scryptCallback);
const MAGIC = Buffer.from("KOJABK01");
const HEADER_BYTES = 8 + 16 + 12 + 16;
const SCRYPT_OPTIONS = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function decryptBackup(input, passphrase) {
  if (typeof passphrase !== "string" || Buffer.byteLength(passphrase, "utf8") < 32) {
    throw new Error("Backup encryption key must contain at least 32 UTF-8 bytes.");
  }
  if (input.length < HEADER_BYTES || !input.subarray(0, 8).equals(MAGIC)) {
    throw new Error("Backup file format is invalid.");
  }
  const salt = input.subarray(8, 24);
  const iv = input.subarray(24, 36);
  const tag = input.subarray(36, 52);
  const ciphertext = input.subarray(52);
  const key = await scrypt(passphrase, salt, 32, SCRYPT_OPTIONS);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

async function main() {
  const [, , inputPath, outputPath] = process.argv;
  if (!inputPath || !outputPath) throw new Error("Usage: node scripts/decrypt-backup.mjs <input> <output>");
  const passphrase = process.env.KOJACHEE_BACKUP_ENCRYPTION_KEY;
  if (!passphrase) throw new Error("KOJACHEE_BACKUP_ENCRYPTION_KEY is required.");
  const plaintext = await decryptBackup(await readFile(inputPath), passphrase);
  await writeFile(outputPath, plaintext, { mode: 0o600 });
  process.stdout.write("Backup authentication and decryption succeeded.\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error("Backup decryption failed: " + error.message); process.exitCode = 1; });
}
