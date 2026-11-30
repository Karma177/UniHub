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
