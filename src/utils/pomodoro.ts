export const POMODORO_DEFAULT_SECONDS = 25 * 60; // 1500

export interface PomodoroState {
  isRunning: boolean;
  remainingSeconds: number;
  totalSeconds: number;
}

export type PomodoroAction =
  | { type: 'TOGGLE'; totalSeconds?: number }
  | { type: 'START'; totalSeconds?: number }
  | { type: 'STOP'; totalSeconds?: number }
  | { type: 'TICK' };

function sanitizeTotalSeconds(totalSeconds: number = POMODORO_DEFAULT_SECONDS): number {
  if (!Number.isFinite(totalSeconds)) return POMODORO_DEFAULT_SECONDS;
  return Math.max(1, Math.floor(totalSeconds));
}

export function createInitialPomodoroState(
  totalSeconds: number = POMODORO_DEFAULT_SECONDS
): PomodoroState {
  const safeTotal = sanitizeTotalSeconds(totalSeconds);
  return {
    isRunning: false,
    remainingSeconds: safeTotal,
    totalSeconds: safeTotal
  };
}

export function startPomodoro(
  totalSeconds: number = POMODORO_DEFAULT_SECONDS
): PomodoroState {
  const safeTotal = sanitizeTotalSeconds(totalSeconds);
  return {
    isRunning: true,
    remainingSeconds: safeTotal,
    totalSeconds: safeTotal
  };
}

export function stopPomodoro(
  totalSeconds: number = POMODORO_DEFAULT_SECONDS
): PomodoroState {
  const safeTotal = sanitizeTotalSeconds(totalSeconds);
  return {
    isRunning: false,
    remainingSeconds: safeTotal,
    totalSeconds: safeTotal
  };
}

export function togglePomodoro(state: PomodoroState): PomodoroState {
  return state.isRunning
    ? stopPomodoro(state.totalSeconds)
    : startPomodoro(state.totalSeconds);
}

export function tickPomodoro(state: PomodoroState): PomodoroState {
  if (!state.isRunning) return state;
  if (state.remainingSeconds <= 1) {
    return {
      isRunning: false,
      remainingSeconds: 0,
      totalSeconds: state.totalSeconds
    };
  }
  return {
    ...state,
    remainingSeconds: state.remainingSeconds - 1
  };
}

export function pomodoroReducer(
  state: PomodoroState,
  action: PomodoroAction
): PomodoroState {
  switch (action.type) {
    case 'TOGGLE': {
      const targetTotal = action.totalSeconds ?? state.totalSeconds;
      return state.isRunning
        ? stopPomodoro(targetTotal)
        : startPomodoro(targetTotal);
    }
    case 'START':
      return startPomodoro(action.totalSeconds ?? state.totalSeconds);
    case 'STOP':
      return stopPomodoro(action.totalSeconds ?? state.totalSeconds);
    case 'TICK':
      return tickPomodoro(state);
    default:
      return state;
  }
}

