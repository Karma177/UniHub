import React, { useState } from 'react';
import { TodoItem, PriorityLevel } from '../../types';
import { formatRelativeAcademicTime, formatEventDateTimeHeader } from '../../utils/timeUtils';
import { CheckSquare, Square, Plus, Trash2, ListTodo, ChevronDown, Pencil, BookOpen } from 'lucide-react';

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
  const [newDueDate, setNewDueDate] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('media');
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedTodoIds, setExpandedTodoIds] = useState<Set<string>>(new Set());

  // Edit Todo Modal State
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [editTodoText, setEditTodoText] = useState('');
  const [editTodoCourse, setEditTodoCourse] = useState('');
  const [editTodoDueDate, setEditTodoDueDate] = useState('');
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
    setEditTodoDueDate(formatDateTimeLocalForInput(todo.dueDate));
    setEditTodoPriority(todo.priority);
    setEditTodoCompleted(todo.completed);
  };

  const handleSaveEditTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTodo || !editTodoText.trim()) return;

    let parsedDueDate: string | undefined;
    if (editTodoDueDate) {
      const d = new Date(editTodoDueDate);
      if (!isNaN(d.getTime())) {
        parsedDueDate = d.toISOString();
      }
    }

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

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;

    let parsedDueDate: string | undefined;
    if (newDueDate) {
      const d = new Date(newDueDate);
      if (!isNaN(d.getTime())) {
        parsedDueDate = d.toISOString();
      }
    }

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
    setNewText('');
    setNewCourse('');
    setNewDueDate('');
    setShowAddForm(false);
  };

  const totalCount = todos.length;
  const pendingCount = todos.filter(t => !t.completed).length;
  const completedCount = todos.filter(t => t.completed).length;

  return (
    <div className="space-y-3 font-sans">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5">
          <CheckSquare size={15} className="text-blue-700 shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            To-Do
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          aria-label="Nuova attività"
          title="Nuova attività"
          className="bg-blue-700 hover:bg-blue-800 text-white p-1.5 rounded-lg flex items-center justify-center transition-colors shadow-xs"
        >
          <Plus size={15} aria-hidden="true" />
        </button>
      </div>

      {/* Compact Icon + Count Filter Controls */}
      <div
        role="group"
        aria-label="Filtra attività"
        className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-bold"
      >
        <button
          type="button"
          onClick={() => setFilterState('all')}
          aria-label="Tutte le attività"
          title="Tutte"
          aria-pressed={filterState === 'all'}
          className={`py-1.5 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
            filterState === 'all'
              ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <ListTodo size={14} aria-hidden="true" />
          <span className="tabular-nums text-[11px]">{totalCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setFilterState('pending')}
          aria-label="Attività da fare"
          title="Da fare"
          aria-pressed={filterState === 'pending'}
          className={`py-1.5 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
            filterState === 'pending'
              ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <Square size={14} aria-hidden="true" />
          <span className="tabular-nums text-[11px]">{pendingCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setFilterState('completed')}
          aria-label="Attività completate"
          title="Completate"
          aria-pressed={filterState === 'completed'}
          className={`py-1.5 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
            filterState === 'completed'
              ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <CheckSquare size={14} aria-hidden="true" />
          <span className="tabular-nums text-[11px]">{completedCount}</span>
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

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Corso</label>
              <input
                type="text"
                placeholder="Es. Basi di Dati"
                value={newCourse}
                onChange={(e) => setNewCourse(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Scadenza</label>
              <input
                type="datetime-local"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>

            <div>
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

      {/* Decluttered Todo Items List with Collapsible Details & Click-to-Modify */}
      <div className="space-y-2">
        {filteredTodos.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200 font-medium">
            Nessuna attività
          </div>
        ) : (
          filteredTodos.map((todo) => {
            const relTime = todo.dueDate ? formatRelativeAcademicTime(todo.dueDate, refNow) : null;
            const absDate = todo.dueDate ? formatEventDateTimeHeader(todo.dueDate) : '';
            const isExpanded = expandedTodoIds.has(todo.id);

            let cardAccent = 'border-slate-200 border-l-4 border-l-slate-400 bg-white';
            if (todo.completed) {
              cardAccent = 'border-slate-200 border-l-4 border-l-emerald-500 bg-slate-50';
            } else if (todo.priority === 'alta' || relTime?.urgency === 'critical') {
              cardAccent = 'border-rose-200 border-l-4 border-l-rose-600 bg-white';
            } else if (todo.priority === 'media' || relTime?.urgency === 'warning') {
              cardAccent = 'border-amber-200 border-l-4 border-l-amber-500 bg-white';
            }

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
                      className="mt-0.5 text-blue-700 hover:text-blue-900 transition-colors shrink-0"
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
                        className={`text-sm font-bold leading-snug break-words ${
                          todo.completed ? 'line-through text-slate-600' : 'text-slate-900'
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
                          className="flex items-center justify-center p-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors shrink-0 -ml-1"
                        >
                          <ChevronDown
                            size={14}
                            aria-hidden="true"
                            className={`transform transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {relTime && (
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                              relTime.urgency === 'critical'
                                ? 'bg-rose-100 text-rose-900 border-rose-300'
                                : relTime.urgency === 'warning'
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : relTime.urgency === 'past'
                                ? 'bg-slate-200 text-slate-800 border-slate-300'
                                : 'bg-blue-50 text-blue-900 border-blue-200'
                            }`}
                          >
                            {relTime.label}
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
                      className="text-slate-600 hover:text-blue-700 p-1 rounded hover:bg-slate-100 transition-colors"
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
                      className="text-slate-600 hover:text-rose-700 p-1 rounded hover:bg-slate-100 transition-colors"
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
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <BookOpen size={12} className="text-blue-700 shrink-0" aria-hidden="true" />
                        <span>{todo.course}</span>
                      </div>
                    )}
                    <div className="text-[11px] font-mono text-slate-600">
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
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-4 border border-slate-300">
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
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Scadenza</label>
                  <input
                    type="datetime-local"
                    value={editTodoDueDate}
                    onChange={(e) => setEditTodoDueDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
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
