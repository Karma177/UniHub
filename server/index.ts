import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';
import { scanPageContent } from './geminiScanner';
import { isSafePublicUrl, parseIcsContent, getSampleTeamsIcs } from './icalParser';
import { getDatabase, DatabaseManager, DbUser } from './db';
import {
  hashPassword,
  verifyPassword,
  generateSessionToken,
  createAuthMiddleware,
  resolveGoogleProfile,
  AuthenticatedRequest
} from './auth';
import { PasskeyChallengeStore, PasskeyBridgeStore, verifyPasskeyAssertionSignature } from './passkeyAuth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(options?: { dbPath?: string; db?: DatabaseManager }) {
  const app = express();
  const db = options?.db || getDatabase(options?.dbPath);
  const requireAuth = createAuthMiddleware(db);
  const passkeyChallenges = new PasskeyChallengeStore();
  const passkeyBridges = new PasskeyBridgeStore();

  const formatE2eeSummary = (userId: string) => {
    const keys = db.getE2eeKeys(userId);
    const passkeys = db.getUserPasskeys(userId);
    if (!keys) return { enabled: false, passkeys: [] };
    return {
      enabled: Boolean(keys.e2ee_enabled),
      kdfSalt: keys.kdf_salt,
      kdfIterations: keys.kdf_iterations,
      wrappedDekPassword: keys.wrapped_dek_password,
      wrappedDekRecovery: keys.wrapped_dek_recovery,
      encryptedVault: keys.encrypted_vault,
      passkeys: passkeys.map(p => ({
        credentialId: p.credential_id,
        label: p.label,
        prfEnabled: Boolean(p.prf_enabled),
        wrappedDekPasskey: p.wrapped_dek_passkey,
        createdAt: p.created_at,
        lastUsedAt: p.last_used_at
      }))
    };
  };

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // Healthcheck (+ public non-secret runtime client config)
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      version: '1.0.0',
      name: 'UniHub Backend API',
      database: 'sqlite',
      hasGeminiKey: !!process.env.GEMINI_API_KEY,
      googleClientId: (process.env.VITE_GOOGLE_CLIENT_ID || '').trim() || null
    });
  });

  // --- Auth Endpoints ---

  // 1. Registrazione con username e password
  app.post('/api/auth/register', (req, res) => {
    try {
      const { username, password, email } = req.body;
      if (!username || typeof username !== 'string' || username.trim().length < 3) {
        return res.status(400).json({ error: 'Username non valido (minimo 3 caratteri)' });
      }
      if (!password || typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ error: 'Password non valida (minimo 6 caratteri)' });
      }

      const existingUser = db.getUserByUsername(username.trim());
      if (existingUser) {
        return res.status(409).json({ error: 'Username già registrato' });
      }

      if (email && db.getUserByEmail(email.trim())) {
        return res.status(409).json({ error: 'Email già associata ad un altro account' });
      }

      const passwordHash = hashPassword(password);
      const userId = 'usr_' + crypto.randomUUID();
      const user = db.createUser({
        id: userId,
        username: username.trim(),
        password_hash: passwordHash,
        email: email ? email.trim() : null
      });

      const token = generateSessionToken();
      db.createSession(userId, token);

      const prefs = db.getPreferences(userId);

      res.status(201).json({
        success: true,
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          createdAt: user.created_at
        },
        preferences: prefs,
        e2ee: formatE2eeSummary(user!.id)
      });
    } catch (err: any) {
      console.error('Errore registrazione:', err);
      res.status(500).json({ error: 'Errore interno durante la registrazione', message: err.message });
    }
  });

  // 2. Login con username e password
  app.post('/api/auth/login', (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ error: 'Username e password obbligatori' });
      }

      const user = db.getUserByUsername(String(username).trim());
      if (!user || !user.password_hash) {
        return res.status(401).json({ error: 'Credenziali non valide' });
      }

      const isValid = verifyPassword(String(password), user.password_hash);
      if (!isValid) {
        return res.status(401).json({ error: 'Credenziali non valide' });
      }

      const token = generateSessionToken();
      db.createSession(user.id, token);

      const prefs = db.getPreferences(user.id);

      res.json({
        success: true,
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          createdAt: user.created_at
        },
        preferences: prefs,
        e2ee: formatE2eeSummary(user.id)
      });
    } catch (err: any) {
      console.error('Errore login:', err);
      res.status(500).json({ error: 'Errore interno durante il login', message: err.message });
    }
  });

  // 3. Login con Google
  app.post('/api/auth/google', async (req, res) => {
    try {
      const { credential, accessToken, mockProfile } = req.body;
      const googleProfile = await resolveGoogleProfile({ credential, accessToken, mockProfile });

      if (!googleProfile) {
        return res.status(400).json({ error: 'Token o credenziale Google non valida' });
      }

      // Check preventivo prima di ammettere il login Google: verifica che non ci siano più account collegati
      const matches = db.findUsersMatchingGoogle({
        googleSub: googleProfile.googleSub,
        email: googleProfile.email
      });

      if (matches.length > 1) {
        const names = matches.map(m => m.username || m.email || m.id).join(', ');
        return res.status(409).json({
          error: 'Conflitto account Google',
          message: `Questo account Google (${googleProfile.email}) è già collegato a più account UniHub (${names}). Scollega prima l'account duplicato.`
        });
      }

      let user: DbUser | null = matches[0] || null;
      if (user) {
        if (user.google_sub && !user.google_sub.startsWith('gsub_') && user.google_sub !== googleProfile.googleSub) {
          return res.status(409).json({
            error: 'Conflitto account Google',
            message: `L'account UniHub "${user.username}" è già associato ad un altro profilo Google.`
          });
        }
        if (!user.google_sub || (user.google_sub.startsWith('gsub_') && !googleProfile.googleSub.startsWith('gsub_'))) {
          user = db.linkGoogleAccountToUser(user.id, {
            googleSub: googleProfile.googleSub,
            email: googleProfile.email
          });
        }
      }

      if (!user) {
        const userId = 'usr_' + crypto.randomUUID();
        const baseUsername = googleProfile.email ? googleProfile.email.split('@')[0] : 'google_user';
        let uniqueUsername = baseUsername;
        let counter = 1;
        while (db.getUserByUsername(uniqueUsername)) {
          uniqueUsername = `${baseUsername}${counter++}`;
        }

        user = db.createUser({
          id: userId,
          username: uniqueUsername,
          email: googleProfile.email,
          google_sub: googleProfile.googleSub
        });
      }

      const token = generateSessionToken();
      db.createSession(user!.id, token);

      const prefs = db.getPreferences(user!.id);

      res.json({
        success: true,
        token,
        user: {
          id: user!.id,
          username: user!.username,
          email: user!.email,
          googleLinked: Boolean(user!.google_sub),
          createdAt: user!.created_at
        },
        preferences: prefs,
        e2ee: formatE2eeSummary(user!.id)
      });
    } catch (err: any) {
      console.error('Errore login Google:', err);
      res.status(500).json({ error: 'Errore interno durante il login Google', message: err.message });
    }
  });

  // 3b. Collega un account Google all'utente attualmente loggato (es. dopo sincronizzazione Google Calendar)
  app.post('/api/auth/link-google', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { accessToken, credential, email, mockProfile } = req.body;
      const googleProfile = await resolveGoogleProfile({
        accessToken,
        credential,
        mockProfile: mockProfile || (email ? { sub: '', email } : undefined)
      });

      const resolvedEmail = googleProfile?.email || (typeof email === 'string' ? email.trim().toLowerCase() : null);
      const resolvedSub = googleProfile?.googleSub || null;

      if (!resolvedEmail && !resolvedSub) {
        return res.status(400).json({ error: 'Dati Google mancanti per il collegamento' });
      }

      // Check preventivo: impedisce di collegare lo stesso account Google a due utenti UniHub diversi
      const conflict = db.findGoogleConflictForUser(req.user!.id, {
        googleSub: resolvedSub,
        email: resolvedEmail
      });
      if (conflict) {
        return res.status(409).json({
          error: 'Account Google già collegato',
          message: `L'account Google (${resolvedEmail || resolvedSub}) è già associato all'account UniHub "${conflict.username || conflict.id}". Non è possibile collegarlo a due account diversi.`
        });
      }

      const updatedUser = db.linkGoogleAccountToUser(req.user!.id, {
        googleSub: resolvedSub,
        email: resolvedEmail
      });

      res.json({
        success: true,
        user: updatedUser ? {
          id: updatedUser.id,
          username: updatedUser.username,
          email: updatedUser.email,
          googleLinked: Boolean(updatedUser.google_sub),
          createdAt: updatedUser.created_at
        } : undefined
      });
    } catch (err: any) {
      console.error('Errore collegamento Google:', err);
      res.status(500).json({ error: 'Errore durante il collegamento account Google', message: err.message });
    }
  });

  // 3c. Scollega Google dall'account attualmente loggato
  app.post('/api/auth/unlink-google', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const updatedUser = db.unlinkGoogleAccountFromUser(req.user!.id);
      res.json({
        success: true,
        user: updatedUser ? {
          id: updatedUser.id,
          username: updatedUser.username,
          email: updatedUser.email,
          googleLinked: Boolean(updatedUser.google_sub),
          createdAt: updatedUser.created_at
        } : undefined
      });
    } catch (err: any) {
      console.error('Errore scollegamento Google:', err);
      res.status(500).json({ error: 'Errore durante lo scollegamento account Google', message: err.message });
    }
  });

  // 4. Profilo utente corrente (richiede Bearer token)
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const prefs = db.getPreferences(user.id);
    res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        googleLinked: Boolean(user.google_sub),
        createdAt: user.created_at
      },
      preferences: prefs,
      e2ee: formatE2eeSummary(user.id)
    });
  });

  // 5. Logout (invalida sessione)
  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      db.deleteSession(token);
    }
    res.json({ success: true, message: 'Disconnesso con successo' });
  });

  // --- Sincronizzazione Dati E2EE ---

  // 6. Recupera il vault cifrato e le preferenze UI dell'utente autenticato
  app.get('/api/sync', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const syncData = db.getSyncData(req.user!.id);
      res.json(syncData);
    } catch (err: any) {
      console.error('Errore get sync data:', err);
      res.status(500).json({ error: 'Errore durante il recupero dei dati sincronizzati', message: err.message });
    }
  });

  // 7. Salva esclusivamente il vault cifrato Zero-Knowledge (mai dati sensibili in chiaro)
  app.post('/api/sync', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const { preferences, authTokens, events, todos, snippets, pomodoroTasks, pomodoroSettings, encryptedVault } = req.body;

      const hasUnencryptedPayload =
        events !== undefined ||
        todos !== undefined ||
        snippets !== undefined ||
        pomodoroTasks !== undefined ||
        pomodoroSettings !== undefined ||
        authTokens !== undefined ||
        preferences?.gemini_api_key !== undefined;

      if (hasUnencryptedPayload && encryptedVault === undefined) {
        return res.status(400).json({
          error: 'E2EE_REQUIRED',
          message: 'Tutti i dati utente devono essere cifrati lato client (encryptedVault obbligatorio).'
        });
      }

      const updatedSyncData = db.syncUserData(req.user!.id, {
        preferences: preferences?.layout_mode ? { layout_mode: preferences.layout_mode } : undefined,
        encryptedVault
      });
      res.json({
        success: true,
        message: 'Vault E2EE sincronizzato con successo',
        data: updatedSyncData
      });
    } catch (err: any) {
      console.error('Errore sync data:', err);
      res.status(500).json({ error: 'Errore durante la sincronizzazione dei dati', message: err.message });
    }
  });

  // --- E2EE Zero-Knowledge & Passkey Endpoints ---

  app.get('/api/e2ee/status', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ success: true, e2ee: formatE2eeSummary(req.user!.id) });
  });

  app.post('/api/e2ee/setup', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const {
        kdfSalt,
        kdfIterations,
        wrappedDekPassword,
        wrappedDekRecovery,
        recoveryAuthProof,
        encryptedVault
      } = req.body;

      if (!kdfSalt || !wrappedDekRecovery) {
        return res.status(400).json({ error: 'Parametri E2EE obbligatori mancanti (kdfSalt, wrappedDekRecovery)' });
      }

      const recoveryProofHash = recoveryAuthProof ? hashPassword(String(recoveryAuthProof)) : null;
      db.upsertE2eeKeys(req.user!.id, {
        e2ee_enabled: 1,
        kdf_salt: String(kdfSalt),
        kdf_iterations: Number(kdfIterations || 210000),
        wrapped_dek_password: wrappedDekPassword ? String(wrappedDekPassword) : null,
        wrapped_dek_recovery: String(wrappedDekRecovery),
        recovery_proof_hash: recoveryProofHash,
        encrypted_vault: encryptedVault !== undefined ? encryptedVault : undefined
      });

      res.json({ success: true, e2ee: formatE2eeSummary(req.user!.id) });
    } catch (err: any) {
      res.status(500).json({ error: 'Errore configurazione E2EE', message: err.message });
    }
  });

  app.get('/api/e2ee/recovery-bundle', (req, res) => {
    const username = String(req.query.username || '').trim();
    if (!username) {
      return res.status(400).json({ error: 'Username obbligatorio' });
    }
    const user = db.getUserByUsername(username);
    if (!user) {
      return res.status(404).json({ error: 'Utente non trovato' });
    }
    const keys = db.getE2eeKeys(user.id);
    if (!keys || !keys.e2ee_enabled) {
      return res.status(400).json({ error: 'E2EE non attivo per questo utente' });
    }
    res.json({
      kdfSalt: keys.kdf_salt,
      kdfIterations: keys.kdf_iterations,
      wrappedDekRecovery: keys.wrapped_dek_recovery
    });
  });

  app.post('/api/e2ee/recover-with-key', (req, res) => {
    try {
      const { username, recoveryAuthProof, newPassword, newWrappedDekPassword } = req.body;
      if (!username || !recoveryAuthProof || !newPassword || !newWrappedDekPassword) {
        return res.status(400).json({ error: 'Tutti i campi per il recupero sono obbligatori' });
      }
      if (String(newPassword).length < 6) {
        return res.status(400).json({ error: 'La nuova password deve avere almeno 6 caratteri' });
      }

      const user = db.getUserByUsername(String(username).trim());
      if (!user) {
        return res.status(404).json({ error: 'Utente non trovato' });
      }
      const keys = db.getE2eeKeys(user.id);
      if (!keys || !keys.e2ee_enabled || !keys.recovery_proof_hash) {
        return res.status(400).json({ error: 'Recupero con Recovery Key non configurato per questo account' });
      }

      const validProof = verifyPassword(String(recoveryAuthProof), keys.recovery_proof_hash);
      if (!validProof) {
        return res.status(401).json({ error: 'Recovery Key non valida' });
      }

      const newPasswordHash = hashPassword(String(newPassword));
      db.updateUserPasswordAndWrappedDek(user.id, newPasswordHash, String(newWrappedDekPassword));

      const token = generateSessionToken();
      db.createSession(user.id, token);

      res.json({
        success: true,
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          createdAt: user.created_at
        },
        e2ee: formatE2eeSummary(user.id)
      });
    } catch (err: any) {
      res.status(500).json({ error: 'Errore recupero account E2EE', message: err.message });
    }
  });

  app.post('/api/passkey/register/options', requireAuth, (req: AuthenticatedRequest, res) => {
    const challenge = passkeyChallenges.issue(req.user!.id);
    res.json({
      challenge,
      userId: req.user!.id,
      username: req.user!.username || req.user!.email || req.user!.id
    });
  });

  app.post('/api/passkey/register/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const {
        challenge,
        credentialId,
        publicKeySpki,
        alg,
        transports,
        prfEnabled,
        wrappedDekPasskey,
        label
      } = req.body;

      if (!challenge || !passkeyChallenges.consume(String(challenge), req.user!.id)) {
        return res.status(400).json({ error: 'Challenge di registrazione Passkey scaduta o non valida' });
      }
      if (!credentialId || !publicKeySpki) {
        return res.status(400).json({ error: 'Dati chiave pubblica Passkey mancanti' });
      }

      const saved = db.saveUserPasskey({
        credential_id: String(credentialId),
        user_id: req.user!.id,
        public_key_spki: String(publicKeySpki),
        alg: Number(alg ?? -7),
        transports_json: JSON.stringify(Array.isArray(transports) ? transports : []),
        prf_enabled: prfEnabled ? 1 : 0,
        wrapped_dek_passkey: wrappedDekPasskey ? String(wrappedDekPasskey) : null,
        label: label ? String(label) : 'Passkey dispositivo'
      });

      res.json({
        success: true,
        passkey: {
          credentialId: saved.credential_id,
          label: saved.label,
          prfEnabled: Boolean(saved.prf_enabled),
          createdAt: saved.created_at
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: 'Errore registrazione Passkey', message: err.message });
    }
  });

  app.delete('/api/passkey/:credentialId', requireAuth, (req: AuthenticatedRequest, res) => {
    const deleted = db.deleteUserPasskey(req.user!.id, String(req.params.credentialId));
    if (!deleted) {
      return res.status(404).json({ error: 'Passkey non trovata' });
    }
    res.json({ success: true });
  });

  app.post('/api/auth/passkey/options', (req, res) => {
    const username = req.body?.username ? String(req.body.username).trim() : '';
    let allowCredentialIds: string[] = [];
    if (username) {
      const user = db.getUserByUsername(username);
      if (user) {
        allowCredentialIds = db.getUserPasskeys(user.id).map(p => p.credential_id);
      }
    }
    const challenge = passkeyChallenges.issue();
    res.json({ challenge, allowCredentialIds });
  });

  app.post('/api/auth/passkey/verify', (req, res) => {
    try {
      const { challenge, credentialId, clientDataJSON, authenticatorData, signature } = req.body;
      if (!challenge || !passkeyChallenges.consume(String(challenge))) {
        return res.status(401).json({ error: 'Challenge Passkey scaduta o non valida' });
      }
      if (!credentialId || !clientDataJSON || !authenticatorData || !signature) {
        return res.status(400).json({ error: 'Asserzione Passkey incompleta' });
      }

      const passkey = db.getPasskeyById(String(credentialId));
      if (!passkey) {
        return res.status(401).json({ error: 'Passkey non registrata' });
      }

      const verification = verifyPasskeyAssertionSignature({
        publicKeySpkiB64Url: passkey.public_key_spki,
        alg: passkey.alg,
        clientDataJSONB64Url: String(clientDataJSON),
        authenticatorDataB64Url: String(authenticatorData),
        signatureB64Url: String(signature),
        expectedChallenge: String(challenge)
      });

      if (!verification.valid) {
        return res.status(401).json({ error: verification.reason || 'Verifica Passkey fallita' });
      }

      db.updatePasskeyCounter(passkey.credential_id, verification.counter);
      const user = db.getUserById(passkey.user_id);
      if (!user) {
        return res.status(404).json({ error: 'Utente associato non trovato' });
      }

      const token = generateSessionToken();
      db.createSession(user.id, token);

      res.json({
        success: true,
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          createdAt: user.created_at
        },
        preferences: db.getPreferences(user.id),
        e2ee: formatE2eeSummary(user.id),
        passkey: {
          credentialId: passkey.credential_id,
          prfEnabled: Boolean(passkey.prf_enabled),
          wrappedDekPasskey: passkey.wrapped_dek_passkey
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: 'Errore login Passkey', message: err.message });
    }
  });

  // WebAuthn Localhost Bridge per estensioni Firefox / Chrome (dove moz-extension:// e chrome-extension:// bloccano navigator.credentials)
  app.post('/api/passkey/bridge/init', (req, res) => {
    const { mode, options } = req.body || {};
    if ((mode !== 'create' && mode !== 'get') || !options?.challenge) {
      return res.status(400).json({ error: 'Parametri bridge Passkey non validi' });
    }
    const session = passkeyBridges.create(mode, options);
    res.json({ bridgeId: session.id });
  });

  app.get('/api/passkey/bridge/:id', (req, res) => {
    const id = String(req.params.id || '');
    const session = passkeyBridges.get(id);
    if (!session) {
      return res.status(404).json({ error: 'Sessione Passkey scaduta o non trovata' });
    }
    const result = {
      mode: session.mode,
      options: session.options,
      status: session.status,
      encryptedResult: session.encryptedResult,
      error: session.error
    };
    if (req.query.consume === '1' && (session.status === 'completed' || session.status === 'error')) {
      passkeyBridges.delete(id);
    }
    res.json(result);
  });

  app.post('/api/passkey/bridge/:id/complete', (req, res) => {
    const id = String(req.params.id || '');
    const ok = passkeyBridges.complete(id, req.body || {});
    if (!ok) {
      return res.status(400).json({ error: 'Impossibile completare sessione bridge Passkey' });
    }
    res.json({ success: true });
  });

  app.get('/passkey-bridge', (_req, res) => {
    res.type('html').send(`<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>UniHub — Passkey</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; box-shadow: 0 10px 25px rgba(15,23,42,0.08); max-width: 380px; width: 100%; padding: 24px; text-align: center; }
    .logo { width: 42px; height: 42px; border-radius: 10px; background: #1d4ed8; color: #fff; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 12px; }
    h1 { font-size: 16px; margin: 0 0 6px; }
    p { font-size: 13px; color: #475569; margin: 0 0 16px; line-height: 1.45; }
    button { width: 100%; padding: 10px 16px; background: #1d4ed8; color: #fff; border: 0; border-radius: 8px; font-weight: 600; font-size: 13px; cursor: pointer; }
    button:hover { background: #1e40af; }
    button:disabled { opacity: 0.6; cursor: wait; }
    .status { margin-top: 14px; font-size: 12px; color: #334155; word-break: break-word; }
    .err { color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca; padding: 8px 10px; border-radius: 8px; }
    .ok { color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 8px 10px; border-radius: 8px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">U</div>
    <h1 id="title">Autenticazione Passkey UniHub</h1>
    <p id="subtitle">Conferma con impronta, riconoscimento facciale o Passkey del dispositivo.</p>
    <button id="actionBtn" type="button">Conferma con Passkey</button>
    <div id="status" class="status"></div>
  </div>
  <script>
    (function () {
      const params = new URLSearchParams(window.location.search);
      const bridgeId = params.get('id');
      const hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
      const keyB64Url = hashParams.get('key');
      const statusEl = document.getElementById('status');
      const btn = document.getElementById('actionBtn');

      function b64uToBuf(s) {
        const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes.buffer;
      }
      function bufToB64u(buf) {
        const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
      }
      function bufToB64(buf) {
        const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin);
      }

      async function encryptPayload(payload) {
        const rawKey = b64uToBuf(keyB64Url);
        const cryptoKey = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const encoded = new TextEncoder().encode(JSON.stringify(payload));
        const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, encoded);
        return { iv: bufToB64(iv), ciphertext: bufToB64(ct) };
      }

      let sessionCache = null;

      async function runFlow() {
        if (!bridgeId || !keyB64Url) {
          statusEl.className = 'status err';
          statusEl.textContent = 'Parametri di sessione mancanti.';
          return;
        }
        btn.disabled = true;
        statusEl.className = 'status';
        statusEl.textContent = 'Attesa conferma dal dispositivo...';

        try {
          if (!sessionCache) {
            const res = await fetch('/api/passkey/bridge/' + encodeURIComponent(bridgeId));
            if (!res.ok) throw new Error('Sessione Passkey scaduta.');
            sessionCache = await res.json();
          }

          const prfFirst = new TextEncoder().encode('UniHub-E2EE-PRF-v1').buffer;
          const rpHost = window.location.hostname || 'localhost';
          let plainResult;

          if (sessionCache.mode === 'create') {
            const opts = sessionCache.options;
            const cred = await navigator.credentials.create({
              publicKey: {
                challenge: b64uToBuf(opts.challenge),
                rp: { name: 'UniHub', id: rpHost },
                user: {
                  id: new TextEncoder().encode(opts.userId),
                  name: opts.username,
                  displayName: opts.username
                },
                pubKeyCredParams: [
                  { type: 'public-key', alg: -7 },
                  { type: 'public-key', alg: -257 },
                  { type: 'public-key', alg: -8 }
                ],
                authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
                timeout: 60000,
                attestation: 'none',
                extensions: { prf: { eval: { first: prfFirst } } }
              }
            });
            if (!cred) throw new Error('Registrazione Passkey annullata.');
            const resp = cred.response;
            const spki = typeof resp.getPublicKey === 'function' ? resp.getPublicKey() : null;
            if (!spki) throw new Error('Chiave pubblica SPKI non esposta dal browser.');
            const ext = typeof cred.getClientExtensionResults === 'function' ? cred.getClientExtensionResults() : {};
            const prfOut = ext && ext.prf && ext.prf.results && ext.prf.results.first ? ext.prf.results.first : null;
            plainResult = {
              credentialId: bufToB64u(cred.rawId),
              publicKeySpki: bufToB64u(spki),
              alg: typeof resp.getPublicKeyAlgorithm === 'function' ? resp.getPublicKeyAlgorithm() : -7,
              transports: typeof resp.getTransports === 'function' ? resp.getTransports() : [],
              prfEnabled: Boolean((ext && ext.prf && ext.prf.enabled) || prfOut),
              prfOutputB64Url: prfOut ? bufToB64u(prfOut) : null
            };
          } else {
            const opts = sessionCache.options;
            const allow = Array.isArray(opts.allowCredentialIds) && opts.allowCredentialIds.length > 0
              ? opts.allowCredentialIds.map((id) => ({ type: 'public-key', id: b64uToBuf(id) }))
              : undefined;
            const cred = await navigator.credentials.get({
              publicKey: {
                challenge: b64uToBuf(opts.challenge),
                rpId: rpHost,
                userVerification: 'preferred',
                timeout: 60000,
                ...(allow ? { allowCredentials: allow } : {}),
                extensions: { prf: { eval: { first: prfFirst } } }
              }
            });
            if (!cred) throw new Error('Autenticazione Passkey annullata.');
            const resp = cred.response;
            const ext = typeof cred.getClientExtensionResults === 'function' ? cred.getClientExtensionResults() : {};
            const prfOut = ext && ext.prf && ext.prf.results && ext.prf.results.first ? ext.prf.results.first : null;
            plainResult = {
              credentialId: bufToB64u(cred.rawId),
              clientDataJSON: bufToB64u(resp.clientDataJSON),
              authenticatorData: bufToB64u(resp.authenticatorData),
              signature: bufToB64u(resp.signature),
              prfOutputB64Url: prfOut ? bufToB64u(prfOut) : null
            };
          }

          const encryptedResult = await encryptPayload(plainResult);
          await fetch('/api/passkey/bridge/' + encodeURIComponent(bridgeId) + '/complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ encryptedResult })
          });

          statusEl.className = 'status ok';
          statusEl.textContent = '✓ Operazione Passkey completata! Torna su UniHub.';
          setTimeout(() => { try { window.close(); } catch (e) {} }, 600);
        } catch (err) {
          btn.disabled = false;
          statusEl.className = 'status err';
          if (err && err.name === 'NotAllowedError') {
            statusEl.textContent = 'Premi "Conferma con Passkey" qui sopra per completare (il browser richiede un click esplicito).';
          } else {
            statusEl.textContent = (err && err.message) ? err.message : 'Errore Passkey';
          }
        }
      }

      btn.addEventListener('click', runFlow);
      setTimeout(runFlow, 150);
    })();
  </script>
</body>
</html>`);
  });

  // 8. Aggiorna selettivamente le preferenze di visualizzazione ('sidebar' | 'floating' | 'popup')
  app.put('/api/sync/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const { layout_mode } = req.body;
      const updatedPrefs = db.upsertPreferences(req.user!.id, { layout_mode });
      res.json({ success: true, preferences: updatedPrefs });
    } catch (err: any) {
      console.error('Errore update preferences:', err);
      res.status(500).json({ error: 'Errore durante l\'aggiornamento preferenze', message: err.message });
    }
  });

  // --- Funzionalità Esistenti (AI Scanner, iCal Parser, Google Sync Simulation) ---

  // AI Page Scanner endpoint
  app.post('/api/scan', async (req, res) => {
    try {
      const { text, pageTitle, pageUrl, apiKey } = req.body;
      if (!text || typeof text !== 'string') {
        return res.status(400).json({ error: 'Field "text" is required and must be a string' });
      }

      const hasUserKey = Boolean(apiKey && typeof apiKey === 'string' && apiKey.trim().length > 0);
      console.log(`\n================== [UniHub Scanner API] ==================`);
      console.log(`Richiesta ricevuta per: "${pageTitle || 'Senza titolo'}" (${pageUrl || 'Nessun URL'})`);
      console.log(`Chiave fornita da UI Fonti: ${hasUserKey ? 'SÌ (' + apiKey.trim().slice(0, 6) + '...' + apiKey.trim().slice(-4) + ')' : 'NO'}`);

      const result = await scanPageContent({
        text,
        pageTitle,
        pageUrl,
        apiKey: apiKey ? String(apiKey).trim() : undefined
      });

      console.log(`Risultato inviato al client: motore=${result.engineUsed}, eventi=${result.detectedEvents?.length || 0}`);
      console.log(`==========================================================\n`);

      res.json(result);
    } catch (err: any) {
      console.error('[UniHub Scanner API] Errore critico durante la scansione:', err);
      res.status(500).json({
        error: 'Failed to process page content',
        message: err.message || 'Internal error'
      });
    }
  });

  // iCalendar (.ics) Feed Parser endpoint with SSRF safety checks
  app.post('/api/ical/parse', async (req, res) => {
    try {
      const { url, rawIcs } = req.body;

      if (rawIcs && typeof rawIcs === 'string') {
        const events = parseIcsContent(rawIcs);
        return res.json({ events, count: events.length, source: 'raw_ics' });
      }

      if (!url || typeof url !== 'string') {
        return res.status(400).json({ error: 'URL or rawIcs is required' });
      }

      // SSRF validation
      if (!isSafePublicUrl(url)) {
        return res.status(400).json({
          error: 'Invalid or restricted calendar URL. Only public HTTP/HTTPS endpoints are allowed.'
        });
      }

      // Fetch the ics feed
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'UniHub-Calendar-Sync/1.0',
          'Accept': 'text/calendar, text/plain, */*'
        },
        signal: AbortSignal.timeout(8000)
      });

      if (!response.ok) {
        return res.status(response.status).json({
          error: `Failed to fetch calendar feed: HTTP ${response.status} ${response.statusText}`
        });
      }

      const icsText = await response.text();
      const events = parseIcsContent(icsText);

      res.json({
        events,
        count: events.length,
        source: url
      });
    } catch (err: any) {
      console.error('Error fetching/parsing iCal feed:', err);
      res.status(500).json({
        error: 'Failed to process iCalendar feed',
        message: err.message || 'Network or parse error'
      });
    }
  });

  // Sample mock iCal feed endpoint (for one-click testing of Teams calendar feeds)
  app.get('/api/mock/teams.ics', (req, res) => {
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="teams-sample.ics"');
    res.send(getSampleTeamsIcs());
  });

  // Google Calendar Mock/Sync endpoint
  app.post('/api/google/sync-event', (req, res) => {
    const { event, userEmail } = req.body;
    if (!event || !event.title) {
      return res.status(400).json({ error: 'Valid event object is required' });
    }

    res.json({
      success: true,
      message: `Evento "${event.title}" sincronizzato su Google Calendar (${userEmail || 'studente@unipi.it'})`,
      googleEventId: 'gcal-' + Math.random().toString(36).substring(2, 10),
      syncedAt: new Date().toISOString()
    });
  });

  // Serve frontend static build if dist exists
  const distPath = path.resolve(__dirname, '../dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return { app, db };
}

