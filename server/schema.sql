-- UniHub Database Schema (Zero-Knowledge E2EE / SQLite)
-- Nessun dato utente sensibile (eventi, to-do, appunti, pomodoro, API key, token Google/Teams) viene salvato in chiaro.

-- 1. Tabella Utenti (solo credenziali di autenticazione)
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE,
    password_hash TEXT, -- Formato salt:scrypt_hash (mai in chiaro)
    email TEXT UNIQUE,
    google_sub TEXT UNIQUE, -- Google Subject ID per OAuth
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 2. Tabella Sessioni Bearer
CREATE TABLE IF NOT EXISTS user_sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

-- 3. Preferenze UI non sensibili (solo modalità finestra)
CREATE TABLE IF NOT EXISTS user_preferences (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    layout_mode TEXT NOT NULL DEFAULT 'sidebar' CHECK(layout_mode IN ('sidebar', 'floating', 'popup')),
    updated_at TEXT NOT NULL
);

-- 4. Chiavi e Vault E2EE Zero-Knowledge (tutti i dati utente risiedono cifrati AES-256-GCM qui dentro)
CREATE TABLE IF NOT EXISTS user_e2ee_keys (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    e2ee_enabled INTEGER NOT NULL DEFAULT 1,
    kdf_salt TEXT NOT NULL,
    kdf_iterations INTEGER NOT NULL DEFAULT 210000,
    wrapped_dek_password TEXT,
    wrapped_dek_recovery TEXT NOT NULL,
    recovery_proof_hash TEXT,
    encrypted_vault TEXT,
    updated_at TEXT NOT NULL
);

-- 5. Credenziali WebAuthn / Passkey per accesso passwordless e sblocco PRF
CREATE TABLE IF NOT EXISTS user_passkeys (
    credential_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    public_key_spki TEXT NOT NULL,
    alg INTEGER NOT NULL,
    transports_json TEXT DEFAULT '[]',
    prf_enabled INTEGER NOT NULL DEFAULT 0,
    wrapped_dek_passkey TEXT,
    label TEXT,
    counter INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_passkeys_user ON user_passkeys(user_id);
