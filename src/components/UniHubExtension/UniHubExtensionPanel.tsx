import React, { useState, useEffect } from 'react';
import { UniHubHeader, ExtensionView } from './UniHubHeader';
import { UnifiedCalendarView } from './UnifiedCalendarView';
import { UnifiedNotificationsView } from './UnifiedNotificationsView';
import { TodoListView } from './TodoListView';
import { ClipboardView } from './ClipboardView';
import { SourcesModal } from './SourcesModal';
import { AuthModal, SyncedPayloadData } from './AuthModal';
import { WelcomeScreen } from './WelcomeScreen';
import { AiScanReviewModal } from './AiScanReviewModal';
import { syncEventToGoogleCalendar } from '../../utils/googleCalendar';
import { getAuthToken } from '../../utils/apiClient';
import { getStorageItem, setStorageItem, removeStorageItem } from '../../utils/extensionStorage';
import {
  CalendarEvent,
  UnifiedNotification,
  TodoItem,
  ClipboardSnippet,
  CalendarSourceState,
  AiScanResult
} from '../../types';

interface UniHubExtensionPanelProps {
  events: CalendarEvent[];
  setEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>;
  notifications: UnifiedNotification[];
  setNotifications: React.Dispatch<React.SetStateAction<UnifiedNotification[]>>;
  todos: TodoItem[];
  setTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
  snippets: ClipboardSnippet[];
  setSnippets: React.Dispatch<React.SetStateAction<ClipboardSnippet[]>>;
  sources: CalendarSourceState;
  setSources: React.Dispatch<React.SetStateAction<CalendarSourceState>>;
  isScanning: boolean;
  onScanRequest: () => void;
  onScanCancel?: () => void;
  scanResult: AiScanResult | null;
  setScanResult: (result: AiScanResult | null) => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
  onToastMessage: (msg: string, action?: { label: string; onClick: () => void }) => void;
  onClosePanel?: () => void;
  onTogglePopout?: () => void;
  isPopup?: boolean;
  initialShowWelcome?: boolean;
}

