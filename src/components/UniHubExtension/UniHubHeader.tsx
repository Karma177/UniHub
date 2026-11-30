import React, { useRef } from 'react';
import {
  Calendar,
  CheckSquare,
  ClipboardList,
  Sparkles,
  Settings,
  Bell,
  ExternalLink,
  PanelRight
} from 'lucide-react';
import { CalendarSourceState } from '../../types';

export type ExtensionView = 'calendar' | 'todos' | 'clipboard' | 'notifications';

interface UniHubHeaderProps {
  activeScreen: ExtensionView;
  setActiveScreen: (screen: ExtensionView) => void;
  onScanRequest: () => void;
  isScanning: boolean;
  sources: CalendarSourceState;
  onOpenSources: () => void;
  unreadNotificationsCount: number;
  pendingTodosCount: number;
  snippetsCount?: number;
  onTogglePopout?: () => void;
  isPopup?: boolean;
}

export const UniHubHeader: React.FC<UniHubHeaderProps> = ({
  activeScreen,
  setActiveScreen,
  onScanRequest,
  isScanning,
  sources,
  onOpenSources,
  unreadNotificationsCount,
  pendingTodosCount,
  snippetsCount = 0,
  onTogglePopout,
  isPopup = false
}) => {
  const tabOrder: Array<'calendar' | 'todos' | 'clipboard'> = ['calendar', 'todos', 'clipboard'];
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIndex =
        e.key === 'ArrowRight'
          ? (currentIndex + 1) % tabOrder.length
          : (currentIndex - 1 + tabOrder.length) % tabOrder.length;
      setActiveScreen(tabOrder[nextIndex]);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div className="bg-white border-b border-slate-200 px-3 py-2 select-none space-y-2">
      {/* Top row: Brand, SCAN Pill Button, Dedicated Notifications Bell Icon, & Sources */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="w-6 h-6 rounded-lg bg-blue-700 text-white flex items-center justify-center font-bold text-xs shadow-xs">
            U
          </div>
          <span className="font-bold text-slate-900 text-xs tracking-tight">UniHub</span>
        </div>

        {/* Action icons: SCAN + Notifications + Sources */}
        <div className="flex items-center gap-1.5">
          {/* Compact Accessible AI Scan Button */}
          <button
            type="button"
            onClick={onScanRequest}
            disabled={isScanning}
            aria-label="Scansiona pagina corrente per scadenze"
            title="Scansiona pagina corrente per scadenze"
            className="bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white font-bold text-[11px] py-1 px-2.5 rounded-lg flex items-center gap-1 shadow-xs transition-all disabled:opacity-60 tracking-wider"
          >
            <Sparkles size={13} className={`text-blue-100 ${isScanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isScanning ? 'SCAN...' : 'SCAN'}</span>
          </button>

          {/* Dedicated Header Icon for Notifications Navigation */}
          <button
            type="button"
            onClick={() => setActiveScreen(activeScreen === 'notifications' ? 'calendar' : 'notifications')}
            className={`relative p-1.5 rounded-lg border transition-all flex items-center justify-center ${
              activeScreen === 'notifications'
                ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-300'
            }`}
            title="Centro Notifiche & Avvisi (Moodle, Teams, Docenti)"
            aria-label="Centro Notifiche"
            aria-pressed={activeScreen === 'notifications'}
          >
            <Bell size={15} aria-hidden="true" />
            {unreadNotificationsCount > 0 && (
              <span
                className={`absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-0.5 rounded-full text-[9px] font-bold font-mono flex items-center justify-center border ${
                  activeScreen === 'notifications'
                    ? 'bg-amber-400 text-slate-900 border-white'
                    : 'bg-rose-600 text-white border-white'
                }`}
              >
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* Sources icon button with status indicator dots */}
          <button
            type="button"
            onClick={onOpenSources}
            className="flex items-center gap-1 text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-300 px-2 py-1.5 rounded-lg transition-colors"
            title="Impostazioni sorgenti (Google Calendar, iCal Teams)"
            aria-label="Impostazioni sorgenti"
          >
            <span className="flex items-center gap-0.5" aria-hidden="true">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  sources.googleConnected ? 'bg-emerald-600' : 'bg-slate-400'
                }`}
              />
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  sources.icsFeeds.length > 0 ? 'bg-indigo-600' : 'bg-slate-400'
                }`}
              />
            </span>
            <Settings size={14} className="text-slate-700" aria-hidden="true" />
          </button>

          {/* Popout / Switch mode button to the right of Settings */}
          {onTogglePopout && (
            <button
              type="button"
              onClick={onTogglePopout}
              className="p-1.5 text-slate-700 hover:text-blue-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors flex items-center justify-center shrink-0"
              title={isPopup ? 'Passa alla modalità Sidebar (barra laterale)' : 'Passa alla modalità Finestra fluttuante (Popup toolbar)'}
              aria-label={isPopup ? 'Passa a Sidebar' : 'Passa a Popup fluttuante'}
            >
              {isPopup ? (
                <PanelRight size={14} aria-hidden="true" />
              ) : (
                <ExternalLink size={14} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* 3-Tab Icon-Only Compact Navigation (Calendario, To-Do, Clipboard) */}
      <div
        role="tablist"
        aria-label="Navigazione principale"
        className="grid grid-cols-3 gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200"
      >
        <button
          ref={(el) => {
            tabRefs.current[0] = el;
          }}
          type="button"
          role="tab"
          aria-selected={activeScreen === 'calendar'}
          aria-label="Calendario"
          title="Calendario"
          onClick={() => setActiveScreen('calendar')}
          onKeyDown={(e) => handleTabKeyDown(e, 0)}
          className={`flex items-center justify-center gap-1 py-1 rounded-md transition-all ${
            activeScreen === 'calendar'
              ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs font-bold'
              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          <Calendar size={15} aria-hidden="true" />
        </button>

        <button
          ref={(el) => {
            tabRefs.current[1] = el;
          }}
          type="button"
          role="tab"
          aria-selected={activeScreen === 'todos'}
          aria-label="To-Do"
          title="To-Do"
          onClick={() => setActiveScreen('todos')}
          onKeyDown={(e) => handleTabKeyDown(e, 1)}
          className={`flex items-center justify-center gap-1 py-1 rounded-md transition-all ${
            activeScreen === 'todos'
              ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs font-bold'
              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          <CheckSquare size={15} aria-hidden="true" />
          {pendingTodosCount > 0 && (
            <span className="min-w-3.5 h-3.5 px-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[9px] flex items-center justify-center font-bold tabular-nums">
              {pendingTodosCount}
            </span>
          )}
        </button>

        <button
          ref={(el) => {
            tabRefs.current[2] = el;
          }}
          type="button"
          role="tab"
          aria-selected={activeScreen === 'clipboard'}
          aria-label="Clipboard"
          title="Clipboard"
          onClick={() => setActiveScreen('clipboard')}
          onKeyDown={(e) => handleTabKeyDown(e, 2)}
          className={`flex items-center justify-center gap-1 py-1 rounded-md transition-all ${
            activeScreen === 'clipboard'
              ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs font-bold'
              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
          }`}
        >
          <ClipboardList size={15} aria-hidden="true" />
          {snippetsCount > 0 && (
            <span className="min-w-3.5 h-3.5 px-1 rounded-full bg-slate-200 text-slate-900 border border-slate-300 text-[9px] flex items-center justify-center font-bold tabular-nums">
              {snippetsCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
