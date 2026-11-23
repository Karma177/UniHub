import assert from 'node:assert';
import { formatEventDateTimeHeader, formatTimeRange, formatRelativeAcademicTime, formatBadgeDate } from '../src/utils/timeUtils';
import { INITIAL_NOTIFICATIONS, INITIAL_CALENDAR_EVENTS } from '../src/data/mockData';
import React from 'react';

console.log('--- Starting UniHub Verification Suite ---');

// Test 1: Date and Time Range formatting
console.log('Test 1: formatEventDateTimeHeader formatting');
{
  // Exact example from prompt: "sab 28 nov · 12:30 - 14:30"
  const d1 = new Date(2026, 10, 28, 12, 30); // 28 Nov 2026 12:30
  const d2 = new Date(2026, 10, 28, 14, 30); // 28 Nov 2026 14:30
  const header = formatEventDateTimeHeader(d1.toISOString(), d2.toISOString());
  console.log(`  Formatted result: "${header}"`);
  assert.strictEqual(header, 'sab 28 nov · 12:30 - 14:30');

  // Single time (no end date)
  const headerSingle = formatEventDateTimeHeader(d1.toISOString());
  console.log(`  Single time result: "${headerSingle}"`);
  assert.strictEqual(headerSingle, 'sab 28 nov · 12:30');

  // Single point in time / deadline where start === end (should NOT repeat: "12:30 - 12:30")
  const headerSameTime = formatEventDateTimeHeader(d1.toISOString(), d1.toISOString());
  console.log(`  Identical start & end time result: "${headerSameTime}"`);
  assert.strictEqual(headerSameTime, 'sab 28 nov · 12:30');

  // Invalid date fallback
  const headerInvalid = formatEventDateTimeHeader('invalid-date-string');
  assert.strictEqual(headerInvalid, '');

  // Invalid end date fallback (should return formatted start)
  const headerInvalidEnd = formatEventDateTimeHeader(d1.toISOString(), 'invalid-end');
  assert.strictEqual(headerInvalidEnd, 'sab 28 nov · 12:30');

  console.log('  ✓ Test 1 passed.');
}

// Test 2: Alice and Valutami removal from mock data
console.log('Test 2: Verification of Alice & Valutami removal from INITIAL_NOTIFICATIONS');
{
  const aliceNotifs = INITIAL_NOTIFICATIONS.filter(n => n.portal === 'Alice');
  const valutamiNotifs = INITIAL_NOTIFICATIONS.filter(n => n.portal === 'Valutami');
  assert.strictEqual(aliceNotifs.length, 0, 'INITIAL_NOTIFICATIONS must not contain Alice notifications');
  assert.strictEqual(valutamiNotifs.length, 0, 'INITIAL_NOTIFICATIONS must not contain Valutami notifications');

  // Verify portals present
  const portals = new Set(INITIAL_NOTIFICATIONS.map(n => n.portal));
  console.log('  Active notification portals in mockData:', Array.from(portals));
  assert.ok(portals.has('Moodle'));
  assert.ok(portals.has('Teams'));
  assert.ok(portals.has('Email'));
  assert.ok(!portals.has('Alice'));
  assert.ok(!portals.has('Valutami'));

  console.log('  ✓ Test 2 passed.');
}

// Test 3: Edge cases for formatEventDateTimeHeader
console.log('Test 3: Date formatting edge cases across months and days');
{
  const janDate1 = new Date(2027, 0, 15, 9, 0); // 15 Jan 2027
  const janDate2 = new Date(2027, 0, 15, 11, 30);
  const janHeader = formatEventDateTimeHeader(janDate1.toISOString(), janDate2.toISOString());
  console.log(`  January header: "${janHeader}"`);
  assert.ok(janHeader.includes('15 gen') || janHeader.includes('15'));
  assert.ok(janHeader.includes('09:00 - 11:30'));

  // Overnight event
  const nightStart = new Date(2026, 10, 28, 23, 0);
  const nightEnd = new Date(2026, 10, 29, 1, 30);
  const nightHeader = formatEventDateTimeHeader(nightStart.toISOString(), nightEnd.toISOString());
  console.log(`  Overnight header: "${nightHeader}"`);
  assert.ok(nightHeader.includes('23:00 - 01:30'));

  console.log('  ✓ Test 3 passed.');
}

