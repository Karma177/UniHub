import React, { useEffect, useReducer, useRef } from 'react';
import {
  Calendar,
  CheckSquare,
  ClipboardList,
  Sparkles,
  Settings,
  Bell,
  ExternalLink,
  PanelRight,
  MoreVertical,
  User
} from 'lucide-react';
import { CalendarSourceState } from '../../types';
import {
  POMODORO_DEFAULT_SECONDS,
  DEFAULT_POMODORO_SETTINGS,
  type PomodoroState,
  type PomodoroMode,
  type PomodoroSettings,
  createInitialPomodoroState,
  startPomodoro,
  stopPomodoro,
  togglePomodoro,
  tickPomodoro,
  pomodoroReducer,
  formatPomodoroTime,
  getPomodoroProgress,
  getPomodoroActiveTheme,
  isBreakMode
} from '../../utils/pomodoro';

export {
  POMODORO_DEFAULT_SECONDS,
  DEFAULT_POMODORO_SETTINGS,
  type PomodoroState,
  type PomodoroMode,
  type PomodoroSettings,
  createInitialPomodoroState,
  startPomodoro,
  stopPomodoro,
  togglePomodoro,
  tickPomodoro,
  pomodoroReducer,
  formatPomodoroTime,
  getPomodoroProgress,
  getPomodoroActiveTheme,
  isBreakMode
};

