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
  ShieldCheck,
  KeyRound,
  Fingerprint,
  Copy,
  Download,
  Trash2
} from 'lucide-react';
import {
  login,
  register,
  loginWithGoogle,
  logout,
  getProfile,
  pushRemoteSync,
  fetchRemoteSync,
  setupE2eeVault,
  unlockE2eeWithPassword,
  unlockE2eeWithRecoveryKey,
  recoverAccountWithRecoveryKey,
  registerPasskeyForAccount,
  loginWithPasskey,
  removePasskey,
  getE2eeStatus,
  getActiveE2eeDek
} from '../../utils/apiClient';
import { isPasskeySupported } from '../../utils/passkeyClient';
import { connectGoogleCalendar, isGoogleAuthAvailable } from '../../utils/googleCalendar';
import { setStorageItem, removeStorageItem } from '../../utils/extensionStorage';
import { CalendarEvent, TodoItem, ClipboardSnippet, CalendarSourceState } from '../../types';
import { PomodoroSettings, PomodoroTask } from '../../utils/pomodoro';

export interface SyncedPayloadData {
  events?: CalendarEvent[];
  todos?: TodoItem[];
  snippets?: ClipboardSnippet[];
  pomodoroTasks?: PomodoroTask[];
  pomodoroSettings?: PomodoroSettings | null;
  preferences?: any;
  authTokens?: any;
  e2ee?: any;
}

export interface AuthCredentialsFormProps {
  events: CalendarEvent[];
  todos: TodoItem[];
  snippets: ClipboardSnippet[];
  pomodoroTasks?: PomodoroTask[];
  pomodoroSettings?: PomodoroSettings;
  sources: CalendarSourceState;
  geminiApiKey: string;
  onAuthenticated: (user: any, syncedData?: SyncedPayloadData, message?: string) => void;
  onError?: (msg: string) => void;
}

/**
 * Form condiviso (Accedi / Registrati / Accedi con Google) coerente con il tema chiaro di UniHub.
 * Riutilizzato sia in AuthModal che nella WelcomeScreen di prima installazione.
 */
