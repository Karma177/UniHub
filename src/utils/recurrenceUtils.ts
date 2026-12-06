import { CalendarEvent, EventCategory, AiDetectedEvent } from '../types';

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
  description?: string;
  category: EventCategory;
  source?: CalendarEvent['source'];
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  recurrence?: RecurrenceConfig;
  groupIdOverride?: string;
  firstEventIdOverride?: string;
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

function formatHhMm(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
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
    id: index === 0 ? (input.firstEventIdOverride || groupId) : `${groupId}-${index}`,
    title: input.title,
    course: input.course || 'Personale',
    start: startDt.toISOString(),
    end: endDt.toISOString(),
    location: input.location || 'Università di Pisa',
    ...(input.description ? { description: input.description } : {}),
    category: input.category,
    source: input.source || 'unihub',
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
  const groupId = input.groupIdOverride || 'manual-' + Math.random().toString(36).substring(2, 9);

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

export interface InferredRecurrenceState {
  frequency: RecurrenceFrequency;
  weekdays: number[];
  untilDate?: string;
  isSeries: boolean;
}

/**
 * Ricava frequenza, giorni personalizzati e data "Fino a.." dalla serie a cui appartiene l'evento.
 */
export function inferRecurrenceFromSeries(
  allEvents: CalendarEvent[],
  targetEvent: CalendarEvent
): InferredRecurrenceState {
  if (!targetEvent.recurrenceGroupId) {
    return { frequency: 'once', weekdays: [], untilDate: undefined, isSeries: false };
  }

  const siblings = allEvents
    .filter((ev) => ev.recurrenceGroupId === targetEvent.recurrenceGroupId && ev.start)
    .sort((a, b) => new Date(a.start || 0).getTime() - new Date(b.start || 0).getTime());

  if (siblings.length <= 1) {
    return { frequency: 'once', weekdays: [], untilDate: undefined, isSeries: false };
  }

  const dates = siblings
    .map((ev) => new Date(ev.start!))
    .filter((d) => !isNaN(d.getTime()))
    .map((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()));

  if (dates.length <= 1) {
    return { frequency: 'once', weekdays: [], untilDate: undefined, isSeries: false };
  }

  const untilDate = formatYyyyMmDd(dates[dates.length - 1]);
  const dayGaps: number[] = [];
  for (let i = 1; i < dates.length; i++) {
    const gap = Math.round((dates[i].getTime() - dates[i - 1].getTime()) / (1000 * 60 * 60 * 24));
    dayGaps.push(gap);
  }

  if (dayGaps.every((g) => g === 1)) {
    return { frequency: 'daily', weekdays: [], untilDate, isSeries: true };
  }

  if (dayGaps.every((g) => g === 7)) {
    return { frequency: 'weekly', weekdays: [], untilDate, isSeries: true };
  }

  const isMonthly = dates.every((d, idx) => {
    if (idx === 0) return true;
    const prev = dates[idx - 1];
    const monthDiff = (d.getFullYear() - prev.getFullYear()) * 12 + (d.getMonth() - prev.getMonth());
    return monthDiff === 1;
  });
  if (isMonthly) {
    return { frequency: 'monthly', weekdays: [], untilDate, isSeries: true };
  }

  const uniqueWeekdays = Array.from(new Set(dates.map((d) => d.getDay())));
  return {
    frequency: 'custom',
    weekdays: uniqueWeekdays,
    untilDate,
    isSeries: true
  };
}

function buildGeneratedSeriesFromEdited(
  editedEvent: CalendarEvent,
  seriesStartYyyyMmDd: string,
  recurrence: RecurrenceConfig,
  groupIdOverride?: string,
  firstEventIdOverride?: string
): CalendarEvent[] {
  const startDt = editedEvent.start ? new Date(editedEvent.start) : new Date();
  const endDt = editedEvent.end ? new Date(editedEvent.end) : new Date(startDt.getTime() + 60 * 60 * 1000);
  const startTime = !isNaN(startDt.getTime()) ? formatHhMm(startDt) : '09:00';
  const endTime = !isNaN(endDt.getTime()) ? formatHhMm(endDt) : startTime;

  return generateRecurringEvents({
    title: editedEvent.title,
    course: editedEvent.course,
    location: editedEvent.location,
    description: editedEvent.description,
    category: editedEvent.category,
    source: editedEvent.source,
    startDate: seriesStartYyyyMmDd,
    startTime,
    endTime,
    recurrence,
    groupIdOverride,
    firstEventIdOverride
  });
}

/**
 * Applica la modifica di un evento ricorrente allo scope scelto:
 * - 'single': solo questo evento (eventualmente trasformato in serie autonoma)
 * - 'following': questo evento e tutti quelli successivi nella stessa serie
 * - 'all': tutti gli eventi della stessa serie
 * Se updatedRecurrence è fornito, rigenera le occorrenze target con la nuova cadenza / scadenza.
 */
export function applySeriesEventEdit(
  allEvents: CalendarEvent[],
  originalEvent: CalendarEvent,
  editedEvent: CalendarEvent,
  scope: SeriesEditScope,
  updatedRecurrence?: RecurrenceConfig
): CalendarEvent[] {
  const groupId = originalEvent.recurrenceGroupId;

  const newStartDate = editedEvent.start ? new Date(editedEvent.start) : null;
  const newEndDate = editedEvent.end ? new Date(editedEvent.end) : null;
  const editedStartYyyyMmDd =
    newStartDate && !isNaN(newStartDate.getTime())
      ? formatYyyyMmDd(newStartDate)
      : formatYyyyMmDd(new Date());

  // Caso 1: modifica singola oppure evento non ancora appartenente ad alcuna serie
  if (!groupId || scope === 'single') {
    if (updatedRecurrence && updatedRecurrence.frequency !== 'once') {
      const newGroupId = 'manual-' + Math.random().toString(36).substring(2, 9);
      const generated = buildGeneratedSeriesFromEdited(
        editedEvent,
        editedStartYyyyMmDd,
        updatedRecurrence,
        newGroupId,
        originalEvent.id
      );
      const result: CalendarEvent[] = [];
      for (const ev of allEvents) {
        if (ev.id === originalEvent.id) {
          result.push(...generated);
        } else {
          result.push(ev);
        }
      }
      return result;
    }

    const detached: CalendarEvent = { ...editedEvent, recurrenceGroupId: undefined };
    return allEvents.map((ev) => (ev.id === originalEvent.id ? detached : ev));
  }

  const origStartMs = originalEvent.start ? new Date(originalEvent.start).getTime() : 0;

  // Caso 2: l'utente ha aggiornato la configurazione di ripetizione ("ogni quanto" / "fino a..") per 'following' o 'all'
  if (updatedRecurrence) {
    const isTarget = (ev: CalendarEvent) => {
      if (ev.id === originalEvent.id) return true;
      if (ev.recurrenceGroupId !== groupId) return false;
      if (scope === 'all') return true;
      const evStartMs = ev.start ? new Date(ev.start).getTime() : 0;
      return evStartMs >= origStartMs;
    };

    if (updatedRecurrence.frequency === 'once') {
      let inserted = false;
      const singleDetached: CalendarEvent = { ...editedEvent, recurrenceGroupId: undefined };
      const result: CalendarEvent[] = [];
      for (const ev of allEvents) {
        if (isTarget(ev)) {
          if (!inserted) {
            result.push(singleDetached);
            inserted = true;
          }
        } else {
          result.push(ev);
        }
      }
      if (!inserted) result.push(singleDetached);
      return result;
    }

    let seriesStartDateStr = editedStartYyyyMmDd;
    if (scope === 'all') {
      const allGroupDates = allEvents
        .filter((ev) => ev.recurrenceGroupId === groupId && ev.start)
        .map((ev) => new Date(ev.start!))
        .filter((d) => !isNaN(d.getTime()))
        .sort((a, b) => a.getTime() - b.getTime());

      if (allGroupDates.length > 0 && originalEvent.start && newStartDate && !isNaN(newStartDate.getTime())) {
        const origD = new Date(originalEvent.start);
        const origDayMs = new Date(origD.getFullYear(), origD.getMonth(), origD.getDate()).getTime();
        const newDayMs = new Date(newStartDate.getFullYear(), newStartDate.getMonth(), newStartDate.getDate()).getTime();
        const deltaMs = newDayMs - origDayMs;
        const earliest = new Date(allGroupDates[0].getTime() + deltaMs);
        seriesStartDateStr = formatYyyyMmDd(earliest);
      }
    }

    const nextGroupId =
      scope === 'all' ? groupId : 'manual-' + Math.random().toString(36).substring(2, 9);
    const generated = buildGeneratedSeriesFromEdited(
      editedEvent,
      seriesStartDateStr,
      updatedRecurrence,
      nextGroupId
    );

    let inserted = false;
    const result: CalendarEvent[] = [];
    for (const ev of allEvents) {
      if (isTarget(ev)) {
        if (!inserted) {
          result.push(...generated);
          inserted = true;
        }
      } else {
        result.push(ev);
      }
    }
    if (!inserted) result.push(...generated);
    return result;
  }

  // Caso 3: modifica campi senza cambiare la regola di ripetizione (preserva date esistenti + eventuale shift)
  const durationMs =
    newStartDate && newEndDate && !isNaN(newStartDate.getTime()) && !isNaN(newEndDate.getTime())
      ? Math.max(0, newEndDate.getTime() - newStartDate.getTime())
      : 0;

  const dayDeltaMs =
    originalEvent.start && newStartDate && !isNaN(newStartDate.getTime())
      ? Math.round(
          new Date(newStartDate.getFullYear(), newStartDate.getMonth(), newStartDate.getDate()).getTime() -
            new Date(
              new Date(originalEvent.start).getFullYear(),
              new Date(originalEvent.start).getMonth(),
              new Date(originalEvent.start).getDate()
            ).getTime()
        )
      : 0;

  return allEvents.map((ev) => {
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

/**
 * Applica l'eliminazione di un evento ricorrente allo scope scelto:
 * - 'single': solo questo evento
 * - 'following': questo evento e tutti quelli futuri nella stessa serie
 * - 'all': tutti gli eventi della stessa serie
 */
export function applySeriesEventDelete(
  allEvents: CalendarEvent[],
  targetEvent: CalendarEvent,
  scope: SeriesEditScope
): CalendarEvent[] {
  const groupId = targetEvent.recurrenceGroupId;
  if (!groupId || scope === 'single') {
    return allEvents.filter((ev) => ev.id !== targetEvent.id);
  }
  if (scope === 'all') {
    return allEvents.filter((ev) => ev.id !== targetEvent.id && ev.recurrenceGroupId !== groupId);
  }
  const targetStartMs = targetEvent.start ? new Date(targetEvent.start).getTime() : 0;
  return allEvents.filter((ev) => {
    if (ev.id === targetEvent.id) return false;
    if (ev.recurrenceGroupId !== groupId) return true;
    const evStartMs = ev.start ? new Date(ev.start).getTime() : 0;
    return evStartMs < targetStartMs;
  });
}

/**
 * Restituisce un'etichetta sintetica in italiano per mostrare la ripetizione rilevata.
 */
export function formatRecurrenceSummaryLabel(rec?: RecurrenceConfig | null): string | null {
  if (!rec || rec.frequency === 'once') return null;
  if (rec.frequency === 'daily') return 'Ogni giorno';
  if (rec.frequency === 'monthly') return 'Ogni mese';
  if (rec.frequency === 'custom' && rec.weekdays && rec.weekdays.length > 0) {
    const names = ITALIAN_WEEKDAY_OPTIONS
      .filter((opt) => rec.weekdays!.includes(opt.value))
      .map((opt) => opt.short);
    return names.length > 0 ? names.join(', ') : 'Ripetizione';
  }
  return 'Ogni settimana';
}

/**
 * Converte un evento confermato dallo scan AI in uno o più CalendarEvent
 * espandendo l'eventuale regola di ripetizione rilevata.
 */
export function expandAiDetectedEvent(
  evt: AiDetectedEvent,
  syncToGoogle: boolean
): CalendarEvent[] {
  const { recurrence, ...baseFields } = evt;
  const baseId = 'ai-' + Math.random().toString(36).substring(2, 9);

  if (!evt.start || !recurrence || recurrence.frequency === 'once') {
    return [{
      ...baseFields,
      id: baseId,
      source: 'ai_scan',
      syncToGoogle
    }];
  }

  const startDt = new Date(evt.start);
  if (isNaN(startDt.getTime())) {
    return [{
      ...baseFields,
      id: baseId,
      source: 'ai_scan',
      syncToGoogle
    }];
  }

  const startDate = formatYyyyMmDd(startDt);
  const startTime = formatHhMm(startDt);

  let endTime: string;
  if (evt.end) {
    const endDt = new Date(evt.end);
    endTime = !isNaN(endDt.getTime())
      ? formatHhMm(endDt)
      : formatHhMm(new Date(startDt.getTime() + 2 * 60 * 60 * 1000));
  } else {
    endTime = formatHhMm(new Date(startDt.getTime() + 2 * 60 * 60 * 1000));
  }

  const expanded = generateRecurringEvents({
    title: evt.title,
    course: evt.course,
    location: evt.location,
    description: evt.description,
    category: evt.category,
    source: 'ai_scan',
    startDate,
    startTime,
    endTime,
    groupIdOverride: baseId,
    firstEventIdOverride: baseId,
    recurrence: {
      frequency: recurrence.frequency,
      weekdays: recurrence.weekdays,
      untilDate: recurrence.untilDate || getDefaultUntilDate(startDate, recurrence.frequency)
    }
  });

  return expanded.map((item) => ({
    ...item,
    syncToGoogle
  }));
}
