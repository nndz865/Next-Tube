import type { BackupPayloadV2 } from '@/lib/backup';

export const SYNC_TOKEN_PREFIX = 'NT-SYNC:v1:';
export const QR_MAX_TOKEN_CHARS = 1260;
const DEFAULT_SYNC_PBKDF2_ITERATIONS = 100_000;
// Binary header layout: [version=1 (1B)][flags (1B: bit0=deflate)][iterations uint32BE (4B)][salt (12B)][iv (12B)][ciphertext...]
const BINARY_HEADER_BYTES = 1 + 1 + 4 + 12 + 12;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

async function compressUtf8(text: string): Promise<{ bytes: Uint8Array; method: 'deflate' | 'none' }> {
  const raw = new TextEncoder().encode(text);
  if (typeof CompressionStream === 'undefined') {
    return { bytes: raw, method: 'none' };
  }
  try {
    const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
    if (compressed.length < raw.length) {
      return { bytes: compressed, method: 'deflate' };
    }
  } catch {
    // Fallback to uncompressed
  }
  return { bytes: raw, method: 'none' };
}

async function decompressUtf8(bytes: Uint8Array, method: 'deflate' | 'none'): Promise<string> {
  if (method === 'deflate') {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('This browser does not support deflate decompression.');
    }
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const out = new Uint8Array(await new Response(stream).arrayBuffer());
    return new TextDecoder().decode(out);
  }
  return new TextDecoder().decode(bytes);
}

async function deriveSyncKey(
  pin: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  const saltBuf = new Uint8Array(salt.byteLength);
  saltBuf.set(salt);
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuf,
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
 * Generates a cryptographically random 6-digit pairing PIN.
 */
export function generatePairingPin(): string {
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return String(arr[0] % 1_000_000).padStart(6, '0');
}

/**
 * Strips heavy cached video descriptions & redundant fields so typical libraries fit
 * cleanly inside a single scannable QR code while keeping all subscriptions, playlists,
 * folders, Watch Later, likes, and settings intact.
 */
export function buildCompactSyncBackup(full: BackupPayloadV2): BackupPayloadV2 {
  const subscribedSet = new Set(full.data.subscribedChannelIds || []);
  return {
    ...full,
    data: {
      ...full.data,
      savedVideosMap: {},
      channels: (full.data.channels || [])
        .filter((ch) => subscribedSet.has(ch.id))
        .map((ch) => ({
          id: ch.id,
          title: ch.title,
          avatar: '',
          handle: ch.handle,
          subscribers: '',
          verified: ch.verified,
          isSubscribed: true,
          videosCount: 0,
          description: '',
        })),
      historyVideoIds: (full.data.historyVideoIds || []).slice(0, 20),
      searchHistoryEntries: (full.data.searchHistoryEntries || []).slice(0, 15),
      watchProgressMap: {},
    },
  };
}

export function isDeviceSyncToken(raw: string): boolean {
  return typeof raw === 'string' && raw.trim().startsWith(SYNC_TOKEN_PREFIX);
}

export async function packEncryptedSyncToken(
  backupJson: string,
  pin: string,
  iterations: number = DEFAULT_SYNC_PBKDF2_ITERATIONS
): Promise<{
  token: string;
  charLength: number;
  qrEligible: boolean;
  compressed: boolean;
}> {
  if (!pin || pin.trim().length < 4) {
    throw new Error('Pairing PIN / passphrase must be at least 4 characters.');
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }

  const salt = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveSyncKey(pin.trim(), salt, iterations);

  const { bytes, method } = await compressUtf8(backupJson);
  const plainBuf = new Uint8Array(bytes.byteLength);
  plainBuf.set(bytes);

  const encrypted = new Uint8Array(
    await subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBuf)
  );

  // Single-layer compact binary framing (avoids double base64 inflation for crisp QR codes)
  const frame = new Uint8Array(BINARY_HEADER_BYTES + encrypted.byteLength);
  const view = new DataView(frame.buffer);
  frame[0] = 1; // format version 1
  frame[1] = method === 'deflate' ? 1 : 0;
  view.setUint32(2, iterations, false);
  frame.set(salt, 6);
  frame.set(iv, 18);
  frame.set(encrypted, 30);

  const token = `${SYNC_TOKEN_PREFIX}${bytesToBase64Url(frame)}`;

  return {
    token,
    charLength: token.length,
    qrEligible: token.length <= QR_MAX_TOKEN_CHARS,
    compressed: method === 'deflate',
  };
}

export async function unpackEncryptedSyncToken(
  rawToken: string,
  pin: string
): Promise<string> {
  const trimmed = rawToken.trim();
  if (!isDeviceSyncToken(trimmed)) {
    throw new Error('Invalid NextTube Sync Code. Must start with "NT-SYNC:v1:".');
  }
  if (!pin || pin.trim().length < 4) {
    throw new Error('Enter the Pairing PIN / passphrase (at least 4 characters).');
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }

  let frame: Uint8Array;
  try {
    frame = base64UrlToBytes(trimmed.slice(SYNC_TOKEN_PREFIX.length));
  } catch {
    throw new Error('Corrupted or truncated Sync Code.');
  }

  if (frame.byteLength <= BINARY_HEADER_BYTES + 16) {
    throw new Error('Corrupted or truncated Sync Code.');
  }

  const version = frame[0];
  const flags = frame[1];
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  const iterations = view.getUint32(2, false);

  if (version !== 1 || (flags !== 0 && flags !== 1) || iterations < 1000 || iterations > 1_000_000) {
    throw new Error('Unsupported or malformed Sync Code envelope.');
  }

  const method: 'deflate' | 'none' = flags === 1 ? 'deflate' : 'none';
  const salt = frame.slice(6, 18);
  const iv = frame.slice(18, 30);
  const cipher = frame.slice(30);

  const key = await deriveSyncKey(pin.trim(), salt, iterations);
  try {
    const decrypted = await subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return await decompressUtf8(new Uint8Array(decrypted), method);
  } catch {
    throw new Error('Incorrect Pairing PIN or corrupted Sync Code.');
  }
}
