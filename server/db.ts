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
  updated_at: string;
}

export interface DbUserE2eeKeys {
  user_id: string;
  e2ee_enabled: number;
  kdf_salt: string;
  kdf_iterations: number;
  wrapped_dek_password: string | null;
  wrapped_dek_recovery: string;
  recovery_proof_hash: string | null;
  encrypted_vault: string | null;
  updated_at: string;
}

export interface DbUserPasskey {
  credential_id: string;
  user_id: string;
  public_key_spki: string;
  alg: number;
  transports_json: string;
  prf_enabled: number;
  wrapped_dek_passkey: string | null;
  label: string | null;
  counter: number;
  created_at: string;
  last_used_at: string | null;
}

export class DatabaseManager {
  public db: DatabaseSync;

  constructor(dbPath?: string) {
    const envDbPath = process.env.UNIHUB_DB_PATH?.trim() || process.env.DB_PATH?.trim();
    const targetPath =
      dbPath || (envDbPath ? path.resolve(envDbPath) : path.resolve(__dirname, 'unihub.db'));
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
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema file non trovato in: ${schemaPath}`);
    }

    const sql = fs.readFileSync(schemaPath, 'utf-8');
    this.db.exec(sql);

    // Elimina definitivamente eventuali tabelle/colonne in chiaro residue da versioni precedenti
    this.db.exec(`
      DROP TABLE IF EXISTS calendar_events;
      DROP TABLE IF EXISTS todo_items;
      DROP TABLE IF EXISTS clipboard_snippets;
      DROP TABLE IF EXISTS pomodoro_tasks;
      DROP TABLE IF EXISTS user_auth_tokens;
    `);

    const prefCols = this.db.prepare('PRAGMA table_info(user_preferences)').all() as Array<{ name: string }>;
    if (prefCols.some(c => c.name === 'gemini_api_key' || c.name === 'pomodoro_settings')) {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS user_preferences_new (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          layout_mode TEXT NOT NULL DEFAULT 'sidebar' CHECK(layout_mode IN ('sidebar', 'floating', 'popup')),
          updated_at TEXT NOT NULL
        );
        INSERT INTO user_preferences_new (user_id, layout_mode, updated_at)
        SELECT user_id, layout_mode, updated_at FROM user_preferences;
        DROP TABLE user_preferences;
        ALTER TABLE user_preferences_new RENAME TO user_preferences;
      `);
    }
  }

  // --- Users & Sessions ---

  createUser(user: { id: string; username?: string | null; password_hash?: string | null; email?: string | null; google_sub?: string | null }): DbUser {
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO users (id, username, password_hash, email, google_sub, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(user.id, user.username || null, user.password_hash || null, user.email || null, user.google_sub || null, now, now);

    this.db.prepare(`
      INSERT INTO user_preferences (user_id, layout_mode, updated_at)
      VALUES (?, 'sidebar', ?)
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

  /** Restituisce tutti gli utenti distinti associati a googleSub o email nella tabella users. */
  findUsersMatchingGoogle(params: { googleSub?: string | null; email?: string | null }): DbUser[] {
    const map = new Map<string, DbUser>();
    if (params.googleSub) {
      const bySub = this.getUserByGoogleSub(params.googleSub);
      if (bySub) map.set(bySub.id, bySub);
    }
    if (params.email) {
      const byEmail = this.getUserByEmail(params.email);
      if (byEmail) map.set(byEmail.id, byEmail);
    }
    return Array.from(map.values());
  }

  /** Verifica se un googleSub o un'email Google è già collegata a un ALTRO utente. */
  findGoogleConflictForUser(userId: string, params: { googleSub?: string | null; email?: string | null }): DbUser | null {
    const matches = this.findUsersMatchingGoogle(params);
    return matches.find(u => u.id !== userId) || null;
  }

  /** Associa google_sub / email all'utente esistente solo se non ci sono conflitti. */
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

  /** Scollega google_sub se l'utente ha una password locale. */
  unlinkGoogleAccountFromUser(userId: string): DbUser | null {
    const user = this.getUserById(userId);
    if (!user) return null;

    const now = new Date().toISOString();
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

  // --- Preferences (solo layout_mode non sensibile) ---

  getPreferences(userId: string): DbUserPreferences | null {
    const stmt = this.db.prepare('SELECT * FROM user_preferences WHERE user_id = ?');
    return (stmt.all(userId)[0] as unknown as DbUserPreferences) || null;
  }

  upsertPreferences(userId: string, prefs: { layout_mode?: 'sidebar' | 'floating' | 'popup' }): DbUserPreferences {
    const now = new Date().toISOString();
    const current = this.getPreferences(userId);
    const layoutMode = prefs.layout_mode !== undefined ? prefs.layout_mode : (current?.layout_mode || 'sidebar');

    this.db.prepare(`
      INSERT INTO user_preferences (user_id, layout_mode, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        layout_mode = excluded.layout_mode,
        updated_at = excluded.updated_at
    `).run(userId, layoutMode, now);

    return this.getPreferences(userId)!;
  }

  // --- Zero-Knowledge E2EE Sync ---

  getSyncData(userId: string) {
    const preferences = this.getPreferences(userId);
    const e2ee = this.getE2eeKeys(userId);
    const passkeys = this.getUserPasskeys(userId);

    return {
      preferences,
      e2ee: e2ee ? {
        enabled: Boolean(e2ee.e2ee_enabled),
        kdfSalt: e2ee.kdf_salt,
        kdfIterations: e2ee.kdf_iterations,
        wrappedDekPassword: e2ee.wrapped_dek_password,
        wrappedDekRecovery: e2ee.wrapped_dek_recovery,
        encryptedVault: e2ee.encrypted_vault,
        passkeys: passkeys.map(p => ({
          credentialId: p.credential_id,
          label: p.label,
          prfEnabled: Boolean(p.prf_enabled),
          wrappedDekPasskey: p.wrapped_dek_passkey,
          createdAt: p.created_at,
          lastUsedAt: p.last_used_at
        }))
      } : { enabled: false, passkeys: [] },
      syncedAt: new Date().toISOString()
    };
  }

  syncUserData(userId: string, data: {
    preferences?: { layout_mode?: 'sidebar' | 'floating' | 'popup' };
    encryptedVault?: string | null;
  }) {
    const now = new Date().toISOString();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (data.preferences?.layout_mode) {
        this.upsertPreferences(userId, { layout_mode: data.preferences.layout_mode });
      }

      if (data.encryptedVault !== undefined) {
        const e2eeKeys = this.getE2eeKeys(userId);
        if (!e2eeKeys || !e2eeKeys.e2ee_enabled) {
          throw new Error('E2EE non configurato per questo account.');
        }
        this.db.prepare('UPDATE user_e2ee_keys SET encrypted_vault = ?, updated_at = ? WHERE user_id = ?')
          .run(data.encryptedVault ?? null, now, userId);
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getSyncData(userId);
  }

  // --- E2EE & Passkey Methods ---

  getE2eeKeys(userId: string): DbUserE2eeKeys | null {
    const stmt = this.db.prepare('SELECT * FROM user_e2ee_keys WHERE user_id = ?');
    return (stmt.all(userId)[0] as unknown as DbUserE2eeKeys) || null;
  }

  upsertE2eeKeys(userId: string, params: {
    e2ee_enabled?: number;
    kdf_salt: string;
    kdf_iterations?: number;
    wrapped_dek_password?: string | null;
    wrapped_dek_recovery: string;
    recovery_proof_hash?: string | null;
    encrypted_vault?: string | null;
  }): DbUserE2eeKeys {
    const now = new Date().toISOString();
    const existing = this.getE2eeKeys(userId);
    const enabled = params.e2ee_enabled !== undefined ? params.e2ee_enabled : (existing?.e2ee_enabled ?? 1);
    const iterations = params.kdf_iterations ?? existing?.kdf_iterations ?? 210000;
    const wrappedPwd = params.wrapped_dek_password !== undefined ? params.wrapped_dek_password : (existing?.wrapped_dek_password ?? null);
    const proofHash = params.recovery_proof_hash !== undefined ? params.recovery_proof_hash : (existing?.recovery_proof_hash ?? null);
    const vault = params.encrypted_vault !== undefined ? params.encrypted_vault : (existing?.encrypted_vault ?? null);

    this.db.prepare(`
      INSERT INTO user_e2ee_keys (user_id, e2ee_enabled, kdf_salt, kdf_iterations, wrapped_dek_password, wrapped_dek_recovery, recovery_proof_hash, encrypted_vault, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        e2ee_enabled = excluded.e2ee_enabled,
        kdf_salt = excluded.kdf_salt,
        kdf_iterations = excluded.kdf_iterations,
        wrapped_dek_password = excluded.wrapped_dek_password,
        wrapped_dek_recovery = excluded.wrapped_dek_recovery,
        recovery_proof_hash = excluded.recovery_proof_hash,
        encrypted_vault = excluded.encrypted_vault,
        updated_at = excluded.updated_at
    `).run(userId, enabled, params.kdf_salt, iterations, wrappedPwd, params.wrapped_dek_recovery, proofHash, vault, now);

    return this.getE2eeKeys(userId)!;
  }

  updateUserPasswordAndWrappedDek(userId: string, newPasswordHash: string, newWrappedDekPassword: string): void {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(newPasswordHash, now, userId);
    this.db.prepare('UPDATE user_e2ee_keys SET wrapped_dek_password = ?, updated_at = ? WHERE user_id = ?')
      .run(newWrappedDekPassword, now, userId);
  }

  getUserPasskeys(userId: string): DbUserPasskey[] {
    const stmt = this.db.prepare('SELECT * FROM user_passkeys WHERE user_id = ? ORDER BY created_at DESC');
    return stmt.all(userId) as unknown as DbUserPasskey[];
  }

  getPasskeyById(credentialId: string): DbUserPasskey | null {
    const stmt = this.db.prepare('SELECT * FROM user_passkeys WHERE credential_id = ?');
    return (stmt.all(credentialId)[0] as unknown as DbUserPasskey) || null;
  }

  saveUserPasskey(params: {
    credential_id: string;
    user_id: string;
    public_key_spki: string;
    alg: number;
    transports_json?: string;
    prf_enabled?: number;
    wrapped_dek_passkey?: string | null;
    label?: string | null;
    counter?: number;
  }): DbUserPasskey {
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO user_passkeys (credential_id, user_id, public_key_spki, alg, transports_json, prf_enabled, wrapped_dek_passkey, label, counter, created_at, last_used_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(credential_id) DO UPDATE SET
        public_key_spki = excluded.public_key_spki,
        alg = excluded.alg,
        transports_json = excluded.transports_json,
        prf_enabled = excluded.prf_enabled,
        wrapped_dek_passkey = COALESCE(excluded.wrapped_dek_passkey, user_passkeys.wrapped_dek_passkey),
        label = COALESCE(excluded.label, user_passkeys.label),
        counter = excluded.counter
    `).run(
      params.credential_id,
      params.user_id,
      params.public_key_spki,
      params.alg,
      params.transports_json || '[]',
      params.prf_enabled ? 1 : 0,
      params.wrapped_dek_passkey ?? null,
      params.label ?? 'Passkey dispositivo',
      params.counter ?? 0,
      now,
      now
    );
    return this.getPasskeyById(params.credential_id)!;
  }

  updatePasskeyCounter(credentialId: string, counter: number): void {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE user_passkeys SET counter = ?, last_used_at = ? WHERE credential_id = ?')
      .run(counter, now, credentialId);
  }

  deleteUserPasskey(userId: string, credentialId: string): boolean {
    const res = this.db.prepare('DELETE FROM user_passkeys WHERE user_id = ? AND credential_id = ?').run(userId, credentialId);
    return Number(res.changes || 0) > 0;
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
