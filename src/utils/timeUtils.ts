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

