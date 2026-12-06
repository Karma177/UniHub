import React, { useState, useEffect } from 'react';
import { UniHubHeader, ExtensionView } from './UniHubHeader';
import { UnifiedCalendarView } from './UnifiedCalendarView';
import { UnifiedNotificationsView } from './UnifiedNotificationsView';
import { TodoListView } from './TodoListView';
import { ClipboardView } from './ClipboardView';
import { PomodoroView } from './PomodoroView';
import { SourcesModal } from './SourcesModal';
import { AuthModal, SyncedPayloadData } from './AuthModal';
import { WelcomeScreen } from './WelcomeScreen';
import { AiScanReviewModal } from './AiScanReviewModal';
import {
  DEFAULT_POMODORO_SETTINGS,
  POMODORO_RUNTIME_STORAGE_KEY,
  type PomodoroMode,
  type PomodoroRuntimeSnapshot,
  type PomodoroSettings,
  type PomodoroState,
  type PomodoroTask,
  applyCompletedPomodorosToTasks,
  createInitialPomodoroState,
  getNextPomodoroModeAfterCompletion,
  getPomodoroActiveTheme,
  getSecondsForMode,
  isBreakMode,
  rehydratePomodoroRuntime,
  resolveNextActivePomodoroTaskId,
  stopPomodoro,
  tickPomodoro
} from '../../utils/pomodoro';
import {
  syncEventToGoogleCalendar,
  updateGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  getLinkedGoogleEventId,
  runWithGoogleTokenRefresh
} from '../../utils/googleCalendar';
import { getAuthToken, getApiBaseUrl } from '../../utils/apiClient';
import { getInitialStorageItem, getStorageItem, setStorageItem, removeStorageItem } from '../../utils/extensionStorage';
import { expandAiDetectedEvent } from '../../utils/recurrenceUtils';
import {
  filterAllowedNotifications,
  mergeNotifications,
  reconcileSyncedEvents
} from '../../utils/syncNotifications';
import {
  CalendarEvent,
  UnifiedNotification,
  TodoItem,
  ClipboardSnippet,
  CalendarSourceState,
  AiScanResult,
  AiDetectedEvent
} from '../../types';

interface UniHubExtensionPanelProps {
  events: CalendarEvent[];
  setEvents: React.Dispatch<React.SetStateAction<CalendarEvent[]>>;
  notifications: UnifiedNotification[];
  setNotifications: React.Dispatch<React.SetStateAction<UnifiedNotification[]>>;
  todos: TodoItem[];
  setTodos: React.Dispatch<React.SetStateAction<TodoItem[]>>;
  snippets: ClipboardSnippet[];
  setSnippets: React.Dispatch<React.SetStateAction<ClipboardSnippet[]>>;
  sources: CalendarSourceState;
  setSources: React.Dispatch<React.SetStateAction<CalendarSourceState>>;
  isScanning: boolean;
  onScanRequest: () => void;
  onScanCancel?: () => void;
  scanResult: AiScanResult | null;
  setScanResult: (result: AiScanResult | null) => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
  onToastMessage: (msg: string, action?: { label: string; onClick: () => void }) => void;
  onClosePanel?: () => void;
  onTogglePopout?: () => void;
  isPopup?: boolean;
  initialShowWelcome?: boolean;
  pomodoroTasks?: PomodoroTask[];
  setPomodoroTasks?: React.Dispatch<React.SetStateAction<PomodoroTask[]>>;
  pomodoroSettings?: PomodoroSettings;
  setPomodoroSettings?: React.Dispatch<React.SetStateAction<PomodoroSettings>>;
}

