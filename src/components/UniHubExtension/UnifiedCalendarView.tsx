import React, { useState } from 'react';
import { CalendarEvent, EventCategory, TodoItem, PriorityLevel, CalendarViewMode, CalendarSectionKey } from '../../types';
import {
  formatRelativeAcademicTime,
  formatEventDateTimeHeader,
  formatTimeRange,
  getCalendarSection,
  isWithinCalendarViewWindow,
  getCalendarDayColumns,
  isSameDay,
  getHourSlots
} from '../../utils/timeUtils';
import { Plus, Trash2, Calendar, MapPin, ChevronDown, Clock, Pencil, CheckSquare, Square } from 'lucide-react';

export type { CalendarViewMode };

export interface UnifiedCalendarViewProps {
  events: CalendarEvent[];
  onAddEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  onUpdateEvent?: (event: CalendarEvent) => void;
  todos?: TodoItem[];
  onUpdateTodo?: (todo: TodoItem) => void;
  onToggleTodo?: (id: string) => void;
  onDeleteTodo?: (id: string) => void;
  viewMode?: CalendarViewMode;
  onViewModeChange?: (mode: CalendarViewMode) => void;
  referenceDate?: Date;
}

const SECTIONS: { id: CalendarSectionKey; label: string; key: string }[] = [
  { id: 'oggi', label: 'Oggi', key: 'oggi' },
  { id: 'domani', label: 'Domani', key: 'domani' },
  { id: 'entro_7gg', label: 'Entro 7gg', key: 'entro 7gg' },
  { id: 'questo_mese', label: 'Questo mese', key: 'questo mese' }
];

function formatDateForInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatTimeForInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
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

