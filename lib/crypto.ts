import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

/**
 * AES-256-GCM encryption for stored WordPress Application Passwords.
 * The key comes from ENCRYPTION_KEY (64 hex chars = 32 bytes).
 * Generate one with: openssl rand -hex 32
 * If the key is missing, connecting a website is refused with an honest
 * message — passwords are never stored in plain text.
 */

function getKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY || "";
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    throw new Error(
      "ENCRYPTION_KEY is not set (or not 64 hex chars). Generate one with `openssl rand -hex 32` and set it in the environment. Website connecting is disabled until then.",
    );
  }
  return Buffer.from(raw, "hex");
}

export function isEncryptionConfigured(): boolean {
  return /^[0-9a-fA-F]{64}$/.test(process.env.ENCRYPTION_KEY || "");
}

/** Returns "ivHex:ciphertextHex:authTagHex". */
export function encryptSecret(plain: string): string {
  const key = getKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${ciphertext.toString("hex")}:${tag.toString("hex")}`;
}

export function decryptSecret(packed: string): string {
  const key = getKey();
  const parts = packed.split(":");
  if (parts.length !== 3) throw new Error("Stored credential is in an unknown format.");
  const [ivHex, ctHex, tagHex] = parts;
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const out = Buffer.concat([
    decipher.update(Buffer.from(ctHex, "hex")),
    decipher.final(),
  ]);
  return out.toString("utf8");
}
