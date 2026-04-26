import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

const ALG = "aes-256-gcm";

function getKey() {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) throw new Error("ENCRYPTION_KEY env var not set");
  return scryptSync(secret, "storeagent-v1", 32);
}

export function encrypt(obj) {
  if (!obj) return null;
  const iv  = randomBytes(16);
  const key = getKey();
  const cipher = createCipheriv(ALG, key, iv);
  const data = Buffer.concat([
    cipher.update(JSON.stringify(obj), "utf8"),
    cipher.final(),
  ]);
  return { iv: iv.toString("hex"), data: data.toString("hex"), tag: cipher.getAuthTag().toString("hex") };
}

export function decrypt(enc) {
  if (!enc?.iv) return enc ?? {};        // plain object (dev/migration)
  const decipher = createDecipheriv(ALG, getKey(), Buffer.from(enc.iv, "hex"));
  decipher.setAuthTag(Buffer.from(enc.tag, "hex"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(enc.data, "hex")),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString("utf8"));
}
