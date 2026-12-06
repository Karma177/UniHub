import { AuthSession, CalendarEvent, TodoItem, ClipboardSnippet, CalendarSourceState, UserPreferences } from '../types';
import { getStorageItem, setStorageItem, removeStorageItem } from './extensionStorage';
import {
  generateDek,
  generateRecoveryKey,
  generateSaltBase64,
  derivePasswordKek,
  deriveRecoveryKek,
  deriveRecoveryAuthProof,
  derivePrfKek,
  wrapDek,
  unwrapDek,
  encryptVaultPayload,
  decryptVaultPayload,
  saveSessionDek,
  loadSessionDek,
  clearSessionDek
} from './e2eeCrypto';
import { createWebAuthnPasskey, signWithWebAuthnPasskey } from './passkeyClient';
import { getBackendOrigin } from './backendConfig';

let activeE2eeDek: CryptoKey | null = null;

export async function setActiveE2eeDek(dek: CryptoKey | null): Promise<void> {
  activeE2eeDek = dek;
  if (dek) {
    await saveSessionDek(dek);
  } else {
    await clearSessionDek();
  }
}

export async function getActiveE2eeDek(): Promise<CryptoKey | null> {
  if (activeE2eeDek) return activeE2eeDek;
  const restored = await loadSessionDek();
  if (restored) activeE2eeDek = restored;
  return activeE2eeDek;
}

export async function clearActiveE2eeDek(): Promise<void> {
  activeE2eeDek = null;
  await clearSessionDek();
}

const TOKEN_KEY = 'unihub_auth_token';
const USER_KEY = 'unihub_auth_user';

export function getApiBaseUrl(): string {
  const backendApiUrl = `${getBackendOrigin()}/api`;
  if (typeof window !== 'undefined') {
    // Se siamo in un'estensione browser (chrome-extension:// o moz-extension://), chiamiamo l'IP configurato
    if (window.location.protocol.startsWith('chrome') || window.location.protocol.startsWith('moz')) {
      return backendApiUrl;
    }
    // Se siamo sulla Web App servita da Vite (proxy /api) o dal server stesso, usiamo il relativo /api
    return '/api';
  }
  return backendApiUrl;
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
  await clearActiveE2eeDek();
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
    const remote = await parseJsonResponse(res, 'Errore sync');

    if (remote?.e2ee?.enabled) {
      const dek = await getActiveE2eeDek();
      if (!dek) {
        return { ...remote, e2eeLocked: true };
      }
      if (remote.e2ee.encryptedVault) {
        try {
          const decrypted = await decryptVaultPayload<any>(remote.e2ee.encryptedVault, dek);
          return {
            ...remote,
            e2eeLocked: false,
            events: decrypted.events ?? [],
            todos: decrypted.todos ?? [],
            snippets: decrypted.snippets ?? [],
            pomodoroTasks: decrypted.pomodoroTasks ?? [],
            pomodoroSettings: decrypted.pomodoroSettings ?? null,
            preferences: {
              ...(remote.preferences || {}),
              gemini_api_key: decrypted.gemini_api_key ?? null
            },
            authTokens: decrypted.authTokens ?? null
          };
        } catch {
          return { ...remote, e2eeLocked: true };
        }
      }
      return { ...remote, e2eeLocked: false };
    }

    return remote;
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
        googleEventId: ev.googleEventId || null,
        syncToGoogle: Boolean(ev.syncToGoogle || ev.syncedWithGoogle),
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

    const dek = await getActiveE2eeDek();
    const formattedAuthTokens = payload.authTokens ? {
      google_connected: payload.authTokens.googleConnected ? 1 : 0,
      google_account_email: payload.authTokens.googleAccountEmail || null,
      google_access_token: payload.authTokens.googleAccessToken || null,
      teams_connected: payload.authTokens.icsFeeds?.length ? 1 : 0,
      ics_feeds: payload.authTokens.icsFeeds || [],
      ics_feeds_json: JSON.stringify(payload.authTokens.icsFeeds || []),
      unipi_agenda_connected: payload.authTokens.unipiAgendaMockConnected ? 1 : 0
    } : undefined;

    let body: any;
    if (dek) {
      const vaultPayload = {
        events: formattedEvents || [],
        todos: formattedTodos || [],
        snippets: formattedSnippets || [],
        pomodoroTasks: formattedPomodoroTasks || [],
        pomodoroSettings: payload.pomodoroSettings ?? null,
        gemini_api_key: payload.preferences?.gemini_api_key ?? null,
        authTokens: formattedAuthTokens ?? null
      };
      const encryptedVault = await encryptVaultPayload(vaultPayload, dek);
      body = {
        preferences: payload.preferences?.layout_mode ? { layout_mode: payload.preferences.layout_mode } : undefined,
        encryptedVault
      };
    } else {
      body = {
        preferences: payload.preferences,
        pomodoroSettings: payload.pomodoroSettings,
        authTokens: formattedAuthTokens,
        events: formattedEvents,
        todos: formattedTodos,
        snippets: formattedSnippets,
        pomodoroTasks: formattedPomodoroTasks
      };
    }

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

export async function syncIcsFeed(feed: { id?: string; url: string }): Promise<{ events: CalendarEvent[]; count?: number }> {
  const baseUrl = getApiBaseUrl();
  const isMockDemo = feed.id === 'feed-demo-teams' || feed.url.includes('/api/mock/teams.ics');

  if (isMockDemo) {
    const mockRes = await fetch(`${baseUrl}/mock/teams.ics`);
    if (!mockRes.ok) {
      throw new Error('Errore nel caricamento del feed demo Teams');
    }
    const rawIcs = await mockRes.text();
    const parseRes = await fetch(`${baseUrl}/ical/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawIcs })
    });
    const data = await parseJsonResponse(parseRes, 'Impossibile analizzare il feed iCal');
    return { events: Array.isArray(data.events) ? data.events : [], count: data.count };
  }

  const parseRes = await fetch(`${baseUrl}/ical/parse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: feed.url })
  });
  const data = await parseJsonResponse(parseRes, 'Impossibile leggere il feed iCal specificato');
  return { events: Array.isArray(data.events) ? data.events : [], count: data.count };
}

