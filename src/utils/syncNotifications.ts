import { CalendarEvent, UnifiedNotification } from '../types';
import { getLinkedGoogleEventId } from './googleCalendar';
import { formatEventDateTimeHeader } from './timeUtils';

export interface SyncReconcileResult {
  nextEvents: CalendarEvent[];
  newNotifications: UnifiedNotification[];
  addedCount: number;
  updatedCount: number;
}

const EXCLUDED_PORTALS = new Set(['Alice', 'Valutami', 'Moodle']);

function normIso(val?: string | null): string {
  if (!val) return '';
  const dt = new Date(val);
  if (isNaN(dt.getTime())) return String(val).trim();
  return dt.toISOString();
}

export function filterAllowedNotifications(list: UnifiedNotification[]): UnifiedNotification[] {
  return list.filter((n) => n && !EXCLUDED_PORTALS.has(n.portal));
}

export function mergeNotifications(
  prev: UnifiedNotification[],
  incoming: UnifiedNotification[]
): UnifiedNotification[] {
  const cleanPrev = filterAllowedNotifications(prev);
  const cleanIncoming = filterAllowedNotifications(incoming);
  if (cleanIncoming.length === 0) return cleanPrev;

  const existingSignatures = new Set(
    cleanPrev.map((n) => `${n.portal}|${n.title.trim()}|${n.excerpt.trim()}`)
  );
  const existingIds = new Set(cleanPrev.map((n) => n.id));

  const uniqueIncoming: UnifiedNotification[] = [];
  for (const item of cleanIncoming) {
    const sig = `${item.portal}|${item.title.trim()}|${item.excerpt.trim()}`;
    if (existingIds.has(item.id) || existingSignatures.has(sig)) continue;
    existingIds.add(item.id);
    existingSignatures.add(sig);
    uniqueIncoming.push(item);
  }

  return [...uniqueIncoming, ...cleanPrev].slice(0, 60);
}

function describeEventChanges(prev: CalendarEvent, next: CalendarEvent): string[] {
  const changes: string[] = [];
  if (normIso(prev.start) !== normIso(next.start) || normIso(prev.end) !== normIso(next.end)) {
    const formatted = formatEventDateTimeHeader(next.start, next.end);
    changes.push(formatted ? `Nuovo orario: ${formatted}` : 'Orario modificato');
  }
  if ((prev.location || '').trim() !== (next.location || '').trim()) {
    changes.push(next.location ? `Nuovo luogo: ${next.location}` : 'Luogo rimosso');
  }
  if ((prev.title || '').trim() !== (next.title || '').trim()) {
    changes.push(`Titolo precedente: ${prev.title}`);
  }
  if ((prev.description || '').trim() !== (next.description || '').trim()) {
    changes.push('Dettagli aggiornati');
  }
  return changes;
}

/**
 * Confronta gli eventi appena scaricati da Teams (.ics) o Google Calendar con quelli già salvati:
 * - Aggiorna gli eventi esistenti modificati e aggiunge i nuovi in `nextEvents`.
 * - Genera notifiche per nuovi eventi e modifiche rilevate.
 */
