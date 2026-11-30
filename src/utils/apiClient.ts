import { AuthSession, CalendarEvent, TodoItem, ClipboardSnippet, CalendarSourceState, UserPreferences } from '../types';
import { getStorageItem, setStorageItem, removeStorageItem } from './extensionStorage';

const TOKEN_KEY = 'unihub_auth_token';
const USER_KEY = 'unihub_auth_user';

export function getApiBaseUrl(): string {
  // Se siamo in un'estensione browser (chrome-extension:// o moz-extension://), usiamo localhost:3001
  if (typeof window !== 'undefined' && (window.location.protocol.startsWith('chrome') || window.location.protocol.startsWith('moz'))) {
    return 'http://localhost:3001/api';
  }
  return '/api';
}

export async function getAuthToken(): Promise<string | null> {
  return await getStorageItem<string>(TOKEN_KEY, '');
}

export async function setAuthToken(token: string): Promise<void> {
  await setStorageItem(TOKEN_KEY, token);
}

export async function clearAuthToken(): Promise<void> {
  await removeStorageItem(TOKEN_KEY);
  await removeStorageItem(USER_KEY);
}

export async function getStoredUser(): Promise<any | null> {
  return await getStorageItem<any>(USER_KEY, null);
}

export async function setStoredUser(user: any): Promise<void> {
  await setStorageItem(USER_KEY, user);
}

export async function register(username: string, password: string, email?: string): Promise<AuthSession> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, email })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || data.message || 'Errore durante la registrazione');
  }

  await setAuthToken(data.token);
  await setStoredUser(data.user);
  return data;
}

export async function login(username: string, password: string): Promise<AuthSession> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || data.message || 'Credenziali non valide');
  }

  await setAuthToken(data.token);
  await setStoredUser(data.user);
  return data;
}

export async function loginWithGoogle(payload: { credential?: string; accessToken?: string; mockProfile?: any }): Promise<AuthSession> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || data.message || 'Errore durante il login con Google');
  }

  await setAuthToken(data.token);
  await setStoredUser(data.user);
  return data;
}

export async function getProfile(): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      if (res.status === 401) {
        await clearAuthToken();
      }
      return null;
    }
    const data = await res.json();
    await setStoredUser(data.user);
    return data;
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  const token = await getAuthToken();
  const baseUrl = getApiBaseUrl();
  if (token) {
    try {
      await fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {
      // ignore
    }
  }
  await clearAuthToken();
}

export interface SyncPayload {
  preferences?: { layout_mode?: 'sidebar' | 'floating' | 'popup'; gemini_api_key?: string | null };
  authTokens?: Partial<CalendarSourceState & { google_connected?: number; teams_connected?: number }>;
  events?: CalendarEvent[];
  todos?: TodoItem[];
  snippets?: ClipboardSnippet[];
}

export async function fetchRemoteSync(): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/sync`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function pushRemoteSync(payload: SyncPayload): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const baseUrl = getApiBaseUrl();
  try {
    // Adatta il formato client verso il backend
    const formattedEvents = payload.events?.map(ev => ({
      id: ev.id,
      title: ev.title,
      startDate: ev.start || new Date().toISOString(),
      endDate: ev.end || undefined,
      category: ev.category,
      source: ev.source,
      location: ev.location,
      description: ev.description,
      syncedWithGoogle: Boolean(ev.syncToGoogle)
    }));

    const formattedTodos = payload.todos?.map(td => ({
      id: td.id,
      title: td.text,
      category: 'altro',
      dueDate: td.dueDate,
      priority: td.priority,
      completed: td.completed,
      course: td.course
    }));

    const formattedSnippets = payload.snippets?.map(sn => ({
      id: sn.id,
      title: sn.label,
      text: sn.text,
      category: sn.category || 'Appunti',
      copiedAt: sn.createdAt
    }));

    const body: any = {
      preferences: payload.preferences,
      authTokens: payload.authTokens ? {
        google_connected: payload.authTokens.googleConnected ? 1 : 0,
        google_account_email: payload.authTokens.googleAccountEmail || null,
        google_access_token: payload.authTokens.googleAccessToken || null,
        teams_connected: payload.authTokens.icsFeeds?.length ? 1 : 0,
        ics_feeds_json: JSON.stringify(payload.authTokens.icsFeeds || []),
        unipi_agenda_connected: payload.authTokens.unipiAgendaMockConnected ? 1 : 0
      } : undefined,
      events: formattedEvents,
      todos: formattedTodos,
      snippets: formattedSnippets
    };

    const res = await fetch(`${baseUrl}/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) return null;
    const result = await res.json();
    return result.data;
  } catch {
    return null;
  }
}

export async function updateLayoutModePreference(layoutMode: 'sidebar' | 'floating' | 'popup'): Promise<boolean> {
  const token = await getAuthToken();
  if (!token) return false;

  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/sync/preferences`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ layout_mode: layoutMode })
    });
    return res.ok;
  } catch {
    return false;
  }
}