// --- E2EE Zero-Knowledge & Passkey Client Flows ---

export async function getE2eeStatus(): Promise<any | null> {
  const token = await getAuthToken();
  if (!token) return null;
  const res = await fetch(`${getApiBaseUrl()}/e2ee/status`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) return null;
  const data = await parseJsonResponse(res, 'Errore stato E2EE');
  return data.e2ee || null;
}

export async function setupE2eeVault(params: {
  password?: string;
  initialPayload?: SyncPayload;
}): Promise<{ recoveryKey: string; e2ee: any }> {
  const token = await getAuthToken();
  if (!token) throw new Error('Devi essere autenticato per attivare la cifratura E2EE.');

  const kdfSalt = generateSaltBase64();
  const kdfIterations = 210000;
  const dek = await generateDek();
  const recoveryKey = generateRecoveryKey();

  const recoveryKek = await deriveRecoveryKek(recoveryKey, kdfSalt, kdfIterations);
  const wrappedDekRecovery = await wrapDek(dek, recoveryKek);
  const recoveryAuthProof = await deriveRecoveryAuthProof(recoveryKey, kdfSalt);

  let wrappedDekPassword: string | null = null;
  if (params.password) {
    const pwdKek = await derivePasswordKek(params.password, kdfSalt, kdfIterations);
    wrappedDekPassword = await wrapDek(dek, pwdKek);
  }

  let encryptedVault: string | undefined;
  if (params.initialPayload) {
    encryptedVault = await encryptVaultPayload(
      {
        events: params.initialPayload.events || [],
        todos: params.initialPayload.todos || [],
        snippets: params.initialPayload.snippets || [],
        pomodoroTasks: params.initialPayload.pomodoroTasks || [],
        pomodoroSettings: params.initialPayload.pomodoroSettings ?? null,
        gemini_api_key: params.initialPayload.preferences?.gemini_api_key ?? null,
        authTokens: params.initialPayload.authTokens ?? null
      },
      dek
    );
  }

  const res = await fetch(`${getApiBaseUrl()}/e2ee/setup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      kdfSalt,
      kdfIterations,
      wrappedDekPassword,
      wrappedDekRecovery,
      recoveryAuthProof,
      encryptedVault
    })
  });
  const data = await parseJsonResponse(res, 'Errore attivazione E2EE');
  await setActiveE2eeDek(dek);
  return { recoveryKey, e2ee: data.e2ee };
}

export async function unlockE2eeWithPassword(password: string, e2ee: any): Promise<boolean> {
  if (!e2ee?.enabled || !e2ee?.wrappedDekPassword || !e2ee?.kdfSalt) return false;
  const kek = await derivePasswordKek(password, e2ee.kdfSalt, e2ee.kdfIterations || 210000);
  const dek = await unwrapDek(e2ee.wrappedDekPassword, kek);
  await setActiveE2eeDek(dek);
  return true;
}

export async function unlockE2eeWithRecoveryKey(recoveryKey: string, e2ee: any): Promise<boolean> {
  if (!e2ee?.enabled || !e2ee?.wrappedDekRecovery || !e2ee?.kdfSalt) return false;
  const kek = await deriveRecoveryKek(recoveryKey, e2ee.kdfSalt, e2ee.kdfIterations || 210000);
  const dek = await unwrapDek(e2ee.wrappedDekRecovery, kek);
  await setActiveE2eeDek(dek);
  return true;
}

export async function recoverAccountWithRecoveryKey(params: {
  username: string;
  recoveryKey: string;
  newPassword: string;
}): Promise<AuthSession & { e2ee?: any }> {
  const baseUrl = getApiBaseUrl();
  const bundleRes = await fetch(`${baseUrl}/e2ee/recovery-bundle?username=${encodeURIComponent(params.username.trim())}`);
  const bundle = await parseJsonResponse(bundleRes, 'Impossibile recuperare i parametri E2EE');

  const recoveryKek = await deriveRecoveryKek(params.recoveryKey, bundle.kdfSalt, bundle.kdfIterations || 210000);
  let dek: CryptoKey;
  try {
    dek = await unwrapDek(bundle.wrappedDekRecovery, recoveryKek);
  } catch {
    throw new Error('Recovery Key non valida o errata.');
  }

  const recoveryAuthProof = await deriveRecoveryAuthProof(params.recoveryKey, bundle.kdfSalt);
  const newPwdKek = await derivePasswordKek(params.newPassword, bundle.kdfSalt, bundle.kdfIterations || 210000);
  const newWrappedDekPassword = await wrapDek(dek, newPwdKek);

  const recRes = await fetch(`${baseUrl}/e2ee/recover-with-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: params.username.trim(),
      recoveryAuthProof,
      newPassword: params.newPassword,
      newWrappedDekPassword
    })
  });
  const data = await parseJsonResponse(recRes, 'Recupero account fallito');
  await setAuthToken(data.token);
  await setStoredUser(data.user);
  await setActiveE2eeDek(dek);
  return data;
}

