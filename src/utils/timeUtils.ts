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



