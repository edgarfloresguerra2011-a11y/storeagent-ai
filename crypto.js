// =============================================
// crypto.js — Encripta/desencripta credenciales de proveedores
// Usa AES-256-GCM para máxima seguridad
// =============================================

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_LENGTH = 32;

function getKey() {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) throw new Error("ENCRYPTION_KEY not set in environment");
  // Derivar clave de 32 bytes del secreto usando scrypt
  return scryptSync(secret, "storeagent-salt-v1", KEY_LENGTH);
}

export function encrypt(plaintext) {
  if (!plaintext) return null;
  const key = getKey();
  const iv = randomBytes(16);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(plaintext), "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    iv: iv.toString("hex"),
    data: encrypted.toString("hex"),
    tag: authTag.toString("hex"),
  };
}

export function decrypt(encryptedObj) {
  if (!encryptedObj || !encryptedObj.iv) return null;
  const key = getKey();
  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(encryptedObj.iv, "hex")
  );
  decipher.setAuthTag(Buffer.from(encryptedObj.tag, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedObj.data, "hex")),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString("utf8"));
}

// Encriptar solo si es objeto plano (credenciales nuevas)
export function encryptCredentials(creds) {
  if (!creds) return null;
  // Si ya está encriptado (tiene campo iv), no re-encriptar
  if (creds.iv && creds.data && creds.tag) return creds;
  return encrypt(creds);
}

export function decryptCredentials(stored) {
  if (!stored) return {};
  // Si no está encriptado (dev/legacy), devolverlo tal cual
  if (!stored.iv) return stored;
  return decrypt(stored) || {};
}