export function reconcileSyncedEvents(params: {
  prevEvents: CalendarEvent[];
  incomingEvents: CalendarEvent[];
  portal: 'Teams' | 'Google';
  sourceFilter: 'teams_ics' | 'google';
  feedName?: string;
  now?: Date;
}): SyncReconcileResult {
  const { prevEvents, incomingEvents, portal, sourceFilter, feedName, now = new Date() } = params;
  const nowIso = now.toISOString();

  const existingById = new Map<string, CalendarEvent>();
  const existingByGoogleId = new Map<string, CalendarEvent>();
  for (const ev of prevEvents) {
    existingById.set(ev.id, ev);
    const linkedGoogleId = getLinkedGoogleEventId(ev);
    if (linkedGoogleId && (!existingByGoogleId.has(linkedGoogleId) || ev.source !== 'google')) {
      existingByGoogleId.set(linkedGoogleId, ev);
    }
  }
  const prevSourceCount = prevEvents.filter(
    (e) => e.source === sourceFilter || (sourceFilter === 'google' && Boolean(getLinkedGoogleEventId(e)))
  ).length;

  const addedEvents: CalendarEvent[] = [];
  const updatedEntries: Array<{ event: CalendarEvent; changes: string[] }> = [];
  const updatedById = new Map<string, CalendarEvent>();
  const resolvedIncoming: CalendarEvent[] = [];
  const seenResolvedIds = new Set<string>();

  for (const rawInc of incomingEvents) {
    const incGoogleId = getLinkedGoogleEventId(rawInc);
    const prev = existingById.get(rawInc.id) || (incGoogleId ? existingByGoogleId.get(incGoogleId) : undefined);

    const inc: CalendarEvent = prev && prev.source !== 'google' && sourceFilter === 'google'
      ? {
          ...prev,
          title: rawInc.title,
          start: rawInc.start,
          end: rawInc.end,
          location: rawInc.location || prev.location || '',
          description: rawInc.description !== undefined ? rawInc.description : prev.description,
          googleEventId: incGoogleId || prev.googleEventId,
          syncToGoogle: true
        }
      : {
          ...rawInc,
          googleEventId: incGoogleId || rawInc.googleEventId,
          syncToGoogle: sourceFilter === 'google' ? true : rawInc.syncToGoogle,
          source: rawInc.source || sourceFilter
        };

    if (!seenResolvedIds.has(inc.id)) {
      seenResolvedIds.add(inc.id);
      resolvedIncoming.push(inc);
    }

    if (!prev) {
      addedEvents.push(inc);
      updatedById.set(inc.id, inc);
    } else {
      const changes = describeEventChanges(prev, inc);
      if (changes.length > 0) {
        updatedEntries.push({ event: inc, changes });
      }
      updatedById.set(inc.id, inc);
    }
  }

  let nextEvents: CalendarEvent[];
  if (sourceFilter === 'google') {
    const nonGoogle = prevEvents.filter((e) => e.source !== 'google' && !seenResolvedIds.has(e.id));
    nextEvents = [...resolvedIncoming, ...nonGoogle];
  } else {
    const mergedExisting = prevEvents.map((ev) => updatedById.get(ev.id) || ev);
    nextEvents = [...addedEvents, ...mergedExisting];
  }

  const newNotifications: UnifiedNotification[] = [];

  // Notifiche per eventi nuovi (se è la prima importazione massiva di molti eventi, evita di generare decine di card)
  const shouldSummarizeBulkInitial = prevSourceCount === 0 && addedEvents.length > 5;
  const addedToNotify = shouldSummarizeBulkInitial ? addedEvents.slice(0, 3) : addedEvents;

  for (const ev of addedToNotify) {
    const when = formatEventDateTimeHeader(ev.start, ev.end);
    const details = [when, ev.location].filter(Boolean).join(' · ') || 'Aggiunto al calendario';
    newNotifications.push({
      id: `sync-new-${portal.toLowerCase()}-${ev.id}-${now.getTime()}`,
      portal,
      title: `Nuovo evento ${portal}: ${ev.title}`,
      excerpt: details,
      timestamp: nowIso,
      isRead: false,
      course: ev.course || feedName
    });
  }

  if (shouldSummarizeBulkInitial) {
    newNotifications.unshift({
      id: `sync-bulk-${portal.toLowerCase()}-${now.getTime()}`,
      portal,
      title: `Sincronizzati ${addedEvents.length} eventi da ${feedName || portal}`,
      excerpt: `Importazione iniziale completata da ${feedName || portal}. I prossimi nuovi eventi o modifiche appariranno qui.`,
      timestamp: nowIso,
      isRead: false,
      course: feedName || portal
    });
  }

  // Notifiche per eventi esistenti modificati (orario, luogo, titolo o dettagli)
  for (const { event: ev, changes } of updatedEntries) {
    newNotifications.push({
      id: `sync-mod-${portal.toLowerCase()}-${ev.id}-${now.getTime()}`,
      portal,
      title: `Evento ${portal} modificato: ${ev.title}`,
      excerpt: changes.join(' · '),
      timestamp: nowIso,
      isRead: false,
      course: ev.course || feedName
    });
  }

  return {
    nextEvents,
    newNotifications,
    addedCount: addedEvents.length,
    updatedCount: updatedEntries.length
  };
}
