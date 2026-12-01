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

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(options?: { dbPath?: string; db?: DatabaseManager }) {
  const app = express();
  const db = options?.db || getDatabase(options?.dbPath);
  const requireAuth = createAuthMiddleware(db);

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // Healthcheck
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      version: '1.0.0',
      name: 'UniHub Backend API',
      database: 'sqlite',
      hasGeminiKey: !!process.env.GEMINI_API_KEY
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
      const authTokens = db.getAuthTokens(userId);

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
        authTokens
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
      const authTokens = db.getAuthTokens(user.id);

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
        authTokens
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

      // Se abbiamo un accessToken o email Google, memorizziamoli anche in user_auth_tokens
      if (accessToken || googleProfile.email) {
        db.upsertAuthTokens(user!.id, {
          google_connected: 1,
          google_account_email: googleProfile.email,
          google_access_token: accessToken || null
        });
      }

      const token = generateSessionToken();
      db.createSession(user!.id, token);

      const prefs = db.getPreferences(user!.id);
      const authTokens = db.getAuthTokens(user!.id);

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
        authTokens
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

      const authTokens = db.upsertAuthTokens(req.user!.id, {
        google_connected: 1,
        google_account_email: resolvedEmail || undefined,
        google_access_token: accessToken || undefined
      });

      res.json({
        success: true,
        user: updatedUser ? {
          id: updatedUser.id,
          username: updatedUser.username,
          email: updatedUser.email,
          googleLinked: Boolean(updatedUser.google_sub || authTokens.google_connected),
          createdAt: updatedUser.created_at
        } : undefined,
        authTokens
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
      const authTokens = db.getAuthTokens(req.user!.id);
      res.json({
        success: true,
        user: updatedUser ? {
          id: updatedUser.id,
          username: updatedUser.username,
          email: updatedUser.email,
          googleLinked: Boolean(updatedUser.google_sub || authTokens?.google_connected),
          createdAt: updatedUser.created_at
        } : undefined,
        authTokens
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
    const authTokens = db.getAuthTokens(user.id);
    res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        googleLinked: Boolean(user.google_sub || authTokens?.google_connected),
        createdAt: user.created_at
      },
      preferences: prefs,
      authTokens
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

  // --- Sincronizzazione Dati (Cross-Device: Web, Mobile, Estensione) ---

  // 6. Recupera tutti i dati sincronizzati dell'utente autenticato
  app.get('/api/sync', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const syncData = db.getSyncData(req.user!.id);
      res.json(syncData);
    } catch (err: any) {
      console.error('Errore get sync data:', err);
      res.status(500).json({ error: 'Errore durante il recupero dei dati sincronizzati', message: err.message });
    }
  });

  // 7. Salva ed unifica eventi, todo, clipboard, pomodoro, preferenze e token dell'utente
  app.post('/api/sync', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const { preferences, authTokens, events, todos, snippets, pomodoroTasks, pomodoroSettings } = req.body;
      let safeAuthTokens = authTokens;

      if (authTokens?.google_connected && authTokens?.google_account_email) {
        const conflict = db.findGoogleConflictForUser(req.user!.id, {
          email: String(authTokens.google_account_email)
        });
        if (conflict) {
          // Impedisci che un token Google ereditato dal browser si associ ad un secondo utente
          safeAuthTokens = {
            ...authTokens,
            google_connected: 0,
            google_account_email: null,
            google_access_token: null
          };
        } else {
          db.linkGoogleAccountToUser(req.user!.id, {
            email: String(authTokens.google_account_email)
          });
        }
      }

      const updatedSyncData = db.syncUserData(req.user!.id, {
        preferences,
        pomodoroSettings,
        authTokens: safeAuthTokens,
        events,
        todos,
        snippets,
        pomodoroTasks
      });
      res.json({
        success: true,
        message: 'Dati sincronizzati con successo',
        data: updatedSyncData
      });
    } catch (err: any) {
      console.error('Errore sync data:', err);
      res.status(500).json({ error: 'Errore durante la sincronizzazione dei dati', message: err.message });
    }
  });

  // 8. Aggiorna selettivamente le preferenze di visualizzazione ('sidebar' | 'floating') e API key Gemini
  app.put('/api/sync/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    try {
      const { layout_mode, gemini_api_key, pomodoro_settings } = req.body;
      const updatedPrefs = db.upsertPreferences(req.user!.id, { layout_mode, gemini_api_key, pomodoro_settings });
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

if (isDirectRun) {
  const PORT = process.env.PORT || 3001;
  const { app } = createApp();
  app.listen(PORT, () => {
    console.log(`UniHub backend server listening on http://localhost:${PORT}`);
  });
}
