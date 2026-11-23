import React, { useState } from 'react';
import { TodoItem, PriorityLevel } from '../../types';
import { formatRelativeAcademicTime } from '../../utils/timeUtils';
import { CheckSquare, Square, Plus, Trash2 } from 'lucide-react';

interface TodoListViewProps {
  todos: TodoItem[];
  onToggleTodo: (id: string) => void;
  onAddTodo: (todo: TodoItem) => void;
  onDeleteTodo: (id: string) => void;
}

export const TodoListView: React.FC<TodoListViewProps> = ({
  todos,
  onToggleTodo,
  onAddTodo,
  onDeleteTodo
}) => {
  const [filterState, setFilterState] = useState<'all' | 'pending' | 'completed'>('all');
  const [newText, setNewText] = useState('');
  const [newCourse, setNewCourse] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('media');
  const [showAddForm, setShowAddForm] = useState(false);

  const filteredTodos = todos.filter(t => {
    if (filterState === 'pending') return !t.completed;
    if (filterState === 'completed') return t.completed;
    return true;
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;

    const newItem: TodoItem = {
      id: 'todo-' + Math.random().toString(36).substring(2, 9),
      text: newText.trim(),
      course: newCourse.trim() || undefined,
      dueDate: newDueDate ? new Date(newDueDate).toISOString() : undefined,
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

  const getPriorityStyle = (priority: PriorityLevel) => {
    switch (priority) {
      case 'alta':
        return 'text-rose-700 bg-rose-50 border-rose-200';
      case 'media':
        return 'text-amber-800 bg-amber-50 border-amber-200';
      case 'bassa':
        return 'text-slate-700 bg-slate-50 border-slate-200';
    }
  };

  return (
    <div className="space-y-3 font-sans">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <CheckSquare size={16} className="text-blue-600 shrink-0" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            Attività & To-Do ({filteredTodos.length})
          </h2>
        </div>

        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-2.5 py-1 rounded-lg border border-blue-200 flex items-center gap-1 transition-colors"
        >
          <Plus size={14} /> Nuova
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
        {(['all', 'pending', 'completed'] as const).map(state => (
          <button
            key={state}
            onClick={() => setFilterState(state)}
            className={`flex-1 py-1.5 rounded-md transition-colors text-center ${
              filterState === state
                ? 'bg-white text-blue-700 font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {state === 'all' && 'Tutte'}
            {state === 'pending' && 'Da fare'}
            {state === 'completed' && 'Completate'}
          </button>
        ))}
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
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500 font-medium"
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
              className="px-3 py-1.5 text-slate-600 hover:bg-slate-200 rounded-lg text-xs font-semibold"
            >
              Annulla
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-xs"
            >
              Salva Attività
            </button>
          </div>
        </form>
      )}

      {/* Todo items list */}
      <div className="space-y-2">
        {filteredTodos.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200 font-medium">
            Nessuna attività presente. Crea una nuova attività o trasformala da una notifica.
          </div>
        ) : (
          filteredTodos.map((todo) => {
            const relTime = todo.dueDate ? formatRelativeAcademicTime(todo.dueDate) : null;
            return (
              <div
                key={todo.id}
                className={`border rounded-xl p-3 flex items-start justify-between gap-3 transition-all ${
                  todo.completed
                    ? 'bg-slate-50/70 border-slate-200 opacity-75'
                    : 'bg-white border-slate-200 shadow-2xs hover:border-slate-300'
                }`}
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <button
                    onClick={() => onToggleTodo(todo.id)}
                    className="mt-0.5 text-blue-600 hover:text-blue-800 transition-colors shrink-0"
                    title={todo.completed ? 'Segna come non completata' : 'Segna come completata'}
                  >
                    {todo.completed ? (
                      <CheckSquare size={18} className="text-emerald-600" />
                    ) : (
                      <Square size={18} className="text-slate-500 hover:text-blue-600" />
                    )}
                  </button>

                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div
                      className={`text-xs font-bold leading-snug break-words ${
                        todo.completed ? 'line-through text-slate-500' : 'text-slate-900'
                      }`}
                    >
                      {todo.text}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
                      {todo.course && (
                        <span className="font-bold text-slate-800">{todo.course}</span>
                      )}

                      <span className={`px-2 py-0.5 rounded border text-xs font-bold uppercase ${getPriorityStyle(todo.priority)}`}>
                        {todo.priority}
                      </span>

                      {relTime && (
                        <span
                          className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                            relTime.urgency === 'critical'
                              ? 'bg-rose-100 text-rose-800'
                              : relTime.urgency === 'warning'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {relTime.label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteTodo(todo.id)}
                  className="text-slate-500 hover:text-rose-600 p-1 rounded hover:bg-slate-100 transition-colors shrink-0"
                  title="Elimina attività"
                  aria-label="Elimina attività"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
