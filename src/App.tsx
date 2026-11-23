import React, { useState, useEffect } from 'react';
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
import {
  INITIAL_CALENDAR_EVENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_TODOS,
  INITIAL_CLIPBOARD
} from './data/mockData';
import { Sparkles, Check, Info, Shield, Layers } from 'lucide-react';

export const App: React.FC = () => {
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

  // Persistence with localStorage
  const [events, setEvents] = useState<CalendarEvent[]>(() => {
    try {
      const saved = localStorage.getItem('unihub_events');
      return saved ? JSON.parse(saved) : INITIAL_CALENDAR_EVENTS;
    } catch {
      return INITIAL_CALENDAR_EVENTS;
    }
  });

  const [notifications, setNotifications] = useState<UnifiedNotification[]>(() => {
    try {
      const saved = localStorage.getItem('unihub_notifications');
      const parsed = saved ? JSON.parse(saved) : INITIAL_NOTIFICATIONS;
      return parsed.filter((n: UnifiedNotification) => n.portal !== 'Alice' && n.portal !== 'Valutami');
    } catch {
      return INITIAL_NOTIFICATIONS;
    }
  });

  const [todos, setTodos] = useState<TodoItem[]>(() => {
    try {
      const saved = localStorage.getItem('unihub_todos');
      return saved ? JSON.parse(saved) : INITIAL_TODOS;
    } catch {
      return INITIAL_TODOS;
    }
  });

  const [snippets, setSnippets] = useState<ClipboardSnippet[]>(() => {
    try {
      const saved = localStorage.getItem('unihub_snippets');
      return saved ? JSON.parse(saved) : INITIAL_CLIPBOARD;
    } catch {
      return INITIAL_CLIPBOARD;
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
    return localStorage.getItem('unihub_gemini_key') || '';
  });

  // Scanner state
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<AiScanResult | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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
    localStorage.setItem('unihub_gemini_key', geminiApiKey);
  }, [geminiApiKey]);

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

    try {
      const response = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          pageTitle: title,
          pageUrl: url,
          apiKey: geminiApiKey || undefined
        })
      });

      if (!response.ok) {
        throw new Error('Errore durante la scansione della pagina');
      }

      const result: AiScanResult = await response.json();
      setScanResult(result);

      if (!isExtensionOpen) {
        setIsExtensionOpen(true);
      }
    } catch (err: any) {
      showToast('Errore durante la scansione: ' + (err.message || 'Errore di rete'));
    } finally {
      setIsScanning(false);
    }
  };

  const unreadCount = notifications.filter(
    n => n.portal !== 'Alice' && n.portal !== 'Valutami' && !n.isRead
  ).length;

  return (
    <div className="w-screen h-screen flex flex-col bg-slate-900 text-slate-800 font-sans overflow-hidden select-none">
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
      <main className="flex-1 flex overflow-hidden p-2 gap-2 bg-slate-900">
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
              onToastMessage={showToast}
              onClosePanel={() => setIsExtensionOpen(false)}
            />
          </div>
        )}
      </main>

      {/* Toast Notification Notification Pill */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-2xl border border-slate-700 flex items-center gap-2 text-xs font-medium animate-in fade-in slide-in-from-bottom-2 duration-150">
          <Check size={14} className="text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
export default App;

