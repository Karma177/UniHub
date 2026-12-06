import { CalendarViewMode, PriorityLevel } from '../types';

/**
 * Formats relative time specifically designed for students with ADHD / Time Blindness.
 * Displays explicit human-readable time distance instead of confusing dates.
 */
export function formatRelativeAcademicTime(
  isoDateStr?: string | null,
  now: Date = new Date()
): { label: string; urgency: 'critical' | 'warning' | 'normal' | 'past' } {
  if (!isoDateStr || isoDateStr === 'null') return { label: 'Nessuna scadenza', urgency: 'normal' };

  const target = new Date(isoDateStr).getTime();
  if (isNaN(target)) return { label: 'Data non valida', urgency: 'normal' };

  const nowMs = now.getTime();
  const diffMs = target - nowMs;
  const diffMinutes = Math.round(diffMs / (60 * 1000));
  const diffHours = Math.round(diffMs / (3600 * 1000));
  const diffDays = Math.round(diffMs / (24 * 3600 * 1000));

  const targetDate = new Date(isoDateStr);
  const timeFormatted = targetDate.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()).getTime();
  const calendarDiffDays = Math.round((targetStart - todayStart) / (24 * 3600 * 1000));

  if (diffMs < 0) {
    if (Math.abs(diffMinutes) < 60) {
      const mins = Math.max(1, Math.abs(diffMinutes));
      return { label: `Scaduto da ${mins} min`, urgency: 'past' };
    }
    if (Math.abs(diffHours) < 24) {
      return { label: `Scaduto da ${Math.abs(diffHours)}h`, urgency: 'past' };
    }
    return { label: `Scaduto da ${Math.max(1, Math.abs(calendarDiffDays) || Math.abs(diffDays))} gg`, urgency: 'past' };
  }

  // Today
  const isToday = now.toDateString() === targetDate.toDateString();
  if (isToday) {
    if (diffMinutes < 60) {
      return { label: `Oggi · tra ${diffMinutes} min`, urgency: 'critical' };
    }
    return { label: `Oggi · tra ${diffHours}h`, urgency: 'critical' };
  }

  // Tomorrow
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const isTomorrow = tomorrow.toDateString() === targetDate.toDateString();
  if (isTomorrow) {
    return { label: `Domani · ${timeFormatted}`, urgency: 'warning' };
  }

  if (calendarDiffDays <= 3) {
    return { label: `Tra ${calendarDiffDays} giorni (${timeFormatted})`, urgency: 'warning' };
  }

  return { label: `Tra ${calendarDiffDays} giorni`, urgency: 'normal' };
}

/**
 * Standardized Calendar Event Header Formatter according to user specification:
 * - SE <= 1gg: gg giorni - 15:30 (tra 2h)
 * - SE <= 7gg: Tra N giorni - 15:30
 * - SE > 7gg && <= 14gg: Prossima settimana - 15:30
 * - SE > 14gg && <= 30gg: Questo mese - 15:30
 * - SE > 30gg: Prossimi mesi - 15:30 (mostrato in sezione collapsable)
 */
