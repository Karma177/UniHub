import { CalendarEvent } from '../types';

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: any) => void;
            error_callback?: (error: any) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
          revoke?: (token: string, done: () => void) => void;
        };
      };
    };
  }
}

export function getGoogleClientId(): string {
  const envObj = (import.meta as any).env || {};
  return (envObj.VITE_GOOGLE_CLIENT_ID || '').trim();
}

export function isGoogleAuthAvailable(): boolean {
  return Boolean(getGoogleClientId());
}

/**
 * Ensures Google Identity Services (GIS) client script is loaded
 */
export async function ensureGisScriptLoaded(): Promise<void> {
  if (typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
    return;
  }

  // Extensions under Manifest V3 disallow external script elements via CSP 'script-src self'
  const isExtensionEnv = typeof window !== 'undefined' && (
    window.location.protocol === 'chrome-extension:' ||
    window.location.protocol === 'moz-extension:'
  );

  if (isExtensionEnv) {
    throw new Error(
      'Google Identity Services non può essere caricato via script remoto nelle estensioni Manifest V3. Utilizza i feed iCal universitari (.ics) per la sincronizzazione.'
    );
  }

  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      return reject(new Error('Document is not defined in SSR environment'));
    }

    const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Impossibile caricare Google Identity Services')));
      // In case it already loaded
      setTimeout(() => {
        if (window.google?.accounts?.oauth2) resolve();
      }, 500);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Impossibile caricare Google Identity Services'));
    document.head.appendChild(script);
  });
}

export interface GoogleAuthResult {
  accessToken: string;
  email: string;
  name?: string;
}

export function getExtensionOAuthRedirectUri(): string | null {
  const identityApi =
    typeof chrome !== 'undefined' && chrome.identity
      ? chrome.identity
      : typeof browser !== 'undefined' && (browser as any).identity
      ? (browser as any).identity
      : null;

  if (identityApi && typeof identityApi.getRedirectURL === 'function') {
    try {
      return identityApi.getRedirectURL();
    } catch {
      return null;
    }
  }
  return null;
}

export interface ConnectGoogleOptions {
  silent?: boolean;
  loginHint?: string;
}

/**
 * Trigger OAuth 2.0 popup:
 * - Native Manifest V3 flow via chrome.identity.launchWebAuthFlow (no external remote scripts)
 * - Web/localhost fallback via Google Identity Services
 */
