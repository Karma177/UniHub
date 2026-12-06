import React, { useState } from 'react';
import { TodoItem, PriorityLevel } from '../../types';
import {
  formatRelativeAcademicTime,
  formatEventDateTimeHeader,
  getUrgencyTheme,
  getPriorityFlagStyle,
  formatItalianSlashDate,
  formatIsoToHhMm,
  getCurrentHhMm,
  applyItalianSlashDateInputWithCaret,
  parseTodoDueDateTime
} from '../../utils/timeUtils';
import { CheckSquare, Square, Plus, Trash2, ListTodo, ChevronDown, Pencil, BookOpen, Flag, AlertTriangle } from 'lucide-react';

interface TodoListViewProps {
  todos: TodoItem[];
  onToggleTodo: (id: string) => void;
  onAddTodo: (todo: TodoItem) => void;
  onDeleteTodo: (id: string) => void;
  onUpdateTodo?: (todo: TodoItem) => void;
  referenceDate?: Date;
}

function formatDateTimeLocalForInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export const TodoListView: React.FC<TodoListViewProps> = ({
  todos,
  onToggleTodo,
  onAddTodo,
  onDeleteTodo,
  onUpdateTodo,
  referenceDate
}) => {
  const refNow = referenceDate ?? new Date();
  const [filterState, setFilterState] = useState<'all' | 'pending' | 'completed'>('all');
  const [newText, setNewText] = useState('');
  const [newCourse, setNewCourse] = useState('');
  const [newDueDate, setNewDueDate] = useState(() => formatItalianSlashDate(refNow));
  const [newDueTime, setNewDueTime] = useState(() => getCurrentHhMm(refNow));
  const [newPriority, setNewPriority] = useState<PriorityLevel>('media');
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedTodoIds, setExpandedTodoIds] = useState<Set<string>>(new Set());

  // Edit Todo Modal State
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [editTodoText, setEditTodoText] = useState('');
  const [editTodoCourse, setEditTodoCourse] = useState('');
  const [editTodoDueDate, setEditTodoDueDate] = useState('');
  const [editTodoDueTime, setEditTodoDueTime] = useState('');
  const [editTodoPriority, setEditTodoPriority] = useState<PriorityLevel>('media');
  const [editTodoCompleted, setEditTodoCompleted] = useState(false);

  const toggleExpand = (id: string) => {
    setExpandedTodoIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const openEditTodo = (todo: TodoItem) => {
    setEditingTodo(todo);
    setEditTodoText(todo.text);
    setEditTodoCourse(todo.course || '');
    setEditTodoDueDate(todo.dueDate ? formatItalianSlashDate(todo.dueDate) : '');
    setEditTodoDueTime(todo.dueDate ? formatIsoToHhMm(todo.dueDate) : getCurrentHhMm(new Date()));
    setEditTodoPriority(todo.priority);
    setEditTodoCompleted(todo.completed);
  };

  const handleSaveEditTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTodo || !editTodoText.trim()) return;

    const parsedDueDate = parseTodoDueDateTime(editTodoDueDate, editTodoDueTime);

    const updated: TodoItem = {
      ...editingTodo,
      text: editTodoText.trim(),
      course: editTodoCourse.trim() || undefined,
      dueDate: parsedDueDate,
      priority: editTodoPriority,
      completed: editTodoCompleted
    };

    onUpdateTodo?.(updated);
    setEditingTodo(null);
  };

  const filteredTodos = todos.filter(t => {
    if (filterState === 'pending') return !t.completed;
    if (filterState === 'completed') return t.completed;
    return true;
  });

  // Sort by urgency: pending tasks first (overdue, today, upcoming, unscheduled), completed tasks at the bottom
  const sortedTodos = [...filteredTodos].sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    if (a.dueDate && b.dueDate) {
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    }
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return 0;
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;

    const parsedDueDate = parseTodoDueDateTime(newDueDate, newDueTime);

    const newItem: TodoItem = {
      id: 'todo-' + Math.random().toString(36).substring(2, 9),
      text: newText.trim(),
      course: newCourse.trim() || undefined,
      dueDate: parsedDueDate,
      priority: newPriority,
      completed: false,
      createdAt: new Date().toISOString()
    };

    onAddTodo(newItem);
    const now = new Date();
    setNewText('');
    setNewCourse('');
    setNewDueDate(formatItalianSlashDate(now));
    setNewDueTime(getCurrentHhMm(now));
    setShowAddForm(false);
  };

  const totalCount = todos.length;
  const pendingCount = todos.filter(t => !t.completed).length;
  const completedCount = todos.filter(t => t.completed).length;

  return (
    <div className="space-y-3 font-sans">
      {/* Compact Header with In-line Filter (Tutti / Da fare / Fatti) & Add button */}
      <div className="flex items-center justify-between gap-1.5 flex-wrap px-0.5">
        <div className="flex items-center gap-1.5 shrink-0">
          <CheckSquare size={15} className="text-blue-700 shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            To-Do
          </h2>
        </div>

        {/* In-line Filter Controls: Tutti / Da fare / Fatti */}
        <div
          role="group"
          aria-label="Filtra attività"
          className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => setFilterState('all')}
            aria-label="Tutte le attività"
            title="Tutte"
            aria-pressed={filterState === 'all'}
            className={`px-2 py-0.5 rounded-md transition-all duration-150 hover:scale-[1.03] active:scale-95 flex items-center gap-1 ${
              filterState === 'all'
                ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Tutti</span>
            <span className="tabular-nums text-[10px] opacity-80">({totalCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterState('pending')}
            aria-label="Attività da fare"
            title="Da fare"
            aria-pressed={filterState === 'pending'}
            className={`px-2 py-0.5 rounded-md transition-all duration-150 hover:scale-[1.03] active:scale-95 flex items-center gap-1 ${
              filterState === 'pending'
                ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Da fare</span>
            <span className="tabular-nums text-[10px] opacity-80">({pendingCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterState('completed')}
            aria-label="Attività completate"
            title="Fatti"
            aria-pressed={filterState === 'completed'}
            className={`px-2 py-0.5 rounded-md transition-all duration-150 hover:scale-[1.03] active:scale-95 flex items-center gap-1 ${
              filterState === 'completed'
                ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Fatti</span>
            <span className="tabular-nums text-[10px] opacity-80">({completedCount})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            const nextOpen = !showAddForm;
            if (nextOpen) {
              const now = new Date();
              setNewDueDate(formatItalianSlashDate(now));
              setNewDueTime(getCurrentHhMm(now));
            }
            setShowAddForm(nextOpen);
          }}
          aria-label="Nuova attività"
          title="Nuova attività"
          className="bg-blue-700 hover:bg-blue-800 text-white p-1.5 rounded-lg flex items-center justify-center transition-all duration-150 hover:scale-110 active:scale-90 shadow-2xs shrink-0"
        >
          <Plus size={15} aria-hidden="true" />
        </button>
      </div>

      {/* Inline Quick Add Form */}
      {showAddForm && (
        <form onSubmit={handleAddSubmit} className="bg-slate-50 border border-slate-300 rounded-xl p-3.5 space-y-2.5 text-xs">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Descrizione *</label>
            <input
              type="text"
              required
              placeholder="Descrizione attività (es. Completare schema ER)..."
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-600 font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="min-w-0">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Corso</label>
              <input
                type="text"
                placeholder="Es. Basi di Dati"
                value={newCourse}
                onChange={(e) => setNewCourse(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Scadenza (gg/mm/aa)</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  data-testid="todo-add-due-date"
                  placeholder="13/04/26"
                  value={newDueDate}
                  onChange={(e) => applyItalianSlashDateInputWithCaret(e.currentTarget, newDueDate, setNewDueDate)}
                  className="w-full min-w-0 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900"
                />
                <input
                  type="time"
                  aria-label="Ora scadenza"
                  value={newDueTime}
                  onChange={(e) => setNewDueTime(e.target.value)}
                  className="w-20 shrink-0 bg-white border border-slate-300 rounded-lg px-1.5 py-1.5 text-xs font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Priorità</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as PriorityLevel)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900 font-medium"
              >
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="bassa">Bassa</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-slate-700 hover:bg-slate-200 rounded-lg text-xs font-semibold"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-bold text-xs shadow-xs"
            >
              Salva
            </button>
          </div>
        </form>
      )}

      {/* Decluttered Todo Items List with Urgency Sorting, Collapsible Details & Click-to-Modify */}
      <div className="space-y-2">
        {sortedTodos.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200 font-medium">
            Nessuna attività
          </div>
        ) : (
          sortedTodos.map((todo) => {
            const relTime = todo.dueDate ? formatRelativeAcademicTime(todo.dueDate, refNow) : null;
            const absDate = todo.dueDate ? formatEventDateTimeHeader(todo.dueDate) : '';
            const isExpanded = expandedTodoIds.has(todo.id);

            const urgencyInfo = getUrgencyTheme(todo.dueDate, refNow);
            let cardAccent = urgencyInfo.cardAccent;
            let relPillClass = urgencyInfo.pillClass;
            if (todo.completed) {
              cardAccent = 'border-slate-200 border-l-4 border-l-emerald-600 bg-slate-50/70 opacity-60';
              relPillClass = 'bg-slate-200 text-slate-800 border-slate-300';
            }
            const flagStyle = getPriorityFlagStyle(urgencyInfo.theme);
            const flagLabel = todo.priority === 'alta' ? 'Urgente' : todo.priority === 'media' ? 'Importante' : null;

            return (
              <div
                key={todo.id}
                onClick={() => openEditTodo(todo)}
                className={`border ${cardAccent} rounded-xl p-2.5 cursor-pointer transition-all duration-150 ease-out shadow-2xs hover:shadow-md hover:-translate-y-0.5 hover:border-slate-300`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTodo(todo.id);
                      }}
                      className="mt-0.5 text-blue-700 hover:text-blue-900 transition-all duration-150 hover:scale-115 active:scale-90 shrink-0"
                      title={todo.completed ? 'Segna come non completata' : 'Segna come completata'}
                      aria-label={todo.completed ? 'Segna come non completata' : 'Segna come completata'}
                    >
                      {todo.completed ? (
                        <CheckSquare size={17} className="text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Square size={17} className="text-slate-600 hover:text-blue-700" aria-hidden="true" />
                      )}
                    </button>

                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div
                        className={`text-sm font-bold leading-snug break-words [overflow-wrap:anywhere] ${
                          todo.completed ? 'line-through text-slate-500' : 'text-slate-900'
                        }`}
                      >
                        {todo.text}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(todo.id);
                          }}
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
                          title={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
                          className="flex items-center justify-center p-1 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded hover:scale-115 active:scale-90 transition-all duration-150 shrink-0 -ml-1"
                        >
                          <ChevronDown
                            size={14}
                            aria-hidden="true"
                            className={`transform transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {/* Omit countdown badge on completed tasks; show WCAG AA urgency pill on pending */}
                        {!todo.completed && relTime && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded border ${relPillClass}`}
                          >
                            {relTime.label}
                          </span>
                        )}

                        {/* Flag URGENTE (AlertTriangle) / IMPORTANTE (Flag) matching event deadline color */}
                        {flagLabel && !todo.completed && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold border px-1.5 py-0.5 rounded ${flagStyle.badgeClass}`}
                            title={`Priorità: ${flagLabel}`}
                          >
                            {todo.priority === 'alta' ? (
                              <AlertTriangle size={11} className={flagStyle.alertIconClass} aria-hidden="true" />
                            ) : (
                              <Flag size={10} className={flagStyle.flagIconClass} aria-hidden="true" />
                            )}
                            <span>{flagLabel}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditTodo(todo);
                      }}
                      className="text-slate-600 hover:text-blue-700 p-1 rounded hover:bg-blue-50 hover:scale-115 active:scale-90 transition-all duration-150"
                      title="Modifica attività"
                      aria-label="Modifica attività"
                    >
                      <Pencil size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTodo(todo.id);
                      }}
                      className="text-slate-600 hover:text-rose-700 p-1 rounded hover:bg-rose-50 hover:scale-115 active:scale-90 transition-all duration-150"
                      title="Elimina attività"
                      aria-label="Elimina attività"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Collapsible Course & Absolute Due Date */}
                {isExpanded && (
                  <div className="pt-2 mt-2 border-t border-slate-200/80 space-y-1 text-xs">
                    {todo.course && (
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800 min-w-0">
                        <BookOpen size={12} className="text-blue-700 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words [overflow-wrap:anywhere]">{todo.course}</span>
                      </div>
                    )}
                    <div className="text-[11px] font-mono text-slate-600 break-words">
                      {absDate || 'Nessuna scadenza'}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Click-to-Modify Edit Todo Modal */}
      {editingTodo && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-4 border border-slate-300 max-h-[90dvh] overflow-y-auto">
            <h3 className="font-bold text-sm text-slate-900 mb-3">Modifica Attività</h3>
            <form onSubmit={handleSaveEditTodo} className="space-y-2.5 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Descrizione Attività *
                </label>
                <input
                  type="text"
                  required
                  value={editTodoText}
                  onChange={(e) => setEditTodoText(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Insegnamento
                </label>
                <input
                  type="text"
                  value={editTodoCourse}
                  onChange={(e) => setEditTodoCourse(e.target.value)}
                  placeholder="Es. Basi di Dati"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Scadenza (gg/mm/aa)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      data-testid="todo-edit-due-date"
                      placeholder="13/04/26"
                      value={editTodoDueDate}
                      onChange={(e) => applyItalianSlashDateInputWithCaret(e.currentTarget, editTodoDueDate, setEditTodoDueDate)}
                      className="w-full min-w-0 border border-slate-300 rounded px-2 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                    <input
                      type="time"
                      aria-label="Ora scadenza"
                      value={editTodoDueTime}
                      onChange={(e) => setEditTodoDueTime(e.target.value)}
                      className="w-20 shrink-0 border border-slate-300 rounded px-1.5 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Priorità</label>
                  <select
                    value={editTodoPriority}
                    onChange={(e) => setEditTodoPriority(e.target.value as PriorityLevel)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  >
                    <option value="bassa">Bassa</option>
                    <option value="media">Media</option>
                    <option value="alta">Alta</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="todoEditCompletedCheckbox"
                  checked={editTodoCompleted}
                  onChange={(e) => setEditTodoCompleted(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="todoEditCompletedCheckbox" className="text-xs font-semibold text-slate-700">
                  Segna come completata
                </label>
              </div>

              <div className="pt-2 flex justify-between items-center border-t border-slate-200 mt-3">
                <button
                  type="button"
                  onClick={() => {
                    if (editingTodo) {
                      onDeleteTodo(editingTodo.id);
                    }
                    setEditingTodo(null);
                  }}
                  className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded font-bold text-xs flex items-center gap-1 transition-colors"
                  title="Elimina attività"
                >
                  <Trash2 size={13} aria-hidden="true" />
                  <span>Elimina</span>
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTodo(null)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-xs font-medium"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold text-xs shadow-xs"
                  >
                    Salva Modifiche
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