export function formatPomodoroTime(remainingSeconds: number): string {
  const safe = Number.isFinite(remainingSeconds) ? remainingSeconds : 0;
  const clamped = Math.max(0, Math.floor(safe));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getPomodoroProgress(
  remainingSeconds: number,
  totalSeconds: number = POMODORO_DEFAULT_SECONDS
): number {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return 0;
  const safeRemaining = Number.isFinite(remainingSeconds) ? remainingSeconds : 0;
  const clampedRemaining = Math.max(0, Math.min(totalSeconds, safeRemaining));
  const elapsed = totalSeconds - clampedRemaining;
  return Math.min(100, Math.max(0, Math.round((elapsed / totalSeconds) * 100)));
}

export type PomodoroMode = 'pomodoro' | 'shortBreak' | 'longBreak';

export type PomodoroColorThemeId =
  | 'rosso'
  | 'azzurro'
  | 'verde'
  | 'blu_scuro'
  | 'nero'
  | 'giallo'
  | 'rosa'
  | 'viola';

export interface PomodoroThemePalette {
  id: string;
  label: string;
  bgHex: string;
  pillBgClass: string;
  pillBorderClass: string;
  pillTextClass: string;
  pillBarClass: string;
  swatchClass: string;
}

export const POMODORO_COLOR_THEMES: Record<PomodoroColorThemeId, PomodoroThemePalette> = {
  rosso: {
    id: 'rosso',
    label: 'Rosso',
    bgHex: '#8f2424',
    pillBgClass: 'bg-rose-50 hover:bg-rose-100',
    pillBorderClass: 'border-rose-200',
    pillTextClass: 'text-rose-700',
    pillBarClass: 'bg-rose-600',
    swatchClass: 'bg-[#8f2424]'
  },
  azzurro: {
    id: 'azzurro',
    label: 'Azzurro',
    bgHex: '#2c7da0',
    pillBgClass: 'bg-sky-50 hover:bg-sky-100',
    pillBorderClass: 'border-sky-300',
    pillTextClass: 'text-sky-700',
    pillBarClass: 'bg-sky-500',
    swatchClass: 'bg-[#2c7da0]'
  },
  verde: {
    id: 'verde',
    label: 'Verde',
    bgHex: '#2e7d4f',
    pillBgClass: 'bg-emerald-50 hover:bg-emerald-100',
    pillBorderClass: 'border-emerald-300',
    pillTextClass: 'text-emerald-700',
    pillBarClass: 'bg-emerald-600',
    swatchClass: 'bg-[#2e7d4f]'
  },
  blu_scuro: {
    id: 'blu_scuro',
    label: 'Blu scuro',
    bgHex: '#1e3a5f',
    pillBgClass: 'bg-blue-50 hover:bg-blue-100',
    pillBorderClass: 'border-blue-300',
    pillTextClass: 'text-blue-800',
    pillBarClass: 'bg-blue-700',
    swatchClass: 'bg-[#1e3a5f]'
  },
  nero: {
    id: 'nero',
    label: 'Nero',
    bgHex: '#1e293b',
    pillBgClass: 'bg-slate-100 hover:bg-slate-200',
    pillBorderClass: 'border-slate-300',
    pillTextClass: 'text-slate-800',
    pillBarClass: 'bg-slate-800',
    swatchClass: 'bg-[#1e293b]'
  },
  giallo: {
    id: 'giallo',
    label: 'Giallo',
    bgHex: '#b7791f',
    pillBgClass: 'bg-amber-50 hover:bg-amber-100',
    pillBorderClass: 'border-amber-300',
    pillTextClass: 'text-amber-800',
    pillBarClass: 'bg-amber-600',
    swatchClass: 'bg-[#b7791f]'
  },
  rosa: {
    id: 'rosa',
    label: 'Rosa',
    bgHex: '#be185d',
    pillBgClass: 'bg-pink-50 hover:bg-pink-100',
    pillBorderClass: 'border-pink-300',
    pillTextClass: 'text-pink-700',
    pillBarClass: 'bg-pink-600',
    swatchClass: 'bg-[#be185d]'
  },
  viola: {
    id: 'viola',
    label: 'Viola',
    bgHex: '#6b21a8',
    pillBgClass: 'bg-purple-50 hover:bg-purple-100',
    pillBorderClass: 'border-purple-300',
    pillTextClass: 'text-purple-700',
    pillBarClass: 'bg-purple-600',
    swatchClass: 'bg-[#6b21a8]'
  }
};

export const POMODORO_LONG_BREAK_THEME: PomodoroThemePalette = {
  id: 'long_break_green',
  label: 'Verde chiaro',
  bgHex: '#3aa174',
  pillBgClass: 'bg-emerald-50 hover:bg-emerald-100',
  pillBorderClass: 'border-emerald-300',
  pillTextClass: 'text-emerald-700',
  pillBarClass: 'bg-emerald-500',
  swatchClass: 'bg-[#3aa174]'
};

export interface PomodoroSettings {
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  autoStartBreaks: boolean;
  autoStartPomodoros: boolean;
  longBreakInterval: number;
  autoCheckTasks: boolean;
  autoCompleteLinkedTodo: boolean;
  themeColor: PomodoroColorThemeId;
  shortBreakColor?: PomodoroColorThemeId;
  longBreakColor?: PomodoroColorThemeId | 'verde_chiaro';
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  autoStartBreaks: false,
  autoStartPomodoros: false,
  longBreakInterval: 4,
  autoCheckTasks: true,
  autoCompleteLinkedTodo: true,
  themeColor: 'rosso',
  shortBreakColor: 'azzurro',
  longBreakColor: 'verde_chiaro'
};

export function getPomodoroActiveTheme(
  mode: PomodoroMode,
  settings: PomodoroSettings = DEFAULT_POMODORO_SETTINGS
): PomodoroThemePalette {
  if (mode === 'shortBreak') {
    const colorId = settings.shortBreakColor || 'azzurro';
    return POMODORO_COLOR_THEMES[colorId] || POMODORO_COLOR_THEMES.azzurro;
  }
  if (mode === 'longBreak') {
    const colorId = settings.longBreakColor || 'verde_chiaro';
    if (colorId === 'verde_chiaro') {
      return POMODORO_LONG_BREAK_THEME;
    }
    return POMODORO_COLOR_THEMES[colorId] || POMODORO_LONG_BREAK_THEME;
  }
  return POMODORO_COLOR_THEMES[settings.themeColor] || POMODORO_COLOR_THEMES.rosso;
}

export interface PomodoroTask {
  id: string;
  title: string;
  linkedTodoId?: string;
  completedPomos: number;
  targetPomos: number;
  completed: boolean;
}

export function resolveNextActivePomodoroTaskId(
  tasks: PomodoroTask[],
  currentActiveId: string | null
): string | null {
  if (!tasks || tasks.length === 0) return null;
  const currentIdx = currentActiveId
    ? tasks.findIndex((t) => t.id === currentActiveId)
    : -1;
  if (currentIdx >= 0 && !tasks[currentIdx].completed) {
    return tasks[currentIdx].id;
  }
  if (currentIdx >= 0) {
    const after = tasks.slice(currentIdx + 1).find((t) => !t.completed);
    if (after) return after.id;
  }
  const firstPending = tasks.find((t) => !t.completed);
  return firstPending ? firstPending.id : null;
}

export function isBreakMode(mode: PomodoroMode): boolean {
  return mode === 'shortBreak' || mode === 'longBreak';
}

export function getSecondsForMode(
  mode: PomodoroMode,
  settings: PomodoroSettings = DEFAULT_POMODORO_SETTINGS
): number {
  const minutes =
    mode === 'pomodoro'
      ? settings.pomodoroMinutes
      : mode === 'shortBreak'
        ? settings.shortBreakMinutes
        : settings.longBreakMinutes;
  const safeMinutes = Number.isFinite(minutes) ? Math.max(1, Math.min(180, Math.round(minutes))) : 25;
  return safeMinutes * 60;
}

export function getNextPomodoroModeAfterCompletion(
  currentMode: PomodoroMode,
  completedPomodorosInCycle: number,
  settings: PomodoroSettings = DEFAULT_POMODORO_SETTINGS
): { nextMode: PomodoroMode; nextCompletedPomodorosInCycle: number } {
  if (currentMode === 'pomodoro') {
    const nextCount = Math.max(0, completedPomodorosInCycle) + 1;
    const interval = Math.max(1, Math.round(settings.longBreakInterval || 4));
    const nextMode: PomodoroMode = nextCount % interval === 0 ? 'longBreak' : 'shortBreak';
    return { nextMode, nextCompletedPomodorosInCycle: nextCount };
  }
  return {
    nextMode: 'pomodoro',
    nextCompletedPomodorosInCycle: Math.max(0, completedPomodorosInCycle)
  };
}

export function computePomodoroSummary(
  tasks: PomodoroTask[],
  activeRemainingSeconds: number,
  activeMode: PomodoroMode,
  settings: PomodoroSettings = DEFAULT_POMODORO_SETTINGS,
  now: Date = new Date()
): {
  completedPomos: number;
  targetPomos: number;
  finishAtFormatted: string;
  remainingHoursLabel: string;
} {
  let completedPomos = 0;
  let targetPomos = 0;
  let remainingPomos = 0;

  for (const task of tasks) {
    completedPomos += Math.max(0, task.completedPomos || 0);
    targetPomos += Math.max(1, task.targetPomos || 1);
    if (!task.completed) {
      remainingPomos += Math.max(0, (task.targetPomos || 1) - (task.completedPomos || 0));
    }
  }

  const pomoSecs = getSecondsForMode('pomodoro', settings);
  const clampedActive = Math.max(0, activeRemainingSeconds);
  let totalSecondsLeft = 0;
  if (tasks.length === 0) {
    totalSecondsLeft = clampedActive;
  } else if (remainingPomos > 0) {
    totalSecondsLeft =
      activeMode === 'pomodoro'
        ? clampedActive + Math.max(0, remainingPomos - 1) * pomoSecs
        : clampedActive + remainingPomos * pomoSecs;
  }

  const finishAt = new Date(now.getTime() + totalSecondsLeft * 1000);
  const finishAtFormatted = `${String(finishAt.getHours()).padStart(2, '0')}:${String(
    finishAt.getMinutes()
  ).padStart(2, '0')}`;
  const remainingHoursLabel = `${(totalSecondsLeft / 3600).toFixed(1)}h`;

  return {
    completedPomos,
    targetPomos,
    finishAtFormatted,
    remainingHoursLabel
  };
}