export async function connectGoogleCalendar(options?: ConnectGoogleOptions): Promise<GoogleAuthResult> {
  const clientId = getGoogleClientId();
  if (!clientId) {
    throw new Error('Nessun Google Client ID configurato. Verifica il valore di VITE_GOOGLE_CLIENT_ID in .env');
  }

  const isExtensionEnv =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'chrome-extension:' ||
      window.location.protocol === 'moz-extension:');

  const identityApi =
    typeof chrome !== 'undefined' && chrome.identity
      ? chrome.identity
      : typeof browser !== 'undefined' && (browser as any).identity
      ? (browser as any).identity
      : null;

  // 1. Native Manifest V3 OAuth flow for extensions
  if (isExtensionEnv && identityApi && typeof identityApi.launchWebAuthFlow === 'function') {
    const redirectUri = identityApi.getRedirectURL();
    console.log('[Google OAuth Native MV3] Extension redirect URI:', redirectUri);

    const scope = encodeURIComponent('https://www.googleapis.com/auth/calendar.events email profile');
    const promptParam = options?.silent ? 'none' : 'consent';
    const hintParam = options?.loginHint ? `&login_hint=${encodeURIComponent(options.loginHint)}` : '';
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(
      clientId
    )}&response_type=token&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&prompt=${promptParam}${hintParam}`;

    const responseUrl = await new Promise<string>((resolve, reject) => {
      identityApi.launchWebAuthFlow(
        { url: authUrl, interactive: !options?.silent },
        (redirectUrl: string | undefined) => {
          if (typeof chrome !== 'undefined' && chrome.runtime?.lastError) {
            const err = chrome.runtime.lastError.message || 'Accesso annullato o non riuscito';
            return reject(new Error(`${err} (Redirect URI: ${redirectUri})`));
          }
          if (!redirectUrl) {
            return reject(new Error(`Nessun URL di ritorno ricevuto da Google (Redirect URI: ${redirectUri})`));
          }
          resolve(redirectUrl);
        }
      );
    });

    let accessToken: string | null = null;
    try {
      const urlObj = new URL(responseUrl);
      const hash = urlObj.hash ? urlObj.hash.substring(1) : '';
      const params = new URLSearchParams(hash || urlObj.search);
      accessToken = params.get('access_token');
      if (!accessToken) {
        const error = params.get('error') || 'Access token non trovato nel redirect';
        throw new Error(`Autorizzazione Google fallita: ${error}`);
      }
    } catch (e: any) {
      throw new Error(`Errore autorizzazione Google: ${e.message}`);
    }

    let email = 'account.google@gmail.com';
    let name = 'Utente Google';
    try {
      const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (userRes.ok) {
        const profile = await userRes.json();
        email = profile.email || email;
        name = profile.name || name;
      }
    } catch (profileErr) {
      console.warn('[Google OAuth Native MV3] Impossibile recuperare il profilo:', profileErr);
    }

    return {
      accessToken,
      email,
      name
    };
  }

  // 2. Localhost / standard browser fallback
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  console.log('[Google OAuth] Origine browser rilevata:', currentOrigin);

  await ensureGisScriptLoaded();

  if (!window.google?.accounts?.oauth2) {
    throw new Error('Google Identity Services SDK non disponibile');
  }

  return new Promise((resolve, reject) => {
    try {
      const client = window.google!.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/calendar.events email profile',
        callback: async (tokenResponse: any) => {
          if (tokenResponse.error) {
            console.error('[Google OAuth] Errore risposta:', tokenResponse);
            return reject(new Error(tokenResponse.error_description || tokenResponse.error));
          }

          const accessToken = tokenResponse.access_token;
          if (!accessToken) {
            return reject(new Error('Nessun access token ricevuto da Google'));
          }

          console.log('[Google OAuth] ✅ Access token ricevuto con successo!');

          // Retrieve user profile to display the real email
          try {
            const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${accessToken}` }
            });
            if (userRes.ok) {
              const profile = await userRes.json();
              console.log('[Google OAuth] 👤 Profilo collegato:', profile.email);
              resolve({
                accessToken,
                email: profile.email || 'utente@gmail.com',
                name: profile.name || 'Utente Google'
              });
              return;
            }
          } catch (profileErr) {
            console.warn('[Google OAuth] Impossibile recuperare il profilo utente, procedo con token:', profileErr);
          }

          resolve({
            accessToken,
            email: 'account.google@gmail.com'
          });
        },
        error_callback: (err: any) => {
          console.error('[Google OAuth] Errore nel client token:', err);
          reject(new Error(err.message || 'Accesso annullato o non consentito'));
        }
      });

      client.requestAccessToken({ prompt: options?.silent ? '' : 'consent' });
    } catch (err: any) {
      console.error('[Google OAuth] Eccezione inizializzazione:', err);
      reject(err);
    }
  });
}

/**
 * Creates an event in the user's primary Google Calendar
 */