// Start listener only when run directly as the entry point
const isDirectRun = process.argv[1] && (
  process.argv[1].endsWith('server/index.ts') ||
  process.argv[1].endsWith('server\\index.ts') ||
  process.argv[1].endsWith('server/index.js') ||
  process.argv[1].endsWith('server\\index.js')
);

function parseServerListenConfig(): { port: number; displayOrigin: string } {
  const rawBackendIp = String(process.env.BACKEND_SERVER_IP || '').trim();
  let derivedPort: number | undefined;
  let displayOrigin = '';

  if (rawBackendIp) {
    if (/^https?:\/\//i.test(rawBackendIp)) {
      try {
        const parsed = new URL(rawBackendIp);
        if (parsed.port) derivedPort = Number(parsed.port);
        displayOrigin = parsed.origin;
      } catch {
        displayOrigin = rawBackendIp.replace(/\/+$/, '');
      }
    } else {
      const clean = rawBackendIp.replace(/\/+$/, '');
      const parts = clean.split(':');
      if (parts.length === 2 && /^\d+$/.test(parts[1])) {
        derivedPort = Number(parts[1]);
        displayOrigin = `http://${clean}`;
      } else {
        displayOrigin = `http://${clean}`;
      }
    }
  }

  const port = Number(process.env.PORT || derivedPort || 3001);
  if (!displayOrigin) {
    displayOrigin = `http://localhost:${port}`;
  } else if (!/:\d+$/.test(displayOrigin) && !/^https?:\/\/[^/]+:\d+$/i.test(displayOrigin)) {
    displayOrigin = `${displayOrigin}:${port}`;
  }

  return { port, displayOrigin };
}

if (isDirectRun) {
  const { port, displayOrigin } = parseServerListenConfig();
  const { app } = createApp();
  app.listen(port, () => {
    console.log(`UniHub backend server listening on ${displayOrigin} (port ${port})`);
  });
}
