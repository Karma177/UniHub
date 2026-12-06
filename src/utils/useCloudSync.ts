import { useEffect, useRef } from 'react';
import {
  CalendarEvent,
  TodoItem,
  ClipboardSnippet,
  CalendarSourceState
} from '../types';
import { PomodoroSettings, PomodoroTask } from './pomodoro';
import { getAuthToken, fetchRemoteSync, pushRemoteSync } from './apiClient';

export const CLOUD_SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5 minuti

interface UseAutoCloudSyncParams {
  isLocalReady: boolean;
  events: CalendarEvent[];
  todos: TodoItem[];
  snippets: ClipboardSnippet[];
  sources: CalendarSourceState;
  geminiApiKey: string;
  pomodoroTasks?: PomodoroTask[];
  pomodoroSettings?: PomodoroSettings;
  setEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>;
  setTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
  setSnippets: React.Dispatch<React.SetStateAction<ClipboardSnippet[]>>;
  setSources: React.Dispatch<React.SetStateAction<CalendarSourceState>>;
  setGeminiApiKey: React.Dispatch<React.SetStateAction<string>>;
  setPomodoroTasks?: React.Dispatch<React.SetStateAction<PomodoroTask[]>>;
  setPomodoroSettings?: React.Dispatch<React.SetStateAction<PomodoroSettings>>;
}

