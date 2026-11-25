import assert from 'node:assert';
import {
  formatEventDateTimeHeader,
  formatTimeRange,
  formatRelativeAcademicTime,
  formatBadgeDate,
  getCalendarSection,
  isWithinCalendarViewWindow
} from '../src/utils/timeUtils';
import { INITIAL_NOTIFICATIONS, INITIAL_CALENDAR_EVENTS } from '../src/data/mockData';
import { CalendarEvent, TodoItem } from '../src/types';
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

// Test 6: Milestone M1 Requirements (R1, R2, R3)
console.log('Test 6: Milestone M1 Requirements (R1, R2, R3)');
{
  const ReactDOMServer = (await import('react-dom/server')).default;
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');
  const fs = await import('node:fs');

  // Reference date: Mon Nov 23 2026 12:00:00
  const refNow = new Date(2026, 10, 23, 12, 0, 0);

  // --- 6a: Requirement R1 (Time Separators) ---
  console.log('  Testing 6a: Requirement R1 (Time Separators)');
  // Unit tests for getCalendarSection
  const todayIso = new Date(2026, 10, 23, 15, 0).toISOString();
  const pastIso = new Date(2026, 10, 20, 10, 0).toISOString();
  const tomorrowIso = new Date(2026, 10, 24, 9, 0).toISOString();
  const within7Iso = new Date(2026, 10, 28, 14, 0).toISOString();
  const thisMonthIso = new Date(2026, 11, 10, 10, 0).toISOString();

  assert.strictEqual(getCalendarSection(todayIso, refNow), 'oggi', 'Today date must map to oggi');
  assert.strictEqual(getCalendarSection(pastIso, refNow), 'oggi', 'Past date must map to oggi');
  assert.strictEqual(getCalendarSection(tomorrowIso, refNow), 'domani', 'Tomorrow date must map to domani');
  assert.strictEqual(getCalendarSection(within7Iso, refNow), 'entro_7gg', 'Date within 7 days must map to entro_7gg');
  assert.strictEqual(getCalendarSection(thisMonthIso, refNow), 'questo_mese', 'Date beyond 7 days must map to questo_mese');
  assert.strictEqual(getCalendarSection(undefined, refNow), 'oggi', 'Undefined date must fallback to oggi');
  assert.strictEqual(getCalendarSection('invalid', refNow), 'oggi', 'Invalid date must fallback to oggi');

  // Verify source code tokens for R1
  const calendarSource = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  assert.ok(calendarSource.includes("'oggi'"), 'Calendar source must contain section key "oggi"');
  assert.ok(calendarSource.includes("'domani'"), 'Calendar source must contain section key "domani"');
  assert.ok(calendarSource.includes("'entro 7gg'"), 'Calendar source must contain section label "entro 7gg"');
  assert.ok(calendarSource.includes("'questo mese'"), 'Calendar source must contain section label "questo mese"');
  assert.ok(calendarSource.includes('Nessun elemento'), 'Calendar source must provide empty section notice');

  // SSR Rendering with partitioned items
  const r1Events: CalendarEvent[] = [
    {
      id: 'e-today',
      title: 'Lezione Algoritmi',
      course: 'Informatica',
      start: todayIso,
      end: new Date(2026, 10, 23, 17, 0).toISOString(),
      category: 'lezione',
      source: 'unihub'
    },
    {
      id: 'e-7gg',
      title: 'Esame Fisica',
      course: 'Fisica',
      start: within7Iso,
      end: new Date(2026, 10, 28, 16, 0).toISOString(),
      category: 'esame',
      source: 'unihub'
    }
  ];

  const r1Todos: TodoItem[] = [
    {
      id: 't-tomorrow',
      text: 'Consegna Relazione',
      course: 'Laboratorio',
      dueDate: tomorrowIso,
      priority: 'alta',
      completed: false,
      createdAt: new Date().toISOString()
    }
  ];

  const r1Html = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: r1Events,
      todos: r1Todos,
      referenceDate: refNow,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );

  // Verify section separators exist in HTML
  assert.ok(r1Html.includes('Oggi'), 'Rendered calendar must contain Oggi section');
  assert.ok(r1Html.includes('Domani'), 'Rendered calendar must contain Domani section');
  assert.ok(r1Html.includes('Entro 7gg'), 'Rendered calendar must contain Entro 7gg section');
  assert.ok(r1Html.includes('Questo mese'), 'Rendered calendar must contain Questo mese section');
  assert.ok(r1Html.includes('Nessun elemento'), 'Empty section (Questo mese) must show "Nessun elemento"');

  // Verify items appear under their partition
  assert.ok(r1Html.includes('Lezione Algoritmi'), 'Event today must be rendered');
  assert.ok(r1Html.includes('Consegna Relazione'), 'Todo tomorrow must be rendered');
  assert.ok(r1Html.includes('Esame Fisica'), 'Event within 7 days must be rendered');
  console.log('    ✓ 6a: Requirement R1 passed.');

  // --- 6b: Requirement R2 (View Switcher Button & 3-day / 30-day Filtering) ---
  console.log('  Testing 6b: Requirement R2 (View Switcher Button & 3-day / 30-day views)');
  // Unit tests for isWithinCalendarViewWindow
  assert.strictEqual(isWithinCalendarViewWindow(todayIso, 'list', refNow), true, 'List view shows today');
  assert.strictEqual(isWithinCalendarViewWindow(within7Iso, 'list', refNow), true, 'List view shows 7gg event');
  assert.strictEqual(isWithinCalendarViewWindow(thisMonthIso, 'list', refNow), true, 'List view shows 30gg+ event');

  // 3-day window: [23 Nov, 25 Nov] (3 calendar days: Day 0, Day 1, Day 2)
  assert.strictEqual(isWithinCalendarViewWindow(todayIso, '3days', refNow), true, '3days view includes today');
  assert.strictEqual(isWithinCalendarViewWindow(tomorrowIso, '3days', refNow), true, '3days view includes tomorrow');
  assert.strictEqual(isWithinCalendarViewWindow(within7Iso, '3days', refNow), false, '3days view excludes 28 Nov (+5 days)');
  assert.strictEqual(isWithinCalendarViewWindow(pastIso, '3days', refNow), false, '3days view excludes past dates');

  // 30-day window: [23 Nov, 22 Dec] (30 calendar days: Day 0..29)
  assert.strictEqual(isWithinCalendarViewWindow(todayIso, '30days', refNow), true, '30days view includes today');
  assert.strictEqual(isWithinCalendarViewWindow(within7Iso, '30days', refNow), true, '30days view includes 28 Nov (+5 days)');
  assert.strictEqual(isWithinCalendarViewWindow(thisMonthIso, '30days', refNow), true, '30days view includes 10 Dec (+17 days)');
  const twoMonthsIso = new Date(2027, 1, 15).toISOString();
  assert.strictEqual(isWithinCalendarViewWindow(twoMonthsIso, '30days', refNow), false, '30days view excludes date beyond 30 days');

  // SSR checks for switcher button and view filtering
  assert.ok(r1Html.includes('Vista lista'), 'Default view switcher button must display "Vista lista"');
  assert.ok(r1Html.includes('aria-label="Cambia vista calendario"'), 'Switcher button must have accessible aria-label');

  // Render 3-day view
  const threeDaysHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: r1Events,
      todos: r1Todos,
      viewMode: '3days',
      referenceDate: refNow,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(threeDaysHtml.includes('Vista 3 giorni'), 'Button must display "Vista 3 giorni"');
  assert.ok(threeDaysHtml.includes('Lezione Algoritmi'), '3-day view must show today event');
  assert.ok(threeDaysHtml.includes('Consegna Relazione'), '3-day view must show tomorrow todo');
  assert.ok(!threeDaysHtml.includes('Esame Fisica'), '3-day view must filter out event on 28 Nov (+5 days)');

  // Render 30-day view
  const thirtyDaysHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: r1Events,
      todos: r1Todos,
      viewMode: '30days',
      referenceDate: refNow,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(thirtyDaysHtml.includes('Vista 30 giorni'), 'Button must display "Vista 30 giorni"');
  assert.ok(thirtyDaysHtml.includes('Lezione Algoritmi'), '30-day view must show today event');
  assert.ok(thirtyDaysHtml.includes('Esame Fisica'), '30-day view must show event on 28 Nov');
  console.log('    ✓ 6b: Requirement R2 passed.');

  // --- 6c: Requirement R3 (Interactive Editing of Events & Todos) ---
  console.log('  Testing 6c: Requirement R3 (Interactive Editing of Events & Todos)');
  // Check edit controls in rendered HTML
  assert.ok(r1Html.includes('aria-label="Modifica evento"'), 'Event cards must feature accessible edit trigger');
  assert.ok(r1Html.includes('aria-label="Modifica attività"'), 'Todo cards must feature accessible edit trigger');

  // Verify UniHubExtensionPanel has update handlers and forwards them
  const panelSource = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  assert.ok(panelSource.includes('handleUpdateEvent'), 'UniHubExtensionPanel must implement handleUpdateEvent');
  assert.ok(panelSource.includes('handleUpdateTodo'), 'UniHubExtensionPanel must implement handleUpdateTodo');
  assert.ok(panelSource.includes('onUpdateEvent={handleUpdateEvent}'), 'Panel must forward onUpdateEvent to calendar');
  assert.ok(panelSource.includes('onUpdateTodo={handleUpdateTodo}'), 'Panel must forward onUpdateTodo to calendar');

  // Verify edit modals in UnifiedCalendarView
  assert.ok(calendarSource.includes('Modifica Evento'), 'Calendar source must contain event edit modal title');
  assert.ok(calendarSource.includes('Modifica Attività'), 'Calendar source must contain todo edit modal title');
  assert.ok(calendarSource.includes('handleSaveEditEvent'), 'Calendar source must handle event edit saving');
  assert.ok(calendarSource.includes('handleSaveEditTodo'), 'Calendar source must handle todo edit saving');
  assert.ok(calendarSource.includes('e.stopPropagation()'), 'Button clicks must prevent propagation to avoid conflict');

  console.log('    ✓ 6c: Requirement R3 passed.');
  console.log('  ✓ Test 6 passed.');
}

