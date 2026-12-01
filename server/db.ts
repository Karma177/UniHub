import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface DbUser {
  id: string;
  username: string | null;
  password_hash: string | null;
  email: string | null;
  google_sub: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbUserPreferences {
  user_id: string;
  layout_mode: 'sidebar' | 'floating' | 'popup';
  gemini_api_key: string | null;
  pomodoro_settings?: string | null;
  updated_at: string;
}

export interface DbPomodoroTask {
  id: string;
  user_id: string;
  title: string;
  linked_todo_id: string | null;
  completed_pomos: number;
  target_pomos: number;
  completed: number;
  updated_at: string;
}

export interface DbUserAuthTokens {
  user_id: string;
  google_connected: number;
  google_account_email: string | null;
  google_access_token: string | null;
  teams_connected: number;
  teams_ics_url: string | null;
  ics_feeds_json: string;
  unipi_agenda_connected: number;
  updated_at: string;
}

export interface DbCalendarEvent {
  id: string;
  user_id: string;
  title: string;
  course?: string | null;
  start_date: string | null;
  end_date: string | null;
  category: string;
  source: string;
  source_id: string | null;
  location: string | null;
  description: string | null;
  all_day: number;
  synced_with_google: number;
  created_at: string;
  updated_at: string;
}

export interface DbTodoItem {
  id: string;
  user_id: string;
  title: string;
  category: string;
  due_date: string | null;
  priority: 'bassa' | 'media' | 'alta';
  completed: number;
  course: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbClipboardSnippet {
  id: string;
  user_id: string;
  title: string;
  text: string;
  category: string;
  source_url: string | null;
  copied_at: string;
}

export class DatabaseManager {
  public db: DatabaseSync;

  constructor(dbPath?: string) {
    const targetPath = dbPath || path.resolve(__dirname, 'unihub.db');
    if (targetPath !== ':memory:') {
      const dir = path.dirname(targetPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(targetPath);
    this.initSchema();
  }

  private initSchema() {
    const schemaPath = path.resolve(__dirname, 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const sql = fs.readFileSync(schemaPath, 'utf-8');
      this.db.exec(sql);
      // Migrazione sicura per database esistenti privi di course / recurrence_group_id in calendar_events
      const cols = this.db.prepare('PRAGMA table_info(calendar_events)').all() as Array<{ name: string }>;
      if (!cols.some(c => c.name === 'course')) {
        this.db.exec('ALTER TABLE calendar_events ADD COLUMN course TEXT');
      }
      if (!cols.some(c => c.name === 'recurrence_group_id')) {
        this.db.exec('ALTER TABLE calendar_events ADD COLUMN recurrence_group_id TEXT');
      }
      const prefCols = this.db.prepare('PRAGMA table_info(user_preferences)').all() as Array<{ name: string }>;
      if (!prefCols.some(c => c.name === 'pomodoro_settings')) {
        this.db.exec('ALTER TABLE user_preferences ADD COLUMN pomodoro_settings TEXT');
      }
    } else {
      throw new Error(`Schema file non trovato in: ${schemaPath}`);
    }
  }

  // --- Users & Sessions ---

  createUser(user: { id: string; username?: string | null; password_hash?: string | null; email?: string | null; google_sub?: string | null }): DbUser {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO users (id, username, password_hash, email, google_sub, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(user.id, user.username || null, user.password_hash || null, user.email || null, user.google_sub || null, now, now);

    // Inizializza preferenze e token di default
    this.db.prepare(`
      INSERT INTO user_preferences (user_id, layout_mode, gemini_api_key, updated_at)
      VALUES (?, 'sidebar', NULL, ?)
    `).run(user.id, now);

    this.db.prepare(`
      INSERT INTO user_auth_tokens (user_id, google_connected, google_account_email, google_access_token, teams_connected, teams_ics_url, ics_feeds_json, unipi_agenda_connected, updated_at)
      VALUES (?, 0, NULL, NULL, 0, NULL, '[]', 0, ?)
    `).run(user.id, now);

    return this.getUserById(user.id)!;
  }

  getUserById(id: string): DbUser | null {
    const stmt = this.db.prepare('SELECT * FROM users WHERE id = ?');
    return (stmt.all(id)[0] as unknown as DbUser) || null;
  }

  getUserByUsername(username: string): DbUser | null {
    const stmt = this.db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)');
    return (stmt.all(username)[0] as unknown as DbUser) || null;
  }

  getUserByEmail(email: string): DbUser | null {
    const stmt = this.db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)');
    return (stmt.all(email)[0] as unknown as DbUser) || null;
  }

  getUserByGoogleSub(googleSub: string): DbUser | null {
    const stmt = this.db.prepare('SELECT * FROM users WHERE google_sub = ?');
    return (stmt.all(googleSub)[0] as unknown as DbUser) || null;
  }

  /** Restituisce tutti gli utenti distinti già associati a googleSub o email (in users o user_auth_tokens). */
  findUsersMatchingGoogle(params: { googleSub?: string | null; email?: string | null }): DbUser[] {
    const map = new Map<string, DbUser>();
    if (params.googleSub) {
      const bySub = this.getUserByGoogleSub(params.googleSub);
      if (bySub) map.set(bySub.id, bySub);
    }
    if (params.email) {
      const byEmail = this.getUserByEmail(params.email);
      if (byEmail) map.set(byEmail.id, byEmail);

      const linkedUsers = this.db.prepare(`
        SELECT u.* FROM users u
        JOIN user_auth_tokens t ON t.user_id = u.id
        WHERE t.google_connected = 1 AND LOWER(t.google_account_email) = LOWER(?)
      `).all(params.email) as unknown as DbUser[];
      for (const u of linkedUsers) {
        map.set(u.id, u);
      }
    }
    return Array.from(map.values());
  }

  /** Verifica se un googleSub o un'email Google è già collegata a un ALTRO utente. */
  findGoogleConflictForUser(userId: string, params: { googleSub?: string | null; email?: string | null }): DbUser | null {
    const matches = this.findUsersMatchingGoogle(params);
    return matches.find(u => u.id !== userId) || null;
  }

  /** Cerca un utente sia per email di registrazione sia per email Google Calendar già collegata nei token. */
  getUserByLinkedGoogleEmail(email: string): DbUser | null {
    const matches = this.findUsersMatchingGoogle({ email });
    return matches[0] || null;
  }

  /** Associa google_sub all'utente esistente solo se non ci sono conflitti. */
  linkGoogleAccountToUser(userId: string, params: { googleSub?: string | null; email?: string | null }): DbUser | null {
    const user = this.getUserById(userId);
    if (!user) return null;

    const conflict = this.findGoogleConflictForUser(userId, params);
    if (conflict) {
      throw new Error(`Account Google già collegato ad un altro utente (${conflict.username || conflict.id}).`);
    }

    const now = new Date().toISOString();
    if (params.googleSub) {
      this.db.prepare('UPDATE users SET google_sub = ?, updated_at = ? WHERE id = ?').run(params.googleSub, now, userId);
    }

    return this.getUserById(userId);
  }

  /** Scollega l'account Google dai token e, se l'utente ha una password locale, libera anche google_sub. */
  unlinkGoogleAccountFromUser(userId: string): DbUser | null {
    const user = this.getUserById(userId);
    if (!user) return null;

    const now = new Date().toISOString();
    this.upsertAuthTokens(userId, {
      google_connected: 0,
      google_account_email: null,
      google_access_token: null
    });

    if (user.password_hash && user.google_sub) {
      this.db.prepare('UPDATE users SET google_sub = NULL, updated_at = ? WHERE id = ?').run(now, userId);
    }
    return this.getUserById(userId);
  }

  createSession(userId: string, token: string, durationDays: number = 30): void {
    const now = new Date();
    const expires = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
    this.db.prepare(`
      INSERT INTO user_sessions (token, user_id, created_at, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(token, userId, now.toISOString(), expires.toISOString());
  }

  getUserBySessionToken(token: string): DbUser | null {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      SELECT u.* FROM users u
      JOIN user_sessions s ON s.user_id = u.id
      WHERE s.token = ? AND s.expires_at > ?
    `);
    return (stmt.all(token, now)[0] as unknown as DbUser) || null;
  }

  deleteSession(token: string): void {
    this.db.prepare('DELETE FROM user_sessions WHERE token = ?').run(token);
  }

  // --- Preferences & Auth Tokens ---

  getPreferences(userId: string): DbUserPreferences | null {
    const stmt = this.db.prepare('SELECT * FROM user_preferences WHERE user_id = ?');
    return (stmt.all(userId)[0] as unknown as DbUserPreferences) || null;
  }

  upsertPreferences(userId: string, prefs: { layout_mode?: 'sidebar' | 'floating' | 'popup'; gemini_api_key?: string | null; pomodoro_settings?: string | null }): DbUserPreferences {
    const now = new Date().toISOString();
    const current = this.getPreferences(userId);
    const layoutMode = prefs.layout_mode !== undefined ? prefs.layout_mode : (current?.layout_mode || 'sidebar');
    const apiKey = prefs.gemini_api_key !== undefined ? prefs.gemini_api_key : (current?.gemini_api_key || null);
    const pomodoroSettingsJson =
      prefs.pomodoro_settings !== undefined
        ? prefs.pomodoro_settings
        : (current?.pomodoro_settings ?? null);

    this.db.prepare(`
      INSERT INTO user_preferences (user_id, layout_mode, gemini_api_key, pomodoro_settings, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        layout_mode = excluded.layout_mode,
        gemini_api_key = excluded.gemini_api_key,
        pomodoro_settings = excluded.pomodoro_settings,
        updated_at = excluded.updated_at
    `).run(userId, layoutMode, apiKey, pomodoroSettingsJson, now);

    return this.getPreferences(userId)!;
  }

  getAuthTokens(userId: string): DbUserAuthTokens | null {
    const stmt = this.db.prepare('SELECT * FROM user_auth_tokens WHERE user_id = ?');
    return (stmt.all(userId)[0] as unknown as DbUserAuthTokens) || null;
  }

  upsertAuthTokens(userId: string, tokens: Partial<Omit<DbUserAuthTokens, 'user_id' | 'updated_at'>>): DbUserAuthTokens {
    const now = new Date().toISOString();
    const current = this.getAuthTokens(userId);

    const googleConnected = tokens.google_connected !== undefined ? (tokens.google_connected ? 1 : 0) : (current?.google_connected ?? 0);
    const googleEmail = tokens.google_account_email !== undefined ? tokens.google_account_email : (current?.google_account_email ?? null);
    const googleToken = tokens.google_access_token !== undefined ? tokens.google_access_token : (current?.google_access_token ?? null);
    const teamsConnected = tokens.teams_connected !== undefined ? (tokens.teams_connected ? 1 : 0) : (current?.teams_connected ?? 0);
    const teamsIcsUrl = tokens.teams_ics_url !== undefined ? tokens.teams_ics_url : (current?.teams_ics_url ?? null);
    const icsFeedsJson = tokens.ics_feeds_json !== undefined ? tokens.ics_feeds_json : (current?.ics_feeds_json ?? '[]');
    const unipiConnected = tokens.unipi_agenda_connected !== undefined ? (tokens.unipi_agenda_connected ? 1 : 0) : (current?.unipi_agenda_connected ?? 0);

    this.db.prepare(`
      INSERT INTO user_auth_tokens (user_id, google_connected, google_account_email, google_access_token, teams_connected, teams_ics_url, ics_feeds_json, unipi_agenda_connected, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        google_connected = excluded.google_connected,
        google_account_email = excluded.google_account_email,
        google_access_token = excluded.google_access_token,
        teams_connected = excluded.teams_connected,
        teams_ics_url = excluded.teams_ics_url,
        ics_feeds_json = excluded.ics_feeds_json,
        unipi_agenda_connected = excluded.unipi_agenda_connected,
        updated_at = excluded.updated_at
    `).run(userId, googleConnected, googleEmail, googleToken, teamsConnected, teamsIcsUrl, icsFeedsJson, unipiConnected, now);

    return this.getAuthTokens(userId)!;
  }

  // --- Sync Entities (Events, Todos, Snippets) ---

  getSyncData(userId: string) {
    const preferences = this.getPreferences(userId);
    const authTokens = this.getAuthTokens(userId);
    const events = this.db.prepare('SELECT * FROM calendar_events WHERE user_id = ? ORDER BY start_date ASC').all(userId) as unknown as DbCalendarEvent[];
    const todos = this.db.prepare('SELECT * FROM todo_items WHERE user_id = ? ORDER BY created_at DESC').all(userId) as unknown as DbTodoItem[];
    const snippets = this.db.prepare('SELECT * FROM clipboard_snippets WHERE user_id = ? ORDER BY copied_at DESC').all(userId) as unknown as DbClipboardSnippet[];
    const pomodoroTasks = this.db.prepare('SELECT * FROM pomodoro_tasks WHERE user_id = ? ORDER BY updated_at ASC').all(userId) as unknown as DbPomodoroTask[];

    let parsedPomodoroSettings: any = null;
    if (preferences?.pomodoro_settings) {
      try {
        parsedPomodoroSettings = JSON.parse(preferences.pomodoro_settings);
      } catch {
        parsedPomodoroSettings = null;
      }
    }

    return {
      preferences,
      pomodoroSettings: parsedPomodoroSettings,
      authTokens: authTokens ? {
        ...authTokens,
        ics_feeds: JSON.parse(authTokens.ics_feeds_json || '[]')
      } : null,
      events: events.map(e => ({
        id: e.id,
        title: e.title,
        course: (e as any).course || undefined,
        start: e.start_date || null,
        startDate: e.start_date || null,
        end: e.end_date || undefined,
        endDate: e.end_date || undefined,
        category: e.category,
        source: e.source,
        sourceId: e.source_id || undefined,
        location: e.location || undefined,
        description: e.description || undefined,
        allDay: Boolean(e.all_day),
        syncToGoogle: Boolean(e.synced_with_google),
        syncedWithGoogle: Boolean(e.synced_with_google),
        recurrenceGroupId: (e as any).recurrence_group_id || undefined
      })),
      todos: todos.map(t => ({
        id: t.id,
        text: t.title,
        title: t.title,
        category: t.category,
        dueDate: t.due_date || undefined,
        priority: t.priority,
        completed: Boolean(t.completed),
        course: t.course || undefined,
        description: t.description || undefined,
        createdAt: t.created_at
      })),
      snippets: snippets.map(s => ({
        id: s.id,
        label: s.title,
        title: s.title,
        text: s.text,
        category: s.category,
        sourceUrl: s.source_url || undefined,
        createdAt: s.copied_at,
        copiedAt: s.copied_at
      })),
      pomodoroTasks: pomodoroTasks.map(p => ({
        id: p.id,
        title: p.title,
        linkedTodoId: p.linked_todo_id || undefined,
        completedPomos: Number(p.completed_pomos || 0),
        targetPomos: Math.max(1, Number(p.target_pomos || 1)),
        completed: Boolean(p.completed)
      })),
      syncedAt: new Date().toISOString()
    };
  }

  /** Rimuove dal DB i record dell'utente non più presenti nello snapshot inviato dal client. */
  private deleteRemovedRows(table: 'calendar_events' | 'todo_items' | 'clipboard_snippets' | 'pomodoro_tasks', userId: string, keepIds: Set<string>): void {
    const existing = this.db.prepare(`SELECT id FROM ${table} WHERE user_id = ?`).all(userId) as Array<{ id: string }>;
    if (existing.length === 0) return;
    const delStmt = this.db.prepare(`DELETE FROM ${table} WHERE user_id = ? AND id = ?`);
    for (const row of existing) {
      if (!keepIds.has(row.id)) {
        delStmt.run(userId, row.id);
      }
    }
  }

  syncUserData(userId: string, data: {
    preferences?: { layout_mode?: 'sidebar' | 'floating' | 'popup'; gemini_api_key?: string | null; pomodoro_settings?: string | null };
    pomodoroSettings?: any;
    authTokens?: Partial<Omit<DbUserAuthTokens, 'user_id' | 'updated_at'>>;
    events?: Array<any>;
    todos?: Array<any>;
    snippets?: Array<any>;
    pomodoroTasks?: Array<any>;
  }) {
    const now = new Date().toISOString();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (data.preferences || data.pomodoroSettings) {
        const mergedPrefs = {
          ...(data.preferences || {}),
          ...(data.pomodoroSettings !== undefined
            ? { pomodoro_settings: data.pomodoroSettings ? JSON.stringify(data.pomodoroSettings) : null }
            : {})
        };
        this.upsertPreferences(userId, mergedPrefs);
      }

      if (data.authTokens) {
        this.upsertAuthTokens(userId, data.authTokens);
      }

      if (data.events && Array.isArray(data.events)) {
        const upsertEvent = this.db.prepare(`
          INSERT INTO calendar_events (id, user_id, title, course, start_date, end_date, category, source, source_id, location, description, all_day, synced_with_google, recurrence_group_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            title = excluded.title,
            course = excluded.course,
            start_date = excluded.start_date,
            end_date = excluded.end_date,
            category = excluded.category,
            source = excluded.source,
            source_id = excluded.source_id,
            location = excluded.location,
            description = excluded.description,
            all_day = excluded.all_day,
            synced_with_google = excluded.synced_with_google,
            recurrence_group_id = excluded.recurrence_group_id,
            updated_at = excluded.updated_at
        `);
        const keepEventIds = new Set<string>();
        for (const ev of data.events) {
          if (!ev) continue;
          const evId = String(ev.id || ('ev_' + Math.random().toString(36).substring(2, 9)));
          keepEventIds.add(evId);
          const titleVal = String(ev.title || ev.text || 'Senza titolo');
          const courseVal = ev.course || null;
          const startVal = ev.start !== undefined ? ev.start : (ev.startDate !== undefined ? ev.startDate : (ev.start_date !== undefined ? ev.start_date : null));
          const endVal = ev.end !== undefined ? ev.end : (ev.endDate !== undefined ? ev.endDate : (ev.end_date !== undefined ? ev.end_date : null));
          const catVal = String(ev.category || 'altro');
          const srcVal = String(ev.source || 'unihub');
          const srcIdVal = ev.sourceId || ev.source_id || null;
          const locVal = ev.location || null;
          const descVal = ev.description || null;
          const allDayVal = ev.allDay ? 1 : 0;
          const syncGoogleVal = (ev.syncedWithGoogle || ev.syncToGoogle) ? 1 : 0;
          const recGroupVal = ev.recurrenceGroupId || ev.recurrence_group_id || null;

          upsertEvent.run(
            evId,
            userId,
            titleVal,
            courseVal,
            startVal,
            endVal,
            catVal,
            srcVal,
            srcIdVal,
            locVal,
            descVal,
            allDayVal,
            syncGoogleVal,
            recGroupVal,
            now,
            now
          );
        }
        this.deleteRemovedRows('calendar_events', userId, keepEventIds);
      }

      if (data.todos && Array.isArray(data.todos)) {
        const upsertTodo = this.db.prepare(`
          INSERT INTO todo_items (id, user_id, title, category, due_date, priority, completed, course, description, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            title = excluded.title,
            category = excluded.category,
            due_date = excluded.due_date,
            priority = excluded.priority,
            completed = excluded.completed,
            course = excluded.course,
            description = excluded.description,
            updated_at = excluded.updated_at
        `);
        const keepTodoIds = new Set<string>();
        for (const todo of data.todos) {
          if (!todo) continue;
          const todoId = String(todo.id || ('td_' + Math.random().toString(36).substring(2, 9)));
          keepTodoIds.add(todoId);
          const titleVal = String(todo.title || todo.text || 'Attività');
          const catVal = String(todo.category || 'altro');
          const dueVal = todo.dueDate || todo.due_date || null;
          const prioVal = (todo.priority === 'alta' || todo.priority === 'media' || todo.priority === 'bassa')
            ? todo.priority
            : 'media';
          const compVal = todo.completed ? 1 : 0;
          const courseVal = todo.course || null;
          const descVal = todo.description || null;

          upsertTodo.run(
            todoId,
            userId,
            titleVal,
            catVal,
            dueVal,
            prioVal,
            compVal,
            courseVal,
            descVal,
            now,
            now
          );
        }
        this.deleteRemovedRows('todo_items', userId, keepTodoIds);
      }

      if (data.snippets && Array.isArray(data.snippets)) {
        const upsertSnippet = this.db.prepare(`
          INSERT INTO clipboard_snippets (id, user_id, title, text, category, source_url, copied_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            title = excluded.title,
            text = excluded.text,
            category = excluded.category,
            source_url = excluded.source_url,
            copied_at = excluded.copied_at
        `);
        const keepSnippetIds = new Set<string>();
        for (const snip of data.snippets) {
          if (!snip) continue;
          const snipId = String(snip.id || ('sn_' + Math.random().toString(36).substring(2, 9)));
          keepSnippetIds.add(snipId);
          const titleVal = String(snip.title || snip.label || 'Appunto');
          const textVal = String(snip.text || '');
          const catVal = String(snip.category || 'Appunti');
          const srcUrlVal = snip.sourceUrl || snip.source_url || null;
          const copiedVal = snip.copiedAt || snip.createdAt || now;

          upsertSnippet.run(
            snipId,
            userId,
            titleVal,
            textVal,
            catVal,
            srcUrlVal,
            copiedVal
          );
        }
        this.deleteRemovedRows('clipboard_snippets', userId, keepSnippetIds);
      }

      if (data.pomodoroTasks && Array.isArray(data.pomodoroTasks)) {
        const upsertPomoTask = this.db.prepare(`
          INSERT INTO pomodoro_tasks (id, user_id, title, linked_todo_id, completed_pomos, target_pomos, completed, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            title = excluded.title,
            linked_todo_id = excluded.linked_todo_id,
            completed_pomos = excluded.completed_pomos,
            target_pomos = excluded.target_pomos,
            completed = excluded.completed,
            updated_at = excluded.updated_at
        `);
        const keepPomoIds = new Set<string>();
        for (const pTask of data.pomodoroTasks) {
          if (!pTask) continue;
          const pId = String(pTask.id || ('pt_' + Math.random().toString(36).substring(2, 9)));
          keepPomoIds.add(pId);
          upsertPomoTask.run(
            pId,
            userId,
            String(pTask.title || 'Attività'),
            pTask.linkedTodoId || pTask.linked_todo_id || null,
            Math.max(0, Number(pTask.completedPomos ?? pTask.completed_pomos ?? 0)),
            Math.max(1, Number(pTask.targetPomos ?? pTask.target_pomos ?? 1)),
            pTask.completed ? 1 : 0,
            now
          );
        }
        this.deleteRemovedRows('pomodoro_tasks', userId, keepPomoIds);
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getSyncData(userId);
  }
}

let defaultDbInstance: DatabaseManager | null = null;

export function getDatabase(dbPath?: string): DatabaseManager {
  if (dbPath || !defaultDbInstance) {
    const instance = new DatabaseManager(dbPath);
    if (!dbPath) defaultDbInstance = instance;
    return instance;
  }
  return defaultDbInstance;
}
