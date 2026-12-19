import test from "node:test";
import assert from "node:assert/strict";
import { encryptBackup } from "../scripts/encrypt-backup.mjs";
import { decryptBackup } from "../scripts/decrypt-backup.mjs";

const key = "kojachee-test-backup-key-with-more-than-32-bytes";

test("backup encryption round-trips bytes with authenticated AES-256-GCM", async () => {
  const original = Buffer.from("KOJACHEE backup test payload\u0000with binary bytes", "utf8");
  const encrypted = await encryptBackup(original, key);
  assert.notDeepEqual(encrypted, original);
  assert.deepEqual(await decryptBackup(encrypted, key), original);
});

test("backup decryption rejects a wrong key and modified ciphertext", async () => {
  const encrypted = await encryptBackup(Buffer.from("sensitive test"), key);
  await assert.rejects(() => decryptBackup(encrypted, "wrong-key-that-is-at-least-32-bytes-long"), /Unsupported state|auth|authenticate|bad decrypt/i);
  const changed = Buffer.from(encrypted);
  changed[changed.length - 1] ^= 1;
  await assert.rejects(() => decryptBackup(changed, key));
});