// Test 7: Column-based Hour-Axis Calendar Grid Views (3-Day and 30-Day)
console.log('Test 7: Column-based Hour-Axis Calendar Grid Views (3-Day and 30-Day)');
{
  const ReactDOMServer = (await import('react-dom/server')).default;
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');

  // Today reference date: 2026-11-23
  const todayRef = new Date(2026, 10, 23, 10, 0, 0);

  const gridEvents: CalendarEvent[] = [
    {
      id: 'grid-today-1',
      title: 'Lezione Basi di Dati',
      course: 'Informatica 1',
      start: new Date(2026, 10, 23, 12, 30).toISOString(),
      end: new Date(2026, 10, 23, 14, 30).toISOString(),
      location: 'Aula C2',
      category: 'lezione',
      source: 'unihub'
    },
    {
      id: 'grid-tomorrow-1',
      title: 'Ricevimento Prof. Rossi',
      course: 'Analisi Matematica',
      start: new Date(2026, 10, 24, 15, 0).toISOString(),
      end: new Date(2026, 10, 24, 16, 0).toISOString(),
      location: 'Studio 4B',
      category: 'ricevimento',
      source: 'unihub'
    },
    {
      id: 'grid-day20-1',
      title: 'Appello Ingegneria del Software',
      course: 'Ingegneria',
      start: new Date(2026, 11, 10, 9, 0).toISOString(),
      end: new Date(2026, 11, 10, 12, 0).toISOString(),
      location: 'Aula Magna',
      category: 'esame',
      source: 'unihub'
    }
  ];

  const gridTodos: TodoItem[] = [
    {
      id: 'grid-todo-1',
      text: 'Consegna Eserciziario',
      course: 'Informatica 1',
      dueDate: new Date(2026, 10, 23, 18, 0).toISOString(),
      priority: 'alta',
      completed: false,
      createdAt: new Date().toISOString()
    }
  ];

  // 7a: 3-day mode verification
  console.log('  Testing 7a: 3-day column view with hour axis');
  const threeDaysGridHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: gridEvents,
      todos: gridTodos,
      viewMode: '3days',
      referenceDate: todayRef,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );

  // 1. Must render hour axis markings
  assert.ok(threeDaysGridHtml.includes('08:00'), '3-day grid must display 08:00 hour slot');
  assert.ok(threeDaysGridHtml.includes('12:00'), '3-day grid must display 12:00 hour slot');
  assert.ok(threeDaysGridHtml.includes('15:00'), '3-day grid must display 15:00 hour slot');
  assert.ok(threeDaysGridHtml.includes('20:00'), '3-day grid must display 20:00 hour slot');
  assert.ok(threeDaysGridHtml.includes('Ora'), '3-day grid header must feature "Ora" column');

  // 2. Must render 3 day columns with headers: Oggi, Domani, and day 2
  assert.ok(threeDaysGridHtml.includes('Oggi'), '3-day grid must render Day 0 (Oggi) header');
  assert.ok(threeDaysGridHtml.includes('Domani'), '3-day grid must render Day 1 (Domani) header');
  assert.ok(threeDaysGridHtml.includes('mer 25') || threeDaysGridHtml.includes('25 nov'), '3-day grid must render Day 2 header');

  // 3. Events positioned in their day columns
  assert.ok(threeDaysGridHtml.includes('Lezione Basi di Dati'), '3-day grid must render today event');
  assert.ok(threeDaysGridHtml.includes('Ricevimento Prof. Rossi'), '3-day grid must render tomorrow event');
  assert.ok(threeDaysGridHtml.includes('Consegna Eserciziario'), '3-day grid must render today todo');
  assert.ok(!threeDaysGridHtml.includes('Appello Ingegneria del Software'), '3-day grid must exclude event outside 3 days');

  // 4. Accessibility and click to edit controls in 3-day grid
  assert.ok(threeDaysGridHtml.includes('aria-label="Modifica evento"'), '3-day grid events must feature accessible edit button');
  assert.ok(threeDaysGridHtml.includes('aria-label="Modifica attività"'), '3-day grid todos must feature accessible edit button');
  assert.ok(threeDaysGridHtml.includes('role="button"'), '3-day grid items must feature role="button"');
  console.log('    ✓ 7a: 3-day column view passed.');

  // 7b: 30-day mode verification
  console.log('  Testing 7b: 30-day column view with day columns and hour axis');
  const thirtyDaysGridHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: gridEvents,
      todos: gridTodos,
      viewMode: '30days',
      referenceDate: todayRef,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );

  // 1. Must render hour axis markings and day columns
  assert.ok(thirtyDaysGridHtml.includes('08:00'), '30-day grid must display 08:00 hour slot');
  assert.ok(thirtyDaysGridHtml.includes('12:00'), '30-day grid must display 12:00 hour slot');
  assert.ok(thirtyDaysGridHtml.includes('Oggi'), '30-day grid must display Oggi header');
  assert.ok(thirtyDaysGridHtml.includes('Domani'), '30-day grid must display Domani header');

  // 2. Day 17 event (10 Dec) must appear in 30-day view
  assert.ok(thirtyDaysGridHtml.includes('Appello Ingegneria del Software'), '30-day grid must render 10 Dec event');
  assert.ok(thirtyDaysGridHtml.includes('Lezione Basi di Dati'), '30-day grid must render today event');

  // 3. Accessibility controls
  assert.ok(thirtyDaysGridHtml.includes('aria-label="Modifica evento"'), '30-day grid events must feature accessible edit button');
  assert.ok(thirtyDaysGridHtml.includes('aria-label="Modifica attività"'), '30-day grid todos must feature accessible edit button');
  console.log('    ✓ 7b: 30-day column view passed.');

  // 7c: Window boundary precision and malformed date handling
  console.log('  Testing 7c: Window boundary precision and malformed date handling');
  // 1. 3-day mode window boundaries: Day 0, Day 1, Day 2 included; Day 3 excluded
  const day0Iso = new Date(2026, 10, 23, 10, 0).toISOString();
  const day1Iso = new Date(2026, 10, 24, 14, 0).toISOString();
  const day2Iso = new Date(2026, 10, 25, 23, 59).toISOString();
  const day3Iso = new Date(2026, 10, 26, 0, 1).toISOString();

  assert.strictEqual(isWithinCalendarViewWindow(day0Iso, '3days', todayRef), true, '3-day mode includes Day 0 (today)');
  assert.strictEqual(isWithinCalendarViewWindow(day1Iso, '3days', todayRef), true, '3-day mode includes Day 1 (tomorrow)');
  assert.strictEqual(isWithinCalendarViewWindow(day2Iso, '3days', todayRef), true, '3-day mode includes Day 2');
  assert.strictEqual(isWithinCalendarViewWindow(day3Iso, '3days', todayRef), false, '3-day mode excludes Day 3');

  // Verify that an event on Day 3 is neither counted in the header nor rendered in the grid
  const day3GhostEvent: CalendarEvent = {
    id: 'ghost-day-3',
    title: 'Evento Giorno 3 Fuori Finestra',
    course: 'Fisica',
    start: day3Iso,
    end: new Date(2026, 10, 26, 2, 0).toISOString(),
    category: 'lezione',
    source: 'unihub'
  };

  const threeDaysBoundaryHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: [day3GhostEvent],
      todos: [],
      viewMode: '3days',
      referenceDate: todayRef,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(!threeDaysBoundaryHtml.includes('Evento Giorno 3 Fuori Finestra'), '3-day grid must not render Day 3 event');
  assert.ok(threeDaysBoundaryHtml.includes('Calendario Accademico (<!-- -->0<!-- -->)') || threeDaysBoundaryHtml.includes('Calendario Accademico (0)'), 'Header count must be 0 for Day 3 event');

  // 2. 30-day mode window boundaries: Day 0..29 included; Day 30 excluded
  for (let i = 0; i < 30; i++) {
    const dayIso = new Date(2026, 10, 23 + i, 12, 0).toISOString();
    assert.strictEqual(isWithinCalendarViewWindow(dayIso, '30days', todayRef), true, `30-day mode includes Day ${i}`);
  }
  const day30Iso = new Date(2026, 10, 23 + 30, 0, 1).toISOString(); // 31st calendar day
  assert.strictEqual(isWithinCalendarViewWindow(day30Iso, '30days', todayRef), false, '30-day mode excludes Day 30');

  const day30GhostEvent: CalendarEvent = {
    id: 'ghost-day-30',
    title: 'Evento Giorno 30 Fuori Finestra',
    course: 'Fisica',
    start: day30Iso,
    end: new Date(2026, 10, 23 + 30, 2, 0).toISOString(),
    category: 'lezione',
    source: 'unihub'
  };

  const thirtyDaysBoundaryHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: [day30GhostEvent],
      todos: [],
      viewMode: '30days',
      referenceDate: todayRef,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(!thirtyDaysBoundaryHtml.includes('Evento Giorno 30 Fuori Finestra'), '30-day grid must not render Day 30 event');
  assert.ok(thirtyDaysBoundaryHtml.includes('Calendario Accademico (<!-- -->0<!-- -->)') || thirtyDaysBoundaryHtml.includes('Calendario Accademico (0)'), 'Header count must be 0 for Day 30 event');

  // 3. Malformed todo date strings render in "Tutto il giorno"
  const malformedTodo: TodoItem = {
    id: 'malformed-todo-1',
    text: 'Compilare Piano di Studi',
    course: 'Segreteria',
    dueDate: 'non-un-iso-valido',
    priority: 'alta',
    completed: false,
    createdAt: new Date().toISOString()
  };

  const malformedTodoHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: [],
      todos: [malformedTodo],
      viewMode: '3days',
      referenceDate: todayRef,
      onAddEvent: () => {},
      onDeleteEvent: () => {},
      onUpdateTodo: () => {}
    })
  );

  assert.ok(malformedTodoHtml.includes('Tutto il giorno'), 'Grid must display "Tutto il giorno" row for malformed dueDate todo');
  assert.ok(malformedTodoHtml.includes('Compilare Piano di Studi'), 'Grid must render malformed dueDate todo');
  assert.ok(malformedTodoHtml.includes('aria-label="Modifica attività"'), 'Malformed todo must feature accessible edit button');
  console.log('    ✓ 7c: Window boundary precision and malformed date handling passed.');

  console.log('  ✓ Test 7 passed.');
}

console.log('\n--- ALL VERIFICATION TESTS PASSED SUCCESSFULLY! ---');