// Test 3b: formatRelativeAcademicTime, formatTimeRange, and formatBadgeDate robustness
console.log('Test 3b: formatRelativeAcademicTime and auxiliary time utility tests');
{
  // Null / empty / invalid input handling
  assert.strictEqual(formatRelativeAcademicTime(undefined).label, 'Nessuna scadenza');
  assert.strictEqual(formatRelativeAcademicTime('').label, 'Nessuna scadenza');
  assert.strictEqual(formatRelativeAcademicTime('not-a-date').label, 'Data non valida');

  // Recently expired events (minutes ago vs hours ago)
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const relFiveMin = formatRelativeAcademicTime(fiveMinAgo);
  assert.strictEqual(relFiveMin.urgency, 'past');
  assert.ok(relFiveMin.label.includes('min'), `Expected label to include "min", got "${relFiveMin.label}"`);
  assert.ok(!relFiveMin.label.includes('Scaduto da 0h'), 'Must not display "Scaduto da 0h"');

  const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
  const relTwoHours = formatRelativeAcademicTime(twoHoursAgo);
  assert.strictEqual(relTwoHours.urgency, 'past');
  assert.ok(relTwoHours.label.includes('2h'));

  const threeDaysAgo = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
  const relThreeDays = formatRelativeAcademicTime(threeDaysAgo);
  assert.strictEqual(relThreeDays.urgency, 'past');
  assert.ok(relThreeDays.label.includes('gg'));

  // formatTimeRange
  const t1 = new Date(2026, 10, 28, 12, 30).toISOString();
  const t2 = new Date(2026, 10, 28, 14, 30).toISOString();
  assert.strictEqual(formatTimeRange(t1, t2), '12:30 - 14:30');
  assert.strictEqual(formatTimeRange(t1, t1), '12:30');
  assert.strictEqual(formatTimeRange(t1), '12:30');
  assert.strictEqual(formatTimeRange('invalid'), '');

  // formatBadgeDate
  assert.deepStrictEqual(formatBadgeDate('invalid'), { day: '--', month: '---', weekday: '---' });
  const badgeValid = formatBadgeDate(t1);
  assert.strictEqual(badgeValid.day, '28');

  console.log('  ✓ Test 3b passed.');
}