export const UniHubExtensionPanel: React.FC<UniHubExtensionPanelProps> = ({
  events,
  setEvents,
  notifications,
  setNotifications,
  todos,
  setTodos,
  snippets,
  setSnippets,
  sources,
  setSources,
  isScanning,
  onScanRequest,
  onScanCancel,
  scanResult,
  setScanResult,
  geminiApiKey,
  setGeminiApiKey,
  onToastMessage,
  onClosePanel,
  onTogglePopout,
  isPopup = false,
  initialShowWelcome
}) => {
  const [activeScreen, setActiveScreen] = useState<ExtensionView>('calendar');
  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showWelcome, setShowWelcome] = useState<boolean>(Boolean(initialShowWelcome));

  useEffect(() => {
    if (initialShowWelcome !== undefined) return;
    let active = true;
    (async () => {
      try {
        const [token, onboardingDone] = await Promise.all([
          getAuthToken(),
          getStorageItem<string>('unihub_onboarding_done', '')
        ]);
        if (!active) return;
        setIsLoggedIn(Boolean(token));
        if (token) {
          if (!onboardingDone) {
            await setStorageItem('unihub_onboarding_done', 'auth');
          }
          setShowWelcome(false);
        } else if (!onboardingDone) {
          setShowWelcome(true);
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, [initialShowWelcome]);

  const applySyncedData = (data: SyncedPayloadData, toastText: string = 'Dati sincronizzati con il database!') => {
    if (data.events) {
      setEvents(data.events);
      try { localStorage.setItem('unihub_events', JSON.stringify(data.events)); } catch {}
    }
    if (data.todos) {
      setTodos(data.todos);
      try { localStorage.setItem('unihub_todos', JSON.stringify(data.todos)); } catch {}
    }
    if (data.snippets) {
      setSnippets(data.snippets);
      try { localStorage.setItem('unihub_snippets', JSON.stringify(data.snippets)); } catch {}
    }
    if (data.preferences?.gemini_api_key !== undefined) {
      const keyVal = data.preferences.gemini_api_key || '';
      setGeminiApiKey(keyVal);
      try { localStorage.setItem('unihub_gemini_key', keyVal); } catch {}
    }
    if (data.authTokens) {
      setSources(prev => {
        const next: CalendarSourceState = {
          ...prev,
          googleConnected: Boolean(data.authTokens.google_connected),
          googleAccountEmail: data.authTokens.google_account_email || undefined,
          googleAccessToken: data.authTokens.google_access_token || undefined,
          unipiAgendaMockConnected: Boolean(data.authTokens.unipi_agenda_connected),
          icsFeeds: Array.isArray(data.authTokens.ics_feeds) ? data.authTokens.ics_feeds : prev.icsFeeds
        };
        try { localStorage.setItem('unihub_sources', JSON.stringify(next)); } catch {}
        return next;
      });
    }
    onToastMessage(toastText);
  };

  const handleLoggedOut = () => {
    setEvents([]);
    setTodos([]);
    setSnippets([]);
    setNotifications([]);
    setSources({
      googleConnected: false,
      googleAccountEmail: undefined,
      googleAccessToken: undefined,
      icsFeeds: [],
      unipiAgendaMockConnected: false
    });
    setGeminiApiKey('');
    setActiveScreen('calendar');
    setIsLoggedIn(false);
    setShowAuthModal(false);
    setShowWelcome(true);
    for (const key of [
      'unihub_events',
      'unihub_todos',
      'unihub_snippets',
      'unihub_notifications',
      'unihub_sources',
      'unihub_gemini_key',
      'unihub_onboarding_done'
    ]) {
      removeStorageItem(key).catch(() => {});
    }
    onToastMessage('Disconnesso. Dati locali azzerati.');
  };

  // Filter out any Alice or Valutami notifications
  const allowedNotifications = notifications.filter(
    n => n.portal !== 'Alice' && n.portal !== 'Valutami'
  );

  // Counts
  const unreadNotificationsCount = allowedNotifications.filter(n => !n.isRead).length;
  const pendingTodosCount = todos.filter(t => !t.completed).length;

  // Calendar handlers
  const handleAddEvent = (newEvent: CalendarEvent) => {
    setEvents(prev => [newEvent, ...prev]);
    onToastMessage(`Evento "${newEvent.title}" aggiunto al calendario UniHub.`);
  };

  const handleAddEvents = (newEvents: CalendarEvent[]) => {
    if (newEvents.length === 0) return;
    setEvents(prev => [...newEvents, ...prev]);
    onToastMessage(
      newEvents.length === 1
        ? `Evento "${newEvents[0].title}" aggiunto al calendario UniHub.`
        : `Aggiunti ${newEvents.length} eventi "${newEvents[0].title}" al calendario UniHub.`
    );
  };

  const handleUpdateEvent = (updatedEvent: CalendarEvent) => {
    setEvents(prev => prev.map(e => (e.id === updatedEvent.id ? updatedEvent : e)));
    onToastMessage(`Evento "${updatedEvent.title}" aggiornato.`);
  };

  const handleDeleteEvent = (id: string) => {
    setEvents(prev => prev.filter(e => e.id !== id));
    onToastMessage('Evento rimosso dal calendario.');
  };

  // Notification handlers
  const handleMarkNotificationRead = (id: string) => {
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    onToastMessage('Tutti gli avvisi segnati come letti.');
  };

  const handleCreateTodoFromNotification = (notif: UnifiedNotification) => {
    const newTodo: TodoItem = {
      id: 'todo-' + Math.random().toString(36).substring(2, 9),
      text: notif.suggestedAction?.payload?.text || notif.title,
      course: notif.course || notif.portal,
      priority: 'media',
      completed: false,
      createdAt: new Date().toISOString()
    };
    setTodos(prev => [newTodo, ...prev]);
    handleMarkNotificationRead(notif.id);
    onToastMessage(`Attività creata da avviso: "${newTodo.text}"`);
    setActiveScreen('todos');
  };

  const handleAddEventFromNotification = (notif: UnifiedNotification) => {
    if (notif.suggestedAction?.payload) {
      const p = notif.suggestedAction.payload;
      const newEvt: CalendarEvent = {
        id: 'evt-' + Math.random().toString(36).substring(2, 9),
        title: p.title || notif.title,
        course: p.course || notif.course,
        start: p.start || new Date().toISOString(),
        end: p.end || new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        location: p.location || 'Polo Universitario',
        category: p.category || 'prova_itinere',
        source: 'unihub'
      };
      handleAddEvent(newEvt);
      handleMarkNotificationRead(notif.id);
    }
  };

  // Todo handlers
  const handleToggleTodo = (id: string) => {
    setTodos(prev =>
      prev.map(t => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const handleAddTodo = (todo: TodoItem) => {
    setTodos(prev => [todo, ...prev]);
    onToastMessage('Nuova attività aggiunta alla To-Do list.');
  };

  const handleDeleteTodo = (id: string) => {
    setTodos(prev => prev.filter(t => t.id !== id));
    onToastMessage('Attività eliminata.');
  };

  const handleUpdateTodo = (updatedTodo: TodoItem) => {
    setTodos(prev => prev.map(t => (t.id === updatedTodo.id ? updatedTodo : t)));
    onToastMessage(`Attività "${updatedTodo.text}" aggiornata.`);
  };

  // Clipboard handlers
  const handleAddSnippet = (snip: ClipboardSnippet) => {
    setSnippets(prev => [snip, ...prev]);
    onToastMessage(`Appunto "${snip.label}" aggiunto alla Clipboard.`);
  };

  const handleDeleteSnippet = (id: string) => {
    setSnippets(prev => prev.filter(s => s.id !== id));
    onToastMessage('Appunto eliminato.');
  };

  // iCal import from sources
  const handleImportIcsEvents = (importedEvents: CalendarEvent[], feedName: string) => {
    setEvents(prev => {
      // filter out existing from same source or merge
      const existingIds = new Set(prev.map(e => e.id));
      const fresh = importedEvents.filter(e => !existingIds.has(e.id));
      return [...fresh, ...prev];
    });
    onToastMessage(`${importedEvents.length} lezioni sincronizzate da ${feedName}.`);
  };

  // Google Calendar import from real OAuth API
  const handleImportGoogleEvents = (newGoogleEvents: CalendarEvent[]) => {
    setEvents(prev => {
      const nonGoogle = prev.filter(e => e.source !== 'google');
      return [...newGoogleEvents, ...nonGoogle];
    });
    onToastMessage(`Sincronizzati ${newGoogleEvents.length} eventi dal tuo Google Calendar!`);
  };

  const handleDisconnectGoogle = () => {
    setEvents(prev => prev.filter(e => e.source !== 'google'));
    onToastMessage('Account Google scollegato ed eventi rimossi dal calendario.');
  };

  // AI Scan confirmation modal handler
  const handleConfirmAiEvents = async (
    eventsToAdd: Omit<CalendarEvent, 'id' | 'source'>[],
    syncToGoogle: boolean
  ) => {
    const createdList: CalendarEvent[] = eventsToAdd.map(e => ({
      ...e,
      id: 'ai-' + Math.random().toString(36).substring(2, 9),
      source: 'ai_scan',
      syncToGoogle
    }));

    setEvents(prev => [...createdList, ...prev]);

    if (syncToGoogle) {
      if (sources.googleAccessToken) {
        try {
          for (const ev of createdList) {
            await syncEventToGoogleCalendar(ev, sources.googleAccessToken);
          }
          onToastMessage(
            `Aggiunti ${createdList.length} eventi a UniHub e sincronizzati sul tuo Google Calendar reale!`
          );
        } catch (err: any) {
          console.error('[Google Calendar Sync Error]', err);
          onToastMessage(
            `Aggiunti ${createdList.length} eventi al calendario UniHub (Errore Google: ${err.message})`
          );
        }
      } else {
        try {
          await fetch('/api/google/sync-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: createdList[0],
              userEmail: sources.googleAccountEmail || 'studente.unipi@gmail.com'
            })
          });
          onToastMessage(`Aggiunti ${createdList.length} eventi a UniHub e Google Calendar!`);
        } catch {
          onToastMessage(`Aggiunti ${createdList.length} eventi al calendario UniHub.`);
        }
      }
    }

    const handleUndo = () => {
      const addedIds = new Set(createdList.map(e => e.id));
      setEvents(prev => prev.filter(e => !addedIds.has(e.id)));
      onToastMessage('Aggiunta annullata');
    };

    const count = createdList.length;
    const msg = count === 1 ? `1 evento aggiunto` : `${count} eventi aggiunti`;
    onToastMessage(msg, { label: 'Annulla', onClick: handleUndo });

    setScanResult(null);
    setActiveScreen('calendar');
  };

  const handleImportSingleAiEvent = async (
    eventToAdd: Omit<CalendarEvent, 'id' | 'source'>,
    syncToGoogle: boolean
  ) => {
    const created: CalendarEvent = {
      ...eventToAdd,
      id: 'ai-' + Math.random().toString(36).substring(2, 9),
      source: 'ai_scan',
      syncToGoogle
    };

    setEvents(prev => [created, ...prev]);

    if (syncToGoogle) {
      if (sources.googleAccessToken) {
        try {
          await syncEventToGoogleCalendar(created, sources.googleAccessToken);
          onToastMessage(
            `"${created.title}" aggiunto a UniHub e sincronizzato con Google Calendar!`
          );
        } catch (err: any) {
          console.error('[Google Calendar Sync Error]', err);
          onToastMessage(
            `"${created.title}" aggiunto a UniHub (Errore Google: ${err.message})`
          );
        }
      } else {
        try {
          await fetch('/api/google/sync-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: created,
              userEmail: sources.googleAccountEmail || 'studente.unipi@gmail.com'
            })
          });
          onToastMessage(`"${created.title}" aggiunto a UniHub e Google Calendar!`);
        } catch {
          onToastMessage(`"${created.title}" aggiunto al calendario UniHub!`);
        }
      }
    } else {
      onToastMessage(`"${created.title}" aggiunto al calendario UniHub!`);
    }
  };

  if (showWelcome) {
    return (
      <WelcomeScreen
        events={events}
        todos={todos}
        snippets={snippets}
        sources={sources}
        geminiApiKey={geminiApiKey}
        onContinueAsGuest={() => {
          setStorageItem('unihub_onboarding_done', 'guest').catch(() => {});
          setShowWelcome(false);
        }}
        onAuthenticated={(_user, syncedData, message) => {
          setStorageItem('unihub_onboarding_done', 'auth').catch(() => {});
          setIsLoggedIn(true);
          if (syncedData) {
            applySyncedData(syncedData, message || 'Accesso effettuato e dati sincronizzati!');
          } else if (message) {
            onToastMessage(message);
          }
          setShowWelcome(false);
        }}
      />
    );
  }

  return (
    <aside aria-label="Pannello Estensione UniHub" className="w-full h-full flex flex-col bg-white overflow-hidden font-sans">
      {/* Extension Header */}
      <UniHubHeader
        activeScreen={activeScreen}
        setActiveScreen={setActiveScreen}
        onScanRequest={onScanRequest}
        isScanning={isScanning}
        sources={sources}
        onOpenSources={() => setShowSourcesModal(true)}
        unreadNotificationsCount={unreadNotificationsCount}
        pendingTodosCount={pendingTodosCount}
        snippetsCount={snippets.length}
        onTogglePopout={onTogglePopout}
        isPopup={isPopup}
        onOpenAuth={() => setShowAuthModal(true)}
        isLoggedIn={isLoggedIn}
      />

      {/* Main Screen Content Body */}
      <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3.5 space-y-4">
        {activeScreen === 'calendar' && (
          /* Calendar View - Independent from Notifications */
          <UnifiedCalendarView
            defaultDisplayMode="list"
            events={events}
            onAddEvent={handleAddEvent}
            onAddEvents={handleAddEvents}
            onDeleteEvent={handleDeleteEvent}
            onUpdateEvent={handleUpdateEvent}
            todos={todos}
            onUpdateTodo={handleUpdateTodo}
            onToggleTodo={handleToggleTodo}
            onDeleteTodo={handleDeleteTodo}
          />
        )}

        {activeScreen === 'notifications' && (
          /* Dedicated Notifications Stream */
          <UnifiedNotificationsView
            notifications={allowedNotifications}
            onMarkAsRead={handleMarkNotificationRead}
            onMarkAllAsRead={handleMarkAllNotificationsRead}
            onCreateTodoFromNotification={handleCreateTodoFromNotification}
            onAddEventFromNotification={handleAddEventFromNotification}
            onCopyExcerpt={(txt) => onToastMessage('Testo copiato negli appunti!')}
            onBackToCalendar={() => setActiveScreen('calendar')}
          />
        )}

        {activeScreen === 'todos' && (
          /* Dedicated To-Do List View */
          <TodoListView
            todos={todos}
            onToggleTodo={handleToggleTodo}
            onAddTodo={handleAddTodo}
            onDeleteTodo={handleDeleteTodo}
            onUpdateTodo={handleUpdateTodo}
          />
        )}

        {activeScreen === 'clipboard' && (
          /* Dedicated Clipboard View */
          <ClipboardView
            snippets={snippets}
            onAddSnippet={handleAddSnippet}
            onDeleteSnippet={handleDeleteSnippet}
            onCopySuccessToast={(txt) => onToastMessage('Copiato negli appunti!')}
          />
        )}
      </div>

      {/* Sources Management Modal */}
      {showSourcesModal && (
        <SourcesModal
          sources={sources}
          setSources={setSources}
          onClose={() => setShowSourcesModal(false)}
          onImportIcsEvents={handleImportIcsEvents}
          onImportGoogleEvents={handleImportGoogleEvents}
          onDisconnectGoogle={handleDisconnectGoogle}
          geminiApiKey={geminiApiKey}
          setGeminiApiKey={setGeminiApiKey}
        />
      )}

      {/* Auth & Sync Modal */}
      {showAuthModal && (
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          events={events}
          todos={todos}
          snippets={snippets}
          sources={sources}
          geminiApiKey={geminiApiKey}
          onAuthStatusChange={setIsLoggedIn}
          onDataSynced={(data) => applySyncedData(data)}
          onLoggedOut={handleLoggedOut}
        />
      )}

      {/* Scanning Page Loading Overlay */}
      {isScanning && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-xs w-full p-5 border border-slate-200 text-center space-y-3 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-center">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-slate-900">Sto leggendo la pagina…</h4>
              <p className="text-xs text-slate-500 mt-1">L'AI sta cercando date, appelli e prove nel testo.</p>
            </div>
            {onScanCancel && (
              <button
                type="button"
                onClick={onScanCancel}
                className="px-4 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Annulla
              </button>
            )}
          </div>
        </div>
      )}

      {/* AI Scan Review Modal */}
      {scanResult && (
        <AiScanReviewModal
          events={scanResult.detectedEvents}
          summary={scanResult.summary}
          engineUsed={scanResult.engineUsed}
          existingEvents={events}
          isGoogleConnected={sources.googleConnected}
          onConfirmEvents={handleConfirmAiEvents}
          onImportSingleEvent={handleImportSingleAiEvent}
          onClose={() => {
            setScanResult(null);
            setActiveScreen('calendar');
          }}
        />
      )}
    </aside>
  );
};