export async function registerPasskeyForAccount(label?: string): Promise<{ passkey: any; prfWrapped: boolean }> {
  const token = await getAuthToken();
  if (!token) throw new Error('Devi essere autenticato per registrare una Passkey.');
  const baseUrl = getApiBaseUrl();

  const optRes = await fetch(`${baseUrl}/passkey/register/options`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
  const opts = await parseJsonResponse(optRes, 'Impossibile avviare registrazione Passkey');

  const created = await createWebAuthnPasskey({
    challenge: opts.challenge,
    userId: opts.userId,
    username: opts.username
  }, baseUrl);

  let wrappedDekPasskey: string | null = null;
  const dek = await getActiveE2eeDek();
  const e2ee = await getE2eeStatus();
  if (dek && created.prfOutput && e2ee?.kdfSalt) {
    const prfKek = await derivePrfKek(created.prfOutput, e2ee.kdfSalt);
    wrappedDekPasskey = await wrapDek(dek, prfKek);
  }

  const verifyRes = await fetch(`${baseUrl}/passkey/register/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      challenge: opts.challenge,
      credentialId: created.credentialId,
      publicKeySpki: created.publicKeySpki,
      alg: created.alg,
      transports: created.transports,
      prfEnabled: Boolean(wrappedDekPasskey),
      wrappedDekPasskey,
      label: label || 'Passkey dispositivo'
    })
  });
  const data = await parseJsonResponse(verifyRes, 'Salvataggio Passkey fallito');
  return { passkey: data.passkey, prfWrapped: Boolean(wrappedDekPasskey) };
}

export async function loginWithPasskey(username?: string): Promise<AuthSession & { e2ee?: any; vaultUnlocked: boolean }> {
  const baseUrl = getApiBaseUrl();
  const optRes = await fetch(`${baseUrl}/auth/passkey/options`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username?.trim() || undefined })
  });
  const opts = await parseJsonResponse(optRes, 'Impossibile avviare login Passkey');

  const assertion = await signWithWebAuthnPasskey({
    challenge: opts.challenge,
    allowCredentialIds: opts.allowCredentialIds
  }, baseUrl);

  const verRes = await fetch(`${baseUrl}/auth/passkey/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challenge: opts.challenge,
      credentialId: assertion.credentialId,
      clientDataJSON: assertion.clientDataJSON,
      authenticatorData: assertion.authenticatorData,
      signature: assertion.signature
    })
  });
  const data = await parseJsonResponse(verRes, 'Verifica Passkey fallita');
  await setAuthToken(data.token);
  await setStoredUser(data.user);

  let vaultUnlocked = !data.e2ee?.enabled;
  if (data.e2ee?.enabled && assertion.prfOutput && data.passkey?.wrappedDekPasskey && data.e2ee?.kdfSalt) {
    try {
      const prfKek = await derivePrfKek(assertion.prfOutput, data.e2ee.kdfSalt);
      const dek = await unwrapDek(data.passkey.wrappedDekPasskey, prfKek);
      await setActiveE2eeDek(dek);
      vaultUnlocked = true;
    } catch {
      vaultUnlocked = false;
    }
  }

  return { ...data, vaultUnlocked };
}

export async function removePasskey(credentialId: string): Promise<void> {
  const token = await getAuthToken();
  if (!token) return;
  const res = await fetch(`${getApiBaseUrl()}/passkey/${encodeURIComponent(credentialId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  await parseJsonResponse(res, 'Impossibile rimuovere la Passkey');
}
