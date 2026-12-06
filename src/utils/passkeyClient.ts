/**
 * WebAuthn / Passkey client helpers with PRF extension support and localhost bridge
 * for Chrome/Firefox extensions (where moz-extension:// and chrome-extension:// block WebAuthn directly).
 */

import { getBackendOrigin } from './backendConfig';

const PRF_EVAL_INPUT_TEXT = 'UniHub-E2EE-PRF-v1';

export function isExtensionOrigin(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.location.protocol === 'chrome-extension:' || window.location.protocol === 'moz-extension:')
  );
}

export function isPasskeySupported(): boolean {
  if (typeof window === 'undefined') return false;
  if (isExtensionOrigin()) {
    return Boolean(globalThis.crypto?.subtle);
  }
  return (
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

export function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBuffer(b64url: string): ArrayBuffer {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function getPrfFirstInput(): ArrayBuffer {
  return new TextEncoder().encode(PRF_EVAL_INPUT_TEXT).buffer;
}

function formatPasskeyError(err: any): Error {
  const msg = String(err?.message || err || '');
  if (err?.name === 'SecurityError' || /insecure/i.test(msg)) {
    return new Error(`WebAuthn non disponibile su questa origine; usa ${getBackendOrigin()} o la Recovery Key.`);
  }
  if (err?.name === 'NotAllowedError') {
    return new Error('Operazione Passkey annullata o scaduta.');
  }
  return err instanceof Error ? err : new Error(msg || 'Errore Passkey');
}

async function runPasskeyViaBridge(
  mode: 'create' | 'get',
  options: any,
  apiBaseUrl: string
): Promise<any> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto non disponibile.');
  }

  const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const rawKeyBuf = await subtle.exportKey('raw', aesKey);
  const keyB64Url = bufferToBase64Url(rawKeyBuf);

  const normalizedApi = apiBaseUrl.replace(/\/+$/, '');
  const webOrigin = normalizedApi.endsWith('/api') ? normalizedApi.slice(0, -4) : normalizedApi;

  const initRes = await fetch(`${normalizedApi}/passkey/bridge/init`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, options })
  });
  if (!initRes.ok) {
    throw new Error(`Impossibile avviare il bridge Passkey su ${webOrigin}.`);
  }
  const { bridgeId } = await initRes.json();

  const bridgeUrl = `${webOrigin}/passkey-bridge?id=${encodeURIComponent(bridgeId)}#key=${encodeURIComponent(keyB64Url)}`;
  const extApi = (globalThis as any).browser?.tabs || (globalThis as any).chrome?.tabs;
  let openedTabId: number | undefined;

  if (extApi?.create) {
    const tab = await extApi.create({ url: bridgeUrl, active: true }).catch(() => null);
    if (tab?.id !== undefined) openedTabId = tab.id;
  } else if (typeof window !== 'undefined' && window.open) {
    window.open(bridgeUrl, '_blank', 'width=460,height=520');
  }

  const deadline = Date.now() + 90_000;
  try {
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 600));
      const pollRes = await fetch(`${normalizedApi}/passkey/bridge/${encodeURIComponent(bridgeId)}`);
      if (!pollRes.ok) {
        throw new Error('Sessione Passkey scaduta.');
      }
      const data = await pollRes.json();
      if (data.status === 'error') {
        await fetch(`${normalizedApi}/passkey/bridge/${encodeURIComponent(bridgeId)}?consume=1`).catch(() => {});
        throw new Error(data.error || 'Autenticazione Passkey non riuscita.');
      }
      if (data.status === 'completed' && data.encryptedResult) {
        await fetch(`${normalizedApi}/passkey/bridge/${encodeURIComponent(bridgeId)}?consume=1`).catch(() => {});
        const iv = base64ToArrayBuffer(data.encryptedResult.iv);
        const ciphertext = base64ToArrayBuffer(data.encryptedResult.ciphertext);
        const plainBuf = await subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertext);
        const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
        if (parsed.prfOutputB64Url) {
          parsed.prfOutput = base64UrlToBuffer(parsed.prfOutputB64Url);
        }
        return parsed;
      }
    }
    throw new Error('Timeout in attesa della conferma Passkey nella scheda del browser.');
  } finally {
    if (openedTabId !== undefined && extApi?.remove) {
      setTimeout(() => {
        extApi.remove(openedTabId).catch(() => {});
      }, 400);
    }
  }
}

