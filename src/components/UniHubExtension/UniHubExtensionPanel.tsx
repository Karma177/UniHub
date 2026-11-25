import React, { useState } from 'react';
import { UniHubHeader, ExtensionView } from './UniHubHeader';
import { UnifiedCalendarView } from './UnifiedCalendarView';
import { UnifiedNotificationsView } from './UnifiedNotificationsView';
import { TodoListView } from './TodoListView';
import { ClipboardView } from './ClipboardView';
import { SourcesModal } from './SourcesModal';
import { AiScanReviewModal } from './AiScanReviewModal';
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
  scanResult: AiScanResult | null;
  setScanResult: (result: AiScanResult | null) => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
  onToastMessage: (msg: string) => void;
  onClosePanel?: () => void;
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
  scanResult,
  setScanResult,
  geminiApiKey,
  setGeminiApiKey,
  onToastMessage,
  onClosePanel
}) => {
  const [activeScreen, setActiveScreen] = useState<ExtensionView>('calendar');
  const [showSourcesModal, setShowSourcesModal] = useState(false);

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
    } else {
      onToastMessage(`Aggiunti ${createdList.length} eventi al calendario UniHub!`);
    }

    setScanResult(null);
    setActiveScreen('calendar');
  };

  return (
    <aside aria-label="Pannello Estensione UniHub" className="w-full md:w-[410px] xl:w-[450px] h-full flex flex-col bg-white border-l border-slate-300 shadow-xl overflow-hidden font-sans">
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
      />

      {/* Main Screen Content Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {activeScreen === 'calendar' && (
          /* Calendar View - Independent from Notifications */
          <UnifiedCalendarView
            events={events}
            onAddEvent={handleAddEvent}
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
          /* To-Do List & Clipboard View */
          <>
            <TodoListView
              todos={todos}
              onToggleTodo={handleToggleTodo}
              onAddTodo={handleAddTodo}
              onDeleteTodo={handleDeleteTodo}
            />

            <div className="border-t border-slate-200 my-4" />

            <ClipboardView
              snippets={snippets}
              onAddSnippet={handleAddSnippet}
              onDeleteSnippet={handleDeleteSnippet}
              onCopySuccessToast={(txt) => onToastMessage('Copiato negli appunti!')}
            />
          </>
        )}
      </div>

      {/* Sources Management Modal */}
      {showSourcesModal && (
        <SourcesModal
          sources={sources}
          setSources={setSources}
          onClose={() => setShowSourcesModal(false)}
          onImportIcsEvents={handleImportIcsEvents}
          geminiApiKey={geminiApiKey}
          setGeminiApiKey={setGeminiApiKey}
        />
      )}

      {/* AI Scan Review Modal */}
      {scanResult && (
        <AiScanReviewModal
          events={scanResult.detectedEvents}
          summary={scanResult.summary}
          engineUsed={scanResult.engineUsed}
          isGoogleConnected={sources.googleConnected}
          onConfirmEvents={handleConfirmAiEvents}
          onClose={() => setScanResult(null)}
        />
      )}
    </aside>
  );
};