export const UniHubExtensionPanel: React.FC<UniHubExtensionPanelProps> = ({
  events,
  setEvents,
  notifications,
  setNotifications,
  todos,
  setTodos,
  snippets,
  setSnippets,
  sources,
  setSources,
  isScanning,
  onScanRequest,
  onScanCancel,
  scanResult,
  setScanResult,
  geminiApiKey,
  setGeminiApiKey,
  onToastMessage,
  onClosePanel,
  onTogglePopout,
  isPopup = false,
  initialShowWelcome,
  pomodoroTasks: externalPomodoroTasks,
  setPomodoroTasks: externalSetPomodoroTasks,
  pomodoroSettings: externalPomodoroSettings,
  setPomodoroSettings: externalSetPomodoroSettings
}) => {
  const [activeScreen, setActiveScreen] = useState<ExtensionView>('calendar');
  const [lastNonPomodoroScreen, setLastNonPomodoroScreen] = useState<ExtensionView>('calendar');
  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showWelcome, setShowWelcome] = useState<boolean>(Boolean(initialShowWelcome));

  const [internalPomodoroSettings, setInternalPomodoroSettings] = useState<PomodoroSettings>(
    DEFAULT_POMODORO_SETTINGS
  );
  const pomodoroSettings = externalPomodoroSettings ?? internalPomodoroSettings;
  const setPomodoroSettings = externalSetPomodoroSettings ?? setInternalPomodoroSettings;

  const [internalPomodoroTasks, setInternalPomodoroTasks] = useState<PomodoroTask[]>([]);
  const pomodoroTasks = externalPomodoroTasks ?? internalPomodoroTasks;
  const setPomodoroTasks = externalSetPomodoroTasks ?? setInternalPomodoroTasks;

  const initialPomodoroSyncRef = React.useRef<{
    snapshot: PomodoroRuntimeSnapshot | null;
    rehydrated: ReturnType<typeof rehydratePomodoroRuntime>;
  } | null>(null);
  if (initialPomodoroSyncRef.current === null) {
    const syncSnapshot = getInitialStorageItem<PomodoroRuntimeSnapshot | null>(
      POMODORO_RUNTIME_STORAGE_KEY,
      null
    );
    const baseSettings = externalPomodoroSettings ?? DEFAULT_POMODORO_SETTINGS;
    initialPomodoroSyncRef.current = {
      snapshot: syncSnapshot,
      rehydrated: rehydratePomodoroRuntime(syncSnapshot, baseSettings, Date.now())
    };
  }

  const [pomodoroMode, setPomodoroMode] = useState<PomodoroMode>(
    () => initialPomodoroSyncRef.current!.rehydrated.mode
  );
  const [pomodoroState, setPomodoroState] = useState<PomodoroState>(
    () => initialPomodoroSyncRef.current!.rehydrated.state
  );
  const [pomodoroTargetEndTimeMs, setPomodoroTargetEndTimeMs] = useState<number | null>(
    () => initialPomodoroSyncRef.current!.rehydrated.targetEndTimeMs
  );
  const [pomodoroSessionActive, setPomodoroSessionActive] = useState(
    () => initialPomodoroSyncRef.current!.rehydrated.sessionActive
  );
  const [completedPomodorosInCycle, setCompletedPomodorosInCycle] = useState(
    () => initialPomodoroSyncRef.current!.rehydrated.completedPomodorosInCycle
  );
  const [activePomodoroTaskId, setActivePomodoroTaskId] = useState<string | null>(
    () => initialPomodoroSyncRef.current!.rehydrated.activeTaskId
  );
  const pomodoroRuntimeReadyRef = React.useRef(false);

  const persistPomodoroRuntimeSnapshot = React.useCallback(
    (next: {
      mode: PomodoroMode;
      isRunning: boolean;
      remainingSeconds: number;
      totalSeconds: number;
      targetEndTimeMs: number | null;
      sessionActive: boolean;
      completedPomodorosInCycle: number;
      activeTaskId: string | null;
    }) => {
      const snapshot: PomodoroRuntimeSnapshot = {
        ...next,
        updatedAtMs: Date.now()
      };
      setStorageItem(POMODORO_RUNTIME_STORAGE_KEY, snapshot).catch(() => {});
    },
    []
  );

  useEffect(() => {
    if (externalPomodoroSettings !== undefined && externalPomodoroTasks !== undefined) return;
    if (typeof window === 'undefined') return;
    try {
      if (externalPomodoroSettings === undefined) {
        const savedSettingsRaw = window.localStorage.getItem('unihub_pomodoro_settings');
        if (savedSettingsRaw) {
          const parsed = JSON.parse(savedSettingsRaw) as Partial<PomodoroSettings>;
          const merged: PomodoroSettings = {
            ...DEFAULT_POMODORO_SETTINGS,
            ...parsed
          };
          setInternalPomodoroSettings(merged);
          const curSnapshot = getInitialStorageItem<PomodoroRuntimeSnapshot | null>(
            POMODORO_RUNTIME_STORAGE_KEY,
            null
          );
          if (!curSnapshot) {
            setPomodoroState(createInitialPomodoroState(getSecondsForMode('pomodoro', merged)));
          }
        }
      }
      if (externalPomodoroTasks === undefined) {
        const savedTasksRaw = window.localStorage.getItem('unihub_pomodoro_tasks');
        if (savedTasksRaw) {
          const parsedTasks = JSON.parse(savedTasksRaw) as PomodoroTask[];
          if (Array.isArray(parsedTasks)) {
            setInternalPomodoroTasks(parsedTasks);
          }
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  useEffect(() => {
    if (externalPomodoroSettings !== undefined) return;
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('unihub_pomodoro_settings', JSON.stringify(pomodoroSettings));
    } catch {
      // Ignore storage write errors
    }
  }, [pomodoroSettings, externalPomodoroSettings]);

  useEffect(() => {
    if (externalPomodoroTasks !== undefined) return;
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('unihub_pomodoro_tasks', JSON.stringify(pomodoroTasks));
    } catch {
      // Ignore storage write errors
    }
  }, [pomodoroTasks, externalPomodoroTasks]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [storageRuntime, storageSettings] = await Promise.all([
          getStorageItem<PomodoroRuntimeSnapshot | null>(POMODORO_RUNTIME_STORAGE_KEY, null),
          getStorageItem<Partial<PomodoroSettings> | null>('unihub_pomodoro_settings', null)
        ]);
        if (!active) return;

        const effectiveSettings: PomodoroSettings = storageSettings
          ? { ...DEFAULT_POMODORO_SETTINGS, ...storageSettings }
          : pomodoroSettings;

        const syncSnapshot = initialPomodoroSyncRef.current?.snapshot ?? null;
        const chosenSnapshot =
          storageRuntime &&
          (!syncSnapshot || (storageRuntime.updatedAtMs || 0) >= (syncSnapshot.updatedAtMs || 0))
            ? storageRuntime
            : syncSnapshot;

        const rehydrated = rehydratePomodoroRuntime(chosenSnapshot, effectiveSettings, Date.now());
        if (chosenSnapshot) {
          setPomodoroMode(rehydrated.mode);
          setPomodoroState(rehydrated.state);
          setPomodoroTargetEndTimeMs(rehydrated.targetEndTimeMs);
          setPomodoroSessionActive(rehydrated.sessionActive);
          setCompletedPomodorosInCycle(rehydrated.completedPomodorosInCycle);
          setActivePomodoroTaskId(rehydrated.activeTaskId);

          if (rehydrated.completedPomodorosDelta > 0) {
            setPomodoroTasks((currentTasks) => {
              const { nextTasks, nextActiveTaskId, newlyReachedTargetTasks } =
                applyCompletedPomodorosToTasks(
                  currentTasks,
                  rehydrated.completedPomodorosDelta,
                  rehydrated.activeTaskId,
                  effectiveSettings.autoCheckTasks
                );
              setActivePomodoroTaskId(nextActiveTaskId);
              if (effectiveSettings.autoCompleteLinkedTodo) {
                for (const reached of newlyReachedTargetTasks) {
                  completeLinkedTodoIfConfigured(reached);
                }
              }
              return nextTasks;
            });
            onToastMessage(
              rehydrated.completedPomodorosDelta === 1
                ? 'Pomodoro completato mentre l’estensione era chiusa!'
                : `${rehydrated.completedPomodorosDelta} Pomodori completati mentre l’estensione era chiusa!`
            );
          } else if (rehydrated.lastCompletedPhase) {
            onToastMessage('Pausa terminata! Pronto per il prossimo Pomodoro.');
          }

          if (rehydrated.lastCompletedPhase !== null || rehydrated.state.isRunning !== chosenSnapshot.isRunning) {
            persistPomodoroRuntimeSnapshot({
              mode: rehydrated.mode,
              isRunning: rehydrated.state.isRunning,
              remainingSeconds: rehydrated.state.remainingSeconds,
              totalSeconds: rehydrated.state.totalSeconds,
              targetEndTimeMs: rehydrated.targetEndTimeMs,
              sessionActive: rehydrated.sessionActive,
              completedPomodorosInCycle: rehydrated.completedPomodorosInCycle,
              activeTaskId: rehydrated.activeTaskId
            });
          }
        }
      } catch {
        // Ignore storage read errors
      } finally {
        if (active) {
          pomodoroRuntimeReadyRef.current = true;
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!pomodoroRuntimeReadyRef.current) return;
    persistPomodoroRuntimeSnapshot({
      mode: pomodoroMode,
      isRunning: pomodoroState.isRunning,
      remainingSeconds: pomodoroState.remainingSeconds,
      totalSeconds: pomodoroState.totalSeconds,
      targetEndTimeMs: pomodoroTargetEndTimeMs,
      sessionActive: pomodoroSessionActive,
      completedPomodorosInCycle,
      activeTaskId: activePomodoroTaskId
    });
  }, [
    pomodoroMode,
    pomodoroState.isRunning,
    pomodoroState.totalSeconds,
    pomodoroTargetEndTimeMs,
    pomodoroSessionActive,
    completedPomodorosInCycle,
    activePomodoroTaskId,
    persistPomodoroRuntimeSnapshot
  ]);

  useEffect(() => {
    if (!pomodoroState.isRunning && !pomodoroSessionActive) {
      const secs = getSecondsForMode(pomodoroMode, pomodoroSettings);
      setPomodoroState((prev) =>
        prev.totalSeconds !== secs && !prev.isRunning
          ? createInitialPomodoroState(secs)
          : prev
      );
    }
  }, [pomodoroSettings.pomodoroMinutes, pomodoroSettings.shortBreakMinutes, pomodoroSettings.longBreakMinutes]);

  useEffect(() => {
    if (!pomodoroState.isRunning) return;
    const syncRemainingFromClock = () => {
      if (pomodoroTargetEndTimeMs && Number.isFinite(pomodoroTargetEndTimeMs)) {
        const rem = Math.max(0, Math.ceil((pomodoroTargetEndTimeMs - Date.now()) / 1000));
        setPomodoroState((prev) => {
          if (!prev.isRunning) return prev;
          if (rem <= 0) {
            return { ...prev, isRunning: false, remainingSeconds: 0 };
          }
          if (prev.remainingSeconds === rem) return prev;
          return { ...prev, remainingSeconds: rem };
        });
        return;
      }
      setPomodoroState((prev) => tickPomodoro(prev));
    };

    syncRemainingFromClock();
    const intervalId = window.setInterval(syncRemainingFromClock, 500);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncRemainingFromClock();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      window.clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [pomodoroState.isRunning, pomodoroTargetEndTimeMs]);

  const completeLinkedTodoIfConfigured = (task: PomodoroTask) => {
    if (!pomodoroSettings.autoCompleteLinkedTodo || !task.linkedTodoId) return;
    const linkedTodo = todos.find((td) => td.id === task.linkedTodoId);
    if (linkedTodo && !linkedTodo.completed) {
      handleToggleTodo(linkedTodo.id);
    }
  };

  const maybeClearSessionIfAllTasksCompleted = (nextTasks: PomodoroTask[]) => {
    if (nextTasks.length > 0 && nextTasks.every((t) => t.completed)) {
      setPomodoroTargetEndTimeMs(null);
      setPomodoroSessionActive(false);
      setPomodoroState((prev) => ({ ...prev, isRunning: false }));
    }
  };

  const recordCompletedPomodoroOnActiveTask = () => {
    const targetTask =
      pomodoroTasks.find((t) => t.id === activePomodoroTaskId) ??
      pomodoroTasks.find((t) => !t.completed) ??
      null;

    if (!targetTask) return pomodoroTasks;

    const nextCompletedPomos = targetTask.completedPomos + 1;
    const reachedTarget = nextCompletedPomos >= targetTask.targetPomos;
    const shouldCompleteTask = pomodoroSettings.autoCheckTasks && reachedTarget;

    const nextTasks = pomodoroTasks.map((task) =>
      task.id === targetTask.id
        ? {
            ...task,
            completedPomos: nextCompletedPomos,
            completed: shouldCompleteTask ? true : task.completed
          }
        : task
    );
    setPomodoroTasks(nextTasks);
    setActivePomodoroTaskId(resolveNextActivePomodoroTaskId(nextTasks, targetTask.id));

    if (reachedTarget) {
      completeLinkedTodoIfConfigured(targetTask);
    }
    return nextTasks;
  };

  useEffect(() => {
    if (
      pomodoroState.isRunning ||
      pomodoroState.remainingSeconds !== 0 ||
      pomodoroState.totalSeconds <= 0
    ) {
      return;
    }

    let updatedTasks = pomodoroTasks;
    if (pomodoroMode === 'pomodoro') {
      updatedTasks = recordCompletedPomodoroOnActiveTask();
      onToastMessage('Pomodoro completato! È il momento della pausa.');
    } else {
      onToastMessage('Pausa terminata! Pronto per il prossimo Pomodoro.');
    }

    const { nextMode, nextCompletedPomodorosInCycle } = getNextPomodoroModeAfterCompletion(
      pomodoroMode,
      completedPomodorosInCycle,
      pomodoroSettings
    );
    const nextSeconds = getSecondsForMode(nextMode, pomodoroSettings);
    const shouldAutoStart = isBreakMode(nextMode)
      ? pomodoroSettings.autoStartBreaks
      : pomodoroSettings.autoStartPomodoros;

    const allDoneAfterBreak =
      isBreakMode(pomodoroMode) &&
      updatedTasks.length > 0 &&
      updatedTasks.every((t) => t.completed);

    const nextIsRunning = allDoneAfterBreak ? false : shouldAutoStart;
    const nextEndMs = nextIsRunning ? Date.now() + nextSeconds * 1000 : null;

    setCompletedPomodorosInCycle(nextCompletedPomodorosInCycle);
    setPomodoroMode(nextMode);
    setPomodoroSessionActive(!allDoneAfterBreak);
    setPomodoroTargetEndTimeMs(nextEndMs);
    setPomodoroState({
      isRunning: nextIsRunning,
      remainingSeconds: nextSeconds,
      totalSeconds: nextSeconds
    });
  }, [
    pomodoroState.isRunning,
    pomodoroState.remainingSeconds,
    pomodoroState.totalSeconds,
    pomodoroMode,
    completedPomodorosInCycle,
    pomodoroSettings,
    pomodoroTasks,
    activePomodoroTaskId,
    todos
  ]);

  const handleOpenPomodoroView = () => {
    if (activeScreen !== 'pomodoro') {
      setLastNonPomodoroScreen(activeScreen === 'notifications' ? 'calendar' : activeScreen);
    }
    setActiveScreen('pomodoro');
  };

  const handleBackFromPomodoro = () => {
    setActiveScreen(
      lastNonPomodoroScreen === 'pomodoro' ? 'calendar' : lastNonPomodoroScreen
    );
  };

  const handleSwitchPomodoroMode = (nextMode: PomodoroMode) => {
    const secs = getSecondsForMode(nextMode, pomodoroSettings);
    setPomodoroTargetEndTimeMs(null);
    setPomodoroMode(nextMode);
    setPomodoroState(stopPomodoro(secs));
  };

  const handleTogglePomodoroStartPause = () => {
    if (pomodoroState.isRunning) {
      const exactRemaining =
        pomodoroTargetEndTimeMs && Number.isFinite(pomodoroTargetEndTimeMs)
          ? Math.max(1, Math.min(pomodoroState.totalSeconds, Math.ceil((pomodoroTargetEndTimeMs - Date.now()) / 1000)))
          : pomodoroState.remainingSeconds;
      setPomodoroTargetEndTimeMs(null);
      setPomodoroState((prev) => ({
        ...prev,
        isRunning: false,
        remainingSeconds: exactRemaining
      }));
    } else {
      const secsToRun = Math.max(1, pomodoroState.remainingSeconds);
      const nextEndMs = Date.now() + secsToRun * 1000;
      setPomodoroSessionActive(true);
      setPomodoroTargetEndTimeMs(nextEndMs);
      setPomodoroState((prev) => ({
        ...prev,
        isRunning: true,
        remainingSeconds: secsToRun
      }));
    }
  };

  const handleResetPomodoroTimer = () => {
    const secs = getSecondsForMode(pomodoroMode, pomodoroSettings);
    setPomodoroTargetEndTimeMs(null);
    setPomodoroSessionActive(false);
    setPomodoroState(stopPomodoro(secs));
  };

  const handleSkipPomodoroPhase = () => {
    let updatedTasks = pomodoroTasks;
    if (pomodoroMode === 'pomodoro') {
      updatedTasks = recordCompletedPomodoroOnActiveTask();
    }

    const { nextMode, nextCompletedPomodorosInCycle } = getNextPomodoroModeAfterCompletion(
      pomodoroMode,
      completedPomodorosInCycle,
      pomodoroSettings
    );
    const secs = getSecondsForMode(nextMode, pomodoroSettings);
    const allDoneAfterBreak =
      isBreakMode(pomodoroMode) &&
      updatedTasks.length > 0 &&
      updatedTasks.every((t) => t.completed);

    setPomodoroTargetEndTimeMs(null);
    setCompletedPomodorosInCycle(nextCompletedPomodorosInCycle);
    setPomodoroMode(nextMode);
    setPomodoroSessionActive(!allDoneAfterBreak);
    setPomodoroState(stopPomodoro(secs));
  };

  const handleUpdatePomodoroSettings = (nextSettings: PomodoroSettings) => {
    setPomodoroSettings(nextSettings);
    if (!pomodoroState.isRunning) {
      const secs = getSecondsForMode(pomodoroMode, nextSettings);
      setPomodoroState(stopPomodoro(secs));
    }
  };

  const handleAddPomodoroTask = (title: string, targetPomos: number, linkedTodoId?: string) => {
    const newTask: PomodoroTask = {
      id: `pomo-task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      linkedTodoId,
      completedPomos: 0,
      targetPomos: Math.max(1, targetPomos),
      completed: false
    };
    setPomodoroTasks((prev) => [...prev, newTask]);
    setActivePomodoroTaskId((prevId) => prevId ?? newTask.id);
  };

  const handleTogglePomodoroTaskComplete = (taskId: string) => {
    const nextTasks = pomodoroTasks.map((task) => {
      if (task.id !== taskId) return task;
      const nextCompleted = !task.completed;
      if (nextCompleted) {
        completeLinkedTodoIfConfigured(task);
      }
      return { ...task, completed: nextCompleted };
    });
    setPomodoroTasks(nextTasks);
    setActivePomodoroTaskId(
      resolveNextActivePomodoroTaskId(
        nextTasks,
        activePomodoroTaskId ?? taskId
      )
    );
    maybeClearSessionIfAllTasksCompleted(nextTasks);
  };

  const handleUpdatePomodoroTask = (
    taskId: string,
    updates: { title: string; completedPomos: number; targetPomos: number }
  ) => {
    const nextTasks = pomodoroTasks.map((task) => {
      if (task.id !== taskId) return task;
      const reachedTarget = updates.completedPomos >= updates.targetPomos;
      const nextCompleted =
        pomodoroSettings.autoCheckTasks && reachedTarget ? true : task.completed;
      if (reachedTarget) {
        completeLinkedTodoIfConfigured(task);
      }
      return {
        ...task,
        title: updates.title,
        completedPomos: Math.max(0, updates.completedPomos),
        targetPomos: Math.max(1, updates.targetPomos),
        completed: nextCompleted
      };
    });
    setPomodoroTasks(nextTasks);
    setActivePomodoroTaskId(
      resolveNextActivePomodoroTaskId(nextTasks, activePomodoroTaskId ?? taskId)
    );
    maybeClearSessionIfAllTasksCompleted(nextTasks);
  };

  const handleDeletePomodoroTask = (taskId: string) => {
    const nextTasks = pomodoroTasks.filter((task) => task.id !== taskId);
    setPomodoroTasks(nextTasks);
    setActivePomodoroTaskId(resolveNextActivePomodoroTaskId(nextTasks, activePomodoroTaskId === taskId ? null : activePomodoroTaskId));
    if (nextTasks.length === 0 || nextTasks.every((t) => t.completed)) {
      setPomodoroSessionActive(false);
    }
  };

  const handleClearFinishedPomodoroTasks = () => {
    const nextTasks = pomodoroTasks.filter((task) => !task.completed);
    setPomodoroTasks(nextTasks);
    setActivePomodoroTaskId(resolveNextActivePomodoroTaskId(nextTasks, activePomodoroTaskId));
    if (nextTasks.length === 0) {
      setPomodoroSessionActive(false);
    }
  };

  const handleClearAllPomodoroTasks = () => {
    setPomodoroTasks([]);
    setActivePomodoroTaskId(null);
    setPomodoroSessionActive(false);
  };

  useEffect(() => {
    if (initialShowWelcome !== undefined) return;
    let active = true;
    (async () => {
      try {
        const [token, onboardingDone] = await Promise.all([
          getAuthToken(),
          getStorageItem<string>('unihub_onboarding_done', '')
        ]);
        if (!active) return;
        setIsLoggedIn(Boolean(token));
        if (token) {
          if (!onboardingDone) {
            await setStorageItem('unihub_onboarding_done', 'auth');
          }
          setShowWelcome(false);
        } else if (!onboardingDone) {
          setShowWelcome(true);
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, [initialShowWelcome]);

  const applySyncedData = (data: SyncedPayloadData, toastText: string = 'Dati sincronizzati con il database!') => {
    if (data.events) {
      setEvents(data.events);
      try { localStorage.setItem('unihub_events', JSON.stringify(data.events)); } catch {}
      setStorageItem('unihub_events', JSON.stringify(data.events)).catch(() => {});
    }
    if (data.todos) {
      setTodos(data.todos);
      try { localStorage.setItem('unihub_todos', JSON.stringify(data.todos)); } catch {}
      setStorageItem('unihub_todos', JSON.stringify(data.todos)).catch(() => {});
    }
    if (data.snippets) {
      setSnippets(data.snippets);
      try { localStorage.setItem('unihub_snippets', JSON.stringify(data.snippets)); } catch {}
      setStorageItem('unihub_snippets', JSON.stringify(data.snippets)).catch(() => {});
    }
    if (data.pomodoroTasks) {
      setPomodoroTasks(data.pomodoroTasks);
      try { localStorage.setItem('unihub_pomodoro_tasks', JSON.stringify(data.pomodoroTasks)); } catch {}
      setStorageItem('unihub_pomodoro_tasks', JSON.stringify(data.pomodoroTasks)).catch(() => {});
    }
    if (data.pomodoroSettings) {
      const mergedPomoSettings = { ...DEFAULT_POMODORO_SETTINGS, ...data.pomodoroSettings };
      setPomodoroSettings(mergedPomoSettings);
      try { localStorage.setItem('unihub_pomodoro_settings', JSON.stringify(mergedPomoSettings)); } catch {}
      setStorageItem('unihub_pomodoro_settings', JSON.stringify(mergedPomoSettings)).catch(() => {});
    }
    if (data.preferences?.gemini_api_key !== undefined) {
      const keyVal = data.preferences.gemini_api_key || '';
      setGeminiApiKey(keyVal);
      try { localStorage.setItem('unihub_gemini_key', keyVal); } catch {}
      setStorageItem('unihub_gemini_key', keyVal).catch(() => {});
    }
    if (data.authTokens) {
      setSources(prev => {
        const next: CalendarSourceState = {
          ...prev,
          googleConnected: Boolean(data.authTokens.google_connected),
          googleAccountEmail: data.authTokens.google_account_email || undefined,
          googleAccessToken: data.authTokens.google_access_token || undefined,
          unipiAgendaMockConnected: Boolean(data.authTokens.unipi_agenda_connected),
          icsFeeds: Array.isArray(data.authTokens.ics_feeds) ? data.authTokens.ics_feeds : prev.icsFeeds
        };
        try { localStorage.setItem('unihub_sources', JSON.stringify(next)); } catch {}
        setStorageItem('unihub_sources', JSON.stringify(next)).catch(() => {});
        return next;
      });
    }
    onToastMessage(toastText);
  };

  const handleLoggedOut = () => {
    setEvents([]);
    setTodos([]);
    setSnippets([]);
    setNotifications([]);
    setPomodoroTasks([]);
    setPomodoroSettings(DEFAULT_POMODORO_SETTINGS);
    setPomodoroTargetEndTimeMs(null);
    setPomodoroSessionActive(false);
    setPomodoroState(createInitialPomodoroState(getSecondsForMode('pomodoro', DEFAULT_POMODORO_SETTINGS)));
    setSources({
      googleConnected: false,
      googleAccountEmail: undefined,
      googleAccessToken: undefined,
      icsFeeds: [],
      unipiAgendaMockConnected: false
    });
    setGeminiApiKey('');
    setActiveScreen('calendar');
    setIsLoggedIn(false);
    setShowAuthModal(false);
    setShowWelcome(true);
    for (const key of [
      'unihub_events',
      'unihub_todos',
      'unihub_snippets',
      'unihub_notifications',
      'unihub_pomodoro_tasks',
      'unihub_pomodoro_settings',
      POMODORO_RUNTIME_STORAGE_KEY,
      'unihub_sources',
      'unihub_gemini_key',
      'unihub_onboarding_done'
    ]) {
      removeStorageItem(key).catch(() => {});
    }
    onToastMessage('Disconnesso. Dati locali azzerati.');
  };

  // Filter out Alice, Valutami and removed Moodle notifications
  const allowedNotifications = filterAllowedNotifications(notifications);

  // Counts
  const unreadNotificationsCount = allowedNotifications.filter(n => !n.isRead).length;
  const pendingTodosCount = todos.filter(t => !t.completed).length;

  const executeGoogleMutation = async <T,>(
    operation: (token: string) => Promise<T>,
    interactiveFallback = true
  ): Promise<T> => {
    return runWithGoogleTokenRefresh({
      accessToken: sources.googleAccessToken,
      googleConnected: sources.googleConnected,
      loginHint: sources.googleAccountEmail,
      interactiveFallback,
      onTokenRefreshed: (auth) => {
        setSources(prev => ({
          ...prev,
          googleConnected: true,
          googleAccessToken: auth.accessToken,
          googleAccountEmail: auth.email || prev.googleAccountEmail
        }));
      },
      operation
    });
  };

  const eventsDifferForGoogle = (a: CalendarEvent, b: CalendarEvent): boolean =>
    a.title !== b.title ||
    a.start !== b.start ||
    (a.end || '') !== (b.end || '') ||
    (a.location || '') !== (b.location || '') ||
    a.category !== b.category ||
    (a.description || '') !== (b.description || '') ||
    (a.course || '') !== (b.course || '');

  // Calendar handlers
  const handleAddEvent = (newEvent: CalendarEvent) => {
    const linkedGoogleId = getLinkedGoogleEventId(newEvent);
    const shouldPushToGoogle =
      sources.googleConnected && newEvent.syncToGoogle !== false && !linkedGoogleId;
    const eventToStore: CalendarEvent = shouldPushToGoogle
      ? { ...newEvent, syncToGoogle: true }
      : newEvent;

    setEvents(prev => [eventToStore, ...prev]);
    if (shouldPushToGoogle) {
      void syncCreatedEventsWithGoogle([eventToStore], `Evento "${eventToStore.title}" aggiunto`);
    } else {
      onToastMessage(`Evento "${newEvent.title}" aggiunto al calendario UniHub.`);
    }
  };

  const handleAddEvents = (newEvents: CalendarEvent[]) => {
    if (newEvents.length === 0) return;
    const eventsToStore = newEvents.map(ev =>
      sources.googleConnected && ev.syncToGoogle !== false && !getLinkedGoogleEventId(ev)
        ? { ...ev, syncToGoogle: true }
        : ev
    );
    setEvents(prev => [...eventsToStore, ...prev]);

    const label =
      eventsToStore.length === 1
        ? `Evento "${eventsToStore[0].title}" aggiunto`
        : `Aggiunti ${eventsToStore.length} eventi "${eventsToStore[0].title}"`;

    const toPush = eventsToStore.filter(
      ev => ev.syncToGoogle && !getLinkedGoogleEventId(ev)
    );
    if (sources.googleConnected && toPush.length > 0) {
      void syncCreatedEventsWithGoogle(toPush, label);
    } else {
      onToastMessage(`${label} al calendario UniHub.`);
    }
  };

  const handleUpdateEvent = (updatedEvent: CalendarEvent) => {
    const prevEv = events.find(e => e.id === updatedEvent.id);
    const linkedGoogleId =
      getLinkedGoogleEventId(updatedEvent) || getLinkedGoogleEventId(prevEv);
    const normalizedEvent: CalendarEvent = {
      ...updatedEvent,
      ...(linkedGoogleId
        ? { googleEventId: linkedGoogleId, syncToGoogle: true }
        : prevEv?.syncToGoogle && updatedEvent.syncToGoogle === undefined
          ? { syncToGoogle: true }
          : {})
    };

    setEvents(prev => prev.map(e => (e.id === updatedEvent.id ? normalizedEvent : e)));

    if (sources.googleConnected && (linkedGoogleId || normalizedEvent.syncToGoogle)) {
      void (async () => {
        try {
          if (linkedGoogleId) {
            await executeGoogleMutation((token) =>
              updateGoogleCalendarEvent(normalizedEvent, token)
            );
          } else {
            const res = await executeGoogleMutation((token) =>
              syncEventToGoogleCalendar(normalizedEvent, token)
            );
            if (res.googleEventId) {
              setEvents(prev =>
                prev.map(e =>
                  e.id === normalizedEvent.id
                    ? { ...e, googleEventId: res.googleEventId, syncToGoogle: true }
                    : e
                )
              );
            }
          }
          onToastMessage(`Evento "${normalizedEvent.title}" aggiornato e sincronizzato con Google.`);
        } catch (err: any) {
          console.warn('[Google Calendar Sync Update]', err?.message || err);
          onToastMessage(
            `Evento aggiornato su UniHub (Errore Google: ${err?.message || 'riprova'})`
          );
        }
      })();
    } else {
      onToastMessage(`Evento "${updatedEvent.title}" aggiornato.`);
    }
  };

  const handleUpdateEvents = (nextAllEvents: CalendarEvent[], title?: string) => {
    const prevEventsSnapshot = events;
    const prevById = new Map<string, CalendarEvent>();
    for (const ev of prevEventsSnapshot) {
      prevById.set(ev.id, ev);
    }

    const normalizedNextAll = nextAllEvents.map(ev => {
      const prev = prevById.get(ev.id);
      const linkedGoogleId = getLinkedGoogleEventId(ev) || getLinkedGoogleEventId(prev);
      return linkedGoogleId
        ? { ...ev, googleEventId: linkedGoogleId, syncToGoogle: true }
        : prev?.syncToGoogle && ev.syncToGoogle === undefined
          ? { ...ev, syncToGoogle: true }
          : ev;
    });

    setEvents(normalizedNextAll);
    onToastMessage(title ? `Serie "${title}" aggiornata.` : 'Eventi aggiornati.');

    if (!sources.googleConnected) return;

    const nextById = new Map<string, CalendarEvent>();
    for (const ev of normalizedNextAll) {
      nextById.set(ev.id, ev);
    }

    const deletedGoogleEvents = prevEventsSnapshot.filter(
      ev => !nextById.has(ev.id) && Boolean(getLinkedGoogleEventId(ev))
    );
    const updatedGoogleEvents = normalizedNextAll.filter(ev => {
      const prev = prevById.get(ev.id);
      return Boolean(prev && getLinkedGoogleEventId(ev) && eventsDifferForGoogle(prev, ev));
    });
    const addedSeriesEvents = normalizedNextAll.filter(
      ev =>
        !prevById.has(ev.id) &&
        !getLinkedGoogleEventId(ev) &&
        ev.syncToGoogle !== false
    );

    if (
      deletedGoogleEvents.length === 0 &&
      updatedGoogleEvents.length === 0 &&
      addedSeriesEvents.length === 0
    ) {
      return;
    }

    void (async () => {
      try {
        const createdGoogleIds = new Map<string, string>();
        await executeGoogleMutation(async (token) => {
          for (const ev of deletedGoogleEvents) {
            await deleteGoogleCalendarEvent(ev, token);
          }
          for (const ev of updatedGoogleEvents) {
            await updateGoogleCalendarEvent(ev, token);
          }
          for (const ev of addedSeriesEvents) {
            const res = await syncEventToGoogleCalendar(ev, token);
            if (res.googleEventId) {
              createdGoogleIds.set(ev.id, res.googleEventId);
            }
          }
        });
        if (createdGoogleIds.size > 0) {
          setEvents(prev =>
            prev.map(e =>
              createdGoogleIds.has(e.id)
                ? { ...e, googleEventId: createdGoogleIds.get(e.id), syncToGoogle: true }
                : e
            )
          );
        }
      } catch (err: any) {
        console.warn('[Google Calendar Sync Series]', err?.message || err);
        onToastMessage(`Serie aggiornata su UniHub (Errore Google: ${err?.message || 'riprova'})`);
      }
    })();
  };

  const handleDeleteEvent = (id: string) => {
    const existing = events.find(e => e.id === id);
    setEvents(prev => prev.filter(e => e.id !== id));
    onToastMessage('Evento rimosso dal calendario.');
    if (existing && getLinkedGoogleEventId(existing) && sources.googleConnected) {
      executeGoogleMutation((token) => deleteGoogleCalendarEvent(existing, token)).catch((err) => {
        console.warn('[Google Calendar Sync Delete]', err?.message || err);
        onToastMessage(`Evento rimosso su UniHub (Errore Google: ${err?.message || 'riprova'})`);
      });
    }
  };

  // Notification handlers
  const handleMarkNotificationRead = (id: string) => {
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    onToastMessage('Tutti gli avvisi segnati come letti.');
  };

  const handleCreateTodoFromNotification = (notif: UnifiedNotification) => {
    const newTodo: TodoItem = {
      id: 'todo-' + Math.random().toString(36).substring(2, 9),
      text: notif.suggestedAction?.payload?.text || notif.title,
      course: notif.course || notif.portal,
      priority: 'media',
      completed: false,
      createdAt: new Date().toISOString()
    };
    setTodos(prev => [newTodo, ...prev]);
    handleMarkNotificationRead(notif.id);
    onToastMessage(`Attività creata da avviso: "${newTodo.text}"`);
    setActiveScreen('todos');
  };

  const handleAddEventFromNotification = (notif: UnifiedNotification) => {
    if (notif.suggestedAction?.payload) {
      const p = notif.suggestedAction.payload;
      const existingById = p.id ? events.find(e => e.id === p.id) : undefined;
      if (existingById) {
        handleUpdateEvent({
          ...existingById,
          ...p,
          id: existingById.id,
          source: existingById.source
        });
        handleMarkNotificationRead(notif.id);
        return;
      }

      const newEvt: CalendarEvent = {
        id: p.id || ('evt-' + Math.random().toString(36).substring(2, 9)),
        title: p.title || notif.title,
        course: p.course || notif.course,
        start: p.start || new Date().toISOString(),
        end: p.end || new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        location: p.location || 'Polo Universitario',
        category: p.category || 'prova_itinere',
        source: p.source || 'unihub'
      };
      handleAddEvent(newEvt);
      handleMarkNotificationRead(notif.id);
    }
  };

  // Todo handlers
  const handleToggleTodo = (id: string) => {
    setTodos(prev =>
      prev.map(t => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const handleAddTodo = (todo: TodoItem) => {
    setTodos(prev => [todo, ...prev]);
    onToastMessage('Nuova attività aggiunta alla To-Do list.');
  };

  const handleDeleteTodo = (id: string) => {
    setTodos(prev => prev.filter(t => t.id !== id));
    onToastMessage('Attività eliminata.');
  };

  const handleUpdateTodo = (updatedTodo: TodoItem) => {
    setTodos(prev => prev.map(t => (t.id === updatedTodo.id ? updatedTodo : t)));
    onToastMessage(`Attività "${updatedTodo.text}" aggiornata.`);
  };

  // Clipboard handlers
  const handleAddSnippet = (snip: ClipboardSnippet) => {
    setSnippets(prev => [snip, ...prev]);
    onToastMessage(`Appunto "${snip.label}" aggiunto alla Clipboard.`);
  };

  const handleDeleteSnippet = (id: string) => {
    setSnippets(prev => prev.filter(s => s.id !== id));
    onToastMessage('Appunto eliminato.');
  };

  // iCal import from sources (rileva nuovi eventi e modifiche generando notifiche Teams)
  const handleImportIcsEvents = (importedEvents: CalendarEvent[], feedName: string) => {
    const res = reconcileSyncedEvents({
      prevEvents: events,
      incomingEvents: importedEvents,
      portal: 'Teams',
      sourceFilter: 'teams_ics',
      feedName
    });
    setEvents(res.nextEvents);
    if (res.newNotifications.length > 0) {
      setNotifications(prev => mergeNotifications(prev, res.newNotifications));
    }
    onToastMessage(`${importedEvents.length} lezioni sincronizzate da ${feedName}.`);
  };

  // Google Calendar import from real OAuth API (rileva nuovi eventi e modifiche generando notifiche Google)
  const handleImportGoogleEvents = (newGoogleEvents: CalendarEvent[]) => {
    const res = reconcileSyncedEvents({
      prevEvents: events,
      incomingEvents: newGoogleEvents,
      portal: 'Google',
      sourceFilter: 'google'
    });
    setEvents(res.nextEvents);
    if (res.newNotifications.length > 0) {
      setNotifications(prev => mergeNotifications(prev, res.newNotifications));
    }
    onToastMessage(`Sincronizzati ${newGoogleEvents.length} eventi dal tuo Google Calendar!`);
  };

  const handleDisconnectGoogle = () => {
    setEvents(prev => prev.filter(e => e.source !== 'google'));
    onToastMessage('Account Google scollegato ed eventi rimossi dal calendario.');
  };

  // Shared helper to push created events to Google Calendar and persist 1-to-1 googleEventId
  const syncCreatedEventsWithGoogle = async (createdList: CalendarEvent[], label: string): Promise<void> => {
    if (createdList.length === 0) return;
    if (sources.googleConnected) {
      try {
        const createdGoogleIds = new Map<string, string>();
        await executeGoogleMutation(async (token) => {
          for (const ev of createdList) {
            if (getLinkedGoogleEventId(ev)) continue;
            const res = await syncEventToGoogleCalendar(ev, token);
            if (res.googleEventId) {
              createdGoogleIds.set(ev.id, res.googleEventId);
            }
          }
        });
        if (createdGoogleIds.size > 0) {
          setEvents(prev =>
            prev.map(e =>
              createdGoogleIds.has(e.id)
                ? { ...e, googleEventId: createdGoogleIds.get(e.id), syncToGoogle: true }
                : e
            )
          );
        }
        onToastMessage(`${label} e sincronizzato con Google Calendar!`);
      } catch (err: any) {
        console.error('[Google Calendar Sync Error]', err);
        onToastMessage(`${label} (Errore Google: ${err.message})`);
      }
      return;
    }

    try {
      await fetch(`${getApiBaseUrl()}/google/sync-event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: createdList[0],
          userEmail: sources.googleAccountEmail || 'studente.unipi@gmail.com'
        })
      });
      onToastMessage(`${label} e inviato a Google Calendar!`);
    } catch {
      onToastMessage(`${label}.`);
    }
  };

  // AI Scan confirmation modal handler
  const handleConfirmAiEvents = async (
    eventsToAdd: AiDetectedEvent[],
    syncToGoogle: boolean
  ) => {
    const createdList: CalendarEvent[] = eventsToAdd.flatMap((e) =>
      expandAiDetectedEvent(e, syncToGoogle)
    );

    setEvents(prev => [...createdList, ...prev]);

    const count = createdList.length;
    const msg = count === 1 ? '1 evento aggiunto' : `${count} eventi aggiunti`;

    if (syncToGoogle && createdList.length > 0) {
      await syncCreatedEventsWithGoogle(createdList, `${msg} a UniHub`);
    }

    const handleUndo = () => {
      const addedIds = new Set(createdList.map(e => e.id));
      setEvents(prev => prev.filter(e => !addedIds.has(e.id)));
      onToastMessage('Aggiunta annullata');
    };

    onToastMessage(msg, { label: 'Annulla', onClick: handleUndo });

    setScanResult(null);
    setActiveScreen('calendar');
  };

  const handleImportSingleAiEvent = async (
    eventToAdd: AiDetectedEvent,
    syncToGoogle: boolean
  ) => {
    const createdList = expandAiDetectedEvent(eventToAdd, syncToGoogle);
    setEvents(prev => [...createdList, ...prev]);

    const firstTitle = createdList[0]?.title || eventToAdd.title;
    const baseLabel = createdList.length > 1
      ? `"${firstTitle}" (${createdList.length} occorrenze) aggiunto a UniHub`
      : `"${firstTitle}" aggiunto al calendario UniHub`;

    if (syncToGoogle && createdList.length > 0) {
      await syncCreatedEventsWithGoogle(createdList, baseLabel);
    } else {
      onToastMessage(`${baseLabel}!`);
    }
  };

  if (showWelcome) {
    return (
      <WelcomeScreen
        events={events}
        todos={todos}
        snippets={snippets}
        pomodoroTasks={pomodoroTasks}
        pomodoroSettings={pomodoroSettings}
        sources={sources}
        geminiApiKey={geminiApiKey}
        onContinueAsGuest={() => {
          setStorageItem('unihub_onboarding_done', 'guest').catch(() => {});
          setShowWelcome(false);
        }}
        onAuthenticated={(_user, syncedData, message) => {
          setStorageItem('unihub_onboarding_done', 'auth').catch(() => {});
          setIsLoggedIn(true);
          if (syncedData) {
            applySyncedData(syncedData, message || 'Accesso effettuato e dati sincronizzati!');
          } else if (message) {
            onToastMessage(message);
          }
          setShowWelcome(false);
        }}
      />
    );
  }

  const activePomodoroTheme = getPomodoroActiveTheme(pomodoroMode, pomodoroSettings);

  return (
    <aside
      aria-label="Pannello Estensione UniHub"
      style={activeScreen === 'pomodoro' ? { backgroundColor: activePomodoroTheme.bgHex } : undefined}
      className={`w-full h-full flex flex-col overflow-hidden font-sans transition-colors duration-300 ${
        activeScreen === 'pomodoro' ? '' : 'bg-white'
      }`}
    >
      {/* Extension Header */}
      <UniHubHeader
        activeScreen={activeScreen}
        setActiveScreen={setActiveScreen}
        onScanRequest={onScanRequest}
        isScanning={isScanning}
        sources={sources}
        onOpenSources={() => setShowSourcesModal(true)}
        unreadNotificationsCount={unreadNotificationsCount}
        pendingTodosCount={pendingTodosCount}
        snippetsCount={snippets.length}
        onTogglePopout={onTogglePopout}
        isPopup={isPopup}
        pomodoroState={pomodoroState}
        pomodoroMode={pomodoroMode}
        pomodoroSettings={pomodoroSettings}
        pomodoroSessionActive={pomodoroSessionActive}
        onOpenPomodoroView={handleOpenPomodoroView}
        onBackFromPomodoro={handleBackFromPomodoro}
        onOpenAuth={() => setShowAuthModal(true)}
        isLoggedIn={isLoggedIn}
      />

      {/* Main Screen Content Body */}
      {activeScreen === 'pomodoro' ? (
        <PomodoroView
          mode={pomodoroMode}
          pomodoroState={pomodoroState}
          settings={pomodoroSettings}
          tasks={pomodoroTasks}
          activeTaskId={activePomodoroTaskId}
          todos={todos}
          onSwitchMode={handleSwitchPomodoroMode}
          onToggleStartPause={handleTogglePomodoroStartPause}
          onResetTimer={handleResetPomodoroTimer}
          onSkipPhase={handleSkipPomodoroPhase}
          onUpdateSettings={handleUpdatePomodoroSettings}
          onSelectActiveTask={(taskId) => setActivePomodoroTaskId(taskId)}
          onToggleTaskComplete={handleTogglePomodoroTaskComplete}
          onAddTask={handleAddPomodoroTask}
          onUpdateTask={handleUpdatePomodoroTask}
          onDeleteTask={handleDeletePomodoroTask}
          onClearFinishedTasks={handleClearFinishedPomodoroTasks}
          onClearAllTasks={handleClearAllPomodoroTasks}
        />
      ) : (
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3.5 space-y-4">
          {activeScreen === 'calendar' && (
            /* Calendar View - Independent from Notifications */
            <UnifiedCalendarView
              defaultDisplayMode="list"
              events={events}
              onAddEvent={handleAddEvent}
              onAddEvents={handleAddEvents}
              onDeleteEvent={handleDeleteEvent}
              onUpdateEvent={handleUpdateEvent}
              onUpdateEvents={handleUpdateEvents}
              todos={todos}
              onUpdateTodo={handleUpdateTodo}
              onToggleTodo={handleToggleTodo}
              onDeleteTodo={handleDeleteTodo}
            />
          )}

          {activeScreen === 'notifications' && (
            /* Dedicated Notifications Stream */
            <UnifiedNotificationsView
              notifications={allowedNotifications}
              onMarkAsRead={handleMarkNotificationRead}
              onMarkAllAsRead={handleMarkAllNotificationsRead}
              onCreateTodoFromNotification={handleCreateTodoFromNotification}
              onAddEventFromNotification={handleAddEventFromNotification}
              onCopyExcerpt={(txt) => onToastMessage('Testo copiato negli appunti!')}
              onBackToCalendar={() => setActiveScreen('calendar')}
            />
          )}

          {activeScreen === 'todos' && (
            /* Dedicated To-Do List View */
            <TodoListView
              todos={todos}
              onToggleTodo={handleToggleTodo}
              onAddTodo={handleAddTodo}
              onDeleteTodo={handleDeleteTodo}
              onUpdateTodo={handleUpdateTodo}
            />
          )}

          {activeScreen === 'clipboard' && (
            /* Dedicated Clipboard View */
            <ClipboardView
              snippets={snippets}
              onAddSnippet={handleAddSnippet}
              onDeleteSnippet={handleDeleteSnippet}
              onCopySuccessToast={(txt) => onToastMessage('Copiato negli appunti!')}
            />
          )}
        </div>
      )}

      {/* Sources Management Modal */}
      {showSourcesModal && (
        <SourcesModal
          sources={sources}
          setSources={setSources}
          onClose={() => setShowSourcesModal(false)}
          onImportIcsEvents={handleImportIcsEvents}
          onImportGoogleEvents={handleImportGoogleEvents}
          onDisconnectGoogle={handleDisconnectGoogle}
          geminiApiKey={geminiApiKey}
          setGeminiApiKey={setGeminiApiKey}
        />
      )}

      {/* Auth & Sync Modal */}
      {showAuthModal && (
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          events={events}
          todos={todos}
          snippets={snippets}
          pomodoroTasks={pomodoroTasks}
          pomodoroSettings={pomodoroSettings}
          sources={sources}
          geminiApiKey={geminiApiKey}
          onAuthStatusChange={setIsLoggedIn}
          onDataSynced={(data) => applySyncedData(data)}
          onLoggedOut={handleLoggedOut}
        />
      )}

      {/* Scanning Page Loading Overlay */}
      {isScanning && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-xs w-full p-5 border border-slate-200 text-center space-y-3 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-center">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-slate-900">Sto leggendo la pagina…</h4>
              <p className="text-xs text-slate-500 mt-1">L'AI sta cercando date, appelli e prove nel testo.</p>
            </div>
            {onScanCancel && (
              <button
                type="button"
                onClick={onScanCancel}
                className="px-4 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Annulla
              </button>
            )}
          </div>
        </div>
      )}

      {/* AI Scan Review Modal */}
      {scanResult && (
        <AiScanReviewModal
          events={scanResult.detectedEvents}
          summary={scanResult.summary}
          engineUsed={scanResult.engineUsed}
          existingEvents={events}
          isGoogleConnected={sources.googleConnected}
          onConfirmEvents={handleConfirmAiEvents}
          onImportSingleEvent={handleImportSingleAiEvent}
          onClose={() => {
            setScanResult(null);
            setActiveScreen('calendar');
          }}
        />
      )}
    </aside>
  );
};
