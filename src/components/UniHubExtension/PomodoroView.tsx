import React, { useState } from 'react';
import {
  Settings,
  Check,
  Plus,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Clock,
  CheckSquare,
  Trash2,
  X,
  ListPlus,
  Palette
} from 'lucide-react';
import { TodoItem } from '../../types';
import {
  POMODORO_COLOR_THEMES,
  POMODORO_LONG_BREAK_THEME,
  type PomodoroColorThemeId,
  type PomodoroMode,
  type PomodoroSettings,
  type PomodoroState,
  type PomodoroTask,
  computePomodoroSummary,
  formatPomodoroTime,
  getPomodoroActiveTheme,
  getPomodoroProgress,
  isBreakMode
} from '../../utils/pomodoro';

interface PomodoroViewProps {
  mode: PomodoroMode;
  pomodoroState: PomodoroState;
  settings: PomodoroSettings;
  tasks: PomodoroTask[];
  activeTaskId: string | null;
  todos: TodoItem[];
  isSettingsOpen?: boolean;
  onCloseSettings?: () => void;
  onSwitchMode: (mode: PomodoroMode) => void;
  onToggleStartPause: () => void;
  onResetTimer: () => void;
  onSkipPhase: () => void;
  onUpdateSettings: (nextSettings: PomodoroSettings) => void;
  onSelectActiveTask: (taskId: string) => void;
  onToggleTaskComplete: (taskId: string) => void;
  onAddTask: (title: string, targetPomos: number, linkedTodoId?: string) => void;
  onUpdateTask: (
    taskId: string,
    updates: { title: string; completedPomos: number; targetPomos: number }
  ) => void;
  onDeleteTask: (taskId: string) => void;
  onClearFinishedTasks: () => void;
  onClearAllTasks: () => void;
}

const MODE_OPTIONS: Array<{ id: PomodoroMode; label: string }> = [
  { id: 'pomodoro', label: 'Pomodoro' },
  { id: 'shortBreak', label: 'Short Break' },
  { id: 'longBreak', label: 'Long Break' }
];

const SELECTABLE_THEME_IDS: PomodoroColorThemeId[] = [
  'rosso',
  'azzurro',
  'verde',
  'blu_scuro',
  'nero',
  'giallo',
  'rosa',
  'viola'
];

