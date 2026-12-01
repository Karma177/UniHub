-- UniHub Database Schema (SQLite / Node:sqlite)
-- Definisce utenti, credenziali, token di integrazione, preferenze di layout e dati sincronizzati.

-- 1. Tabella Utenti
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE,
    password_hash TEXT, -- Formato salt:scrypt_hash (mai in chiaro)
    email TEXT UNIQUE,
    google_sub TEXT UNIQUE, -- Google Subject ID per OAuth
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- 2. Tabella Sessioni e Token di Autenticazione Bearer
CREATE TABLE IF NOT EXISTS user_sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

-- 3. Preferenze Utente (Modalità di visualizzazione, Gemini API Key e impostazioni Pomodoro)
CREATE TABLE IF NOT EXISTS user_preferences (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    layout_mode TEXT NOT NULL DEFAULT 'sidebar' CHECK(layout_mode IN ('sidebar', 'floating', 'popup')),
    gemini_api_key TEXT,
    pomodoro_settings TEXT,
    updated_at TEXT NOT NULL
);

-- 4. Token e Meccanismi di Integrazione Fonti Esterne (Teams, Google Calendar, UniPi)
CREATE TABLE IF NOT EXISTS user_auth_tokens (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    google_connected INTEGER NOT NULL DEFAULT 0,
    google_account_email TEXT,
    google_access_token TEXT,
    teams_connected INTEGER NOT NULL DEFAULT 0,
    teams_ics_url TEXT,
    ics_feeds_json TEXT DEFAULT '[]', -- JSON array di feed iCal aggiuntivi
    unipi_agenda_connected INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

-- 5. Eventi Calendario Sincronizzati
CREATE TABLE IF NOT EXISTS calendar_events (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    course TEXT,
    start_date TEXT, -- ISO string (opzionale se l'evento è senza data/unscheduled)
    end_date TEXT,
    category TEXT NOT NULL,
    source TEXT NOT NULL,
    source_id TEXT,
    location TEXT,
    description TEXT,
    all_day INTEGER NOT NULL DEFAULT 0,
    synced_with_google INTEGER NOT NULL DEFAULT 0,
    recurrence_group_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
);

-- 6. To-Do Items Sincronizzati
CREATE TABLE IF NOT EXISTS todo_items (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    due_date TEXT,
    priority TEXT NOT NULL CHECK(priority IN ('bassa', 'media', 'alta')),
    completed INTEGER NOT NULL DEFAULT 0,
    course TEXT,
    description TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
);

-- 7. Appunti e Snippet della Clipboard Sincronizzati
CREATE TABLE IF NOT EXISTS clipboard_snippets (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    text TEXT NOT NULL,
    category TEXT NOT NULL,
    source_url TEXT,
    copied_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
);

-- 8. Attività Pomodoro Sincronizzate
CREATE TABLE IF NOT EXISTS pomodoro_tasks (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    linked_todo_id TEXT,
    completed_pomos INTEGER NOT NULL DEFAULT 0,
    target_pomos INTEGER NOT NULL DEFAULT 1,
    completed INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
);

-- Indici per ottimizzare interrogazioni e join
CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_events_user_date ON calendar_events(user_id, start_date);
CREATE INDEX IF NOT EXISTS idx_todos_user_due ON todo_items(user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_snippets_user_copied ON clipboard_snippets(user_id, copied_at);
CREATE INDEX IF NOT EXISTS idx_pomodoro_user ON pomodoro_tasks(user_id, updated_at);
