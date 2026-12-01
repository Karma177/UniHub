import { CalendarEvent, EventCategory } from '../types';

export type RecurrenceFrequency = 'once' | 'daily' | 'weekly' | 'monthly' | 'custom';
export type SeriesEditScope = 'single' | 'following' | 'all';

export interface RecurrenceConfig {
  frequency: RecurrenceFrequency;
  weekdays?: number[]; // 0 = Dom, 1 = Lun, ..., 6 = Sab (JS Date.getDay())
  untilDate?: string;  // YYYY-MM-DD (inclusivo)
}

export interface CreateRecurringEventInput {
  title: string;
  course?: string;
  location?: string;
  category: EventCategory;
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  recurrence?: RecurrenceConfig;
}

export const ITALIAN_WEEKDAY_OPTIONS: Array<{ value: number; short: string; label: string }> = [
  { value: 1, short: 'Lun', label: 'Lunedì' },
  { value: 2, short: 'Mar', label: 'Martedì' },
  { value: 3, short: 'Mer', label: 'Mercoledì' },
  { value: 4, short: 'Gio', label: 'Giovedì' },
  { value: 5, short: 'Ven', label: 'Venerdì' },
  { value: 6, short: 'Sab', label: 'Sabato' },
  { value: 0, short: 'Dom', label: 'Domenica' }
];

const MAX_RECURRENCE_OCCURRENCES = 120;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYyyyMmDd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseLocalYyyyMmDd(dateStr: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  const d = new Date(year, month, day, 0, 0, 0, 0);
  if (isNaN(d.getTime())) return null;
  return d;
}

/**
 * Restituisce la scadenza di default per "Fino a..":
 * stesso giorno nel mese successivo (clamped a fine mese es. 31/01 -> 28/02, 13/04 -> 13/05).
 */
export function getDefaultUntilDate(startDateYyyyMmDd: string, _frequency?: RecurrenceFrequency): string {
  const base = parseLocalYyyyMmDd(startDateYyyyMmDd) || new Date();
  const baseDay = base.getDate();
  const targetYear = base.getFullYear();
  const targetMonth = base.getMonth() + 1;
  const daysInNextMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(baseDay, daysInNextMonth);
  const target = new Date(targetYear, targetMonth, clampedDay);
  return formatYyyyMmDd(target);
}

function buildOccurrenceEvent(
  dateStr: string,
  input: CreateRecurringEventInput,
  index: number,
  groupId: string,
  isRecurring: boolean
): CalendarEvent {
  const startDt = new Date(`${dateStr}T${input.startTime}:00`);
  const endDt = new Date(`${dateStr}T${input.endTime}:00`);
  if (endDt.getTime() < startDt.getTime()) {
    endDt.setDate(endDt.getDate() + 1);
  }

  return {
    id: index === 0 ? groupId : `${groupId}-${index}`,
    title: input.title,
    course: input.course || 'Personale',
    start: startDt.toISOString(),
    end: endDt.toISOString(),
    location: input.location || 'Università di Pisa',
    category: input.category,
    source: 'unihub',
    ...(isRecurring ? { recurrenceGroupId: groupId } : {})
  };
}

/**
 * Genera la lista di eventi (singolo o ricorrenti) mantenendo l'ora locale esatta ad ogni occorrenza.
 */