export type ExtensionView = 'calendar' | 'todos' | 'clipboard' | 'notifications' | 'pomodoro';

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
  pomodoroState?: PomodoroState;
  initialPomodoroState?: PomodoroState;
  pomodoroMode?: PomodoroMode;
  pomodoroSettings?: PomodoroSettings;
  pomodoroSessionActive?: boolean;
  onTogglePomodoro?: () => void;
  onOpenPomodoroView?: () => void;
  onBackFromPomodoro?: () => void;
  onOpenAuth?: () => void;
  isLoggedIn?: boolean;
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
  isPopup = false,
  pomodoroState,
  initialPomodoroState,
  pomodoroMode = 'pomodoro',
  pomodoroSettings = DEFAULT_POMODORO_SETTINGS,
  pomodoroSessionActive = false,
  onTogglePomodoro,
  onOpenPomodoroView,
  onBackFromPomodoro,
  onOpenAuth,
  isLoggedIn = false
}) => {
  const tabOrder: Array<'calendar' | 'todos' | 'clipboard'> = ['calendar', 'todos', 'clipboard'];
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [internalPomodoro, dispatchPomodoro] = useReducer(
    pomodoroReducer,
    initialPomodoroState,
    (initial) => initial ?? createInitialPomodoroState()
  );

  useEffect(() => {
    if (pomodoroState !== undefined || !internalPomodoro.isRunning) {
      return;
    }
    const intervalId = window.setInterval(() => {
      dispatchPomodoro({ type: 'TICK' });
    }, 1000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [pomodoroState, internalPomodoro.isRunning]);

  const activePomodoro = pomodoroState ?? internalPomodoro;
  const formattedPomodoroTime = formatPomodoroTime(activePomodoro.remainingSeconds);
  const progressPercent = getPomodoroProgress(
    activePomodoro.remainingSeconds,
    activePomodoro.totalSeconds
  );
  const isPomodoroView = activeScreen === 'pomodoro';
  const inBreak = isBreakMode(pomodoroMode);
  const activeTheme = getPomodoroActiveTheme(pomodoroMode, pomodoroSettings);
  const showMiniTimer = (activePomodoro.isRunning || pomodoroSessionActive) && !isPomodoroView;

  const handleTogglePomodoro = () => {
    onTogglePomodoro?.();
    if (pomodoroState === undefined) {
      dispatchPomodoro({ type: 'TOGGLE' });
    }
  };

  const handlePomodoroActionClick = () => {
    if (isPomodoroView) {
      if (onBackFromPomodoro) {
        onBackFromPomodoro();
      } else {
        setActiveScreen('calendar');
      }
      return;
    }
    if (onOpenPomodoroView) {
      onOpenPomodoroView();
      return;
    }
    handleTogglePomodoro();
  };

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
    <div className="bg-white border-b border-slate-200 px-2.5 sm:px-3 py-2 select-none space-y-2">
      {/* Top row: Brand, Centered Pomodoro Progress (when active), & Right Actions */}
      <div className="flex items-center justify-between gap-1 sm:gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            data-testid="unihub-logo-badge"
            style={isPomodoroView ? { backgroundColor: activeTheme.bgHex } : undefined}
            className="w-6 h-6 rounded-lg bg-blue-700 text-white flex items-center justify-center font-bold text-xs shadow-xs transition-colors"
          >
            U
          </div>
          <span
            data-testid="unihub-logo-text"
            style={isPomodoroView ? { color: activeTheme.bgHex } : undefined}
            className="font-bold text-slate-900 text-xs tracking-tight transition-colors"
          >
            UniHub
          </span>
        </div>

        {/* Centered Pomodoro Progress (visible while running or active break/focus transition outside Pomodoro view) */}
        {showMiniTimer && (
          <div
            data-testid="pomodoro-progress"
            role="timer"
            aria-live="off"
            aria-label={`Timer Pomodoro: ${formattedPomodoroTime}`}
            className="flex-1 min-w-0 flex items-center justify-center"
          >
            <button
              type="button"
              onClick={() => onOpenPomodoroView?.()}
              title={inBreak ? 'Pausa in corso - apri timer Pomodoro' : 'Focus in corso - apri timer Pomodoro'}
              className={`w-full max-w-[68px] sm:max-w-[76px] border rounded-lg px-1.5 py-0.5 flex flex-col items-center gap-0.5 transition-colors cursor-pointer ${activeTheme.pillBgClass} ${activeTheme.pillBorderClass}`}
            >
              <span
                className={`text-[11px] font-bold font-mono tabular-nums leading-none whitespace-nowrap ${activeTheme.pillTextClass}`}
              >
                {formattedPomodoroTime}
              </span>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                aria-label="Progresso timer Pomodoro"
                className="w-full h-1 bg-black/10 rounded-full overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${activeTheme.pillBarClass}`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </button>
          </div>
        )}

        {/* Action icons: SCAN + Pomodoro(/Calendar) + Notifiche + [Pomodoro Settings] + Menu azioni */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* 1. Compact Accessible AI Scan Button */}
          <button
            type="button"
            data-testid="header-scan-button"
            onClick={onScanRequest}
            disabled={isScanning}
            aria-label="Scansiona pagina corrente per scadenze"
            title="Scansiona pagina corrente per scadenze"
            style={isPomodoroView ? { backgroundColor: activeTheme.bgHex } : undefined}
            className="bg-blue-700 hover:brightness-95 active:brightness-90 text-white font-bold text-[11px] py-1 px-2 rounded-lg flex items-center gap-1 shadow-xs transition-all disabled:opacity-60 tracking-wider"
          >
            <Sparkles size={13} className={`text-white/90 ${isScanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isScanning ? 'SCAN...' : 'SCAN'}</span>
          </button>

          {/* 2. Pomodoro View / Back-to-Calendar Toggle Button */}
          {isPomodoroView ? (
            <button
              type="button"
              data-testid="pomodoro-back-calendar-button"
              onClick={handlePomodoroActionClick}
              aria-label="Torna al calendario"
              title="Torna al calendario"
              style={{ color: activeTheme.bgHex, borderColor: `${activeTheme.bgHex}55` }}
              className="w-7 h-7 rounded-full border bg-slate-50 hover:bg-slate-100 flex items-center justify-center shrink-0 transition-all cursor-pointer"
            >
              <Calendar size={14} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="pomodoro-tomato-button"
              onClick={handlePomodoroActionClick}
              aria-label={
                onOpenPomodoroView
                  ? 'Apri vista Pomodoro'
                  : activePomodoro.isRunning
                    ? 'Ferma timer Pomodoro'
                    : 'Avvia timer Pomodoro'
              }
              title={
                onOpenPomodoroView
                  ? 'Apri Timer Pomodoro'
                  : activePomodoro.isRunning
                    ? 'Ferma timer Pomodoro'
                    : 'Avvia timer Pomodoro'
              }
              aria-pressed={activePomodoro.isRunning || pomodoroSessionActive}
              style={
                activePomodoro.isRunning || pomodoroSessionActive
                  ? { backgroundColor: activeTheme.bgHex, borderColor: activeTheme.bgHex }
                  : undefined
              }
              className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                activePomodoro.isRunning || pomodoroSessionActive
                  ? 'text-white shadow-xs ring-2 ring-slate-200'
                  : 'bg-slate-50 hover:bg-rose-50 text-rose-600 border-slate-300 hover:border-rose-300'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
                <path
                  d="M12 6.5c-4.4 0-7.5 2.9-7.5 7 0 4.2 3.1 7.2 7.5 7.2s7.5-3 7.5-7.2c0-4.1-3.1-7-7.5-7z"
                  fill={activePomodoro.isRunning || pomodoroSessionActive ? 'currentColor' : '#e11d48'}
                />
                <path
                  d="M12 6.5c0-1.6.6-2.7 1.6-3.5M12 6.8c-1.4-1.3-3.1-1.5-4.3-.9 1.2.9 2.3 1.3 4.3 1.3zm0 0c1.4-1.3 3.1-1.5 4.3-.9-1.2.9-2.3 1.3-4.3 1.3z"
                  stroke={activePomodoro.isRunning || pomodoroSessionActive ? '#bbf7d0' : '#15803d'}
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}

          {/* 3. Dedicated Notifications Bell Icon */}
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

          {/* 4. Menu azioni: Account, Collegamenti & Cambio vista */}
          <details className="relative">
            <summary
              className="list-none p-1.5 text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors flex items-center justify-center cursor-pointer select-none"
              title="Menu opzioni"
              aria-label="Menu opzioni"
            >
              <MoreVertical size={15} aria-hidden="true" />
            </summary>
            <div className="absolute right-0 top-full mt-1.5 w-52 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-lg z-50 p-1.5 space-y-1 font-medium text-xs">
              {onOpenAuth && (
                <button
                  type="button"
                  data-testid="header-open-auth-btn"
                  onClick={(e) => {
                    const details = (e.target as HTMLElement).closest('details');
                    if (details) details.removeAttribute('open');
                    onOpenAuth();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-slate-800 hover:bg-slate-100 rounded-lg transition-colors text-left"
                  title="Account e Sincronizzazione"
                  aria-label="Account"
                >
                  <User size={14} className="text-slate-600 shrink-0" aria-hidden="true" />
                  <span className="flex-1 truncate">Account</span>
                  {isLoggedIn && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Account connesso" />
                  )}
                </button>
              )}

              <button
                type="button"
                data-testid="header-open-links-btn"
                onClick={(e) => {
                  const details = (e.target as HTMLElement).closest('details');
                  if (details) details.removeAttribute('open');
                  onOpenSources();
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-slate-800 hover:bg-slate-100 rounded-lg transition-colors text-left"
                title="Collegamenti (Google Calendar, iCal Teams)"
                aria-label="Collegamenti"
              >
                <div className="flex items-center gap-2">
                  <Settings size={14} className="text-slate-600 shrink-0" aria-hidden="true" />
                  <span>Collegamenti</span>
                </div>
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      sources.googleConnected ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                  />
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      sources.icsFeeds.length > 0 ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  />
                </span>
              </button>

              {onTogglePopout && (
                <button
                  type="button"
                  onClick={(e) => {
                    const details = (e.target as HTMLElement).closest('details');
                    if (details) details.removeAttribute('open');
                    onTogglePopout();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-slate-800 hover:bg-slate-100 rounded-lg transition-colors text-left"
                  title={isPopup ? 'Passa alla modalità Sidebar (barra laterale)' : 'Passa alla modalità Finestra fluttuante (Popup toolbar)'}
                  aria-label={isPopup ? 'Passa a Sidebar' : 'Passa a Popup fluttuante'}
                >
                  {isPopup ? (
                    <PanelRight size={14} className="text-slate-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <ExternalLink size={14} className="text-slate-600 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isPopup ? 'Passa a Sidebar' : 'Passa a Popup fluttuante'}</span>
                </button>
              )}
            </div>
          </details>
        </div>
      </div>

      {/* 3-Tab Icon-Only Compact Navigation (Calendario, To-Do, Clipboard) */}
      {!isPomodoroView && (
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
        </button>
      </div>
      )}
    </div>
  );
};
