import { CalendarViewMode, CalendarSectionKey } from '../types';

/**
 * Formats relative time specifically designed for students with ADHD / Time Blindness.
 * Displays explicit human-readable time distance instead of confusing dates.
 */
export function formatRelativeAcademicTime(isoDateStr?: string): { label: string; urgency: 'critical' | 'warning' | 'normal' | 'past' } {
  if (!isoDateStr) return { label: 'Nessuna scadenza', urgency: 'normal' };

  const target = new Date(isoDateStr).getTime();
  if (isNaN(target)) return { label: 'Data non valida', urgency: 'normal' };

  const now = Date.now();
  const diffMs = target - now;
  const diffMinutes = Math.round(diffMs / (60 * 1000));
  const diffHours = Math.round(diffMs / (3600 * 1000));
  const diffDays = Math.round(diffMs / (24 * 3600 * 1000));

  const targetDate = new Date(isoDateStr);
  const timeFormatted = targetDate.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

  if (diffMs < 0) {
    if (Math.abs(diffMinutes) < 60) {
      const mins = Math.max(1, Math.abs(diffMinutes));
      return { label: `Scaduto da ${mins} min`, urgency: 'past' };
    }
    if (Math.abs(diffHours) < 24) {
      return { label: `Scaduto da ${Math.abs(diffHours)}h`, urgency: 'past' };
    }
    return { label: `Scaduto da ${Math.abs(diffDays)} gg`, urgency: 'past' };
  }

  // Today
  const isToday = new Date().toDateString() === targetDate.toDateString();
  if (isToday) {
    if (diffMinutes < 60) {
      return { label: `Tra ${diffMinutes} min (${timeFormatted})`, urgency: 'critical' };
    }
    return { label: `Oggi · ${timeFormatted} (tra ${diffHours}h)`, urgency: 'critical' };
  }

  // Tomorrow
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow = tomorrow.toDateString() === targetDate.toDateString();
  if (isTomorrow) {
    return { label: `Domani · ${timeFormatted}`, urgency: 'warning' };
  }

  if (diffDays <= 3) {
    return { label: `Tra ${diffDays} giorni (${timeFormatted})`, urgency: 'warning' };
  }

  const dayOfWeek = targetDate.toLocaleDateString('it-IT', { weekday: 'short' });
  const dayMonth = targetDate.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  return { label: `${dayOfWeek} ${dayMonth} · ${timeFormatted}`, urgency: 'normal' };
}

export function formatTimeRange(startIso: string, endIso?: string): string {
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

export function formatEventDateTimeHeader(startIso: string, endIso?: string): string {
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
 * Categorizes an ISO date string into one of four academic calendar sections:
 * 'oggi', 'domani', 'entro_7gg', or 'questo_mese'.
 */
export function getCalendarSection(dateIso?: string, now: Date = new Date()): CalendarSectionKey {
  if (!dateIso) return 'oggi';
  const target = new Date(dateIso);
  if (isNaN(target.getTime())) return 'oggi';

  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const tomorrowEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59, 999);
  const sevenDaysEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 23, 59, 59, 999);

  if (target.getTime() <= todayEnd.getTime()) return 'oggi';
  if (target.getTime() <= tomorrowEnd.getTime()) return 'domani';
  if (target.getTime() <= sevenDaysEnd.getTime()) return 'entro_7gg';
  return 'questo_mese';
}

/**
 * Checks whether an item's date falls within the active calendar view window:
 * - 'list': all items
 * - '3days': 3 calendar days [today (Day 0) .. today + 2 days (Day 2)]
 * - '30days': 30 calendar days [today (Day 0) .. today + 29 days (Day 29)]
 */
export function isWithinCalendarViewWindow(dateIso?: string, viewMode: CalendarViewMode = 'list', now: Date = new Date()): boolean {
  if (viewMode === 'list') return true;
  if (!dateIso) return true;
  const target = new Date(dateIso).getTime();
  if (isNaN(target)) return true;

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
  const windowDays = viewMode === '3days' ? 2 : 29;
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



