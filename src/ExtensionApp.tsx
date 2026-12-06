import React, { useState, useEffect, useRef } from 'react';
import { UniHubExtensionPanel } from './components/UniHubExtension/UniHubExtensionPanel';
import {
  CalendarEvent,
  UnifiedNotification,
  TodoItem,
  ClipboardSnippet,
  CalendarSourceState,
  AiScanResult
} from './types';
import { fetchGoogleCalendarEvents, hydrateRuntimeGoogleClientId, runWithGoogleTokenRefresh } from './utils/googleCalendar';
import { getStorageItem, setStorageItem, getInitialStorageItem } from './utils/extensionStorage';
import { updateLayoutModePreference, syncIcsFeed, getApiBaseUrl } from './utils/apiClient';
import { useAutoCloudSync } from './utils/useCloudSync';
import { filterAllowedNotifications, mergeNotifications, reconcileSyncedEvents } from './utils/syncNotifications';
import {
  DEFAULT_POMODORO_SETTINGS,
  type PomodoroSettings,
  type PomodoroTask
} from './utils/pomodoro';

export const ExtensionApp: React.FC = () => {
  const isLoadedRef = useRef(false);
  const [isLocalReady, setIsLocalReady] = useState(false);

  // State with cross-browser extension storage + localStorage (nessun dato fittizio di default)
  const [events, setEvents] = useState<CalendarEvent[]>(() =>
    getInitialStorageItem('unihub_events', [])
  );
  const [notifications, setNotifications] = useState<UnifiedNotification[]>(() => {
    const initial = getInitialStorageItem('unihub_notifications', []);
    return initial.filter((n: UnifiedNotification) => n.portal !== 'Alice' && n.portal !== 'Valutami');
  });
  const [todos, setTodos] = useState<TodoItem[]>(() =>
    getInitialStorageItem('unihub_todos', [])
  );
  const [snippets, setSnippets] = useState<ClipboardSnippet[]>(() =>
    getInitialStorageItem('unihub_snippets', [])
  );
  const [sources, setSources] = useState<CalendarSourceState>(() =>
    getInitialStorageItem('unihub_sources', {
      googleConnected: false,
      googleAccountEmail: undefined,
      icsFeeds: [],
      unipiAgendaMockConnected: false
    })
  );
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() =>
    getInitialStorageItem('unihub_gemini_key', '')
  );
  const [pomodoroTasks, setPomodoroTasks] = useState<PomodoroTask[]>(() =>
    getInitialStorageItem('unihub_pomodoro_tasks', [])
  );
  const [pomodoroSettings, setPomodoroSettings] = useState<PomodoroSettings>(() => ({
    ...DEFAULT_POMODORO_SETTINGS,
    ...getInitialStorageItem('unihub_pomodoro_settings', DEFAULT_POMODORO_SETTINGS)
  }));

  // Scanner state
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<AiScanResult | null>(null);
  const [toast, setToast] = useState<{ message: string; action?: { label: string; onClick: () => void } } | null>(null);
  const scanAbortControllerRef = useRef<AbortController | null>(null);

  // Initial load from storage
  useEffect(() => {
    let isMounted = true;
    hydrateRuntimeGoogleClientId(getApiBaseUrl()).catch(() => {});
    (async () => {
      try {
        const [
          savedEvents,
          savedNotifs,
          savedTodos,
          savedSnippets,
          savedSources,
          savedKey,
          savedPomodoroTasks,
          savedPomodoroSettings
        ] = await Promise.all([
          getStorageItem('unihub_events', []),
          getStorageItem('unihub_notifications', []),
          getStorageItem('unihub_todos', []),
          getStorageItem('unihub_snippets', []),
          getStorageItem('unihub_sources', {
            googleConnected: false,
            googleAccountEmail: undefined,
            icsFeeds: [],
            unipiAgendaMockConnected: false
          }),
          getStorageItem('unihub_gemini_key', ''),
          getStorageItem('unihub_pomodoro_tasks', []),
          getStorageItem('unihub_pomodoro_settings', DEFAULT_POMODORO_SETTINGS)
        ]);

        if (!isMounted) return;

        if (savedEvents) setEvents(savedEvents);
        if (savedNotifs) {
          setNotifications(filterAllowedNotifications(savedNotifs));
        }
        if (savedTodos) setTodos(savedTodos);
        if (savedSnippets) setSnippets(savedSnippets);
        if (savedSources) setSources(savedSources);
        if (savedKey !== undefined) setGeminiApiKey(savedKey);
        if (savedPomodoroTasks) setPomodoroTasks(savedPomodoroTasks);
        if (savedPomodoroSettings) {
          setPomodoroSettings({ ...DEFAULT_POMODORO_SETTINGS, ...savedPomodoroSettings });
        }
      } catch (err) {
        console.warn('[UniHub Extension] Storage load error:', err);
      } finally {
        if (isMounted) {
          isLoadedRef.current = true;
          setIsLocalReady(true);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  // Auto-ripristino all'avvio e auto-salvataggio ad ogni modifica da loggato
  useAutoCloudSync({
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
  });

  // Save changes only when user interacts and storage has been loaded
  useEffect(() => {
    if (!isLoadedRef.current) return;
    setStorageItem('unihub_events', events);
  }, [events]);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    setStorageItem('unihub_notifications', notifications);
  }, [notifications]);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    setStorageItem('unihub_todos', todos);
  }, [todos]);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    setStorageItem('unihub_snippets', snippets);
  }, [snippets]);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    setStorageItem('unihub_sources', sources);
  }, [sources]);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    setStorageItem('unihub_gemini_key', geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    setStorageItem('unihub_pomodoro_tasks', pomodoroTasks);
  }, [pomodoroTasks]);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    setStorageItem('unihub_pomodoro_settings', pomodoroSettings);
  }, [pomodoroSettings]);

  const latestEventsRef = useRef<CalendarEvent[]>(events);
  latestEventsRef.current = events;

  // Periodic Auto-Sync every 15 minutes
  useEffect(() => {
    const SYNC_INTERVAL_MS = 15 * 60 * 1000;

    const syncAllFeeds = async () => {
      console.log('[UniHub Extension] 🔄 Auto-sync in background...');
      let workingEvents = latestEventsRef.current;

      // 1. Google Calendar sync (rinnova automaticamente il token in silenzio se scaduto dopo il riavvio del browser)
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
            console.log(`[UniHub Extension] ✅ Google Calendar sincronizzato: ${gcalEvents.length} eventi (+${res.addedCount}, ~${res.updatedCount})`);
          }
        } catch (err: any) {
          console.warn('[UniHub Extension] ⚠️ Errore Google Calendar:', err.message);
        }
      }

      // 2. iCal Feeds (Teams)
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
              console.log(`[UniHub Extension] ✅ Feed "${feed.name}" aggiornato: ${data.events.length} eventi (+${res.addedCount}, ~${res.updatedCount})`);
            }
          } catch (feedErr: any) {
            console.warn(`[UniHub Extension] ⚠️ Errore feed "${feed.name}":`, feedErr.message);
          }
        }

        setSources(prev => ({
          ...prev,
          icsFeeds: prev.icsFeeds.map(f => ({ ...f, lastUpdated: new Date().toISOString() }))
        }));
      }
    };

    const initialTimer = setTimeout(syncAllFeeds, 1500);
    const intervalId = setInterval(syncAllFeeds, SYNC_INTERVAL_MS);

    // Listen to background service worker alarms
    const handleRuntimeMessage = (message: any) => {
      if (message && message.type === 'BACKGROUND_SYNC_TRIGGER') {
        syncAllFeeds();
      }
    };

    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(handleRuntimeMessage);
    }

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalId);
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
        chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
      }
    };
  }, [sources.googleConnected, sources.googleAccessToken, sources.icsFeeds.length]);

  const showToast = (msg: string, action?: { label: string; onClick: () => void }) => {
    setToast({ message: msg, action });
    setTimeout(() => {
      setToast(prev => (prev?.message === msg ? null : prev));
    }, action ? 5000 : 2800);
  };

  const handleCancelScan = () => {
    if (scanAbortControllerRef.current) {
      scanAbortControllerRef.current.abort();
    }
    setIsScanning(false);
  };

  // Scan current browser tab via content script or scripting API
  const handleScanRequest = async () => {
    setIsScanning(true);
    scanAbortControllerRef.current = new AbortController();
    let pageText = '';
    let pageTitle = 'Pagina Web';
    let pageUrl = '';

    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const activeTab = tabs[0];
        if (activeTab?.id) {
          pageTitle = activeTab.title || 'Pagina Web';
          pageUrl = activeTab.url || '';

          // 1. Try sending message to injected content script
          try {
            const resp = await chrome.tabs.sendMessage(activeTab.id, { type: 'EXTRACT_PAGE_CONTENT' });
            if (resp && resp.pageText) {
              pageText = resp.pageText;
            }
          } catch {
            // 2. Fallback: inject dynamic script via chrome.scripting
            if (chrome.scripting) {
              const [res] = await chrome.scripting.executeScript({
                target: { tabId: activeTab.id },
                func: () => {
                  const sel = window.getSelection()?.toString().trim();
                  return sel && sel.length > 5 ? sel : document.body.innerText;
                }
              });
              if (res?.result) {
                pageText = res.result;
              }
            }
          }
        }
      } catch (err) {
        console.warn('[UniHub Extension] Errore estrazione tab attiva:', err);
      }
    }

    // Fallback demonstration text if tab is empty or restricted (e.g. chrome:// URL)
    if (!pageText.trim()) {
      pageText = `AVVISO UFFICIALE DOCENTE:
Seconda Prova Intermedia di Basi di Dati e Sistemi Informativi
La seconda prova in itinere si terrà il giorno 15 Dicembre 2026 dalle ore 14:00 alle ore 16:30 presso l'Aula C2 del Polo Fibonacci.
Iscrizioni aperte su Moodle entro il 10 Dicembre.`;
    }

    const userConfiguredKey = geminiApiKey?.trim();
    console.log('[UniHub Extension] 🚀 Scansione testo attivo:', { pageTitle, pageUrl, length: pageText.length });

    try {
      const res = await fetch(`${getApiBaseUrl()}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: scanAbortControllerRef.current?.signal,
        body: JSON.stringify({
          text: pageText,
          pageTitle,
          pageUrl,
          apiKey: userConfiguredKey || undefined
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Errore HTTP ${res.status}`);
      }

      const scanData: AiScanResult = await res.json();
      setScanResult(scanData);
      showToast('Scansione AI completata con successo!');
    } catch (err: any) {
      console.error('[UniHub Extension] Errore durante la scansione AI:', err);
      showToast(`Errore scansione AI: ${err.message || 'Verifica il server locale o la chiave API'}`);
    } finally {
      setIsScanning(false);
    }
  };

  const isPopup = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mode') === 'popup';

  useEffect(() => {
    if (isPopup) {
      document.documentElement.classList.add('extension-popup');
      document.body.classList.add('extension-popup');
    } else {
      document.documentElement.classList.remove('extension-popup');
      document.body.classList.remove('extension-popup');
    }
  }, [isPopup]);

  const handleTogglePopout = async () => {
    const extAPI: any = typeof browser !== 'undefined' ? browser : (typeof chrome !== 'undefined' ? chrome : null);

    if (isPopup) {
      // Currently in extension popup: dock back to sidebar and close this popup!
      // 1. Trigger sidebar/sidePanel open IMMEDIATELY while user click gesture is active (no prior awaits!)
      const openTasks: Promise<any>[] = [];

      // Firefox sidebarAction MUST be called synchronously in user input handler before any await
      if (extAPI?.sidebarAction?.open) {
        try {
          const p = extAPI.sidebarAction.open();
          if (p && typeof p.then === 'function') {
            openTasks.push(p.catch((err: any) => console.warn('Could not open Firefox sidebar:', err)));
          }
        } catch (err) {
          console.warn('Could not open Firefox sidebar directly:', err);
        }
      }

      // Chrome sidePanel MUST also be invoked directly off the user gesture without prior storage awaits
      if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.open === 'function') {
        const chromeOpenPromise = new Promise<void>((resolve) => {
          const tryOpenWindow = () => {
            if (!chrome.windows?.getLastFocused) {
              resolve();
              return;
            }
            chrome.windows.getLastFocused((win: any) => {
              if (win?.id) {
                (chrome.sidePanel as any)
                  .open({ windowId: win.id })
                  .catch(() => {})
                  .finally(resolve);
              } else {
                resolve();
              }
            });
          };

          if (chrome.tabs?.query) {
            chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs: any[]) => {
              const activeTab = tabs && tabs[0];
              if (activeTab?.id) {
                (chrome.sidePanel as any)
                  .open({ tabId: activeTab.id })
                  .then(() => resolve())
                  .catch(() => tryOpenWindow());
              } else {
                tryOpenWindow();
              }
            });
          } else {
            tryOpenWindow();
          }
        });
        openTasks.push(chromeOpenPromise);
      }

      // 2. Reset toolbar action popup & persist sidebar mode in parallel
      try {
        extAPI?.action?.setPopup?.({ popup: '' });
      } catch {}
      try {
        extAPI?.browserAction?.setPopup?.({ popup: '' });
      } catch {}
      if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === 'function') {
        openTasks.push(chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {}));
      }

      openTasks.push(setStorageItem('unihub_launch_mode', 'sidebar'));
      updateLayoutModePreference('sidebar').catch(() => {});

      if (extAPI?.runtime?.sendMessage) {
        openTasks.push(extAPI.runtime.sendMessage({ type: 'DOCK_TO_SIDEBAR' }).catch(() => {}));
      }

      // 3. Close this popup bubble only after storage, behavior & sidebar open settle
      await Promise.allSettled(openTasks);
      window.close();
      return;
    }

    // Currently in sidebar: switch to extension toolbar popup!
    // Run ALL gesture-sensitive & persistence dispatch calls SYNCHRONOUSLY before awaiting or closing the panel
    try {
      localStorage.setItem('unihub_launch_mode', JSON.stringify('popup'));
    } catch {}
    setStorageItem('unihub_launch_mode', 'popup').catch(() => {});
    updateLayoutModePreference('floating').catch(() => {});

    try {
      extAPI?.action?.setPopup?.({ popup: 'sidepanel.html?mode=popup' });
    } catch {}
    try {
      extAPI?.browserAction?.setPopup?.({ popup: 'sidepanel.html?mode=popup' });
    } catch {}
    if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === 'function') {
      chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
    }

    // Notify background script FIRST so service worker also persists mode & cleans up sidePanel
    if (extAPI?.runtime?.sendMessage) {
      try {
        extAPI.runtime.sendMessage({ type: 'SWITCH_TO_POPUP' }).catch(() => {});
      } catch {}
    }

    // Open toolbar popup directly while user click gesture is active
    try {
      if (extAPI?.action?.openPopup) {
        extAPI.action.openPopup().catch(() => {});
      } else if (extAPI?.browserAction?.openPopup) {
        extAPI.browserAction.openPopup().catch(() => {});
      }
    } catch {}

    // Automatically close the sidebar / side panel IMMEDIATELY inside the same user gesture!
    // Firefox: sidebarAction.close() MUST run synchronously before any await
    if (extAPI?.sidebarAction?.close) {
      try {
        const res = extAPI.sidebarAction.close();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch (err) {
        console.warn('Could not auto-close sidebar in Firefox:', err);
      }
    }

    // Chrome: try native sidePanel.close (Chrome 141+), always falling back to window.close()
    if (typeof chrome !== 'undefined' && chrome.sidePanel) {
      if (typeof (chrome.sidePanel as any).close === 'function' && chrome.windows?.getLastFocused) {
        try {
          chrome.windows.getLastFocused((win: any) => {
            if (win?.id) {
              (chrome.sidePanel as any).close({ windowId: win.id }).catch(() => {
                window.close();
              });
            } else {
              window.close();
            }
          });
        } catch {
          window.close();
        }
      } else {
        window.close();
      }
    } else if (typeof window !== 'undefined' && !extAPI?.sidebarAction?.close) {
      window.close();
    }
  };

  return (
    <div
      className={
        isPopup
          ? 'w-[385px] max-w-[385px] min-w-[385px] h-[590px] max-h-[590px] bg-slate-50 flex flex-col font-sans select-none antialiased overflow-hidden'
          : 'w-full h-screen bg-slate-50 flex flex-col font-sans select-none antialiased overflow-hidden'
      }
    >
      {/* Extension Panel */}
      <div className="flex-1 flex flex-col h-full overflow-hidden w-full">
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
          onScanCancel={handleCancelScan}
          scanResult={scanResult}
          setScanResult={setScanResult}
          geminiApiKey={geminiApiKey}
          setGeminiApiKey={setGeminiApiKey}
          pomodoroTasks={pomodoroTasks}
          setPomodoroTasks={setPomodoroTasks}
          pomodoroSettings={pomodoroSettings}
          setPomodoroSettings={setPomodoroSettings}
          onToastMessage={showToast}
          onTogglePopout={handleTogglePopout}
          isPopup={isPopup}
        />
      </div>

      {/* Toast Notification with Undo */}
      {toast && (
        <div className="fixed bottom-4 left-4 right-4 z-50 bg-slate-900/95 text-white px-3.5 py-2.5 rounded-xl shadow-lg border border-slate-700 text-xs font-semibold flex items-center justify-between animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span>{toast.message}</span>
          <div className="flex items-center gap-2 shrink-0 ml-2">
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  setToast(null);
                }}
                className="text-blue-300 hover:text-blue-100 underline text-xs font-bold cursor-pointer"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white text-xs cursor-pointer"
            >
              Chiudi
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