export function generateRecurringEvents(input: CreateRecurringEventInput): CalendarEvent[] {
  const startLocal = parseLocalYyyyMmDd(input.startDate);
  if (!startLocal) {
    return [];
  }

  const freq: RecurrenceFrequency = input.recurrence?.frequency || 'once';
  const groupId = 'manual-' + Math.random().toString(36).substring(2, 9);

  if (freq === 'once') {
    return [buildOccurrenceEvent(formatYyyyMmDd(startLocal), input, 0, groupId, false)];
  }

  const untilStr =
    input.recurrence?.untilDate && parseLocalYyyyMmDd(input.recurrence.untilDate)
      ? input.recurrence.untilDate
      : getDefaultUntilDate(input.startDate, freq);
  const untilLocal = parseLocalYyyyMmDd(untilStr) || startLocal;

  if (untilLocal.getTime() < startLocal.getTime()) {
    return [buildOccurrenceEvent(formatYyyyMmDd(startLocal), input, 0, groupId, false)];
  }

  const occurrenceDates: string[] = [];

  if (freq === 'daily') {
    const cursor = new Date(startLocal);
    while (cursor.getTime() <= untilLocal.getTime() && occurrenceDates.length < MAX_RECURRENCE_OCCURRENCES) {
      occurrenceDates.push(formatYyyyMmDd(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
  } else if (freq === 'weekly') {
    const cursor = new Date(startLocal);
    while (cursor.getTime() <= untilLocal.getTime() && occurrenceDates.length < MAX_RECURRENCE_OCCURRENCES) {
      occurrenceDates.push(formatYyyyMmDd(cursor));
      cursor.setDate(cursor.getDate() + 7);
    }
  } else if (freq === 'monthly') {
    const baseDay = startLocal.getDate();
    let monthOffset = 0;
    while (occurrenceDates.length < MAX_RECURRENCE_OCCURRENCES) {
      const targetYear = startLocal.getFullYear();
      const targetMonth = startLocal.getMonth() + monthOffset;
      const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const clampedDay = Math.min(baseDay, daysInTargetMonth);
      const occ = new Date(targetYear, targetMonth, clampedDay);
      if (occ.getTime() > untilLocal.getTime()) break;
      occurrenceDates.push(formatYyyyMmDd(occ));
      monthOffset += 1;
    }
  } else if (freq === 'custom') {
    const selectedDays =
      input.recurrence?.weekdays && input.recurrence.weekdays.length > 0
        ? new Set(input.recurrence.weekdays)
        : new Set([startLocal.getDay()]);

    const cursor = new Date(startLocal);
    while (cursor.getTime() <= untilLocal.getTime() && occurrenceDates.length < MAX_RECURRENCE_OCCURRENCES) {
      if (selectedDays.has(cursor.getDay())) {
        occurrenceDates.push(formatYyyyMmDd(cursor));
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  if (occurrenceDates.length === 0) {
    occurrenceDates.push(formatYyyyMmDd(startLocal));
  }

  const isRecurring = occurrenceDates.length > 1;
  return occurrenceDates.map((dStr, idx) => buildOccurrenceEvent(dStr, input, idx, groupId, isRecurring));
}

/**
 * Applica la modifica di un evento ricorrente allo scope scelto:
 * - 'single': solo questo evento
 * - 'following': questo evento e tutti quelli successivi nella stessa serie
 * - 'all': tutti gli eventi della stessa serie
 */
export function applySeriesEventEdit(
  allEvents: CalendarEvent[],
  originalEvent: CalendarEvent,
  editedEvent: CalendarEvent,
  scope: SeriesEditScope
): CalendarEvent[] {
  const groupId = originalEvent.recurrenceGroupId;
  if (!groupId || scope === 'single') {
    return allEvents.map(ev => (ev.id === originalEvent.id ? editedEvent : ev));
  }

  const origStartMs = originalEvent.start ? new Date(originalEvent.start).getTime() : 0;
  const newStartDate = editedEvent.start ? new Date(editedEvent.start) : null;
  const newEndDate = editedEvent.end ? new Date(editedEvent.end) : null;
  const durationMs =
    newStartDate && newEndDate && !isNaN(newStartDate.getTime()) && !isNaN(newEndDate.getTime())
      ? Math.max(0, newEndDate.getTime() - newStartDate.getTime())
      : 0;

  // Eventuale spostamento di giorni rispetto alla data originale dell'evento modificato
  const dayDeltaMs =
    originalEvent.start && newStartDate && !isNaN(newStartDate.getTime())
      ? Math.round(
          (new Date(newStartDate.getFullYear(), newStartDate.getMonth(), newStartDate.getDate()).getTime() -
            new Date(
              new Date(originalEvent.start).getFullYear(),
              new Date(originalEvent.start).getMonth(),
              new Date(originalEvent.start).getDate()
            ).getTime())
        )
      : 0;

  return allEvents.map(ev => {
    if (ev.id === originalEvent.id) {
      return editedEvent;
    }
    if (ev.recurrenceGroupId !== groupId) {
      return ev;
    }
    const evStartMs = ev.start ? new Date(ev.start).getTime() : 0;
    if (scope === 'following' && evStartMs < origStartMs) {
      return ev;
    }

    let nextStart = ev.start;
    let nextEnd = ev.end;
    if (ev.start && newStartDate && !isNaN(newStartDate.getTime())) {
      const evDate = new Date(ev.start);
      if (!isNaN(evDate.getTime())) {
        const shiftedDay = new Date(evDate.getTime() + dayDeltaMs);
        shiftedDay.setHours(newStartDate.getHours(), newStartDate.getMinutes(), 0, 0);
        nextStart = shiftedDay.toISOString();
        if (durationMs > 0) {
          nextEnd = new Date(shiftedDay.getTime() + durationMs).toISOString();
        }
      }
    }

    return {
      ...ev,
      title: editedEvent.title,
      course: editedEvent.course,
      location: editedEvent.location,
      category: editedEvent.category,
      description: editedEvent.description,
      start: nextStart,
      end: nextEnd
    };
  });
}