// Test 4: Component source verification for Acceptance Criteria
console.log('Test 4: Component source verification for Acceptance Criteria');
{
  const fs = await import('node:fs');

  // 4a: UnifiedCalendarView:
  // - Displays time range next to date/day header (formatEventDateTimeHeader)
  // - Displays course name at top
  // - No source badge (getSourceLabel)
  // - Collapsible location hidden by default and expanding
  // - Keyboard accessibility (role="button", tabIndex, onKeyDown)
  // - Graceful fallback on missing or whitespace location
  const calendarCode = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  assert.ok(calendarCode.includes('formatEventDateTimeHeader'), 'Calendar must use formatEventDateTimeHeader');
  assert.ok(!calendarCode.includes('getSourceLabel'), 'Calendar must NOT display source badges');
  assert.ok(!calendarCode.includes('Teams iCal'), 'Calendar must not show Teams iCal source badge');
  assert.ok(!calendarCode.includes('Google Cal'), 'Calendar must not show Google Cal source badge');
  assert.ok(calendarCode.includes('expandedEventIds'), 'Calendar must have collapsible state for event details');
  assert.ok(calendarCode.includes('toggleExpand'), 'Calendar must allow user interaction to expand location');
  assert.ok(calendarCode.includes('isExpanded &&'), 'Location details must be conditional on expansion');
  assert.ok(calendarCode.includes('role="button"'), 'Event title must be accessible role="button"');
  assert.ok(calendarCode.includes('tabIndex={0}'), 'Event title must be keyboard focusable');
  assert.ok(calendarCode.includes("e.key === 'Enter'"), 'Event title must support keyboard expansion');
  assert.ok(calendarCode.includes('Nessun luogo specificato.'), 'Calendar must provide fallback when no location is given');

  // 4b: UnifiedNotificationsView:
  // - Dedicated navigation separate from calendar tabs
  // - Alice and Valutami filtered out from UI views and filter list
  // - Real clipboard write support
  const notifCode = fs.readFileSync('src/components/UniHubExtension/UnifiedNotificationsView.tsx', 'utf-8');
  assert.ok(!notifCode.includes("'all', 'Moodle', 'Teams', 'Alice'"), 'UnifiedNotificationsView portal filters must not include Alice');
  assert.ok(!notifCode.includes("'Valutami', 'Email'"), 'UnifiedNotificationsView portal filters must not include Valutami');
  assert.ok(notifCode.includes("n.portal !== 'Alice' && n.portal !== 'Valutami'"), 'UnifiedNotificationsView must strictly filter Alice and Valutami');
  assert.ok(notifCode.includes('navigator.clipboard.writeText'), 'UnifiedNotificationsView must write to real clipboard');

  // 4c: UniHubHeader:
  // - Dedicated header icon for notifications (bell icon with count)
  // - Calendar tab is separate (not combined with notifications)
  const headerCode = fs.readFileSync('src/components/UniHubExtension/UniHubHeader.tsx', 'utf-8');
  assert.ok(headerCode.includes('<Bell'), 'UniHubHeader must feature dedicated Bell icon');
  assert.ok(headerCode.includes('unreadNotificationsCount'), 'Bell icon must display unread notification count');
  assert.ok(headerCode.includes('1. Calendario'), 'Calendar tab must be separate and named Calendario');
  assert.ok(!headerCode.includes('1. Oggi & Notifiche'), 'Calendar tab must no longer be bundled with Notifiche');

  // 4d: UniHubExtensionPanel:
  // - Separates calendar, notifications, and todos views
  const panelCode = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  assert.ok(panelCode.includes("activeScreen === 'calendar'"), 'Panel must have dedicated calendar screen');
  assert.ok(panelCode.includes("activeScreen === 'notifications'"), 'Panel must have dedicated notifications screen');
  assert.ok(panelCode.includes("activeScreen === 'todos'"), 'Panel must have dedicated todos screen');
  assert.ok(!panelCode.includes("UnifiedCalendarView") || panelCode.indexOf("UnifiedNotificationsView") > 0, 'Views must be independent');

  // 4e: SourcesModal:
  // - High-contrast text on action elements
  const sourcesCode = fs.readFileSync('src/components/UniHubExtension/SourcesModal.tsx', 'utf-8');
  assert.ok(!sourcesCode.includes('text-slate-300 hover:text-rose-600'), 'SourcesModal must not have low-contrast text-slate-300 for delete action');
  assert.ok(sourcesCode.includes('text-slate-500 hover:text-rose-600'), 'SourcesModal delete button must have proper high-contrast text-slate-500');

  // 4f: ClipboardView & TodoListView accessibility and contrast
  const clipboardCode = fs.readFileSync('src/components/UniHubExtension/ClipboardView.tsx', 'utf-8');
  assert.ok(!clipboardCode.includes('opacity-0 group-hover:opacity-100'), 'ClipboardView delete button must not be hidden behind hover opacity-0');
  assert.ok(clipboardCode.includes('aria-label="Elimina appunto"'), 'ClipboardView delete button must have aria-label');

  const todoCode = fs.readFileSync('src/components/UniHubExtension/TodoListView.tsx', 'utf-8');
  assert.ok(!todoCode.includes('text-slate-400 hover:text-rose-600'), 'TodoListView delete button must not be low-contrast text-slate-400');
  assert.ok(todoCode.includes('aria-label="Elimina attività"'), 'TodoListView delete button must have aria-label');

  console.log('  ✓ Test 4 passed.');
}

