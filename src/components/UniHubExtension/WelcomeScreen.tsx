import React, { useState } from 'react';
import { Calendar, CheckSquare, ClipboardList, UserCheck, AlertCircle } from 'lucide-react';
import { AuthCredentialsForm, SyncedPayloadData } from './AuthModal';
import { CalendarEvent, TodoItem, ClipboardSnippet, CalendarSourceState } from '../../types';
import { PomodoroSettings, PomodoroTask } from '../../utils/pomodoro';

interface WelcomeScreenProps {
  events: CalendarEvent[];
  todos: TodoItem[];
  snippets: ClipboardSnippet[];
  pomodoroTasks?: PomodoroTask[];
  pomodoroSettings?: PomodoroSettings;
  sources: CalendarSourceState;
  geminiApiKey: string;
  onContinueAsGuest: () => void;
  onAuthenticated: (user: any, syncedData?: SyncedPayloadData, message?: string) => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  events,
  todos,
  snippets,
  pomodoroTasks,
  pomodoroSettings,
  sources,
  geminiApiKey,
  onContinueAsGuest,
  onAuthenticated
}) => {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  return (
    <aside
      aria-label="Benvenuto in UniHub"
      data-testid="welcome-screen"
      className="w-full h-full flex flex-col bg-white text-slate-900 font-sans overflow-y-auto overflow-x-hidden"
    >
      {/* Top Bar coerente con UniHubHeader */}
      <div className="bg-white border-b border-slate-200 px-3.5 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-blue-700 text-white flex items-center justify-center font-bold text-xs shadow-xs">
            U
          </div>
          <span className="font-bold text-slate-900 text-xs tracking-tight">UniHub</span>
        </div>
        <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
          Benvenuto
        </span>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-4 flex flex-col justify-center max-w-md w-full mx-auto space-y-4">
        {/* Hero */}
        <div className="text-center space-y-1.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-700 text-white flex items-center justify-center font-bold text-lg shadow-sm mx-auto">
            U
          </div>
          <h1 className="text-base font-bold text-slate-900 tracking-tight">
            Benvenuto in UniHub
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Accedi per sincronizzare calendario, to-do e appunti tra PC, estensione e smartphone, oppure continua subito come ospite.
          </p>
        </div>

        {/* Feature highlights compatti nello stile dell'app */}
        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 flex flex-col items-center gap-1 text-center">
            <Calendar size={14} className="text-blue-700" aria-hidden="true" />
            <span className="font-semibold text-slate-800">Calendario</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 flex flex-col items-center gap-1 text-center">
            <CheckSquare size={14} className="text-blue-700" aria-hidden="true" />
            <span className="font-semibold text-slate-800">To-Do & Focus</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 flex flex-col items-center gap-1 text-center">
            <ClipboardList size={14} className="text-blue-700" aria-hidden="true" />
            <span className="font-semibold text-slate-800">Appunti</span>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 p-2.5 text-xs text-rose-800 bg-rose-50 rounded-lg border border-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="min-w-0 flex-1">{errorMsg}</span>
          </div>
        )}

        {/* Card Login / Registrazione condivisa */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs">
          <AuthCredentialsForm
            events={events}
            todos={todos}
            snippets={snippets}
            pomodoroTasks={pomodoroTasks}
            pomodoroSettings={pomodoroSettings}
            sources={sources}
            geminiApiKey={geminiApiKey}
            onError={setErrorMsg}
            onAuthenticated={(user, syncedData, message) => {
              setErrorMsg(null);
              onAuthenticated(user, syncedData, message);
            }}
          />
        </div>

        {/* Opzione Guest */}
        <div className="space-y-1.5 pt-1">
          <button
            type="button"
            data-testid="welcome-guest-btn"
            onClick={onContinueAsGuest}
            className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-800 border border-slate-300 font-semibold rounded-lg text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <UserCheck className="w-4 h-4 text-slate-700" aria-hidden="true" />
            <span>Continua come Guest</span>
          </button>
          <p className="text-[11px] text-center text-slate-500">
            In modalità Guest i dati restano su questo dispositivo. Potrai accedere in qualsiasi momento dal menu ⋮.
          </p>
        </div>
      </div>
    </aside>
  );
};
