import React, { useState, useEffect, useRef } from 'react';
import { BrowserWindow, PortalTabId, BROWSER_TABS } from './components/BrowserChrome/BrowserWindow';
import { UniHubExtensionPanel } from './components/UniHubExtension/UniHubExtensionPanel';
import {
  CalendarEvent,
  UnifiedNotification,
  TodoItem,
  ClipboardSnippet,
  CalendarSourceState,
  AiScanResult
} from './types';
import { Sparkles, Check } from 'lucide-react';
import { fetchGoogleCalendarEvents, hydrateRuntimeGoogleClientId, runWithGoogleTokenRefresh } from './utils/googleCalendar';
import { updateLayoutModePreference, syncIcsFeed, getApiBaseUrl } from './utils/apiClient';
import { useAutoCloudSync } from './utils/useCloudSync';
import { filterAllowedNotifications, mergeNotifications, reconcileSyncedEvents } from './utils/syncNotifications';
import {
  DEFAULT_POMODORO_SETTINGS,
  type PomodoroSettings,
  type PomodoroTask
} from './utils/pomodoro';

export const MOBILE_BREAKPOINT_PX = 768;

export function isMobileViewport(width: number, isStandalone = false): boolean {
  return isStandalone || width < MOBILE_BREAKPOINT_PX;
}

export function detectMobileSidebarMode(): boolean {
  if (typeof window === 'undefined') return false;
  const isStandalone =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    Boolean((window.navigator as { standalone?: boolean } | undefined)?.standalone);
  return isMobileViewport(window.innerWidth, isStandalone);
}

export interface AppProps {
  initialIsMobile?: boolean;
}

