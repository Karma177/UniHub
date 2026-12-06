import crypto from 'node:crypto';

export interface StoredChallenge {
  challenge: string;
  userId?: string;
  expiresAt: number;
}

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export class PasskeyChallengeStore {
  private challenges = new Map<string, StoredChallenge>();

  issue(userId?: string): string {
    this.prune();
    const challenge = crypto.randomBytes(32).toString('base64url');
    this.challenges.set(challenge, {
      challenge,
      userId,
      expiresAt: Date.now() + CHALLENGE_TTL_MS
    });
    return challenge;
  }

  consume(challenge: string, expectedUserId?: string): boolean {
    this.prune();
    const entry = this.challenges.get(challenge);
    if (!entry) return false;
    this.challenges.delete(challenge);
    if (entry.expiresAt < Date.now()) return false;
    if (expectedUserId && entry.userId !== expectedUserId) return false;
    return true;
  }

  private prune(): void {
    const now = Date.now();
    for (const [key, val] of this.challenges.entries()) {
      if (val.expiresAt < now) {
        this.challenges.delete(key);
      }
    }
  }
}

export interface PasskeyBridgeSession {
  id: string;
  mode: 'create' | 'get';
  options: any;
  status: 'pending' | 'completed' | 'error';
  encryptedResult?: { iv: string; ciphertext: string };
  error?: string;
  expiresAt: number;
}

const BRIDGE_TTL_MS = 2 * 60 * 1000;

export class PasskeyBridgeStore {
  private sessions = new Map<string, PasskeyBridgeSession>();

  create(mode: 'create' | 'get', options: any): PasskeyBridgeSession {
    this.prune();
    const id = crypto.randomBytes(16).toString('base64url');
    const session: PasskeyBridgeSession = {
      id,
      mode,
      options,
      status: 'pending',
      expiresAt: Date.now() + BRIDGE_TTL_MS
    };
    this.sessions.set(id, session);
    return session;
  }

  get(id: string): PasskeyBridgeSession | null {
    this.prune();
    return this.sessions.get(id) || null;
  }

  complete(id: string, payload: { encryptedResult?: { iv: string; ciphertext: string }; error?: string }): boolean {
    const entry = this.get(id);
    if (!entry) return false;
    if (payload.error) {
      entry.status = 'error';
      entry.error = String(payload.error);
    } else if (payload.encryptedResult?.iv && payload.encryptedResult?.ciphertext) {
      entry.status = 'completed';
      entry.encryptedResult = payload.encryptedResult;
    } else {
      return false;
    }
    return true;
  }

  delete(id: string): void {
    this.sessions.delete(id);
  }

  private prune(): void {
    const now = Date.now();
    for (const [key, val] of this.sessions.entries()) {
      if (val.expiresAt < now) {
        this.sessions.delete(key);
      }
    }
  }
}

export function verifyPasskeyAssertionSignature(params: {
  publicKeySpkiB64Url: string;
  alg: number;
  clientDataJSONB64Url: string;
  authenticatorDataB64Url: string;
  signatureB64Url: string;
  expectedChallenge: string;
}): { valid: boolean; counter: number; reason?: string } {
  try {
    const clientDataBytes = Buffer.from(params.clientDataJSONB64Url, 'base64url');
    const clientData = JSON.parse(clientDataBytes.toString('utf-8'));

    if (clientData.type !== 'webauthn.get') {
      return { valid: false, counter: 0, reason: 'Tipo clientDataJSON non valido' };
    }
    if (clientData.challenge !== params.expectedChallenge) {
      return { valid: false, counter: 0, reason: 'Challenge WebAuthn non corrispondente' };
    }

    const authData = Buffer.from(params.authenticatorDataB64Url, 'base64url');
    if (authData.length < 37) {
      return { valid: false, counter: 0, reason: 'authenticatorData troncato' };
    }

    // Bit 0 (0x01) = User Present (UP)
    const flags = authData[32];
    if ((flags & 0x01) === 0) {
      return { valid: false, counter: 0, reason: 'Presenza utente (UP) non confermata' };
    }

    const counter = authData.readUInt32BE(33);
    const clientDataHash = crypto.createHash('sha256').update(clientDataBytes).digest();
    const signedData = Buffer.concat([authData, clientDataHash]);
    const signature = Buffer.from(params.signatureB64Url, 'base64url');

    const publicKey = crypto.createPublicKey({
      key: Buffer.from(params.publicKeySpkiB64Url, 'base64url'),
      format: 'der',
      type: 'spki'
    });

    const hashAlg = params.alg === -8 ? null : 'sha256';
    const isValid = crypto.verify(hashAlg, signedData, publicKey, signature);
    return {
      valid: isValid,
      counter,
      ...(isValid ? {} : { reason: 'Firma crittografica Passkey non valida' })
    };
  } catch (err: any) {
    return { valid: false, counter: 0, reason: err?.message || 'Errore verifica Passkey' };
  }
}
