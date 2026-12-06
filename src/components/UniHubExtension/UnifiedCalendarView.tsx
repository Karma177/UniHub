import React, { useState, useRef, useEffect } from 'react';
import { CalendarEvent, EventCategory, TodoItem, PriorityLevel, CalendarViewMode } from '../../types';
import {
  formatRelativeAcademicTime,
  formatCalendarEventHeader,
  formatEventDateTimeHeader,
  formatTimeRange,
  isWithinCalendarViewWindow,
  getCalendarDayColumns,
  isSameDay,
  getHourSlots,
  getUrgencyTheme,
  getPriorityFlagStyle,
  isEventExpired,
  formatIsoToItalianDateTime,
  formatItalianSlashDate,
  formatIsoToHhMm,
  getCurrentHhMm,
  applyItalianSlashDateInputWithCaret,
  parseTodoDueDateTime,
  parseItalianDateTimeInput,
  parseItalianDateToYyyyMmDd
} from '../../utils/timeUtils';
import {
  RecurrenceConfig,
  RecurrenceFrequency,
  SeriesEditScope,
  ITALIAN_WEEKDAY_OPTIONS,
  getDefaultUntilDate,
  formatYyyyMmDd,
  generateRecurringEvents,
  inferRecurrenceFromSeries,
  applySeriesEventEdit,
  applySeriesEventDelete
} from '../../utils/recurrenceUtils';
import { Plus, Trash2, Calendar, Calendar1, CalendarDays, List, MapPin, ChevronDown, Pencil, CheckSquare, Square, BookOpen, Flag, AlertTriangle, GraduationCap, Clock, Users, FileCheck, Repeat, SlidersHorizontal, History } from 'lucide-react';

export type { CalendarViewMode };

export interface UnifiedCalendarViewProps {
  events: CalendarEvent[];
  onAddEvent: (event: CalendarEvent) => void;
  onAddEvents?: (events: CalendarEvent[]) => void;
  onDeleteEvent: (id: string) => void;
  onUpdateEvent?: (event: CalendarEvent) => void;
  onUpdateEvents?: (nextAllEvents: CalendarEvent[], title?: string) => void;
  todos?: TodoItem[];
  onUpdateTodo?: (todo: TodoItem) => void;
  onToggleTodo?: (id: string) => void;
  onDeleteTodo?: (id: string) => void;
  viewMode?: CalendarViewMode;
  onViewModeChange?: (mode: CalendarViewMode) => void;
  referenceDate?: Date;
  defaultDisplayMode?: 'calendar' | 'list';
}

function formatDateForInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatTimeForInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

function formatDateTimeLocalForInput(iso?: string | null): string {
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

const RECURRENCE_FREQUENCY_OPTIONS: Array<{ id: RecurrenceFrequency; label: string }> = [
  { id: 'once', label: 'Una volta' },
  { id: 'daily', label: 'Ogni giorno' },
  { id: 'weekly', label: 'Ogni settimana' },
  { id: 'monthly', label: 'Ogni mese' },
  { id: 'custom', label: 'Personalizzato' }
];

interface RecurrenceControlsProps {
  testId?: string;
  untilInputId: string;
  freq: RecurrenceFrequency;
  onSelectFreq: (freq: RecurrenceFrequency) => void;
  weekdays: number[];
  onToggleWeekday: (dayValue: number) => void;
  until: string;
  onUntilChange: (val: string) => void;
}

const RecurrenceControls: React.FC<RecurrenceControlsProps> = ({
  testId = 'event-recurrence-section',
  untilInputId,
  freq,
  onSelectFreq,
  weekdays,
  onToggleWeekday,
  until,
  onUntilChange
}) => (
  <div
    data-testid={testId}
    className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
  >
    <div className="flex items-center justify-between gap-1">
      <label className="text-xs font-bold text-slate-700 uppercase flex items-center gap-1">
        <Repeat size={12} className="text-blue-700" aria-hidden="true" />
        <span>Ripetizione</span>
      </label>
    </div>

    <div className="flex items-center gap-1.5 flex-wrap">
      {RECURRENCE_FREQUENCY_OPTIONS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onSelectFreq(opt.id)}
          aria-pressed={freq === opt.id}
          className={`px-2 py-0.5 text-[11px] rounded-lg font-bold border transition-colors cursor-pointer ${
            freq === opt.id
              ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>

    {freq === 'custom' && (
      <div className="space-y-1.5 pt-1 border-t border-slate-200/80">
        <div className="text-[11px] font-semibold text-slate-700">
          Giorni della settimana:
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {ITALIAN_WEEKDAY_OPTIONS.map((day) => {
            const selected = weekdays.includes(day.value);
            return (
              <button
                key={day.value}
                type="button"
                onClick={() => onToggleWeekday(day.value)}
                aria-pressed={selected}
                aria-label={day.label}
                title={day.label}
                className={`px-2 py-0.5 text-[11px] rounded-md font-bold border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {day.short}
              </button>
            );
          })}
        </div>
      </div>
    )}

    {freq !== 'once' && (
      <div className="pt-1 border-t border-slate-200/80 flex items-center justify-between gap-2">
        <label
          htmlFor={untilInputId}
          className="text-[11px] font-semibold text-slate-700 shrink-0"
        >
          Fino a..
        </label>
        <input
          id={untilInputId}
          type="text"
          placeholder="gg/mm/aa"
          value={until}
          onChange={(e) => {
            applyItalianSlashDateInputWithCaret(e.currentTarget, until, onUntilChange);
          }}
          className="flex-1 min-w-0 border border-slate-300 rounded px-2 py-1 text-xs font-mono bg-white text-slate-800 focus:outline-none focus:border-blue-500"
        />
      </div>
    )}
  </div>
);

type PendingSeriesAction =
  | {
      kind: 'edit';
      original: CalendarEvent;
      updated: CalendarEvent;
      updatedRecurrence?: RecurrenceConfig;
    }
  | {
      kind: 'delete';
      original: CalendarEvent;
    };