export const PomodoroView: React.FC<PomodoroViewProps> = ({
  mode,
  pomodoroState,
  settings,
  tasks,
  activeTaskId,
  todos,
  isSettingsOpen = false,
  onCloseSettings,
  onSwitchMode,
  onToggleStartPause,
  onResetTimer,
  onSkipPhase,
  onUpdateSettings,
  onSelectActiveTask,
  onToggleTaskComplete,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onClearFinishedTasks,
  onClearAllTasks
}) => {
  const [internalSettingsOpen, setInternalSettingsOpen] = useState(false);
  const effectiveSettingsOpen = isSettingsOpen || internalSettingsOpen;
  const [draftSettings, setDraftSettings] = useState<PomodoroSettings>(settings);
  const [colorTargetMode, setColorTargetMode] = useState<PomodoroMode>(mode);

  React.useEffect(() => {
    if (effectiveSettingsOpen) {
      setDraftSettings(settings);
      setColorTargetMode(mode);
    }
  }, [effectiveSettingsOpen, settings, mode]);

  const [showAddTaskForm, setShowAddTaskForm] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskEstPomos, setNewTaskEstPomos] = useState(1);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCompletedPomos, setEditCompletedPomos] = useState(0);
  const [editTargetPomos, setEditTargetPomos] = useState(1);

  const [showImportTodoModal, setShowImportTodoModal] = useState(false);
  const [importPomosByTodoId, setImportPomosByTodoId] = useState<Record<string, number>>({});

  const inBreak = isBreakMode(mode);
  const activeTheme = getPomodoroActiveTheme(mode, settings);
  const modalHighlightTheme = getPomodoroActiveTheme(mode, draftSettings);
  const formattedTime = formatPomodoroTime(pomodoroState.remainingSeconds);
  const progressPercent = getPomodoroProgress(
    pomodoroState.remainingSeconds,
    pomodoroState.totalSeconds
  );

  const explicitlySelectedTask = tasks.find((t) => t.id === activeTaskId) ?? null;
  const activeTask =
    explicitlySelectedTask && !explicitlySelectedTask.completed
      ? explicitlySelectedTask
      : tasks.find((t) => !t.completed) ?? explicitlySelectedTask ?? tasks[0] ?? null;
  const activeTaskIndex = activeTask ? tasks.findIndex((t) => t.id === activeTask.id) + 1 : 0;

  const summary = computePomodoroSummary(
    tasks,
    pomodoroState.remainingSeconds,
    mode,
    settings
  );

  const availableTodos = todos.filter((todo) => !todo.completed);
  const alreadyLinkedTodoIds = new Set(tasks.map((t) => t.linkedTodoId).filter(Boolean));

  const closeSettingsModal = () => {
    setInternalSettingsOpen(false);
    onCloseSettings?.();
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...draftSettings,
      pomodoroMinutes: Math.max(1, Math.min(180, Number(draftSettings.pomodoroMinutes) || 25)),
      shortBreakMinutes: Math.max(1, Math.min(60, Number(draftSettings.shortBreakMinutes) || 5)),
      longBreakMinutes: Math.max(1, Math.min(90, Number(draftSettings.longBreakMinutes) || 15)),
      longBreakInterval: Math.max(1, Math.min(12, Number(draftSettings.longBreakInterval) || 4))
    });
    closeSettingsModal();
  };

  const handleCreateCustomTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    onAddTask(trimmed, Math.max(1, newTaskEstPomos));
    setNewTaskTitle('');
    setNewTaskEstPomos(1);
    setShowAddTaskForm(false);
  };

  const openTaskEditor = (task: PomodoroTask) => {
    onSelectActiveTask(task.id);
    if (editingTaskId === task.id) {
      setEditingTaskId(null);
      return;
    }
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditCompletedPomos(Math.max(0, task.completedPomos));
    setEditTargetPomos(Math.max(1, task.targetPomos));
  };

  const handleSaveTaskEditor = (e: React.FormEvent, taskId: string) => {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    onUpdateTask(taskId, {
      title: trimmed,
      completedPomos: Math.max(0, editCompletedPomos),
      targetPomos: Math.max(1, editTargetPomos)
    });
    setEditingTaskId(null);
  };

  const handleImportTodo = (todo: TodoItem) => {
    const chosenPomos = Math.max(1, importPomosByTodoId[todo.id] ?? 1);
    onAddTask(todo.text, chosenPomos, todo.id);
    setShowImportTodoModal(false);
  };

  return (
    <div
      data-testid="pomodoro-view"
      data-pomodoro-mode={mode}
      data-pomodoro-color={activeTheme.bgHex}
      style={{ backgroundColor: activeTheme.bgHex }}
      className="relative flex-1 flex flex-col min-h-0 overflow-y-auto px-3 py-3 space-y-3 text-white transition-colors duration-300"
    >
      {/* Subtle Ambient Animated Background while Timer is Running */}
      {pomodoroState.isRunning && (
        <div
          data-testid="pomodoro-animated-bg"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden z-0"
        >
          <div className="pomodoro-ambient-blob-a absolute -top-12 -left-10 w-52 h-52 rounded-full bg-white/15 blur-2xl" />
          <div className="pomodoro-ambient-blob-b absolute bottom-4 -right-12 w-60 h-60 rounded-full bg-black/15 blur-2xl" />
        </div>
      )}

      {/* Main Timer Card (Distinct UniHub Frosted Card Layout) */}
      <div className="relative z-10 rounded-2xl border border-white/25 bg-black/15 backdrop-blur-md px-3.5 py-4 flex flex-col items-center space-y-3.5 shadow-lg overflow-hidden">
        {/* Top thin session progress line */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-white/15">
          <div
            className="h-full bg-white/80 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Mode Tabs: Pomodoro | Short Break | Long Break */}
        <div
          className="flex items-center justify-center gap-1 flex-wrap bg-black/20 p-1 rounded-xl border border-white/15"
          role="tablist"
          aria-label="Modalità timer"
        >
          {MODE_OPTIONS.map((opt) => {
            const selected = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-testid={`pomodoro-mode-${opt.id}`}
                onClick={() => onSwitchMode(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  selected
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-white/85 hover:text-white hover:bg-white/10'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Big Countdown */}
        <div
          data-testid="pomodoro-main-timer"
          className="text-5xl sm:text-6xl font-extrabold font-mono tabular-nums tracking-tight leading-none select-all py-0.5 drop-shadow-xs"
        >
          {formattedTime}
        </div>

        {/* Active Task Pill moved INSIDE Timer Card */}
        <div
          data-testid="pomodoro-active-task-in-card"
          className="max-w-full inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold text-white/95"
        >
          <span className="font-mono text-white/75 tabular-nums shrink-0">
            #{activeTaskIndex > 0 ? activeTaskIndex : 1}
          </span>
          <span className="truncate">
            {activeTask ? activeTask.title : 'Nessuna attività selezionata'}
          </span>
        </div>

        {/* AVVIA / PAUSA + Reset / Termina fase */}
        <div className="flex items-center justify-center gap-2.5 w-full pt-0.5">
          <button
            type="button"
            data-testid="pomodoro-start-pause-button"
            onClick={onToggleStartPause}
            style={{ color: activeTheme.bgHex }}
            className="min-w-[140px] px-6 py-2.5 rounded-xl bg-white hover:bg-slate-50 active:translate-y-0.5 font-extrabold text-sm uppercase tracking-wider shadow-md border-b-4 border-slate-300 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {pomodoroState.isRunning ? (
              <>
                <Pause size={15} aria-hidden="true" />
                <span>PAUSA</span>
              </>
            ) : (
              <>
                <Play size={15} aria-hidden="true" />
                <span>AVVIA</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="pomodoro-reset-button"
            onClick={onResetTimer}
            title="Azzera timer"
            aria-label="Azzera timer"
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white transition-colors cursor-pointer"
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="pomodoro-skip-button"
            onClick={onSkipPhase}
            title={inBreak ? 'Termina pausa e vai a Pomodoro' : 'Termina pomodoro ora e passa alla pausa'}
            aria-label={inBreak ? 'Termina pausa' : 'Termina pomodoro'}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white transition-colors cursor-pointer"
          >
            <SkipForward size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Attività Section */}
      <div className="relative z-10 space-y-2 flex-1">
        <div className="flex items-center justify-between border-b border-white/30 pb-1.5">
          <h2 className="text-xs font-bold tracking-wide text-white">Attività</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="pomodoro-import-todo-btn"
              onClick={() => setShowImportTodoModal(true)}
              aria-label="Importa dai To-Do"
              title="Importa attività dai To-Do"
              className="w-6 h-6 rounded-lg bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus size={14} aria-hidden="true" />
            </button>
            <details className="relative">
              <summary
                data-testid="pomodoro-tasks-trash-menu-btn"
                aria-label="Elimina attività"
                title="Elimina attività"
                className="list-none w-6 h-6 rounded-lg bg-white/20 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
              >
                <Trash2 size={13} aria-hidden="true" />
              </summary>
              <div className="absolute right-0 top-full mt-1 w-44 bg-white text-slate-800 rounded-xl shadow-lg border border-slate-200 p-1 z-30 text-xs">
                <button
                  type="button"
                  data-testid="pomodoro-clear-completed-btn"
                  onClick={(e) => {
                    const details = (e.target as HTMLElement).closest('details');
                    if (details) details.removeAttribute('open');
                    onClearFinishedTasks();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                >
                  Elimina completate
                </button>
                <button
                  type="button"
                  data-testid="pomodoro-clear-all-btn"
                  onClick={(e) => {
                    const details = (e.target as HTMLElement).closest('details');
                    if (details) details.removeAttribute('open');
                    onClearAllTasks();
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-rose-50 text-rose-700 font-semibold cursor-pointer"
                >
                  Elimina tutte
                </button>
              </div>
            </details>
            <button
              type="button"
              data-testid="pomodoro-settings-button"
              onClick={() => setInternalSettingsOpen(true)}
              aria-label="Impostazioni Pomodoro"
              title="Impostazioni Pomodoro"
              className="w-6 h-6 rounded-lg bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Settings size={13} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Lista Attività (click sulla card per modificare pomodori fatti / stimati) */}
        <div className="space-y-1.5">
          {tasks.map((task) => {
            const isSelected = activeTask?.id === task.id;
            const isEditing = editingTaskId === task.id;

            if (isEditing) {
              return (
                <form
                  key={task.id}
                  data-testid="pomodoro-task-inline-editor"
                  onSubmit={(e) => handleSaveTaskEditor(e, task.id)}
                  className="bg-white text-slate-900 rounded-xl p-3 space-y-2.5 shadow-md border border-slate-200"
                >
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Nome attività"
                    className="w-full text-xs font-bold text-slate-900 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-slate-400"
                  />

                  <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600">Completati</span>
                      <button
                        type="button"
                        data-testid="edit-completed-minus"
                        onClick={() => setEditCompletedPomos((v) => Math.max(0, v - 1))}
                        aria-label="Diminuisci pomodori completati"
                        className="w-6 h-6 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <span
                        data-testid="edit-completed-value"
                        className="w-6 text-center font-mono font-bold text-slate-900 tabular-nums"
                      >
                        {editCompletedPomos}
                      </span>
                      <button
                        type="button"
                        data-testid="edit-completed-plus"
                        onClick={() => setEditCompletedPomos((v) => v + 1)}
                        aria-label="Aumenta pomodori completati"
                        className="w-6 h-6 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600">Obiettivo</span>
                      <button
                        type="button"
                        data-testid="edit-target-minus"
                        onClick={() => setEditTargetPomos((v) => Math.max(1, v - 1))}
                        aria-label="Diminuisci pomodori stimati"
                        className="w-6 h-6 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <span
                        data-testid="edit-target-value"
                        className="w-6 text-center font-mono font-bold text-slate-900 tabular-nums"
                      >
                        {editTargetPomos}
                      </span>
                      <button
                        type="button"
                        data-testid="edit-target-plus"
                        onClick={() => setEditTargetPomos((v) => v + 1)}
                        aria-label="Aumenta pomodori stimati"
                        className="w-6 h-6 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="edit-task-delete-btn"
                      onClick={() => {
                        onDeleteTask(task.id);
                        setEditingTaskId(null);
                      }}
                      aria-label="Elimina attività"
                      title="Elimina attività"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(null)}
                        className="px-2.5 py-1.5 text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                      >
                        Annulla
                      </button>
                      <button
                        type="submit"
                        data-testid="edit-task-save-btn"
                        className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
                      >
                        Salva
                      </button>
                    </div>
                  </div>
                </form>
              );
            }

            return (
              <div
                key={task.id}
                data-testid="pomodoro-task-card"
                onClick={() => openTaskEditor(task)}
                className={`bg-white text-slate-800 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 border-l-4 shadow-xs cursor-pointer transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md ${
                  isSelected
                    ? 'border-l-slate-900 ring-1 ring-white/60'
                    : 'border-l-transparent hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleTaskComplete(task.id);
                    }}
                    aria-label={task.completed ? 'Segna come non completata' : 'Segna come completata'}
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-colors cursor-pointer ${
                      task.completed
                        ? 'text-white border-transparent'
                        : 'bg-slate-200 border-slate-300 text-white hover:border-slate-400'
                    }`}
                    style={task.completed ? { backgroundColor: activeTheme.bgHex } : undefined}
                  >
                    <Check size={12} aria-hidden="true" />
                  </button>
                  <span
                    className={`text-xs font-bold truncate ${
                      task.completed ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                  >
                    {task.title}
                  </span>
                </div>

                <span className="text-xs font-bold text-slate-500 tabular-nums shrink-0 px-1">
                  <span className="text-slate-800">{task.completedPomos}</span>
                  <span className="text-[11px] text-slate-400">/{task.targetPomos}</span>
                </span>
              </div>
            );
          })}
        </div>

        {/* Form aggiunta attività o bottone + Aggiungi attività */}
        {showAddTaskForm ? (
          <form
            onSubmit={handleCreateCustomTask}
            className="bg-white text-slate-800 rounded-xl p-2.5 space-y-2 shadow-sm"
          >
            <input
              type="text"
              required
              autoFocus
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="A cosa stai lavorando?"
              className="w-full text-xs font-semibold text-slate-900 placeholder:text-slate-400 border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-slate-400"
            />
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-600 text-[11px]">Pomodori stimati</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={newTaskEstPomos}
                  onChange={(e) => setNewTaskEstPomos(Math.max(1, Number(e.target.value) || 1))}
                  className="w-12 border border-slate-200 rounded px-1.5 py-1 text-xs font-mono text-center bg-slate-50"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddTaskForm(false)}
                  className="px-2.5 py-1 text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
                >
                  Salva
                </button>
              </div>
            </div>
          </form>
        ) : (
          <button
            type="button"
            data-testid="pomodoro-add-task-button"
            onClick={() => setShowAddTaskForm(true)}
            className="w-full py-2.5 rounded-xl bg-black/15 hover:bg-black/20 border-2 border-dashed border-white/30 text-white/95 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Aggiungi attività</span>
          </button>
        )}
      </div>

      {/* Riepilogo Pomodori & Fine prevista */}
      <div
        data-testid="pomodoro-summary-bar"
        className="relative z-10 rounded-xl border border-white/20 bg-black/15 px-3 py-2 flex items-center justify-center gap-3 text-[11px] text-white/90"
      >
        <span>
          Pomodori:{' '}
          <strong className="text-sm font-bold text-white tabular-nums">
            {summary.completedPomos}
          </strong>
          <span className="text-white/75">/{summary.targetPomos}</span>
        </span>
        <span>
          Fine prevista:{' '}
          <strong className="text-sm font-bold text-white tabular-nums">
            {summary.finishAtFormatted}
          </strong>{' '}
          <span className="text-white/75">({summary.remainingHoursLabel})</span>
        </span>
      </div>

      {/* Modale Importa dai To-Do */}
      {showImportTodoModal && (
        <div
          data-testid="pomodoro-import-modal"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <div className="bg-white text-slate-900 rounded-xl shadow-xl max-w-sm w-full p-4 border border-slate-200 max-h-[85dvh] flex flex-col space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <ListPlus size={16} className="text-rose-600" aria-hidden="true" />
                <span>Importa dai To-Do</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowImportTodoModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                aria-label="Chiudi"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-1.5 max-h-64 pr-0.5">
              {availableTodos.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">
                  Nessun To-Do attivo disponibile da importare.
                </div>
              ) : (
                availableTodos.map((todo) => {
                  const chosenPomos = importPomosByTodoId[todo.id] ?? 1;
                  const alreadyImported = alreadyLinkedTodoIds.has(todo.id);
                  return (
                    <div
                      key={todo.id}
                      data-testid="pomodoro-import-todo-row"
                      className="p-2 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 truncate">
                          {todo.text}
                        </div>
                        {todo.course && (
                          <div className="text-[10px] text-slate-500 truncate">{todo.course}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="text-[10px] font-bold text-slate-500">Pomodori</label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={chosenPomos}
                          onChange={(e) =>
                            setImportPomosByTodoId((prev) => ({
                              ...prev,
                              [todo.id]: Math.max(1, Number(e.target.value) || 1)
                            }))
                          }
                          aria-label={`Numero pomodori per ${todo.text}`}
                          className="w-11 border border-slate-300 rounded px-1.5 py-0.5 text-xs font-mono text-center bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleImportTodo(todo)}
                          className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {alreadyImported ? 'Riaggiungi' : 'Importa'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modale Impostazioni Pomodoro */}
      {effectiveSettingsOpen && (
        <div
          data-testid="pomodoro-settings-modal"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3"
        >
          <form
            onSubmit={handleSaveSettings}
            className="bg-white text-slate-900 rounded-xl shadow-xl max-w-xs w-full p-4 border border-slate-200 space-y-4 max-h-[88dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Impostazioni
              </span>
              <button
                type="button"
                onClick={closeSettingsModal}
                className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                aria-label="Chiudi impostazioni"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            {/* Sezione TIMER */}
            <div className="space-y-3">
              <div
                data-testid="settings-section-timer"
                className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700"
              >
                <Clock size={12} aria-hidden="true" />
                <span>TIMER</span>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800">Durata (minuti)</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="pomo-mins" className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Pomodoro
                    </label>
                    <input
                      id="pomo-mins"
                      type="number"
                      min={1}
                      max={180}
                      value={draftSettings.pomodoroMinutes}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          pomodoroMinutes: Number(e.target.value)
                        }))
                      }
                      className="w-full bg-slate-100 rounded-md px-2 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="short-mins" className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Short Break
                    </label>
                    <input
                      id="short-mins"
                      type="number"
                      min={1}
                      max={60}
                      value={draftSettings.shortBreakMinutes}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          shortBreakMinutes: Number(e.target.value)
                        }))
                      }
                      className="w-full bg-slate-100 rounded-md px-2 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="long-mins" className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Long Break
                    </label>
                    <input
                      id="long-mins"
                      type="number"
                      min={1}
                      max={90}
                      value={draftSettings.longBreakMinutes}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          longBreakMinutes: Number(e.target.value)
                        }))
                      }
                      className="w-full bg-slate-100 rounded-md px-2 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Avvio automatico pause</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftSettings.autoStartBreaks}
                  style={
                    draftSettings.autoStartBreaks
                      ? { backgroundColor: modalHighlightTheme.bgHex }
                      : undefined
                  }
                  onClick={() =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      autoStartBreaks: !prev.autoStartBreaks
                    }))
                  }
                  className="w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 bg-slate-300"
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      draftSettings.autoStartBreaks ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Avvio automatico pomodori</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftSettings.autoStartPomodoros}
                  style={
                    draftSettings.autoStartPomodoros
                      ? { backgroundColor: modalHighlightTheme.bgHex }
                      : undefined
                  }
                  onClick={() =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      autoStartPomodoros: !prev.autoStartPomodoros
                    }))
                  }
                  className="w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 bg-slate-300"
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      draftSettings.autoStartPomodoros ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <label htmlFor="long-break-interval" className="text-xs font-bold text-slate-800">
                  Intervallo Long Break
                </label>
                <input
                  id="long-break-interval"
                  type="number"
                  min={1}
                  max={12}
                  value={draftSettings.longBreakInterval}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      longBreakInterval: Number(e.target.value)
                    }))
                  }
                  className="w-16 bg-slate-100 rounded-md px-2 py-1 text-xs font-mono text-center text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
              </div>
            </div>

            {/* Sezione TEMA COLORE (Pomodoro, Short Break, Long Break) */}
            <div className="border-t border-slate-200 pt-3 space-y-2.5">
              <div
                data-testid="settings-section-colors"
                className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700"
              >
                <Palette size={12} aria-hidden="true" />
                <span>TEMA COLORE</span>
              </div>

              {/* Selettore della modalità da personalizzare */}
              <div className="grid grid-cols-3 gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                {MODE_OPTIONS.map((opt) => {
                  const selectedTarget = colorTargetMode === opt.id;
                  const modePalette = getPomodoroActiveTheme(opt.id, draftSettings);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`color-target-mode-${opt.id}`}
                      onClick={() => setColorTargetMode(opt.id)}
                      className={`py-1 px-1.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        selectedTarget
                          ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                        style={{ backgroundColor: modePalette.bgHex }}
                      />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 8 colori selezionabili (+ Verde chiaro di default quando su Long Break) */}
              <div className="grid grid-cols-4 gap-1.5">
                {colorTargetMode === 'longBreak' && (
                  <button
                    type="button"
                    data-testid="pomodoro-color-option-verde_chiaro"
                    onClick={() =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        longBreakColor: 'verde_chiaro'
                      }))
                    }
                    aria-label={POMODORO_LONG_BREAK_THEME.label}
                    title={POMODORO_LONG_BREAK_THEME.label}
                    aria-pressed={(draftSettings.longBreakColor || 'verde_chiaro') === 'verde_chiaro'}
                    style={{ backgroundColor: POMODORO_LONG_BREAK_THEME.bgHex }}
                    className={`h-7 rounded-lg flex items-center justify-center text-white text-[10px] font-bold transition-all cursor-pointer ${
                      (draftSettings.longBreakColor || 'verde_chiaro') === 'verde_chiaro'
                        ? 'ring-2 ring-offset-1 ring-slate-900 scale-105 shadow-xs'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    {(draftSettings.longBreakColor || 'verde_chiaro') === 'verde_chiaro' && (
                      <Check size={13} aria-hidden="true" />
                    )}
                  </button>
                )}
                {SELECTABLE_THEME_IDS.map((colorId) => {
                  const palette = POMODORO_COLOR_THEMES[colorId];
                  const activeColorForTarget =
                    colorTargetMode === 'pomodoro'
                      ? draftSettings.themeColor
                      : colorTargetMode === 'shortBreak'
                        ? draftSettings.shortBreakColor || 'azzurro'
                        : draftSettings.longBreakColor || 'verde_chiaro';
                  const selected = activeColorForTarget === colorId;
                  return (
                    <button
                      key={colorId}
                      type="button"
                      data-testid={`pomodoro-color-option-${colorId}`}
                      onClick={() =>
                        setDraftSettings((prev) => {
                          if (colorTargetMode === 'shortBreak') {
                            return { ...prev, shortBreakColor: colorId };
                          }
                          if (colorTargetMode === 'longBreak') {
                            return { ...prev, longBreakColor: colorId };
                          }
                          return { ...prev, themeColor: colorId };
                        })
                      }
                      aria-label={palette.label}
                      title={palette.label}
                      aria-pressed={selected}
                      style={{ backgroundColor: palette.bgHex }}
                      className={`h-7 rounded-lg flex items-center justify-center text-white text-[10px] font-bold transition-all cursor-pointer ${
                        selected
                          ? 'ring-2 ring-offset-1 ring-slate-900 scale-105 shadow-xs'
                          : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      {selected && <Check size={13} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sezione ATTIVITÀ */}
            <div className="border-t border-slate-200 pt-3 space-y-2.5">
              <div
                data-testid="settings-section-tasks"
                className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700"
              >
                <CheckSquare size={12} aria-hidden="true" />
                <span>ATTIVITÀ</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Completa automaticamente le attività
                </span>
                <button
                  type="button"
                  role="switch"
                  data-testid="toggle-auto-check-tasks"
                  aria-checked={draftSettings.autoCheckTasks}
                  style={
                    draftSettings.autoCheckTasks
                      ? { backgroundColor: modalHighlightTheme.bgHex }
                      : undefined
                  }
                  onClick={() =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      autoCheckTasks: !prev.autoCheckTasks
                    }))
                  }
                  className="w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 bg-slate-300"
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      draftSettings.autoCheckTasks ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 leading-tight">
                  Auto-termina attività se completi i pomodori assegnati nei To-Do
                </span>
                <button
                  type="button"
                  role="switch"
                  data-testid="toggle-auto-complete-linked-todo"
                  aria-checked={draftSettings.autoCompleteLinkedTodo}
                  style={
                    draftSettings.autoCompleteLinkedTodo
                      ? { backgroundColor: modalHighlightTheme.bgHex }
                      : undefined
                  }
                  onClick={() =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      autoCompleteLinkedTodo: !prev.autoCompleteLinkedTodo
                    }))
                  }
                  className="w-10 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 bg-slate-300"
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      draftSettings.autoCompleteLinkedTodo ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="pt-2 flex justify-end border-t border-slate-200">
              <button
                type="submit"
                style={{ backgroundColor: modalHighlightTheme.bgHex }}
                className="px-4 py-1.5 rounded-lg hover:brightness-95 text-white text-xs font-bold cursor-pointer transition-all"
              >
                Salva
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
