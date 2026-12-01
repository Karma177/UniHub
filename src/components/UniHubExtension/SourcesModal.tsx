import React, { useState, useEffect } from 'react';
import { CalendarSourceState, CalendarEvent } from '../../types';
import { connectGoogleCalendar, fetchGoogleCalendarEvents } from '../../utils/googleCalendar';
import { getAuthToken, getProfile, linkGoogleAccount, unlinkGoogleAccount } from '../../utils/apiClient';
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
  onImportGoogleEvents?: (events: CalendarEvent[]) => void;
  onDisconnectGoogle?: () => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
}

export const SourcesModal: React.FC<SourcesModalProps> = ({
  sources,
  setSources,
  onClose,
  onImportIcsEvents,
  onImportGoogleEvents,
  onDisconnectGoogle,
  geminiApiKey,
  setGeminiApiKey
}) => {
  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [tempApiKey, setTempApiKey] = useState(geminiApiKey);
  const [savedKeyToast, setSavedKeyToast] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isSyncingGcal, setIsSyncingGcal] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [gcalSuccessToast, setGcalSuccessToast] = useState<string | null>(null);

  // Controllo all'apertura: se l'utente loggato ha già collegato Google Calendar nel DB, ripristina subito stato e token
  useEffect(() => {
    if (sources.googleConnected && sources.googleAccessToken) return;
    let active = true;
    (async () => {
      try {
        const sessionToken = await getAuthToken();
        if (!sessionToken) return;
        const profile = await getProfile();
        const savedTokens = profile?.authTokens;
        if (active && savedTokens?.google_connected) {
          setSources(prev => ({
            ...prev,
            googleConnected: true,
            googleAccountEmail: savedTokens.google_account_email || prev.googleAccountEmail,
            googleAccessToken: savedTokens.google_access_token || prev.googleAccessToken
          }));
        }
      } catch {
        // ignore network errors on background hydration
      }
    })();
    return () => {
      active = false;
    };
  }, [sources.googleConnected, sources.googleAccessToken, setSources]);

  const toggleGoogle = async () => {
    if (sources.googleConnected) {
      unlinkGoogleAccount().catch(() => {});
      setSources(prev => ({
        ...prev,
        googleConnected: false,
        googleAccountEmail: undefined,
        googleAccessToken: undefined
      }));
      setGoogleError(null);
      if (onDisconnectGoogle) {
        onDisconnectGoogle();
      }
      return;
    }

    setIsConnectingGoogle(true);
    setGoogleError(null);
    try {
      // Prima di richiedere il login OAuth, controlla se l'utente loggato ha già un collegamento/token salvato nel DB
      const sessionToken = await getAuthToken();
      if (sessionToken) {
        const profile = await getProfile();
        const savedTokens = profile?.authTokens;
        if (savedTokens?.google_connected && (savedTokens.google_access_token || savedTokens.google_account_email)) {
          setSources(prev => ({
            ...prev,
            googleConnected: true,
            googleAccountEmail: savedTokens.google_account_email || prev.googleAccountEmail,
            googleAccessToken: savedTokens.google_access_token || prev.googleAccessToken
          }));

          if (savedTokens.google_access_token) {
            try {
              const events = await fetchGoogleCalendarEvents(savedTokens.google_access_token);
              if (onImportGoogleEvents && events.length > 0) {
                onImportGoogleEvents(events);
                setGcalSuccessToast(`Ripristinato collegamento Google (${savedTokens.google_account_email || 'account salvato'}) e sincronizzati ${events.length} eventi!`);
              } else {
                setGcalSuccessToast(`Account Google già collegato (${savedTokens.google_account_email || 'attivo'})!`);
              }
              setTimeout(() => setGcalSuccessToast(null), 4000);
              return;
            } catch {
              // Se il token salvato risulta scaduto, prosegui tentando il rinnovo silenzioso prima dell'OAuth interattivo
            }
          } else {
            setGcalSuccessToast(`Account Google già collegato (${savedTokens.google_account_email})!`);
            setTimeout(() => setGcalSuccessToast(null), 4000);
            return;
          }
        }
      }

      let auth;
      try {
        auth = await connectGoogleCalendar({ silent: true, loginHint: sources.googleAccountEmail });
      } catch {
        auth = await connectGoogleCalendar({ loginHint: sources.googleAccountEmail });
      }

      // Check preventivo prima di ammettere il collegamento: verifica che l'account Google non sia già collegato altrove
      if (sessionToken) {
        await linkGoogleAccount({ accessToken: auth.accessToken, email: auth.email });
      }

      setSources(prev => ({
        ...prev,
        googleConnected: true,
        googleAccountEmail: auth.email,
        googleAccessToken: auth.accessToken
      }));

      // Immediately fetch events from Google Calendar
      try {
        const events = await fetchGoogleCalendarEvents(auth.accessToken);
        if (onImportGoogleEvents && events.length > 0) {
          onImportGoogleEvents(events);
          setGcalSuccessToast(`Sincronizzati ${events.length} eventi dal tuo Google Calendar!`);
          setTimeout(() => setGcalSuccessToast(null), 4000);
        } else if (events.length === 0) {
          setGcalSuccessToast('Nessun evento futuro trovato nel tuo Google Calendar');
          setTimeout(() => setGcalSuccessToast(null), 4000);
        }
      } catch (fetchErr: any) {
        console.warn('[Google Calendar Sync] Impossibile recuperare eventi:', fetchErr);
      }
    } catch (err: any) {
      console.error('[Google OAuth Error]', err);
      setGoogleError(err.message || 'Impossibile completare l\'accesso a Google Calendar');
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleManualSyncGoogle = async () => {
    setIsSyncingGcal(true);
    setGoogleError(null);
    try {
      let tokenToUse = sources.googleAccessToken;
      if (!tokenToUse) {
        const sessionToken = await getAuthToken();
        if (sessionToken) {
          const profile = await getProfile();
          if (profile?.authTokens?.google_access_token) {
            tokenToUse = profile.authTokens.google_access_token;
            setSources(prev => ({
              ...prev,
              googleConnected: true,
              googleAccountEmail: profile.authTokens.google_account_email || prev.googleAccountEmail,
              googleAccessToken: tokenToUse
            }));
          }
        }
      }

      if (tokenToUse) {
        try {
          const events = await fetchGoogleCalendarEvents(tokenToUse);
          if (onImportGoogleEvents) {
            onImportGoogleEvents(events);
          }
          setGcalSuccessToast(`Sincronizzati ${events.length} eventi dal tuo Google Calendar!`);
          setTimeout(() => setGcalSuccessToast(null), 4000);
          return;
        } catch (syncErr: any) {
          const msg = String(syncErr?.message || '');
          if (!msg.includes('scaduta') && !msg.includes('401') && !msg.includes('Invalid Credentials')) {
            throw syncErr;
          }
        }
      }

      // Rinnovo silenzioso se possibile, altrimenti popup con login_hint
      let auth;
      try {
        auth = await connectGoogleCalendar({ silent: true, loginHint: sources.googleAccountEmail });
      } catch {
        auth = await connectGoogleCalendar({ loginHint: sources.googleAccountEmail });
      }

      const sessionToken = await getAuthToken();
      if (sessionToken) {
        await linkGoogleAccount({ accessToken: auth.accessToken, email: auth.email });
      }
      setSources(prev => ({
        ...prev,
        googleConnected: true,
        googleAccountEmail: auth.email,
        googleAccessToken: auth.accessToken
      }));

      const events = await fetchGoogleCalendarEvents(auth.accessToken);
      if (onImportGoogleEvents) {
        onImportGoogleEvents(events);
      }
      setGcalSuccessToast(`Sincronizzati ${events.length} eventi dal tuo Google Calendar!`);
      setTimeout(() => setGcalSuccessToast(null), 4000);
    } catch (err: any) {
      setGoogleError('Errore durante la sincronizzazione: ' + err.message);
    } finally {
      setIsSyncingGcal(false);
    }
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
    const cleaned = tempApiKey.trim();
    setGeminiApiKey(cleaned);
    setSavedKeyToast(true);
    setTimeout(() => setSavedKeyToast(false), 2000);
  };

  const handleClose = () => {
    // Assicura che qualsiasi chiave inserita nel campo venga salvata alla chiusura
    if (tempApiKey.trim() !== geminiApiKey) {
      setGeminiApiKey(tempApiKey.trim());
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full overflow-hidden border border-slate-300 font-sans flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="bg-slate-50 border-b border-slate-200 px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap gap-y-1">
            <Layers size={17} className="text-blue-600 shrink-0" />
            <h3 className="font-bold text-sm text-slate-900">Gestione Fonti Calendario & AI</h3>
            <span
              title="Aggiornamento automatico ogni 15 minuti"
              aria-label="Aggiornamento automatico ogni 15 minuti"
              className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full flex items-center gap-1 font-bold shrink-0 whitespace-nowrap"
            >
              <RefreshCw size={10} className="text-blue-600" aria-hidden="true" />
              <span>15m</span>
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-600 transition-colors shrink-0 p-1 rounded-lg hover:bg-slate-200/60"
            aria-label="Chiudi finestra"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-3.5 sm:p-5 space-y-4 sm:space-y-5 flex-1 min-h-0 overflow-y-auto text-xs">
          {/* Section 1: Google Calendar Connection */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shadow-2xs shrink-0">
                  <Calendar size={18} className="text-blue-600" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-slate-900">Google Calendar</h4>
                  <div className="text-xs text-slate-600">
                    Sincronizzazione in tempo reale degli eventi con Google Calendar
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleGoogle}
                disabled={isConnectingGoogle}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 shrink-0 w-full sm:w-auto ${
                  sources.googleConnected
                    ? 'bg-emerald-100 text-emerald-800 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 border border-emerald-300'
                    : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                }`}
                title={sources.googleConnected ? 'Clicca per disconnettere l\'account' : 'Accedi con Google OAuth per sincronizzare'}
              >
                {isConnectingGoogle ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" /> Connessione...
                  </>
                ) : sources.googleConnected ? (
                  <>
                    <Check size={13} /> Connesso (Disconnetti)
                  </>
                ) : (
                  'Collega Account Google'
                )}
              </button>
            </div>

            {googleError && (
              <div className="mt-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-start gap-2">
                <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                <div className="min-w-0 break-words">
                  <strong>Errore di autenticazione Google:</strong> {googleError}
                </div>
              </div>
            )}

            {sources.googleConnected && (
              <div className="mt-2 pt-2 border-t border-slate-200/80 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700">
                  <span className="flex items-center gap-1 font-mono min-w-0 break-all flex-wrap">
                    <ShieldCheck size={13} className="text-emerald-600 shrink-0" />
                    Account: <strong>{sources.googleAccountEmail}</strong>
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleManualSyncGoogle}
                      disabled={isSyncingGcal}
                      className="px-2.5 py-1 bg-white hover:bg-slate-100 text-blue-700 border border-blue-300 rounded font-semibold text-xs flex items-center gap-1 shadow-2xs transition-colors disabled:opacity-60"
                      title="Sincronizza ora gli eventi dal tuo Google Calendar"
                    >
                      <RefreshCw size={11} className={isSyncingGcal ? 'animate-spin' : ''} />
                      {isSyncingGcal ? 'Sincronizzazione...' : 'Sincronizza ora'}
                    </button>
                    <span className="text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Attivo
                    </span>
                  </div>
                </div>

                {gcalSuccessToast && (
                  <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5 flex items-center gap-1.5 font-medium">
                    <Check size={13} className="text-emerald-600 shrink-0" />
                    <span>{gcalSuccessToast}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Microsoft Teams iCal (.ics) Feeds */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
                  <span className="font-bold text-indigo-700 text-xs">ICS</span>
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-slate-900">Feed iCalendar (.ics) Teams</h4>
                  <div className="text-xs text-slate-600">
                    Importa orario delle lezioni ed esercitazioni sincronizzate da Microsoft Teams
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLoadDemoTeamsFeed}
                disabled={isLoadingFeed}
                className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold px-2.5 py-1 rounded-lg border border-indigo-200 flex items-center gap-1 transition-colors disabled:opacity-50 shrink-0 self-start sm:self-auto"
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
                    className="bg-white border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-800 truncate">{feed.name}</div>
                      <div className="text-xs font-mono text-slate-600 truncate">
                        {feed.url}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded font-mono font-medium whitespace-nowrap">
                        {feed.eventCount} eventi
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFeed(feed.id)}
                        className="text-slate-500 hover:text-rose-600 p-1 transition-colors"
                        title="Rimuovi feed"
                        aria-label="Rimuovi feed"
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
                  className="w-full min-w-0 bg-white border border-slate-300 rounded px-2.5 py-1 text-xs"
                />
                <input
                  type="url"
                  placeholder="https://.../calendar.ics"
                  value={newFeedUrl}
                  onChange={(e) => setNewFeedUrl(e.target.value)}
                  className="w-full min-w-0 bg-white border border-slate-300 rounded px-2.5 py-1 text-xs font-mono"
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

          {/* Section 3: Gemini AI Key Settings */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-blue-600" />
                <h4 className="font-bold text-slate-900">Configurazione Motore AI (Gemini)</h4>
              </div>
              <span className="text-xs text-slate-600 font-medium">Opzionale</span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              UniHub include di default un <strong>parser semantico universitario euristico</strong> super veloce. Se desideri usare direttamente Google Gemini AI, inserisci qui la tua chiave API (la chiave salvata qui ha priorità assoluta rispetto alle variabili d'ambiente):
            </p>

            <div className="flex items-center gap-2">
              <input
                type="password"
                placeholder="Incolla GEMINI_API_KEY..."
                value={tempApiKey}
                onChange={(e) => {
                  setTempApiKey(e.target.value);
                  setGeminiApiKey(e.target.value.trim());
                }}
                className="flex-1 min-w-0 bg-white border border-slate-300 rounded px-2.5 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleSaveApiKey}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-3 py-1 rounded text-xs transition-colors shrink-0"
              >
                Salva
              </button>
            </div>

            {geminiApiKey ? (
              <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                <Check size={12} className="text-emerald-600" /> Chiave configurata attiva ({geminiApiKey.slice(0, 6)}...{geminiApiKey.slice(-4)})
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 italic">
                Nessuna chiave personalizzata salvata nelle fonti (se assente, verrà usato il parser locale o la chiave di sistema).
              </div>
            )}

            {savedKeyToast && (
              <div className="text-xs text-blue-700 font-bold flex items-center gap-1 bg-blue-50 p-1.5 rounded border border-blue-200">
                <Check size={12} /> Chiave API salvata con successo nelle Fonti!
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-3.5 sm:px-5 py-3 text-right shrink-0">
          <button
            onClick={handleClose}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
          >
            Fatto
          </button>
        </div>
      </div>
    </div>
  );
};