export interface RegisteredPasskeyMaterial {
  credentialId: string;
  publicKeySpki: string;
  alg: number;
  transports: string[];
  prfEnabled: boolean;
  prfOutput?: ArrayBuffer;
}

export async function createWebAuthnPasskey(
  options: {
    challenge: string;
    userId: string;
    username: string;
  },
  apiBaseUrl: string = `${getBackendOrigin()}/api`
): Promise<RegisteredPasskeyMaterial> {
  if (!isPasskeySupported()) {
    throw new Error('Passkey (WebAuthn) non supportate in questo browser o contesto.');
  }

  if (isExtensionOrigin()) {
    return runPasskeyViaBridge('create', options, apiBaseUrl);
  }

  try {
    const rpId = window.location.hostname || 'localhost';
    const publicKeyOptions: any = {
      challenge: base64UrlToBuffer(options.challenge),
      rp: { name: 'UniHub', id: rpId },
      user: {
        id: new TextEncoder().encode(options.userId),
        name: options.username,
        displayName: options.username
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
        { type: 'public-key', alg: -8 }
      ],
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred'
      },
      timeout: 60000,
      attestation: 'none',
      extensions: {
        prf: {
          eval: {
            first: getPrfFirstInput()
          }
        }
      }
    };

    const credential = (await navigator.credentials.create({ publicKey: publicKeyOptions })) as PublicKeyCredential | null;
    if (!credential) {
      throw new Error('Creazione Passkey annullata.');
    }

    const response = credential.response as AuthenticatorAttestationResponse;
    const spkiBuffer = typeof response.getPublicKey === 'function' ? response.getPublicKey() : null;
    const alg = typeof response.getPublicKeyAlgorithm === 'function' ? response.getPublicKeyAlgorithm() : -7;
    if (!spkiBuffer) {
      throw new Error('Il browser non espone la chiave pubblica SPKI della Passkey.');
    }

    const extResults = typeof credential.getClientExtensionResults === 'function'
      ? (credential.getClientExtensionResults() as any)
      : {};
    const prfEnabled = Boolean(extResults?.prf?.enabled || extResults?.prf?.results?.first);
    const prfOutput: ArrayBuffer | undefined = extResults?.prf?.results?.first;

    return {
      credentialId: bufferToBase64Url(credential.rawId),
      publicKeySpki: bufferToBase64Url(spkiBuffer),
      alg,
      transports: typeof response.getTransports === 'function' ? response.getTransports() : [],
      prfEnabled,
      prfOutput
    };
  } catch (err: any) {
    throw formatPasskeyError(err);
  }
}

export interface SignedPasskeyAssertion {
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  prfOutput?: ArrayBuffer;
}

export async function signWithWebAuthnPasskey(
  options: {
    challenge: string;
    allowCredentialIds?: string[];
  },
  apiBaseUrl: string = `${getBackendOrigin()}/api`
): Promise<SignedPasskeyAssertion> {
  if (!isPasskeySupported()) {
    throw new Error('Passkey (WebAuthn) non supportate in questo browser o contesto.');
  }

  if (isExtensionOrigin()) {
    return runPasskeyViaBridge('get', options, apiBaseUrl);
  }

  try {
    const rpId = window.location.hostname || 'localhost';
    const publicKeyOptions: any = {
      challenge: base64UrlToBuffer(options.challenge),
      rpId,
      userVerification: 'preferred',
      timeout: 60000,
      ...(options.allowCredentialIds && options.allowCredentialIds.length > 0
        ? {
            allowCredentials: options.allowCredentialIds.map((id) => ({
              type: 'public-key',
              id: base64UrlToBuffer(id)
            }))
          }
        : {}),
      extensions: {
        prf: {
          eval: {
            first: getPrfFirstInput()
          }
        }
      }
    };

    const credential = (await navigator.credentials.get({ publicKey: publicKeyOptions })) as PublicKeyCredential | null;
    if (!credential) {
      throw new Error('Autenticazione Passkey annullata.');
    }

    const response = credential.response as AuthenticatorAssertionResponse;
    const extResults = typeof credential.getClientExtensionResults === 'function'
      ? (credential.getClientExtensionResults() as any)
      : {};

    return {
      credentialId: bufferToBase64Url(credential.rawId),
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      authenticatorData: bufferToBase64Url(response.authenticatorData),
      signature: bufferToBase64Url(response.signature),
      prfOutput: extResults?.prf?.results?.first
    };
  } catch (err: any) {
    throw formatPasskeyError(err);
  }
}
