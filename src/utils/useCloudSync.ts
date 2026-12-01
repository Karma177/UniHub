import { useEffect, useRef } from 'react';
import {
  CalendarEvent,
  TodoItem,
  ClipboardSnippet,
  CalendarSourceState
} from '../types';
import { getAuthToken, fetchRemoteSync, pushRemoteSync } from './apiClient';

interface UseAutoCloudSyncParams {
  isLocalReady: boolean;
  events: CalendarEvent[];
  todos: TodoItem[];
  snippets: ClipboardSnippet[];
  sources: CalendarSourceState;
  geminiApiKey: string;
  setEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>;
  setTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
  setSnippets: React.Dispatch<React.SetStateAction<ClipboardSnippet[]>>;
  setSources: React.Dispatch<React.SetStateAction<CalendarSourceState>>;
  setGeminiApiKey: React.Dispatch<React.SetStateAction<string>>;
}

function buildSyncSignature(
  events: CalendarEvent[],
  todos: TodoItem[],
  snippets: ClipboardSnippet[],
  sources: CalendarSourceState,
  geminiApiKey: string
): string {
  return JSON.stringify({
    events,
    todos,
    snippets,
    geminiApiKey: geminiApiKey || null,
    sources: {
      googleConnected: Boolean(sources.googleConnected),
      googleAccountEmail: sources.googleAccountEmail || null,
      googleAccessToken: sources.googleAccessToken || null,
      unipiAgendaMockConnected: Boolean(sources.unipiAgendaMockConnected),
      icsFeeds: sources.icsFeeds || []
    }
  });
}

/**
 * Sincronizza automaticamente i dati utente con il database remoto quando è attiva una sessione:
 * 1. All'avvio (dopo il caricamento dello storage locale), ripristina gli eventuali dati dal DB.
 * 2. Ad ogni aggiunta, modifica o eliminazione effettuata da loggato, invia lo snapshot aggiornato al DB.
 */
export function useAutoCloudSync({
  isLocalReady,
  events,
  todos,
  snippets,
  sources,
  geminiApiKey,
  setEvents,
  setTodos,
  setSnippets,
  setSources,
  setGeminiApiKey
}: UseAutoCloudSyncParams): void {
  const initialRemoteDoneRef = useRef(false);
  const lastSyncedSignatureRef = useRef<string | null>(null);
  const latestStateRef = useRef({ events, todos, snippets, sources, geminiApiKey });
  latestStateRef.current = { events, todos, snippets, sources, geminiApiKey };

  // 1. Auto-ripristino all'avvio se autenticato
  useEffect(() => {
    if (!isLocalReady) return;
    let active = true;

    (async () => {
      try {
        const token = await getAuthToken();
        if (token) {
          const remote = await fetchRemoteSync();
          if (remote && active) {
            const cur = latestStateRef.current;
            let nextEvents = cur.events;
            let nextTodos = cur.todos;
            let nextSnippets = cur.snippets;
            let nextKey = cur.geminiApiKey;
            let nextSources = cur.sources;

            if (Array.isArray(remote.events) && remote.events.length > 0) {
              nextEvents = remote.events;
              setEvents(remote.events);
            }
            if (Array.isArray(remote.todos) && remote.todos.length > 0) {
              nextTodos = remote.todos;
              setTodos(remote.todos);
            }
            if (Array.isArray(remote.snippets) && remote.snippets.length > 0) {
              nextSnippets = remote.snippets;
              setSnippets(remote.snippets);
            }
            if (remote.preferences?.gemini_api_key) {
              nextKey = remote.preferences.gemini_api_key;
              setGeminiApiKey(remote.preferences.gemini_api_key);
            }
            if (remote.authTokens) {
              nextSources = {
                ...cur.sources,
                googleConnected: Boolean(remote.authTokens.google_connected),
                googleAccountEmail: remote.authTokens.google_account_email || undefined,
                googleAccessToken: remote.authTokens.google_access_token || undefined,
                unipiAgendaMockConnected: Boolean(remote.authTokens.unipi_agenda_connected),
                icsFeeds: Array.isArray(remote.authTokens.ics_feeds) ? remote.authTokens.ics_feeds : cur.sources.icsFeeds
              };
              setSources(nextSources);
            }

            lastSyncedSignatureRef.current = buildSyncSignature(
              nextEvents,
              nextTodos,
              nextSnippets,
              nextSources,
              nextKey
            );
          }
        }
      } catch (err) {
        console.warn('[UniHub Cloud Sync] Ripristino iniziale non riuscito:', err);
      } finally {
        if (active) {
          initialRemoteDoneRef.current = true;
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isLocalReady]);

  // 2. Auto-salvataggio debounced ad ogni modifica mentre l'utente è loggato
  useEffect(() => {
    if (!isLocalReady || !initialRemoteDoneRef.current) return;

    const currentSignature = buildSyncSignature(events, todos, snippets, sources, geminiApiKey);
    if (lastSyncedSignatureRef.current === currentSignature) return;

    const timer = window.setTimeout(async () => {
      try {
        const token = await getAuthToken();
        if (!token) return;

        await pushRemoteSync({
          preferences: {
            gemini_api_key: geminiApiKey || null
          },
          authTokens: sources,
          events,
          todos,
          snippets
        });
        lastSyncedSignatureRef.current = currentSignature;
      } catch (err) {
        console.warn('[UniHub Cloud Sync] Auto-salvataggio in background non riuscito:', err);
      }
    }, 900);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isLocalReady, events, todos, snippets, sources, geminiApiKey]);
}
