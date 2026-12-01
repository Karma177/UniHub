import { AuthSession, CalendarEvent, TodoItem, ClipboardSnippet, CalendarSourceState, UserPreferences } from '../types';
import { getStorageItem, setStorageItem, removeStorageItem } from './extensionStorage';

const TOKEN_KEY = 'unihub_auth_token';
const USER_KEY = 'unihub_auth_user';

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    // Se siamo in un'estensione browser (chrome-extension:// o moz-extension://), chiamiamo esplicitamente localhost:3001
    if (window.location.protocol.startsWith('chrome') || window.location.protocol.startsWith('moz')) {
      return 'http://localhost:3001/api';
    }
    // Se siamo su localhost:5173 o localhost:3001 usiamo il relativo /api
    return '/api';
  }
  return 'http://localhost:3001/api';
}

async function parseJsonResponse(res: Response, fallbackError: string): Promise<any> {
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errorMsg = data?.error || data?.message || (text && text.length < 200 ? text : fallbackError);
    throw new Error(errorMsg);
  }

  return data ?? {};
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

  const data = await parseJsonResponse(res, 'Errore durante la registrazione');
  if (data.token) {
    await setAuthToken(data.token);
  }
  if (data.user) {
    await setStoredUser(data.user);
  }
  return data;
}

export async function login(username: string, password: string): Promise<AuthSession> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });

  const data = await parseJsonResponse(res, 'Credenziali non valide');
  if (data.token) {
    await setAuthToken(data.token);
  }
  if (data.user) {
    await setStoredUser(data.user);
  }
  return data;
}

export async function loginWithGoogle(payload: { credential?: string; accessToken?: string; mockProfile?: any }): Promise<AuthSession> {
  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await parseJsonResponse(res, 'Errore durante il login con Google');
  if (data.token) {
    await setAuthToken(data.token);
  }
  if (data.user) {
    await setStoredUser(data.user);
  }
  return data;
}

export async function linkGoogleAccount(payload: { accessToken?: string; email?: string }): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const baseUrl = getApiBaseUrl();
  const res = await fetch(`${baseUrl}/auth/link-google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });
  const data = await parseJsonResponse(res, 'Account Google già collegato ad un altro account');
  if (data.user) {
    await setStoredUser(data.user);
  }
  return data;
}

export async function unlinkGoogleAccount(): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/auth/unlink-google`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return null;
    const data = await parseJsonResponse(res, 'Errore scollegamento Google');
    if (data.user) {
      await setStoredUser(data.user);
    }
    return data;
  } catch {
    return null;
  }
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
    const data = await parseJsonResponse(res, 'Errore profilo');
    if (data.user) {
      await setStoredUser(data.user);
    }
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
  preferences?: { layout_mode?: 'sidebar' | 'floating' | 'popup'; gemini_api_key?: string | null; pomodoro_settings?: string | null };
  authTokens?: Partial<CalendarSourceState & { google_connected?: number; teams_connected?: number }>;
  events?: CalendarEvent[];
  todos?: TodoItem[];
  snippets?: ClipboardSnippet[];
  pomodoroTasks?: any[];
  pomodoroSettings?: any;
}

export async function fetchRemoteSync(): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) return null;

  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/sync`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.status === 401) {
      await clearAuthToken();
      return null;
    }
    if (!res.ok) return null;
    return await parseJsonResponse(res, 'Errore sync');
  } catch {
    return null;
  }
}

export async function pushRemoteSync(payload: SyncPayload): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) {
    throw new Error('Sessione non attiva o scaduta. Effettua nuovamente il login.');
  }

  const baseUrl = getApiBaseUrl();
  try {
    const formattedEvents = payload.events?.map((ev: any) => {
      // Preserva rigorosamente data e ora originale dell'evento
      const startIso = ev.start !== undefined ? ev.start : (ev.startDate !== undefined ? ev.startDate : (ev.start_date !== undefined ? ev.start_date : null));
      const endIso = ev.end !== undefined ? ev.end : (ev.endDate !== undefined ? ev.endDate : (ev.end_date !== undefined ? ev.end_date : null));
      return {
        id: String(ev.id || ''),
        title: String(ev.title || ev.text || 'Evento'),
        course: ev.course || null,
        start: startIso,
        startDate: startIso,
        end: endIso,
        endDate: endIso,
        category: String(ev.category || 'altro'),
        source: String(ev.source || 'unihub'),
        sourceId: ev.sourceId || ev.source_id || null,
        location: ev.location || null,
        description: ev.description || null,
        allDay: Boolean(ev.allDay),
        syncedWithGoogle: Boolean(ev.syncedWithGoogle || ev.syncToGoogle),
        recurrenceGroupId: ev.recurrenceGroupId || ev.recurrence_group_id || null
      };
    });

    const formattedTodos = payload.todos?.map((td: any) => ({
      id: String(td.id || ''),
      title: String(td.title || td.text || 'Attività'),
      category: String(td.category || 'altro'),
      dueDate: td.dueDate || td.due_date || null,
      priority: (td.priority === 'alta' || td.priority === 'media' || td.priority === 'bassa') ? td.priority : 'media',
      completed: Boolean(td.completed),
      course: td.course || null,
      description: td.description || null
    }));

    const formattedSnippets = payload.snippets?.map((sn: any) => ({
      id: String(sn.id || ''),
      title: String(sn.title || sn.label || 'Appunto'),
      text: String(sn.text || ''),
      category: String(sn.category || 'Appunti'),
      sourceUrl: sn.sourceUrl || sn.source_url || null,
      copiedAt: sn.copiedAt || sn.createdAt || new Date().toISOString()
    }));

    const formattedPomodoroTasks = payload.pomodoroTasks?.map((pt: any) => ({
      id: String(pt.id || ''),
      title: String(pt.title || 'Attività'),
      linkedTodoId: pt.linkedTodoId || pt.linked_todo_id || null,
      completedPomos: Math.max(0, Number(pt.completedPomos ?? pt.completed_pomos ?? 0)),
      targetPomos: Math.max(1, Number(pt.targetPomos ?? pt.target_pomos ?? 1)),
      completed: Boolean(pt.completed)
    }));

    const body: any = {
      preferences: payload.preferences,
      pomodoroSettings: payload.pomodoroSettings,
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
      snippets: formattedSnippets,
      pomodoroTasks: formattedPomodoroTasks
    };

    const res = await fetch(`${baseUrl}/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });

    if (res.status === 401) {
      await clearAuthToken();
      throw new Error('Sessione scaduta o non valida. Effettua nuovamente il login.');
    }

    if (!res.ok) {
      const err = await parseJsonResponse(res, 'Errore sync');
      throw new Error(err.message || err.error || 'Errore salvataggio sync');
    }
    const result = await parseJsonResponse(res, 'Errore sync');
    return result.data;
  } catch (err: any) {
    console.error('pushRemoteSync failed:', err);
    throw err;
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
