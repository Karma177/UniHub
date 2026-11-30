import { CalendarViewMode } from '../types';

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

export type UrgencyTheme = 'critical' | 'today' | 'neutral' | 'past';

/**
 * Single, unified time-based visual urgency scale conforming to WCAG AA:
 * - ROSSO ('critical'): only for events/deadlines occurring within 1 hour (<60 min) or overdue.
 * - ARANCIONE ('today'): events occurring today (>60 min away).
 * - NEUTRO ('neutral'): tomorrow, 2 days, 3 days, 5 days, or unscheduled.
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

  const target = new Date(isoDateStr).getTime();
  if (isNaN(target)) {
    return {
      theme: 'neutral',
      cardAccent: 'border-slate-200 border-l-4 border-l-slate-400 bg-white',
      pillClass: 'bg-slate-100 text-slate-900 border-slate-300'
    };
  }

  const nowMs = now.getTime();
  const diffMs = target - nowMs;
  const diffMinutes = Math.round(diffMs / (60 * 1000));
  const targetDate = new Date(isoDateStr);
  const isToday = now.toDateString() === targetDate.toDateString();

  // Overdue / past
  if (diffMs < 0) {
    return {
      theme: 'past',
      cardAccent: 'border-slate-200 border-l-4 border-l-slate-400 bg-slate-50/70',
      pillClass: 'bg-slate-200 text-slate-900 border-slate-300'
    };
  }

  // ROSSO: Adesso / Entro 1 ora
  if (isToday && diffMinutes <= 60) {
    return {
      theme: 'critical',
      cardAccent: 'border-rose-300 border-l-4 border-l-rose-600 bg-rose-50/30',
      pillClass: 'bg-rose-100 text-rose-950 border-rose-300'
    };
  }

  // ARANCIONE: Oggi (>1 ora)
  if (isToday) {
    return {
      theme: 'today',
      cardAccent: 'border-amber-300 border-l-4 border-l-amber-500 bg-amber-50/25',
      pillClass: 'bg-amber-100 text-amber-950 border-amber-300'
    };
  }

  // NEUTRO: Tutto il resto (domani, tra 2 giorni, tra 5 giorni, ecc.)
  return {
    theme: 'neutral',
    cardAccent: 'border-slate-200 border-l-4 border-l-blue-600 bg-white',
    pillClass: 'bg-slate-100 text-slate-900 border-slate-300'
  };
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



