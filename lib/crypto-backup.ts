/**
 * 100% Client-Side Encrypted Backup using Web Crypto API (AES-256-GCM + PBKDF2-SHA256).
 * Works in all modern browsers and Node.js 20+ (globalThis.crypto.subtle).
 */

export interface EncryptedBackupEnvelope {
  app: 'NextTube';
  encrypted: true;
  formatVersion: 1;
  algorithm: 'AES-GCM';
  kdf: 'PBKDF2';
  hash: 'SHA-256';
  iterations: number;
  salt: string; // base64 (16 bytes)
  iv: string; // base64 (12 bytes)
  ciphertext: string; // base64
  createdAt: string;
}

const DEFAULT_ITERATIONS = 150000;

function getSubtleCrypto(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment (HTTPS required).');
  }
  return c.subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Checks whether a parsed JSON object is an encrypted NextTube backup envelope.
 */
export function isEncryptedBackupPayload(raw: unknown): raw is EncryptedBackupEnvelope {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    obj.app === 'NextTube' &&
    obj.encrypted === true &&
    obj.algorithm === 'AES-GCM' &&
    obj.kdf === 'PBKDF2' &&
    typeof obj.salt === 'string' &&
    typeof obj.iv === 'string' &&
    typeof obj.ciphertext === 'string'
  );
}

/**
 * Encrypts a JSON backup string using AES-256-GCM derived from a user passphrase.
 */
export async function encryptBackupPayload(
  plaintextJson: string,
  passphrase: string,
  iterations = DEFAULT_ITERATIONS
): Promise<EncryptedBackupEnvelope> {
  const cleanPassphrase = passphrase.trim();
  if (cleanPassphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters long.');
  }

  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(cleanPassphrase, salt, iterations);

  const encoder = new TextEncoder();
  const encryptedBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    encoder.encode(plaintextJson)
  );

  return {
    app: 'NextTube',
    encrypted: true,
    formatVersion: 1,
    algorithm: 'AES-GCM',
    kdf: 'PBKDF2',
    hash: 'SHA-256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Decrypts an encrypted NextTube backup envelope back into its original JSON string.
 */
export async function decryptBackupPayload(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<string> {
  const cleanPassphrase = passphrase.trim();
  if (!cleanPassphrase) {
    throw new Error('Passphrase is required to decrypt this backup.');
  }

  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const iterations =
    typeof envelope.iterations === 'number' &&
    envelope.iterations >= 10000 &&
    envelope.iterations <= 1000000
      ? envelope.iterations
      : DEFAULT_ITERATIONS;

  const key = await deriveAesKey(cleanPassphrase, salt, iterations);

  try {
    const decryptedBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
    return new TextDecoder().decode(decryptedBuffer);
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted backup file.');
  }
}
