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
import { fetchGoogleCalendarEvents } from './utils/googleCalendar';
import { getStorageItem, setStorageItem, getInitialStorageItem } from './utils/extensionStorage';
import { updateLayoutModePreference } from './utils/apiClient';
import { useAutoCloudSync } from './utils/useCloudSync';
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
          setNotifications(savedNotifs.filter((n: UnifiedNotification) => n.portal !== 'Alice' && n.portal !== 'Valutami'));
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

  // Periodic Auto-Sync every 15 minutes
  useEffect(() => {
    const SYNC_INTERVAL_MS = 15 * 60 * 1000;

    const syncAllFeeds = async () => {
      console.log('[UniHub Extension] 🔄 Auto-sync in background...');

      // 1. Google Calendar sync
      if (sources.googleConnected && sources.googleAccessToken) {
        try {
          const gcalEvents = await fetchGoogleCalendarEvents(sources.googleAccessToken);
          if (gcalEvents && gcalEvents.length >= 0) {
            setEvents(prev => {
              const nonGoogle = prev.filter(e => e.source !== 'google');
              return [...gcalEvents, ...nonGoogle];
            });
            console.log(`[UniHub Extension] ✅ Google Calendar sincronizzato: ${gcalEvents.length} eventi`);
          }
        } catch (err: any) {
          console.warn('[UniHub Extension] ⚠️ Errore Google Calendar:', err.message);
        }
      }

      // 2. iCal Feeds
      if (sources.icsFeeds && sources.icsFeeds.length > 0) {
        for (const feed of sources.icsFeeds) {
          try {
            const res = await fetch('http://localhost:3001/api/ical/parse', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: feed.url })
            });

            if (res.ok) {
              const data = await res.json();
              if (data.events && data.events.length > 0) {
                setEvents(prev => {
                  const existingIds = new Set(prev.map(e => e.id));
                  const fresh = data.events.filter((e: any) => !existingIds.has(e.id));
                  return [...fresh, ...prev];
                });
                console.log(`[UniHub Extension] ✅ Feed "${feed.name}" aggiornato: ${data.events.length} eventi`);
              }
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
      const res = await fetch('http://localhost:3001/api/scan', {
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

      // When the floating extension popup is closed, automatically request to reopen the sidebar
      // and reset action popup back to sidebar mode
      const handlePopupClose = () => {
        const extAPI: any = typeof browser !== 'undefined' ? browser : (typeof chrome !== 'undefined' ? chrome : null);
        try {
          extAPI?.action?.setPopup?.({ popup: '' });
        } catch {}
        try {
          extAPI?.browserAction?.setPopup?.({ popup: '' });
        } catch {}

        if (extAPI?.runtime?.sendMessage) {
          extAPI.runtime.sendMessage({ type: 'POPUP_CLOSED_REOPEN_SIDEBAR' }).catch(() => {});
        }
      };

      window.addEventListener('beforeunload', handlePopupClose);
      window.addEventListener('pagehide', handlePopupClose);
      return () => {
        window.removeEventListener('beforeunload', handlePopupClose);
        window.removeEventListener('pagehide', handlePopupClose);
      };
    } else {
      document.documentElement.classList.remove('extension-popup');
      document.body.classList.remove('extension-popup');
    }
  }, [isPopup]);

  const handleTogglePopout = async () => {
    const extAPI: any = typeof browser !== 'undefined' ? browser : (typeof chrome !== 'undefined' ? chrome : null);

    if (isPopup) {
      // Currently in extension popup: dock back to sidebar and close this popup!
      // 1. Reset toolbar action popup so clicks open sidebar
      try {
        extAPI?.action?.setPopup?.({ popup: '' });
      } catch {}
      try {
        extAPI?.browserAction?.setPopup?.({ popup: '' });
      } catch {}

      setStorageItem('unihub_launch_mode', 'sidebar');
      updateLayoutModePreference('sidebar').catch(() => {});

      // 2. Re-enable Chrome sidePanel behavior on action click
      if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === 'function') {
        try {
          await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
        } catch {}
      }

      // 3. Open sidebar/sidePanel directly while user gesture is active
      // Chrome sidePanel
      if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.open === 'function') {
        try {
          const currentWin = await chrome.windows?.getCurrent();
          if (currentWin?.id) {
            await chrome.sidePanel.open({ windowId: currentWin.id });
          }
        } catch (err) {
          console.warn('Could not open Chrome sidePanel with windowId, trying active tab:', err);
          try {
            const tabs: any = await new Promise(resolve => {
              if (chrome.tabs?.query) {
                chrome.tabs.query({ active: true, currentWindow: true }, resolve);
              } else {
                resolve([]);
              }
            });
            if (tabs && tabs[0]?.id) {
              await chrome.sidePanel.open({ tabId: tabs[0].id });
            }
          } catch (tabErr) {
            console.warn('Could not open Chrome sidePanel:', tabErr);
          }
        }
      }

      // Firefox sidebarAction
      if (extAPI?.sidebarAction?.open) {
        try {
          await extAPI.sidebarAction.open();
        } catch (err) {
          console.warn('Could not open Firefox sidebar directly:', err);
        }
      }

      // 4. Notify background script
      if (extAPI?.runtime?.sendMessage) {
        try {
          await extAPI.runtime.sendMessage({ type: 'DOCK_TO_SIDEBAR' });
        } catch {}
      }

      // 5. Close this popup bubble AFTER sidebar has been instructed to open
      window.close();
      return;
    }

    // Currently in sidebar: switch to extension toolbar popup!
    // 1. Set popup URL
    try {
      extAPI?.action?.setPopup?.({ popup: 'sidepanel.html?mode=popup' });
    } catch {}
    try {
      extAPI?.browserAction?.setPopup?.({ popup: 'sidepanel.html?mode=popup' });
    } catch {}

    setStorageItem('unihub_launch_mode', 'popup');
    updateLayoutModePreference('floating').catch(() => {});

    // 2. Open popup directly (user click gesture!)
    try {
      if (extAPI?.action?.openPopup) {
        extAPI.action.openPopup().catch(() => {});
      } else if (extAPI?.browserAction?.openPopup) {
        extAPI.browserAction.openPopup().catch(() => {});
      }
    } catch {}

    // 3. Notify background to also trigger openPopup if needed
    if (extAPI?.runtime?.sendMessage) {
      extAPI.runtime.sendMessage({ type: 'SWITCH_TO_POPUP' }).catch(() => {});
    }

    // 4. Automatically close the sidebar / side panel!
    // Firefox:
    if (extAPI?.sidebarAction?.close) {
      try {
        extAPI.sidebarAction.close();
      } catch (err) {
        console.warn('Could not auto-close sidebar in Firefox:', err);
      }
    }

    // Chrome:
    if (typeof chrome !== 'undefined' && chrome.sidePanel) {
      if (typeof (chrome.sidePanel as any).close === 'function') {
        try {
          chrome.windows?.getCurrent((win: any) => {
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
        // In Chrome < 141, window.close() inside the side panel view dismisses it
        window.close();
      }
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