export const UnifiedCalendarView: React.FC<UnifiedCalendarViewProps> = ({
  events,
  onAddEvent,
  onAddEvents,
  onDeleteEvent,
  onUpdateEvent,
  onUpdateEvents,
  todos = [],
  onUpdateTodo,
  onToggleTodo,
  onDeleteTodo,
  viewMode,
  onViewModeChange,
  referenceDate,
  defaultDisplayMode = 'calendar'
}) => {
  const refNow = referenceDate ?? new Date();
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [internalViewMode, setInternalViewMode] = useState<CalendarViewMode>(
    defaultDisplayMode === 'list' ? 'list' : '1day'
  );
  const [displayMode, setDisplayMode] = useState<'calendar' | 'list'>(defaultDisplayMode);
  const [listRange, setListRange] = useState<'1day' | '3days' | 'all'>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [addEventDetailsOpen, setAddEventDetailsOpen] = useState(false);
  const [expandedEventIds, setExpandedEventIds] = useState<Set<string>>(new Set());
  const [showFutureMonths, setShowFutureMonths] = useState(false);

  // Edit Event State
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [editEventDetailsOpen, setEditEventDetailsOpen] = useState(false);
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
  const [editTodoDueTime, setEditTodoDueTime] = useState('');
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
  const [customDurationOpen, setCustomDurationOpen] = useState(false);
  const [advancedAddMode, setAdvancedAddMode] = useState(false);
  const [recurrenceFreq, setRecurrenceFreq] = useState<RecurrenceFrequency>('once');
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<number[]>([]);
  const [recurrenceUntil, setRecurrenceUntil] = useState('');
  const [recurrenceUntilTouched, setRecurrenceUntilTouched] = useState(false);
  const [showExpiredInList, setShowExpiredInList] = useState(false);
  const [editAdvancedMode, setEditAdvancedMode] = useState(false);
  const [editRecurrenceFreq, setEditRecurrenceFreq] = useState<RecurrenceFrequency>('once');
  const [editRecurrenceWeekdays, setEditRecurrenceWeekdays] = useState<number[]>([]);
  const [editRecurrenceUntil, setEditRecurrenceUntil] = useState('');
  const [editRecurrenceUntilTouched, setEditRecurrenceUntilTouched] = useState(false);
  const [editInitialRecurrence, setEditInitialRecurrence] = useState<{
    frequency: RecurrenceFrequency;
    weekdaysKey: string;
    untilYyyyMmDd?: string;
  } | null>(null);
  const [pendingSeriesAction, setPendingSeriesAction] = useState<PendingSeriesAction | null>(null);
  const [editCustomDurationOpen, setEditCustomDurationOpen] = useState(false);
  const timeGridScrollRef = useRef<HTMLDivElement>(null);
  const todayListAnchorRef = useRef<HTMLDivElement>(null);

  const currentViewMode = viewMode ?? internalViewMode;
  const effectiveDisplayMode = currentViewMode === 'list' ? 'list' : displayMode;

  useEffect(() => {
    if (effectiveDisplayMode === 'list' && showExpiredInList && typeof window !== 'undefined') {
      const raf = window.requestAnimationFrame(() => {
        todayListAnchorRef.current?.scrollIntoView({ block: 'start' });
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [showExpiredInList, effectiveDisplayMode]);

  const openAddModal = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const nowTime = `${hh}:${mm}`;
    const todayIso = formatYyyyMmDd(now);
    setNewDate(formatItalianSlashDate(now));
    setNewStartTime(nowTime);
    setNewEndTime(computeEndTime(nowTime, 120));
    setRecurrenceUntil(formatItalianSlashDate(getDefaultUntilDate(todayIso)));
    setRecurrenceUntilTouched(false);
    setAdvancedAddMode(false);
    setRecurrenceFreq('once');
    setRecurrenceWeekdays([]);
    setShowAddModal(true);
  };

  const handleSelectViewMode = (mode: CalendarViewMode) => {
    if (onViewModeChange) {
      onViewModeChange(mode);
    } else {
      setInternalViewMode(mode);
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
    setEditEventDetailsOpen(false);
    setEditEventTitle(evt.title);
    setEditEventCourse(evt.course || '');
    const formattedDate = evt.start ? formatItalianSlashDate(evt.start) : '';
    setEditEventDate(formattedDate);
    setEditEventStartTime(formatTimeForInput(evt.start));
    setEditEventEndTime(formatTimeForInput(evt.end));
    setEditEventLocation(evt.location || '');
    setEditEventCategory(evt.category);
    setEditEventDescription(evt.description || '');

    const inferred = inferRecurrenceFromSeries(events, evt);
    const startYyyyMmDd = parseItalianDateToYyyyMmDd(formattedDate) || formatYyyyMmDd(new Date());
    setEditAdvancedMode(inferred.isSeries);
    setEditRecurrenceFreq(inferred.frequency);
    setEditRecurrenceWeekdays(inferred.weekdays);
    if (inferred.untilDate) {
      setEditRecurrenceUntil(formatItalianSlashDate(inferred.untilDate));
      setEditRecurrenceUntilTouched(true);
    } else {
      setEditRecurrenceUntil(formatItalianSlashDate(getDefaultUntilDate(startYyyyMmDd)));
      setEditRecurrenceUntilTouched(false);
    }
    setEditInitialRecurrence({
      frequency: inferred.frequency,
      weekdaysKey: [...inferred.weekdays].sort().join(','),
      untilYyyyMmDd: inferred.untilDate
    });
  };

  const hasSiblingSeriesEvents = (evt: CalendarEvent): boolean =>
    Boolean(
      evt.recurrenceGroupId &&
        events.some(ev => ev.id !== evt.id && ev.recurrenceGroupId === evt.recurrenceGroupId)
    );

  const requestDeleteEvent = (evt: CalendarEvent) => {
    if (hasSiblingSeriesEvents(evt)) {
      setPendingSeriesAction({ kind: 'delete', original: evt });
      return;
    }
    onDeleteEvent(evt.id);
    if (editingEvent?.id === evt.id) {
      setEditingEvent(null);
    }
  };

  const applySeriesActionWithScope = (scope: SeriesEditScope) => {
    if (!pendingSeriesAction) return;
    if (pendingSeriesAction.kind === 'delete') {
      const nextAll = applySeriesEventDelete(events, pendingSeriesAction.original, scope);
      if (onUpdateEvents) {
        onUpdateEvents(nextAll);
      } else {
        const nextIds = new Set(nextAll.map(e => e.id));
        events.forEach(ev => {
          if (!nextIds.has(ev.id)) onDeleteEvent(ev.id);
        });
      }
      setPendingSeriesAction(null);
      setEditingEvent(null);
      return;
    }

    const { original, updated, updatedRecurrence } = pendingSeriesAction;
    const nextAll = applySeriesEventEdit(events, original, updated, scope, updatedRecurrence);
    if (onUpdateEvents) {
      onUpdateEvents(nextAll, updated.title);
    } else if (onUpdateEvent) {
      nextAll.forEach((ev, idx) => {
        if (ev !== events[idx]) {
          onUpdateEvent(ev);
        }
      });
    }
    setPendingSeriesAction(null);
    setEditingEvent(null);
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

  const toggleEditRecurrenceWeekday = (dayValue: number) => {
    setEditRecurrenceWeekdays(prev =>
      prev.includes(dayValue) ? prev.filter(d => d !== dayValue) : [...prev, dayValue]
    );
  };

  const handleSelectEditRecurrenceFreq = (freq: RecurrenceFrequency) => {
    setEditRecurrenceFreq(freq);
    const yyyyMmDd = parseItalianDateToYyyyMmDd(editEventDate) || editEventDate;
    if (freq !== 'once') {
      if (!editRecurrenceUntil || !editRecurrenceUntilTouched) {
        setEditRecurrenceUntil(formatItalianSlashDate(getDefaultUntilDate(yyyyMmDd, freq)));
      }
      if (freq === 'custom' && editRecurrenceWeekdays.length === 0 && yyyyMmDd) {
        const parsed = new Date(`${yyyyMmDd}T12:00:00`);
        if (!isNaN(parsed.getTime())) {
          setEditRecurrenceWeekdays([parsed.getDay()]);
        }
      }
    }
  };

  const handleSaveEditEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent || !editEventTitle.trim()) return;

    const yyyyMmDd = parseItalianDateToYyyyMmDd(editEventDate) || editEventDate;
    const startIso = yyyyMmDd && editEventStartTime
      ? new Date(`${yyyyMmDd}T${editEventStartTime}:00`).toISOString()
      : editingEvent.start;
    const endIso = yyyyMmDd && editEventEndTime
      ? new Date(`${yyyyMmDd}T${editEventEndTime}:00`).toISOString()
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

    const untilYyyyMmDd = editRecurrenceUntil
      ? (parseItalianDateToYyyyMmDd(editRecurrenceUntil) || editRecurrenceUntil)
      : undefined;

    const effectiveRecurrence: RecurrenceConfig = editAdvancedMode
      ? {
          frequency: editRecurrenceFreq,
          weekdays: editRecurrenceWeekdays,
          untilDate: untilYyyyMmDd
        }
      : { frequency: 'once' };

    const recurrenceChanged = editInitialRecurrence
      ? effectiveRecurrence.frequency !== editInitialRecurrence.frequency ||
        (effectiveRecurrence.frequency === 'custom' &&
          [...(effectiveRecurrence.weekdays || [])].sort().join(',') !== editInitialRecurrence.weekdaysKey) ||
        (effectiveRecurrence.frequency !== 'once' &&
          untilYyyyMmDd !== editInitialRecurrence.untilYyyyMmDd)
      : effectiveRecurrence.frequency !== 'once';

    if (hasSiblingSeriesEvents(editingEvent)) {
      setPendingSeriesAction({
        kind: 'edit',
        original: editingEvent,
        updated,
        updatedRecurrence: recurrenceChanged ? effectiveRecurrence : undefined
      });
      return;
    }

    if (effectiveRecurrence.frequency !== 'once') {
      const nextAll = applySeriesEventEdit(
        events,
        editingEvent,
        updated,
        'single',
        effectiveRecurrence
      );
      if (onUpdateEvents) {
        onUpdateEvents(nextAll, updated.title);
      } else {
        onUpdateEvent?.(updated);
      }
      setEditingEvent(null);
      return;
    }

    onUpdateEvent?.(updated);
    setEditingEvent(null);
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

  // Sort chronologically
  const sortedEvents = [...events].sort((a, b) => (new Date(a.start || 0).getTime()) - (new Date(b.start || 0).getTime()));

  // Active window mode depending on effective display mode (list vs calendar)
  const activeWindowMode: CalendarViewMode =
    effectiveDisplayMode === 'list'
      ? (listRange === '1day' ? '1day' : listRange === '3days' ? '3days' : 'list')
      : (currentViewMode === '3days' ? '3days' : '1day');

  // Filter events by view window and category (se showExpiredInList è attivo in Lista, include anche gli eventi passati)
  const filteredEvents = sortedEvents.filter(e => {
    if (filterCategory !== 'all' && e.category !== filterCategory) return false;
    if (effectiveDisplayMode === 'list' && showExpiredInList && activeWindowMode === 'list') {
      return true;
    }
    return isWithinCalendarViewWindow(e.start, activeWindowMode, refNow);
  });

  // Filter todos by view window
  const sortedTodos = [...todos].sort((a, b) => {
    const timeA = a.dueDate ? new Date(a.dueDate).getTime() : 0;
    const timeB = b.dueDate ? new Date(b.dueDate).getTime() : 0;
    return timeA - timeB;
  });

  const filteredTodos = sortedTodos.filter(t => {
    if (filterCategory !== 'all') return false;
    return isWithinCalendarViewWindow(t.dueDate, activeWindowMode, refNow);
  });

  const toggleRecurrenceWeekday = (dayValue: number) => {
    setRecurrenceWeekdays(prev =>
      prev.includes(dayValue) ? prev.filter(d => d !== dayValue) : [...prev, dayValue]
    );
  };

  const handleSelectRecurrenceFreq = (freq: RecurrenceFrequency) => {
    setRecurrenceFreq(freq);
    const yyyyMmDd = parseItalianDateToYyyyMmDd(newDate) || newDate;
    if (freq !== 'once') {
      if (!recurrenceUntil || !recurrenceUntilTouched) {
        setRecurrenceUntil(formatItalianSlashDate(getDefaultUntilDate(yyyyMmDd, freq)));
      }
      if (freq === 'custom' && recurrenceWeekdays.length === 0 && yyyyMmDd) {
        const parsed = new Date(`${yyyyMmDd}T12:00:00`);
        if (!isNaN(parsed.getTime())) {
          setRecurrenceWeekdays([parsed.getDay()]);
        }
      }
    }
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newDate) return;

    const yyyyMmDd = parseItalianDateToYyyyMmDd(newDate) || newDate;
    const untilYyyyMmDd = recurrenceUntil
      ? (parseItalianDateToYyyyMmDd(recurrenceUntil) || recurrenceUntil)
      : undefined;

    const createdList = generateRecurringEvents({
      title: newTitle,
      course: newCourse,
      location: newLocation,
      category: newCategory,
      startDate: yyyyMmDd,
      startTime: newStartTime,
      endTime: newEndTime,
      recurrence: advancedAddMode
        ? {
            frequency: recurrenceFreq,
            weekdays: recurrenceWeekdays,
            untilDate: untilYyyyMmDd
          }
        : { frequency: 'once' }
    });

    if (createdList.length > 1 && onAddEvents) {
      onAddEvents(createdList);
    } else {
      for (const ev of createdList) {
        onAddEvent(ev);
      }
    }

    setNewTitle('');
    setNewCourse('');
    setNewLocation('');
    setAdvancedAddMode(false);
    setRecurrenceFreq('once');
    setRecurrenceWeekdays([]);
    setRecurrenceUntil('');
    setRecurrenceUntilTouched(false);
    setShowAddModal(false);
  };

  const computeEndTime = (startTime: string, minutes: number): string => {
    if (!startTime) return '';
    const [hStr, mStr] = startTime.split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (isNaN(h) || isNaN(m)) return '';
    const total = h * 60 + m + minutes;
    const newH = Math.floor(total / 60) % 24;
    const newM = total % 60;
    return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
  };

  const calculateDuration = (startTime: string, endTime: string): number | null => {
    if (!startTime || !endTime) return null;
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return null;
    let diff = (eh * 60 + em) - (sh * 60 + sm);
    if (diff < 0) diff += 24 * 60;
    return diff;
  };

  const getCategoryBadgeClass = (category: EventCategory) => {
    switch (category) {
      case 'prova_itinere':
        return 'text-indigo-900 bg-indigo-50 border-indigo-200';
      case 'esame':
        return 'text-slate-900 bg-slate-100 border-slate-300';
      case 'lezione':
        return 'text-blue-900 bg-blue-50 border-blue-200';
      case 'scadenza_admin':
        return 'text-slate-800 bg-slate-100 border-slate-200';
      case 'ricevimento':
        return 'text-teal-950 bg-teal-50 border-teal-200';
      default:
        return 'text-slate-800 bg-slate-100 border-slate-200';
    }
  };

  const getCategoryIcon = (category: EventCategory) => {
    switch (category) {
      case 'prova_itinere':
        return <GraduationCap size={11} className="shrink-0 text-indigo-700" aria-hidden="true" />;
      case 'esame':
        return <FileCheck size={11} className="shrink-0 text-slate-700" aria-hidden="true" />;
      case 'lezione':
        return <BookOpen size={11} className="shrink-0 text-blue-700" aria-hidden="true" />;
      case 'scadenza_admin':
        return <Clock size={11} className="shrink-0 text-slate-700" aria-hidden="true" />;
      case 'ricevimento':
        return <Users size={11} className="shrink-0 text-teal-800" aria-hidden="true" />;
      default:
        return <Calendar size={11} className="shrink-0 text-slate-700" aria-hidden="true" />;
    }
  };

  const getEventGridStyle = (category: EventCategory) => {
    switch (category) {
      case 'prova_itinere':
        return 'border-l-rose-600 bg-rose-50/90 border-rose-200 text-rose-950';
      case 'esame':
        return 'border-l-amber-500 bg-amber-50/90 border-amber-200 text-amber-950';
      case 'lezione':
        return 'border-l-blue-600 bg-blue-50/90 border-blue-200 text-blue-950';
      case 'scadenza_admin':
        return 'border-l-purple-600 bg-purple-50/90 border-purple-200 text-purple-950';
      case 'ricevimento':
        return 'border-l-emerald-600 bg-emerald-50/90 border-emerald-200 text-emerald-950';
      default:
        return 'border-l-slate-500 bg-slate-50/95 border-slate-200 text-slate-900';
    }
  };

  interface TimedGridEntry {
    kind: 'event' | 'todo';
    id: string;
    startMin: number;
    endMin: number;
    lane: number;
    totalLanes: number;
    event?: CalendarEvent;
    todo?: TodoItem;
  }

  const assignOverlapLanes = (entries: Omit<TimedGridEntry, 'lane' | 'totalLanes'>[]): TimedGridEntry[] => {
    if (entries.length === 0) return [];
    const sorted = [...entries].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
    const result: TimedGridEntry[] = [];

    let cluster: TimedGridEntry[] = [];
    let clusterEnd = -1;
    let laneEnds: number[] = [];

    const flushCluster = () => {
      if (cluster.length === 0) return;
      const totalLanes = Math.max(1, laneEnds.length);
      for (const item of cluster) {
        result.push({ ...item, totalLanes });
      }
      cluster = [];
      laneEnds = [];
      clusterEnd = -1;
    };

    for (const item of sorted) {
      if (cluster.length > 0 && item.startMin >= clusterEnd) {
        flushCluster();
      }
      let assignedLane = laneEnds.findIndex(end => end <= item.startMin);
      if (assignedLane === -1) {
        assignedLane = laneEnds.length;
        laneEnds.push(item.endMin);
      } else {
        laneEnds[assignedLane] = item.endMin;
      }
      clusterEnd = Math.max(clusterEnd, item.endMin);
      cluster.push({ ...item, lane: assignedLane, totalLanes: 1 });
    }
    flushCluster();
    return result;
  };

  // Build time-grid structures for 1day / 3days
  const numDays = currentViewMode === '3days' ? 3 : 1;
  const dayColumns = effectiveDisplayMode === 'list' ? [] : getCalendarDayColumns(numDays, refNow);

  const allDayEvents: CalendarEvent[] = [];
  const allDayTodos: TodoItem[] = [];
  const columnEntries: Omit<TimedGridEntry, 'lane' | 'totalLanes'>[][] = dayColumns.map(() => []);

  let minHour = 8;
  let maxHour = 20;

  if (effectiveDisplayMode !== 'list') {
    for (const evt of filteredEvents) {
      if (!evt.start) {
        allDayEvents.push(evt);
        continue;
      }
      const startD = new Date(evt.start);
      if (isNaN(startD.getTime())) {
        allDayEvents.push(evt);
        continue;
      }
      const colIdx = dayColumns.findIndex(col => isSameDay(startD, col.date));
      if (colIdx === -1) {
        allDayEvents.push(evt);
        continue;
      }
      const startH = startD.getHours();
      const startM = startD.getMinutes();
      const startMin = startH * 60 + startM;

      const endD = evt.end ? new Date(evt.end) : null;
      let rawEndMin = startMin + 45;
      if (endD && !isNaN(endD.getTime())) {
        if (isSameDay(startD, endD)) {
          rawEndMin = endD.getHours() * 60 + endD.getMinutes();
        } else {
          rawEndMin = 24 * 60;
        }
      }
      const endMin = Math.max(startMin + 30, rawEndMin);

      minHour = Math.min(minHour, startH);
      const endHourCeil = Math.min(23, Math.floor((endMin - 1) / 60));
      maxHour = Math.max(maxHour, Math.min(23, Math.max(startH, endHourCeil)));

      columnEntries[colIdx].push({
        kind: 'event',
        id: evt.id,
        startMin,
        endMin,
        event: evt
      });
    }

    for (const todo of filteredTodos) {
      if (!todo.dueDate) {
        allDayTodos.push(todo);
        continue;
      }
      const dueD = new Date(todo.dueDate);
      if (isNaN(dueD.getTime())) {
        allDayTodos.push(todo);
        continue;
      }
      const colIdx = dayColumns.findIndex(col => isSameDay(dueD, col.date));
      if (colIdx === -1) {
        allDayTodos.push(todo);
        continue;
      }
      const h = dueD.getHours();
      const m = dueD.getMinutes();
      const startMin = h * 60 + m;
      const endMin = startMin + 35;

      minHour = Math.min(minHour, h);
      maxHour = Math.max(maxHour, Math.min(23, Math.floor((endMin - 1) / 60)));

      columnEntries[colIdx].push({
        kind: 'todo',
        id: todo.id,
        startMin,
        endMin,
        todo
      });
    }
  }

  const HOUR_HEIGHT = 48;
  const hourSlots = getHourSlots(minHour, maxHour);
  const totalGridHeight = hourSlots.length * HOUR_HEIGHT;
  const laidOutColumns = columnEntries.map(entries => assignOverlapLanes(entries));

  // Auto-scroll to current hour when entering 1day or 3days time-grid
  useEffect(() => {
    if (effectiveDisplayMode !== 'list' && timeGridScrollRef.current) {
      const currentH = refNow.getHours();
      const targetPx = Math.max(0, ((currentH - minHour) * HOUR_HEIGHT) - 40);
      timeGridScrollRef.current.scrollTo({ top: targetPx, behavior: 'smooth' });
    }
  }, [currentViewMode, effectiveDisplayMode, minHour]);

  // Combined chronological feed for 'list' view (no day dividers)
  type ListFeedItem =
    | { kind: 'event'; sortMs: number; event: CalendarEvent }
    | { kind: 'todo'; sortMs: number; todo: TodoItem };

  const listFeed: ListFeedItem[] =
    effectiveDisplayMode === 'list'
      ? [
          ...filteredEvents
            .filter((event) => showExpiredInList || !isEventExpired(event, refNow))
            .map((event): ListFeedItem => {
              const ms = event.start ? new Date(event.start).getTime() : Number.MAX_SAFE_INTEGER;
              return { kind: 'event', sortMs: isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms, event };
            }),
          ...filteredTodos.map((todo): ListFeedItem => {
            const ms = todo.dueDate ? new Date(todo.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
            return { kind: 'todo', sortMs: isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms, todo };
          })
        ].sort((a, b) => a.sortMs - b.sortMs)
      : [];

  // Daily separator helper for list feed: "Oggi", "Domani", or compact "gg/mm"
  const todayRef = new Date(refNow);
  todayRef.setHours(0, 0, 0, 0);

  const tomorrowRef = new Date(todayRef);
  tomorrowRef.setDate(tomorrowRef.getDate() + 1);

  const getDayInfo = (ms: number) => {
    if (ms === Number.MAX_SAFE_INTEGER || isNaN(ms)) {
      return { key: 'no-date', label: 'Senza data' };
    }
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${day}`;

    const isToday =
      d.getFullYear() === todayRef.getFullYear() &&
      d.getMonth() === todayRef.getMonth() &&
      d.getDate() === todayRef.getDate();

    const isTomorrow =
      d.getFullYear() === tomorrowRef.getFullYear() &&
      d.getMonth() === tomorrowRef.getMonth() &&
      d.getDate() === tomorrowRef.getDate();

    if (isToday) {
      return { key, label: 'Oggi' };
    }
    if (isTomorrow) {
      return { key, label: 'Domani' };
    }
    return { key, label: `${day}/${m}` };
  };

  return (
    <div className="space-y-3 font-sans">
      {/* Compact Sticky Calendar Bar: Range (1gg/3gg/Tutti) - Layout (Calendario/Lista + Scaduti) - Category (Tutte) - Add (+) */}
      <div
        data-testid="calendar-controls-bar"
        className="sticky -top-3.5 z-20 bg-white/95 backdrop-blur-xs -mx-3.5 px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-1.5 flex-wrap select-none"
      >
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          {/* Range Selector: 1gg / 3gg / Tutti (Tutti disabilitato in modalità Calendario) */}
          <div
            role="group"
            aria-label="Intervallo giorni"
            className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-0.5"
          >
            {(() => {
              const isListMode = effectiveDisplayMode === 'list';
              const rangeItems: Array<{
                id: '1day' | '3days' | 'all';
                label: string;
                ariaLabel: string;
                title: string;
                icon?: React.ReactNode;
                active: boolean;
                disabled: boolean;
              }> = [
                {
                  id: '1day',
                  label: '1gg',
                  ariaLabel: 'Vista 1 giorno',
                  title: 'Vista 1 giorno (1gg)',
                  icon: <Calendar1 size={13} aria-hidden="true" />,
                  active: isListMode ? listRange === '1day' : currentViewMode === '1day',
                  disabled: false
                },
                {
                  id: '3days',
                  label: '3gg',
                  ariaLabel: 'Vista 3 giorni',
                  title: 'Vista 3 giorni (3gg)',
                  icon: <CalendarDays size={13} aria-hidden="true" />,
                  active: isListMode ? listRange === '3days' : currentViewMode === '3days',
                  disabled: false
                },
                {
                  id: 'all',
                  label: 'Tutti',
                  ariaLabel: 'Tutti gli eventi futuri',
                  title: isListMode
                    ? 'Mostra tutti gli eventi e le scadenze future'
                    : 'Disponibile solo in modalità Lista',
                  active: isListMode && listRange === 'all',
                  disabled: !isListMode
                }
              ];

              return rangeItems.map(item => (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  aria-disabled={item.disabled}
                  onClick={() => {
                    if (item.disabled) return;
                    if (isListMode) {
                      setListRange(item.id);
                    } else if (item.id !== 'all') {
                      handleSelectViewMode(item.id);
                    }
                  }}
                  aria-label={item.ariaLabel}
                  title={item.title}
                  aria-pressed={item.active}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all duration-150 ${
                    item.disabled
                      ? 'text-slate-400 cursor-not-allowed opacity-60'
                      : item.active
                        ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs hover:scale-[1.03] active:scale-95'
                        : 'text-slate-700 hover:text-slate-900 hover:scale-[1.03] active:scale-95'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ));
            })()}
          </div>

          {/* Presentation Toggle: Griglia (Calendario) vs Lista */}
          <div
            role="group"
            aria-label="Stile visualizzazione"
            className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 gap-0.5"
          >
            <button
              type="button"
              onClick={() => {
                setDisplayMode('calendar');
                if (currentViewMode === 'list') handleSelectViewMode('1day');
              }}
              aria-label="Vista calendario a griglia"
              title="Vista calendario a griglia oraria"
              aria-pressed={effectiveDisplayMode === 'calendar'}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all duration-150 hover:scale-[1.03] active:scale-95 ${
                effectiveDisplayMode === 'calendar'
                  ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Calendar size={13} aria-hidden="true" />
              <span>Calendario</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDisplayMode('list');
                handleSelectViewMode('list');
              }}
              aria-label="Vista lista"
              title="Vista lista cronologica"
              aria-pressed={effectiveDisplayMode === 'list'}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all duration-150 hover:scale-[1.03] active:scale-95 ${
                effectiveDisplayMode === 'list'
                  ? 'bg-white text-blue-800 border border-slate-300 shadow-2xs'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <List size={13} aria-hidden="true" />
              <span>Lista</span>
            </button>
          </div>

          {/* Toggle circolare solo a icona per mostrare eventi scaduti/passati in vista Lista */}
          {effectiveDisplayMode === 'list' && (
            <button
              type="button"
              data-testid="toggle-expired-list-button"
              onClick={() => setShowExpiredInList(prev => !prev)}
              aria-label="Mostra anche eventi scaduti"
              title={showExpiredInList ? 'Nascondi eventi scaduti' : 'Mostra anche gli eventi passati'}
              aria-pressed={showExpiredInList}
              className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer ${
                showExpiredInList
                  ? 'bg-slate-700 text-white border-slate-700 shadow-2xs'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <History size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Category Filter + Add (+) Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filtra per categoria"
            title="Filtra per categoria"
            className="text-xs bg-white border border-slate-300 rounded-lg px-2 py-1 text-slate-800 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-600 transition-all duration-150 hover:border-slate-400 max-w-[120px]"
          >
            <option value="all">Tutte</option>
            <option value="prova_itinere">In itinere</option>
            <option value="esame">Esami</option>
            <option value="lezione">Lezioni</option>
            <option value="scadenza_admin">Admin</option>
            <option value="ricevimento">Ricevimenti</option>
          </select>

          <button
            type="button"
            onClick={openAddModal}
            aria-label="Aggiungi evento"
            title="Aggiungi evento"
            className="bg-blue-700 hover:bg-blue-800 text-white p-1.5 rounded-lg flex items-center justify-center transition-all duration-150 hover:scale-110 active:scale-90 shadow-xs"
          >
            <Plus size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mode 1: Chronological List View with Continuous Day Separators */}
      {effectiveDisplayMode === 'list' ? (
        listFeed.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200 font-medium">
            Nessun evento
          </div>
        ) : (
          <div className="space-y-2.5">
            {(() => {
              const thirtyDaysMs = 30 * 24 * 3600 * 1000;
              const regularListFeed = listFeed.filter(item => {
                if (item.sortMs === Number.MAX_SAFE_INTEGER || isNaN(item.sortMs)) return true;
                return (item.sortMs - todayRef.getTime()) <= thirtyDaysMs;
              });

              const futureListFeed = listFeed.filter(item => {
                if (item.sortMs === Number.MAX_SAFE_INTEGER || isNaN(item.sortMs)) return false;
                return (item.sortMs - todayRef.getTime()) > thirtyDaysMs;
              });

              const renderItem = (
                item: ListFeedItem,
                idx: number,
                showSeparator: boolean,
                dayLabel: string,
                attachTodayAnchor: boolean
              ) => {
                if (item.kind === 'event') {
                  const evt = item.event;
                  const expired = isEventExpired(evt, refNow);
                  const calHeader = formatCalendarEventHeader(evt.start, refNow);
                  const dateTimeHeader = formatEventDateTimeHeader(evt.start, evt.end);
                  const urgencyInfo = getUrgencyTheme(evt.start, refNow);
                  const cardAccent = expired
                    ? 'border-slate-300 border-l-4 border-l-slate-400 bg-slate-100/90 text-slate-600'
                    : urgencyInfo.cardAccent;
                  const relPillClass = expired
                    ? 'bg-slate-200 text-slate-700 border-slate-300'
                    : urgencyInfo.pillClass;
                  const isExpanded = expandedEventIds.has(evt.id);

                  return (
                    <React.Fragment key={`evt-${evt.id}`}>
                      {attachTodayAnchor && (
                        <div ref={todayListAnchorRef} data-testid="list-today-anchor" className="scroll-mt-14" />
                      )}
                      {showSeparator && (
                        <div
                          role="separator"
                          aria-label={`Giorno: ${dayLabel}`}
                          className={`flex items-center gap-2.5 select-none ${idx === 0 ? 'mt-0.5 mb-2' : 'mt-4 mb-2'}`}
                        >
                          <div className="h-px bg-slate-200 flex-1" />
                          <span className="text-[11px] font-bold text-slate-500 tracking-wider">
                            {dayLabel}
                          </span>
                          <div className="h-px bg-slate-200 flex-1" />
                        </div>
                      )}
                      <div
                        className={`border ${cardAccent} rounded-xl p-3 shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 ease-out`}
                      >
                        {/* Top line: Header Badge (standard format) + Category badge + Edit + Delete */}
                        <div className="flex items-center justify-between gap-1.5 flex-wrap mb-1.5">
                          <span
                            className={`inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded border ${relPillClass}`}
                          >
                            {calHeader.label}
                          </span>

                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className={`text-[10px] font-bold border px-1.5 py-0.5 rounded uppercase flex items-center gap-1 ${getCategoryBadgeClass(
                                evt.category
                              )}`}
                            >
                              {getCategoryIcon(evt.category)}
                              <span>{evt.category.replace('_', ' ')}</span>
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditEvent(evt);
                              }}
                              className="text-slate-600 hover:text-blue-700 p-1 rounded hover:bg-blue-50 hover:scale-115 active:scale-90 transition-all duration-150"
                              title="Modifica evento"
                              aria-label="Modifica evento"
                            >
                              <Pencil size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                requestDeleteEvent(evt);
                              }}
                              className="text-slate-600 hover:text-rose-700 p-1 rounded hover:bg-rose-50 hover:scale-115 active:scale-90 transition-all duration-150"
                              title="Elimina evento"
                              aria-label="Elimina evento"
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Event Title - Clickable & Keyboard Accessible */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(evt.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleExpand(evt.id);
                            }
                          }}
                          aria-expanded={isExpanded}
                          className="font-bold text-sm text-slate-900 leading-snug break-words [overflow-wrap:anywhere] cursor-pointer hover:text-blue-700 transition-colors mb-1.5 focus:outline-none focus:ring-1 focus:ring-blue-600 rounded"
                          title={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
                        >
                          {evt.title}
                        </div>

                        {/* Secondary Row: Expand Toggle (NO repeating time, course inside dropdown) */}
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpand(evt.id);
                            }}
                            className="flex items-center justify-center p-1 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded hover:scale-115 active:scale-90 transition-all duration-150 focus:outline-none focus:ring-1 focus:ring-blue-600 shrink-0 -ml-1"
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
                            title={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
                          >
                            <ChevronDown
                              size={14}
                              aria-hidden="true"
                              className={`transform transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
                            />
                          </button>
                        </div>

                        {/* Collapsible Details: Extended Date + Course Name + Location + Description */}
                        {isExpanded && (
                          <div className="pt-2.5 mt-2 border-t border-slate-200/80 space-y-1.5 animate-in fade-in duration-150">
                            <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium min-w-0">
                              <Calendar size={13} className="text-blue-600 shrink-0" aria-hidden="true" />
                              <span className="font-mono text-[11px] text-slate-700 min-w-0 break-words">
                                {dateTimeHeader || 'Data da definire'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-slate-800 font-semibold min-w-0">
                              <BookOpen size={13} className="text-blue-700 shrink-0" aria-hidden="true" />
                              <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                                {evt.course && evt.course.trim().length > 0 ? evt.course.trim() : 'Attività Accademica'}
                              </span>
                            </div>

                            {evt.location && evt.location.trim().length > 0 ? (
                              <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium min-w-0">
                                <MapPin size={13} className="text-rose-600 shrink-0" aria-hidden="true" />
                                <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                                  <strong className="text-slate-800">Aula / Luogo:</strong> {evt.location.trim()}
                                </span>
                              </div>
                            ) : (
                              <div className="text-xs text-slate-600 italic">Nessun luogo specificato.</div>
                            )}

                            {evt.description && evt.description.trim().length > 0 && (
                              <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-2 rounded-lg border border-slate-200 break-words [overflow-wrap:anywhere]">
                                {evt.description.trim()}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                }

                const todo = item.todo;
                const calHeader = todo.dueDate ? formatCalendarEventHeader(todo.dueDate, refNow) : null;
                const absDate = todo.dueDate ? formatEventDateTimeHeader(todo.dueDate) : '';
                const urgencyInfo = getUrgencyTheme(todo.dueDate, refNow);
                let todoAccent = urgencyInfo.cardAccent;
                let relPillClass = urgencyInfo.pillClass;
                if (todo.completed) {
                  todoAccent = 'border-slate-200 border-l-4 border-l-emerald-500 bg-slate-50 opacity-75';
                  relPillClass = 'bg-slate-200 text-slate-800 border-slate-300';
                }
                const flagStyle = getPriorityFlagStyle(urgencyInfo.theme);
                const flagLabel = todo.priority === 'alta' ? 'Urgente' : todo.priority === 'media' ? 'Importante' : null;
                const isExpanded = expandedEventIds.has(todo.id);

                return (
                  <React.Fragment key={`todo-${todo.id}`}>
                    {attachTodayAnchor && (
                      <div ref={todayListAnchorRef} data-testid="list-today-anchor" className="scroll-mt-14" />
                    )}
                    {showSeparator && (
                      <div
                        role="separator"
                        aria-label={`Giorno: ${dayLabel}`}
                        className={`flex items-center gap-2.5 select-none ${idx === 0 ? 'mt-0.5 mb-2' : 'mt-4 mb-2'}`}
                      >
                        <div className="h-px bg-slate-200 flex-1" />
                        <span className="text-[11px] font-bold text-slate-500 tracking-wider">
                          {dayLabel}
                        </span>
                        <div className="h-px bg-slate-200 flex-1" />
                      </div>
                    )}
                    <div
                      className={`border ${todoAccent} rounded-xl p-3 shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 ease-out`}
                    >
                      {/* Top line: Header Countdown/Time Warning + Priority Indicators + Checkbox (Right) + Edit + Delete */}
                      <div className="flex items-center justify-between gap-1.5 flex-wrap mb-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {todo.dueDate && calHeader ? (
                            <span
                              className={`inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded border ${relPillClass}`}
                            >
                              {calHeader.label}
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded border bg-slate-100 text-slate-700 border-slate-200">
                              Attività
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

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleTodo?.(todo.id);
                            }}
                            className="text-blue-700 hover:text-blue-900 p-1 rounded hover:bg-blue-50 hover:scale-115 active:scale-90 transition-all duration-150 flex items-center justify-center"
                            title={todo.completed ? 'Segna come non completata' : 'Segna come completata'}
                            aria-label={todo.completed ? 'Segna come non completata' : 'Segna come completata'}
                          >
                            {todo.completed ? (
                              <CheckSquare size={16} className="text-emerald-700" aria-hidden="true" />
                            ) : (
                              <Square size={16} className="text-slate-600 hover:text-blue-700" aria-hidden="true" />
                            )}
                          </button>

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
                              onDeleteTodo?.(todo.id);
                            }}
                            className="text-slate-600 hover:text-rose-700 p-1 rounded hover:bg-rose-50 hover:scale-115 active:scale-90 transition-all duration-150"
                            title="Elimina attività"
                            aria-label="Elimina attività"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Todo Title - Clickable & Keyboard Accessible */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(todo.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleExpand(todo.id);
                          }
                        }}
                        aria-expanded={isExpanded}
                        className={`font-bold text-sm leading-snug break-words [overflow-wrap:anywhere] cursor-pointer hover:text-blue-700 transition-colors mb-1.5 focus:outline-none focus:ring-1 focus:ring-blue-600 rounded ${
                          todo.completed ? 'line-through text-slate-500' : 'text-slate-900'
                        }`}
                        title={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
                      >
                        {todo.text}
                      </div>

                      {/* Secondary Row: Expand Toggle + Course (NO repeating time) */}
                      <div className="flex items-center gap-1.5 pt-0.5 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(todo.id);
                          }}
                          className="flex items-center justify-center p-1 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded hover:scale-115 active:scale-90 transition-all duration-150 focus:outline-none focus:ring-1 focus:ring-blue-600 shrink-0 -ml-1"
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
                          title={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
                        >
                          <ChevronDown
                            size={14}
                            aria-hidden="true"
                            className={`transform transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {todo.course && (
                          <span className="text-[11px] font-semibold text-slate-700 truncate min-w-0 flex-1">
                            {todo.course}
                          </span>
                        )}
                      </div>

                      {/* Collapsible Details */}
                      {isExpanded && (
                        <div className="pt-2.5 mt-2 border-t border-slate-200/80 space-y-1.5 animate-in fade-in duration-150">
                          {absDate && (
                            <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium min-w-0">
                              <Calendar size={13} className="text-blue-600 shrink-0" aria-hidden="true" />
                              <span className="font-mono text-[11px] text-slate-700 min-w-0 break-words">{absDate}</span>
                            </div>
                          )}

                          {todo.course && (
                            <div className="flex items-center gap-1.5 text-xs text-slate-800 font-semibold min-w-0">
                              <BookOpen size={13} className="text-blue-700 shrink-0" aria-hidden="true" />
                              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{todo.course}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditTodo(todo);
                              }}
                              className="text-xs text-blue-700 hover:underline font-semibold flex items-center gap-1 hover:scale-105 active:scale-95 transition-transform"
                            >
                              <Pencil size={11} /> Modifica attività
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              };

              let lastDayKey = '';
              let todayAnchorPlaced = false;
              const todayStartMs = todayRef.getTime();
              return (
                <>
                  {regularListFeed.map((item, idx) => {
                    const dayInfo = getDayInfo(item.sortMs);
                    const isNewDay = dayInfo.key !== lastDayKey;
                    if (isNewDay) {
                      lastDayKey = dayInfo.key;
                    }
                    const shouldAttachAnchor = !todayAnchorPlaced && item.sortMs >= todayStartMs;
                    if (shouldAttachAnchor) {
                      todayAnchorPlaced = true;
                    }
                    return renderItem(item, idx, isNewDay, dayInfo.label, shouldAttachAnchor);
                  })}
                  {!todayAnchorPlaced && (
                    <div ref={todayListAnchorRef} data-testid="list-today-anchor" className="scroll-mt-14" />
                  )}

                  {/* Collapsible Section for items > 30gg: Prossimi mesi */}
                  {futureListFeed.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => setShowFutureMonths(!showFutureMonths)}
                        className="w-full flex items-center justify-between p-2.5 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-150"
                        aria-expanded={showFutureMonths}
                        aria-label="Espandi o comprimi eventi dei prossimi mesi"
                      >
                        <div className="flex items-center gap-2">
                          <Calendar size={14} className="text-blue-700" />
                          <span>Prossimi mesi ({futureListFeed.length})</span>
                        </div>
                        <ChevronDown
                          size={14}
                          className={`transform transition-transform duration-150 ${showFutureMonths ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {showFutureMonths && (
                        <div className="mt-2.5 space-y-2.5 animate-in fade-in duration-150">
                          {futureListFeed.map((item, idx) => {
                            const dayInfo = getDayInfo(item.sortMs);
                            const isNewDay = dayInfo.key !== lastDayKey;
                            if (isNewDay) {
                              lastDayKey = dayInfo.key;
                            }
                            return renderItem(item, idx, isNewDay, dayInfo.label, false);
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )
      ) : (
        /* Mode 2: True Time-Based Calendar Grid for 1gg (1day) and 3gg (3days) */
        <div className="space-y-2">
          {filteredEvents.length === 0 && filteredTodos.length === 0 && (
            <div className="px-3 py-2 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200 font-medium">
              Nessun evento
            </div>
          )}

          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
            {/* Sticky Day Column Headers */}
            <div
              className={`grid ${
                numDays === 1
                  ? 'grid-cols-[44px_minmax(0,1fr)]'
                  : 'grid-cols-[44px_repeat(3,minmax(0,1fr))]'
              } border-b border-slate-200 bg-slate-50 sticky top-0 z-10`}
            >
              <div className="px-1 py-2 text-[10px] font-bold text-slate-400 text-center uppercase tracking-wider flex items-center justify-center">
                Ora
              </div>
              {dayColumns.map((col) => (
                <div
                  key={col.isoDateStr}
                  className={`px-1.5 py-1.5 border-l border-slate-200 text-center min-w-0 ${
                    col.isToday ? 'bg-blue-50/80 text-blue-900' : 'text-slate-800'
                  }`}
                >
                  <div className="text-[11px] font-bold truncate">{col.dayLabel}</div>
                  <div className="text-[10px] text-slate-500 font-medium truncate">{col.subLabel}</div>
                </div>
              ))}
            </div>

            {/* All-Day / Unscheduled Strip */}
            {(allDayEvents.length > 0 || allDayTodos.length > 0) && (
              <div
                className={`grid ${
                  numDays === 1
                    ? 'grid-cols-[44px_minmax(0,1fr)]'
                    : 'grid-cols-[44px_repeat(3,minmax(0,1fr))]'
                } border-b border-slate-200 bg-amber-50/30`}
              >
                <div className="px-1 py-1.5 text-[9px] font-bold text-slate-500 text-center leading-tight flex items-center justify-center">
                  Tutto il giorno
                </div>
                <div
                  className={`${
                    numDays === 3 ? 'col-span-3' : ''
                  } border-l border-slate-200 p-1.5 space-y-1 min-w-0`}
                >
                  {allDayEvents.map((evt) => (
                    <div
                      key={evt.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openEditEvent(evt)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openEditEvent(evt);
                        }
                      }}
                      title={evt.title}
                      className={`border border-l-4 rounded-md px-2 py-1 text-[11px] font-semibold flex items-center justify-between gap-1.5 cursor-pointer ${getEventGridStyle(
                        evt.category
                      )}`}
                    >
                      <span className="truncate">{evt.title}</span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditEvent(evt);
                          }}
                          aria-label="Modifica evento"
                          title="Modifica evento"
                          className="p-0.5 rounded hover:bg-white/70 text-slate-600 hover:text-blue-700"
                        >
                          <Pencil size={11} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            requestDeleteEvent(evt);
                          }}
                          aria-label="Elimina evento"
                          title="Elimina evento"
                          className="p-0.5 rounded hover:bg-white/70 text-slate-600 hover:text-rose-700"
                        >
                          <Trash2 size={11} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {allDayTodos.map((todo) => {
                    const todoBorder = todo.completed
                      ? 'border-l-emerald-500 bg-slate-50'
                      : todo.priority === 'alta'
                      ? 'border-l-rose-600 bg-white'
                      : todo.priority === 'media'
                      ? 'border-l-amber-500 bg-white'
                      : 'border-l-slate-400 bg-white';
                    return (
                      <div
                        key={todo.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openEditTodo(todo)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openEditTodo(todo);
                          }
                        }}
                        title={`${todo.text} · Tutto il giorno`}
                        className={`border border-slate-200 border-l-4 ${todoBorder} rounded-md px-2 py-1 text-[11px] font-semibold flex items-center justify-between gap-1.5 cursor-pointer`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleTodo?.(todo.id);
                            }}
                            aria-label={todo.completed ? 'Segna come non completata' : 'Segna come completata'}
                            className="shrink-0 text-blue-700"
                          >
                            {todo.completed ? (
                              <CheckSquare size={12} className="text-emerald-700" aria-hidden="true" />
                            ) : (
                              <Square size={12} className="text-slate-600" aria-hidden="true" />
                            )}
                          </button>
                          <span className={`truncate ${todo.completed ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                            {todo.text}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditTodo(todo);
                            }}
                            aria-label="Modifica attività"
                            title="Modifica attività"
                            className="p-0.5 rounded hover:bg-slate-100 text-slate-600 hover:text-blue-700"
                          >
                            <Pencil size={11} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteTodo?.(todo.id);
                            }}
                            aria-label="Elimina attività"
                            title="Elimina attività"
                            className="p-0.5 rounded hover:bg-slate-100 text-slate-600 hover:text-rose-700"
                          >
                            <Trash2 size={11} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Scrollable Time Grid Viewport with Current Hour Auto-Scroll */}
            <div
              ref={timeGridScrollRef}
              className="overflow-y-auto max-h-[480px] relative scroll-smooth"
            >
              {/* Time Axis & Day Columns */}
              <div
                className={`grid ${
                  numDays === 1
                    ? 'grid-cols-[44px_minmax(0,1fr)]'
                    : 'grid-cols-[44px_repeat(3,minmax(0,1fr))]'
                } relative`}
                style={{ height: `${totalGridHeight}px` }}
              >
                {/* Hour Gutter */}
                <div className="relative bg-slate-50/70 select-none">
                  {hourSlots.map((slot, idx) => (
                    <div
                      key={slot}
                      style={{ top: `${idx * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                      className="absolute left-0 right-0 border-t border-slate-100 px-1 pt-0.5 text-[10px] font-mono text-slate-500 text-right pr-1.5"
                    >
                      {slot}
                    </div>
                  ))}
                </div>

                {/* Day Columns */}
                {dayColumns.map((col, colIdx) => {
                  const items = laidOutColumns[colIdx] || [];
                  return (
                    <div
                      key={col.isoDateStr}
                      className={`relative border-l border-slate-200/80 min-w-0 ${
                        col.isToday ? 'bg-blue-50/15' : 'bg-white'
                      }`}
                    >
                      {/* Horizontal Hour Lines */}
                      {hourSlots.map((slot, idx) => (
                        <div
                          key={slot}
                          style={{ top: `${idx * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                          className="absolute left-0 right-0 border-t border-slate-100 pointer-events-none"
                        />
                      ))}

                      {/* Real-time Indicator Line if Today */}
                      {col.isToday && (
                        <div
                          style={{
                            top: `${Math.max(0, ((refNow.getHours() * 60 + refNow.getMinutes() - minHour * 60) / 60) * HOUR_HEIGHT)}px`
                          }}
                          className="absolute left-0 right-0 z-10 pointer-events-none flex items-center"
                          title={`Ora attuale: ${String(refNow.getHours()).padStart(2, '0')}:${String(refNow.getMinutes()).padStart(2, '0')}`}
                        >
                          <div className="w-2 h-2 rounded-full bg-rose-600 -ml-1 shrink-0 shadow-2xs" />
                          <div className="h-0.5 w-full bg-rose-600/80" />
                        </div>
                      )}

                    {/* Positioned Event & Todo Blocks */}
                    {items.map((item) => {
                      const topPx = Math.max(0, ((item.startMin - minHour * 60) / 60) * HOUR_HEIGHT);
                      const rawHeightPx = ((item.endMin - item.startMin) / 60) * HOUR_HEIGHT;
                      const heightPx = Math.max(28, Math.min(totalGridHeight - topPx, rawHeightPx));
                      const leftPct = (item.lane / item.totalLanes) * 100;
                      const widthPct = 100 / item.totalLanes;

                      if (item.kind === 'event' && item.event) {
                        const evt = item.event;
                        const timeLabel =
                          numDays === 1
                            ? formatTimeRange(evt.start, evt.end)
                            : formatTimeForInput(evt.start);
                        const tooltipText = [
                          evt.title,
                          formatTimeRange(evt.start, evt.end),
                          evt.course,
                          evt.location
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        const expired = isEventExpired(evt, refNow);
                        const gridStyle = expired
                          ? 'bg-slate-100 border-slate-300 border-l-slate-400 text-slate-500 opacity-85'
                          : getEventGridStyle(evt.category);
                        const inlineStyle: React.CSSProperties = {
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                          ...(expired
                            ? {
                                backgroundImage:
                                  'repeating-linear-gradient(-45deg, rgba(148,163,184,0.22), rgba(148,163,184,0.22) 6px, transparent 6px, transparent 12px)'
                              }
                            : {})
                        };

                        return (
                          <div
                            key={evt.id}
                            data-testid={expired ? 'calendar-grid-event-expired' : 'calendar-grid-event'}
                            role="button"
                            tabIndex={0}
                            onClick={() => openEditEvent(evt)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openEditEvent(evt);
                              }
                            }}
                            title={tooltipText}
                            style={inlineStyle}
                            className={`absolute z-[1] border border-l-4 rounded-md px-1.5 py-1 overflow-hidden cursor-pointer shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 ease-out flex flex-col justify-between ${gridStyle}`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] font-mono font-bold truncate">
                                  {timeLabel}
                                </span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openEditEvent(evt);
                                    }}
                                    aria-label="Modifica evento"
                                    title="Modifica evento"
                                    className="p-0.5 rounded hover:bg-white/70 text-slate-700 hover:text-blue-700"
                                  >
                                    <Pencil size={10} aria-hidden="true" />
                                  </button>
                                  {numDays === 1 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        requestDeleteEvent(evt);
                                      }}
                                      aria-label="Elimina evento"
                                      title="Elimina evento"
                                      className="p-0.5 rounded hover:bg-white/70 text-slate-700 hover:text-rose-700"
                                    >
                                      <Trash2 size={10} aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              <div
                                className={`font-bold leading-tight break-words ${
                                  numDays === 1 ? 'text-xs line-clamp-2' : 'text-[10px] line-clamp-2'
                                }`}
                              >
                                {evt.title}
                              </div>
                            </div>

                            {numDays === 1 && heightPx >= 46 && (evt.location || evt.course) && (
                              <div className="text-[10px] text-slate-700 truncate">
                                {[evt.course, evt.location].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>
                        );
                      }

                      if (item.kind === 'todo' && item.todo) {
                        const todo = item.todo;
                        const todoBorder = todo.completed
                          ? 'border-l-emerald-500 bg-slate-50/95 border-slate-200'
                          : todo.priority === 'alta'
                          ? 'border-l-rose-600 bg-rose-50/60 border-rose-200'
                          : todo.priority === 'media'
                          ? 'border-l-amber-500 bg-amber-50/60 border-amber-200'
                          : 'border-l-slate-400 bg-white border-slate-200';
                        const timeLabel = formatTimeForInput(todo.dueDate);

                        return (
                          <div
                            key={todo.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => openEditTodo(todo)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openEditTodo(todo);
                              }
                            }}
                            title={`${todo.text}${timeLabel ? ` · ${timeLabel}` : ''}`}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                              left: `calc(${leftPct}% + 2px)`,
                              width: `calc(${widthPct}% - 4px)`
                            }}
                            className={`absolute z-[1] border border-l-4 ${todoBorder} rounded-md px-1.5 py-1 overflow-hidden cursor-pointer shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 ease-out`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div className="flex items-start gap-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleTodo?.(todo.id);
                                  }}
                                  aria-label={todo.completed ? 'Segna come non completata' : 'Segna come completata'}
                                  className="mt-0.5 shrink-0 text-blue-700"
                                >
                                  {todo.completed ? (
                                    <CheckSquare size={11} className="text-emerald-700" aria-hidden="true" />
                                  ) : (
                                    <Square size={11} className="text-slate-600" aria-hidden="true" />
                                  )}
                                </button>
                                <div className="min-w-0">
                                  {timeLabel && (
                                    <div className="text-[9px] font-mono font-semibold text-slate-600 leading-none mb-0.5">
                                      {timeLabel}
                                    </div>
                                  )}
                                  <div
                                    className={`font-bold leading-tight break-words ${
                                      numDays === 1 ? 'text-[11px] line-clamp-2' : 'text-[10px] line-clamp-2'
                                    } ${todo.completed ? 'line-through text-slate-500' : 'text-slate-900'}`}
                                  >
                                    {todo.text}
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditTodo(todo);
                                }}
                                aria-label="Modifica attività"
                                title="Modifica attività"
                                className="p-0.5 rounded hover:bg-slate-100 text-slate-600 hover:text-blue-700 shrink-0"
                              >
                                <Pencil size={10} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return null;
                    })}
                  </div>
                );
              })}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Event Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-4 border border-slate-300 max-h-[90dvh] overflow-y-auto">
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
                  placeholder="Ricevimento straordinario..."
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Data *</label>
                  <input
                    type="text"
                    required
                    placeholder="gg/mm/aa"
                    value={newDate}
                    onChange={(e) => {
                      const formatted = applyItalianSlashDateInputWithCaret(e.currentTarget, newDate, setNewDate);
                      if (!recurrenceUntilTouched) {
                        const yyyyMmDd = parseItalianDateToYyyyMmDd(formatted);
                        if (yyyyMmDd) {
                          setRecurrenceUntil(formatItalianSlashDate(getDefaultUntilDate(yyyyMmDd, recurrenceFreq)));
                        }
                      }
                    }}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Ora Inizio</label>
                  <input
                    type="time"
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Collapsible Dropdown for Secondary Fields */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setAddEventDetailsOpen(!addEventDetailsOpen)}
                  aria-expanded={addEventDetailsOpen}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-blue-700 py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200 transition-colors"
                >
                  <span>Dettagli</span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`transform transition-transform ${addEventDetailsOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {addEventDetailsOpen && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 space-y-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">Durata / Ora Fine</label>
                      <div className="flex items-center gap-1.5 flex-wrap mb-2">
                        {[
                          { label: '30 min', mins: 30 },
                          { label: '1h', mins: 60 },
                          { label: '2h', mins: 120 }
                        ].map((chip) => {
                          const isSelected = calculateDuration(newStartTime, newEndTime) === chip.mins;
                          return (
                            <button
                              key={chip.label}
                              type="button"
                              onClick={() => {
                                setNewEndTime(computeEndTime(newStartTime, chip.mins));
                                setCustomDurationOpen(false);
                              }}
                              className={`px-2 py-0.5 text-xs rounded-lg font-bold border transition-colors ${
                                isSelected
                                  ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {chip.label}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setCustomDurationOpen(!customDurationOpen)}
                          className={`px-2 py-0.5 text-xs rounded-lg font-bold border transition-colors ${
                            customDurationOpen || ![30, 60, 120].includes(calculateDuration(newStartTime, newEndTime) ?? -1)
                              ? 'bg-slate-200 text-slate-900 border-slate-400'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          Personalizzata
                        </button>
                      </div>

                      {(customDurationOpen || ![30, 60, 120].includes(calculateDuration(newStartTime, newEndTime) ?? -1)) && (
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            value={newEndTime}
                            onChange={(e) => setNewEndTime(e.target.value)}
                            className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      )}
                    </div>

                    {advancedAddMode && (
                      <RecurrenceControls
                        testId="event-recurrence-section"
                        untilInputId="recurrence-until-input"
                        freq={recurrenceFreq}
                        onSelectFreq={handleSelectRecurrenceFreq}
                        weekdays={recurrenceWeekdays}
                        onToggleWeekday={toggleRecurrenceWeekday}
                        until={recurrenceUntil}
                        onUntilChange={(val) => {
                          setRecurrenceUntilTouched(true);
                          setRecurrenceUntil(val);
                        }}
                      />
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                        Insegnamento
                      </label>
                      <input
                        type="text"
                        value={newCourse}
                        onChange={(e) => setNewCourse(e.target.value)}
                        placeholder="Basi di Dati"
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="min-w-0">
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
                      <div className="min-w-0">
                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Aula / Luogo</label>
                        <input
                          type="text"
                          value={newLocation}
                          onChange={(e) => setNewLocation(e.target.value)}
                          placeholder="Aula C2"
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-200 mt-3 flex-wrap">
                <button
                  type="button"
                  data-testid="toggle-advanced-event-mode"
                  aria-pressed={advancedAddMode}
                  onClick={() => {
                    const next = !advancedAddMode;
                    setAdvancedAddMode(next);
                    if (next) {
                      setAddEventDetailsOpen(true);
                    } else {
                      setRecurrenceFreq('once');
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                    advancedAddMode
                      ? 'bg-blue-50 text-blue-800 border-blue-300'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <SlidersHorizontal size={12} aria-hidden="true" />
                  <span>Modalità avanzata</span>
                </button>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-xs font-medium cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold text-xs shadow-xs cursor-pointer"
                  >
                    Salva Evento
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interactive Edit Event Modal */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-4 border border-slate-300 max-h-[90dvh] overflow-y-auto">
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

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Data (gg/mm/aa) *</label>
                  <input
                    type="text"
                    required
                    placeholder="05/11/26"
                    value={editEventDate}
                    onChange={(e) => {
                      const formatted = applyItalianSlashDateInputWithCaret(e.currentTarget, editEventDate, setEditEventDate);
                      if (!editRecurrenceUntilTouched) {
                        const yyyyMmDd = parseItalianDateToYyyyMmDd(formatted);
                        if (yyyyMmDd) {
                          setEditRecurrenceUntil(
                            formatItalianSlashDate(getDefaultUntilDate(yyyyMmDd, editRecurrenceFreq))
                          );
                        }
                      }
                    }}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Ora Inizio</label>
                  <input
                    type="time"
                    value={editEventStartTime}
                    onChange={(e) => setEditEventStartTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Collapsible Dropdown for Secondary Details */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setEditEventDetailsOpen(!editEventDetailsOpen)}
                  aria-expanded={editEventDetailsOpen}
                  className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-blue-700 py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200 transition-colors"
                >
                  <span>Dettagli</span>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`transform transition-transform ${editEventDetailsOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {editEventDetailsOpen && (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 space-y-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">Durata / Ora Fine</label>
                      <div className="flex items-center gap-1.5 flex-wrap mb-2">
                        {[
                          { label: '30 min', mins: 30 },
                          { label: '1h', mins: 60 },
                          { label: '2h', mins: 120 }
                        ].map((chip) => {
                          const isSelected = calculateDuration(editEventStartTime, editEventEndTime) === chip.mins;
                          return (
                            <button
                              key={chip.label}
                              type="button"
                              onClick={() => {
                                setEditEventEndTime(computeEndTime(editEventStartTime, chip.mins));
                                setEditCustomDurationOpen(false);
                              }}
                              className={`px-2 py-0.5 text-xs rounded-lg font-bold border transition-colors ${
                                isSelected
                                  ? 'bg-blue-700 text-white border-blue-700 shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {chip.label}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setEditCustomDurationOpen(!editCustomDurationOpen)}
                          className={`px-2 py-0.5 text-xs rounded-lg font-bold border transition-colors ${
                            editCustomDurationOpen || ![30, 60, 120].includes(calculateDuration(editEventStartTime, editEventEndTime) ?? -1)
                              ? 'bg-slate-200 text-slate-900 border-slate-400'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          Personalizzata
                        </button>
                      </div>

                      {(editCustomDurationOpen || ![30, 60, 120].includes(calculateDuration(editEventStartTime, editEventEndTime) ?? -1)) && (
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            value={editEventEndTime}
                            onChange={(e) => setEditEventEndTime(e.target.value)}
                            className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      )}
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

                    <div className="grid grid-cols-2 gap-2">
                      <div className="min-w-0">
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
                      <div className="min-w-0">
                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Aula / Luogo</label>
                        <input
                          type="text"
                          value={editEventLocation}
                          onChange={(e) => setEditEventLocation(e.target.value)}
                          placeholder="Aula C2"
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
                  </div>
                )}
              </div>

              {editAdvancedMode && (
                <RecurrenceControls
                  testId="edit-event-recurrence-section"
                  untilInputId="edit-recurrence-until-input"
                  freq={editRecurrenceFreq}
                  onSelectFreq={handleSelectEditRecurrenceFreq}
                  weekdays={editRecurrenceWeekdays}
                  onToggleWeekday={toggleEditRecurrenceWeekday}
                  until={editRecurrenceUntil}
                  onUntilChange={(val) => {
                    setEditRecurrenceUntilTouched(true);
                    setEditRecurrenceUntil(val);
                  }}
                />
              )}

              <div className="pt-2 flex justify-between items-center gap-2 border-t border-slate-200 mt-3 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="toggle-advanced-edit-event-mode"
                    aria-pressed={editAdvancedMode}
                    onClick={() => {
                      const next = !editAdvancedMode;
                      setEditAdvancedMode(next);
                      if (next && editRecurrenceFreq === 'once' && !editRecurrenceUntil) {
                        const yyyyMmDd = parseItalianDateToYyyyMmDd(editEventDate) || formatYyyyMmDd(new Date());
                        setEditRecurrenceUntil(formatItalianSlashDate(getDefaultUntilDate(yyyyMmDd)));
                      }
                    }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                      editAdvancedMode
                        ? 'bg-blue-50 text-blue-800 border-blue-300'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <SlidersHorizontal size={12} aria-hidden="true" />
                    <span>Modalità avanzata</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (editingEvent) {
                        requestDeleteEvent(editingEvent);
                      }
                    }}
                    className="px-2 py-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                    title="Elimina evento"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>Elimina</span>
                  </button>
                </div>
                <div className="flex gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setEditingEvent(null)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-xs font-medium cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold text-xs shadow-xs cursor-pointer"
                  >
                    Salva Modifiche
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Recurring Series Edit / Delete Confirmation Modal */}
      {pendingSeriesAction && (
        <div
          data-testid="series-edit-confirm-modal"
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div className="bg-white rounded-xl shadow-xl max-w-xs w-full p-4 border border-slate-300 space-y-3">
            <div className="flex items-start gap-2 text-slate-900">
              {pendingSeriesAction.kind === 'delete' ? (
                <Trash2 size={15} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <Repeat size={15} className="text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <h3 className="font-bold text-sm leading-snug">
                {pendingSeriesAction.kind === 'delete'
                  ? 'Vuoi eliminare solo questo, tutti gli eventi futuri o tutti gli eventi della ripetizione?'
                  : 'Vuoi modificare solo questo, tutti gli eventi futuri o tutti gli eventi della ripetizione?'}
              </h3>
            </div>
            <div className="space-y-1.5 text-xs">
              <button
                type="button"
                data-testid="series-edit-single-btn"
                onClick={() => applySeriesActionWithScope('single')}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 hover:bg-blue-600 text-slate-800 hover:text-white font-semibold text-left border border-slate-200 hover:border-blue-600 transition-colors cursor-pointer"
              >
                Solo questo
              </button>
              <button
                type="button"
                data-testid="series-edit-following-btn"
                onClick={() => applySeriesActionWithScope('following')}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 hover:bg-blue-600 text-slate-800 hover:text-white font-semibold text-left border border-slate-200 hover:border-blue-600 transition-colors cursor-pointer"
              >
                Tutti gli eventi futuri
              </button>
              <button
                type="button"
                data-testid="series-edit-all-btn"
                onClick={() => applySeriesActionWithScope('all')}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 hover:bg-blue-600 text-slate-800 hover:text-white font-semibold text-left border border-slate-200 hover:border-blue-600 transition-colors cursor-pointer"
              >
                Tutti gli eventi della ripetizione
              </button>
            </div>
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => setPendingSeriesAction(null)}
                className="px-3 py-1 text-slate-500 hover:text-slate-700 text-xs font-medium cursor-pointer"
              >
                Annulla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Edit Todo Modal */}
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
                  placeholder="Reti Logiche"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Scadenza (gg/mm/aa)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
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
                  id="editTodoCompletedCheckbox"
                  checked={editTodoCompleted}
                  onChange={(e) => setEditTodoCompleted(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="editTodoCompletedCheckbox" className="text-xs font-semibold text-slate-700">
                  Segna come completata
                </label>
              </div>

              <div className="pt-2 flex justify-between items-center border-t border-slate-200 mt-3">
                <button
                  type="button"
                  onClick={() => {
                    if (editingTodo && onDeleteTodo) {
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