export async function syncEventToGoogleCalendar(
  event: Omit<CalendarEvent, 'id' | 'source'>,
  accessToken: string
): Promise<{ success: boolean; googleEventId?: string; htmlLink?: string }> {
  if (!accessToken) {
    throw new Error('Access token mancante per Google Calendar');
  }

  const startTime = event.start ? new Date(event.start) : new Date();
  const endTime = event.end
    ? new Date(event.end)
    : new Date(startTime.getTime() + 2 * 60 * 60 * 1000); // 2 hours default

  const payload = {
    summary: event.title,
    description: [
      event.description || '',
      event.course ? `Corso/Insegnamento: ${event.course}` : '',
      `Categoria: ${event.category || 'Generale'}`,
      `[Sincronizzato automaticamente da UniHub]`
    ]
      .filter(Boolean)
      .join('\n\n'),
    location: event.location || undefined,
    start: {
      dateTime: startTime.toISOString()
    },
    end: {
      dateTime: endTime.toISOString()
    }
  };

  console.log('[Google Calendar API] 📅 Inserimento evento:', payload.summary);

  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    console.error('[Google Calendar API] ❌ Errore inserimento evento:', res.status, errorBody);
    throw new Error(errorBody.error?.message || `Errore Google Calendar (${res.status} ${res.statusText})`);
  }

  const data = await res.json();
  console.log('[Google Calendar API] ✅ Evento creato con successo! ID:', data.id, 'Link:', data.htmlLink);

  return {
    success: true,
    googleEventId: data.id,
    htmlLink: data.htmlLink
  };
}

/**
 * Fetches upcoming and recent events from the user's primary Google Calendar
 */
export async function fetchGoogleCalendarEvents(
  accessToken: string,
  timeMin?: Date
): Promise<CalendarEvent[]> {
  if (!accessToken) {
    console.warn('[Google Calendar API] Nessun access token per il recupero eventi');
    return [];
  }

  // Range predefinito: da 30 giorni fa a 90 giorni nel futuro
  const minDate = timeMin ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const timeMinIso = minDate.toISOString();

  console.log('[Google Calendar API] 📥 Recupero eventi a partire da:', timeMinIso);

  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
    timeMinIso
  )}&singleEvents=true&orderBy=startTime&maxResults=100`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    }
  });

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    console.error('[Google Calendar API] ❌ Errore lettura eventi:', res.status, errorBody);
    throw new Error(errorBody.error?.message || `Errore lettura Google Calendar (${res.status})`);
  }

  const data = await res.json();
  const rawItems: any[] = data.items || [];
  console.log(`[Google Calendar API] ✅ Ricevuti ${rawItems.length} eventi da Google Calendar!`);

  const mappedEvents: CalendarEvent[] = rawItems
    .filter((item: any) => item.status !== 'cancelled' && (item.start?.dateTime || item.start?.date))
    .map((item: any) => {
      let startIso = item.start.dateTime;
      if (!startIso && item.start.date) {
        // Evento di un'intera giornata: default ore 09:00 locali
        startIso = new Date(`${item.start.date}T09:00:00`).toISOString();
      }

      let endIso = item.end?.dateTime;
      if (!endIso && item.end?.date) {
        endIso = new Date(`${item.end.date}T18:00:00`).toISOString();
      }

      const summary = item.summary || 'Evento Google Calendar';
      const desc = item.description || '';

      // Inferenza categoria accademica dal testo
      let category: CalendarEvent['category'] = 'altro';
      const textToCheck = `${summary} ${desc}`.toLowerCase();
      if (/lezione|lesson|class|aula/i.test(textToCheck)) category = 'lezione';
      else if (/prova in itinere|compitino|intermedia|parziale/i.test(textToCheck)) category = 'prova_itinere';
      else if (/esame|appello|orale|scritto|exam/i.test(textToCheck)) category = 'esame';
      else if (/ricevimento|office hours/i.test(textToCheck)) category = 'ricevimento';
      else if (/tasse|scadenza|iscrizione|pagamento|deadline/i.test(textToCheck)) category = 'scadenza_admin';

      return {
        id: `gcal-${item.id}`,
        title: summary,
        course: 'Google Calendar',
        start: startIso,
        end: endIso,
        location: item.location || '',
        category,
        description: desc,
        source: 'google' as const
      };
    });

  return mappedEvents;
}