function buildSyncSignature(
  events: CalendarEvent[],
  todos: TodoItem[],
  snippets: ClipboardSnippet[],
  sources: CalendarSourceState,
  geminiApiKey: string,
  pomodoroTasks?: PomodoroTask[],
  pomodoroSettings?: PomodoroSettings
): string {
  return JSON.stringify({
    events,
    todos,
    snippets,
    pomodoroTasks: pomodoroTasks || [],
    pomodoroSettings: pomodoroSettings || null,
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
 * 2. Ad ogni aggiunta, modifica o eliminazione effettuata da loggato, salva lo snapshot aggiornato nel DB.
 * 3. Ogni 5 minuti esegue una sincronizzazione periodica (cron) con il DB per mantenere allineati tutti i dispositivi.
 */
export function useAutoCloudSync({
  isLocalReady,
  events,
  todos,
  snippets,
  sources,
  geminiApiKey,
  pomodoroTasks,
  pomodoroSettings,
  setEvents,
  setTodos,
  setSnippets,
  setSources,
  setGeminiApiKey,
  setPomodoroTasks,
  setPomodoroSettings
}: UseAutoCloudSyncParams): void {
  const initialRemoteDoneRef = useRef(false);
  const lastSyncedSignatureRef = useRef<string | null>(null);
  const latestStateRef = useRef({
    events,
    todos,
    snippets,
    sources,
    geminiApiKey,
    pomodoroTasks,
    pomodoroSettings
  });
  latestStateRef.current = {
    events,
    todos,
    snippets,
    sources,
    geminiApiKey,
    pomodoroTasks,
    pomodoroSettings
  };

  const applyRemoteSnapshot = (remote: any, active: boolean) => {
    if (!remote || !active || remote.e2eeLocked) return;
    const cur = latestStateRef.current;
    let nextEvents = cur.events;
    let nextTodos = cur.todos;
    let nextSnippets = cur.snippets;
    let nextKey = cur.geminiApiKey;
    let nextSources = cur.sources;
    let nextPomodoroTasks = cur.pomodoroTasks;
    let nextPomodoroSettings = cur.pomodoroSettings;

    if (Array.isArray(remote.events) && (remote.events.length > 0 || remote.syncedAt)) {
      if (remote.events.length > 0 || initialRemoteDoneRef.current) {
        nextEvents = remote.events;
        setEvents(remote.events);
      }
    }
    if (Array.isArray(remote.todos) && (remote.todos.length > 0 || initialRemoteDoneRef.current)) {
      nextTodos = remote.todos;
      setTodos(remote.todos);
    }
    if (Array.isArray(remote.snippets) && (remote.snippets.length > 0 || initialRemoteDoneRef.current)) {
      nextSnippets = remote.snippets;
      setSnippets(remote.snippets);
    }
    if (setPomodoroTasks && Array.isArray(remote.pomodoroTasks) && (remote.pomodoroTasks.length > 0 || initialRemoteDoneRef.current)) {
      nextPomodoroTasks = remote.pomodoroTasks;
      setPomodoroTasks(remote.pomodoroTasks);
    }
    if (setPomodoroSettings && remote.pomodoroSettings) {
      nextPomodoroSettings = { ...(cur.pomodoroSettings || {}), ...remote.pomodoroSettings };
      setPomodoroSettings(nextPomodoroSettings as PomodoroSettings);
    }
    if (remote.preferences && remote.preferences.gemini_api_key !== undefined) {
      if (remote.preferences.gemini_api_key || initialRemoteDoneRef.current) {
        nextKey = remote.preferences.gemini_api_key || '';
        setGeminiApiKey(nextKey);
      }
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
      nextKey,
      nextPomodoroTasks,
      nextPomodoroSettings
    );
  };

  // 1. Auto-ripristino all'avvio + cron periodico ogni 5 minuti
  useEffect(() => {
    if (!isLocalReady) return;
    let active = true;

    const runInitialPull = async () => {
      let lockedVault = false;
      try {
        const token = await getAuthToken();
        if (token) {
          const remote = await fetchRemoteSync();
          if (remote?.e2eeLocked) {
            lockedVault = true;
          } else if (remote && active) {
            applyRemoteSnapshot(remote, active);
          }
        }
      } catch (err) {
        console.warn('[UniHub Cloud Sync] Ripristino iniziale non riuscito:', err);
      } finally {
        if (active && !lockedVault) {
          initialRemoteDoneRef.current = true;
        }
      }
    };

    const runPeriodicSync = async () => {
      try {
        const token = await getAuthToken();
        if (!token || !active) return;

        const cur = latestStateRef.current;
        const currentSignature = buildSyncSignature(
          cur.events,
          cur.todos,
          cur.snippets,
          cur.sources,
          cur.geminiApiKey,
          cur.pomodoroTasks,
          cur.pomodoroSettings
        );

        // Se ci sono modifiche locali non ancora inviate, salva prima nel DB; altrimenti aggiorna dal DB
        if (lastSyncedSignatureRef.current !== null && lastSyncedSignatureRef.current !== currentSignature) {
          await pushRemoteSync({
            preferences: { gemini_api_key: cur.geminiApiKey || null },
            pomodoroSettings: cur.pomodoroSettings,
            authTokens: cur.sources,
            events: cur.events,
            todos: cur.todos,
            snippets: cur.snippets,
            pomodoroTasks: cur.pomodoroTasks
          });
          lastSyncedSignatureRef.current = currentSignature;
        } else {
          const remote = await fetchRemoteSync();
          if (remote && active) {
            applyRemoteSnapshot(remote, active);
          }
        }
      } catch (err) {
        console.warn('[UniHub Cloud Sync] Sincronizzazione periodica (5 min) non riuscita:', err);
      }
    };

    runInitialPull();
    const cronId = window.setInterval(runPeriodicSync, CLOUD_SYNC_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(cronId);
    };
  }, [isLocalReady]);

  // 2. Auto-salvataggio rapido ad ogni modifica mentre l'utente è loggato (+ flush su chiusura popup/scheda)
  useEffect(() => {
    if (!isLocalReady || !initialRemoteDoneRef.current) return;

    const currentSignature = buildSyncSignature(
      events,
      todos,
      snippets,
      sources,
      geminiApiKey,
      pomodoroTasks,
      pomodoroSettings
    );
    if (lastSyncedSignatureRef.current === currentSignature) return;

    let pushedThisEffect = false;
    const flushSync = async () => {
      if (pushedThisEffect) return;
      pushedThisEffect = true;
      try {
        const token = await getAuthToken();
        if (!token) return;

        await pushRemoteSync({
          preferences: {
            gemini_api_key: geminiApiKey || null
          },
          pomodoroSettings,
          authTokens: sources,
          events,
          todos,
          snippets,
          pomodoroTasks
        });
        lastSyncedSignatureRef.current = currentSignature;
      } catch (err) {
        pushedThisEffect = false;
        console.warn('[UniHub Cloud Sync] Auto-salvataggio in background non riuscito:', err);
      }
    };

    const timer = window.setTimeout(flushSync, 350);
    const handlePageHide = () => {
      if (!pushedThisEffect) {
        void flushSync();
      }
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isLocalReady, events, todos, snippets, sources, geminiApiKey, pomodoroTasks, pomodoroSettings]);
}
