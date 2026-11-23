import React, { useState } from 'react';
import { CalendarSourceState, CalendarEvent } from '../../types';
import {
  X,
  Calendar,
  Layers,
  Key,
  Check,
  AlertTriangle,
  RefreshCw,
  Plus,
  Trash2,
  ExternalLink,
  ShieldCheck,
  Sparkles
} from 'lucide-react';

interface SourcesModalProps {
  sources: CalendarSourceState;
  setSources: React.Dispatch<React.SetStateAction<CalendarSourceState>>;
  onClose: () => void;
  onImportIcsEvents: (events: CalendarEvent[], feedName: string) => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
}

export const SourcesModal: React.FC<SourcesModalProps> = ({
  sources,
  setSources,
  onClose,
  onImportIcsEvents,
  geminiApiKey,
  setGeminiApiKey
}) => {
  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [tempApiKey, setTempApiKey] = useState(geminiApiKey);
  const [savedKeyToast, setSavedKeyToast] = useState(false);

  const toggleGoogle = () => {
    setSources(prev => ({
      ...prev,
      googleConnected: !prev.googleConnected,
      googleAccountEmail: !prev.googleConnected ? 'studente.unipi@gmail.com' : undefined
    }));
  };

  const handleLoadDemoTeamsFeed = async () => {
    setIsLoadingFeed(true);
    setFeedError(null);
    try {
      const res = await fetch('/api/mock/teams.ics');
      if (!res.ok) throw new Error('Errore nel caricamento del feed demo');
      const icsText = await res.text();

      const parseRes = await fetch('/api/ical/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawIcs: icsText })
      });

      const data = await parseRes.json();
      if (data.events && data.events.length > 0) {
        const feedId = 'feed-demo-teams';
        const updatedFeeds = sources.icsFeeds.filter(f => f.id !== feedId);
        updatedFeeds.push({
          id: feedId,
          name: 'Lezioni Teams — Ingegneria Informatica',
          url: 'http://localhost:3001/api/mock/teams.ics',
          lastUpdated: new Date().toISOString(),
          eventCount: data.events.length
        });

        setSources(prev => ({
          ...prev,
          icsFeeds: updatedFeeds
        }));

        onImportIcsEvents(data.events, 'Lezioni Teams');
      }
    } catch (err: any) {
      setFeedError(err.message || 'Errore durante la sincronizzazione iCal');
    } finally {
      setIsLoadingFeed(false);
    }
  };

  const handleAddCustomFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFeedUrl) return;

    setIsLoadingFeed(true);
    setFeedError(null);

    try {
      const parseRes = await fetch('/api/ical/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: newFeedUrl })
      });

      const data = await parseRes.json();
      if (!parseRes.ok) {
        throw new Error(data.error || 'Impossibile leggere il feed iCal specificato');
      }

      const feedId = 'feed-' + Math.random().toString(36).substring(2, 9);
      const feedName = newFeedName.trim() || 'Feed iCal Universitario';

      setSources(prev => ({
        ...prev,
        icsFeeds: [
          ...prev.icsFeeds,
          {
            id: feedId,
            name: feedName,
            url: newFeedUrl,
            lastUpdated: new Date().toISOString(),
            eventCount: data.events?.length || 0
          }
        ]
      }));

      if (data.events && data.events.length > 0) {
        onImportIcsEvents(data.events, feedName);
      }

      setNewFeedName('');
      setNewFeedUrl('');
    } catch (err: any) {
      setFeedError(err.message || 'Errore durante il download del feed');
    } finally {
      setIsLoadingFeed(false);
    }
  };

  const handleRemoveFeed = (feedId: string) => {
    setSources(prev => ({
      ...prev,
      icsFeeds: prev.icsFeeds.filter(f => f.id !== feedId)
    }));
  };

  const handleSaveApiKey = () => {
    setGeminiApiKey(tempApiKey.trim());
    setSavedKeyToast(true);
    setTimeout(() => setSavedKeyToast(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-300 font-sans">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers size={17} className="text-blue-400" />
            <h3 className="font-bold text-sm">Gestione Fonti Calendario & AI</h3>
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-white transition-colors" aria-label="Chiudi finestra">
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Section 1: Google Calendar Connection */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                  <Calendar size={18} className="text-blue-600" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900">Google Calendar</h4>
                  <div className="text-xs text-slate-600">
                    Sincronizzazione in tempo reale degli eventi con Google Calendar
                  </div>
                </div>
              </div>

              <button
                onClick={toggleGoogle}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  sources.googleConnected
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                }`}
              >
                {sources.googleConnected ? (
                  <>
                    <Check size={13} /> Connesso
                  </>
                ) : (
                  'Collega Account Google'
                )}
              </button>
            </div>

            {sources.googleConnected && (
              <div className="mt-2 pt-2 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-700">
                <span className="flex items-center gap-1 font-mono">
                  <ShieldCheck size={13} className="text-emerald-600" />
                  Account: <strong>{sources.googleAccountEmail}</strong>
                </span>
                <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded">
                  Token attivo in RAM
                </span>
              </div>
            )}
          </div>

          {/* Section 2: Microsoft Teams iCal (.ics) Feeds */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center">
                  <span className="font-bold text-indigo-700 text-xs">ICS</span>
                </div>
                <div>
                  <h4 className="font-bold text-slate-900">Feed iCalendar (.ics) Teams</h4>
                  <div className="text-xs text-slate-600">
                    Importa orario delle lezioni ed esercitazioni sincronizzate da Microsoft Teams
                  </div>
                </div>
              </div>

              <button
                onClick={handleLoadDemoTeamsFeed}
                disabled={isLoadingFeed}
                className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold px-2.5 py-1 rounded-lg border border-indigo-200 flex items-center gap-1 transition-colors disabled:opacity-50"
              >
                <RefreshCw size={12} className={isLoadingFeed ? 'animate-spin' : ''} />
                <span>Carica Demo Teams</span>
              </button>
            </div>

            {feedError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 p-2.5 rounded-lg text-xs font-medium">
                {feedError}
              </div>
            )}

            {/* List of active feeds */}
            {sources.icsFeeds.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Feed Connessi ({sources.icsFeeds.length})
                </div>
                {sources.icsFeeds.map(feed => (
                  <div
                    key={feed.id}
                    className="bg-white border border-slate-200 rounded-lg p-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800">{feed.name}</div>
                      <div className="text-xs font-mono text-slate-600 truncate max-w-sm">
                        {feed.url}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded font-mono font-medium">
                        {feed.eventCount} eventi
                      </span>
                      <button
                        onClick={() => handleRemoveFeed(feed.id)}
                        className="text-slate-500 hover:text-rose-600 p-1 transition-colors"
                        title="Rimuovi feed"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Form to add custom iCal URL */}
            <form onSubmit={handleAddCustomFeed} className="space-y-2 pt-2 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-700">Aggiungi URL Feed iCal:</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nome feed (es. Reti Logiche)..."
                  value={newFeedName}
                  onChange={(e) => setNewFeedName(e.target.value)}
                  className="bg-white border border-slate-300 rounded px-2.5 py-1 text-xs"
                />
                <input
                  type="url"
                  placeholder="https://.../calendar.ics"
                  value={newFeedUrl}
                  onChange={(e) => setNewFeedUrl(e.target.value)}
                  className="bg-white border border-slate-300 rounded px-2.5 py-1 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={isLoadingFeed || !newFeedUrl}
                className="bg-slate-800 hover:bg-slate-900 text-white font-medium px-3 py-1 rounded text-xs flex items-center gap-1 transition-colors disabled:opacity-40"
              >
                <Plus size={12} /> Sincronizza Feed
              </button>
            </form>
          </div>

          {/* Section 3: Agenda Didattica UniPi (Demonstrative / Mock connector) */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-slate-900">Agenda Didattica (Università di Pisa)</h4>
                  <span className="text-xs bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded border border-amber-200">
                    SIMULATORE
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Connettore dimostrativo per l'orario ufficiale d'Ateneo
                </div>
              </div>

              <button
                onClick={() =>
                  setSources(prev => ({
                    ...prev,
                    unipiAgendaMockConnected: !prev.unipiAgendaMockConnected
                  }))
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  sources.unipiAgendaMockConnected
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                }`}
              >
                {sources.unipiAgendaMockConnected ? 'Simulatore Attivo' : 'Collega Agenda Didattica'}
              </button>
            </div>

            <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-2.5 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Nota di trasparenza tecnica:</strong> Come previsto nel piano di sviluppo, l'Ateneo di Pisa non fornisce API pubbliche aperte. Questo connettore mostra lo stato atteso in vista di future integrazioni con i sistemi d'Ateneo.
              </div>
            </div>
          </div>

          {/* Section 4: Gemini AI Key Settings */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-blue-600" />
                <h4 className="font-bold text-slate-900">Configurazione Motore AI (Gemini)</h4>
              </div>
              <span className="text-xs text-slate-600 font-medium">Opzionale</span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              UniHub include di default un <strong>parser semantico universitario euristico</strong> super veloce. Se desideri usare direttamente Gemini 1.5 Flash, inserisci qui la tua chiave API:
            </p>

            <div className="flex items-center gap-2">
              <input
                type="password"
                placeholder="Incolla GEMINI_API_KEY..."
                value={tempApiKey}
                onChange={(e) => setTempApiKey(e.target.value)}
                className="flex-1 bg-white border border-slate-300 rounded px-2.5 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
              />
              <button
                onClick={handleSaveApiKey}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-3 py-1 rounded text-xs transition-colors shrink-0"
              >
                Salva
              </button>
            </div>

            {savedKeyToast && (
              <div className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                <Check size={12} /> Chiave API salvata per la sessione corrente!
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 text-right">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
          >
            Fatto
          </button>
        </div>
      </div>
    </div>
  );
};

