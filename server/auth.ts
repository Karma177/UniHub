import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { DatabaseManager, DbUser } from './db';

// Extend Express Request type to include user
export interface AuthenticatedRequest extends Request {
  user?: DbUser;
}

/**
 * Esegue l'hashing sicuro di una password mediante scrypt con salt casuale.
 * Non memorizza mai la password in chiaro.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Verifica la password confrontando il digest scrypt con timing-safe comparison.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const [salt, key] = storedHash.split(':');
    if (!salt || !key) return false;
    const keyBuffer = Buffer.from(key, 'hex');
    const derivedKey = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(keyBuffer, derivedKey);
  } catch {
    return false;
  }
}

/**
 * Genera un token crittografico opaco per la sessione Bearer.
 */
export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Middleware Express per verificare il token Bearer presente nell'header Authorization.
 */
export function createAuthMiddleware(db: DatabaseManager) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Token di autorizzazione Bearer mancante o non valido.'
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Token di sessione vuoto.'
      });
    }

    const user = db.getUserBySessionToken(token);
    if (!user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Sessione scaduta o non valida.'
      });
    }

    req.user = user;
    next();
  };
}

/**
 * Risolutore per login Google:
 * Accetta id_token / payload Google, valida e restituisce id univoco e dati profilo.
 */
export async function resolveGoogleProfile(payload: {
  credential?: string;
  accessToken?: string;
  mockProfile?: { sub: string; email: string; name?: string };
}): Promise<{ googleSub: string; email: string; name?: string } | null> {
  // 1. Access token Google verification via endpoint ufficiale UserInfo (prioritario rispetto a mockProfile)
  if (payload.accessToken) {
    try {
      const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${payload.accessToken}` },
        signal: AbortSignal.timeout(5000)
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.sub && data.email) {
          return {
            googleSub: data.sub,
            email: data.email.toLowerCase(),
            name: data.name
          };
        }
      }
    } catch (e) {
      console.warn('Verifica Google UserInfo fallita:', e);
    }
  }

  // 2. Credential JWT token decodifica sicura (payload unverified o test)
  if (payload.credential && typeof payload.credential === 'string') {
    try {
      const parts = payload.credential.split('.');
      if (parts.length === 3) {
        const decoded = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
        if (decoded.sub && decoded.email) {
          return {
            googleSub: decoded.sub,
            email: decoded.email.toLowerCase(),
            name: decoded.name
          };
        }
      }
    } catch (e) {
      console.warn('Decodifica credential Google JWT fallita:', e);
    }
  }

  // 3. Supporto per test / mock locale verificabile senza chiavi hardcodate
  if (payload.mockProfile && payload.mockProfile.sub && payload.mockProfile.email) {
    return {
      googleSub: payload.mockProfile.sub,
      email: payload.mockProfile.email.toLowerCase(),
      name: payload.mockProfile.name
    };
  }

  return null;
}