export const UnifiedCalendarView: React.FC<UnifiedCalendarViewProps> = ({
  events,
  onAddEvent,
  onDeleteEvent,
  onUpdateEvent,
  todos = [],
  onUpdateTodo,
  onToggleTodo,
  onDeleteTodo,
  viewMode,
  onViewModeChange,
  referenceDate
}) => {
  const refNow = referenceDate ?? new Date();
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [internalViewMode, setInternalViewMode] = useState<CalendarViewMode>('list');
  const [showAddModal, setShowAddModal] = useState(false);
  const [expandedEventIds, setExpandedEventIds] = useState<Set<string>>(new Set());

  // Edit Event State
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [editEventTitle, setEditEventTitle] = useState('');
  const [editEventCourse, setEditEventCourse] = useState('');
  const [editEventDate, setEditEventDate] = useState('');
  const [editEventStartTime, setEditEventStartTime] = useState('');
  const [editEventEndTime, setEditEventEndTime] = useState('');
  const [editEventLocation, setEditEventLocation] = useState('');
  const [editEventCategory, setEditEventCategory] = useState<EventCategory>('lezione');
  const [editEventDescription, setEditEventDescription] = useState('');

  // Edit Todo State
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);
  const [editTodoText, setEditTodoText] = useState('');
  const [editTodoCourse, setEditTodoCourse] = useState('');
  const [editTodoDueDate, setEditTodoDueDate] = useState('');
  const [editTodoPriority, setEditTodoPriority] = useState<PriorityLevel>('media');
  const [editTodoCompleted, setEditTodoCompleted] = useState(false);

  // New event form state
  const [newTitle, setNewTitle] = useState('');
  const [newCourse, setNewCourse] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('14:00');
  const [newEndTime, setNewEndTime] = useState('16:00');
  const [newLocation, setNewLocation] = useState('');
  const [newCategory, setNewCategory] = useState<EventCategory>('lezione');

  const currentViewMode = viewMode ?? internalViewMode;

  const cycleViewMode = () => {
    const nextMode: CalendarViewMode =
      currentViewMode === 'list' ? '3days' : currentViewMode === '3days' ? '30days' : 'list';
    if (onViewModeChange) {
      onViewModeChange(nextMode);
    } else {
      setInternalViewMode(nextMode);
    }
  };

  const getViewModeLabel = (mode: CalendarViewMode) => {
    switch (mode) {
      case 'list':
        return 'Vista lista';
      case '3days':
        return 'Vista 3 giorni';
      case '30days':
        return 'Vista 30 giorni';
    }
  };

  // Toggle expand/collapse of event card
  const toggleExpand = (id: string) => {
    setExpandedEventIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const openEditEvent = (evt: CalendarEvent) => {
    setEditingEvent(evt);
    setEditEventTitle(evt.title);
    setEditEventCourse(evt.course || '');
    setEditEventDate(formatDateForInput(evt.start));
    setEditEventStartTime(formatTimeForInput(evt.start));
    setEditEventEndTime(formatTimeForInput(evt.end));
    setEditEventLocation(evt.location || '');
    setEditEventCategory(evt.category);
    setEditEventDescription(evt.description || '');
  };

  const openEditTodo = (todo: TodoItem) => {
    setEditingTodo(todo);
    setEditTodoText(todo.text);
    setEditTodoCourse(todo.course || '');
    setEditTodoDueDate(formatDateTimeLocalForInput(todo.dueDate));
    setEditTodoPriority(todo.priority);
    setEditTodoCompleted(todo.completed);
  };

  const handleSaveEditEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent || !editEventTitle.trim()) return;

    const startIso = editEventDate && editEventStartTime
      ? new Date(`${editEventDate}T${editEventStartTime}:00`).toISOString()
      : editingEvent.start;
    const endIso = editEventDate && editEventEndTime
      ? new Date(`${editEventDate}T${editEventEndTime}:00`).toISOString()
      : editingEvent.end;

    const updated: CalendarEvent = {
      ...editingEvent,
      title: editEventTitle.trim(),
      course: editEventCourse.trim() || undefined,
      start: startIso,
      end: endIso,
      location: editEventLocation.trim() || undefined,
      category: editEventCategory,
      description: editEventDescription.trim() || undefined
    };

    onUpdateEvent?.(updated);
    setEditingEvent(null);
  };

  const handleSaveEditTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTodo || !editTodoText.trim()) return;

    const updated: TodoItem = {
      ...editingTodo,
      text: editTodoText.trim(),
      course: editTodoCourse.trim() || undefined,
      dueDate: editTodoDueDate ? new Date(editTodoDueDate).toISOString() : undefined,
      priority: editTodoPriority,
      completed: editTodoCompleted
    };

    onUpdateTodo?.(updated);
    setEditingTodo(null);
  };

  // Sort chronologically
  const sortedEvents = [...events].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  // Filter events by view window and category
  const filteredEvents = sortedEvents.filter(e => {
    if (!isWithinCalendarViewWindow(e.start, currentViewMode, refNow)) return false;
    if (filterCategory === 'all') return true;
    return e.category === filterCategory;
  });

  // Filter todos by view window
  const sortedTodos = [...todos].sort((a, b) => {
    const timeA = a.dueDate ? new Date(a.dueDate).getTime() : 0;
    const timeB = b.dueDate ? new Date(b.dueDate).getTime() : 0;
    return timeA - timeB;
  });

  const filteredTodos = sortedTodos.filter(t => {
    if (filterCategory !== 'all') return false;
    return isWithinCalendarViewWindow(t.dueDate, currentViewMode, refNow);
  });

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newDate) return;

    const startIso = new Date(`${newDate}T${newStartTime}:00`).toISOString();
    const endIso = new Date(`${newDate}T${newEndTime}:00`).toISOString();

    const created: CalendarEvent = {
      id: 'manual-' + Math.random().toString(36).substring(2, 9),
      title: newTitle,
      course: newCourse || 'Personale',
      start: startIso,
      end: endIso,
      location: newLocation || 'Università di Pisa',
      category: newCategory,
      source: 'unihub'
    };

    onAddEvent(created);
    setNewTitle('');
    setNewCourse('');
    setNewLocation('');
    setShowAddModal(false);
  };

  const getCategoryBadgeClass = (category: EventCategory) => {
    switch (category) {
      case 'prova_itinere':
        return 'text-rose-700 bg-rose-50 border-rose-200';
      case 'esame':
        return 'text-amber-800 bg-amber-50 border-amber-200';
      case 'lezione':
        return 'text-blue-700 bg-blue-50 border-blue-200';
      case 'scadenza_admin':
        return 'text-purple-700 bg-purple-50 border-purple-200';
      case 'ricevimento':
        return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      default:
        return 'text-slate-700 bg-slate-50 border-slate-200';
    }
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
      {/* Calendar Bar: Title & Filter */}
      <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Calendar size={16} className="text-blue-600 shrink-0" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            Calendario Accademico ({filteredEvents.length + filteredTodos.length})
          </h2>
          <button
            type="button"
            onClick={cycleViewMode}
            className="text-xs bg-slate-100 hover:bg-slate-200 text-blue-700 font-bold px-2 py-0.5 rounded border border-slate-300 flex items-center gap-1 transition-colors"
            title="Cambia vista calendario (Lista -> 3 giorni -> 30 giorni)"
            aria-label="Cambia vista calendario"
          >
            <Clock size={12} className="text-blue-600" />
            <span>{getViewModeLabel(currentViewMode)}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-700 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">Tutte le categorie</option>
            <option value="prova_itinere">Prove in itinere</option>
            <option value="esame">Appelli esami</option>
            <option value="lezione">Lezioni</option>
            <option value="scadenza_admin">Scadenze tasse/admin</option>
            <option value="ricevimento">Ricevimenti</option>
          </select>

          <button
            onClick={() => setShowAddModal(true)}
            className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-2.5 py-1 rounded-lg border border-blue-200 flex items-center gap-1 transition-colors"
          >
            <Plus size={14} /> Aggiungi
          </button>
        </div>
      </div>

      {/* Calendar View Body: List View vs 3-Day / 30-Day Column Calendar Grid View */}
      {currentViewMode === 'list' ? (
        <div className="space-y-4">
          {SECTIONS.map((section) => {
            const sectionEvents = filteredEvents.filter(e => getCalendarSection(e.start, refNow) === section.id);
            const sectionTodos = filteredTodos.filter(t => getCalendarSection(t.dueDate, refNow) === section.id);
            const totalSectionItems = sectionEvents.length + sectionTodos.length;

            return (
              <div key={section.id} className="space-y-2">
                {/* Section Header Separator */}
                <div className="flex items-center gap-2 pt-1 pb-0.5" data-section={section.id}>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                      {section.label}
                    </span>
                    <span
                      className="text-[10px] font-bold text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded-full"
                      aria-label={`Conteggio ${section.label}`}
                    >
                      {totalSectionItems}
                    </span>
                  </div>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                {/* Section Items */}
                {totalSectionItems === 0 ? (
                  <div className="p-2.5 text-center text-xs text-slate-400 bg-slate-50/50 rounded-lg border border-dashed border-slate-200 italic font-medium">
                    Nessun elemento
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* Events in this section */}
                    {sectionEvents.map((evt) => {
                      const relTime = formatRelativeAcademicTime(evt.start);
                      const dateTimeHeader = formatEventDateTimeHeader(evt.start, evt.end);
                      const isExpanded = expandedEventIds.has(evt.id);

                      let urgencyBorder = 'border-slate-200';
                      let urgencyBg = 'bg-white';
                      if (relTime.urgency === 'critical') {
                        urgencyBorder = 'border-rose-300';
                        urgencyBg = 'bg-rose-50/20';
                      } else if (relTime.urgency === 'warning') {
                        urgencyBorder = 'border-amber-300';
                        urgencyBg = 'bg-amber-50/20';
                      }

                      return (
                        <div
                          key={evt.id}
                          onClick={() => openEditEvent(evt)}
                          className={`border ${urgencyBorder} ${urgencyBg} rounded-xl p-3 shadow-2xs hover:shadow-xs transition-all cursor-pointer`}
                        >
                          {/* Top line: Course Name + Category badge + Edit + Delete */}
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <span
                                className="font-bold text-xs text-blue-700 truncate"
                                title={evt.course && evt.course.trim().length > 0 ? evt.course.trim() : 'Attività Accademica'}
                              >
                                {evt.course && evt.course.trim().length > 0 ? evt.course.trim() : 'Attività Accademica'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`text-xs font-semibold border px-2 py-0.5 rounded uppercase ${getCategoryBadgeClass(
                                  evt.category
                                )}`}
                              >
                                {evt.category.replace('_', ' ')}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditEvent(evt);
                                }}
                                className="text-slate-500 hover:text-blue-600 p-1 rounded hover:bg-slate-100 transition-colors"
                                title="Modifica evento"
                                aria-label="Modifica evento"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteEvent(evt.id);
                                }}
                                className="text-slate-500 hover:text-rose-600 p-1 rounded hover:bg-slate-100 transition-colors"
                                title="Elimina evento"
                                aria-label="Elimina evento"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Date/Day header alongside time range (e.g. "sab 28 nov · 12:30 - 14:30") */}
                          <div className="flex items-center mb-1.5 text-xs">
                            <div
                              className={`inline-flex items-center gap-1.5 font-bold font-mono rounded transition-colors ${
                                relTime.urgency === 'warning'
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5'
                                  : relTime.urgency === 'critical'
                                  ? 'bg-rose-100 text-rose-900 border border-rose-300 px-2 py-0.5'
                                  : 'text-slate-800 px-0.5 py-0.5'
                              }`}
                            >
                              <Calendar
                                size={13}
                                className={`shrink-0 ${
                                  relTime.urgency === 'warning'
                                    ? 'text-amber-700'
                                    : relTime.urgency === 'critical'
                                    ? 'text-rose-700'
                                    : 'text-blue-600'
                                }`}
                              />
                              <span>{dateTimeHeader || 'Data da definire'}</span>
                            </div>
                          </div>

                          {/* Event Title - Clickable & Keyboard Accessible */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => openEditEvent(evt)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleExpand(evt.id);
                              }
                            }}
                            aria-expanded={isExpanded}
                            className="font-bold text-sm text-slate-900 leading-snug cursor-pointer hover:text-blue-700 transition-colors mb-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                            title="Clicca per modificare l'evento"
                          >
                            {evt.title}
                          </div>

                          {/* Expand / Collapse toggle button */}
                          <div className="flex items-center justify-between pt-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(evt.id);
                              }}
                              className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-blue-700 transition-colors focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-1 -ml-1"
                              aria-expanded={isExpanded}
                            >
                              <ChevronDown
                                size={14}
                                className={`transform transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                              />
                              <span>{isExpanded ? 'Nascondi dettagli aula' : 'Mostra aula e dettagli'}</span>
                            </button>
                          </div>

                          {/* Collapsible Location details (hidden by default, revealed on expansion) */}
                          {isExpanded && (
                            <div className="pt-2.5 mt-2 border-t border-slate-200/80 space-y-1.5 animate-in fade-in duration-150">
                              {evt.location && evt.location.trim().length > 0 ? (
                                <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                                  <MapPin size={14} className="text-rose-500 shrink-0" />
                                  <span>
                                    <strong className="text-slate-800">Aula / Luogo:</strong> {evt.location.trim()}
                                  </span>
                                </div>
                              ) : (
                                <div className="text-xs text-slate-500 italic">Nessun luogo specificato.</div>
                              )}
                              {evt.description && evt.description.trim().length > 0 && (
                                <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-2 rounded-lg border border-slate-200">
                                  {evt.description.trim()}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Todos in this section */}
                    {sectionTodos.map((todo) => {
                      const relTime = todo.dueDate ? formatRelativeAcademicTime(todo.dueDate) : null;
                      return (
                        <div
                          key={todo.id}
                          onClick={() => openEditTodo(todo)}
                          className={`border rounded-xl p-3 flex items-start justify-between gap-3 transition-all cursor-pointer ${
                            todo.completed
                              ? 'bg-slate-50/70 border-slate-200 opacity-75'
                              : 'bg-white border-slate-200 shadow-2xs hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleTodo?.(todo.id);
                              }}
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

                                <span
                                  className={`px-2 py-0.5 rounded border text-xs font-bold uppercase ${getPriorityStyle(
                                    todo.priority
                                  )}`}
                                >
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

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditTodo(todo);
                              }}
                              className="text-slate-500 hover:text-blue-600 p-1 rounded hover:bg-slate-100 transition-colors"
                              title="Modifica attività"
                              aria-label="Modifica attività"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteTodo?.(todo.id);
                              }}
                              className="text-slate-500 hover:text-rose-600 p-1 rounded hover:bg-slate-100 transition-colors"
                              title="Elimina attività"
                              aria-label="Elimina attività"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Column-based Calendar Grid View for 3days and 30days */
        (() => {
          const numDays = currentViewMode === '3days' ? 3 : 30;
          const dayColumns = getCalendarDayColumns(numDays, refNow);

          let minHour = 8;
          let maxHour = 20;
          filteredEvents.forEach(e => {
            const d = new Date(e.start);
            if (!isNaN(d.getTime())) {
              const h = d.getHours();
              if (h < minHour) minHour = Math.max(0, h);
              if (h > maxHour) maxHour = Math.min(23, h);
            }
          });
          filteredTodos.forEach(t => {
            if (t.dueDate) {
              const d = new Date(t.dueDate);
              if (!isNaN(d.getTime())) {
                const h = d.getHours();
                if (h < minHour) minHour = Math.max(0, h);
                if (h > maxHour) maxHour = Math.min(23, h);
              }
            }
          });
          const hourSlots = getHourSlots(minHour, maxHour);
          const is30Days = currentViewMode === '30days';

          return (
            <div className="space-y-2">
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table
                    className={`border-collapse table-fixed text-left ${
                      is30Days ? 'min-w-[2800px] w-full' : 'w-full'
                    }`}
                  >
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th
                          className={`w-16 min-w-[64px] p-2 text-center text-[11px] font-bold text-slate-500 uppercase border-r border-slate-200 sticky top-0 ${
                            is30Days ? 'left-0 z-20 bg-slate-100' : 'bg-slate-50 z-10'
                          }`}
                        >
                          Ora
                        </th>
                        {dayColumns.map((col) => (
                          <th
                            key={col.isoDateStr}
                            className={`p-2 text-center border-r border-slate-200 last:border-r-0 sticky top-0 z-10 ${
                              is30Days ? 'w-24 min-w-[96px]' : ''
                            } ${col.isToday ? 'bg-blue-50/70' : 'bg-slate-50'}`}
                          >
                            <div className="flex flex-col items-center justify-center">
                              <span
                                className={`text-xs font-bold ${
                                  col.isToday ? 'text-blue-700' : 'text-slate-800'
                                }`}
                              >
                                {col.dayLabel}
                              </span>
                              <span className="text-[10px] text-slate-500 font-medium font-mono">
                                {col.subLabel}
                              </span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {/* Optional All-Day / Unscheduled row if any items have no specific hour */}
                      {(() => {
                        const unscheduledEvents = filteredEvents.filter(e => isNaN(new Date(e.start).getTime()));
                        const unscheduledTodos = filteredTodos.filter(t => !t.dueDate || isNaN(new Date(t.dueDate).getTime()));
                        if (unscheduledEvents.length === 0 && unscheduledTodos.length === 0) return null;

                        return (
                          <tr className="border-b-2 border-slate-200 bg-slate-50/80">
                            <td
                              className={`w-16 min-w-[64px] p-1.5 text-center text-[10px] font-bold text-slate-500 uppercase border-r border-slate-200 align-top ${
                                is30Days ? 'sticky left-0 z-10 bg-slate-100' : 'bg-slate-50'
                              }`}
                            >
                              Tutto il giorno
                            </td>
                            {dayColumns.map((col, colIdx) => {
                              const colUnscheduledTodos = colIdx === 0 ? unscheduledTodos : [];
                              const colUnscheduledEvents = colIdx === 0 ? unscheduledEvents : [];
                              return (
                                <td
                                  key={'allday-' + col.isoDateStr}
                                  className="p-1 border-r border-slate-200 last:border-r-0 align-top bg-slate-50/40"
                                >
                                  {colUnscheduledEvents.map(evt => (
                                    <div
                                      key={evt.id}
                                      role="button"
                                      tabIndex={0}
                                      aria-label="Modifica evento"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditEvent(evt);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          openEditEvent(evt);
                                        }
                                      }}
                                      className="p-1 mb-1 rounded border border-blue-200 bg-blue-50/80 text-xs text-left cursor-pointer flex items-center justify-between gap-1"
                                      title="Clicca per modificare l'evento"
                                    >
                                      <div className="font-bold text-blue-900 truncate">{evt.title}</div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openEditEvent(evt);
                                        }}
                                        className="text-slate-400 hover:text-blue-600 p-0.5 rounded transition-colors shrink-0"
                                        title="Modifica evento"
                                        aria-label="Modifica evento"
                                      >
                                        <Pencil size={11} />
                                      </button>
                                    </div>
                                  ))}
                                  {colUnscheduledTodos.map(todo => (
                                    <div
                                      key={todo.id}
                                      role="button"
                                      tabIndex={0}
                                      aria-label="Modifica attività"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditTodo(todo);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          openEditTodo(todo);
                                        }
                                      }}
                                      className="p-1 mb-1 rounded border border-amber-200 bg-amber-50/80 text-xs text-left cursor-pointer flex items-center justify-between gap-1"
                                      title="Clicca per modificare attività"
                                    >
                                      <div className="font-bold text-amber-900 truncate">{todo.text}</div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openEditTodo(todo);
                                        }}
                                        className="text-slate-400 hover:text-blue-600 p-0.5 rounded transition-colors shrink-0"
                                        title="Modifica attività"
                                        aria-label="Modifica attività"
                                      >
                                        <Pencil size={11} />
                                      </button>
                                    </div>
                                  ))}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })()}

                      {hourSlots.map((hourStr) => {
                        const hourNum = parseInt(hourStr.split(':')[0], 10);
                        return (
                          <tr
                            key={hourStr}
                            className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/20"
                          >
                            <td
                              className={`w-16 min-w-[64px] p-1.5 text-center font-mono text-[11px] font-bold text-slate-400 border-r border-slate-200 align-top select-none ${
                                is30Days ? 'sticky left-0 z-10 bg-slate-100' : 'bg-slate-50/60'
                              }`}
                            >
                              {hourStr}
                            </td>
                            {dayColumns.map((col) => {
                              const colEvents = filteredEvents.filter(
                                e => isSameDay(new Date(e.start), col.date) && new Date(e.start).getHours() === hourNum
                              );
                              const colTodos = filteredTodos.filter(
                                t => t.dueDate && isSameDay(new Date(t.dueDate), col.date) && new Date(t.dueDate).getHours() === hourNum
                              );
                              const hasItems = colEvents.length > 0 || colTodos.length > 0;

                              return (
                                <td
                                  key={col.isoDateStr + hourStr}
                                  className={`p-1 border-r border-slate-100 last:border-r-0 align-top transition-colors min-h-[48px] h-12 ${
                                    col.isToday ? 'bg-blue-50/10' : ''
                                  } ${hasItems ? 'bg-slate-50/50' : ''}`}
                                >
                                  <div className="space-y-1">
                                    {colEvents.map(evt => {
                                      const timeRange = formatTimeRange(evt.start, evt.end);
                                      return (
                                        <div
                                          key={evt.id}
                                          role="button"
                                          tabIndex={0}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openEditEvent(evt);
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                              e.preventDefault();
                                              openEditEvent(evt);
                                            }
                                          }}
                                          className="group relative p-1.5 rounded-lg border border-slate-200 bg-white hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer text-left shadow-2xs"
                                          title="Clicca per modificare l'evento"
                                        >
                                          <div className="flex items-center justify-between gap-1 mb-0.5">
                                            <span className="font-mono text-[10px] font-bold text-blue-700 truncate">
                                              {timeRange || hourStr}
                                            </span>
                                            <div className="flex items-center gap-0.5 shrink-0">
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  openEditEvent(evt);
                                                }}
                                                className="text-slate-400 hover:text-blue-600 p-0.5 rounded transition-colors"
                                                title="Modifica evento"
                                                aria-label="Modifica evento"
                                              >
                                                <Pencil size={11} />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  onDeleteEvent(evt.id);
                                                }}
                                                className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors"
                                                title="Elimina evento"
                                                aria-label="Elimina evento"
                                              >
                                                <Trash2 size={11} />
                                              </button>
                                            </div>
                                          </div>
                                          <div className="font-bold text-xs text-slate-900 leading-tight line-clamp-2">
                                            {evt.title}
                                          </div>
                                          {evt.course && (
                                            <div className="text-[10px] font-semibold text-slate-600 truncate mt-0.5">
                                              {evt.course}
                                            </div>
                                          )}
                                          {evt.location && (
                                            <div className="flex items-center gap-0.5 text-[9px] text-slate-500 mt-0.5 truncate">
                                              <MapPin size={9} className="text-rose-500 shrink-0" />
                                              <span className="truncate">{evt.location}</span>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}

                                    {colTodos.map(todo => {
                                      const todoTime = todo.dueDate
                                        ? new Date(todo.dueDate).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
                                        : '';
                                      return (
                                        <div
                                          key={todo.id}
                                          role="button"
                                          tabIndex={0}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openEditTodo(todo);
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                              e.preventDefault();
                                              openEditTodo(todo);
                                            }
                                          }}
                                          className={`group relative p-1.5 rounded-lg border text-left cursor-pointer transition-all shadow-2xs ${
                                            todo.completed
                                              ? 'bg-slate-50 border-slate-200 opacity-60'
                                              : 'bg-amber-50/50 border-amber-200 hover:border-amber-400 hover:shadow-xs'
                                          }`}
                                          title="Clicca per modificare attività"
                                        >
                                          <div className="flex items-center justify-between gap-1 mb-0.5">
                                            <span className="font-mono text-[10px] font-bold text-amber-800 truncate">
                                              {todoTime || 'Attività'}
                                            </span>
                                            <div className="flex items-center gap-0.5 shrink-0">
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  onToggleTodo?.(todo.id);
                                                }}
                                                className="text-slate-400 hover:text-blue-600 p-0.5 rounded transition-colors"
                                                title={todo.completed ? 'Segna come non completata' : 'Segna come completata'}
                                              >
                                                {todo.completed ? (
                                                  <CheckSquare size={11} className="text-emerald-600" />
                                                ) : (
                                                  <Square size={11} className="text-slate-400" />
                                                )}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  openEditTodo(todo);
                                                }}
                                                className="text-slate-400 hover:text-blue-600 p-0.5 rounded transition-colors"
                                                title="Modifica attività"
                                                aria-label="Modifica attività"
                                              >
                                                <Pencil size={11} />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  onDeleteTodo?.(todo.id);
                                                }}
                                                className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors"
                                                title="Elimina attività"
                                                aria-label="Elimina attività"
                                              >
                                                <Trash2 size={11} />
                                              </button>
                                            </div>
                                          </div>
                                          <div
                                            className={`font-bold text-xs leading-tight line-clamp-2 ${
                                              todo.completed ? 'line-through text-slate-500' : 'text-slate-900'
                                            }`}
                                          >
                                            {todo.text}
                                          </div>
                                          {todo.course && (
                                            <div className="text-[10px] font-semibold text-slate-600 truncate mt-0.5">
                                              {todo.course}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* Manual Add Event Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-4 border border-slate-300">
            <h3 className="font-bold text-sm text-slate-900 mb-3">Aggiungi Evento a UniHub</h3>
            <form onSubmit={handleCreateEvent} className="space-y-2.5 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Titolo *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Es. Ricevimento straordinario..."
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Insegnamento
                </label>
                <input
                  type="text"
                  value={newCourse}
                  onChange={(e) => setNewCourse(e.target.value)}
                  placeholder="Es. Basi di Dati"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Inizio</label>
                  <input
                    type="time"
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Fine</label>
                  <input
                    type="time"
                    value={newEndTime}
                    onChange={(e) => setNewEndTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Categoria</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as EventCategory)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  >
                    <option value="lezione">Lezione</option>
                    <option value="prova_itinere">Prova in Itinere</option>
                    <option value="esame">Esame</option>
                    <option value="scadenza_admin">Scadenza Admin</option>
                    <option value="ricevimento">Ricevimento</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Aula / Luogo</label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Es. Aula C2"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200 mt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-xs font-medium"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold text-xs shadow-xs"
                >
                  Salva Evento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interactive Edit Event Modal */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-4 border border-slate-300">
            <h3 className="font-bold text-sm text-slate-900 mb-3">Modifica Evento</h3>
            <form onSubmit={handleSaveEditEvent} className="space-y-2.5 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Titolo *
                </label>
                <input
                  type="text"
                  required
                  value={editEventTitle}
                  onChange={(e) => setEditEventTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Insegnamento
                </label>
                <input
                  type="text"
                  value={editEventCourse}
                  onChange={(e) => setEditEventCourse(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={editEventDate}
                    onChange={(e) => setEditEventDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Inizio</label>
                  <input
                    type="time"
                    value={editEventStartTime}
                    onChange={(e) => setEditEventStartTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Fine</label>
                  <input
                    type="time"
                    value={editEventEndTime}
                    onChange={(e) => setEditEventEndTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Categoria</label>
                  <select
                    value={editEventCategory}
                    onChange={(e) => setEditEventCategory(e.target.value as EventCategory)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  >
                    <option value="lezione">Lezione</option>
                    <option value="prova_itinere">Prova in Itinere</option>
                    <option value="esame">Esame</option>
                    <option value="scadenza_admin">Scadenza Admin</option>
                    <option value="ricevimento">Ricevimento</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Aula / Luogo</label>
                  <input
                    type="text"
                    value={editEventLocation}
                    onChange={(e) => setEditEventLocation(e.target.value)}
                    placeholder="Es. Aula C2"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Descrizione</label>
                <textarea
                  rows={2}
                  value={editEventDescription}
                  onChange={(e) => setEditEventDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200 mt-3">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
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
            </form>
          </div>
        </div>
      )}

      {/* Interactive Edit Todo Modal */}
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
                  placeholder="Es. Reti Logiche"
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
                  id="editTodoCompletedCheckbox"
                  checked={editTodoCompleted}
                  onChange={(e) => setEditTodoCompleted(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="editTodoCompletedCheckbox" className="text-xs font-semibold text-slate-700">
                  Segna come completata
                </label>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200 mt-3">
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
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
