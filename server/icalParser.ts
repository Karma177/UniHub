import type { CalendarEvent } from '../src/types/index';

/**
 * Validates that a requested URL does not target localhost or private IP ranges (SSRF mitigation)
 */
export function isSafePublicUrl(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return false;
    }

    // Check private IPv4 patterns
    const ipMatch = hostname.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (ipMatch) {
      const b1 = parseInt(ipMatch[1], 10);
      const b2 = parseInt(ipMatch[2], 10);
      if (b1 === 10) return false;
      if (b1 === 172 && b2 >= 16 && b2 <= 31) return false;
      if (b1 === 192 && b2 === 168) return false;
      if (b1 === 169 && b2 === 254) return false; // link-local
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Robust lightweight parser for iCalendar (RFC 5545) VEVENT blocks
 */
export function parseIcsContent(icsData: string): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const lines = icsData.split(/\r?\n/);
  
  // Unfold multi-line iCal properties (lines starting with space or tab)
  const unfolded: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }

  let insideEvent = false;
  let currentEvent: Partial<CalendarEvent> = {};

  for (const line of unfolded) {
    const trimmed = line.trim();
    if (trimmed === 'BEGIN:VEVENT') {
      insideEvent = true;
      currentEvent = {
        source: 'teams_ics',
        category: 'lezione'
      };
      continue;
    }

    if (trimmed === 'END:VEVENT') {
      insideEvent = false;
      if (currentEvent.title && currentEvent.start) {
        events.push({
          id: currentEvent.id || 'ics-' + Math.random().toString(36).substring(2, 9),
          title: currentEvent.title,
          course: currentEvent.course || 'Microsoft Teams',
          start: currentEvent.start,
          end: currentEvent.end || currentEvent.start,
          location: currentEvent.location || 'Microsoft Teams',
          category: currentEvent.category || 'lezione',
          source: 'teams_ics',
          description: currentEvent.description || 'Sincronizzato da calendario Teams'
        });
      }
      currentEvent = {};
      continue;
    }

    if (!insideEvent) continue;

    const colonIndex = trimmed.indexOf(':');
    if (colonIndex === -1) continue;

    const rawKey = trimmed.slice(0, colonIndex);
    const value = trimmed.slice(colonIndex + 1);
    const key = rawKey.split(';')[0].toUpperCase();

    if (key === 'UID') {
      currentEvent.id = value;
    } else if (key === 'SUMMARY') {
      currentEvent.title = value.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/g, ' ');
      // Infer course if summary has standard brackets or separators
      if (currentEvent.title.includes('-')) {
        const parts = currentEvent.title.split('-');
        currentEvent.course = parts[0].trim();
      }
    } else if (key === 'LOCATION') {
      currentEvent.location = value.replace(/\\,/g, ',').replace(/\\;/g, ';');
    } else if (key === 'DESCRIPTION') {
      currentEvent.description = value.replace(/\\n/g, '\n');
    } else if (key === 'DTSTART') {
      currentEvent.start = parseIcsDate(value);
    } else if (key === 'DTEND') {
      currentEvent.end = parseIcsDate(value);
    }
  }

  return events;
}

function parseIcsDate(val: string): string {
  // Format: 20261125T093000Z or 20261125T093000 or 20261125
  const clean = val.replace(/[^0-9TZ]/g, '');
  if (clean.length >= 8) {
    const year = clean.slice(0, 4);
    const month = clean.slice(4, 6);
    const day = clean.slice(6, 8);
    let hour = '09';
    let min = '00';
    let sec = '00';

    if (clean.includes('T')) {
      const timePart = clean.split('T')[1];
      if (timePart.length >= 4) {
        hour = timePart.slice(0, 2);
        min = timePart.slice(2, 4);
        if (timePart.length >= 6) sec = timePart.slice(4, 6);
      }
    }
    const isoStr = `${year}-${month}-${day}T${hour}:${min}:${sec}Z`;
    return new Date(isoStr).toISOString();
  }
  return new Date().toISOString();
}

/**
 * Returns a realistic sample iCalendar payload for Microsoft Teams courses
 */
export function getSampleTeamsIcs(): string {
  const now = new Date();
  const d1 = new Date(now.getTime() + 1 * 24 * 3600 * 1000);
  const d2 = new Date(now.getTime() + 3 * 24 * 3600 * 1000);

  const formatIcs = (d: Date, hour: number, min: number) => {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    const h = String(hour).padStart(2, '0');
    const mi = String(min).padStart(2, '0');
    return `${y}${m}${day}T${h}${mi}00Z`;
  };

  return `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Microsoft Corporation//Teams Calendar//IT
CALSCALE:GREGORIAN
METHOD:PUBLISH
X-WR-CALNAME:Lezioni Teams - Ingegneria Informatica
BEGIN:VEVENT
UID:teams-event-001@teams.microsoft.com
SUMMARY:Basi di Dati - Esercitazione Query SQL Avanzate
DESCRIPTION:Canale Teams del corso. Portare notebook con PostgreSQL installato.
LOCATION:Microsoft Teams (Canale Generale)
DTSTART:${formatIcs(d1, 9, 0)}
DTEND:${formatIcs(d1, 11, 0)}
STATUS:CONFIRMED
END:VEVENT
BEGIN:VEVENT
UID:teams-event-002@teams.microsoft.com
SUMMARY:Reti Logiche - Revisione Progetto VHDL
DESCRIPTION:Revisione progetti in itinere con il docente.
LOCATION:Aula F3 / Canale Teams
DTSTART:${formatIcs(d2, 14, 30)}
DTEND:${formatIcs(d2, 16, 30)}
STATUS:CONFIRMED
END:VEVENT
END:VCALENDAR`;
}