export const App: React.FC<AppProps> = ({ initialIsMobile }) => {
  const [isMobileLayout, setIsMobileLayout] = useState<boolean>(() =>
    initialIsMobile !== undefined ? initialIsMobile : detectMobileSidebarMode()
  );

  useEffect(() => {
    if (initialIsMobile !== undefined) {
      setIsMobileLayout(initialIsMobile);
      return;
    }
    if (typeof window === 'undefined') return;

    const updateLayoutMode = () => {
      setIsMobileLayout(detectMobileSidebarMode());
    };

    updateLayoutMode();
    window.addEventListener('resize', updateLayoutMode);

    const mobileMq = typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)')
      : null;
    const standaloneMq = typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)')
      : null;

    mobileMq?.addEventListener?.('change', updateLayoutMode);
    standaloneMq?.addEventListener?.('change', updateLayoutMode);

    return () => {
      window.removeEventListener('resize', updateLayoutMode);
      mobileMq?.removeEventListener?.('change', updateLayoutMode);
      standaloneMq?.removeEventListener?.('change', updateLayoutMode);
    };
  }, [initialIsMobile]);
  // Browser simulator state
  const [activeTab, setActiveTab] = useState<PortalTabId>('moodle');
  const [customText, setCustomText] = useState<string>(`AVVISO DOCENTE:
Seconda Prova Intermedia di Basi di Dati e Sistemi Informativi
Data: 15 Dicembre 2026 dalle ore 14:00 alle 16:30
Aula: Aula C2 del Polo Fibonacci
Iscrizioni su Moodle entro il 10 Dicembre.`);

  // Extension state
  const [isExtensionOpen, setIsExtensionOpen] = useState<boolean>(true);
  const [extensionMode, setExtensionMode] = useState<'docked' | 'popup' | 'fullscreen'>('docked');

  // Persistence with localStorage (nessun dato fittizio di default alla prima installazione)
  const [events, setEvents] = useState<CalendarEvent[]>(() => {
    try {
      const saved = localStorage.getItem('unihub_events');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [notifications, setNotifications] = useState<UnifiedNotification[]>(() => {
    try {
      const saved = localStorage.getItem('unihub_notifications');
      const parsed = saved ? JSON.parse(saved) : [];
      return filterAllowedNotifications(parsed);
    } catch {
      return [];
    }
  });

  const [todos, setTodos] = useState<TodoItem[]>(() => {
    try {
      const saved = localStorage.getItem('unihub_todos');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [snippets, setSnippets] = useState<ClipboardSnippet[]>(() => {
    try {
      const saved = localStorage.getItem('unihub_snippets');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [sources, setSources] = useState<CalendarSourceState>(() => {
    try {
      const saved = localStorage.getItem('unihub_sources');
      return saved
        ? JSON.parse(saved)
        : {
            googleConnected: false,
            googleAccountEmail: undefined,
            icsFeeds: [],
            unipiAgendaMockConnected: false
          };
    } catch {
      return {
        googleConnected: false,
        googleAccountEmail: undefined,
        icsFeeds: [],
        unipiAgendaMockConnected: false
      };
    }
  });

  const [geminiApiKey, setGeminiApiKey] = useState<string>(() => {
    try {
      return typeof localStorage !== 'undefined' ? (localStorage.getItem('unihub_gemini_key') || '') : '';
    } catch {
      return '';
    }
  });

  const [pomodoroTasks, setPomodoroTasks] = useState<PomodoroTask[]>(() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('unihub_pomodoro_tasks') : null;
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [pomodoroSettings, setPomodoroSettings] = useState<PomodoroSettings>(() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('unihub_pomodoro_settings') : null;
      return saved ? { ...DEFAULT_POMODORO_SETTINGS, ...JSON.parse(saved) } : DEFAULT_POMODORO_SETTINGS;
    } catch {
      return DEFAULT_POMODORO_SETTINGS;
    }
  });

  // Scanner state
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<AiScanResult | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Auto-ripristino all'avvio e auto-salvataggio ad ogni modifica da loggato
  useAutoCloudSync({
    isLocalReady: true,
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
  });

  useEffect(() => {
    hydrateRuntimeGoogleClientId(getApiBaseUrl()).catch(() => {});
  }, []);

  // Sync state changes to localStorage
  useEffect(() => {
    localStorage.setItem('unihub_events', JSON.stringify(events));
  }, [events]);

  useEffect(() => {
    localStorage.setItem('unihub_notifications', JSON.stringify(notifications));
  }, [notifications]);

  useEffect(() => {
    localStorage.setItem('unihub_todos', JSON.stringify(todos));
  }, [todos]);

  useEffect(() => {
    localStorage.setItem('unihub_snippets', JSON.stringify(snippets));
  }, [snippets]);

  useEffect(() => {
    localStorage.setItem('unihub_sources', JSON.stringify(sources));
  }, [sources]);

  useEffect(() => {
    localStorage.setItem('unihub_pomodoro_tasks', JSON.stringify(pomodoroTasks));
  }, [pomodoroTasks]);

  useEffect(() => {
    localStorage.setItem('unihub_pomodoro_settings', JSON.stringify(pomodoroSettings));
  }, [pomodoroSettings]);

  useEffect(() => {
    localStorage.setItem('unihub_gemini_key', geminiApiKey);
  }, [geminiApiKey]);

  const latestEventsRef = useRef<CalendarEvent[]>(events);
  latestEventsRef.current = events;

  // Sincronizzazione automatica periodica in background (ogni 15 minuti)
  useEffect(() => {
    const SYNC_INTERVAL_MS = 15 * 60 * 1000; // 15 minuti

    const syncAllFeeds = async () => {
      console.log('[UniHub Auto-Sync] 🔄 Sincronizzazione automatica feed in background (intervallo 15 minuti)...');
      let workingEvents = latestEventsRef.current;

      // 1. Google Calendar sync se connesso (rinnova automaticamente il token in silenzio se scaduto)
      if (sources.googleConnected) {
        try {
          const gcalEvents = await runWithGoogleTokenRefresh({
            accessToken: sources.googleAccessToken,
            googleConnected: sources.googleConnected,
            loginHint: sources.googleAccountEmail,
            interactiveFallback: false,
            onTokenRefreshed: (auth) => {
              setSources(prev => ({
                ...prev,
                googleConnected: true,
                googleAccessToken: auth.accessToken,
                googleAccountEmail: auth.email || prev.googleAccountEmail
              }));
            },
            operation: (token) => fetchGoogleCalendarEvents(token)
          });
          if (gcalEvents && gcalEvents.length >= 0) {
            const res = reconcileSyncedEvents({
              prevEvents: workingEvents,
              incomingEvents: gcalEvents,
              portal: 'Google',
              sourceFilter: 'google'
            });
            workingEvents = res.nextEvents;
            latestEventsRef.current = workingEvents;
            setEvents(workingEvents);
            if (res.newNotifications.length > 0) {
              setNotifications(prev => mergeNotifications(prev, res.newNotifications));
            }
            console.log(`[UniHub Auto-Sync] ✅ Google Calendar: sincronizzati ${gcalEvents.length} eventi (+${res.addedCount}, ~${res.updatedCount})`);
          }
        } catch (err: any) {
          console.warn('[UniHub Auto-Sync] ⚠️ Errore sincronizzazione Google Calendar:', err.message);
        }
      }

      // 2. Feed iCal Teams
      if (sources.icsFeeds && sources.icsFeeds.length > 0) {
        for (const feed of sources.icsFeeds) {
          try {
            const data = await syncIcsFeed(feed);
            if (data.events && data.events.length > 0) {
              const res = reconcileSyncedEvents({
                prevEvents: workingEvents,
                incomingEvents: data.events,
                portal: 'Teams',
                sourceFilter: 'teams_ics',
                feedName: feed.name
              });
              workingEvents = res.nextEvents;
              latestEventsRef.current = workingEvents;
              setEvents(workingEvents);
              if (res.newNotifications.length > 0) {
                setNotifications(prev => mergeNotifications(prev, res.newNotifications));
              }
              console.log(`[UniHub Auto-Sync] ✅ Feed "${feed.name}": sincronizzati ${data.events.length} eventi (+${res.addedCount}, ~${res.updatedCount})`);
            }
          } catch (feedErr: any) {
            console.warn(`[UniHub Auto-Sync] ⚠️ Errore sincronizzazione feed "${feed.name}":`, feedErr.message);
          }
        }

        // Aggiorna timestamp di ultimo aggiornamento dei feed
        setSources(prev => ({
          ...prev,
          icsFeeds: prev.icsFeeds.map(f => ({
            ...f,
            lastUpdated: new Date().toISOString()
          }))
        }));
      }
    };

    // Sincronizzazione iniziale all'avvio dopo 1.5 secondi
    const initialTimer = setTimeout(() => {
      syncAllFeeds();
    }, 1500);

    // Timer periodico ogni 15 minuti
    const intervalId = setInterval(syncAllFeeds, SYNC_INTERVAL_MS);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalId);
    };
  }, [sources.googleConnected, sources.googleAccessToken, sources.icsFeeds.length]);

  // Toast handler
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 2800);
  };

  // Extract text from the active simulated tab
  const getActiveTabContentText = (): { text: string; title: string; url: string } => {
    const tabConf = BROWSER_TABS.find(t => t.id === activeTab) || BROWSER_TABS[0];
    let text = '';

    switch (activeTab) {
      case 'moodle':
        text = `AVVISO UFFICIALE DOCENTE:
Seconda Prova Intermedia (Compitino) di Basi di Dati e Sistemi Informativi
Si comunica a tutte le studentesse e gli studenti che la seconda prova in itinere si terrà il giorno 15 Dicembre 2026 dalle ore 14:00 alle ore 16:30 presso l'Aula C2 del Polo Fibonacci.
Iscrizione obbligatoria entro il 10 Dicembre su Moodle.`;
        break;
      case 'teams':
        text = `Ingegneria Informatica - Canale Generale
Prof. Riccardo Rossi:
Ricordo a tutti che la scadenza per la consegna del Checkpoint 1 VHDL di Reti Logiche è fissata per Venerdì 28 Novembre 2026 alle ore 23:59. Consegna su Moodle.`;
        break;
      case 'alice':
        text = `Portale Studenti Alice - Università di Pisa
Appello d'Esame: Reti Logiche — Primo Appello Invernale
Data esame: 12 Gennaio 2027 ore 09:00 presso Aula Magna Ingegneria.
Chiusura iscrizioni: 07 Gennaio 2027 ore 23:59.
Tasse: Seconda rata onnicomprensiva in scadenza il 28 Febbraio 2027.`;
        break;
      case 'agenda':
        text = `Agenda Didattica UniPi - Orario Lezioni
Corso di Laurea in Ingegneria Informatica.
Lunedì ore 09:00 - 11:00: Basi di Dati (Aula C2).
Mercoledì ore 14:00 - 16:30: Algoritmi e Strutture Dati (Aula C1).`;
        break;
      case 'custom':
        text = customText;
        break;
    }

    return { text, title: tabConf.title, url: tabConf.url };
  };

  // Perform AI scan
  const handleScanRequest = async () => {
    setIsScanning(true);
    const { text, title, url } = getActiveTabContentText();
    const userConfiguredKey = geminiApiKey?.trim();

    console.log('[UniHub AI Scan] 🚀 Avvio scansione pagina:', { title, url });
    console.log(
      '[UniHub AI Scan] 🔑 Chiave inviata al server:',
      userConfiguredKey
        ? `Configurata dall'utente nelle Fonti (prefisso: ${userConfiguredKey.slice(0, 6)}...${userConfiguredKey.slice(-4)})`
        : 'Nessuna chiave inserita nelle Fonti UI'
    );

    try {
      const response = await fetch(`${getApiBaseUrl()}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          pageTitle: title,
          pageUrl: url,
          apiKey: userConfiguredKey || undefined
        })
      });

      if (!response.ok) {
        const errorJson = await response.json().catch(() => ({}));
        console.error('[UniHub AI Scan] ❌ Errore HTTP dal backend:', response.status, errorJson);
        throw new Error(errorJson.message || errorJson.error || 'Errore durante la scansione della pagina');
      }

      const result: AiScanResult = await response.json();
      console.log('[UniHub AI Scan] ✅ Scansione completata con successo!', {
        motoreUsato: result.engineUsed,
        eventiEstratti: result.detectedEvents?.length || 0,
        riassunto: result.summary,
        eventi: result.detectedEvents
      });

      setScanResult(result);

      if (!isExtensionOpen) {
        setIsExtensionOpen(true);
      }
    } catch (err: any) {
      console.error('[UniHub AI Scan] ❌ Eccezione durante la scansione:', err);
      showToast('Errore durante la scansione: ' + (err.message || 'Errore di rete'));
    } finally {
      setIsScanning(false);
    }
  };

  const unreadCount = notifications.filter(
    n => n.portal !== 'Alice' && n.portal !== 'Valutami' && !n.isRead
  ).length;

  if (isMobileLayout) {
    return (
      <div
        data-layout-mode="mobile-sidebar"
        className="w-full h-[100dvh] min-h-[100dvh] flex flex-col bg-white text-slate-800 font-sans overflow-hidden select-none"
      >
        <main className="flex-1 w-full h-full min-w-0 min-h-0 flex flex-col overflow-hidden">
          <UniHubExtensionPanel
            events={events}
            setEvents={setEvents}
            notifications={notifications}
            setNotifications={setNotifications}
            todos={todos}
            setTodos={setTodos}
            snippets={snippets}
            setSnippets={setSnippets}
            sources={sources}
            setSources={setSources}
            isScanning={isScanning}
            onScanRequest={handleScanRequest}
            scanResult={scanResult}
            setScanResult={setScanResult}
            geminiApiKey={geminiApiKey}
            setGeminiApiKey={setGeminiApiKey}
            pomodoroTasks={pomodoroTasks}
            setPomodoroTasks={setPomodoroTasks}
            pomodoroSettings={pomodoroSettings}
            setPomodoroSettings={setPomodoroSettings}
            onToastMessage={showToast}
            onClosePanel={undefined}
            onTogglePopout={undefined}
          />
        </main>

        {toastMessage && (
          <div className="fixed bottom-4 left-4 right-4 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-2xl border border-slate-700 flex items-center gap-2 text-xs font-medium animate-in fade-in slide-in-from-bottom-2 duration-150">
            <Check size={14} className="text-emerald-400 shrink-0" />
            <span className="min-w-0 break-words">{toastMessage}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full h-[100dvh] flex flex-col bg-slate-900 text-slate-800 font-sans overflow-hidden select-none">
      {/* Top Application Bar */}
      <header className="h-10 bg-slate-950 text-white px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              U
            </div>
            <span className="font-bold text-sm tracking-tight">UniHub</span>
          </div>
          <span className="text-slate-600">|</span>
          <span className="text-xs text-slate-300 font-medium hidden sm:inline">
            Simulatore Browser Universitario & Estensione AI
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded text-[11px]">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Sistema Operativo</span>
          </div>

          <button
            onClick={() => setIsExtensionOpen(!isExtensionOpen)}
            className="text-xs bg-blue-600/80 hover:bg-blue-600 text-white px-2.5 py-1 rounded flex items-center gap-1.5 transition-colors"
          >
            <Sparkles size={13} />
            <span>{isExtensionOpen ? 'Chiudi Estensione' : 'Apri Estensione'}</span>
          </button>
        </div>
      </header>

      {/* Main split workspace */}
      <main className="flex-1 min-w-0 flex overflow-hidden p-2 gap-2 bg-slate-900">
        {/* Left: Desktop Simulated Browser */}
        <BrowserWindow
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          customText={customText}
          setCustomText={setCustomText}
          onScanRequest={handleScanRequest}
          isScanning={isScanning}
          isExtensionOpen={isExtensionOpen}
          toggleExtension={() => setIsExtensionOpen(!isExtensionOpen)}
          unreadCount={unreadCount}
          extensionMode={extensionMode}
          setExtensionMode={setExtensionMode}
        />

        {/* Right: UniHub Extension Docked Panel */}
        {isExtensionOpen && (
          <div className="h-full shrink-0 flex rounded-xl overflow-hidden border border-slate-300 animate-in slide-in-from-right-4 duration-200">
            <UniHubExtensionPanel
              events={events}
              setEvents={setEvents}
              notifications={notifications}
              setNotifications={setNotifications}
              todos={todos}
              setTodos={setTodos}
              snippets={snippets}
              setSnippets={setSnippets}
              sources={sources}
              setSources={setSources}
              isScanning={isScanning}
              onScanRequest={handleScanRequest}
              scanResult={scanResult}
              setScanResult={setScanResult}
              geminiApiKey={geminiApiKey}
              setGeminiApiKey={setGeminiApiKey}
              pomodoroTasks={pomodoroTasks}
              setPomodoroTasks={setPomodoroTasks}
              pomodoroSettings={pomodoroSettings}
              setPomodoroSettings={setPomodoroSettings}
              onToastMessage={showToast}
              onClosePanel={() => setIsExtensionOpen(false)}
              onTogglePopout={() => {
                updateLayoutModePreference('floating').catch(() => {});
                const w = 395;
                const h = 640;
                const left = window.screen.width - w - 20;
                const top = 60;
                window.open(
                  '/sidepanel.html?mode=popup',
                  'UniHubPopout',
                  `width=${w},height=${h},top=${top},left=${left},resizable=yes,scrollbars=no`
                );
                setIsExtensionOpen(false);
                showToast('Aperto in finestra fluttuante (la sidebar è stata chiusa)');
              }}
            />
          </div>
        )}
      </main>

      {/* Toast Notification Notification Pill */}
      {toastMessage && (
        <div className="fixed bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-2xl border border-slate-700 flex items-center gap-2 text-xs font-medium animate-in fade-in slide-in-from-bottom-2 duration-150">
          <Check size={14} className="text-emerald-400 shrink-0" />
          <span className="min-w-0 break-words">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
export default App;