export function formatCalendarEventHeader(
  isoDateStr?: string | null,
  now: Date = new Date()
): {
  label: string;
  urgency: 'critical' | 'warning' | 'normal' | 'past';
  calendarDays: number;
  isFutureMonths: boolean;
} {
  if (!isoDateStr || isoDateStr === 'null') {
    return { label: 'Data da definire', urgency: 'normal', calendarDays: 999, isFutureMonths: false };
  }

  const targetDate = new Date(isoDateStr);
  if (isNaN(targetDate.getTime())) {
    return { label: 'Data non valida', urgency: 'normal', calendarDays: 999, isFutureMonths: false };
  }

  const nowMs = now.getTime();
  const diffMs = targetDate.getTime() - nowMs;
  const diffMinutes = Math.round(diffMs / (60 * 1000));
  const diffHours = Math.round(diffMs / (3600 * 1000));

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()).getTime();
  const calendarDiffDays = Math.round((targetStart - todayStart) / (24 * 3600 * 1000));

  const timeFormatted = targetDate.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  // Overdue / Past
  if (diffMs < 0) {
    const absHours = Math.abs(diffHours);
    const absDays = Math.abs(calendarDiffDays);
    const timeSuffix = timeFormatted !== '00:00' ? ` - ${timeFormatted}` : '';
    if (absHours <= 24) {
      return {
        label: `Scaduto da ${absHours || 1}h${timeSuffix}`,
        urgency: 'critical',
        calendarDays: calendarDiffDays,
        isFutureMonths: false
      };
    }
    return {
      label: `Scaduto da ${absDays || 1} gg${timeSuffix}`,
      urgency: 'critical',
      calendarDays: calendarDiffDays,
      isFutureMonths: false
    };
  }

  // SE <= 1gg: gg giorni - 15:30 (tra 2h)
  if (calendarDiffDays <= 1) {
    const isToday = calendarDiffDays === 0;
    const dayLabel = isToday ? 'Oggi' : 'Domani';
    const countdown = diffHours > 0 ? `tra ${diffHours}h` : `tra ${Math.max(1, diffMinutes)} min`;
    return {
      label: `${dayLabel} - ${timeFormatted} (${countdown})`,
      urgency: 'critical',
      calendarDays: calendarDiffDays,
      isFutureMonths: false
    };
  }

  // SE <= 7gg: gg giorni - 15:30
  if (calendarDiffDays <= 7) {
    return {
      label: `Tra ${calendarDiffDays} giorni - ${timeFormatted}`,
      urgency: calendarDiffDays <= 3 ? 'warning' : 'normal',
      calendarDays: calendarDiffDays,
      isFutureMonths: false
    };
  }

  // SE > 7gg && <= 14gg: Prossima settimana - 15:30
  if (calendarDiffDays <= 14) {
    return {
      label: `Prossima settimana - ${timeFormatted}`,
      urgency: 'normal',
      calendarDays: calendarDiffDays,
      isFutureMonths: false
    };
  }

  // SE > 14gg && <= 30gg: Questo mese - 15:30
  if (calendarDiffDays <= 30) {
    return {
      label: `Questo mese - ${timeFormatted}`,
      urgency: 'normal',
      calendarDays: calendarDiffDays,
      isFutureMonths: false
    };
  }

  // SE > 30gg: Prossimi mesi - 15:30 (mostra in menu collapsable)
  return {
    label: `Prossimi mesi - ${timeFormatted}`,
    urgency: 'normal',
    calendarDays: calendarDiffDays,
    isFutureMonths: true
  };
}

export type UrgencyTheme = 'critical' | 'today' | 'neutral' | 'past';

/**
 * Visual urgency scale based on event deadline:
 * - ROSSO ('critical'): scadenze entro 1gg (oggi, o entro 24h, o scadute)
 * - GIALLO ('today'): scadenze entro 3gg (tra 2 e 3 giorni)
 * - NEUTRO ('neutral'): scadenze oltre 3gg o senza data
 */
export function getUrgencyTheme(
  isoDateStr?: string | null,
  now: Date = new Date()
): {
  theme: UrgencyTheme;
  cardAccent: string;
  pillClass: string;
} {
  if (!isoDateStr) {
    return {
      theme: 'neutral',
      cardAccent: 'border-slate-200 border-l-4 border-l-slate-400 bg-white',
      pillClass: 'bg-slate-100 text-slate-900 border-slate-300'
    };
  }

  const targetDate = new Date(isoDateStr);
  const targetMs = targetDate.getTime();
  if (isNaN(targetMs)) {
    return {
      theme: 'neutral',
      cardAccent: 'border-slate-200 border-l-4 border-l-slate-400 bg-white',
      pillClass: 'bg-slate-100 text-slate-900 border-slate-300'
    };
  }

  const nowMs = now.getTime();
  const diffMs = targetMs - nowMs;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate()).getTime();
  const calendarDiffDays = Math.round((targetStart - todayStart) / (24 * 3600 * 1000));

  // Overdue / past
  if (diffMs < 0) {
    return {
      theme: 'critical',
      cardAccent: 'border-rose-300 border-l-4 border-l-rose-600 bg-rose-50/20',
      pillClass: 'bg-rose-100 text-rose-950 border-rose-300'
    };
  }

  // ROSSO: Scadenze entro 1gg (oggi, o entro 24h)
  if (calendarDiffDays <= 1) {
    return {
      theme: 'critical',
      cardAccent: 'border-rose-300 border-l-4 border-l-rose-600 bg-rose-50/30',
      pillClass: 'bg-rose-100 text-rose-950 border-rose-300'
    };
  }

  // GIALLO: Scadenze entro 3gg (tra 2 e 3 giorni)
  if (calendarDiffDays <= 3) {
    return {
      theme: 'today',
      cardAccent: 'border-amber-300 border-l-4 border-l-amber-500 bg-amber-50/25',
      pillClass: 'bg-amber-100 text-amber-950 border-amber-300'
    };
  }

  // NEUTRO: oltre 3gg
  return {
    theme: 'neutral',
    cardAccent: 'border-slate-200 border-l-4 border-l-blue-600 bg-white',
    pillClass: 'bg-slate-100 text-slate-900 border-slate-300'
  };
}

