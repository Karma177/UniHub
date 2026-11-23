import React from 'react';
import {
  Calendar,
  CheckSquare,
  Sparkles,
  Settings,
  Bell
} from 'lucide-react';
import { CalendarSourceState } from '../../types';

export type ExtensionView = 'calendar' | 'todos' | 'notifications';

interface UniHubHeaderProps {
  activeScreen: ExtensionView;
  setActiveScreen: (screen: ExtensionView) => void;
  onScanRequest: () => void;
  isScanning: boolean;
  sources: CalendarSourceState;
  onOpenSources: () => void;
  unreadNotificationsCount: number;
  pendingTodosCount: number;
}

export const UniHubHeader: React.FC<UniHubHeaderProps> = ({
  activeScreen,
  setActiveScreen,
  onScanRequest,
  isScanning,
  sources,
  onOpenSources,
  unreadNotificationsCount,
  pendingTodosCount
}) => {
  return (
    <div className="bg-white border-b border-slate-200 p-3.5 select-none">
      {/* Top row: Brand, Dedicated Notifications Bell Icon, & Sources */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
            U
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-900 text-sm tracking-tight">UniHub</span>
              <span className="text-xs bg-blue-50 text-blue-700 font-bold px-1.5 py-0.5 rounded border border-blue-200">
                PROTOTIPO
              </span>
            </div>
            <div className="text-xs text-slate-600 font-medium">Estensione Universitaria · UniPi</div>
          </div>
        </div>

        {/* Action icons: Dedicated Notifications bell & Sources */}
        <div className="flex items-center gap-1.5">
          {/* Dedicated Header Icon for Notifications Navigation */}
          <button
            onClick={() => setActiveScreen(activeScreen === 'notifications' ? 'calendar' : 'notifications')}
            className={`relative p-2 rounded-lg border transition-all flex items-center justify-center ${
              activeScreen === 'notifications'
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
            title="Centro Notifiche & Avvisi (Moodle, Teams, Docenti)"
            aria-label="Centro Notifiche"
          >
            <Bell size={16} />
            {unreadNotificationsCount > 0 && (
              <span
                className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold font-mono flex items-center justify-center border-2 ${
                  activeScreen === 'notifications'
                    ? 'bg-amber-400 text-slate-900 border-white'
                    : 'bg-rose-600 text-white border-white'
                }`}
              >
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* Sources button with active pills */}
          <button
            onClick={onOpenSources}
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2.5 py-1.5 rounded-lg transition-colors"
            title="Gestisci fonti (Google Calendar, iCal Teams, Agenda UniPi)"
          >
            <div className="flex items-center gap-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  sources.googleConnected ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
                title={sources.googleConnected ? 'Google Calendar collegato' : 'Google Calendar non attivo'}
              />
              <span
                className={`w-2 h-2 rounded-full ${
                  sources.icsFeeds.length > 0 ? 'bg-indigo-500' : 'bg-slate-300'
                }`}
                title={sources.icsFeeds.length > 0 ? 'iCal Teams sincronizzato' : 'Nessun feed iCal'}
              />
            </div>
            <span>Fonti</span>
            <Settings size={13} className="text-slate-500 ml-0.5" />
          </button>
        </div>
      </div>

      {/* Main Action: AI Scanner Bar */}
      <div className="mb-3">
        <button
          onClick={onScanRequest}
          disabled={isScanning}
          className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-xs py-2 px-3 rounded-lg flex items-center justify-between shadow-xs transition-all disabled:opacity-60"
        >
          <div className="flex items-center gap-2">
            <Sparkles size={16} className={`text-blue-200 ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? 'Scansione AI pagina in corso...' : 'Scansiona pagina corrente per scadenze'}</span>
          </div>
          <span className="text-xs bg-blue-500 text-white font-bold px-2 py-0.5 rounded font-mono">
            {isScanning ? 'Analisi...' : 'Scan AI'}
          </span>
        </button>
      </div>

      {/* Screen Selector Tabs (Calendar vs To-Do & Clipboard) - Separated from Notifications */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-bold">
        <button
          onClick={() => setActiveScreen('calendar')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-md transition-all ${
            activeScreen === 'calendar'
              ? 'bg-white text-blue-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Calendar size={14} />
          <span>1. Calendario</span>
        </button>

        <button
          onClick={() => setActiveScreen('todos')}
          className={`flex items-center justify-center gap-1.5 py-2 rounded-md transition-all ${
            activeScreen === 'todos'
              ? 'bg-white text-blue-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CheckSquare size={14} />
          <span>2. To-Do & Clipboard</span>
          {pendingTodosCount > 0 && (
            <span className="min-w-4 h-4 px-1 rounded-full bg-amber-100 text-amber-900 text-[10px] flex items-center justify-center font-bold">
              {pendingTodosCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