export const AuthCredentialsForm: React.FC<AuthCredentialsFormProps> = ({
  events,
  todos,
  snippets,
  pomodoroTasks,
  pomodoroSettings,
  sources,
  geminiApiKey,
  onAuthenticated,
  onError
}) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register' | 'recover'>('login');
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [pendingRecoverySetup, setPendingRecoverySetup] = useState<{
    recoveryKey: string;
    user: any;
    syncedData?: SyncedPayloadData;
    message?: string;
    copied?: boolean;
    passkeyAdded?: boolean;
  } | null>(null);
  const [pendingVaultUnlock, setPendingVaultUnlock] = useState<{
    user: any;
    e2ee: any;
  } | null>(null);
  const [unlockRecoveryInput, setUnlockRecoveryInput] = useState('');

  const reportError = (msg: string) => {
    setLocalError(msg);
    onError?.(msg);
  };

  const syncOrRestoreAfterAuth = async (
    user: any,
    mergedSources: CalendarSourceState,
    accessToken?: string,
    defaultMsg?: string
  ) => {
    await setStorageItem('unihub_onboarding_done', 'auth');
    const remoteSync = await fetchRemoteSync();
    const hasRemoteAuthOrFeeds = Boolean(
      remoteSync?.authTokens?.google_connected ||
      (Array.isArray(remoteSync?.authTokens?.ics_feeds) && remoteSync.authTokens.ics_feeds.length > 0) ||
      remoteSync?.preferences?.gemini_api_key
    );
    const hasRemoteData = remoteSync && (
      (remoteSync.events && remoteSync.events.length > 0) ||
      (remoteSync.todos && remoteSync.todos.length > 0) ||
      (remoteSync.snippets && remoteSync.snippets.length > 0) ||
      (remoteSync.pomodoroTasks && remoteSync.pomodoroTasks.length > 0) ||
      Boolean(remoteSync.pomodoroSettings) ||
      hasRemoteAuthOrFeeds
    );

    if (hasRemoteData) {
      const payload: SyncedPayloadData = {
        ...remoteSync,
        authTokens: accessToken
          ? {
              ...(remoteSync.authTokens || {}),
              google_connected: 1,
              google_account_email: mergedSources.googleAccountEmail,
              google_access_token: accessToken
            }
          : remoteSync.authTokens
      };
      onAuthenticated(
        user,
        payload,
        defaultMsg ||
          `Accesso effettuato! Ripristinati ${remoteSync.events?.length || 0} eventi e ${remoteSync.todos?.length || 0} to-do dal database.`
      );
      return;
    }

    const pushed = await pushRemoteSync({
      preferences: { gemini_api_key: geminiApiKey || null },
      pomodoroSettings,
      authTokens: mergedSources,
      events,
      todos,
      snippets,
      pomodoroTasks
    });
    onAuthenticated(
      user,
      pushed || { authTokens: pushed?.authTokens },
      defaultMsg || `Accesso effettuato! Dati locali sincronizzati nel database.`
    );
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setIsLoading(true);
    try {
      const res: any = await login(username, password);
      if (res?.e2ee?.enabled) {
        const unlocked = await unlockE2eeWithPassword(password, res.e2ee).catch(() => false);
        if (!unlocked) {
          setPendingVaultUnlock({ user: res.user, e2ee: res.e2ee });
          return;
        }
        await syncOrRestoreAfterAuth(res.user, sources);
        return;
      }

      // Se l'account esisteva senza vault E2EE, attivalo subito prima del sync
      await setStorageItem('unihub_onboarding_done', 'auth');
      const initialPayload = {
        preferences: { gemini_api_key: geminiApiKey || null },
        pomodoroSettings,
        authTokens: sources,
        events,
        todos,
        snippets,
        pomodoroTasks
      };
      const { recoveryKey } = await setupE2eeVault({
        password,
        initialPayload
      });
      const synced = await fetchRemoteSync();
      setPendingRecoverySetup({
        recoveryKey,
        user: res.user,
        syncedData: synced || undefined,
        message: `Cifratura E2EE attivata sul tuo account ${res.user.username}!`
      });
    } catch (err: any) {
      reportError(err.message || 'Credenziali non valide o errore server');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setIsLoading(true);
    try {
      const res = await register(username, password, email || undefined);
      await setStorageItem('unihub_onboarding_done', 'auth');
      const initialPayload = {
        preferences: { gemini_api_key: geminiApiKey || null },
        pomodoroSettings,
        authTokens: sources,
        events,
        todos,
        snippets,
        pomodoroTasks
      };
      const { recoveryKey } = await setupE2eeVault({
        password,
        initialPayload
      });
      const synced = await fetchRemoteSync();
      setPendingRecoverySetup({
        recoveryKey,
        user: res.user,
        syncedData: synced || undefined,
        message: `Account E2EE creato con successo! Benvenuto, ${res.user.username}!`
      });
    } catch (err: any) {
      reportError(err.message || 'Errore durante la registrazione');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setLocalError(null);
    setIsLoading(true);
    try {
      const res = await loginWithPasskey(username || undefined);
      if (!res.vaultUnlocked && res.e2ee?.enabled) {
        setPendingVaultUnlock({ user: res.user, e2ee: res.e2ee });
        return;
      }
      await syncOrRestoreAfterAuth(
        res.user,
        sources,
        undefined,
        `Accesso Passkey completato come ${res.user.username}!`
      );
    } catch (err: any) {
      reportError(err.message || 'Accesso con Passkey non riuscito');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecoverWithKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setIsLoading(true);
    try {
      const res = await recoverAccountWithRecoveryKey({
        username,
        recoveryKey: recoveryKeyInput,
        newPassword: newPasswordInput
      });
      await syncOrRestoreAfterAuth(
        res.user,
        sources,
        undefined,
        'Password reimpostata e vault E2EE sbloccato con successo!'
      );
    } catch (err: any) {
      reportError(err.message || 'Recupero con Recovery Key non riuscito');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnlockVaultWithRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingVaultUnlock) return;
    setLocalError(null);
    setIsLoading(true);
    try {
      await unlockE2eeWithRecoveryKey(unlockRecoveryInput, pendingVaultUnlock.e2ee);
      const user = pendingVaultUnlock.user;
      setPendingVaultUnlock(null);
      await syncOrRestoreAfterAuth(user, sources, undefined, 'Vault E2EE sbloccato con Recovery Key!');
    } catch {
      reportError('Recovery Key non valida.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    setIsLoading(true);
    try {
      let accessToken = sources.googleAccessToken;
      let googleEmail = sources.googleAccountEmail;

      if (!accessToken && isGoogleAuthAvailable()) {
        const googleAuth = await connectGoogleCalendar();
        accessToken = googleAuth.accessToken;
        googleEmail = googleAuth.email;
      }

      const payload: { accessToken?: string; mockProfile?: { sub: string; email: string; name?: string } } = accessToken
        ? { accessToken }
        : {
            mockProfile: {
              sub:
                'gsub_' +
                Math.abs((googleEmail || 'studente@unipi.it').split('').reduce((a, b) => (a << 5) - a + b.charCodeAt(0), 0)),
              email: googleEmail || 'studente@unipi.it',
              name: 'Studente UniPi'
            }
          };

      const res: any = await loginWithGoogle(payload);
      const mergedSources: CalendarSourceState = accessToken
        ? {
            ...sources,
            googleConnected: true,
            googleAccountEmail: googleEmail || res.user?.email || sources.googleAccountEmail,
            googleAccessToken: accessToken
          }
        : sources;

      if (res?.e2ee?.enabled) {
        const activeDek = await getActiveE2eeDek();
        if (!activeDek) {
          setPendingVaultUnlock({ user: res.user, e2ee: res.e2ee });
          return;
        }
        await syncOrRestoreAfterAuth(
          res.user,
          mergedSources,
          accessToken,
          `Connesso via Google come ${res.user.email || res.user.username}!`
        );
        return;
      }

      // Nuovo account Google: attiva subito Zero-Knowledge E2EE + Recovery Key
      const initialPayload = {
        preferences: { gemini_api_key: geminiApiKey || null },
        pomodoroSettings,
        authTokens: mergedSources,
        events,
        todos,
        snippets,
        pomodoroTasks
      };
      const { recoveryKey } = await setupE2eeVault({ initialPayload });
      const synced = await fetchRemoteSync();
      setPendingRecoverySetup({
        recoveryKey,
        user: res.user,
        syncedData: synced || undefined,
        message: `Account Google E2EE creato come ${res.user.email || res.user.username}!`
      });
    } catch (err: any) {
      reportError(err.message || 'Login con Google non riuscito');
    } finally {
      setIsLoading(false);
    }
  };

  if (pendingRecoverySetup) {
    const downloadRecoveryFile = () => {
      const text = `UniHub Zero-Knowledge Recovery Key\nUtente: ${pendingRecoverySetup.user?.username || ''}\nRecovery Key: ${pendingRecoverySetup.recoveryKey}\n\nConserva questo codice in un luogo sicuro. Senza password né Recovery Key nessuno potrà decifrare i tuoi dati.`;
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'unihub-recovery-key.txt';
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="space-y-3.5" data-testid="recovery-key-setup-card">
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
          <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Cifratura E2EE attiva — Salva la tua Recovery Key</span>
          </div>
          <p className="text-[11px] text-emerald-800 leading-relaxed">
            I tuoi dati sono cifrati sul dispositivo prima dell&apos;invio. Conserva questa chiave per recuperare i dati se dimentichi la password:
          </p>
          <div className="p-2.5 bg-white border border-emerald-300 rounded-lg font-mono text-xs font-bold text-center text-slate-900 select-all tracking-wider">
            {pendingRecoverySetup.recoveryKey}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(pendingRecoverySetup.recoveryKey);
                setPendingRecoverySetup((prev) => prev ? { ...prev, copied: true } : prev);
              }}
              className="flex-1 py-1.5 px-2.5 bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{pendingRecoverySetup.copied ? 'Copiata!' : 'Copia'}</span>
            </button>
            <button
              type="button"
              onClick={downloadRecoveryFile}
              className="flex-1 py-1.5 px-2.5 bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Scarica .txt</span>
            </button>
          </div>
        </div>

        {isPasskeySupported() && !pendingRecoverySetup.passkeyAdded && (
          <button
            type="button"
            disabled={isLoading}
            onClick={async () => {
              setIsLoading(true);
              try {
                await registerPasskeyForAccount('Passkey principale');
                setPendingRecoverySetup((prev) => prev ? { ...prev, passkeyAdded: true } : prev);
              } catch (err: any) {
                reportError(err.message || 'Impossibile aggiungere Passkey');
              } finally {
                setIsLoading(false);
              }
            }}
            className="w-full py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Fingerprint className="w-4 h-4" />
            <span>Aggiungi anche una Passkey (opzionale)</span>
          </button>
        )}
        {pendingRecoverySetup.passkeyAdded && (
          <div className="text-[11px] font-semibold text-indigo-700 text-center">
            ✓ Passkey associata con successo!
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            const { user, syncedData, message } = pendingRecoverySetup;
            setPendingRecoverySetup(null);
            onAuthenticated(user, syncedData, message);
          }}
          className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg text-xs cursor-pointer"
        >
          Ho salvato la Recovery Key, continua
        </button>
      </div>
    );
  }

  if (pendingVaultUnlock) {
    const hasRegisteredPasskeys = Array.isArray(pendingVaultUnlock.e2ee?.passkeys) && pendingVaultUnlock.e2ee.passkeys.length > 0;
    return (
      <div className="space-y-3" data-testid="e2ee-unlock-card">
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-amber-700" />
            <span>Sblocca il Vault E2EE</span>
          </div>
          <p className="text-[11px] text-amber-800">
            {hasRegisteredPasskeys && isPasskeySupported()
              ? 'Inserisci la tua Recovery Key oppure usa una Passkey registrata per decifrare i tuoi dati.'
              : 'Inserisci la tua Recovery Key per decifrare i tuoi dati.'}
          </p>
        </div>

        {hasRegisteredPasskeys && isPasskeySupported() && (
          <button
            type="button"
            disabled={isLoading}
            onClick={async () => {
              setLocalError(null);
              setIsLoading(true);
              try {
                const pkRes = await loginWithPasskey(pendingVaultUnlock.user?.username);
                if (pkRes.vaultUnlocked) {
                  setPendingVaultUnlock(null);
                  await syncOrRestoreAfterAuth(pkRes.user, sources, undefined, 'Vault E2EE sbloccato con Passkey!');
                } else {
                  reportError('Passkey verificata, ma richiede la Recovery Key per decifrare il vault su questo dispositivo.');
                }
              } catch (err: any) {
                reportError(err.message || 'Sblocco con Passkey non riuscito');
              } finally {
                setIsLoading(false);
              }
            }}
            className="w-full py-2 px-4 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-800 font-semibold rounded-lg text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Fingerprint className="w-4 h-4" />
            <span>Sblocca con Passkey</span>
          </button>
        )}

        <form onSubmit={handleUnlockVaultWithRecovery} className="space-y-2.5">
          <input
            type="text"
            required
            value={unlockRecoveryInput}
            onChange={(e) => setUnlockRecoveryInput(e.target.value)}
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 bg-white text-slate-900"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2 px-4 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg text-xs cursor-pointer"
          >
            {isLoading ? 'Sblocco in corso...' : 'Sblocca Dati'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {!onError && localError && (
        <div className="flex items-center gap-2 p-2.5 text-xs text-rose-800 bg-rose-50 rounded-lg border border-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="min-w-0 flex-1">{localError}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
        <button
          type="button"
          onClick={() => {
            setActiveTab('login');
            setLocalError(null);
          }}
          className={`py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
            activeTab === 'login'
              ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Accedi
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('register');
            setLocalError(null);
          }}
          className={`py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
            activeTab === 'register'
              ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Registrati
        </button>
      </div>

      {activeTab === 'recover' ? (
        <form onSubmit={handleRecoverWithKey} className="space-y-2.5" data-testid="recovery-password-form">
          <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-900">
            Reimposta la password mantenendo intatti tutti i dati cifrati tramite la tua Recovery Key.
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nome Utente</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="es. mario"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Recovery Key</label>
            <input
              type="text"
              required
              value={recoveryKeyInput}
              onChange={(e) => setRecoveryKeyInput(e.target.value)}
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 bg-white text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nuova Password</label>
            <input
              type="password"
              required
              value={newPasswordInput}
              onChange={(e) => setNewPasswordInput(e.target.value)}
              placeholder="Almeno 6 caratteri"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg text-xs cursor-pointer"
          >
            {isLoading ? 'Ripristino in corso...' : 'Reimposta Password & Sblocca'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('login')}
            className="w-full text-center text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Torna ad Accedi
          </button>
        </form>
      ) : (
        <form onSubmit={activeTab === 'login' ? handleLogin : handleRegister} className="space-y-2.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nome Utente
          </label>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="mario"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        {activeTab === 'register' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email (opzionale)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="m.rossi@studenti.unipi.it"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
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
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-1 py-2.5 px-4 bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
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

        {activeTab === 'login' && (
          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('recover');
                setLocalError(null);
              }}
              className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Password dimenticata? Usa Recovery Key
            </button>
          </div>
        )}
      </form>
      )}

      {activeTab === 'login' && (
        <button
          type="button"
          onClick={handlePasskeyLogin}
          disabled={isLoading}
          data-testid="passkey-login-btn"
          className="w-full py-2 px-4 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-800 font-semibold rounded-lg text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Fingerprint className="w-4 h-4" />
          <span>Accedi con Passkey</span>
        </button>
      )}

      <div className="relative my-2">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-slate-200" />
        </div>
        <div className="relative flex justify-center text-[11px]">
          <span className="px-2 bg-white text-slate-500">oppure</span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={isLoading}
        className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold rounded-lg text-xs flex items-center justify-center gap-2.5 transition-colors shadow-2xs cursor-pointer disabled:opacity-60"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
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
  );
};

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  events: CalendarEvent[];
  todos: TodoItem[];
  snippets: ClipboardSnippet[];
  pomodoroTasks?: PomodoroTask[];
  pomodoroSettings?: PomodoroSettings;
  sources: CalendarSourceState;
  geminiApiKey: string;
  onAuthStatusChange?: (isLoggedIn: boolean) => void;
  onDataSynced?: (data: SyncedPayloadData) => void;
  onLoggedOut?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  events,
  todos,
  snippets,
  pomodoroTasks,
  pomodoroSettings,
  sources,
  geminiApiKey,
  onAuthStatusChange,
  onDataSynced,
  onLoggedOut
}) => {
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [remoteCounts, setRemoteCounts] = useState<{ events: number; todos: number; snippets: number } | null>(null);
  const [e2eeStatus, setE2eeStatus] = useState<any | null>(null);
  const [generatedLegacyRecovery, setGeneratedLegacyRecovery] = useState<string | null>(null);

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
        if ((profile as any).e2ee) {
          setE2eeStatus((profile as any).e2ee);
        }
        onAuthStatusChange?.(true);
        const remote = await fetchRemoteSync();
        if (remote) {
          updateCountsFromData(remote);
          if (remote.e2ee) {
            setE2eeStatus(remote.e2ee);
          }
        }
        const sec = await getE2eeStatus();
        if (sec) {
          setE2eeStatus(sec);
        }
      } else {
        setCurrentUser(null);
        setRemoteCounts(null);
        setE2eeStatus(null);
        onAuthStatusChange?.(false);
      }
    } catch {
      setCurrentUser(null);
      setRemoteCounts(null);
      setE2eeStatus(null);
      onAuthStatusChange?.(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await logout();
      await removeStorageItem('unihub_onboarding_done');
      setCurrentUser(null);
      setRemoteCounts(null);
      setE2eeStatus(null);
      setGeneratedLegacyRecovery(null);
      onAuthStatusChange?.(false);
      if (onLoggedOut) {
        onLoggedOut();
      } else {
        setSuccessMsg('Disconnesso con successo.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Errore durante la disconnessione');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] font-sans text-slate-900"
        role="dialog"
        aria-modal="true"
        data-testid="auth-sync-modal"
      >
        {/* Header coerente con UniHubHeader */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-blue-700 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
              U
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {currentUser ? 'Account & Sincronizzazione' : 'Accedi a UniHub'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Sincronizza eventi, to-do e appunti tra PC e Smartphone
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
            aria-label="Chiudi finestra"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 overflow-y-auto space-y-3.5 text-sm bg-white">
          {errorMsg && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-rose-800 bg-rose-50 rounded-lg border border-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="min-w-0 flex-1">{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-emerald-800 bg-emerald-50 rounded-lg border border-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="min-w-0 flex-1">{successMsg}</span>
            </div>
          )}

          {currentUser ? (
            /* Vista Utente Autenticato */
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-blue-700 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                    {(currentUser.username || currentUser.email || 'U')[0].toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-xs truncate">
                      {currentUser.username}
                    </div>
                    {currentUser.email && (
                      <div className="text-[11px] text-slate-600 truncate">
                        {currentUser.email}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoading}
                  className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 rounded-lg transition-colors border border-rose-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Esci</span>
                </button>
              </div>

              {/* Statistiche dati locali vs Database e Stato Auto-Sync */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Dati sincronizzati sul tuo account:</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="font-bold text-slate-900">{events.length}</div>
                    <div className="text-[11px] text-slate-500">Eventi</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="font-bold text-slate-900">{todos.length}</div>
                    <div className="text-[11px] text-slate-500">To-Do</div>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-slate-200">
                    <div className="font-bold text-slate-900">{snippets.length}</div>
                    <div className="text-[11px] text-slate-500">Appunti</div>
                  </div>
                </div>

                {remoteCounts && (
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
                    <span className="flex items-center gap-1 font-semibold">
                      <Database className="w-3 h-3 text-blue-700" />
                      Nel database:
                    </span>
                    <span className="font-bold text-slate-800">
                      {remoteCounts.events} eventi · {remoteCounts.todos} to-do · {remoteCounts.snippets} appunti
                    </span>
                  </div>
                )}

                {(currentUser.googleLinked || sources.googleConnected) && (
                  <div className="pt-1 flex items-center gap-1.5 text-[11px] text-blue-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Account collegato con Google{sources.googleAccountEmail ? ` (${sources.googleAccountEmail})` : ''}.
                    </span>
                  </div>
                )}

                <div className="pt-1 flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                  <RefreshCw className="w-3 h-3 shrink-0" />
                  <span>Sincronizzazione automatica attiva (su ogni modifica e ogni 5 minuti).</span>
                </div>
              </div>

              {/* Sicurezza Zero-Knowledge E2EE & Passkey */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs" data-testid="e2ee-passkey-section">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className={`w-4 h-4 ${e2eeStatus?.enabled ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span>Crittografia E2EE &amp; Passkey</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    e2eeStatus === null
                      ? 'bg-slate-100 text-slate-500'
                      : e2eeStatus?.enabled
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-200 text-slate-700'
                  }`}>
                    {e2eeStatus === null ? 'Verifica...' : e2eeStatus?.enabled ? 'Attiva' : 'Non attiva'}
                  </span>
                </div>

                {e2eeStatus !== null && !e2eeStatus?.enabled && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={async () => {
                      setIsLoading(true);
                      setErrorMsg(null);
                      try {
                        const { recoveryKey, e2ee } = await setupE2eeVault({
                          initialPayload: {
                            preferences: { gemini_api_key: geminiApiKey || null },
                            pomodoroSettings,
                            authTokens: sources,
                            events,
                            todos,
                            snippets,
                            pomodoroTasks
                          }
                        });
                        setE2eeStatus(e2ee);
                        setGeneratedLegacyRecovery(recoveryKey);
                        setSuccessMsg('Cifratura E2EE attivata! Salva subito la tua Recovery Key.');
                      } catch (err: any) {
                        setErrorMsg(err.message || 'Errore attivazione E2EE');
                      } finally {
                        setIsLoading(false);
                      }
                    }}
                    className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs cursor-pointer"
                  >
                    Attiva Cifratura E2EE ora
                  </button>
                )}

                {generatedLegacyRecovery && (
                  <div className="p-2.5 bg-white border border-emerald-300 rounded-lg space-y-1.5">
                    <div className="text-[11px] font-bold text-emerald-900">Recovery Key generata:</div>
                    <div className="font-mono text-xs font-bold text-slate-900 select-all">{generatedLegacyRecovery}</div>
                  </div>
                )}

                {Array.isArray(e2eeStatus?.passkeys) && e2eeStatus.passkeys.length > 0 && (
                  <div className="space-y-1.5">
                    {e2eeStatus.passkeys.map((pk: any) => (
                      <div key={pk.credentialId} className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <Fingerprint className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <span className="truncate font-medium text-slate-800">{pk.label || 'Passkey dispositivo'}</span>
                          {pk.prfEnabled && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                              PRF
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            setIsLoading(true);
                            try {
                              await removePasskey(pk.credentialId);
                              setE2eeStatus(await getE2eeStatus());
                            } finally {
                              setIsLoading(false);
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label="Rimuovi Passkey"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {isPasskeySupported() && (
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={async () => {
                      setIsLoading(true);
                      setErrorMsg(null);
                      try {
                        const res = await registerPasskeyForAccount('Passkey dispositivo');
                        setE2eeStatus(await getE2eeStatus());
                        setSuccessMsg(
                          res.prfWrapped
                            ? 'Passkey registrata con sblocco automatico E2EE (PRF)!'
                            : 'Passkey registrata per accesso passwordless!'
                        );
                      } catch (err: any) {
                        setErrorMsg(err.message || 'Errore registrazione Passkey');
                      } finally {
                        setIsLoading(false);
                      }
                    }}
                    className="w-full py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Fingerprint className="w-3.5 h-3.5" />
                    <span>Aggiungi Passkey</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <AuthCredentialsForm
              events={events}
              todos={todos}
              snippets={snippets}
              pomodoroTasks={pomodoroTasks}
              pomodoroSettings={pomodoroSettings}
              sources={sources}
              geminiApiKey={geminiApiKey}
              onError={(msg) => {
                setSuccessMsg(null);
                setErrorMsg(msg);
              }}
              onAuthenticated={(user, syncedData, message) => {
                setErrorMsg(null);
                setCurrentUser(user);
                onAuthStatusChange?.(true);
                if (syncedData?.e2ee) {
                  setE2eeStatus(syncedData.e2ee);
                } else {
                  getE2eeStatus().then((sec) => {
                    if (sec) setE2eeStatus(sec);
                  }).catch(() => {});
                }
                if (syncedData) {
                  updateCountsFromData(syncedData);
                  onDataSynced?.(syncedData);
                }
                if (message) {
                  setSuccessMsg(message);
                }
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
