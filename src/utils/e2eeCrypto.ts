/**
 * Client-side Zero-Knowledge E2EE cryptography using standard Web Crypto API (AES-256-GCM + PBKDF2/HKDF).
 * Works in browsers, Chrome/Firefox extensions, and Node.js >= 20.
 */

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_KDF_ITERATIONS = 210000;
const SESSION_DEK_KEY = 'unihub_e2ee_session_dek';

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) non disponibile in questo contesto.');
  }
  return subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function normalizeRecoveryKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Genera una Recovery Key leggibile da 24 caratteri (120 bit di entropia).
 */
export function generateRecoveryKey(): string {
  const randomBytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(randomBytes);
  let chars = '';
  for (let i = 0; i < randomBytes.length; i++) {
    chars += RECOVERY_ALPHABET[randomBytes[i] % RECOVERY_ALPHABET.length];
  }
  return chars.match(/.{1,4}/g)!.join('-');
}

export function generateSaltBase64(): string {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

export async function generateDek(): Promise<CryptoKey> {
  return getSubtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function exportDekRaw(dek: CryptoKey): Promise<string> {
  const raw = await getSubtle().exportKey('raw', dek);
  return bytesToBase64(new Uint8Array(raw));
}

export async function importDekRaw(b64: string): Promise<CryptoKey> {
  const raw = base64ToBytes(b64);
  return getSubtle().importKey('raw', toArrayBuffer(raw), { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

async function derivePbkdf2Kek(secret: string, saltB64: string, iterations: number): Promise<CryptoKey> {
  const subtle = getSubtle();
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(base64ToBytes(saltB64)),
      iterations,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function derivePasswordKek(
  password: string,
  saltB64: string,
  iterations: number = DEFAULT_KDF_ITERATIONS
): Promise<CryptoKey> {
  return derivePbkdf2Kek(password, saltB64, iterations);
}

export async function deriveRecoveryKek(
  recoveryKey: string,
  saltB64: string,
  iterations: number = DEFAULT_KDF_ITERATIONS
): Promise<CryptoKey> {
  return derivePbkdf2Kek(normalizeRecoveryKey(recoveryKey), saltB64, iterations);
}

/**
 * Prova di possesso della Recovery Key (non rivela né la chiave né la KEK al server).
 */
export async function deriveRecoveryAuthProof(recoveryKey: string, saltB64: string): Promise<string> {
  const encoder = new TextEncoder();
  const input = encoder.encode(`unihub-recovery-auth:${saltB64}:${normalizeRecoveryKey(recoveryKey)}`);
  const digest = await getSubtle().digest('SHA-256', input);
  return bytesToBase64(new Uint8Array(digest));
}

export async function derivePrfKek(prfOutput: ArrayBuffer | Uint8Array, saltB64: string): Promise<CryptoKey> {
  const subtle = getSubtle();
  const ikmBytes = prfOutput instanceof Uint8Array ? prfOutput : new Uint8Array(prfOutput);
  const baseKey = await subtle.importKey('raw', toArrayBuffer(ikmBytes), 'HKDF', false, ['deriveKey']);
  const info = new TextEncoder().encode('UniHub-Passkey-DEK-Wrap-v1');
  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(base64ToBytes(saltB64)),
      info
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptBytesWithKey(plainBytes: Uint8Array, key: CryptoKey): Promise<{ iv: string; ciphertext: string }> {
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const encrypted = await getSubtle().encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plainBytes)
  );
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted))
  };
}

async function decryptBytesWithKey(ivB64: string, ciphertextB64: string, key: CryptoKey): Promise<Uint8Array> {
  const decrypted = await getSubtle().decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(ivB64)) },
    key,
    toArrayBuffer(base64ToBytes(ciphertextB64))
  );
  return new Uint8Array(decrypted);
}

export async function wrapDek(dek: CryptoKey, kek: CryptoKey): Promise<string> {
  const rawDek = new Uint8Array(await getSubtle().exportKey('raw', dek));
  const envelope = await encryptBytesWithKey(rawDek, kek);
  return JSON.stringify(envelope);
}

export async function unwrapDek(wrappedJson: string, kek: CryptoKey): Promise<CryptoKey> {
  const parsed = JSON.parse(wrappedJson);
  if (!parsed?.iv || !parsed?.ciphertext) {
    throw new Error('Chiave DEK cifrata non valida.');
  }
  const rawDek = await decryptBytesWithKey(parsed.iv, parsed.ciphertext, kek);
  return getSubtle().importKey('raw', toArrayBuffer(rawDek), { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function encryptVaultPayload(payload: unknown, dek: CryptoKey): Promise<string> {
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const { iv, ciphertext } = await encryptBytesWithKey(plainBytes, dek);
  return JSON.stringify({
    version: 1,
    alg: 'AES-256-GCM',
    iv,
    ciphertext
  });
}

export async function decryptVaultPayload<T = any>(vaultJson: string, dek: CryptoKey): Promise<T> {
  const parsed = JSON.parse(vaultJson);
  if (!parsed?.iv || !parsed?.ciphertext) {
    throw new Error('Vault cifrato non valido.');
  }
  const plainBytes = await decryptBytesWithKey(parsed.iv, parsed.ciphertext, dek);
  return JSON.parse(new TextDecoder().decode(plainBytes)) as T;
}

export async function saveSessionDek(dek: CryptoKey): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const rawB64 = await exportDekRaw(dek);
    try {
      window.sessionStorage?.setItem(SESSION_DEK_KEY, rawB64);
    } catch {
      // ignore
    }
    const gChrome = (globalThis as any).chrome;
    if (gChrome?.storage?.session?.set) {
      await gChrome.storage.session.set({ [SESSION_DEK_KEY]: rawB64 }).catch(() => {});
    }
  } catch {
    // ignore
  }
}

export async function loadSessionDek(): Promise<CryptoKey | null> {
  if (typeof window === 'undefined') return null;
  try {
    let rawB64: string | null = null;
    try {
      rawB64 = window.sessionStorage?.getItem(SESSION_DEK_KEY) || null;
    } catch {
      rawB64 = null;
    }
    if (!rawB64) {
      const gChrome = (globalThis as any).chrome;
      if (gChrome?.storage?.session?.get) {
        const res = await gChrome.storage.session.get([SESSION_DEK_KEY]).catch(() => ({}));
        rawB64 = res?.[SESSION_DEK_KEY] || null;
      }
    }
    if (!rawB64) return null;
    return await importDekRaw(rawB64);
  } catch {
    return null;
  }
}

export async function clearSessionDek(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem(SESSION_DEK_KEY);
  } catch {
    // ignore
  }
  try {
    const gChrome = (globalThis as any).chrome;
    if (gChrome?.storage?.session?.remove) {
      await gChrome.storage.session.remove([SESSION_DEK_KEY]).catch(() => {});
    }
  } catch {
    // ignore
  }
}