/**
 * Returns badge and icon styles for priority flags (URGENTE / IMPORTANTE)
 * matching the event's deadline urgency theme:
 * - Scadenza <= 1gg: Rosso
 * - Scadenza <= 3gg: Giallo
 * - Scadenza > 3gg o senza data: Neutro (slate)
 */
export function getPriorityFlagStyle(theme: UrgencyTheme): {
  badgeClass: string;
  flagIconClass: string;
  alertIconClass: string;
} {
  switch (theme) {
    case 'critical':
      return {
        badgeClass: 'bg-rose-100 text-rose-950 border-rose-300',
        flagIconClass: 'fill-rose-700 text-rose-700',
        alertIconClass: 'text-rose-700'
      };
    case 'today':
      return {
        badgeClass: 'bg-amber-100 text-amber-950 border-amber-300',
        flagIconClass: 'fill-amber-600 text-amber-600',
        alertIconClass: 'text-amber-600'
      };
    case 'neutral':
    case 'past':
    default:
      return {
        badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
        flagIconClass: 'fill-slate-600 text-slate-600',
        alertIconClass: 'text-slate-600'
      };
  }
}

export function formatItalianDateTime(isoDateStr?: string | null): string {
  if (!isoDateStr) return '';
  const d = new Date(isoDateStr);
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
}

export function formatItalianDate(isoDateStr?: string | null): string {
  if (!isoDateStr) return '';
  const d = new Date(isoDateStr);
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Formats an ISO string to compact Italian input format "GG-MM-AA" (e.g. "05-11-26")
 */
export function formatIsoToItalianDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const aa = String(d.getFullYear()).slice(-2);
  return `${dd}-${mm}-${aa}`;
}

/**
 * Formats a Date (or ISO string) to "GG/MM/AA" with slashes (e.g. "13/04/26")
 */
export function formatItalianSlashDate(input?: Date | string | null): string {
  const d = input ? (input instanceof Date ? input : new Date(input)) : new Date();
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const aa = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${aa}`;
}

/**
 * Auto-formats typed digits into GG/MM/AA by inserting '/' after every 2 digits.
 * Handles backspace cleanly when the user deletes a slash.
 */
export function autoFormatItalianDateSlashInput(nextValue: string, prevValue: string = ''): string {
  // Se l'utente sta cancellando proprio uno slash finale (es. "13/" -> "13"), lascia cancellare
  if (prevValue.length === nextValue.length + 1 && prevValue.endsWith('/') && !nextValue.endsWith('/')) {
    return nextValue;
  }

  const nextDigits = nextValue.replace(/\D/g, '').slice(0, 6);
  const prevDigits = prevValue.replace(/\D/g, '');
  const isDeleting = nextValue.length < prevValue.length && nextDigits.length <= prevDigits.length;

  // Se la stringa contiene '/' (modifica in-place di gg/mm/aa), preserva i confini di ogni segmento
  if (nextValue.includes('/')) {
    const rawParts = nextValue.split('/').slice(0, 3);
    const cleanParts = rawParts.map((part) => part.replace(/\D/g, '').slice(0, 2));

    // Se tutti i segmenti sono vuoti dopo una cancellazione (es. "//"), pulisci il campo
    if (cleanParts.every((p) => p.length === 0)) {
      return isDeleting ? '' : cleanParts.join('/');
    }

    // Se esistono già 3 segmenti (gg/mm/aa) o stiamo cancellando dentro un campo con mese presente
    if (cleanParts.length >= 3 || (cleanParts.length === 2 && cleanParts[1].length > 0 && isDeleting)) {
      return cleanParts.join('/');
    }

    // Digitazione progressiva del mese ("13/04" -> "13/04/")
    if (!isDeleting && cleanParts.length === 2 && cleanParts[1].length === 2) {
      return `${cleanParts[0]}/${cleanParts[1]}/`;
    }

    return cleanParts.join('/');
  }

  // Se si sta cancellando su stringa ridotta a cifre senza slash (es. "13/" -> "1" se selezione multipla)
  if (isDeleting && prevValue.includes('/')) {
    return nextDigits;
  }

  const digits = nextDigits;
  if (digits.length === 0) return '';
  if (digits.length < 2) return digits;
  if (digits.length === 2) return `${digits}/`;
  if (digits.length < 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  if (digits.length === 4) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 6)}`;
}

/**
 * Formats an ISO string to compact Italian input format "GG-MM-AA, HH:mm" (e.g. "05-11-26, 15:00")
 */
