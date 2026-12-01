import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Lock,
  Mail,
  LogIn,
  UserPlus,
  RefreshCw,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Database,
  Globe,
  Sliders,
  DownloadCloud,
  UploadCloud
} from 'lucide-react';
import {
  login,
  register,
  loginWithGoogle,
  logout,
  getProfile,
  pushRemoteSync,
  fetchRemoteSync,
  updateLayoutModePreference
} from '../../utils/apiClient';
import { CalendarEvent, TodoItem, ClipboardSnippet, CalendarSourceState } from '../../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  events: CalendarEvent[];
  todos: TodoItem[];
  snippets: ClipboardSnippet[];
  sources: CalendarSourceState;
  geminiApiKey: string;
  onAuthStatusChange?: (isLoggedIn: boolean) => void;
  onDataSynced?: (data: {
    events?: CalendarEvent[];
    todos?: TodoItem[];
    snippets?: ClipboardSnippet[];
    preferences?: any;
    authTokens?: any;
  }) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  events,
  todos,
  snippets,
  sources,
  geminiApiKey,
  onAuthStatusChange,
  onDataSynced
}) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');

  // Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'sidebar' | 'floating'>('sidebar');
  const [remoteCounts, setRemoteCounts] = useState<{ events: number; todos: number; snippets: number } | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadProfile();
    }
  }, [isOpen]);

  const updateCountsFromData = (data: any) => {
    if (!data) return;
    setRemoteCounts({
      events: Array.isArray(data.events) ? data.events.length : 0,
      todos: Array.isArray(data.todos) ? data.todos.length : 0,
      snippets: Array.isArray(data.snippets) ? data.snippets.length : 0
    });
  };

  const loadProfile = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const profile = await getProfile();
      if (profile && profile.user) {
        setCurrentUser(profile.user);
        onAuthStatusChange?.(true);
        if (profile.preferences?.layout_mode) {
          setLayoutMode(profile.preferences.layout_mode === 'floating' ? 'floating' : 'sidebar');
        }
        const remote = await fetchRemoteSync();
        if (remote) {
          updateCountsFromData(remote);
        }
      } else {
        setCurrentUser(null);
        setRemoteCounts(null);
        onAuthStatusChange?.(false);
      }
    } catch {
      setCurrentUser(null);
      setRemoteCounts(null);
      onAuthStatusChange?.(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      const res = await login(username, password);
      setCurrentUser(res.user);
      onAuthStatusChange?.(true);

      // 1. Controlla se l'utente ha già dati salvati nel database remoto
      const remoteSync = await fetchRemoteSync();
      const hasRemoteData = remoteSync && (
        (remoteSync.events && remoteSync.events.length > 0) ||
        (remoteSync.todos && remoteSync.todos.length > 0) ||
        (remoteSync.snippets && remoteSync.snippets.length > 0)
      );

      if (hasRemoteData) {
        updateCountsFromData(remoteSync);
        // Ripristina i dati del database nel client
        if (onDataSynced) {
          onDataSynced(remoteSync);
        }
        setSuccessMsg(`Accesso effettuato! Ripristinati ${remoteSync.events?.length || 0} eventi e ${remoteSync.todos?.length || 0} to-do dal database.`);
      } else {
        // Se il database è vuoto per questo utente, carica i dati locali
        const pushed = await pushRemoteSync({
          preferences: { layout_mode: layoutMode, gemini_api_key: geminiApiKey || null },
          authTokens: sources,
          events,
          todos,
          snippets
        });
        updateCountsFromData(pushed);
        setSuccessMsg(`Accesso effettuato! Dati locali sincronizzati con successo nel cloud.`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Credenziali non valide o errore server');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      const res = await register(username, password, email || undefined);
      setCurrentUser(res.user);
      onAuthStatusChange?.(true);
      
      // Inizializza il nuovo account con i dati locali attuali
      const pushed = await pushRemoteSync({
        preferences: { layout_mode: layoutMode, gemini_api_key: geminiApiKey || null },
        authTokens: sources,
        events,
        todos,
        snippets
      });
      updateCountsFromData(pushed);

      setSuccessMsg(`Account creato con successo! Benvenuto, ${res.user.username}!`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Errore durante la registrazione');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    try {
      const googleEmail = sources.googleAccountEmail || 'studente@unipi.it';
      const mockProfile = {
        sub: 'gsub_' + Math.abs(googleEmail.split('').reduce((a, b) => (a << 5) - a + b.charCodeAt(0), 0)),
        email: googleEmail,
        name: 'Studente UniPi'
      };

      const res = await loginWithGoogle({
        accessToken: sources.googleAccessToken,
        mockProfile
      });

      setCurrentUser(res.user);
      onAuthStatusChange?.(true);

      // Verifica dati remoti
      const remoteSync = await fetchRemoteSync();
      const hasRemoteData = remoteSync && (
        (remoteSync.events && remoteSync.events.length > 0) ||
        (remoteSync.todos && remoteSync.todos.length > 0) ||
        (remoteSync.snippets && remoteSync.snippets.length > 0)
      );

      if (hasRemoteData && onDataSynced) {
        updateCountsFromData(remoteSync);
        onDataSynced(remoteSync);
        setSuccessMsg(`Connesso via Google! Dati ripristinati dal cloud.`);
      } else {
        const pushed = await pushRemoteSync({
          preferences: { layout_mode: layoutMode, gemini_api_key: geminiApiKey || null },
          authTokens: sources,
          events,
          todos,
          snippets
        });
        updateCountsFromData(pushed);
        setSuccessMsg(`Connesso via Google come ${res.user.email || res.user.username}!`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Login con Google non riuscito');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsLoading(true);
    try {
      await logout();
      setCurrentUser(null);
      setRemoteCounts(null);
      onAuthStatusChange?.(false);
      setSuccessMsg('Disconnesso con successo.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Errore durante la disconnessione');
    } finally {
      setIsLoading(false);
    }
  };

  // Scarica dal Database e sovrascrivi localmente
  const handlePullFromDatabase = async () => {
    setIsSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const remoteData = await fetchRemoteSync();
      if (remoteData && onDataSynced) {
        updateCountsFromData(remoteData);
        onDataSynced(remoteData);
        setSuccessMsg(`Ripristinati ${remoteData.events?.length || 0} eventi e ${remoteData.todos?.length || 0} to-do dal database!`);
      } else {
        setErrorMsg('Sessione scaduta o nessun dato trovato nel database.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Errore durante il recupero dei dati');
    } finally {
      setIsSyncing(false);
    }
  };

  // Salva i dati locali attuali nel Database (incluse aggiunte, modifiche ed eliminazioni)
  const handlePushToDatabase = async () => {
    setIsSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const syncResult = await pushRemoteSync({
        preferences: {
          layout_mode: layoutMode,
          gemini_api_key: geminiApiKey || null
        },
        authTokens: sources,
        events,
        todos,
        snippets
      });

      if (!syncResult) {
        throw new Error('Risposta non valida dal server durante il salvataggio.');
      }

      updateCountsFromData(syncResult);
      if (onDataSynced) {
        onDataSynced(syncResult);
      }
      setSuccessMsg(
        `Salvati nel DB: ${syncResult.events?.length ?? 0} eventi, ${syncResult.todos?.length ?? 0} to-do, ${syncResult.snippets?.length ?? 0} appunti.`
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Errore di salvataggio nel database');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLayoutModeChange = async (mode: 'sidebar' | 'floating') => {
    setLayoutMode(mode);
    if (currentUser) {
      await updateLayoutModePreference(mode);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-modal="true"
        data-testid="auth-sync-modal"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-sm shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
                {currentUser ? 'Account & Sincronizzazione' : 'Accedi a UniHub'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Sincronizza eventi, to-do e appunti tra PC e Smartphone
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            aria-label="Chiudi finestra"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-sm">
          {errorMsg && (
            <div className="flex items-center gap-2 p-3 text-xs text-red-700 bg-red-50 dark:bg-red-950/40 dark:text-red-300 rounded-xl border border-red-200 dark:border-red-900/50">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="min-w-0 flex-1">{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 p-3 text-xs text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 rounded-xl border border-emerald-200 dark:border-emerald-900/50">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="min-w-0 flex-1">{successMsg}</span>
            </div>
          )}

          {currentUser ? (
            /* Vista Utente Autenticato */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0">
                    {(currentUser.username || currentUser.email || 'U')[0].toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {currentUser.username}
                    </div>
                    {currentUser.email && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {currentUser.email}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  disabled={isLoading}
                  className="px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors border border-red-200 dark:border-red-900/50 flex items-center gap-1.5 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Esci</span>
                </button>
              </div>

              {/* Preferenze di Sincronizzazione e Layout */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-blue-500" />
                  <span>Modalità predefinita sul tuo account:</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleLayoutModeChange('sidebar')}
                    className={`py-2 px-3 text-xs rounded-xl font-medium border text-center transition-all ${
                      layoutMode === 'sidebar'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Sidebar (Laterale)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLayoutModeChange('floating')}
                    className={`py-2 px-3 text-xs rounded-xl font-medium border text-center transition-all ${
                      layoutMode === 'floating'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Floating (Finestra)
                  </button>
                </div>
              </div>

              {/* Statistiche dati locali vs Database */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Su questo dispositivo (locali):</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{events.length}</div>
                    <div className="text-[11px] text-slate-500">Eventi</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{todos.length}</div>
                    <div className="text-[11px] text-slate-500">To-Do</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{snippets.length}</div>
                    <div className="text-[11px] text-slate-500">Appunti</div>
                  </div>
                </div>

                {remoteCounts && (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-1 font-medium">
                      <Database className="w-3 h-3 text-blue-500" />
                      Nel database:
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {remoteCounts.events} eventi · {remoteCounts.todos} to-do · {remoteCounts.snippets} appunti
                    </span>
                  </div>
                )}
                <div className="pt-1 flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                  <RefreshCw className="w-3 h-3 shrink-0" />
                  <span>Auto-sync attivo: le modifiche da loggato si salvano automaticamente nel DB.</span>
                </div>
              </div>

              {/* Azioni di Sincronizzazione: Ripristina o Salva */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePullFromDatabase}
                  disabled={isSyncing}
                  className="py-2.5 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  title="Scarica tutti i dati salvati nel database remoto"
                >
                  <DownloadCloud className={`w-4 h-4 text-blue-600 ${isSyncing ? 'animate-bounce' : ''}`} />
                  <span>Ripristina dal DB</span>
                </button>
                <button
                  type="button"
                  onClick={handlePushToDatabase}
                  disabled={isSyncing}
                  className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  title="Invia gli eventi e to-do attuali al database remoto"
                >
                  <UploadCloud className={`w-4 h-4 ${isSyncing ? 'animate-bounce' : ''}`} />
                  <span>Salva nel DB</span>
                </button>
              </div>
            </div>
          ) : (
            /* Vista Login / Registrazione */
            <div className="space-y-4">
              <div className="flex border-b border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTab('login')}
                  className={`flex-1 pb-2.5 text-xs font-semibold text-center transition-colors border-b-2 -mb-px ${
                    activeTab === 'login'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
                  }`}
                >
                  Accedi
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('register')}
                  className={`flex-1 pb-2.5 text-xs font-semibold text-center transition-colors border-b-2 -mb-px ${
                    activeTab === 'register'
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
                  }`}
                >
                  Registrati
                </button>
              </div>

              {/* Form Accedi o Registrati */}
              <form onSubmit={activeTab === 'login' ? handleLogin : handleRegister} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Nome Utente
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="es. mario"
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {activeTab === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Email (opzionale)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="m.rossi@studenti.unipi.it"
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Almeno 6 caratteri"
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  {activeTab === 'login' ? (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>{isLoading ? 'Accesso in corso...' : 'Accedi'}</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>{isLoading ? 'Creazione in corso...' : 'Crea Account'}</span>
                    </>
                  )}
                </button>
              </form>

              {/* Separatore */}
              <div className="relative my-3">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-2 bg-white dark:bg-slate-900 text-slate-400">oppure</span>
                </div>
              </div>

              {/* Accedi con Google */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoading}
                className="w-full py-2.5 px-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 font-medium rounded-xl text-xs flex items-center justify-center gap-2.5 transition-colors shadow-sm cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Accedi con Google</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