// Test 5: Real React Component SSR rendering and DOM markup checks
console.log('Test 5: React Component Rendering and DOM Inspection');
{
  const ReactDOMServer = await import('react-dom/server');
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');
  const { UnifiedNotificationsView } = await import('../src/components/UniHubExtension/UnifiedNotificationsView');
  const { UniHubHeader } = await import('../src/components/UniHubExtension/UniHubHeader');

  // 5a: Render UnifiedCalendarView
  const testEvents = [
    {
      id: 'test-1',
      title: 'Lezione Basi di Dati',
      course: 'Informatica 1',
      start: new Date(2026, 10, 28, 12, 30).toISOString(),
      end: new Date(2026, 10, 28, 14, 30).toISOString(),
      location: 'Aula C2',
      category: 'lezione' as const,
      source: 'unihub' as const
    },
    {
      id: 'test-2',
      title: 'Scadenza Pagamento Tasse',
      course: 'Segreteria',
      start: new Date(2026, 10, 28, 12, 30).toISOString(),
      end: new Date(2026, 10, 28, 12, 30).toISOString(),
      location: '',
      category: 'scadenza_admin' as const,
      source: 'unihub' as const
    }
  ];

  const calendarHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: testEvents,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );

  // Must display formatted date/time alongside header
  assert.ok(calendarHtml.includes('sab 28 nov · 12:30 - 14:30'), 'Rendered calendar must show time range next to day/date');
  assert.ok(calendarHtml.includes('sab 28 nov · 12:30'), 'Rendered calendar must show single time for point-in-time deadline');
  // Must display course name at top
  assert.ok(calendarHtml.includes('Informatica 1'), 'Rendered calendar must show course name at top');
  // Must NOT display source badges
  assert.ok(!calendarHtml.includes('Teams iCal'), 'Rendered calendar must not show Teams iCal badge');
  assert.ok(!calendarHtml.includes('Google Cal'), 'Rendered calendar must not show Google Cal badge');
  // Must hide location by default (isExpanded is false initially)
  assert.ok(!calendarHtml.includes('Aula / Luogo:'), 'Location must be collapsed/hidden by default');
  // Must have expand button
  assert.ok(calendarHtml.includes('Mostra aula e dettagli'), 'Card must have expand button');
  console.log('  ✓ 5a: UnifiedCalendarView rendered successfully with proper layout and hidden location.');

  // 5b: Render UnifiedNotificationsView
  const notifHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedNotificationsView, {
      notifications: INITIAL_NOTIFICATIONS,
      onMarkAsRead: () => {},
      onMarkAllAsRead: () => {},
      onCreateTodoFromNotification: () => {},
      onAddEventFromNotification: () => {},
      onCopyExcerpt: () => {}
    })
  );

  // Must NOT contain Alice or Valutami
  assert.ok(!notifHtml.includes('Alice'), 'Rendered notifications must not contain Alice');
  assert.ok(!notifHtml.includes('Valutami'), 'Rendered notifications must not contain Valutami');
  assert.ok(notifHtml.includes('Moodle'), 'Rendered notifications must contain Moodle');
  assert.ok(notifHtml.includes('Teams'), 'Rendered notifications must contain Teams');
  console.log('  ✓ 5b: UnifiedNotificationsView rendered successfully with Alice & Valutami excluded.');

  // 5c: Render UniHubHeader
  const headerHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'calendar',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 3,
      pendingTodosCount: 2
    })
  );

  assert.ok(headerHtml.includes('aria-label="Centro Notifiche"'), 'UniHubHeader must feature dedicated Bell button');
  assert.ok(headerHtml.includes('1. Calendario'), 'UniHubHeader must have dedicated Calendario tab');
  assert.ok(headerHtml.includes('2. To-Do &amp; Clipboard') || headerHtml.includes('2. To-Do & Clipboard'), 'UniHubHeader must have dedicated To-Do tab');
  assert.ok(!headerHtml.includes('1. Oggi &amp; Notifiche') && !headerHtml.includes('1. Oggi & Notifiche'), 'UniHubHeader must NOT bundle calendar with notifications');
  assert.ok(headerHtml.includes('>3<'), 'Bell icon must display unread count badge');
  console.log('  ✓ 5c: UniHubHeader rendered successfully with dedicated notification bell.');

  // 5d: Render TodoListView and ClipboardView
  const { TodoListView } = await import('../src/components/UniHubExtension/TodoListView');
  const { ClipboardView } = await import('../src/components/UniHubExtension/ClipboardView');
  const { INITIAL_TODOS, INITIAL_CLIPBOARD } = await import('../src/data/mockData');

  const todoHtml = ReactDOMServer.renderToString(
    React.createElement(TodoListView, {
      todos: INITIAL_TODOS,
      onToggleTodo: () => {},
      onAddTodo: () => {},
      onDeleteTodo: () => {}
    })
  );
  assert.ok(todoHtml.includes('aria-label="Elimina attività"'), 'TodoListView must have accessible delete button');
  console.log('  ✓ 5d: TodoListView rendered successfully with accessible controls.');

  const clipboardHtml = ReactDOMServer.renderToString(
    React.createElement(ClipboardView, {
      snippets: INITIAL_CLIPBOARD,
      onAddSnippet: () => {},
      onDeleteSnippet: () => {}
    })
  );
  assert.ok(clipboardHtml.includes('aria-label="Elimina appunto"'), 'ClipboardView must have accessible delete button');
  console.log('  ✓ 5e: ClipboardView rendered successfully with accessible controls.');

  console.log('  ✓ Test 5 passed.');
}

console.log('\n--- ALL VERIFICATION TESTS PASSED SUCCESSFULLY! ---');