export function formatIsoToItalianDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const aa = String(d.getFullYear()).slice(-2);
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}-${mm}-${aa}, ${hh}:${min}`;
}

/**
 * Parses an Italian date string (supports "GG-MM-AA", "GG-MM-AAAA", "GG/MM/AA", "GG/MM/AAAA",
 * optionally with time ", HH:mm" or " HH:mm" or " · HH:mm") into a valid ISO string.
 */
export function parseItalianDateTimeInput(inputStr: string, defaultHour = 9, defaultMinute = 0): string | null {
  if (!inputStr || !inputStr.trim()) return null;
  const str = inputStr.trim();

  // Match: GG[-/]MM[-/]AA(AA) with optional time (HH[:.]MM)
  const regex = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:[,\s·T]+(\d{1,2})[:.](\d{2}))?$/;
  const match = str.match(regex);
  if (!match) {
    // Fallback: try standard Date parse if user typed an ISO string (e.g. 2026-11-05T15:00)
    const fallbackDate = new Date(str);
    if (!isNaN(fallbackDate.getTime())) return fallbackDate.toISOString();
    return null;
  }

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  let year = parseInt(match[3], 10);
  if (year < 100) {
    // 2-digit year: 26 -> 2026
    year = 2000 + year;
  }

  let hour = defaultHour;
  let minute = defaultMinute;
  if (match[4] !== undefined && match[5] !== undefined) {
    hour = parseInt(match[4], 10);
    minute = parseInt(match[5], 10);
  }

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }

  const date = new Date(year, month - 1, day, hour, minute, 0);
  if (isNaN(date.getTime())) return null;
  return date.toISOString();
}

/**
 * Parses Italian date "GG-MM-AA" or "GG-MM-AAAA" into YYYY-MM-DD
 */
export function parseItalianDateToYyyyMmDd(dateStr: string): string | null {
  if (!dateStr || !dateStr.trim()) return null;
  const match = dateStr.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (!match) {
    // If it's already YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return dateStr.trim();
    return null;
  }
  const day = String(parseInt(match[1], 10)).padStart(2, '0');
  const month = String(parseInt(match[2], 10)).padStart(2, '0');
  let year = parseInt(match[3], 10);
  if (year < 100) year = 2000 + year;
  return `${year}-${month}-${day}`;
}

/**
 * Applica la formattazione automatica GG/MM/AA preservando la posizione del cursore
 * quando l'utente modifica o cancella cifre dentro il campo (senza far scorrere i segmenti).
 */
export function applyItalianSlashDateInputWithCaret(
  inputEl: { value: string; selectionStart?: number | null; setSelectionRange?: (start: number, end: number) => void },
  prevVal: string,
  setVal: (next: string) => void
): string {
  const rawVal = inputEl.value;
  const caretBefore = inputEl.selectionStart ?? rawVal.length;
  const formatted = autoFormatItalianDateSlashInput(rawVal, prevVal);
  setVal(formatted);
  if (
    typeof window !== 'undefined' &&
    typeof inputEl.setSelectionRange === 'function' &&
    formatted !== rawVal &&
    caretBefore < rawVal.length
  ) {
    const nextCaret = Math.min(caretBefore, formatted.length);
    window.requestAnimationFrame(() => {
      inputEl.setSelectionRange?.(nextCaret, nextCaret);
    });
  }
  return formatted;
}

export function formatIsoToHhMm(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function getCurrentHhMm(now: Date = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function parseTodoDueDateTime(dateInput: string, timeInput?: string): string | undefined {
  const trimmedDate = (dateInput || '').trim();
  if (!trimmedDate) return undefined;

  const yyyyMmDd = parseItalianDateToYyyyMmDd(trimmedDate);
  if (yyyyMmDd) {
    const cleanTime = timeInput && /^\d{1,2}:\d{2}$/.test(timeInput.trim())
      ? timeInput.trim().padStart(5, '0')
      : '23:59';
    const dt = new Date(`${yyyyMmDd}T${cleanTime}:00`);
    if (!isNaN(dt.getTime())) {
      return dt.toISOString();
    }
  }

  const parsed = parseItalianDateTimeInput(trimmedDate);
  if (parsed) return parsed;
  const fallback = new Date(trimmedDate);
  if (!isNaN(fallback.getTime())) return fallback.toISOString();
  return undefined;
}

export function formatTimeRange(startIso?: string | null, endIso?: string | null): string {
  if (!startIso) return '';
  const dStart = new Date(startIso);
  if (isNaN(dStart.getTime())) return '';
  const startStr = dStart.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  if (!endIso) return startStr;

  const dEnd = new Date(endIso);
  if (isNaN(dEnd.getTime())) return startStr;
  const endStr = dEnd.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  if (startStr === endStr) return startStr;
  return `${startStr} - ${endStr}`;
}

export function formatEventDateTimeHeader(startIso?: string | null, endIso?: string | null): string {
  if (!startIso) return '';
  const dStart = new Date(startIso);
  if (isNaN(dStart.getTime())) return '';

  const dateStr = dStart
    .toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(/\./g, '');
  const startTime = dStart.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  if (!endIso) {
    return `${dateStr} · ${startTime}`;
  }

  const dEnd = new Date(endIso);
  if (isNaN(dEnd.getTime())) {
    return `${dateStr} · ${startTime}`;
  }

  const endTime = dEnd.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  if (startTime === endTime) {
    return `${dateStr} · ${startTime}`;
  }
  return `${dateStr} · ${startTime} - ${endTime}`;
}

export function formatBadgeDate(isoDateStr: string): { day: string; month: string; weekday: string } {
  const d = new Date(isoDateStr);
  if (isNaN(d.getTime())) {
    return { day: '--', month: '---', weekday: '---' };
  }
  return {
    day: d.toLocaleDateString('it-IT', { day: '2-digit' }),
    month: d.toLocaleDateString('it-IT', { month: 'short' }).toUpperCase(),
    weekday: d.toLocaleDateString('it-IT', { weekday: 'short' }).toUpperCase()
  };
}

/**
 * Checks whether an item's date falls within the active calendar view window:
 * - '1day': today only [today 00:00:00.000 .. today 23:59:59.999]
 * - '3days': 3 calendar days [today (Day 0) .. today + 2 days (Day 2)]
 * - 'list': all upcoming/future items from today 00:00:00.000 onward
 */
export function isWithinCalendarViewWindow(dateIso?: string | null, viewMode: CalendarViewMode = '1day', now: Date = new Date()): boolean {
  if (!dateIso) return true;
  const target = new Date(dateIso).getTime();
  if (isNaN(target)) return true;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
  if (viewMode === 'list') {
    return target >= todayStart;
  }

  const windowDays = viewMode === '1day' ? 0 : 2;
  const windowEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + windowDays, 23, 59, 59, 999).getTime();

  return target >= todayStart && target <= windowEnd;
}

/**
 * Checks whether an event has already expired (past its end time, or past its start time if no end time)
 */
export function isEventExpired(
  event: { start?: string | null; end?: string | null },
  now: Date = new Date()
): boolean {
  if (!event.start) return false;
  const startMs = new Date(event.start).getTime();
  if (isNaN(startMs)) return false;

  if (event.end) {
    const endMs = new Date(event.end).getTime();
    if (!isNaN(endMs)) {
      return endMs < now.getTime();
    }
  }

  return startMs < now.getTime();
}

export interface CalendarDayColumn {
  date: Date;
  isoDateStr: string;
  dayLabel: string;
  subLabel: string;
  isToday: boolean;
  isTomorrow: boolean;
}

export function getCalendarDayColumns(count: number, now: Date = new Date()): CalendarDayColumn[] {
  const columns: CalendarDayColumn[] = [];
  const baseYear = now.getFullYear();
  const baseMonth = now.getMonth();
  const baseDate = now.getDate();

  for (let i = 0; i < count; i++) {
    const d = new Date(baseYear, baseMonth, baseDate + i);
    const isoDateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const weekday = d.toLocaleDateString('it-IT', { weekday: 'short' }).replace(/\./g, '');
    const dayMonth = d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }).replace(/\./g, '');

    let dayLabel = `${weekday} ${d.getDate()}`;
    let subLabel = dayMonth;

    if (i === 0) {
      dayLabel = 'Oggi';
      subLabel = `${weekday} ${dayMonth}`;
    } else if (i === 1) {
      dayLabel = 'Domani';
      subLabel = `${weekday} ${dayMonth}`;
    } else {
      dayLabel = `${weekday} ${d.getDate()}`;
      subLabel = d.toLocaleDateString('it-IT', { month: 'short' }).replace(/\./g, '');
    }

    columns.push({
      date: d,
      isoDateStr,
      dayLabel,
      subLabel,
      isToday: i === 0,
      isTomorrow: i === 1
    });
  }

  return columns;
}

export function isSameDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

export function getHourSlots(startHour: number = 8, endHour: number = 20): string[] {
  const slots: string[] = [];
  for (let h = startHour; h <= endHour; h++) {
    slots.push(`${String(h).padStart(2, '0')}:00`);
  }
  return slots;
}



