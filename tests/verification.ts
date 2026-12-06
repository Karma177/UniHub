import assert from 'node:assert';
import fs from 'node:fs';
import {
  formatEventDateTimeHeader,
  formatTimeRange,
  formatRelativeAcademicTime,
  formatBadgeDate,
  isWithinCalendarViewWindow,
  getCalendarDayColumns,
  isSameDay,
  getHourSlots
} from '../src/utils/timeUtils';
import { INITIAL_NOTIFICATIONS } from '../src/data/mockData';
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
  assert.ok(portals.has('Teams'));
  assert.ok(portals.has('Google'));
  assert.ok(portals.has('Email'));
  assert.ok(!portals.has('Moodle'), 'INITIAL_NOTIFICATIONS must not contain Moodle notifications');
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

  // Deterministic reference date tests (Oggi, Domani, Tra X giorni)
  const fixedNow = new Date(2026, 10, 23, 10, 0, 0);
  const in30Min = new Date(2026, 10, 23, 10, 30, 0).toISOString();
  const in3Hours = new Date(2026, 10, 23, 13, 0, 0).toISOString();
  const tomorrowMorning = new Date(2026, 10, 24, 9, 0, 0).toISOString();
  const in2CalendarDays = new Date(2026, 10, 25, 8, 30, 0).toISOString();

  const relTodayMin = formatRelativeAcademicTime(in30Min, fixedNow);
  assert.strictEqual(relTodayMin.urgency, 'critical');
  assert.ok(relTodayMin.label.includes('Oggi') && relTodayMin.label.includes('30 min'), `Got "${relTodayMin.label}"`);

  const relTodayHours = formatRelativeAcademicTime(in3Hours, fixedNow);
  assert.strictEqual(relTodayHours.urgency, 'critical');
  assert.ok(relTodayHours.label.includes('Oggi') && relTodayHours.label.includes('3h'), `Got "${relTodayHours.label}"`);

  const relTomorrow = formatRelativeAcademicTime(tomorrowMorning, fixedNow);
  assert.strictEqual(relTomorrow.urgency, 'warning');
  assert.ok(relTomorrow.label.includes('Domani'), `Got "${relTomorrow.label}"`);

  const relTwoDays = formatRelativeAcademicTime(in2CalendarDays, fixedNow);
  assert.strictEqual(relTwoDays.urgency, 'warning');
  assert.ok(relTwoDays.label.includes('Tra 2 giorni'), `Got "${relTwoDays.label}"`);

  const in10CalendarDays = new Date(2026, 11, 3, 15, 0, 0).toISOString(); // +10 days (Dec 3)
  const relTenDays = formatRelativeAcademicTime(in10CalendarDays, fixedNow);
  assert.strictEqual(relTenDays.urgency, 'normal');
  assert.strictEqual(relTenDays.label, 'Tra 10 giorni', `Expected "Tra 10 giorni", got "${relTenDays.label}"`);
  assert.ok(!relTenDays.label.includes('dic'), 'Relative countdown >3 days must NOT fall back to absolute date');

  // Grid helpers: getCalendarDayColumns, isSameDay, getHourSlots
  const cols3 = getCalendarDayColumns(3, fixedNow);
  assert.strictEqual(cols3.length, 3);
  assert.strictEqual(cols3[0].dayLabel, 'Oggi');
  assert.strictEqual(cols3[1].dayLabel, 'Domani');
  assert.strictEqual(isSameDay(cols3[0].date, fixedNow), true);
  assert.strictEqual(isSameDay(cols3[1].date, fixedNow), false);
  const slots = getHourSlots(8, 20);
  assert.strictEqual(slots[0], '08:00');
  assert.strictEqual(slots[slots.length - 1], '20:00');
  assert.strictEqual(slots.length, 13);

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
  // - Displays compact bar (Calendario + 1gg/3gg/Lista + category + "+")
  // - Supports 1day and 3days time-grid views (getCalendarDayColumns, getHourSlots, isSameDay) + list view
  // - In list mode: muted date/time, relative warning, collapsible details, keyboard accessibility, no priority badge text
  const calendarCode = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  assert.ok(calendarCode.includes('formatEventDateTimeHeader'), 'Calendar must use formatEventDateTimeHeader');
  assert.ok(calendarCode.includes('formatRelativeAcademicTime'), 'Calendar must use formatRelativeAcademicTime');
  assert.ok(calendarCode.includes('getCalendarDayColumns'), 'Calendar must use getCalendarDayColumns for 1gg/3gg grids');
  assert.ok(calendarCode.includes('getHourSlots'), 'Calendar must use getHourSlots for 1gg/3gg time axis');
  assert.ok(calendarCode.includes('isSameDay'), 'Calendar must use isSameDay for grid column mapping');
  assert.ok(!calendarCode.includes('getSourceLabel'), 'Calendar must NOT display source badges');
  assert.ok(!calendarCode.includes('Teams iCal'), 'Calendar must not show Teams iCal source badge');
  assert.ok(!calendarCode.includes('Google Cal'), 'Calendar must not show Google Cal source badge');
  assert.ok(!calendarCode.includes('Calendario Accademico'), 'Calendar must not use verbose "Calendario Accademico" header');
  assert.ok(!calendarCode.includes("'30days'"), 'Calendar must remove 30days view');
  assert.ok(calendarCode.includes("'list'"), 'Calendar must reintroduce list view');
  assert.ok(calendarCode.includes('Lista'), 'Calendar must render Lista toggle label');
  assert.ok(calendarCode.includes("'1day'"), 'Calendar must support 1day view');
  assert.ok(calendarCode.includes("'3days'"), 'Calendar must support 3days view');
  assert.ok(calendarCode.includes('1gg'), 'Calendar must render 1gg toggle label');
  assert.ok(calendarCode.includes('3gg'), 'Calendar must render 3gg toggle label');
  assert.ok(calendarCode.includes('aria-label="Aggiungi evento"'), 'Calendar add button must have accessible aria-label');
  assert.ok(!calendarCode.includes('+ Aggiungi') && !calendarCode.includes('/> Aggiungi'), 'Calendar add button must not render "Aggiungi" text');
  assert.ok(calendarCode.includes('expandedEventIds'), 'Calendar must have collapsible state for event details');
  assert.ok(calendarCode.includes('toggleExpand'), 'Calendar must allow user interaction to expand details');
  assert.ok(calendarCode.includes('isExpanded &&'), 'Course and location details must be conditional on expansion');
  assert.ok(calendarCode.includes("aria-label={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}"), 'Card must have accessible aria-label on expand toggle');
  assert.ok(!calendarCode.includes('<span>mostra dettagli</span>'), 'Card must not render raw visual "mostra dettagli" text');
  assert.ok(calendarCode.includes('role="button"'), 'Event title must be accessible role="button"');
  assert.ok(calendarCode.includes('tabIndex={0}'), 'Event title must be keyboard focusable');
  assert.ok(calendarCode.includes("e.key === 'Enter'"), 'Event title must support keyboard expansion');
  assert.ok(calendarCode.includes("title={isExpanded ? 'Nascondi dettagli' : 'Mostra dettagli'}"), 'Event title tooltip must reflect expand/collapse behavior');
  assert.ok(calendarCode.includes('Nessun luogo specificato.'), 'Calendar must provide fallback when no location is given');
  assert.ok(!calendarCode.includes('getPriorityStyle') && !calendarCode.includes('{todo.priority}'), 'Calendar todo cards must not render priority text badge');

  // 4b: UnifiedNotificationsView:
  // - Icon-only portal filters (BookOpen, Users, Mail) & icon-only actions (CheckCheck, CheckSquare, Calendar, Copy)
  // - No "CENTRO NOTIFICHE" title and no "Non letti" filter
  // - Alice and Valutami filtered out from UI views and filter list
  // - Real clipboard write support
  const notifCode = fs.readFileSync('src/components/UniHubExtension/UnifiedNotificationsView.tsx', 'utf-8');
  assert.ok(!notifCode.includes("'all', 'Moodle', 'Teams', 'Alice'"), 'UnifiedNotificationsView portal filters must not include Alice');
  assert.ok(!notifCode.includes("'Valutami', 'Email'"), 'UnifiedNotificationsView portal filters must not include Valutami');
  assert.ok(!notifCode.includes('aria-label="Moodle"'), 'UnifiedNotificationsView must remove Moodle portal filter');
  assert.ok(notifCode.includes('filterAllowedNotifications'), 'UnifiedNotificationsView must strictly filter excluded portals');
  assert.ok(notifCode.includes('navigator.clipboard.writeText'), 'UnifiedNotificationsView must write to real clipboard');
  assert.ok(!notifCode.includes('Centro Notifiche') && !notifCode.includes('CENTRO NOTIFICHE'), 'UnifiedNotificationsView must remove Centro Notifiche title');
  assert.ok(!notifCode.includes('Non letti') && !notifCode.includes('onlyUnread'), 'UnifiedNotificationsView must remove Non letti filter');
  assert.ok(notifCode.includes('Users') && notifCode.includes('Calendar') && notifCode.includes('Mail'), 'UnifiedNotificationsView must use icon-only portal filters (Teams, Google, Email)');
  assert.ok(notifCode.includes('aria-label="Segna tutti letti"') && notifCode.includes('aria-label="Crea To-Do"') && notifCode.includes('aria-label="Aggiungi a Calendario"'), 'UnifiedNotificationsView must preserve accessible aria-labels on icon buttons');

  // 4c: UniHubHeader:
  // - Minimal header without PROTOTIPO or "Estensione Universitaria"
  // - Sources button is Settings icon + status dots without "Fonti" text
  // - Scan button says SCAN instead of long text
  // - 3 separate icon-only tabs for Calendario, To-Do, Clipboard
  const headerCode = fs.readFileSync('src/components/UniHubExtension/UniHubHeader.tsx', 'utf-8');
  assert.ok(headerCode.includes('<Bell'), 'UniHubHeader must feature dedicated Bell icon');
  assert.ok(headerCode.includes('unreadNotificationsCount'), 'Bell icon must display unread notification count');
  assert.ok(!headerCode.includes('PROTOTIPO'), 'UniHubHeader must remove PROTOTIPO badge');
  assert.ok(!headerCode.includes('Estensione Universitaria'), 'UniHubHeader must remove Estensione Universitaria subtitle');
  assert.ok(!headerCode.includes('Fonti'), 'UniHubHeader must not render the word "Fonti"');
  assert.ok(headerCode.includes('<Settings'), 'UniHubHeader must feature Settings icon for sources');
  assert.ok(headerCode.includes("'SCAN'"), 'UniHubHeader scan button must render SCAN');
  assert.ok(!headerCode.includes('Scan AI') && !headerCode.includes('Analisi...'), 'UniHubHeader must remove Scan AI/Analisi labels');
  assert.ok(headerCode.includes("'clipboard'"), 'ExtensionView must include clipboard');
  assert.ok(headerCode.includes('aria-label="Calendario"'), 'UniHubHeader must have Calendario tab aria-label');
  assert.ok(headerCode.includes('aria-label="To-Do"'), 'UniHubHeader must have To-Do tab aria-label');
  assert.ok(headerCode.includes('aria-label="Clipboard"'), 'UniHubHeader must have Clipboard tab aria-label');
  assert.ok(headerCode.includes("e.key === 'ArrowRight'") && headerCode.includes("e.key === 'ArrowLeft'"), 'UniHubHeader tablist must support ArrowLeft/ArrowRight navigation');
  assert.ok(!headerCode.includes('1. Calendario'), 'UniHubHeader must remove "1. Calendario" label');
  assert.ok(!headerCode.includes('2. To-Do & Clipboard'), 'UniHubHeader must remove "2. To-Do & Clipboard" label');
  assert.ok(!headerCode.includes('1. Oggi & Notifiche'), 'Calendar tab must no longer be bundled with Notifiche');

  // 4d: UniHubExtensionPanel:
  // - Separates calendar, notifications, todos, and clipboard views exclusively
  const panelCode = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  assert.ok(panelCode.includes("activeScreen === 'calendar'"), 'Panel must have dedicated calendar screen');
  assert.ok(panelCode.includes("activeScreen === 'notifications'"), 'Panel must have dedicated notifications screen');
  assert.ok(panelCode.includes("activeScreen === 'todos'"), 'Panel must have dedicated todos screen');
  assert.ok(panelCode.includes("activeScreen === 'clipboard'"), 'Panel must have dedicated clipboard screen');
  assert.ok(panelCode.includes('snippetsCount={snippets.length}'), 'Panel must forward snippetsCount to header');
  assert.ok((panelCode.match(/onUpdateTodo=\{handleUpdateTodo\}/g) || []).length >= 2, 'Panel must forward onUpdateTodo to both UnifiedCalendarView and TodoListView');
  assert.ok(panelCode.indexOf("activeScreen === 'clipboard'") > panelCode.indexOf("activeScreen === 'todos'"), 'Todos and Clipboard must be separated');

  // 4e: SourcesModal:
  // - High-contrast text on action elements
  const sourcesCode = fs.readFileSync('src/components/UniHubExtension/SourcesModal.tsx', 'utf-8');
  assert.ok(!sourcesCode.includes('text-slate-300 hover:text-rose-600'), 'SourcesModal must not have low-contrast text-slate-300 for delete action');
  assert.ok(sourcesCode.includes('text-slate-500 hover:text-rose-600'), 'SourcesModal delete button must have proper high-contrast text-slate-500');

  // 4f: ClipboardView & TodoListView accessibility, decluttering, collapsible details, and click-to-modify
  const clipboardCode = fs.readFileSync('src/components/UniHubExtension/ClipboardView.tsx', 'utf-8');
  assert.ok(!clipboardCode.includes('opacity-0 group-hover:opacity-100'), 'ClipboardView delete button must not be hidden behind hover opacity-0');
  assert.ok(clipboardCode.includes('aria-label="Elimina appunto"'), 'ClipboardView delete button must have aria-label');
  assert.ok(clipboardCode.includes('aria-label="Aggiungi appunto"'), 'ClipboardView + button must have aria-label');
  assert.ok(!clipboardCode.includes('Copia istantaneamente'), 'ClipboardView must remove verbose descriptive paragraph');
  assert.ok(!clipboardCode.includes('/> Aggiungi'), 'ClipboardView must replace "+ Aggiungi" with "+" icon button');
  assert.ok(!clipboardCode.includes('{snip.category}'), 'ClipboardView snippet cards must NOT render category badge');

  const todoCode = fs.readFileSync('src/components/UniHubExtension/TodoListView.tsx', 'utf-8');
  assert.ok(!todoCode.includes('text-slate-400 hover:text-rose-600'), 'TodoListView delete button must not be low-contrast text-slate-400');
  assert.ok(todoCode.includes('aria-label="Elimina attività"'), 'TodoListView delete button must have aria-label');
  assert.ok(todoCode.includes('aria-label="Nuova attività"'), 'TodoListView + button must have aria-label');
  assert.ok(!todoCode.includes('/> Nuova'), 'TodoListView must replace "+ Nuova" with "+" icon button');
  assert.ok(todoCode.includes('expandedTodoIds') && todoCode.includes('isExpanded'), 'TodoListView must support collapsible course/date dropdown');
  assert.ok(todoCode.includes('onUpdateTodo') && todoCode.includes('Modifica Attività'), 'TodoListView must support click-to-modify modal');
  assert.ok(!todoCode.includes('getPriorityStyle') && !todoCode.includes('{todo.priority}'), 'TodoListView must remove priority text badge and use left border color only');

  // 4g: AiScanReviewModal source checks
  const aiModalCode = fs.readFileSync('src/components/UniHubExtension/AiScanReviewModal.tsx', 'utf-8');
  assert.ok(aiModalCode.includes('Nuovo Evento'), 'AiScanReviewModal must use "Nuovo Evento" header');
  assert.ok(!aiModalCode.includes('UniHub AI — Revisione Eventi Estratti'), 'AiScanReviewModal must remove legacy AI review header');
  assert.ok(!aiModalCode.includes('Motore:'), 'AiScanReviewModal must remove Motore subtitle');
  assert.ok(aiModalCode.includes('eventi trovati'), 'AiScanReviewModal must use concise multi-event banner');
  assert.ok(aiModalCode.includes('Dettagli') && aiModalCode.includes('expandedDetails'), 'AiScanReviewModal must place secondary fields inside collapsible Dettagli');
  assert.ok(aiModalCode.includes('Sincronizza su Google Calendar'), 'AiScanReviewModal must keep Google Calendar aria-label inside Dettagli');
  assert.ok(!aiModalCode.includes('new Date(evt.start).toISOString().slice(0, 16)'), 'AiScanReviewModal must use local datetime formatting without UTC shift');
  assert.ok(aiModalCode.includes('Importa questo evento'), 'AiScanReviewModal must provide button to import event individually');

  // 4h: Card hover floating animation and shadow checks
  const calCode = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  assert.ok(calCode.includes('hover:-translate-y-0.5') && calCode.includes('hover:shadow-md'), 'UnifiedCalendarView cards must have hover float and shadow');
  assert.ok(todoCode.includes('hover:-translate-y-0.5') && todoCode.includes('hover:shadow-md'), 'TodoListView cards must have hover float and shadow');
  assert.ok(clipboardCode.includes('hover:-translate-y-0.5') && clipboardCode.includes('hover:shadow-md'), 'ClipboardView cards must have hover float and shadow');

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
  const refMorning = new Date(2026, 10, 28, 9, 0); // 28 Nov 2026 09:00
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
      referenceDate: refMorning,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );

  // Compact header bar checks & 1gg Time-Grid checks
  assert.ok(!calendarHtml.includes('Calendario Accademico'), 'Rendered calendar must not show "Calendario Accademico"');
  assert.ok(calendarHtml.includes('Calendario'), 'Rendered calendar must show compact "Calendario" heading');
  assert.ok(calendarHtml.includes('1gg') && calendarHtml.includes('3gg') && calendarHtml.includes('Lista'), 'Rendered calendar must show 1gg, 3gg, and Lista selector');
  assert.ok(calendarHtml.includes('aria-label="Aggiungi evento"'), 'Rendered calendar must have accessible "+" button');
  assert.ok(!calendarHtml.includes('>Aggiungi<'), 'Rendered calendar must not render verbose "Aggiungi" text');
  assert.ok(calendarHtml.includes('08:00') && calendarHtml.includes('12:00'), '1gg time-grid must render hour gutter slots');
  assert.ok(calendarHtml.includes('Oggi'), '1gg time-grid must render Oggi column header');
  assert.ok(calendarHtml.includes('Lezione Basi di Dati') && calendarHtml.includes('Scadenza Pagamento Tasse'), '1gg time-grid must render both concurrent events');
  assert.ok(calendarHtml.includes('12:30 - 14:30'), '1gg time-grid must render time range for multi-hour event');
  assert.ok(!calendarHtml.includes('Teams iCal'), 'Rendered calendar must not show Teams iCal badge');
  assert.ok(!calendarHtml.includes('Google Cal'), 'Rendered calendar must not show Google Cal badge');

  // 5a-list: Render UnifiedCalendarView in 'list' mode (chronological cards, NO day dividers)
  const calendarListHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: testEvents,
      viewMode: 'list',
      referenceDate: refMorning,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(calendarListHtml.includes('Oggi'), 'List mode must show relative countdown (Oggi)');
  assert.ok(!calendarListHtml.includes('>12:30 - 14:30<'), 'Proximity warning events must omit redundant time in collapsed row');
  assert.ok(calendarListHtml.includes('text-slate-500'), 'Time must use attenuated secondary color');
  assert.ok(!calendarListHtml.includes('Informatica 1'), 'Course name must be hidden when list event card is collapsed');
  assert.ok(!calendarListHtml.includes('Segreteria'), 'Course name must be hidden when list event card is collapsed');
  assert.ok(!calendarListHtml.includes('Aula / Luogo:'), 'Location must be collapsed/hidden by default in list mode');
  assert.ok(calendarListHtml.includes('aria-label="Mostra dettagli"'), 'List mode card must have accessible expand button');
  assert.ok(!calendarListHtml.includes('<span>mostra dettagli</span>'), 'List mode card must not render visual text');
  assert.ok(calendarListHtml.includes('title="Mostra dettagli"'), 'Collapsed event title must advertise "Mostra dettagli"');
  assert.ok(!calendarListHtml.includes('Clicca per modificare'), 'Collapsed event title must not carry edit tooltip');
  assert.ok(calendarListHtml.includes('role="separator"'), 'List mode must render day separators with role="separator"');
  assert.ok(calendarListHtml.includes('h-px bg-slate-200'), 'List mode day separators must use continuous lines');
  assert.ok(calendarListHtml.includes('Giorno: Oggi'), 'List mode must label today as "Oggi" in separator');

  // Verify multi-day separators: "Oggi", "Domani", and compact "gg/mm"
  {
    const multiDayEvents = [
      {
        id: 'evt-today',
        title: 'Evento di Oggi',
        start: new Date(2026, 10, 28, 10, 0).toISOString(),
        category: 'lezione' as const,
        source: 'unihub' as const
      },
      {
        id: 'evt-tomorrow',
        title: 'Evento di Domani',
        start: new Date(2026, 10, 29, 10, 0).toISOString(),
        category: 'lezione' as const,
        source: 'unihub' as const
      },
      {
        id: 'evt-future',
        title: 'Evento Futuro',
        start: new Date(2026, 11, 2, 10, 0).toISOString(), // 2 Dec
        category: 'lezione' as const,
        source: 'unihub' as const
      }
    ];

    const multiDayHtml = ReactDOMServer.renderToString(
      React.createElement(UnifiedCalendarView, {
        events: multiDayEvents,
        viewMode: 'list',
        referenceDate: refMorning, // 28 Nov 2026
        onAddEvent: () => {},
        onDeleteEvent: () => {}
      })
    );

    assert.ok(multiDayHtml.includes('Giorno: Oggi'), 'Separators must label current day as "Oggi"');
    assert.ok(multiDayHtml.includes('Giorno: Domani'), 'Separators must label next day as "Domani"');
    assert.ok(multiDayHtml.includes('02/12'), 'Separators must label subsequent day in compact gg/mm format');
    console.log('  ✓ Daily continuous separators verified: "Oggi", "Domani", and compact "gg/mm".');
  }

  console.log('  ✓ 5a: UnifiedCalendarView rendered successfully (1gg time-grid and list mode).');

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

  // Must NOT contain Alice or Valutami, Centro Notifiche, or Non letti
  assert.ok(!notifHtml.includes('Alice'), 'Rendered notifications must not contain Alice');
  assert.ok(!notifHtml.includes('Valutami'), 'Rendered notifications must not contain Valutami');
  assert.ok(!notifHtml.includes('Moodle'), 'Rendered notifications must not contain removed Moodle section');
  assert.ok(!notifHtml.includes('aria-label="Moodle"'), 'Notifications must not render Moodle filter');
  assert.ok(!notifHtml.includes('Centro Notifiche'), 'Rendered notifications must not show Centro Notifiche title');
  assert.ok(!notifHtml.includes('Non letti'), 'Rendered notifications must not render Non letti filter');
  assert.ok(!notifHtml.includes('>Crea To-Do<'), 'Crea To-Do must be icon-only without visible button text');
  assert.ok(!notifHtml.includes('>Segna tutti letti<'), 'Segna tutti letti must be icon-only without visible button text');
  assert.ok(notifHtml.includes('aria-label="Tutti"'), 'Notifications must render Tutti filter button');
  assert.ok(notifHtml.includes('aria-label="Teams"'), 'Notifications must render Teams icon-only filter');
  assert.ok(notifHtml.includes('aria-label="Google Calendar"'), 'Notifications must render Google Calendar icon-only filter');
  assert.ok(notifHtml.includes('aria-label="Email"'), 'Notifications must render Email icon-only filter');
  assert.ok(notifHtml.includes('aria-label="Segna tutti letti"'), 'Notifications must render Segna tutti letti icon button');
  assert.ok(notifHtml.includes('aria-label="Crea To-Do"'), 'Notification cards must render Crea To-Do icon button');
  assert.ok(notifHtml.includes('aria-label="Aggiungi a Calendario"'), 'Notification cards must render Aggiungi a Calendario icon button');
  assert.ok(notifHtml.includes('aria-label="Copia"'), 'Notification cards must render Copia icon button');
  assert.ok(notifHtml.includes('aria-label="Segna letto"'), 'Unread notification cards must render Segna letto icon button');
  assert.ok(notifHtml.includes('Google'), 'Rendered notifications must contain Google');
  assert.ok(notifHtml.includes('Teams'), 'Rendered notifications must contain Teams');
  console.log('  ✓ 5b: UnifiedNotificationsView rendered successfully with icon-only controls and Alice/Valutami/Moodle excluded.');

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
      pendingTodosCount: 2,
      snippetsCount: 4
    })
  );

  assert.ok(!headerHtml.includes('PROTOTIPO'), 'UniHubHeader must not render PROTOTIPO');
  assert.ok(!headerHtml.includes('Estensione Universitaria'), 'UniHubHeader must not render subtitle');
  assert.ok(!headerHtml.includes('Fonti'), 'UniHubHeader must not render "Fonti"');
  assert.ok(headerHtml.includes('aria-label="Collegamenti"'), 'UniHubHeader links button must have accessible aria-label Collegamenti');
  assert.ok(headerHtml.includes('>SCAN<'), 'UniHubHeader scan button must render SCAN');
  assert.ok(!headerHtml.includes('Scansiona pagina corrente per scadenze</'), 'UniHubHeader must not render long scan text visibly');
  assert.ok(headerHtml.includes('aria-label="Centro Notifiche"'), 'UniHubHeader must feature dedicated Bell button');
  assert.ok(headerHtml.includes('aria-label="Calendario"'), 'UniHubHeader must have Calendario icon tab');
  assert.ok(headerHtml.includes('aria-label="To-Do"'), 'UniHubHeader must have To-Do icon tab');
  assert.ok(headerHtml.includes('aria-label="Clipboard"'), 'UniHubHeader must have Clipboard icon tab');
  assert.ok(!headerHtml.includes('>Calendario<') && !headerHtml.includes('>To-Do<') && !headerHtml.includes('>Clipboard<'), '3-tab navigation must be icon-only with no visible label text');
  assert.ok(!headerHtml.includes('1. Calendario') && !headerHtml.includes('2. To-Do'), 'UniHubHeader must not render old numbered tab labels');
  assert.ok(headerHtml.includes('>3<'), 'Bell icon must display unread count badge');
  assert.ok(headerHtml.includes('>2<'), 'To-Do tab must display pending count badge');
  assert.ok(!headerHtml.includes('>4<'), 'Clipboard tab must NOT display snippets count badge (badges signify required user action)');
  console.log('  ✓ 5c: UniHubHeader rendered successfully with minimal header and 3 icon-only tabs.');

  // 5d: Render TodoListView and ClipboardView
  const { TodoListView } = await import('../src/components/UniHubExtension/TodoListView');
  const { ClipboardView } = await import('../src/components/UniHubExtension/ClipboardView');
  const { AiScanReviewModal } = await import('../src/components/UniHubExtension/AiScanReviewModal');
  const { INITIAL_TODOS, INITIAL_CLIPBOARD } = await import('../src/data/mockData');

  const todoHtml = ReactDOMServer.renderToString(
    React.createElement(TodoListView, {
      todos: [
        ...INITIAL_TODOS,
        {
          id: 'todo-hidden-check',
          text: 'Ripassare Normalizzazione',
          course: 'CorsoNascostoTest',
          dueDate: new Date(2026, 10, 28, 16, 0).toISOString(),
          priority: 'alta',
          completed: false,
          createdAt: new Date().toISOString()
        }
      ],
      referenceDate: new Date(2026, 10, 23, 10, 0),
      onToggleTodo: () => {},
      onAddTodo: () => {},
      onDeleteTodo: () => {},
      onUpdateTodo: () => {}
    })
  );
  assert.ok(todoHtml.includes('aria-label="Elimina attività"'), 'TodoListView must have accessible delete button');
  assert.ok(todoHtml.includes('aria-label="Nuova attività"'), 'TodoListView must have accessible + button');
  assert.ok(todoHtml.includes('aria-label="Mostra dettagli"'), 'TodoListView must have collapsible details toggle');
  assert.ok(todoHtml.includes('aria-label="Modifica attività"'), 'TodoListView must have click-to-modify button');
  assert.ok(!todoHtml.includes('Nuova<'), 'TodoListView must not render verbose Nuova button text');
  assert.ok(!todoHtml.includes('Attività &amp; To-Do'), 'TodoListView must use compact To-Do header');
  assert.ok(!todoHtml.includes('>alta<') && !todoHtml.includes('>media<') && !todoHtml.includes('>bassa<'), 'TodoListView must not render priority text badge');
  assert.ok(!todoHtml.includes('CorsoNascostoTest'), 'TodoListView must hide course name until expanded');
  assert.ok(!todoHtml.includes('sab 28 nov'), 'TodoListView must hide absolute date until expanded');
  console.log('  ✓ 5d: TodoListView rendered successfully with decluttered cards, collapsed details, and edit trigger.');

  const clipboardHtml = ReactDOMServer.renderToString(
    React.createElement(ClipboardView, {
      snippets: [
        ...INITIAL_CLIPBOARD,
        {
          id: 'clip-custom',
          label: 'Test Snippet Senza Categoria Visibile',
          text: 'Contenuto di test',
          category: 'CategoriaSegretaCard',
          createdAt: new Date().toISOString()
        }
      ],
      onAddSnippet: () => {},
      onDeleteSnippet: () => {}
    })
  );
  assert.ok(clipboardHtml.includes('aria-label="Elimina appunto"'), 'ClipboardView must have accessible delete button');
  assert.ok(clipboardHtml.includes('aria-label="Aggiungi appunto"'), 'ClipboardView must have accessible + button');
  assert.ok(clipboardHtml.includes('aria-label="Filtra appunti per categoria"'), 'ClipboardView must have accessible category filter');
  assert.ok(clipboardHtml.includes('aria-label="Copia negli appunti"'), 'ClipboardView must have accessible icon copy button');
  assert.ok(!clipboardHtml.includes('Copia istantaneamente'), 'ClipboardView must not render removed descriptive paragraph');
  assert.ok(!clipboardHtml.includes('Clipboard Universitaria'), 'ClipboardView must use compact Clipboard header');
  assert.ok(!clipboardHtml.includes('CategoriaSegretaCard'), 'ClipboardView snippet cards must not render category badge');
  console.log('  ✓ 5e: ClipboardView rendered successfully with accessible controls and no card category badge.');

  // 5f: Render AiScanReviewModal (1 event vs 2+ events, relative countdown, collapsed Dettagli)
  const aiRefNow = new Date(2026, 10, 23, 10, 0);
  const aiFutureStart = new Date(2026, 11, 3, 15, 0).toISOString(); // +10 days
  const aiFutureEnd = new Date(2026, 11, 3, 17, 0).toISOString();
  const singleAiEvent = {
    title: 'Prova in Itinere Algoritmi',
    course: 'Algoritmi',
    start: aiFutureStart,
    end: aiFutureEnd,
    location: 'Aula Magna',
    category: 'prova_itinere' as const,
    description: 'Portare calcolatrice'
  };

  const aiSingleHtml = ReactDOMServer.renderToString(
    React.createElement(AiScanReviewModal, {
      events: [singleAiEvent],
      summary: 'Estratta con successo 1 scadenza accademica per "Algoritmi".',
      engineUsed: 'heuristic_parser',
      onConfirmEvents: () => {},
      onClose: () => {},
      isGoogleConnected: true,
      referenceDate: aiRefNow
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(aiSingleHtml.includes('Nuovo Evento'), 'AiScanReviewModal must render "Nuovo Evento" header');
  assert.ok(!aiSingleHtml.includes('title="Rilevato con Gemini AI"'), 'AiScanReviewModal must NOT show AI tag when heuristic parser is used');
  assert.ok(!aiSingleHtml.includes('UniHub AI'), 'AiScanReviewModal must not render old UniHub AI header');
  assert.ok(!aiSingleHtml.includes('Motore:'), 'AiScanReviewModal must not render engine subtitle');
  assert.ok(!aiSingleHtml.includes('Estratta con successo'), 'AiScanReviewModal must hide info banner when only 1 event');
  assert.ok(aiSingleHtml.includes('Tra 10 giorni'), 'AiScanReviewModal must render relative countdown in top-right badge');
  assert.ok(!aiSingleHtml.includes('dic'), 'AiScanReviewModal top-right badge must NOT render absolute month date');
  assert.ok(aiSingleHtml.includes('Titolo') && aiSingleHtml.includes('Data Inizio'), 'AiScanReviewModal must show Titolo and Data Inizio at top level');
  assert.ok(aiSingleHtml.includes('Dettagli'), 'AiScanReviewModal must render Dettagli collapsible button');
  assert.ok(!aiSingleHtml.includes('Data Fine') && !aiSingleHtml.includes('Aula / Luogo') && !aiSingleHtml.includes('Sincronizza su Google Calendar'), 'AiScanReviewModal Dettagli fields must be collapsed by default');
  assert.ok(aiSingleHtml.includes('Annulla') && aiSingleHtml.includes('Aggiungi al Calendario (1)'), 'AiScanReviewModal must keep footer action buttons');
  assert.ok(aiSingleHtml.includes('Importa questo evento'), 'AiScanReviewModal must render individual import button in single mode');

  const aiMultiHtml = ReactDOMServer.renderToString(
    React.createElement(AiScanReviewModal, {
      events: [singleAiEvent, { ...singleAiEvent, title: 'Secondo Appello' }],
      summary: '2 eventi trovati',
      engineUsed: 'gemini',
      onConfirmEvents: () => {},
      onClose: () => {},
      isGoogleConnected: false,
      referenceDate: aiRefNow
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(aiMultiHtml.includes('2 eventi trovati'), 'AiScanReviewModal must show exact count banner (never 9+)');
  assert.ok(aiMultiHtml.includes('title="Rilevato con Gemini AI"'), 'AiScanReviewModal must show AI tag when engineUsed is gemini');
  assert.ok(aiMultiHtml.includes('Importa questo evento'), 'AiScanReviewModal must render individual import button in multi mode');

  // 5g: Null-date, duplicate detection, and past section test
  const eventWithoutDate = {
    title: 'Ricevimento senza data',
    course: 'Basi di Dati',
    start: null,
    end: null,
    category: 'ricevimento' as const
  };
  const pastEvent = {
    title: 'Lezione passata',
    course: 'Analisi',
    start: new Date(2026, 9, 10, 10, 0).toISOString(),
    end: new Date(2026, 9, 10, 12, 0).toISOString(),
    category: 'lezione' as const
  };

  const aiNullHtml = ReactDOMServer.renderToString(
    React.createElement(AiScanReviewModal, {
      events: [eventWithoutDate, pastEvent],
      summary: '2 eventi trovati',
      engineUsed: 'heuristic_parser',
      existingEvents: [{ id: '1', title: 'Ricevimento senza data', category: 'ricevimento', source: 'unihub' as const }],
      onConfirmEvents: () => {},
      onClose: () => {},
      isGoogleConnected: false,
      referenceDate: aiRefNow
    })
  ).replace(/<!--[\s\S]*?-->/g, '');

  assert.ok(aiNullHtml.includes('Aggiungi data'), 'AiScanReviewModal must render "Aggiungi data" placeholder for events without date');
  assert.ok(!aiNullHtml.includes('Scaduto da 2233 gg') && !aiNullHtml.includes('Scaduto da 333 gg'), 'AiScanReviewModal must NOT show fake expired countdown for null dates');
  assert.ok(aiNullHtml.includes('Già nel calendario'), 'AiScanReviewModal must detect and label duplicate calendar events');
  assert.ok(aiNullHtml.includes('Eventi passati'), 'AiScanReviewModal must group past events into collapsible section');
  console.log('  ✓ 5f: AiScanReviewModal rendered successfully with exact count, null-date placeholders, duplicate detection, and past section.');

  console.log('  ✓ Test 5 passed.');
}

// Test 6: 1gg/3gg Calendar Filtering, Relative Warnings, and Interactive Editing
console.log('Test 6: 1gg/3gg Calendar Filtering, Relative Warnings, and Interactive Editing');
{
  const ReactDOMServer = (await import('react-dom/server')).default;
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');
  const fs = await import('node:fs');

  // Reference date: Mon Nov 23 2026 12:00:00
  const refNow = new Date(2026, 10, 23, 12, 0, 0);

  const todayIso = new Date(2026, 10, 23, 15, 0).toISOString();
  const pastIso = new Date(2026, 10, 22, 23, 59).toISOString();
  const tomorrowIso = new Date(2026, 10, 24, 9, 0).toISOString();
  const day2Iso = new Date(2026, 10, 25, 14, 0).toISOString();
  const within7Iso = new Date(2026, 10, 28, 14, 0).toISOString();

  // --- 6a: Window Filtering (1day, 3days, and list) ---
  console.log('  Testing 6a: isWithinCalendarViewWindow for 1day, 3days, and list');
  assert.strictEqual(isWithinCalendarViewWindow(todayIso, '1day', refNow), true, '1day view includes today');
  assert.strictEqual(isWithinCalendarViewWindow(tomorrowIso, '1day', refNow), false, '1day view excludes tomorrow');
  assert.strictEqual(isWithinCalendarViewWindow(within7Iso, '1day', refNow), false, '1day view excludes +5 days');
  assert.strictEqual(isWithinCalendarViewWindow(pastIso, '1day', refNow), false, '1day view excludes past dates');

  assert.strictEqual(isWithinCalendarViewWindow(todayIso, '3days', refNow), true, '3days view includes today');
  assert.strictEqual(isWithinCalendarViewWindow(tomorrowIso, '3days', refNow), true, '3days view includes tomorrow');
  assert.strictEqual(isWithinCalendarViewWindow(day2Iso, '3days', refNow), true, '3days view includes Day +2');
  assert.strictEqual(isWithinCalendarViewWindow(within7Iso, '3days', refNow), false, '3days view excludes 28 Nov (+5 days)');
  assert.strictEqual(isWithinCalendarViewWindow(pastIso, '3days', refNow), false, '3days view excludes past dates');

  const farFutureIso = new Date(2027, 0, 15, 10, 0).toISOString();
  assert.strictEqual(isWithinCalendarViewWindow(todayIso, 'list', refNow), true, 'list view includes today');
  assert.strictEqual(isWithinCalendarViewWindow(tomorrowIso, 'list', refNow), true, 'list view includes tomorrow');
  assert.strictEqual(isWithinCalendarViewWindow(within7Iso, 'list', refNow), true, 'list view includes +5 days');
  assert.strictEqual(isWithinCalendarViewWindow(farFutureIso, 'list', refNow), true, 'list view includes far future dates');
  assert.strictEqual(isWithinCalendarViewWindow(pastIso, 'list', refNow), false, 'list view excludes past dates');
  assert.strictEqual(isWithinCalendarViewWindow(undefined, 'list', refNow), true, 'list view keeps undated items');
  assert.strictEqual(isWithinCalendarViewWindow('invalid-date', 'list', refNow), true, 'list view keeps malformed date items');
  console.log('    ✓ 6a: Window filtering passed.');

  // --- 6b: SSR Rendering for 1gg (1day), 3gg (3days) Time-Grids and Lista (list) ---
  console.log('  Testing 6b: SSR rendering for 1gg (1day), 3gg (3days), and Lista (list)');
  const r2Events: CalendarEvent[] = [
    {
      id: 'e-today',
      title: 'Lezione Algoritmi',
      course: 'Informatica 1',
      start: todayIso,
      end: new Date(2026, 10, 23, 17, 0).toISOString(),
      category: 'lezione',
      source: 'unihub'
    },
    {
      id: 'e-day2',
      title: 'Seminario Reti',
      course: 'Reti Logiche',
      start: day2Iso,
      end: new Date(2026, 10, 25, 16, 0).toISOString(),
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

  const r2Todos: TodoItem[] = [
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

  // Default (1day / 1gg time-grid)
  const oneDayHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: r2Events,
      todos: r2Todos,
      referenceDate: refNow,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );

  assert.ok(oneDayHtml.includes('aria-label="Vista 1 giorno"'), 'Must render 1gg selector button');
  assert.ok(oneDayHtml.includes('aria-label="Vista 3 giorni"'), 'Must render 3gg selector button');
  assert.ok(
    oneDayHtml.includes('aria-label="Tutti gli eventi futuri"') &&
      oneDayHtml.includes('disabled=""') &&
      oneDayHtml.includes('text-slate-400 cursor-not-allowed'),
    'In calendar grid mode, Tutti button must remain visible as disabled gray button'
  );
  assert.ok(oneDayHtml.includes('aria-label="Vista lista"'), 'Must render Lista selector button');
  assert.ok(oneDayHtml.includes('08:00') && oneDayHtml.includes('15:00'), '1gg time-grid must render hour axis');
  assert.ok(oneDayHtml.includes('Oggi'), '1gg time-grid must render Oggi column header');
  assert.ok(oneDayHtml.includes('Lezione Algoritmi'), '1gg view must show today event');
  assert.ok(oneDayHtml.includes('15:00 - 17:00'), '1gg grid block must show time range');
  assert.ok(!oneDayHtml.includes('Consegna Relazione'), '1gg view must exclude tomorrow todo');
  assert.ok(!oneDayHtml.includes('Seminario Reti'), '1gg view must exclude Day +2 event');
  assert.ok(!oneDayHtml.includes('Esame Fisica'), '1gg view must exclude Day +5 event');

  // 3days (3gg time-grid)
  const threeDaysHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: r2Events,
      todos: r2Todos,
      viewMode: '3days',
      referenceDate: refNow,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );

  assert.ok(threeDaysHtml.includes('Oggi') && threeDaysHtml.includes('Domani'), '3gg time-grid must render Oggi and Domani column headers');
  assert.ok(threeDaysHtml.includes('Lezione Algoritmi'), '3gg view must show today event');
  assert.ok(threeDaysHtml.includes('Consegna Relazione'), '3gg view must show tomorrow todo');
  assert.ok(threeDaysHtml.includes('Seminario Reti'), '3gg view must show Day +2 event');
  assert.ok(!threeDaysHtml.includes('>Informatica 1'), '3gg compact grid cells must not render visible course text');
  assert.ok(!threeDaysHtml.includes('>Reti Logiche'), '3gg compact grid cells must not render visible course text');
  assert.ok(!threeDaysHtml.includes('Esame Fisica'), '3gg view must exclude Day +5 event');

  // list (Lista chronological feed without day dividers)
  const listHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: r2Events,
      todos: r2Todos,
      viewMode: 'list',
      referenceDate: refNow,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );

  assert.ok(listHtml.includes('Lezione Algoritmi'), 'list view must show today event');
  assert.ok(listHtml.includes('Consegna Relazione'), 'list view must show tomorrow todo');
  assert.ok(listHtml.includes('Seminario Reti'), 'list view must show Day +2 event');
  assert.ok(listHtml.includes('Esame Fisica'), 'list view must show Day +5 event');
  assert.ok(listHtml.includes('Oggi - ') && listHtml.includes('(tra 3h)'), 'list view must show standard header for today');
  assert.ok(listHtml.includes('Domani'), 'list view must show Domani relative warning');
  assert.ok(listHtml.includes('Tra 2 giorni'), 'list view must show Tra 2 giorni relative warning');
  assert.ok(listHtml.includes('Tra 5 giorni'), 'list view must show Tra 5 giorni relative warning');
  assert.ok(!listHtml.includes('>alta<'), 'list view todo cards must not render priority text badge');
  assert.ok(
    listHtml.indexOf('Lezione Algoritmi') < listHtml.indexOf('Consegna Relazione') &&
      listHtml.indexOf('Consegna Relazione') < listHtml.indexOf('Seminario Reti') &&
      listHtml.indexOf('Seminario Reti') < listHtml.indexOf('Esame Fisica'),
    'list view must render events and todos chronologically'
  );
  console.log('    ✓ 6b: 1gg, 3gg time-grid, and Lista SSR rendering passed.');

  // --- 6c: Interactive Editing of Events & Todos ---
  console.log('  Testing 6c: Interactive Editing of Events & Todos');
  assert.ok(threeDaysHtml.includes('aria-label="Modifica evento"'), 'Event cards must feature accessible edit trigger');
  assert.ok(threeDaysHtml.includes('aria-label="Modifica attività"'), 'Todo cards must feature accessible edit trigger');

  const calendarSource = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  const panelSource = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  assert.ok(panelSource.includes('handleUpdateEvent'), 'UniHubExtensionPanel must implement handleUpdateEvent');
  assert.ok(panelSource.includes('handleUpdateTodo'), 'UniHubExtensionPanel must implement handleUpdateTodo');
  assert.ok(panelSource.includes('onUpdateEvent={handleUpdateEvent}'), 'Panel must forward onUpdateEvent to calendar');
  assert.ok(panelSource.includes('onUpdateTodo={handleUpdateTodo}'), 'Panel must forward onUpdateTodo to calendar');

  assert.ok(calendarSource.includes('Modifica Evento'), 'Calendar source must contain event edit modal title');
  assert.ok(calendarSource.includes('Modifica Attività'), 'Calendar source must contain todo edit modal title');
  assert.ok(calendarSource.includes('handleSaveEditEvent'), 'Calendar source must handle event edit saving');
  assert.ok(calendarSource.includes('handleSaveEditTodo'), 'Calendar source must handle todo edit saving');
  assert.ok(calendarSource.includes('e.stopPropagation()'), 'Button clicks must prevent propagation to avoid conflict');

  console.log('    ✓ 6c: Interactive editing checks passed.');
  console.log('  ✓ Test 6 passed.');
}

// Test 7: Boundary Precision, Malformed Dates, and Tab Separation
console.log('Test 7: Boundary Precision, Malformed Dates, and Tab Separation');
{
  const ReactDOMServer = (await import('react-dom/server')).default;
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');
  const { UniHubExtensionPanel } = await import('../src/components/UniHubExtension/UniHubExtensionPanel');

  const todayRef = new Date(2026, 10, 23, 10, 0, 0);

  // 7a: 1-day mode boundaries: Day 0 [00:00..23:59] included; Day -1 and Day 1 excluded
  console.log('  Testing 7a: 1day boundary precision and empty state');
  const day0StartIso = new Date(2026, 10, 23, 0, 1).toISOString();
  const day0EndIso = new Date(2026, 10, 23, 23, 59).toISOString();
  const prevDayIso = new Date(2026, 10, 22, 23, 59).toISOString();
  const day1Iso = new Date(2026, 10, 24, 0, 1).toISOString();

  assert.strictEqual(isWithinCalendarViewWindow(day0StartIso, '1day', todayRef), true, '1-day mode includes Day 0 start');
  assert.strictEqual(isWithinCalendarViewWindow(day0EndIso, '1day', todayRef), true, '1-day mode includes Day 0 end');
  assert.strictEqual(isWithinCalendarViewWindow(prevDayIso, '1day', todayRef), false, '1-day mode excludes yesterday');
  assert.strictEqual(isWithinCalendarViewWindow(day1Iso, '1day', todayRef), false, '1-day mode excludes Day 1');

  const tomorrowOnlyEvent: CalendarEvent = {
    id: 'ghost-day-1',
    title: 'Evento Domani Fuori Finestra 1gg',
    course: 'Fisica',
    start: day1Iso,
    end: new Date(2026, 10, 24, 2, 0).toISOString(),
    category: 'lezione',
    source: 'unihub'
  };

  const oneDayEmptyHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: [tomorrowOnlyEvent],
      todos: [],
      viewMode: '1day',
      referenceDate: todayRef,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(!oneDayEmptyHtml.includes('Evento Domani Fuori Finestra 1gg'), '1-day view must not render Day 1 event');
  assert.ok(oneDayEmptyHtml.includes('Nessun evento'), '1-day view must show empty state when no items match');
  console.log('    ✓ 7a: 1-day boundary precision passed.');

  // 7b: 3-day mode boundaries: Day 0, Day 1, Day 2 included; Day 3 excluded
  console.log('  Testing 7b: 3days boundary precision');
  const day2EndIso = new Date(2026, 10, 25, 23, 59).toISOString();
  const day3StartIso = new Date(2026, 10, 26, 0, 1).toISOString();

  assert.strictEqual(isWithinCalendarViewWindow(day2EndIso, '3days', todayRef), true, '3-day mode includes Day 2 end');
  assert.strictEqual(isWithinCalendarViewWindow(day3StartIso, '3days', todayRef), false, '3-day mode excludes Day 3 start');

  const day3GhostEvent: CalendarEvent = {
    id: 'ghost-day-3',
    title: 'Evento Giorno 3 Fuori Finestra',
    course: 'Fisica',
    start: day3StartIso,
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
  assert.ok(!threeDaysBoundaryHtml.includes('Evento Giorno 3 Fuori Finestra'), '3-day view must not render Day 3 event');
  assert.ok(threeDaysBoundaryHtml.includes('Nessun evento'), '3-day view must show empty state when only Day 3 event is passed');
  console.log('    ✓ 7b: 3-day boundary precision passed.');

  // 7c: Malformed todo date strings render gracefully
  console.log('  Testing 7c: Malformed todo date handling');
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

  assert.ok(malformedTodoHtml.includes('Tutto il giorno'), 'Calendar must display "Tutto il giorno" for malformed dueDate todo');
  assert.ok(malformedTodoHtml.includes('Compilare Piano di Studi'), 'Calendar must render malformed dueDate todo');
  assert.ok(malformedTodoHtml.includes('aria-label="Modifica attività"'), 'Malformed todo must feature accessible edit button');
  console.log('    ✓ 7c: Malformed todo date handling passed.');

  // 7d: UniHubExtensionPanel default render separates Calendar from To-Do and Clipboard
  console.log('  Testing 7d: UniHubExtensionPanel screen separation');
  const panelHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubExtensionPanel, {
      events: [],
      setEvents: () => {},
      notifications: INITIAL_NOTIFICATIONS,
      setNotifications: () => {},
      todos: [malformedTodo],
      setTodos: () => {},
      snippets: [
        {
          id: 'snip-1',
          label: 'Snippet Test',
          text: 'Testo di prova',
          category: 'Altro',
          createdAt: new Date().toISOString()
        }
      ],
      setSnippets: () => {},
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      setSources: () => {},
      isScanning: false,
      onScanRequest: () => {},
      scanResult: null,
      setScanResult: () => {},
      geminiApiKey: '',
      setGeminiApiKey: () => {},
      onToastMessage: () => {}
    })
  );

  assert.ok(panelHtml.includes('aria-label="Calendario"') && panelHtml.includes('aria-label="To-Do"') && panelHtml.includes('aria-label="Clipboard"'), 'Panel header must render all 3 icon tabs');
  assert.ok(panelHtml.includes('1gg') && panelHtml.includes('3gg') && panelHtml.includes('Lista'), 'Default panel screen must render UnifiedCalendarView with 1gg, 3gg, and Lista');
  assert.ok(!panelHtml.includes('Snippet Test'), 'Default calendar screen must NOT render ClipboardView snippets');
  assert.ok(!panelHtml.includes('aria-label="Nuova attività"'), 'Default calendar screen must NOT render TodoListView');
  console.log('    ✓ 7d: UniHubExtensionPanel screen separation passed.');

  console.log('  ✓ Test 7 passed.');
}

// Test 8: Chrome & Firefox Manifest V3 Extension Configuration
console.log('Test 8: Chrome & Firefox Manifest V3 Extension Configuration');
{
  assert.ok(fs.existsSync('public/manifest.json'), 'public/manifest.json must exist');
  assert.ok(fs.existsSync('public/manifest.firefox.json'), 'public/manifest.firefox.json must exist');
  assert.ok(fs.existsSync('public/manifest.chrome.json'), 'public/manifest.chrome.json must exist');

  const ffManifest = JSON.parse(fs.readFileSync('public/manifest.firefox.json', 'utf-8'));
  const crManifest = JSON.parse(fs.readFileSync('public/manifest.chrome.json', 'utf-8'));

  // Firefox checks
  assert.strictEqual(ffManifest.manifest_version, 3, 'Firefox manifest version must be 3 (MV3)');
  assert.ok(ffManifest.name.includes('UniHub'), 'Firefox manifest name must contain UniHub');
  assert.strictEqual(ffManifest.sidebar_action?.default_panel, 'sidepanel.html', 'Firefox sidebar_action must point to sidepanel.html');
  assert.ok(!ffManifest.action?.default_popup, 'Firefox action must NOT define default_popup to avoid floating popup');
  assert.ok(ffManifest.browser_specific_settings?.gecko?.id, 'Firefox requires browser_specific_settings.gecko.id');
  assert.ok(!ffManifest.permissions.includes('sidePanel'), 'Firefox permissions must NOT include sidePanel');
  assert.ok(ffManifest.permissions.includes('storage') && ffManifest.permissions.includes('activeTab'), 'Firefox permissions must include storage and activeTab');

  // Chrome checks
  assert.strictEqual(crManifest.manifest_version, 3, 'Chrome manifest version must be 3 (MV3)');
  assert.strictEqual(crManifest.side_panel?.default_path, 'sidepanel.html', 'Chrome side_panel must point to sidepanel.html');
  assert.strictEqual(crManifest.background?.service_worker, 'background.js', 'Chrome background service_worker must be background.js');
  assert.ok(crManifest.permissions.includes('sidePanel'), 'Chrome permissions must include sidePanel');

  // Verify icon and script files
  assert.ok(fs.existsSync('public/background.js'), 'public/background.js must exist');
  assert.ok(fs.existsSync('public/content.js'), 'public/content.js must exist');
  assert.ok(fs.existsSync('sidepanel.html'), 'sidepanel.html entry point must exist');
  for (const size of [16, 32, 48, 128]) {
    assert.ok(fs.existsSync(`public/icons/icon-${size}.png`), `public/icons/icon-${size}.png must exist`);
  }

  console.log('  ✓ Test 8 passed: Chrome & Firefox Manifest V3 configuration verified.');
}

// Test 9: Storage Persistence and Initial Load Guard Verification
console.log('Test 9: Storage Persistence and Initial Load Guard Verification');
{
  const extAppCode = fs.readFileSync('src/ExtensionApp.tsx', 'utf-8');
  assert.ok(extAppCode.includes('getInitialStorageItem'), 'ExtensionApp must use getInitialStorageItem for synchronous state initialization');
  assert.ok(extAppCode.includes('isLoadedRef'), 'ExtensionApp must guard storage write effects with isLoadedRef to prevent overwriting saved data on mount');
  assert.ok(extAppCode.includes('if (!isLoadedRef.current) return'), 'ExtensionApp write effects must return early before storage is loaded');

  const { getInitialStorageItem } = await import('../src/utils/extensionStorage');
  const fallback = getInitialStorageItem('non_existent_key_test', { test: 123 });
  assert.deepStrictEqual(fallback, { test: 123 }, 'getInitialStorageItem must return default value when key does not exist');

  console.log('  ✓ Test 9 passed: Storage persistence and initial load guards verified.');
}

// Test 10: Complete Refactor Verification (CSP, Urgency Theme, Duration Chips, Inline Filters, Clipboard & 3-Day View)
console.log('Test 10: Complete Refactor Verification');
{
  const fs = await import('node:fs');
  const { getUrgencyTheme, formatItalianDateTime, formatItalianDate } = await import('../src/utils/timeUtils');

  // 10a: CSP Compliance
  const indexHtml = fs.readFileSync('index.html', 'utf-8');
  assert.ok(!indexHtml.includes('accounts.google.com/gsi/client'), 'index.html must not load remote Google Identity script violating MV3 CSP');

  // 10b: Visual Urgency & Importance Scale Verification (<=1gg: rosso, <=3gg: giallo, >3gg: neutro)
  const refNow = new Date(2026, 10, 23, 10, 0, 0);
  const criticalDate = new Date(2026, 10, 23, 10, 45, 0).toISOString(); // +45 min (within 1 hour)
  const todayDate = new Date(2026, 10, 23, 15, 0, 0).toISOString(); // +5 hours (today -> <=1gg -> rosso)
  const within3DaysDate = new Date(2026, 10, 25, 10, 0, 0).toISOString(); // +2 days (<=3gg -> giallo)
  const futureDate = new Date(2026, 10, 28, 10, 0, 0).toISOString(); // +5 days (>3gg -> neutro)

  const uCrit = getUrgencyTheme(criticalDate, refNow);
  const uToday = getUrgencyTheme(todayDate, refNow);
  const u3Days = getUrgencyTheme(within3DaysDate, refNow);
  const uFuture = getUrgencyTheme(futureDate, refNow);

  // <= 1gg must be red (critical)
  assert.strictEqual(uCrit.theme, 'critical', 'Event within 1 hour must have critical urgency');
  assert.ok(uCrit.cardAccent.includes('border-rose-'), 'Critical urgency must use rose accent');
  assert.strictEqual(uToday.theme, 'critical', 'Event today (<= 1gg) must have critical (red) urgency');
  assert.ok(uToday.cardAccent.includes('border-rose-'), 'Today urgency must use rose accent');
  assert.ok(uToday.pillClass.includes('text-rose-950') && uToday.pillClass.includes('bg-rose-100'), 'Critical urgency must use high-contrast WCAG AA rose');

  // <= 3gg must be yellow/amber
  assert.strictEqual(u3Days.theme, 'today', 'Event within 3 days must have yellow/amber urgency');
  assert.ok(u3Days.cardAccent.includes('border-amber-'), '3-day urgency must use amber accent');
  assert.ok(u3Days.pillClass.includes('text-amber-950') && u3Days.pillClass.includes('bg-amber-100'), '3-day urgency must use high-contrast WCAG AA amber');

  // > 3gg must be neutral
  assert.strictEqual(uFuture.theme, 'neutral', 'Event in +5 days must have neutral urgency (not red)');
  assert.ok(uFuture.pillClass.includes('text-slate-900') && uFuture.pillClass.includes('bg-slate-100'), 'Neutral urgency must use slate colors');

  // Priority Flag styles match the event deadline's urgency theme:
  // "le flag URGENTE e IMPORTANTE devono rispecchiare il colore già definito dell'evento"
  const { getPriorityFlagStyle } = await import('../src/utils/timeUtils');

  // Scadenza <= 1gg (rosso): sia urgente che importante sono rossi
  const flagStyle1Day = getPriorityFlagStyle(uToday.theme);
  assert.ok(flagStyle1Day.badgeClass.includes('border-rose-') && flagStyle1Day.badgeClass.includes('text-rose-950'), 'Deadline <=1gg flag must be red (e.g. importante scade entro 1gg -> rosso)');

  // Scadenza <= 3gg (giallo): sia urgente che importante sono gialli
  const flagStyle3Days = getPriorityFlagStyle(u3Days.theme);
  assert.ok(flagStyle3Days.badgeClass.includes('border-amber-') && flagStyle3Days.badgeClass.includes('text-amber-950'), 'Deadline <=3gg flag must be yellow (e.g. urgente scade entro 3gg -> giallo)');

  // Scadenza > 3gg (neutro): i flag sono neutri (slate)
  const flagStyleFuture = getPriorityFlagStyle(uFuture.theme);
  assert.ok(flagStyleFuture.badgeClass.includes('border-slate-'), 'Deadline >3gg flag must be neutral slate');
  assert.ok(flagStyle1Day.alertIconClass.includes('text-rose-700'), 'AlertTriangle icon class must be red for <=1gg');
  assert.ok(flagStyle3Days.alertIconClass.includes('text-amber-600'), 'AlertTriangle icon class must be amber for <=3gg');

  // Calendar Event Header format tests
  const { formatCalendarEventHeader } = await import('../src/utils/timeUtils');
  const hToday = formatCalendarEventHeader(todayDate, refNow);
  assert.ok(hToday.label.includes('Oggi - 15:00 (tra 5h)'), 'Header <=1gg format: Oggi - 15:00 (tra 5h)');
  const h3Days = formatCalendarEventHeader(within3DaysDate, refNow);
  assert.strictEqual(h3Days.label, 'Tra 2 giorni - 10:00', 'Header <=7gg format: Tra 2 giorni - 10:00');
  const hNextWeek = formatCalendarEventHeader(new Date(2026, 10, 30, 14, 0, 0).toISOString(), refNow); // +7 days
  assert.strictEqual(hNextWeek.label, 'Tra 7 giorni - 14:00');
  const h2Weeks = formatCalendarEventHeader(new Date(2026, 11, 4, 15, 30, 0).toISOString(), refNow); // +11 days
  assert.strictEqual(h2Weeks.label, 'Prossima settimana - 15:30');
  const hThisMonth = formatCalendarEventHeader(new Date(2026, 11, 15, 11, 0, 0).toISOString(), refNow); // +22 days
  assert.strictEqual(hThisMonth.label, 'Questo mese - 11:00');
  const hFutureMonths = formatCalendarEventHeader(new Date(2027, 0, 15, 9, 30, 0).toISOString(), refNow); // >30 days
  assert.strictEqual(hFutureMonths.label, 'Prossimi mesi - 09:30');
  assert.strictEqual(hFutureMonths.isFutureMonths, true, 'isFutureMonths must be true for events >30 days');

  // 10c: Italian Date Formatting & Parsing (gg-mm-aa)
  const { formatIsoToItalianDate, formatIsoToItalianDateTime, parseItalianDateTimeInput, parseItalianDateToYyyyMmDd } = await import('../src/utils/timeUtils');
  assert.strictEqual(formatItalianDate(futureDate), '28/11/2026', 'formatItalianDate must output dd/mm/yyyy');
  assert.strictEqual(formatItalianDateTime(todayDate), '23/11/2026 · 15:00', 'formatItalianDateTime must output dd/mm/yyyy · HH:mm in 24h format');
  assert.strictEqual(formatIsoToItalianDate(futureDate), '28-11-26', 'formatIsoToItalianDate must output dd-mm-aa');
  assert.strictEqual(formatIsoToItalianDateTime(todayDate), '23-11-26, 15:00', 'formatIsoToItalianDateTime must output dd-mm-aa, HH:mm');
  assert.strictEqual(parseItalianDateToYyyyMmDd('05-11-26'), '2026-11-05', 'parseItalianDateToYyyyMmDd must parse 05-11-26 to 2026-11-05');
  const parsedIso = parseItalianDateTimeInput('05-11-26, 15:00');
  assert.ok(parsedIso && parsedIso.includes('2026-11-05'), 'parseItalianDateTimeInput must parse 05-11-26, 15:00 to 2026-11-05');

  // 10d: Source code checks for Duration Chips, In-line Filters, Clipboard features, and Time Grid Auto-scroll
  const calendarCode = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  assert.ok(calendarCode.includes('Durata / Ora Fine'), 'UnifiedCalendarView must feature Durata / Ora Fine label');
  assert.ok(calendarCode.includes('30 min') && calendarCode.includes('1h') && calendarCode.includes('2h'), 'UnifiedCalendarView must provide 30m / 1h / 2h duration chips');
  assert.ok(calendarCode.includes('Personalizzata'), 'UnifiedCalendarView must provide Personalizzata option for custom end time');
  assert.ok(calendarCode.includes('timeGridScrollRef'), 'UnifiedCalendarView must feature scrollable time grid viewport with ref');
  assert.ok(calendarCode.includes('scrollTo'), 'UnifiedCalendarView must automatically scroll to current hour');
  assert.ok(calendarCode.includes('placeholder="05/11/26"'), 'UnifiedCalendarView must ask for date in gg/mm/aa format');
  assert.ok(calendarCode.includes('Prossimi mesi'), 'UnifiedCalendarView must feature Prossimi mesi collapsible section for >30gg');

  const todoCode = fs.readFileSync('src/components/UniHubExtension/TodoListView.tsx', 'utf-8');
  assert.ok(todoCode.includes('Tutti') && todoCode.includes('Da fare') && todoCode.includes('Fatti'), 'TodoListView must feature in-line segmented filter with Tutti, Da fare, Fatti');
  assert.ok(todoCode.includes('sortedTodos'), 'TodoListView must sort tasks by urgency with completed at bottom');
  assert.ok(todoCode.includes('Scadenza (gg/mm/aa)'), 'TodoListView must ask for deadline in gg/mm/aa format');
  assert.ok(todoCode.includes('applyItalianSlashDateInputWithCaret') && todoCode.includes('formatItalianSlashDate(now)'), 'TodoListView must prefill today slash date and use caret-preserving auto-slash input');

  const clipboardCode = fs.readFileSync('src/components/UniHubExtension/ClipboardView.tsx', 'utf-8');
  assert.ok(clipboardCode.includes('role="button"'), 'ClipboardView card must be clickable to copy');
  assert.ok(clipboardCode.includes('••••'), 'ClipboardView must support sensitive data masking');
  assert.ok(clipboardCode.includes('Espandi') && clipboardCode.includes('Riduci'), 'ClipboardView must feature expandable text preview');

  const aiScanCode = fs.readFileSync('src/components/UniHubExtension/AiScanReviewModal.tsx', 'utf-8');
  assert.ok(aiScanCode.includes('Data Inizio (gg-mm-aa)'), 'AiScanReviewModal must feature Data Inizio in gg-mm-aa format');
  assert.ok(!aiScanCode.includes('{formatItalianDateTime(evt.start)}'), 'AiScanReviewModal must NOT repeat date in header row above input field');

  // 10e: Native Extension OAuth & Expired Event Filtering in List View
  const { isEventExpired } = await import('../src/utils/timeUtils');
  const nowForExp = new Date(2026, 10, 30, 13, 14, 0); // 13:14
  assert.strictEqual(
    isEventExpired({ start: '2026-11-30T04:09:00', end: '2026-11-30T06:09:00' }, nowForExp),
    true,
    'Event finished in morning must be expired'
  );
  assert.strictEqual(
    isEventExpired({ start: '2026-11-30T15:30:00' }, nowForExp),
    false,
    'Event in future today must not be expired'
  );
  assert.strictEqual(
    isEventExpired({ start: '2026-11-30T12:30:00', end: '2026-11-30T14:30:00' }, nowForExp),
    false,
    'Ongoing event must not be expired'
  );

  // SSR test: UnifiedCalendarView in list mode excludes expired events
  const React = (await import('react')).default;
  const ReactDOMServer = (await import('react-dom/server')).default;
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');
  const mixedEvents = [
    {
      id: 'exp1',
      title: 'Lezione Basi di Dati (Scaduta)',
      start: '2026-11-30T04:09:00',
      end: '2026-11-30T06:09:00',
      category: 'lezione' as const,
      source: 'unihub' as const
    },
    {
      id: 'fut1',
      title: 'Esercitazione Futura',
      start: '2026-11-30T15:30:00',
      end: '2026-11-30T17:30:00',
      category: 'lezione' as const,
      source: 'unihub' as const
    }
  ];
  const listRenderHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: mixedEvents,
      viewMode: 'list',
      referenceDate: nowForExp,
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(!listRenderHtml.includes('Lezione Basi di Dati (Scaduta)'), 'Expired event must NOT be shown in list view');
  assert.ok(listRenderHtml.includes('Esercitazione Futura'), 'Upcoming event must be shown in list view');

  // Verify manifest permissions for native OAuth
  const chromeManifestJson = JSON.parse(fs.readFileSync('public/manifest.chrome.json', 'utf-8'));
  const firefoxManifestJson = JSON.parse(fs.readFileSync('public/manifest.firefox.json', 'utf-8'));
  assert.ok(chromeManifestJson.permissions.includes('identity'), 'Chrome manifest must include identity permission');
  assert.ok(firefoxManifestJson.permissions.includes('identity'), 'Firefox manifest must include identity permission');

  const gcalCode = fs.readFileSync('src/utils/googleCalendar.ts', 'utf-8');
  assert.ok(gcalCode.includes('launchWebAuthFlow'), 'googleCalendar.ts must implement launchWebAuthFlow');
  assert.ok(gcalCode.includes('getExtensionOAuthRedirectUri'), 'googleCalendar.ts must export getExtensionOAuthRedirectUri');

  console.log('  ✓ Test 10 passed: Complete refactor suite verified (CSP, Urgency, Duration chips, In-line filters, Clipboard, 3-Day Grid, Native OAuth, Expired Event Filtering).');
}

// Test 11: Header Pomodoro Timer (Helpers, Lifecycle, Conditional Rendering)
console.log('Test 11: Header Pomodoro Timer (Helpers, Lifecycle, Conditional Rendering)');
{
  const ReactDOMServer = (await import('react-dom/server')).default;
  const {
    POMODORO_DEFAULT_SECONDS,
    createInitialPomodoroState,
    startPomodoro,
    stopPomodoro,
    togglePomodoro,
    tickPomodoro,
    pomodoroReducer,
    formatPomodoroTime,
    getPomodoroProgress
  } = await import('../src/utils/pomodoro');
  const { UniHubHeader } = await import('../src/components/UniHubExtension/UniHubHeader');

  // 11a: Pure Pomodoro helper & reducer lifecycle verification
  assert.strictEqual(POMODORO_DEFAULT_SECONDS, 1500, 'POMODORO_DEFAULT_SECONDS must be 1500 (25 minutes)');

  const initial = createInitialPomodoroState();
  assert.deepStrictEqual(initial, {
    isRunning: false,
    remainingSeconds: 1500,
    totalSeconds: 1500
  });

  const started = startPomodoro();
  assert.deepStrictEqual(started, {
    isRunning: true,
    remainingSeconds: 1500,
    totalSeconds: 1500
  });

  // Stopped tick is a no-op
  assert.deepStrictEqual(tickPomodoro(initial), initial, 'tickPomodoro must be a no-op when stopped');

  // Running tick decrements by 1
  const ticked = tickPomodoro(started);
  assert.deepStrictEqual(ticked, {
    isRunning: true,
    remainingSeconds: 1499,
    totalSeconds: 1500
  });

  // Completion at 1 -> stops at 0 remainingSeconds
  const completed = tickPomodoro({
    isRunning: true,
    remainingSeconds: 1,
    totalSeconds: 1500
  });
  assert.deepStrictEqual(completed, {
    isRunning: false,
    remainingSeconds: 0,
    totalSeconds: 1500
  });

  // Stop & toggle
  const stopped = stopPomodoro(1500);
  assert.deepStrictEqual(stopped, initial);
  assert.deepStrictEqual(togglePomodoro(initial), started, 'togglePomodoro from stopped must start');
  assert.deepStrictEqual(togglePomodoro(ticked), initial, 'togglePomodoro from running must stop and reset');

  // Reducer actions
  const rStarted = pomodoroReducer(initial, { type: 'START' });
  assert.deepStrictEqual(rStarted, started);
  const rTicked = pomodoroReducer(rStarted, { type: 'TICK' });
  assert.deepStrictEqual(rTicked, ticked);
  const rStopped = pomodoroReducer(rTicked, { type: 'STOP' });
  assert.deepStrictEqual(rStopped, initial);
  const rToggledOn = pomodoroReducer(initial, { type: 'TOGGLE' });
  assert.deepStrictEqual(rToggledOn, started);
  const rToggledOff = pomodoroReducer(rToggledOn, { type: 'TOGGLE' });
  assert.deepStrictEqual(rToggledOff, initial);

  // Formatting & progress
  assert.strictEqual(formatPomodoroTime(1500), '25:00');
  assert.strictEqual(formatPomodoroTime(65), '01:05');
  assert.strictEqual(formatPomodoroTime(0), '00:00');
  assert.strictEqual(formatPomodoroTime(-12), '00:00');

  assert.strictEqual(getPomodoroProgress(1500, 1500), 0);
  assert.strictEqual(getPomodoroProgress(900, 1500), 40);
  assert.strictEqual(getPomodoroProgress(750, 1500), 50);
  assert.strictEqual(getPomodoroProgress(0, 1500), 100);
  assert.strictEqual(getPomodoroProgress(500, 0), 0);

  console.log('  ✓ 11a: Pure Pomodoro helpers, reducer, formatting, and progress passed.');

  // 11b: UniHubHeader SSR conditional rendering & layout placement
  const baseHeaderProps = {
    activeScreen: 'calendar' as const,
    setActiveScreen: () => {},
    onScanRequest: () => {},
    isScanning: false,
    sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
    onOpenSources: () => {},
    unreadNotificationsCount: 0,
    pendingTodosCount: 0
  };

  // Stopped state
  const stoppedHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, baseHeaderProps)
  ).replace(/<!--[\s\S]*?-->/g, '');

  assert.ok(stoppedHtml.includes('data-testid="pomodoro-tomato-button"'), 'Header must render Pomodoro tomato button');
  assert.ok(stoppedHtml.includes('rounded-full'), 'Pomodoro tomato button must be circular (rounded-full)');
  assert.ok(stoppedHtml.includes('<svg'), 'Pomodoro tomato button must include inline SVG');
  assert.ok(stoppedHtml.includes('aria-label="Avvia timer Pomodoro"'), 'Stopped tomato button must advertise start label');
  assert.ok(stoppedHtml.includes('aria-pressed="false"'), 'Stopped tomato button must have aria-pressed="false"');
  assert.ok(!stoppedHtml.includes('data-testid="pomodoro-progress"'), 'Centered Pomodoro progress must NOT render when stopped');
  assert.ok(!stoppedHtml.includes('role="progressbar"'), 'Progressbar must NOT render when stopped');
  assert.ok(!stoppedHtml.includes('25:00'), 'Countdown 25:00 must NOT render when stopped');

  // Running state (controlled prop)
  const runningHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      ...baseHeaderProps,
      pomodoroState: { isRunning: true, remainingSeconds: 900, totalSeconds: 1500 }
    })
  ).replace(/<!--[\s\S]*?-->/g, '');

  assert.ok(runningHtml.includes('aria-label="Ferma timer Pomodoro"'), 'Running tomato button must advertise stop label');
  assert.ok(runningHtml.includes('aria-pressed="true"'), 'Running tomato button must have aria-pressed="true"');
  assert.ok(runningHtml.includes('data-testid="pomodoro-progress"'), 'Centered Pomodoro progress must render when running');
  assert.ok(runningHtml.includes('15:00'), 'Running Pomodoro progress must show formatted countdown 15:00');
  assert.ok(runningHtml.includes('role="progressbar"'), 'Running Pomodoro progress must render progressbar');
  assert.ok(runningHtml.includes('aria-valuenow="40"'), 'Running Pomodoro progressbar must expose aria-valuenow="40"');
  assert.ok(/width:\s*40%/.test(runningHtml), 'Running Pomodoro progress bar fill must have 40% width');

  const uniHubIdx = runningHtml.indexOf('UniHub');
  const progressIdx = runningHtml.indexOf('data-testid="pomodoro-progress"');
  const scanIdx = runningHtml.indexOf('>SCAN<');
  const tomatoIdx = runningHtml.indexOf('data-testid="pomodoro-tomato-button"');
  assert.ok(
    uniHubIdx >= 0 && progressIdx > uniHubIdx && scanIdx > progressIdx,
    'Centered Pomodoro progress section must appear strictly between UniHub and SCAN'
  );
  assert.ok(
    tomatoIdx > scanIdx,
    'Pomodoro tomato button must appear on the right side after SCAN'
  );

  // Uncontrolled initialPomodoroState running check
  const initialRunningHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      ...baseHeaderProps,
      initialPomodoroState: { isRunning: true, remainingSeconds: 750, totalSeconds: 1500 }
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(initialRunningHtml.includes('12:30'), 'Uncontrolled initialPomodoroState must render countdown 12:30');
  assert.ok(initialRunningHtml.includes('aria-valuenow="50"'), 'Uncontrolled initialPomodoroState must render 50% progress');

  // Stop / reset state
  const resetHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      ...baseHeaderProps,
      pomodoroState: stopPomodoro(1500)
    })
  ).replace(/<!--[\s\S]*?-->/g, '');

  assert.ok(!resetHtml.includes('data-testid="pomodoro-progress"'), 'Centered Pomodoro progress must disappear after stop/reset');
  assert.ok(!resetHtml.includes('role="progressbar"'), 'Progressbar must disappear after stop/reset');
  assert.ok(!resetHtml.includes('25:00'), 'Countdown must disappear after stop/reset');
  assert.ok(resetHtml.includes('aria-label="Avvia timer Pomodoro"'), 'Start aria-label must be restored after stop/reset');

  console.log('  ✓ 11b: UniHubHeader SSR Pomodoro conditional rendering & placement passed.');
  console.log('  ✓ Test 11 passed.');
}

// Test 12: Installable PWA Assets, SW Guard & Extension Build Isolation
console.log('Test 12: Installable PWA Assets, SW Guard & Extension Build Isolation');
{
  const path = await import('node:path');
  const { execFileSync } = await import('node:child_process');

  // 12a: Source PWA assets & PNG validation
  assert.ok(fs.existsSync('public/manifest.webmanifest'), 'public/manifest.webmanifest must exist');
  const pwaManifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf-8'));
  assert.ok(typeof pwaManifest.name === 'string' && pwaManifest.name.includes('UniHub'), 'PWA manifest name must include UniHub');
  assert.strictEqual(pwaManifest.short_name, 'UniHub', 'PWA manifest short_name must be UniHub');
  assert.strictEqual(pwaManifest.start_url, '/', 'PWA manifest start_url must be /');
  assert.strictEqual(pwaManifest.scope, '/', 'PWA manifest scope must be /');
  assert.strictEqual(pwaManifest.display, 'standalone', 'PWA manifest display must be standalone');
  assert.strictEqual(pwaManifest.theme_color, '#1d4ed8', 'PWA manifest theme_color must be #1d4ed8');
  assert.strictEqual(pwaManifest.background_color, '#f8fafc', 'PWA manifest background_color must be #f8fafc');
  assert.ok(Array.isArray(pwaManifest.icons), 'PWA manifest must define icons array');
  assert.ok(
    pwaManifest.icons.some((ic: any) => ic.sizes === '192x192' && ic.type === 'image/png' && ic.src === '/icons/icon-192.png'),
    'PWA manifest must declare 192x192 PNG icon'
  );
  assert.ok(
    pwaManifest.icons.some((ic: any) => ic.sizes === '512x512' && ic.type === 'image/png' && ic.src === '/icons/icon-512.png'),
    'PWA manifest must declare 512x512 PNG icon'
  );

  // Preserve MV3 extension manifest.json
  assert.ok(fs.existsSync('public/manifest.json'), 'public/manifest.json must still exist');
  const legacyExtManifest = JSON.parse(fs.readFileSync('public/manifest.json', 'utf-8'));
  assert.strictEqual(legacyExtManifest.manifest_version, 3, 'public/manifest.json must remain MV3');

  // Validate generated 192x192 & 512x512 RGBA PNG headers
  for (const size of [192, 512]) {
    const iconPath = path.join('public', 'icons', `icon-${size}.png`);
    assert.ok(fs.existsSync(iconPath), `${iconPath} must exist`);
    const buf = fs.readFileSync(iconPath);
    assert.strictEqual(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${iconPath} must have valid PNG signature`);
    assert.strictEqual(buf.readUInt32BE(16), size, `${iconPath} width must be ${size}`);
    assert.strictEqual(buf.readUInt32BE(20), size, `${iconPath} height must be ${size}`);
    assert.strictEqual(buf[24], 8, `${iconPath} bit depth must be 8`);
    assert.strictEqual(buf[25], 6, `${iconPath} color type must be 6 (RGBA)`);
  }
  console.log('  ✓ 12a: PWA manifest and 192x192 / 512x512 RGBA PNG icons verified.');

  // 12b: Service Worker & Registration Guard
  assert.ok(fs.existsSync('public/sw.js'), 'public/sw.js must exist');
  const swCode = fs.readFileSync('public/sw.js', 'utf-8');
  assert.ok(swCode.includes('CACHE_NAME'), 'sw.js must define CACHE_NAME');
  assert.ok(swCode.includes("'install'") && swCode.includes('skipWaiting()'), 'sw.js must handle install and skipWaiting()');
  assert.ok(swCode.includes("'activate'") && swCode.includes('clients.claim()'), 'sw.js must handle activate and clients.claim()');
  assert.ok(swCode.includes("'fetch'"), 'sw.js must handle fetch events');
  assert.ok(swCode.includes("startsWith('/api/')"), 'sw.js must bypass /api/* requests');
  assert.ok(swCode.includes("'/sidepanel.html'"), 'sw.js must bypass /sidepanel.html');
  assert.ok(swCode.includes("'/index.html'"), 'sw.js must provide /index.html offline fallback');

  const mainTsx = fs.readFileSync('src/main.tsx', 'utf-8');
  assert.ok(mainTsx.includes("'serviceWorker' in navigator"), 'src/main.tsx must feature-detect navigator.serviceWorker');
  assert.ok(
    mainTsx.includes("window.location.protocol === 'http:'") && mainTsx.includes("window.location.protocol === 'https:'"),
    'src/main.tsx must guard SW registration strictly to http: / https: protocols'
  );
  assert.ok(mainTsx.includes("'/sw.js'"), 'src/main.tsx must register /sw.js');

  const sidepanelTsx = fs.readFileSync('src/sidepanel.tsx', 'utf-8');
  const extensionAppTsx = fs.readFileSync('src/ExtensionApp.tsx', 'utf-8');
  assert.ok(!sidepanelTsx.includes('serviceWorker'), 'src/sidepanel.tsx must NOT register serviceWorker');
  assert.ok(!extensionAppTsx.includes('serviceWorker'), 'src/ExtensionApp.tsx must NOT register serviceWorker');
  console.log('  ✓ 12b: Service worker and protocol-guarded registration verified.');

  // 12c: HTML Entrypoint Isolation
  const indexHtml = fs.readFileSync('index.html', 'utf-8');
  assert.ok(indexHtml.includes('manifest.webmanifest'), 'index.html must link manifest.webmanifest');
  assert.ok(indexHtml.includes('apple-touch-icon'), 'index.html must declare apple-touch-icon');
  assert.ok(indexHtml.includes('theme-color'), 'index.html must declare theme-color');
  assert.ok(!indexHtml.includes('accounts.google.com/gsi/client'), 'index.html must not load accounts.google.com/gsi/client');

  const sidepanelHtml = fs.readFileSync('sidepanel.html', 'utf-8');
  assert.ok(!sidepanelHtml.includes('manifest.webmanifest'), 'sidepanel.html must NOT link PWA manifest.webmanifest');
  assert.ok(!sidepanelHtml.includes('sw.js') && !sidepanelHtml.includes('serviceWorker'), 'sidepanel.html must NOT reference sw.js or serviceWorker');
  console.log('  ✓ 12c: HTML entrypoint isolation verified.');

  // 12d: Standalone-safe built dist/, dist-chrome/, dist-firefox/ verification
  const expectedBuiltFiles = [
    'dist/index.html',
    'dist/manifest.webmanifest',
    'dist/sw.js',
    'dist/icons/icon-192.png',
    'dist/icons/icon-512.png',
    'dist-chrome/manifest.json',
    'dist-firefox/manifest.json'
  ];
  const pwaSources = [
    'index.html',
    'public/manifest.webmanifest',
    'public/sw.js',
    'src/main.tsx',
    'scripts/prepare-extension.js'
  ];
  let needsBuild = expectedBuiltFiles.some((f) => !fs.existsSync(f));
  if (!needsBuild) {
    const distIndexHtml = fs.readFileSync('dist/index.html', 'utf-8');
    if (!distIndexHtml.includes('manifest.webmanifest')) {
      needsBuild = true;
    } else {
      const distMtime = fs.statSync('dist/index.html').mtimeMs;
      if (pwaSources.some((src) => fs.statSync(src).mtimeMs > distMtime)) {
        needsBuild = true;
      }
    }
  }
  if (needsBuild) {
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { stdio: 'pipe' });
    execFileSync(process.execPath, ['scripts/prepare-extension.js'], { stdio: 'pipe' });
  }

  // Verify dist/ PWA artifacts
  const distIndex = fs.readFileSync('dist/index.html', 'utf-8');
  assert.ok(distIndex.includes('manifest.webmanifest'), 'dist/index.html must link manifest.webmanifest');
  assert.ok(fs.existsSync('dist/sidepanel.html'), 'dist/sidepanel.html must exist');
  const distManifest = JSON.parse(fs.readFileSync('dist/manifest.webmanifest', 'utf-8'));
  assert.strictEqual(distManifest.display, 'standalone', 'dist/manifest.webmanifest must have display standalone');
  assert.ok(fs.existsSync('dist/sw.js'), 'dist/sw.js must exist');
  assert.ok(fs.existsSync('dist/icons/icon-192.png'), 'dist/icons/icon-192.png must exist');
  assert.ok(fs.existsSync('dist/icons/icon-512.png'), 'dist/icons/icon-512.png must exist');

  // Verify dist-chrome/ & dist-firefox/ MV3 isolation
  const distChromeManifest = JSON.parse(fs.readFileSync('dist-chrome/manifest.json', 'utf-8'));
  const distFirefoxManifest = JSON.parse(fs.readFileSync('dist-firefox/manifest.json', 'utf-8'));
  assert.strictEqual(distChromeManifest.manifest_version, 3, 'dist-chrome/manifest.json must be MV3');
  assert.strictEqual(distChromeManifest.side_panel?.default_path, 'sidepanel.html', 'dist-chrome must keep side_panel');
  assert.strictEqual(distFirefoxManifest.manifest_version, 3, 'dist-firefox/manifest.json must be MV3');
  assert.strictEqual(distFirefoxManifest.sidebar_action?.default_panel, 'sidepanel.html', 'dist-firefox must keep sidebar_action');

  for (const extDir of ['dist-chrome', 'dist-firefox']) {
    assert.ok(fs.existsSync(path.join(extDir, 'sidepanel.html')), `${extDir}/sidepanel.html must exist`);
    assert.ok(fs.existsSync(path.join(extDir, 'background.js')), `${extDir}/background.js must exist`);
    assert.ok(fs.existsSync(path.join(extDir, 'content.js')), `${extDir}/content.js must exist`);
    for (const s of [16, 32, 48, 128]) {
      assert.ok(fs.existsSync(path.join(extDir, 'icons', `icon-${s}.png`)), `${extDir}/icons/icon-${s}.png must exist`);
    }
    for (const stripped of ['manifest.webmanifest', 'sw.js', path.join('icons', 'icon-192.png'), path.join('icons', 'icon-512.png')]) {
      assert.ok(!fs.existsSync(path.join(extDir, stripped)), `${extDir} must strip web-only PWA file ${stripped}`);
    }
  }
  console.log('  ✓ 12d: Built dist/ PWA artifacts and dist-chrome/dist-firefox extension isolation verified.');
  console.log('  ✓ Test 12 passed.');
}

// Test 13: Mobile Sidebar View & Narrow-Viewport Overflow Safety
console.log('Test 13: Mobile Sidebar View & Narrow-Viewport Overflow Safety');
{
  const ReactDOMServer = (await import('react-dom/server')).default;
  const {
    App,
    MOBILE_BREAKPOINT_PX,
    isMobileViewport,
    detectMobileSidebarMode
  } = await import('../src/App');
  const { SourcesModal } = await import('../src/components/UniHubExtension/SourcesModal');
  const { UniHubHeader } = await import('../src/components/UniHubExtension/UniHubHeader');

  // 13a: App mobile sidebar helpers & SSR rendering
  assert.strictEqual(MOBILE_BREAKPOINT_PX, 768, 'MOBILE_BREAKPOINT_PX must be 768');
  assert.strictEqual(isMobileViewport(320, false), true, '320px must use mobile sidebar view');
  assert.strictEqual(isMobileViewport(360, false), true, '360px must use mobile sidebar view');
  assert.strictEqual(isMobileViewport(375, false), true, '375px must use mobile sidebar view');
  assert.strictEqual(isMobileViewport(767, false), true, '767px must use mobile sidebar view');
  assert.strictEqual(isMobileViewport(768, false), false, '768px must use desktop simulator view');
  assert.strictEqual(isMobileViewport(1280, false), false, '1280px must use desktop simulator view');
  assert.strictEqual(isMobileViewport(1024, true), true, 'Standalone PWA must use mobile sidebar view');
  assert.strictEqual(detectMobileSidebarMode(), false, 'detectMobileSidebarMode must be SSR-safe when window is undefined');

  const mobileAppHtml = ReactDOMServer.renderToString(
    React.createElement(App, { initialIsMobile: true })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(mobileAppHtml.includes('data-layout-mode="mobile-sidebar"'), 'Mobile App must render data-layout-mode="mobile-sidebar"');
  assert.ok(mobileAppHtml.includes('h-[100dvh]'), 'Mobile App must use dynamic viewport height h-[100dvh]');
  assert.ok(mobileAppHtml.includes('aria-label="Pannello Estensione UniHub"'), 'Mobile App must render UniHubExtensionPanel');
  assert.ok(mobileAppHtml.includes('data-testid="pomodoro-tomato-button"'), 'Mobile App header must include Pomodoro button');
  assert.ok(mobileAppHtml.includes('>SCAN<'), 'Mobile App header must include SCAN button');
  assert.ok(!mobileAppHtml.includes('Simulatore Browser Universitario'), 'Mobile App must NOT render desktop simulator banner');
  assert.ok(!mobileAppHtml.includes('Sistema Operativo'), 'Mobile App must NOT render desktop status badge');
  assert.ok(!mobileAppHtml.includes('elearning.unipi.it'), 'Mobile App must NOT render BrowserWindow simulator');
  assert.ok(!mobileAppHtml.includes('Passa a Popup fluttuante'), 'Mobile App must omit desktop popout menu trap');
  assert.ok(!mobileAppHtml.includes('Passa a Sidebar'), 'Mobile App must omit desktop popout toggle');

  const desktopAppHtml = ReactDOMServer.renderToString(
    React.createElement(App, { initialIsMobile: false })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(desktopAppHtml.includes('Simulatore Browser Universitario'), 'Desktop App must preserve simulator header');
  assert.ok(desktopAppHtml.includes('Sistema Operativo'), 'Desktop App must preserve status badge');
  assert.ok(desktopAppHtml.includes('Passa a Popup fluttuante'), 'Desktop App must preserve popout option');
  console.log('  ✓ 13a: App mobile sidebar view & desktop preservation verified.');

  // 13b: Narrow-viewport overflow & modal height checks
  const sourcesHtml = ReactDOMServer.renderToString(
    React.createElement(SourcesModal, {
      sources: {
        googleConnected: false,
        unipiAgendaMockConnected: false,
        icsFeeds: [
          {
            id: 'feed-long',
            name: 'Corso Molto Lungo Che Deve Troncare Pulitamente Su Mobile',
            url: 'https://teams.microsoft.com/l/calendar/very-long-feed-url-that-must-truncate-cleanly-without-overflowing-mobile/calendar.ics',
            lastUpdated: new Date().toISOString(),
            eventCount: 12
          }
        ]
      },
      setSources: () => {},
      onClose: () => {},
      onImportIcsEvents: () => {},
      geminiApiKey: '',
      setGeminiApiKey: () => {}
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(sourcesHtml.includes('min-w-0 flex-1'), 'SourcesModal feed wrapper must use min-w-0 flex-1');
  assert.ok(sourcesHtml.includes('truncate'), 'SourcesModal feed URL must truncate');
  assert.ok(!sourcesHtml.includes('truncate max-w-sm'), 'SourcesModal must NOT constrain feed URL with truncate max-w-sm');
  assert.ok(sourcesHtml.includes('max-h-[90dvh]'), 'SourcesModal must constrain height with max-h-[90dvh]');
  assert.ok(sourcesHtml.includes('grid-cols-1 sm:grid-cols-2'), 'SourcesModal must stack grid columns on narrow viewports');
  assert.ok(sourcesHtml.includes('text-slate-500 hover:text-rose-600'), 'SourcesModal delete button must preserve Test 4e contrast classes');

  const runningHeaderHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'calendar',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 1,
      pendingTodosCount: 2,
      pomodoroState: { isRunning: true, remainingSeconds: 900, totalSeconds: 1500 }
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(runningHeaderHtml.includes('min-w-0'), 'UniHubHeader must apply min-w-0 on flex row & Pomodoro wrapper');
  assert.ok(runningHeaderHtml.includes('max-w-[calc(100vw-1.5rem)]'), 'UniHubHeader dropdown must constrain width on narrow screens');

  const todoCode = fs.readFileSync('src/components/UniHubExtension/TodoListView.tsx', 'utf-8');
  assert.ok(todoCode.includes('grid-cols-1 sm:grid-cols-3'), 'TodoListView quick-add grid must stack on narrow screens');
  assert.ok(todoCode.includes('max-h-[90dvh]'), 'TodoListView edit modal must constrain height with max-h-[90dvh]');
  assert.ok(
    todoCode.includes('flex items-center gap-1.5 font-semibold text-slate-800 min-w-0') &&
      todoCode.includes('<span className="min-w-0 break-words [overflow-wrap:anywhere]">{todo.course}</span>'),
    'TodoListView expanded course row must include min-w-0 and [overflow-wrap:anywhere]'
  );

  const clipboardCode = fs.readFileSync('src/components/UniHubExtension/ClipboardView.tsx', 'utf-8');
  assert.ok(clipboardCode.includes('flex-1 min-w-0'), 'ClipboardView search wrapper must include min-w-0');
  assert.ok(clipboardCode.includes('[overflow-wrap:anywhere]') && clipboardCode.includes('break-words'), 'ClipboardView preview must wrap long unbroken strings');
  assert.ok(
    clipboardCode.includes('font-bold text-xs text-slate-900 min-w-0 break-words [overflow-wrap:anywhere] leading-snug'),
    'ClipboardView snippet label span inside nested flex must include min-w-0 and [overflow-wrap:anywhere]'
  );

  const calendarCode = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  assert.ok(calendarCode.includes('flex-wrap') && calendarCode.includes('max-h-[90dvh]') && calendarCode.includes('break-words'), 'UnifiedCalendarView must prevent narrow overflow and modal clipping');
  assert.ok(
    calendarCode.includes('flex items-center gap-1.5 text-xs text-slate-800 font-semibold min-w-0') &&
      calendarCode.includes('flex items-center gap-1.5 text-xs text-slate-700 font-medium min-w-0') &&
      calendarCode.includes('<span className="min-w-0 break-words [overflow-wrap:anywhere]">') &&
      calendarCode.includes('<span className="min-w-0 break-words [overflow-wrap:anywhere]">{todo.course}</span>') &&
      calendarCode.includes('border border-slate-200 break-words [overflow-wrap:anywhere]'),
    'UnifiedCalendarView expanded event and todo details must include min-w-0 and [overflow-wrap:anywhere]'
  );

  const notifCode = fs.readFileSync('src/components/UniHubExtension/UnifiedNotificationsView.tsx', 'utf-8');
  assert.ok(notifCode.includes('flex-wrap') && notifCode.includes('min-w-0 flex-1') && notifCode.includes('break-words'), 'UnifiedNotificationsView must prevent narrow overflow');
  assert.ok(
    notifCode.includes('text-xs text-slate-700 font-bold min-w-0 break-words [overflow-wrap:anywhere]') &&
      notifCode.includes('leading-snug break-words [overflow-wrap:anywhere]') &&
      notifCode.includes('leading-relaxed mb-3 break-words [overflow-wrap:anywhere]'),
    'UnifiedNotificationsView course, title, and excerpt must include min-w-0 / [overflow-wrap:anywhere]'
  );

  const panelCode = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  assert.ok(
    panelCode.includes('flex-1 min-w-0 overflow-y-auto overflow-x-hidden'),
    'UniHubExtensionPanel scrollable body must enforce min-w-0 overflow-x-hidden'
  );

  assert.ok(
    sourcesHtml.includes('w-full min-w-0 bg-white border border-slate-300 rounded px-2.5 py-1 text-xs'),
    'SourcesModal grid inputs must include w-full min-w-0'
  );

  // SSR checks with long unbroken URLs / course tokens across remediated views
  const { ClipboardView } = await import('../src/components/UniHubExtension/ClipboardView');
  const { UnifiedNotificationsView } = await import('../src/components/UniHubExtension/UnifiedNotificationsView');
  const { TodoListView } = await import('../src/components/UniHubExtension/TodoListView');
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');
  const { UniHubExtensionPanel } = await import('../src/components/UniHubExtension/UniHubExtensionPanel');

  const longUnbrokenToken = 'https://teams.microsoft.com/l/meetup-join/TokenMoltoLungoSenzaSpazi_1234567890abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  const longClipboardHtml = ReactDOMServer.renderToString(
    React.createElement(ClipboardView, {
      snippets: [
        {
          id: 'clip-overflow-test',
          label: longUnbrokenToken,
          text: longUnbrokenToken,
          category: 'Link Utili',
          createdAt: new Date().toISOString()
        }
      ],
      onAddSnippet: () => {},
      onDeleteSnippet: () => {}
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(
    longClipboardHtml.includes(`min-w-0 break-words [overflow-wrap:anywhere] leading-snug">${longUnbrokenToken}</span>`),
    'ClipboardView SSR must render min-w-0 and [overflow-wrap:anywhere] on unbroken label span'
  );

  const longNotifHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedNotificationsView, {
      notifications: [
        {
          id: 'notif-overflow-test',
          portal: 'Teams',
          course: `CorsoSenzaSpazi_${longUnbrokenToken}`,
          title: `TitoloSenzaSpazi_${longUnbrokenToken}`,
          excerpt: `EstrattoSenzaSpazi_${longUnbrokenToken}`,
          timestamp: new Date().toISOString(),
          isRead: false
        }
      ],
      onMarkAsRead: () => {},
      onMarkAllAsRead: () => {},
      onCreateTodoFromNotification: () => {},
      onAddEventFromNotification: () => {},
      onCopyExcerpt: () => {}
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(
    longNotifHtml.includes(`min-w-0 break-words [overflow-wrap:anywhere]">CorsoSenzaSpazi_${longUnbrokenToken}</span>`),
    'UnifiedNotificationsView SSR must render min-w-0 and [overflow-wrap:anywhere] on unbroken course span'
  );
  assert.ok(
    longNotifHtml.includes(`break-words [overflow-wrap:anywhere]">TitoloSenzaSpazi_${longUnbrokenToken}</div>`) &&
      longNotifHtml.includes(`break-words [overflow-wrap:anywhere]">EstrattoSenzaSpazi_${longUnbrokenToken}</p>`),
    'UnifiedNotificationsView SSR must render [overflow-wrap:anywhere] on title and excerpt'
  );

  const longTodoHtml = ReactDOMServer.renderToString(
    React.createElement(TodoListView, {
      todos: [
        {
          id: 'todo-overflow-test',
          text: longUnbrokenToken,
          course: longUnbrokenToken,
          dueDate: new Date(2026, 10, 28, 12, 0).toISOString(),
          priority: 'alta',
          completed: false,
          createdAt: new Date().toISOString()
        }
      ],
      referenceDate: new Date(2026, 10, 23, 10, 0),
      onToggleTodo: () => {},
      onAddTodo: () => {},
      onDeleteTodo: () => {},
      onUpdateTodo: () => {}
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(
    longTodoHtml.includes('break-words [overflow-wrap:anywhere] text-slate-900'),
    'TodoListView SSR must wrap unbroken todo.text with [overflow-wrap:anywhere]'
  );

  const longCalHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      events: [
        {
          id: 'evt-overflow-test',
          title: longUnbrokenToken,
          course: longUnbrokenToken,
          start: new Date(2026, 10, 28, 12, 0).toISOString(),
          location: longUnbrokenToken,
          description: longUnbrokenToken,
          category: 'lezione',
          source: 'unihub'
        }
      ],
      todos: [],
      viewMode: 'list',
      referenceDate: new Date(2026, 10, 23, 10, 0),
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(
    longCalHtml.includes(`break-words [overflow-wrap:anywhere] cursor-pointer`),
    'UnifiedCalendarView SSR must wrap unbroken event titles with [overflow-wrap:anywhere]'
  );

  const panelOverflowHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubExtensionPanel, {
      events: [],
      setEvents: () => {},
      notifications: [],
      setNotifications: () => {},
      todos: [],
      setTodos: () => {},
      snippets: [],
      setSnippets: () => {},
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      setSources: () => {},
      isScanning: false,
      onScanRequest: () => {},
      scanResult: null,
      setScanResult: () => {},
      geminiApiKey: '',
      setGeminiApiKey: () => {},
      onToastMessage: () => {}
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(
    panelOverflowHtml.includes('flex-1 min-w-0 overflow-y-auto overflow-x-hidden'),
    'UniHubExtensionPanel SSR must render min-w-0 overflow-x-hidden on main scrollable container'
  );

  const aiModalCode = fs.readFileSync('src/components/UniHubExtension/AiScanReviewModal.tsx', 'utf-8');
  assert.ok(aiModalCode.includes('max-h-[90dvh]') && aiModalCode.includes('grid-cols-1 sm:grid-cols-2'), 'AiScanReviewModal must constrain modal height and stack fields on narrow screens');

  const indexCss = fs.readFileSync('src/index.css', 'utf-8');
  assert.ok(indexCss.includes('overflow-x: hidden'), 'src/index.css must include overflow-x: hidden in base');
  assert.ok(indexCss.includes('385px !important'), 'src/index.css must preserve 385px .extension-popup rules');

  const extAppCode = fs.readFileSync('src/ExtensionApp.tsx', 'utf-8');
  assert.ok(extAppCode.includes('extension-popup') && extAppCode.includes('isLoadedRef'), 'src/ExtensionApp.tsx must preserve extension-popup and isLoadedRef guards');

  console.log('  ✓ 13b: Narrow-viewport overflow & modal height safety verified across components.');
  console.log('  ✓ Test 13 passed.');
}

// Test 14: Database .sql Schema, Scrypt Auth, and Multi-Client Sync (Milestone 3)
console.log('Test 14: Database .sql Schema, Scrypt Auth, and Multi-Client Sync');
{
  // 14a: Verifica esistenza e contenuto schema.sql
  const schemaSqlPath = 'server/schema.sql';
  assert.ok(fs.existsSync(schemaSqlPath), 'server/schema.sql must exist');
  const schemaContent = fs.readFileSync(schemaSqlPath, 'utf-8');
  assert.ok(schemaContent.includes('CREATE TABLE IF NOT EXISTS users'), 'schema.sql must define users table');
  assert.ok(schemaContent.includes('CREATE TABLE IF NOT EXISTS user_sessions'), 'schema.sql must define user_sessions table');
  assert.ok(schemaContent.includes('CREATE TABLE IF NOT EXISTS user_preferences'), 'schema.sql must define user_preferences table');
  assert.ok(schemaContent.includes('CREATE TABLE IF NOT EXISTS user_e2ee_keys'), 'schema.sql must define user_e2ee_keys table');
  assert.ok(schemaContent.includes('CREATE TABLE IF NOT EXISTS user_passkeys'), 'schema.sql must define user_passkeys table');
  assert.ok(!schemaContent.includes('CREATE TABLE IF NOT EXISTS calendar_events'), 'schema.sql must NOT define plaintext calendar_events table');
  assert.ok(!schemaContent.includes('CREATE TABLE IF NOT EXISTS todo_items'), 'schema.sql must NOT define plaintext todo_items table');
  assert.ok(!schemaContent.includes('CREATE TABLE IF NOT EXISTS clipboard_snippets'), 'schema.sql must NOT define plaintext clipboard_snippets table');
  assert.ok(!schemaContent.includes('CREATE TABLE IF NOT EXISTS pomodoro_tasks'), 'schema.sql must NOT define plaintext pomodoro_tasks table');
  assert.ok(!schemaContent.includes('CREATE TABLE IF NOT EXISTS user_auth_tokens'), 'schema.sql must NOT define plaintext user_auth_tokens table');
  assert.ok(schemaContent.includes('layout_mode'), 'schema.sql user_preferences must include layout_mode');
  assert.ok(!schemaContent.includes('gemini_api_key'), 'schema.sql must NOT store gemini_api_key in plaintext');
  console.log('  ✓ 14a: server/schema.sql contains strictly E2EE tables and zero plaintext tables.');

  // 14b: Inizializzazione DatabaseManager in-memory da schema.sql
  const { DatabaseManager } = await import('../server/db');
  const testDb = new DatabaseManager(':memory:');
  assert.ok(testDb.db, 'DatabaseManager must initialize SQLite DatabaseSync instance');

  // 14c: Scrypt password hashing & timing-safe verification
  const { hashPassword, verifyPassword, generateSessionToken } = await import('../server/auth');
  const plainPass = 'MyStrongPassword2026!';
  const hashedPassword = hashPassword(plainPass);
  assert.ok(!hashedPassword.includes(plainPass), 'Hashed password must never contain plaintext password');
  assert.ok(hashedPassword.includes(':'), 'Hashed password must be in salt:digest format');
  assert.strictEqual(verifyPassword(plainPass, hashedPassword), true, 'Correct password must verify successfully');
  assert.strictEqual(verifyPassword('WrongPassword123', hashedPassword), false, 'Wrong password must fail verification');
  console.log('  ✓ 14b-c: In-memory SQLite initialized from schema.sql; scrypt password hashing verified.');

  // 14d: Express App integration & auth endpoints
  const { createApp } = await import('../server/index');
  const { app } = createApp({ db: testDb });
  const http = (await import('node:http')).default;

  // Helper per invocare Express route handlers programmaticamente
  async function simulateRequest(method: string, path: string, body?: any, token?: string): Promise<{ status: number; body: any }> {
    return new Promise((resolve) => {
      const server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        const reqPayload = body ? JSON.stringify(body) : undefined;
        const headers: Record<string, string> = {
          'Content-Type': 'application/json'
        };
        if (reqPayload) headers['Content-Length'] = Buffer.byteLength(reqPayload).toString();
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const req = http.request(
          {
            hostname: '127.0.0.1',
            port,
            path,
            method,
            headers
          },
          (res: any) => {
            let data = '';
            res.on('data', (chunk: any) => { data += chunk; });
            res.on('end', () => {
              server.close();
              try {
                resolve({ status: res.statusCode, body: JSON.parse(data) });
              } catch {
                resolve({ status: res.statusCode, body: data });
              }
            });
          }
        );
        if (reqPayload) req.write(reqPayload);
        req.end();
      });
    });
  }

  // Registrazione utente
  const regRes = await simulateRequest('POST', '/api/auth/register', {
    username: 'mario_rossi',
    password: plainPass,
    email: 'm.rossi@studenti.unipi.it'
  });
  assert.strictEqual(regRes.status, 201, 'Registration should return 201 Created');
  assert.ok(regRes.body.token, 'Registration should return session token');
  assert.strictEqual(regRes.body.user.username, 'mario_rossi');
  assert.strictEqual(regRes.body.preferences.layout_mode, 'sidebar', 'Default layout mode must be sidebar');
  const tokenClient1 = regRes.body.token;

  // Tentativo duplicato di registrazione
  const dupRes = await simulateRequest('POST', '/api/auth/register', {
    username: 'mario_rossi',
    password: plainPass
  });
  assert.strictEqual(dupRes.status, 409, 'Duplicate username registration should return 409 Conflict');

  // Login con password errata
  const failLogin = await simulateRequest('POST', '/api/auth/login', {
    username: 'mario_rossi',
    password: 'password_sbagliata'
  });
  assert.strictEqual(failLogin.status, 401, 'Wrong password login should return 401 Unauthorized');

  // Login con password corretta
  const successLogin = await simulateRequest('POST', '/api/auth/login', {
    username: 'mario_rossi',
    password: plainPass
  });
  assert.strictEqual(successLogin.status, 200, 'Valid login should return 200 OK');
  assert.ok(successLogin.body.token, 'Login should return a valid session token');

  // Login con Google
  const googleLogin = await simulateRequest('POST', '/api/auth/google', {
    mockProfile: {
      sub: 'google-sub-12345',
      email: 'mario.google@gmail.com',
      name: 'Mario Rossi Google'
    }
  });
  assert.strictEqual(googleLogin.status, 200, 'Google login should return 200 OK');
  assert.ok(googleLogin.body.token, 'Google login should return a valid session token');
  console.log('  ✓ 14d: Register, duplicate guard, wrong/correct password login and Google auth passed.');

  // 14e: Protezione endpoint /api/sync
  const unauthSync = await simulateRequest('GET', '/api/sync');
  assert.strictEqual(unauthSync.status, 401, 'Unauthenticated sync request must return 401 Unauthorized');

  const invalidTokenSync = await simulateRequest('GET', '/api/sync', undefined, 'invalid-bearer-token');
  assert.strictEqual(invalidTokenSync.status, 401, 'Invalid bearer token must return 401 Unauthorized');

  // 14f: Sincronizzazione dati e preferenze da Client 1
  const testEvent = {
    id: 'ev-synced-1',
    title: 'Esame di Algoritmi e Strutture Dati',
    startDate: new Date(2026, 11, 15, 9, 0).toISOString(),
    endDate: new Date(2026, 11, 15, 12, 0).toISOString(),
    category: 'esame',
    source: 'unihub',
    location: 'Aula C1 Polo Fibonacci',
    description: 'Portare libretto e documento di identità'
  };

  const testTodo = {
    id: 'td-synced-1',
    title: 'Consegnare relazione Progetto Basi di Dati',
    category: 'scadenza_admin',
    dueDate: new Date(2026, 11, 20, 23, 59).toISOString(),
    priority: 'alta' as const,
    completed: false,
    course: 'Basi di Dati'
  };

  const testSnippet = {
    id: 'sn-synced-1',
    title: 'Link Teams Ricevimento',
    text: 'https://teams.microsoft.com/l/meetup-join/19%3ameeting...',
    category: 'Appunti',
    copiedAt: new Date().toISOString()
  };

  const {
    generateRecoveryKey,
    generateSaltBase64,
    generateDek,
    derivePasswordKek,
    deriveRecoveryKek,
    deriveRecoveryAuthProof,
    wrapDek,
    unwrapDek,
    encryptVaultPayload,
    decryptVaultPayload
  } = await import('../src/utils/e2eeCrypto');

  async function initTestE2eeVault(token: string, userPass: string, initialPayload: any) {
    const saltB64 = generateSaltBase64();
    const iterations = 10000;
    const dek = await generateDek();
    const recKey = generateRecoveryKey();
    const pwdKek = await derivePasswordKek(userPass, saltB64, iterations);
    const recKek = await deriveRecoveryKek(recKey, saltB64, iterations);
    const encryptedVault = await encryptVaultPayload(initialPayload, dek);
    const res = await simulateRequest(
      'POST',
      '/api/e2ee/setup',
      {
        kdfSalt: saltB64,
        kdfIterations: iterations,
        wrappedDekPassword: await wrapDek(dek, pwdKek),
        wrappedDekRecovery: await wrapDek(dek, recKek),
        recoveryAuthProof: await deriveRecoveryAuthProof(recKey, saltB64),
        encryptedVault
      },
      token
    );
    assert.strictEqual(res.status, 200);
    return { dek, saltB64, iterations, recKey };
  }

  // Tentativo di inviare dati in chiaro senza encryptedVault deve essere respinto con 400 E2EE_REQUIRED
  const rejectPlainRes = await simulateRequest(
    'POST',
    '/api/sync',
    {
      events: [testEvent],
      todos: [testTodo],
      snippets: [testSnippet]
    },
    tokenClient1
  );
  assert.strictEqual(rejectPlainRes.status, 400, 'POST /api/sync must reject unencrypted user data');
  assert.strictEqual(rejectPlainRes.body.error, 'E2EE_REQUIRED');

  const marioVault = await initTestE2eeVault(tokenClient1, plainPass, {
    events: [testEvent],
    todos: [testTodo],
    snippets: [testSnippet],
    gemini_api_key: 'AIzaSyTestApiKeyMock',
    authTokens: {
      google_connected: 1,
      google_account_email: 'm.rossi@studenti.unipi.it',
      teams_connected: 1,
      teams_ics_url: 'https://teams.microsoft.com/ical/sample.ics'
    }
  });

  const prefPushRes = await simulateRequest(
    'POST',
    '/api/sync',
    {
      preferences: { layout_mode: 'floating' },
      encryptedVault: await encryptVaultPayload(
        {
          events: [testEvent],
          todos: [testTodo],
          snippets: [testSnippet],
          gemini_api_key: 'AIzaSyTestApiKeyMock',
          authTokens: {
            google_connected: 1,
            google_account_email: 'm.rossi@studenti.unipi.it',
            teams_connected: 1,
            teams_ics_url: 'https://teams.microsoft.com/ical/sample.ics'
          }
        },
        marioVault.dek
      )
    },
    tokenClient1
  );
  assert.strictEqual(prefPushRes.status, 200, 'POST /api/sync should return 200 OK with encryptedVault');
  assert.strictEqual(prefPushRes.body.data.preferences.layout_mode, 'floating');
  assert.strictEqual(prefPushRes.body.data.e2ee.enabled, true);

  // 14g: Sincronizzazione cross-client (Client 2 accede con le credenziali di mario_rossi e decifra il vault)
  const client2Login = await simulateRequest('POST', '/api/auth/login', {
    username: 'mario_rossi',
    password: plainPass
  });
  assert.strictEqual(client2Login.status, 200);
  const tokenClient2 = client2Login.body.token;

  const client2Sync = await simulateRequest('GET', '/api/sync', undefined, tokenClient2);
  assert.strictEqual(client2Sync.status, 200);
  assert.strictEqual(client2Sync.body.preferences.layout_mode, 'floating');
  const client2Kek = await derivePasswordKek(plainPass, client2Sync.body.e2ee.kdfSalt, client2Sync.body.e2ee.kdfIterations);
  const client2Dek = await unwrapDek(client2Sync.body.e2ee.wrappedDekPassword, client2Kek);
  const client2Decrypted = await decryptVaultPayload<any>(client2Sync.body.e2ee.encryptedVault, client2Dek);
  assert.strictEqual(client2Decrypted.events.length, 1);
  assert.strictEqual(client2Decrypted.events[0].id, 'ev-synced-1');
  assert.strictEqual(client2Decrypted.events[0].title, 'Esame di Algoritmi e Strutture Dati');
  assert.strictEqual(client2Decrypted.todos.length, 1);
  assert.strictEqual(client2Decrypted.todos[0].title, 'Consegnare relazione Progetto Basi di Dati');
  assert.strictEqual(client2Decrypted.snippets.length, 1);
  assert.strictEqual(client2Decrypted.snippets[0].title, 'Link Teams Ricevimento');
  assert.strictEqual(client2Decrypted.gemini_api_key, 'AIzaSyTestApiKeyMock');
  assert.strictEqual(client2Decrypted.authTokens.google_connected, 1);
  console.log('  ✓ 14e-g: Protected E2EE /api/sync verified with multi-client cross-session synchronization.');

  // 14h: PUT /api/sync/preferences
  const updatePrefRes = await simulateRequest(
    'PUT',
    '/api/sync/preferences',
    { layout_mode: 'sidebar' },
    tokenClient2
  );
  assert.strictEqual(updatePrefRes.status, 200);
  assert.strictEqual(updatePrefRes.body.preferences.layout_mode, 'sidebar');

  // 14i: Logout and invalidation
  const logoutRes = await simulateRequest('POST', '/api/auth/logout', undefined, tokenClient2);
  assert.strictEqual(logoutRes.status, 200);

  const afterLogoutSync = await simulateRequest('GET', '/api/sync', undefined, tokenClient2);
  assert.strictEqual(afterLogoutSync.status, 401, 'Logged out token must be invalidated');
  console.log('  ✓ 14h-i: Preference updates and session logout invalidation verified.');

  // 14j: UI Component Rendering (AuthModal & UniHubHeader Account trigger)
  const ReactDOMServer = (await import('react-dom/server')).default;
  const { AuthModal } = await import('../src/components/UniHubExtension/AuthModal');
  const authModalHtml = ReactDOMServer.renderToString(
    React.createElement(AuthModal, {
      isOpen: true,
      onClose: () => {},
      events: [],
      todos: [],
      snippets: [],
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      geminiApiKey: ''
    })
  );
  assert.ok(authModalHtml.includes('Accedi a UniHub'), 'AuthModal must render login header');
  assert.ok(authModalHtml.includes('Nome Utente'), 'AuthModal must include username field');
  assert.ok(authModalHtml.includes('Accedi con Google'), 'AuthModal must include Google login option');

  const { UniHubHeader } = await import('../src/components/UniHubExtension/UniHubHeader');
  const headerWithAuthHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'calendar',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 0,
      pendingTodosCount: 0,
      onOpenAuth: () => {},
      isLoggedIn: true
    })
  );
  assert.ok(headerWithAuthHtml.includes('>Account<'), 'UniHubHeader must render Account button in menu');
  console.log('  ✓ 14j: AuthModal and UniHubHeader account controls rendered successfully in SSR.');

  // 14k: Test di Ripristino Dati al Login (Logout -> Elimina dati locali -> Rilogin -> Dati ripristinati)
  const userWipePass = 'PasswordSicuraWipe99!';
  const regWipe = await simulateRequest('POST', '/api/auth/register', {
    username: 'giovanni_wipe',
    password: userWipePass
  });
  assert.strictEqual(regWipe.status, 201);
  const wipeToken = regWipe.body.token;

  // Salva vault E2EE nel cloud per giovanni_wipe
  await initTestE2eeVault(wipeToken, userWipePass, {
    events: [
      { id: 'w-ev-1', title: 'Lezione Fisica Generale', start: '2026-12-01T09:00:00Z', category: 'lezione', source: 'unihub' },
      { id: 'w-ev-2', title: 'Tutorato Geometria', start: '2026-12-02T11:00:00Z', category: 'lezione', source: 'unihub' }
    ],
    todos: [
      { id: 'w-td-1', text: 'Esercizi Elettromagnetismo', priority: 'alta', completed: false }
    ],
    snippets: [
      { id: 'w-sn-1', label: 'Codice Teams Fisica', text: 'xyz123', category: 'Appunti' }
    ]
  });

  // Logout (simula chiusura sessione e cancellazione totale cache locale)
  await simulateRequest('POST', '/api/auth/logout', undefined, wipeToken);

  // Rilogin dello stesso utente (simula nuovo dispositivo o rientro dopo cancellazione)
  const reloginRes = await simulateRequest('POST', '/api/auth/login', {
    username: 'giovanni_wipe',
    password: userWipePass
  });
  assert.strictEqual(reloginRes.status, 200);
  const newSessionToken = reloginRes.body.token;

  // Verifica che chiamando la sync remota + decrypt tutti i dati salvati prima siano perfettamente intatti
  const restoredSync = await simulateRequest('GET', '/api/sync', undefined, newSessionToken);
  assert.strictEqual(restoredSync.status, 200);
  const wipeKek = await derivePasswordKek(userWipePass, restoredSync.body.e2ee.kdfSalt, restoredSync.body.e2ee.kdfIterations);
  const wipeDek = await unwrapDek(restoredSync.body.e2ee.wrappedDekPassword, wipeKek);
  const restoredVault = await decryptVaultPayload<any>(restoredSync.body.e2ee.encryptedVault, wipeDek);
  assert.strictEqual(restoredVault.events.length, 2, 'Must restore all saved events on relogin');
  assert.strictEqual(restoredVault.events[0].id, 'w-ev-1');
  assert.strictEqual(restoredVault.todos.length, 1, 'Must restore all saved todos on relogin');
  assert.strictEqual(restoredVault.todos[0].text, 'Esercizi Elettromagnetismo');
  assert.strictEqual(restoredVault.snippets.length, 1, 'Must restore all saved snippets on relogin');
  assert.strictEqual(restoredVault.snippets[0].label, 'Codice Teams Fisica');
  console.log('  ✓ 14k: Relogin data restore (wipe local -> relogin -> decrypt E2EE vault) verified.');

  // 14l: Modifica, aggiunta ed eliminazione eventi dal vault E2EE
  const modSync1 = await simulateRequest(
    'POST',
    '/api/sync',
    {
      encryptedVault: await encryptVaultPayload(
        {
          events: [
            {
              id: 'w-ev-1',
              title: 'Lezione Fisica Generale II (Aggiornata)',
              course: 'Fisica II',
              start: '2026-12-01T10:30:00Z',
              category: 'lezione',
              source: 'unihub'
            }
          ],
          todos: [],
          snippets: []
        },
        wipeDek
      )
    },
    newSessionToken
  );
  assert.strictEqual(modSync1.status, 200);
  const modDecrypted1 = await decryptVaultPayload<any>(modSync1.body.data.e2ee.encryptedVault, wipeDek);
  assert.strictEqual(modDecrypted1.events.length, 1);
  assert.strictEqual(modDecrypted1.events[0].title, 'Lezione Fisica Generale II (Aggiornata)');
  assert.strictEqual(modDecrypted1.events[0].course, 'Fisica II', 'Event course field must persist in E2EE vault');
  assert.strictEqual(modDecrypted1.todos.length, 0);
  assert.strictEqual(modDecrypted1.snippets.length, 0);

  const clearEventsSync = await simulateRequest(
    'POST',
    '/api/sync',
    {
      encryptedVault: await encryptVaultPayload({ events: [], todos: [], snippets: [] }, wipeDek)
    },
    newSessionToken
  );
  assert.strictEqual(clearEventsSync.status, 200);

  const verifyAfterClear = await simulateRequest('GET', '/api/sync', undefined, newSessionToken);
  assert.strictEqual(verifyAfterClear.status, 200);
  const clearedVault = await decryptVaultPayload<any>(verifyAfterClear.body.e2ee.encryptedVault, wipeDek);
  assert.strictEqual(clearedVault.events.length, 0, 'GET /api/sync decrypted vault must confirm 0 events remain');
  console.log('  ✓ 14l: E2EE event/todo/snippet modification, course persistence, and deletion sync verified.');

  // 14m: Login unificato (utente con username+password collega Google -> può accedere anche con Google senza duplicati)
  const linkReg = await simulateRequest('POST', '/api/auth/register', {
    username: 'luca_unificato',
    password: 'PasswordSicura2026!'
  });
  assert.strictEqual(linkReg.status, 201);
  const lucaUserId = linkReg.body.user.id;
  const lucaToken = linkReg.body.token;

  const lucaVault = await initTestE2eeVault(lucaToken, 'PasswordSicura2026!', {
    events: [{ id: 'ev-luca-1', title: 'Esame Reti', start: '2026-12-10T09:00:00Z', category: 'esame', source: 'unihub' }]
  });

  // Collega account Google come avviene dopo la sincronizzazione Google Calendar
  const linkRes = await simulateRequest(
    'POST',
    '/api/auth/link-google',
    {
      email: 'luca.calendar@gmail.com',
      mockProfile: { sub: 'google-sub-luca-999', email: 'luca.calendar@gmail.com', name: 'Luca' }
    },
    lucaToken
  );
  assert.strictEqual(linkRes.status, 200);
  assert.strictEqual(linkRes.body.user.googleLinked, true, 'User must report googleLinked = true after linking');

  // Ora effettua logout e accedi tramite Google con la stessa email/sub -> deve ottenere lo STESSO userId ed encryptedVault
  await simulateRequest('POST', '/api/auth/logout', undefined, lucaToken);
  const googleUnifiedLogin = await simulateRequest('POST', '/api/auth/google', {
    mockProfile: { sub: 'google-sub-luca-999', email: 'luca.calendar@gmail.com', name: 'Luca' }
  });
  assert.strictEqual(googleUnifiedLogin.status, 200);
  assert.strictEqual(
    googleUnifiedLogin.body.user.id,
    lucaUserId,
    'Google login after linking must return the exact same user ID (no duplicate user)'
  );
  const lucaSyncAfterGoogle = await simulateRequest('GET', '/api/sync', undefined, googleUnifiedLogin.body.token);
  assert.strictEqual(lucaSyncAfterGoogle.status, 200);
  const lucaDecrypted = await decryptVaultPayload<any>(lucaSyncAfterGoogle.body.e2ee.encryptedVault, lucaVault.dek);
  assert.strictEqual(lucaDecrypted.events.length, 1);
  assert.strictEqual(lucaDecrypted.events[0].id, 'ev-luca-1');

  // Verifica rimozione tasti manuali/modalità predefinita da AuthModal e presenza cron 5 minuti
  const authModalSource = fs.readFileSync('src/components/UniHubExtension/AuthModal.tsx', 'utf-8');
  assert.ok(!authModalSource.includes('Ripristina dal DB'), 'AuthModal must not render Ripristina dal DB button');
  assert.ok(!authModalSource.includes('Salva nel DB'), 'AuthModal must not render Salva nel DB button');
  assert.ok(!authModalSource.includes('Modalità predefinita'), 'AuthModal must not render Modalità predefinita control');

  const cloudSyncSource = fs.readFileSync('src/utils/useCloudSync.ts', 'utf-8');
  assert.ok(cloudSyncSource.includes('5 * 60 * 1000'), 'useCloudSync must schedule 5-minute periodic sync');

  const sourcesModalCleaned = fs.readFileSync('src/components/UniHubExtension/SourcesModal.tsx', 'utf-8');
  assert.ok(!sourcesModalCleaned.includes('Modalità Apertura Estensione'), 'SourcesModal must not render Modalità Apertura Estensione section');
  assert.ok(!sourcesModalCleaned.includes('Redirect URI estensione'), 'SourcesModal must not render Redirect URI estensione section');

  console.log('  ✓ 14m: Unified username+Google login, AuthModal/SourcesModal cleanup, and 5-minute cron sync verified.');

  // 14n: Prevenzione collegamento duplicato dello stesso account Google a due utenti UniHub diversi
  const regUserA = await simulateRequest('POST', '/api/auth/register', {
    username: 'utente_a_google',
    password: 'PasswordSicuraA1!'
  });
  assert.strictEqual(regUserA.status, 201);
  const tokenA = regUserA.body.token;

  const regUserB = await simulateRequest('POST', '/api/auth/register', {
    username: 'utente_b_google',
    password: 'PasswordSicuraB1!'
  });
  assert.strictEqual(regUserB.status, 201);
  const tokenB = regUserB.body.token;

  // User A collega shared@gmail.com
  const linkA = await simulateRequest(
    'POST',
    '/api/auth/link-google',
    {
      email: 'shared.google@gmail.com',
      mockProfile: { sub: 'sub-shared-777', email: 'shared.google@gmail.com', name: 'Shared User' }
    },
    tokenA
  );
  assert.strictEqual(linkA.status, 200);

  // User B prova a collegare lo stesso Google account -> deve ricevere 409 Conflict
  const linkBConflict = await simulateRequest(
    'POST',
    '/api/auth/link-google',
    {
      email: 'shared.google@gmail.com',
      mockProfile: { sub: 'sub-shared-777', email: 'shared.google@gmail.com', name: 'Shared User' }
    },
    tokenB
  );
  assert.strictEqual(linkBConflict.status, 409, 'Linking same Google account to a second UniHub user must be rejected with 409');

  // User B prova a inviare authTokens in chiaro via /api/sync -> respinto con 400 E2EE_REQUIRED
  const syncBConflict = await simulateRequest(
    'POST',
    '/api/sync',
    {
      authTokens: {
        google_connected: 1,
        google_account_email: 'shared.google@gmail.com',
        google_access_token: 'leaked-token'
      }
    },
    tokenB
  );
  assert.strictEqual(syncBConflict.status, 400, 'Plaintext authTokens sync must be rejected with E2EE_REQUIRED');

  // User A scollega Google -> ora User B può collegarlo
  const unlinkA = await simulateRequest('POST', '/api/auth/unlink-google', undefined, tokenA);
  assert.strictEqual(unlinkA.status, 200);

  const linkBAfterUnlink = await simulateRequest(
    'POST',
    '/api/auth/link-google',
    {
      email: 'shared.google@gmail.com',
      mockProfile: { sub: 'sub-shared-777', email: 'shared.google@gmail.com', name: 'Shared User' }
    },
    tokenB
  );
  assert.strictEqual(linkBAfterUnlink.status, 200, 'Second user can link Google after first user explicitly unlinks it');

  console.log('  ✓ 14n: Duplicate Google account linking prevention and conflict checks verified.');

  // 14o: Tema chiaro coerente per AuthModal e WelcomeScreen alla prima installazione
  const authModalLightCode = fs.readFileSync('src/components/UniHubExtension/AuthModal.tsx', 'utf-8');
  assert.ok(!authModalLightCode.includes('dark:bg-'), 'AuthModal must use consistent light theme without dark: overrides');
  assert.ok(authModalHtml.includes('bg-white') && authModalHtml.includes('bg-blue-700'), 'AuthModal SSR must render UniHub light theme');

  const { WelcomeScreen } = await import('../src/components/UniHubExtension/WelcomeScreen');
  const welcomeHtml = ReactDOMServer.renderToString(
    React.createElement(WelcomeScreen, {
      events: [],
      todos: [],
      snippets: [],
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      geminiApiKey: '',
      onContinueAsGuest: () => {},
      onAuthenticated: () => {}
    })
  );
  assert.ok(welcomeHtml.includes('Benvenuto in UniHub'), 'WelcomeScreen must display welcome heading');
  assert.ok(welcomeHtml.includes('Continua come Guest'), 'WelcomeScreen must provide Guest option');
  assert.ok(welcomeHtml.includes('Accedi con Google'), 'WelcomeScreen must provide Google login option');
  assert.ok(welcomeHtml.includes('Accedi') && welcomeHtml.includes('Registrati'), 'WelcomeScreen must provide login/register tabs');
  assert.ok(!welcomeHtml.includes('dark:bg-'), 'WelcomeScreen must match UniHub light theme');

  const { UniHubExtensionPanel } = await import('../src/components/UniHubExtension/UniHubExtensionPanel');
  const panelWelcomeHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubExtensionPanel, {
      events: [],
      setEvents: () => {},
      notifications: [],
      setNotifications: () => {},
      todos: [],
      setTodos: () => {},
      snippets: [],
      setSnippets: () => {},
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      setSources: () => {},
      isScanning: false,
      onScanRequest: () => {},
      scanResult: null,
      setScanResult: () => {},
      geminiApiKey: '',
      setGeminiApiKey: () => {},
      onToastMessage: () => {},
      initialShowWelcome: true
    })
  );
  assert.ok(panelWelcomeHtml.includes('data-testid="welcome-screen"'), 'UniHubExtensionPanel must render WelcomeScreen when initialShowWelcome is true');

  const appSourceNoDefaults = fs.readFileSync('src/App.tsx', 'utf-8');
  const extSourceNoDefaults = fs.readFileSync('src/ExtensionApp.tsx', 'utf-8');
  assert.ok(!appSourceNoDefaults.includes('INITIAL_CALENDAR_EVENTS') && !appSourceNoDefaults.includes('INITIAL_TODOS'), 'App.tsx must not pre-populate default mock events or todos');
  assert.ok(!extSourceNoDefaults.includes('INITIAL_CALENDAR_EVENTS') && !extSourceNoDefaults.includes('INITIAL_TODOS'), 'ExtensionApp.tsx must not pre-populate default mock events or todos');

  console.log('  ✓ 14o: Light-themed AuthModal, WelcomeScreen (Login / Guest), and clean empty defaults verified.');

  // 14p: Ripristino automatico collegamento e token Google Calendar al login con username+password
  const regGcalPersist = await simulateRequest('POST', '/api/auth/register', {
    username: 'gcal_persist_user',
    password: 'PasswordGcal123!'
  });
  assert.strictEqual(regGcalPersist.status, 201);
  const gpToken = regGcalPersist.body.token;

  await simulateRequest(
    'POST',
    '/api/auth/link-google',
    {
      accessToken: 'ya29.saved_calendar_token_abc',
      email: 'persist.cal@gmail.com',
      mockProfile: { sub: 'sub-persist-cal-1', email: 'persist.cal@gmail.com', name: 'Persist Cal' }
    },
    gpToken
  );

  // Logout (simula nuovo dispositivo/riapertura pulita) e rilogin con username+password
  await simulateRequest('POST', '/api/auth/logout', undefined, gpToken);
  const gpLogin = await simulateRequest('POST', '/api/auth/login', {
    username: 'gcal_persist_user',
    password: 'PasswordGcal123!'
  });
  assert.strictEqual(gpLogin.status, 200);

  const gpMe = await simulateRequest('GET', '/api/auth/me', undefined, gpLogin.body.token);
  assert.strictEqual(gpMe.status, 200);
  assert.strictEqual(gpMe.body.user.googleLinked, true, 'Linked Google identity must persist on users table');

  const sourcesGcalCheck = fs.readFileSync('src/components/UniHubExtension/SourcesModal.tsx', 'utf-8');
  assert.ok(sourcesGcalCheck.includes('savedTokens?.google_connected'), 'SourcesModal must check decrypted E2EE Google connection before asking to reconnect');
  assert.ok(sourcesGcalCheck.includes('silent: true'), 'SourcesModal/googleCalendar must support silent token check before interactive prompt');

  console.log('  ✓ 14p: Saved Google Calendar link verification on username+password login verified.');

  // 14q: Reset dati locali e ritorno alla schermata principale di login dopo logout
  const panelLogoutCode = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  const authLogoutCode = fs.readFileSync('src/components/UniHubExtension/AuthModal.tsx', 'utf-8');
  assert.ok(panelLogoutCode.includes('handleLoggedOut') && panelLogoutCode.includes('onLoggedOut={handleLoggedOut}'), 'UniHubExtensionPanel must wire handleLoggedOut to AuthModal');
  assert.ok(panelLogoutCode.includes('setEvents([])') && panelLogoutCode.includes('setShowWelcome(true)'), 'handleLoggedOut must reset events and return to WelcomeScreen/login');
  assert.ok(authLogoutCode.includes('onLoggedOut?.()') || authLogoutCode.includes('onLoggedOut()'), 'AuthModal handleLogout must invoke onLoggedOut callback');
  console.log('  ✓ 14q: Logout data reset and return to login screen verified.');
  console.log('  ✓ Test 14 passed.');
}

// Test 15: Modalità Avanzata & Ripetizione Eventi (Una volta, Giorno, Settimana, Mese, Personalizzato)
console.log('Test 15: Modalità Avanzata & Ripetizione Eventi');
{
  const { generateRecurringEvents } = await import('../src/utils/recurrenceUtils');

  const onceList = generateRecurringEvents({
    title: 'Ricevimento',
    category: 'ricevimento',
    startDate: '2026-12-01',
    startTime: '14:00',
    endTime: '16:00',
    recurrence: { frequency: 'once' }
  });
  assert.strictEqual(onceList.length, 1, 'Default once recurrence must generate 1 event');

  const dailyList = generateRecurringEvents({
    title: 'Studio quotidiano',
    category: 'lezione',
    startDate: '2026-12-01',
    startTime: '09:00',
    endTime: '11:00',
    recurrence: { frequency: 'daily', untilDate: '2026-12-05' }
  });
  assert.strictEqual(dailyList.length, 5, 'Daily recurrence Dec 1..Dec 5 must generate 5 events');

  const weeklyList = generateRecurringEvents({
    title: 'Lezione Basi di Dati',
    category: 'lezione',
    startDate: '2026-12-01',
    startTime: '14:00',
    endTime: '16:00',
    recurrence: { frequency: 'weekly', untilDate: '2026-12-22' }
  });
  assert.strictEqual(weeklyList.length, 4, 'Weekly recurrence Dec 1..Dec 22 must generate 4 events');

  const monthlyList = generateRecurringEvents({
    title: 'Rata',
    category: 'scadenza_admin',
    startDate: '2026-01-31',
    startTime: '10:00',
    endTime: '11:00',
    recurrence: { frequency: 'monthly', untilDate: '2026-04-30' }
  });
  assert.strictEqual(monthlyList.length, 4, 'Monthly recurrence Jan 31..Apr 30 must generate 4 clamped events');
  assert.strictEqual(new Date(monthlyList[1].start!).getMonth(), 1, 'Second monthly occurrence must fall in February (clamped)');
  assert.strictEqual(new Date(monthlyList[1].start!).getDate(), 28, 'Feb 2026 clamped day must be 28');

  // Custom: Lun (1) e Mer (3) dal 2026-11-30 (Lunedì) al 2026-12-09 (Mercoledì) -> 4 occorrenze
  const customList = generateRecurringEvents({
    title: 'Laboratorio Reti',
    category: 'lezione',
    startDate: '2026-11-30',
    startTime: '15:00',
    endTime: '17:00',
    recurrence: { frequency: 'custom', weekdays: [1, 3], untilDate: '2026-12-09' }
  });
  assert.strictEqual(customList.length, 4, 'Custom Mon+Wed Nov 30..Dec 9 must generate 4 events');
  assert.deepStrictEqual(
    customList.map(e => new Date(e.start!).getDay()),
    [1, 3, 1, 3],
    'Custom recurrence days must match Monday (1) and Wednesday (3)'
  );

  const calSourceRec = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  assert.ok(calSourceRec.includes('Modalità avanzata'), 'Add event modal must feature Modalità avanzata button');
  assert.ok(calSourceRec.includes('Ripetizione'), 'Add event modal must feature Ripetizione section');
  assert.ok(
    calSourceRec.includes('Una volta') &&
      calSourceRec.includes('Ogni giorno') &&
      calSourceRec.includes('Ogni settimana') &&
      calSourceRec.includes('Ogni mese') &&
      calSourceRec.includes('Personalizzato'),
    'Ripetizione section must include all 5 frequency options'
  );
  assert.ok(calSourceRec.includes('Fino a..'), 'Recurrence section must include Fino a.. date label');
  assert.ok(!calSourceRec.includes('Ogni quanto si deve ripetere?'), 'Recurrence section must omit Ogni quanto si deve ripetere?');

  const panelRec = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  assert.ok(panelRec.includes('onAddEvents={handleAddEvents}'), 'UniHubExtensionPanel must pass onAddEvents to UnifiedCalendarView');

  console.log('  ✓ Test 15 passed: Modalità avanzata & recurring events verified.');
}

// ==========================================
// TEST 16: Slash Date Format, Series Edit Scopes, Expired Stripes/Toggle, Header Order & Pomodoro View
// ==========================================
console.log('Test 16: Slash date formatting, series edits, expired styling/toggle, header order & Pomodoro View');
{
  const React = (await import('react')).default;
  const ReactDOMServer = (await import('react-dom/server')).default;
  const {
    autoFormatItalianDateSlashInput,
    formatItalianSlashDate
  } = await import('../src/utils/timeUtils');
  const {
    getDefaultUntilDate,
    generateRecurringEvents,
    applySeriesEventEdit
  } = await import('../src/utils/recurrenceUtils');
  const {
    DEFAULT_POMODORO_SETTINGS,
    getNextPomodoroModeAfterCompletion,
    computePomodoroSummary,
    getSecondsForMode,
    isBreakMode
  } = await import('../src/utils/pomodoro');
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');
  const { UniHubHeader } = await import('../src/components/UniHubExtension/UniHubHeader');
  const { PomodoroView } = await import('../src/components/UniHubExtension/PomodoroView');

  // 16a: Auto-slash date formatting (every 2 digits -> /) & +1 month default Until date
  assert.strictEqual(autoFormatItalianDateSlashInput('13', '1'), '13/');
  assert.strictEqual(autoFormatItalianDateSlashInput('1304', '13/0'), '13/04/');
  assert.strictEqual(autoFormatItalianDateSlashInput('130426', '13/04/2'), '13/04/26');
  assert.strictEqual(autoFormatItalianDateSlashInput('13', '13/'), '13', 'Backspace after slash must delete cleanly');
  assert.strictEqual(getDefaultUntilDate('2026-04-13'), '2026-05-13');
  assert.strictEqual(formatItalianSlashDate(getDefaultUntilDate('2026-04-13')), '13/05/26');
  assert.strictEqual(getDefaultUntilDate('2026-01-31'), '2026-02-28', 'Month overflow must clamp to Feb 28');

  // 16b: Series event edit scopes ('single', 'following', 'all')
  const weeklySeries = generateRecurringEvents({
    title: 'Corso DB',
    category: 'lezione',
    startDate: '2026-12-01',
    startTime: '10:00',
    endTime: '12:00',
    location: 'Aula A',
    recurrence: { frequency: 'weekly', untilDate: '2026-12-15' }
  });
  assert.strictEqual(weeklySeries.length, 3);
  assert.ok(Boolean(weeklySeries[0].recurrenceGroupId), 'Generated series events must share recurrenceGroupId');

  const singleUpdated = applySeriesEventEdit(
    weeklySeries,
    weeklySeries[1],
    {
      ...weeklySeries[1],
      title: 'Corso DB (Speciale)',
      category: 'lezione',
      start: '2026-12-08T11:00:00',
      end: '2026-12-08T13:00:00',
      location: 'Aula C'
    },
    'single'
  );
  assert.strictEqual(singleUpdated[0].title, 'Corso DB');
  assert.strictEqual(singleUpdated[1].title, 'Corso DB (Speciale)');
  assert.strictEqual(singleUpdated[2].title, 'Corso DB');
  assert.strictEqual(singleUpdated[1].recurrenceGroupId, undefined, 'Detached single event clears recurrenceGroupId');

  const followingUpdated = applySeriesEventEdit(
    weeklySeries,
    weeklySeries[1],
    {
      ...weeklySeries[1],
      title: 'Corso DB v2',
      category: 'lezione',
      start: '2026-12-08T14:00:00',
      end: '2026-12-08T16:00:00',
      location: 'Aula B'
    },
    'following'
  );
  assert.strictEqual(followingUpdated[0].title, 'Corso DB', 'Earlier occurrence remains unchanged');
  assert.strictEqual(followingUpdated[1].title, 'Corso DB v2');
  assert.strictEqual(followingUpdated[2].title, 'Corso DB v2');

  const allUpdated = applySeriesEventEdit(
    weeklySeries,
    weeklySeries[1],
    {
      ...weeklySeries[1],
      title: 'Corso DB Globale',
      category: 'ricevimento',
      start: '2026-12-08T09:00:00',
      end: '2026-12-08T10:30:00',
      location: 'Lab 2'
    },
    'all'
  );
  assert.ok(allUpdated.every((ev) => ev.title === 'Corso DB Globale' && ev.category === 'ricevimento' && ev.location === 'Lab 2'));
  assert.strictEqual(allUpdated[0].start?.slice(0, 10), '2026-12-01', 'Each occurrence preserves its own calendar date');
  assert.strictEqual(allUpdated[2].start?.slice(0, 10), '2026-12-15', 'Last occurrence preserves its own calendar date');

  // 16c: Expired events hidden in List mode, shown with gray stripes in Calendar timegrid, circular toggle present
  const nowRef = new Date();
  const expiredStart = new Date(nowRef.getFullYear(), nowRef.getMonth(), nowRef.getDate(), 0, 5);
  const expiredEnd = new Date(nowRef.getFullYear(), nowRef.getMonth(), nowRef.getDate(), 0, 45);
  // Ensure test event is strictly in the past relative to nowRef; if nowRef is before 00:46, shift back 1 day
  const usePrevDay = nowRef.getHours() === 0 && nowRef.getMinutes() < 50;
  if (usePrevDay) {
    expiredStart.setDate(expiredStart.getDate() - 1);
    expiredEnd.setDate(expiredEnd.getDate() - 1);
  }
  const expiredEvt = {
    id: 'evt-past-check',
    title: 'Evento Scaduto Test',
    category: 'lezione' as const,
    start: expiredStart.toISOString(),
    end: expiredEnd.toISOString(),
    source: 'unihub' as const
  };

  const listModeHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      defaultDisplayMode: 'list',
      events: [expiredEvt],
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(listModeHtml.includes('data-testid="toggle-expired-list-button"'), 'Lista view must include circular expired-events toggle');
  assert.ok(!listModeHtml.includes('Evento Scaduto Test'), 'Expired event must be hidden in default Lista view');

  if (!usePrevDay) {
    const gridModeHtml = ReactDOMServer.renderToString(
      React.createElement(UnifiedCalendarView, {
        defaultDisplayMode: 'calendar',
        events: [expiredEvt],
        onAddEvent: () => {},
        onDeleteEvent: () => {}
      })
    );
    assert.ok(
      gridModeHtml.includes('data-testid="calendar-grid-event-expired"'),
      'Expired event must render as striped gray block in Calendario grid mode'
    );
    assert.ok(gridModeHtml.includes('repeating-linear-gradient'), 'Expired calendar grid block must have diagonal stripe styling');
  }

  // 16d: Header order (Pomodoro -> Notifiche -> Menu), Menu order (Account -> Collegamenti), Pomodoro View states
  const fullHeaderHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'calendar',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 1,
      pendingTodosCount: 0,
      onOpenAuth: () => {},
      isLoggedIn: false,
      onOpenPomodoroView: () => {},
      pomodoroState: { isRunning: false, remainingSeconds: 1500, totalSeconds: 1500 }
    })
  );
  const scanBtnIdx = fullHeaderHtml.indexOf('>SCAN<');
  const pomoBtnIdx = fullHeaderHtml.indexOf('data-testid="pomodoro-tomato-button"');
  const bellBtnIdx = fullHeaderHtml.indexOf('aria-label="Centro Notifiche"');
  const menuBtnIdx = fullHeaderHtml.indexOf('aria-label="Menu opzioni"');
  assert.ok(
    scanBtnIdx > 0 && pomoBtnIdx > scanBtnIdx && bellBtnIdx > pomoBtnIdx && menuBtnIdx > bellBtnIdx,
    'Header action buttons must appear in order: SCAN -> Pomodoro -> Notifiche -> Menu'
  );
  assert.ok(!fullHeaderHtml.includes('data-testid="pomodoro-progress"'), 'Centered timer pill must NOT show when timer is inactive');

  const accountMenuIdx = fullHeaderHtml.indexOf('data-testid="header-open-auth-btn"');
  const linksMenuIdx = fullHeaderHtml.indexOf('data-testid="header-open-links-btn"');
  assert.ok(accountMenuIdx > 0 && linksMenuIdx > accountMenuIdx, 'Account must appear before Collegamenti in Menu opzioni');
  assert.ok(fullHeaderHtml.includes('>Account<') && fullHeaderHtml.includes('>Collegamenti<'), 'Menu labels must read Account and Collegamenti');

  const breakHeaderHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'calendar',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 0,
      pendingTodosCount: 0,
      onOpenPomodoroView: () => {},
      pomodoroMode: 'shortBreak',
      pomodoroState: { isRunning: true, remainingSeconds: 240, totalSeconds: 300 }
    })
  );
  assert.ok(breakHeaderHtml.includes('data-testid="pomodoro-progress"'), 'Centered timer pill must show when break timer is active');
  assert.ok(breakHeaderHtml.includes('bg-sky-50'), 'Break timer pill must be light blue');

  const pomoScreenHeaderHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'pomodoro',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 0,
      pendingTodosCount: 0,
      onBackFromPomodoro: () => {}
    })
  );
  assert.ok(pomoScreenHeaderHtml.includes('data-testid="pomodoro-back-calendar-button"'), 'Pomodoro screen header must replace tomato icon with Calendar icon');
  assert.ok(!pomoScreenHeaderHtml.includes('role="tablist"'), '3-tab calendar/todo/clipboard bar must hide when Pomodoro view is open');

  // 16e: Pomodoro mode cycling, summary & PomodoroView SSR
  assert.strictEqual(isBreakMode('pomodoro'), false);
  assert.strictEqual(isBreakMode('shortBreak'), true);
  assert.strictEqual(isBreakMode('longBreak'), true);
  assert.strictEqual(getSecondsForMode('shortBreak', DEFAULT_POMODORO_SETTINGS), 300);
  const afterPomo1 = getNextPomodoroModeAfterCompletion('pomodoro', 0, DEFAULT_POMODORO_SETTINGS);
  assert.strictEqual(afterPomo1.nextMode, 'shortBreak');
  assert.strictEqual(afterPomo1.nextCompletedPomodorosInCycle, 1);
  const afterPomo4 = getNextPomodoroModeAfterCompletion('pomodoro', 3, DEFAULT_POMODORO_SETTINGS);
  assert.strictEqual(afterPomo4.nextMode, 'longBreak');
  assert.strictEqual(afterPomo4.nextCompletedPomodorosInCycle, 4);

  const summary = computePomodoroSummary(
    [{ id: 'pt-1', title: 'Ripasso Reti', completedPomos: 3, targetPomos: 4, completed: false }],
    1500,
    'pomodoro',
    DEFAULT_POMODORO_SETTINGS,
    new Date('2026-12-01T18:48:00')
  );
  assert.strictEqual(summary.completedPomos, 3);
  assert.strictEqual(summary.targetPomos, 4);
  assert.strictEqual(summary.finishAtFormatted, '19:13');
  assert.strictEqual(summary.remainingHoursLabel, '0.4h');

  const pomoFocusHtml = ReactDOMServer.renderToString(
    React.createElement(PomodoroView, {
      mode: 'pomodoro',
      pomodoroState: { isRunning: false, remainingSeconds: 1500, totalSeconds: 1500 },
      settings: DEFAULT_POMODORO_SETTINGS,
      tasks: [{ id: 'pt-1', title: 'Ripasso Reti', completedPomos: 1, targetPomos: 3, completed: false }],
      activeTaskId: 'pt-1',
      todos: [{ id: 'td-1', text: 'Studiare TCP', priority: 'media', completed: false, createdAt: '2026-12-01T09:00:00.000Z' }],
      onSwitchMode: () => {},
      onToggleStartPause: () => {},
      onResetTimer: () => {},
      onSkipPhase: () => {},
      onUpdateSettings: () => {},
      onSelectActiveTask: () => {},
      onToggleTaskComplete: () => {},
      onAddTask: () => {},
      onUpdateTask: () => {},
      onDeleteTask: () => {},
      onClearFinishedTasks: () => {},
      onClearAllTasks: () => {}
    })
  );
  assert.ok(pomoFocusHtml.includes('data-pomodoro-color="#8f2424"'), 'PomodoroView in focus mode must render dark red background');
  assert.ok(pomoFocusHtml.includes('25:00') && pomoFocusHtml.includes('AVVIA'), 'PomodoroView must show timer countdown and AVVIA button');
  assert.ok(pomoFocusHtml.includes('data-testid="pomodoro-import-todo-btn"'), 'PomodoroView must include + To-Do import button');

  const pomoBreakHtml = ReactDOMServer.renderToString(
    React.createElement(PomodoroView, {
      mode: 'shortBreak',
      pomodoroState: { isRunning: true, remainingSeconds: 300, totalSeconds: 300 },
      settings: DEFAULT_POMODORO_SETTINGS,
      tasks: [],
      activeTaskId: null,
      todos: [],
      onSwitchMode: () => {},
      onToggleStartPause: () => {},
      onResetTimer: () => {},
      onSkipPhase: () => {},
      onUpdateSettings: () => {},
      onSelectActiveTask: () => {},
      onToggleTaskComplete: () => {},
      onAddTask: () => {},
      onUpdateTask: () => {},
      onDeleteTask: () => {},
      onClearFinishedTasks: () => {},
      onClearAllTasks: () => {}
    })
  );
  assert.ok(pomoBreakHtml.includes('data-pomodoro-color="#2c7da0"'), 'PomodoroView in short break mode must render light blue background');
  assert.ok(pomoBreakHtml.includes('PAUSA'), 'PomodoroView must show PAUSA when timer is running');

  console.log('  ✓ Test 16 passed: Date slash format, series edit scope, expired events, header order & PomodoroView verified.');
}

// ==========================================
// TEST 17: Sticky Controls, Session Persistence, Branding Color, Italian Pomodoro, 8 Themes, Trash Menu, SourcesModal & DB Sync
// ==========================================
console.log('Test 17: Sticky calendar bar, Pomodoro themes/Italian UI, trash menu, SourcesModal light header & Pomodoro DB sync');
{
  const React = (await import('react')).default;
  const ReactDOMServer = (await import('react-dom/server')).default;
  const {
    DEFAULT_POMODORO_SETTINGS,
    POMODORO_COLOR_THEMES,
    getPomodoroActiveTheme,
    resolveNextActivePomodoroTaskId
  } = await import('../src/utils/pomodoro');
  const { UnifiedCalendarView } = await import('../src/components/UniHubExtension/UnifiedCalendarView');
  const { UniHubHeader } = await import('../src/components/UniHubExtension/UniHubHeader');
  const { PomodoroView } = await import('../src/components/UniHubExtension/PomodoroView');
  const { SourcesModal } = await import('../src/components/UniHubExtension/SourcesModal');
  const { DatabaseManager } = await import('../server/db');

  // 17a: Sticky calendar controls bar
  const calStickyHtml = ReactDOMServer.renderToString(
    React.createElement(UnifiedCalendarView, {
      defaultDisplayMode: 'list',
      events: [],
      onAddEvent: () => {},
      onDeleteEvent: () => {}
    })
  );
  assert.ok(calStickyHtml.includes('data-testid="calendar-controls-bar"'), 'Calendar controls bar must exist');
  assert.ok(calStickyHtml.includes('sticky -top-3.5'), 'Calendar controls bar must remain sticky during scrolling');

  // 17b: Auto-check default ON, 8 theme colors across all 3 modes & auto-advance next task
  assert.strictEqual(DEFAULT_POMODORO_SETTINGS.autoCheckTasks, true, 'autoCheckTasks must default to true');
  assert.strictEqual(DEFAULT_POMODORO_SETTINGS.autoCompleteLinkedTodo, true, 'autoCompleteLinkedTodo must default to true');
  assert.deepStrictEqual(
    Object.keys(POMODORO_COLOR_THEMES).sort(),
    ['azzurro', 'blu_scuro', 'giallo', 'nero', 'rosa', 'rosso', 'verde', 'viola'],
    'All 8 requested Pomodoro colors must be configured'
  );
  assert.strictEqual(getPomodoroActiveTheme('longBreak', DEFAULT_POMODORO_SETTINGS).bgHex, '#3aa174', 'Long Break must use light green by default');
  assert.strictEqual(
    getPomodoroActiveTheme('pomodoro', { ...DEFAULT_POMODORO_SETTINGS, themeColor: 'viola' }).bgHex,
    '#6b21a8'
  );
  assert.strictEqual(
    getPomodoroActiveTheme('shortBreak', { ...DEFAULT_POMODORO_SETTINGS, shortBreakColor: 'rosa' }).bgHex,
    '#be185d',
    'Short Break color must be customizable'
  );
  assert.strictEqual(
    getPomodoroActiveTheme('longBreak', { ...DEFAULT_POMODORO_SETTINGS, longBreakColor: 'blu_scuro' }).bgHex,
    '#1e3a5f',
    'Long Break color must be customizable'
  );
  assert.strictEqual(
    resolveNextActivePomodoroTaskId(
      [
        { id: 't1', title: 'Task 1', completedPomos: 1, targetPomos: 1, completed: true },
        { id: 't2', title: 'Task 2', completedPomos: 0, targetPomos: 2, completed: false }
      ],
      't1'
    ),
    't2',
    'Completing active task must advance selection to the next uncompleted task'
  );

  // 17c: Header branding color matching mode, no header settings icon, and session timer persistence
  const focusHeaderHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'pomodoro',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 0,
      pendingTodosCount: 0,
      pomodoroMode: 'pomodoro',
      pomodoroSettings: DEFAULT_POMODORO_SETTINGS,
      onBackFromPomodoro: () => {}
    })
  );
  assert.ok(focusHeaderHtml.includes('background-color:#8f2424'), 'UniHub logo badge and SCAN button must use dark red in Pomodoro focus view');
  assert.ok(focusHeaderHtml.includes('color:#8f2424'), 'UniHub text must match dark red in Pomodoro focus view');
  assert.ok(!focusHeaderHtml.includes('data-testid="pomodoro-settings-button"'), 'Settings button must live in PomodoroView tasks toolbar, not top header');

  const breakHeaderBrandHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'pomodoro',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 0,
      pendingTodosCount: 0,
      pomodoroMode: 'shortBreak',
      pomodoroSettings: DEFAULT_POMODORO_SETTINGS,
      onBackFromPomodoro: () => {}
    })
  );
  assert.ok(breakHeaderBrandHtml.includes('background-color:#2c7da0'), 'UniHub logo badge and SCAN button must switch to break light blue during pause');

  const pausedSessionHeaderHtml = ReactDOMServer.renderToString(
    React.createElement(UniHubHeader, {
      activeScreen: 'calendar',
      setActiveScreen: () => {},
      onScanRequest: () => {},
      isScanning: false,
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      onOpenSources: () => {},
      unreadNotificationsCount: 0,
      pendingTodosCount: 0,
      pomodoroMode: 'shortBreak',
      pomodoroSessionActive: true,
      pomodoroState: { isRunning: false, remainingSeconds: 300, totalSeconds: 300 },
      onOpenPomodoroView: () => {}
    })
  );
  assert.ok(
    pausedSessionHeaderHtml.includes('data-testid="pomodoro-progress"'),
    'Break timer pill must remain visible at top when waiting between phases (pomodoroSessionActive=true)'
  );

  // 17d: PomodoroView Italian UI, inside-card active task, animated bg while running, trash dropdown, settings modal
  const runningLongBreakHtml = ReactDOMServer.renderToString(
    React.createElement(PomodoroView, {
      mode: 'longBreak',
      pomodoroState: { isRunning: true, remainingSeconds: 900, totalSeconds: 900 },
      settings: DEFAULT_POMODORO_SETTINGS,
      tasks: [{ id: 't1', title: 'Ripasso Algoritmi', completedPomos: 1, targetPomos: 2, completed: false }],
      activeTaskId: 't1',
      todos: [],
      isSettingsOpen: true,
      onCloseSettings: () => {},
      onSwitchMode: () => {},
      onToggleStartPause: () => {},
      onResetTimer: () => {},
      onSkipPhase: () => {},
      onUpdateSettings: () => {},
      onSelectActiveTask: () => {},
      onToggleTaskComplete: () => {},
      onAddTask: () => {},
      onUpdateTask: () => {},
      onDeleteTask: () => {},
      onClearFinishedTasks: () => {},
      onClearAllTasks: () => {}
    })
  );
  assert.ok(runningLongBreakHtml.includes('data-pomodoro-color="#3aa174"'), 'Long Break must render light green background');
  assert.ok(runningLongBreakHtml.includes('data-testid="pomodoro-animated-bg"'), 'Running timer must render subtle animated background');
  assert.ok(runningLongBreakHtml.includes('data-testid="pomodoro-active-task-in-card"'), 'Active task #n + name must be rendered inside timer card');
  assert.ok(runningLongBreakHtml.includes('Attività') && runningLongBreakHtml.includes('Aggiungi attività'));
  assert.ok(runningLongBreakHtml.includes('Fine prevista:') && runningLongBreakHtml.includes('Pomodori:'));
  assert.ok(runningLongBreakHtml.includes('Short Break') && runningLongBreakHtml.includes('Long Break'));
  assert.ok(
    runningLongBreakHtml.includes('data-testid="pomodoro-clear-completed-btn"') &&
      runningLongBreakHtml.includes('data-testid="pomodoro-clear-all-btn"') &&
      runningLongBreakHtml.includes('Elimina completate') &&
      runningLongBreakHtml.includes('Elimina tutte'),
    'Trash menu must include Elimina completate and Elimina tutte'
  );
  assert.ok(
    !runningLongBreakHtml.includes('Act / Est') &&
      !runningLongBreakHtml.includes('Add Note') &&
      !runningLongBreakHtml.includes('Add Project'),
    'PomodoroView must not copy Pomofocus Act/Est, Add Note or Add Project chrome'
  );
  assert.ok(runningLongBreakHtml.includes('data-testid="toggle-auto-complete-linked-todo"'), 'Settings modal must include auto-complete linked todo toggle');
  assert.ok(runningLongBreakHtml.includes('data-testid="pomodoro-color-option-viola"'), 'Settings modal must include all 8 theme colors');
  assert.ok(
    runningLongBreakHtml.includes('data-testid="color-target-mode-pomodoro"') &&
      runningLongBreakHtml.includes('data-testid="color-target-mode-shortBreak"') &&
      runningLongBreakHtml.includes('data-testid="color-target-mode-longBreak"'),
    'Color selector must support Pomodoro, Short Break, and Long Break'
  );
  assert.ok(
    runningLongBreakHtml.includes('data-testid="pomodoro-settings-button"'),
    'Settings icon button must sit inside Attività toolbar next to + and Trash'
  );
  const plusIdx = runningLongBreakHtml.indexOf('data-testid="pomodoro-import-todo-btn"');
  const trashIdx = runningLongBreakHtml.indexOf('data-testid="pomodoro-tasks-trash-menu-btn"');
  const settingsBtnIdx = runningLongBreakHtml.indexOf('data-testid="pomodoro-settings-button"');
  assert.ok(plusIdx > 0 && trashIdx > plusIdx && settingsBtnIdx > trashIdx, 'Settings icon must be next to + and Trash');
  assert.ok(runningLongBreakHtml.includes('hover:-translate-y-0.5'), 'Task cards must include hover lift animation');
  assert.ok(
    runningLongBreakHtml.includes('data-testid="settings-section-timer"') &&
      runningLongBreakHtml.includes('data-testid="settings-section-colors"') &&
      runningLongBreakHtml.includes('data-testid="settings-section-tasks"') &&
      runningLongBreakHtml.includes('text-slate-700'),
    'Settings headers TIMER, TEMA COLORE, and ATTIVITÀ must use uniform dark gray styling'
  );
  assert.ok(
    runningLongBreakHtml.includes('background-color:#3aa174'),
    'Checked switches in Settings must highlight using the current page theme color'
  );

  const redFocusSettingsHtml = ReactDOMServer.renderToString(
    React.createElement(PomodoroView, {
      mode: 'pomodoro',
      pomodoroState: { isRunning: false, remainingSeconds: 1500, totalSeconds: 1500 },
      settings: { ...DEFAULT_POMODORO_SETTINGS, themeColor: 'rosso', autoCheckTasks: true },
      tasks: [
        { id: 't1', title: 'Done Task', completedPomos: 1, targetPomos: 1, completed: true },
        { id: 't2', title: 'Next Unfinished Task', completedPomos: 0, targetPomos: 2, completed: false }
      ],
      activeTaskId: 't1',
      todos: [],
      isSettingsOpen: true,
      onCloseSettings: () => {},
      onSwitchMode: () => {},
      onToggleStartPause: () => {},
      onResetTimer: () => {},
      onSkipPhase: () => {},
      onUpdateSettings: () => {},
      onSelectActiveTask: () => {},
      onToggleTaskComplete: () => {},
      onAddTask: () => {},
      onUpdateTask: () => {},
      onDeleteTask: () => {},
      onClearFinishedTasks: () => {},
      onClearAllTasks: () => {}
    })
  );
  assert.ok(
    redFocusSettingsHtml.includes('Next Unfinished Task') &&
      redFocusSettingsHtml.indexOf('Next Unfinished Task') < redFocusSettingsHtml.indexOf('pomodoro-task-card'),
    'When active taskId points to a completed task, timer card must immediately show next uncompleted task'
  );
  assert.ok(
    redFocusSettingsHtml.includes('aria-checked="true" style="background-color:#8f2424"'),
    'Checked switches on red Pomodoro page must highlight in matching red (#8f2424)'
  );

  const panelSource = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  assert.ok(
    panelSource.includes("if (pomodoroMode === 'pomodoro') {\n      updatedTasks = recordCompletedPomodoroOnActiveTask();") ||
      panelSource.includes('recordCompletedPomodoroOnActiveTask()'),
    'Force-stopping/skipping an active Pomodoro phase must record progress on active task'
  );

  // 17e: SourcesModal light header matching UniHub + icon-only 15m pill without "Auto-sync 15m"
  const sourcesHtml = ReactDOMServer.renderToString(
    React.createElement(SourcesModal, {
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      setSources: () => {},
      onClose: () => {},
      onImportIcsEvents: () => {},
      geminiApiKey: '',
      setGeminiApiKey: () => {}
    })
  );
  assert.ok(!sourcesHtml.includes('Auto-sync 15m') && !sourcesHtml.includes('Auto-update ogni 15'), 'SourcesModal must drop Auto-sync 15m text');
  assert.ok(sourcesHtml.includes('>15m<'), 'SourcesModal must retain compact icon + 15m indicator');
  assert.ok(sourcesHtml.includes('bg-slate-50 border-b border-slate-200') && !sourcesHtml.includes('bg-slate-900 text-white px-3.5'), 'SourcesModal top bar must use UniHub light theme');

  // 17f: SQLite E2EE DB persistence of pomodoro tasks & settings inside user_e2ee_keys.encrypted_vault
  const schemaSql = fs.readFileSync('server/schema.sql', 'utf-8');
  assert.ok(schemaSql.includes('user_e2ee_keys') && !schemaSql.includes('pomodoro_tasks'), 'server/schema.sql must store pomodoro data in user_e2ee_keys without plaintext pomodoro_tasks table');
  const { generateDek: genPomoDek, generateSaltBase64: genPomoSalt, generateRecoveryKey: genPomoRec, deriveRecoveryKek: drvPomoRec, wrapDek: wrapPomoDek, encryptVaultPayload: encPomoVault, decryptVaultPayload: decPomoVault } = await import('../src/utils/e2eeCrypto');
  const pomoDb = new DatabaseManager(':memory:');
  pomoDb.createUser({ id: 'u-pomo-1', username: 'pomo_tester', password_hash: 'h1' });
  const pSalt = genPomoSalt();
  const pDek = await genPomoDek();
  const pRecKek = await drvPomoRec(genPomoRec(), pSalt, 10000);
  pomoDb.upsertE2eeKeys('u-pomo-1', {
    kdf_salt: pSalt,
    kdf_iterations: 10000,
    wrapped_dek_recovery: await wrapPomoDek(pDek, pRecKek)
  });
  const savedPomoSync = pomoDb.syncUserData('u-pomo-1', {
    encryptedVault: await encPomoVault({
      pomodoroSettings: { ...DEFAULT_POMODORO_SETTINGS, themeColor: 'viola', pomodoroMinutes: 30 },
      pomodoroTasks: [
        { id: 'pt-db-1', title: 'Ripasso OS', linkedTodoId: 'td-9', completedPomos: 2, targetPomos: 4, completed: false }
      ]
    }, pDek)
  });
  const decPomo = await decPomoVault<any>(savedPomoSync.e2ee.encryptedVault!, pDek);
  assert.strictEqual(decPomo.pomodoroTasks.length, 1);
  assert.strictEqual(decPomo.pomodoroTasks[0].title, 'Ripasso OS');
  assert.strictEqual(decPomo.pomodoroTasks[0].completedPomos, 2);
  assert.strictEqual(decPomo.pomodoroTasks[0].targetPomos, 4);
  assert.strictEqual(decPomo.pomodoroSettings?.themeColor, 'viola');
  assert.strictEqual(decPomo.pomodoroSettings?.pomodoroMinutes, 30);

  // 17g: Floating popup launch mode persistence across popup close & reopen
  const extAppSource = fs.readFileSync('src/ExtensionApp.tsx', 'utf-8');
  const bgSource = fs.readFileSync('public/background.js', 'utf-8');
  assert.ok(
    !extAppSource.includes('POPUP_CLOSED_REOPEN_SIDEBAR'),
    'Closing floating popup must NOT reset launch mode back to sidebar'
  );
  assert.ok(
    extAppSource.includes("setStorageItem('unihub_launch_mode', 'popup')") &&
      extAppSource.includes('extAPI.sidebarAction.close()') &&
      extAppSource.includes('Promise.allSettled'),
    'Switching to popup must persist unihub_launch_mode=popup and close sidebar synchronously inside user gesture'
  );
  assert.ok(
    bgSource.includes('syncLaunchModeFromStorage()') &&
      bgSource.includes('lastFocusedWindow: true') &&
      !bgSource.includes('POPUP_CLOSED_REOPEN_SIDEBAR'),
    'background.js must restore persisted launch mode and dismiss sidePanel using lastFocusedWindow'
  );

  console.log('  ✓ Test 17 passed: All new Pomodoro, Calendar sticky bar, SourcesModal, DB persistence & popup persistence assertions verified.');
}

// ==========================================
// TEST 18: Recurrence Editing (Frequency, Custom Days, Fino a..), Series Upgrade, Following Regeneration & Series Delete
// ==========================================
console.log('Test 18: Recurrence inference, edit recurrence across scopes, and series deletion');
{
  const {
    generateRecurringEvents,
    inferRecurrenceFromSeries,
    applySeriesEventEdit,
    applySeriesEventDelete
  } = await import('../src/utils/recurrenceUtils');

  // 18a: inferRecurrenceFromSeries for weekly, daily, monthly, custom & single event
  const singleEvt = {
    id: 'single-1',
    title: 'Ricevimento unico',
    category: 'ricevimento' as const,
    start: '2026-12-02T10:00:00.000Z',
    end: '2026-12-02T11:00:00.000Z',
    source: 'unihub' as const
  };
  assert.deepStrictEqual(inferRecurrenceFromSeries([singleEvt], singleEvt), {
    frequency: 'once',
    weekdays: [],
    untilDate: undefined,
    isSeries: false
  });

  const weekly = generateRecurringEvents({
    title: 'Analisi',
    category: 'lezione',
    startDate: '2026-12-01',
    startTime: '09:00',
    endTime: '11:00',
    recurrence: { frequency: 'weekly', untilDate: '2026-12-22' }
  });
  const inferredWeekly = inferRecurrenceFromSeries(weekly, weekly[1]);
  assert.strictEqual(inferredWeekly.isSeries, true);
  assert.strictEqual(inferredWeekly.frequency, 'weekly');
  assert.strictEqual(inferredWeekly.untilDate, '2026-12-22');

  const customSeries = generateRecurringEvents({
    title: 'Lab',
    category: 'lezione',
    startDate: '2026-11-30',
    startTime: '15:00',
    endTime: '17:00',
    recurrence: { frequency: 'custom', weekdays: [1, 3], untilDate: '2026-12-09' }
  });
  const inferredCustom = inferRecurrenceFromSeries(customSeries, customSeries[0]);
  assert.strictEqual(inferredCustom.isSeries, true);
  assert.strictEqual(inferredCustom.frequency, 'custom');
  assert.deepStrictEqual([...inferredCustom.weekdays].sort(), [1, 3]);
  assert.strictEqual(inferredCustom.untilDate, '2026-12-09');

  // 18b: Upgrade single non-recurring event into recurring series
  const upgraded = applySeriesEventEdit(
    [singleEvt],
    singleEvt,
    singleEvt,
    'single',
    { frequency: 'daily', untilDate: '2026-12-04' }
  );
  assert.strictEqual(upgraded.length, 3, 'Upgrading single event to daily Dec 2..Dec 4 must yield 3 events');
  assert.ok(upgraded[0].recurrenceGroupId && upgraded[0].recurrenceGroupId === upgraded[2].recurrenceGroupId);

  // 18c: Change recurrence on 'following' (keep Dec 1 intact, turn Dec 8..end into daily Dec 8..10)
  const followingRegen = applySeriesEventEdit(
    weekly,
    weekly[1],
    {
      ...weekly[1],
      title: 'Analisi Intensiva'
    },
    'following',
    { frequency: 'daily', untilDate: '2026-12-10' }
  );
  assert.strictEqual(followingRegen[0].title, 'Analisi', 'Past Dec 1 occurrence must remain unchanged');
  assert.strictEqual(followingRegen.length, 4, 'Past Dec 1 + 3 regenerated daily Dec 8..10 = 4 events');
  assert.strictEqual(followingRegen.filter(e => e.title === 'Analisi Intensiva').length, 3);
  assert.notStrictEqual(
    followingRegen[1].recurrenceGroupId,
    followingRegen[0].recurrenceGroupId,
    'Split future series gets its own recurrenceGroupId'
  );

  // 18d: Change recurrence on 'all' (extend until Dec 29 weekly)
  const allExtended = applySeriesEventEdit(
    weekly,
    weekly[1],
    weekly[1],
    'all',
    { frequency: 'weekly', untilDate: '2026-12-29' }
  );
  assert.strictEqual(allExtended.length, 5, 'Extending weekly Dec 1..Dec 29 across all occurrences must produce 5 events');

  // 18e: Series deletion across 'single', 'following', and 'all'
  const delSingle = applySeriesEventDelete(weekly, weekly[1], 'single');
  assert.strictEqual(delSingle.length, 3, 'Delete single must remove 1 of 4 events');
  assert.ok(!delSingle.some(e => e.id === weekly[1].id));

  const delFollowing = applySeriesEventDelete(weekly, weekly[1], 'following');
  assert.strictEqual(delFollowing.length, 1, 'Delete following on index 1 of 4 must keep only index 0');
  assert.strictEqual(delFollowing[0].id, weekly[0].id);

  const delAll = applySeriesEventDelete(weekly, weekly[1], 'all');
  assert.strictEqual(delAll.length, 0, 'Delete all must remove every occurrence in the series');

  // 18f: Mid-string gg/mm/aa editing without segment shifting + UI checks for slash date & hover-only blue options
  const { autoFormatItalianDateSlashInput } = await import('../src/utils/timeUtils');
  assert.strictEqual(
    autoFormatItalianDateSlashInput('2/12/26', '24/12/26'),
    '2/12/26',
    'Deleting digit from gg must preserve mm/aa without shifting segments'
  );
  assert.strictEqual(
    autoFormatItalianDateSlashInput('/12/26', '2/12/26'),
    '/12/26',
    'Clearing gg must preserve /12/26 segments without shifting'
  );
  assert.strictEqual(
    autoFormatItalianDateSlashInput('15/12/26', '1/12/26'),
    '15/12/26',
    'Typing second digit into gg must fill gg without shifting mm/aa'
  );
  assert.strictEqual(
    autoFormatItalianDateSlashInput('24/2/26', '24/12/26'),
    '24/2/26',
    'Deleting digit from mm must preserve gg and aa segments'
  );

  const calSrc = fs.readFileSync('src/components/UniHubExtension/UnifiedCalendarView.tsx', 'utf-8');
  assert.ok(
    calSrc.includes('data-testid="toggle-advanced-edit-event-mode"') &&
      calSrc.includes('testId="edit-event-recurrence-section"'),
    'Modifica Evento must provide recurrence controls and Modalità avanzata toggle'
  );
  assert.ok(
    calSrc.includes('Solo questo') &&
      calSrc.includes('Tutti gli eventi futuri') &&
      calSrc.includes('Tutti gli eventi della ripetizione'),
    'Series confirmation modal must ask between Solo questo, Tutti gli eventi futuri, and Tutti gli eventi della ripetizione'
  );
  assert.ok(
    calSrc.includes('requestDeleteEvent('),
    'Event deletion must route through requestDeleteEvent to prompt when recurring'
  );
  assert.ok(
    calSrc.includes('formatItalianSlashDate(evt.start)') && !calSrc.includes('formatIsoToItalianDate(evt.start)'),
    'Modifica Evento must prefill date in gg/mm/aa slash format'
  );
  assert.ok(
    calSrc.includes('data-testid="series-edit-all-btn"') &&
      calSrc.includes('bg-slate-100 hover:bg-blue-600 text-slate-800 hover:text-white'),
    'Series confirmation option buttons must only turn blue on hover'
  );

  console.log('  ✓ Test 18 passed: Recurrence editing, gg/mm/aa non-shifting editing, hover-only modal buttons & series deletion verified.');
}

// Test 19: Full 7-Category Database Sync & Login Re-import Round-Trip
console.log('Test 19: Full 7-Category Database Sync & Login Re-import Round-Trip');
{
  const http = (await import('node:http')).default;
  const { DatabaseManager } = await import('../server/db');
  const { createApp } = await import('../server/index');

  const syncDb = new DatabaseManager(':memory:');
  const { app } = createApp({ db: syncDb });

  async function apiReq(method: string, path: string, body?: any, token?: string): Promise<{ status: number; body: any }> {
    return new Promise((resolve) => {
      const server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        const reqPayload = body ? JSON.stringify(body) : undefined;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (reqPayload) headers['Content-Length'] = Buffer.byteLength(reqPayload).toString();
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const req = http.request({ hostname: '127.0.0.1', port: addr.port, path, method, headers }, (res: any) => {
          let data = '';
          res.on('data', (chunk: any) => { data += chunk; });
          res.on('end', () => {
            server.close();
            try {
              resolve({ status: res.statusCode, body: JSON.parse(data) });
            } catch {
              resolve({ status: res.statusCode, body: data });
            }
          });
        });
        if (reqPayload) req.write(reqPayload);
        req.end();
      });
    });
  }

  // 19a: Register user, push all 7 categories via POST /api/sync
  const regRes = await apiReq('POST', '/api/auth/register', {
    username: 'sync_roundtrip_user',
    password: 'StrongPassword2026!'
  });
  assert.strictEqual(regRes.status, 201, 'Register should succeed');
  const firstToken = regRes.body.token;
  assert.ok(firstToken, 'Register must return session token');

  const sampleSyncPayload = {
    preferences: {
      layout_mode: 'floating',
      gemini_api_key: 'AIzaSyTestRoundTripGeminiKey99'
    },
    pomodoroSettings: {
      pomodoroMinutes: 30,
      shortBreakMinutes: 7,
      longBreakMinutes: 20,
      autoStartBreaks: true,
      autoStartPomodoros: false,
      longBreakInterval: 3,
      autoCheckTasks: true,
      autoCompleteLinkedTodo: true,
      pomodoroColor: '#0284c7',
      shortBreakColor: '#15803d',
      longBreakColor: '#7c3aed'
    },
    pomodoroTasks: [
      {
        id: 'pomo-rt-1',
        title: 'Ripasso Reti',
        targetPomos: 4,
        completedPomos: 2,
        completed: false,
        linkedTodoId: 'todo-rt-1'
      }
    ],
    events: [
      {
        id: 'evt-rt-1',
        title: 'Lezione Sistemi Operativi',
        course: 'Sistemi Operativi',
        start: '2026-12-05T09:00:00.000Z',
        end: '2026-12-05T11:00:00.000Z',
        category: 'lezione',
        source: 'unihub',
        location: 'Aula C2',
        recurrenceGroupId: 'grp-rt-1'
      }
    ],
    todos: [
      {
        id: 'todo-rt-1',
        text: 'Consegnare progetto Reti',
        course: 'Reti',
        dueDate: '2026-12-10T18:00:00.000Z',
        priority: 'alta',
        completed: false,
        createdAt: '2026-12-01T10:00:00.000Z'
      }
    ],
    snippets: [
      {
        id: 'snip-rt-1',
        label: 'Matricola UniPi',
        text: '612345',
        category: 'Matricola',
        createdAt: '2026-12-01T10:00:00.000Z'
      }
    ],
    authTokens: {
      google_connected: 1,
      google_account_email: 'studente@gmail.com',
      google_access_token: 'ya29.test_access_token',
      teams_connected: 1,
      unipi_agenda_connected: 1,
      ics_feeds_json: JSON.stringify([
        {
          id: 'feed-demo-teams',
          name: 'Canale Teams Ingegneria',
          url: '/api/mock/teams.ics',
          eventCount: 5,
          lastUpdated: '2026-12-03T12:00:00.000Z'
        }
      ])
    }
  };

  const {
    generateRecoveryKey: genRec19,
    generateSaltBase64: genSalt19,
    generateDek: genDek19,
    derivePasswordKek: drvPwd19,
    deriveRecoveryKek: drvRec19,
    deriveRecoveryAuthProof: drvProof19,
    wrapDek: wrapDek19,
    unwrapDek: unwrapDek19,
    encryptVaultPayload: encVault19,
    decryptVaultPayload: decVault19
  } = await import('../src/utils/e2eeCrypto');

  const rtSalt = genSalt19();
  const rtIter = 10000;
  const rtDek = await genDek19();
  const rtRecKey = genRec19();
  const rtPwdKek = await drvPwd19('StrongPassword2026!', rtSalt, rtIter);
  const rtRecKek = await drvRec19(rtRecKey, rtSalt, rtIter);

  const encryptedVault19 = await encVault19(sampleSyncPayload, rtDek);
  const setup19Res = await apiReq('POST', '/api/e2ee/setup', {
    kdfSalt: rtSalt,
    kdfIterations: rtIter,
    wrappedDekPassword: await wrapDek19(rtDek, rtPwdKek),
    wrappedDekRecovery: await wrapDek19(rtDek, rtRecKek),
    recoveryAuthProof: await drvProof19(rtRecKey, rtSalt),
    encryptedVault: encryptedVault19
  }, firstToken);
  assert.strictEqual(setup19Res.status, 200);

  const pushRes = await apiReq('POST', '/api/sync', {
    preferences: { layout_mode: 'floating' },
    encryptedVault: encryptedVault19
  }, firstToken);
  assert.strictEqual(pushRes.status, 200, 'POST /api/sync must succeed with encryptedVault');
  assert.strictEqual(pushRes.body.success, true);

  // 19b: Re-login as same user on fresh session & re-import/decrypt all 7 categories via GET /api/sync
  const loginRes = await apiReq('POST', '/api/auth/login', {
    username: 'sync_roundtrip_user',
    password: 'StrongPassword2026!'
  });
  assert.strictEqual(loginRes.status, 200, 'Login must succeed');
  const freshToken = loginRes.body.token;
  assert.ok(freshToken, 'Login must return fresh session token');

  const pullRes = await apiReq('GET', '/api/sync', undefined, freshToken);
  assert.strictEqual(pullRes.status, 200, 'GET /api/sync must succeed');
  assert.strictEqual(pullRes.body.preferences.layout_mode, 'floating', 'UI layout_mode must round-trip');
  const pullKek = await drvPwd19('StrongPassword2026!', pullRes.body.e2ee.kdfSalt, pullRes.body.e2ee.kdfIterations);
  const pullDek = await unwrapDek19(pullRes.body.e2ee.wrappedDekPassword, pullKek);
  const restored = await decVault19<any>(pullRes.body.e2ee.encryptedVault, pullDek);

  // Verify all 7 categories are restored accurately after client-side E2EE decryption
  assert.strictEqual(restored.preferences.gemini_api_key, 'AIzaSyTestRoundTripGeminiKey99', '1. Gemini API key must round-trip');
  assert.strictEqual(Boolean(restored.authTokens.google_connected), true, '2. Google Calendar connection flag must round-trip');
  assert.strictEqual(restored.authTokens.google_account_email, 'studente@gmail.com', '2. Google account email must round-trip');
  assert.strictEqual(restored.authTokens.google_access_token, 'ya29.test_access_token', '2. Google access token must round-trip');
  assert.strictEqual(Boolean(restored.authTokens.unipi_agenda_connected), true, '3. UniPi agenda connection must round-trip');
  const restoredFeeds = JSON.parse(restored.authTokens.ics_feeds_json || '[]');
  assert.strictEqual(restoredFeeds.length, 1, '3. Teams iCal feeds must round-trip');
  assert.strictEqual(restoredFeeds[0].id, 'feed-demo-teams');
  assert.strictEqual(restored.pomodoroSettings.pomodoroMinutes, 30, '4. Pomodoro settings must round-trip');
  assert.strictEqual(restored.pomodoroSettings.pomodoroColor, '#0284c7');
  assert.strictEqual(restored.pomodoroSettings.autoCompleteLinkedTodo, true);
  assert.strictEqual(restored.pomodoroTasks.length, 1, '4. Pomodoro tasks must round-trip');
  assert.strictEqual(restored.pomodoroTasks[0].linkedTodoId, 'todo-rt-1');
  assert.strictEqual(restored.pomodoroTasks[0].completedPomos, 2);
  assert.strictEqual(restored.pomodoroTasks[0].targetPomos, 4);
  assert.strictEqual(restored.events.length, 1, '5. Calendar events must round-trip');
  assert.strictEqual(restored.events[0].recurrenceGroupId, 'grp-rt-1');
  assert.strictEqual(restored.todos.length, 1, '6. Todo items must round-trip');
  assert.strictEqual(restored.todos[0].text, 'Consegnare progetto Reti');
  assert.strictEqual(restored.snippets.length, 1, '7. Clipboard snippets must round-trip');
  assert.strictEqual(restored.snippets[0].label, 'Matricola UniPi');

  // 19c: Source hygiene checks for extension API paths and login restore coverage
  const extensionFiles = [
    'src/ExtensionApp.tsx',
    'src/components/UniHubExtension/SourcesModal.tsx',
    'src/components/UniHubExtension/UniHubExtensionPanel.tsx',
    'src/components/UniHubExtension/AuthModal.tsx'
  ];
  for (const relPath of extensionFiles) {
    const content = fs.readFileSync(relPath, 'utf-8');
    assert.ok(!content.includes("fetch('/api/") && !content.includes('fetch("/api/'), `${relPath} must not contain hardcoded relative fetch('/api/...') calls that fail in extension bundles`);
  }

  const cloudSyncSrc = fs.readFileSync('src/utils/useCloudSync.ts', 'utf-8');
  assert.ok(cloudSyncSrc.includes('pagehide'), 'useCloudSync must flush pending sync on pagehide');
  const authModalSrc = fs.readFileSync('src/components/UniHubExtension/AuthModal.tsx', 'utf-8');
  assert.ok(
    authModalSrc.includes('hasRemoteData') &&
      authModalSrc.includes('gemini_api_key') &&
      authModalSrc.includes('pomodoroTasks') &&
      authModalSrc.includes('ics_feeds'),
    'AuthModal must evaluate all 7 data categories on login restore'
  );

  console.log('  ✓ Test 19 passed: All 7 data categories persist to SQLite and re-import cleanly on login.');
}

// Test 20: AI Scan Automatic Recurrence & Event Type Recognition
console.log('Test 20: AI Scan Automatic Recurrence & Event Type Recognition');
{
  const ReactDOMServer = (await import('react-dom/server')).default;
  const { AiScanReviewModal } = await import('../src/components/UniHubExtension/AiScanReviewModal');
  const { expandAiDetectedEvent } = await import('../src/utils/recurrenceUtils');
  const {
    classifyEventCategoryFromText,
    normalizeEventCategory,
    inferRecurrenceFromText,
    parseWithHeuristics
  } = await import('../server/geminiScanner');

  // 20a: Event type / category recognition
  assert.strictEqual(classifyEventCategoryFromText('Lezione straordinaria di Reti Logiche in Aula C2'), 'lezione');
  assert.strictEqual(classifyEventCategoryFromText('Esercitazione di laboratorio di Algoritmi'), 'lezione');
  assert.strictEqual(classifyEventCategoryFromText('Ricevimento studenti del docente ogni giovedì'), 'ricevimento');
  assert.strictEqual(classifyEventCategoryFromText('Scadenza pagamento tasse ISEE in segreteria'), 'scadenza_admin');
  assert.strictEqual(classifyEventCategoryFromText('Iscrizione al piano di studi entro il 15/12/2026'), 'scadenza_admin');
  assert.strictEqual(classifyEventCategoryFromText('Prova in itinere Basi di Dati'), 'prova_itinere');
  assert.strictEqual(classifyEventCategoryFromText("Appello d'esame scritto sessione invernale"), 'esame');
  assert.strictEqual(classifyEventCategoryFromText('Avviso: lezione sospesa domani per assemblea'), 'altro');
  assert.strictEqual(normalizeEventCategory('admin', 'Scadenza domanda di laurea'), 'scadenza_admin');
  assert.strictEqual(normalizeEventCategory('altro', 'Ricevimento settimanale docente'), 'ricevimento');

  // 20b: Recurrence recognition across daily, weekly, custom weekdays, monthly + until clause
  const dailyRec = inferRecurrenceFromText('Tutorato aperto ogni giorno dalle 16:00 alle 18:00');
  assert.strictEqual(dailyRec?.frequency, 'daily');

  const weeklyRec = inferRecurrenceFromText(
    'Ricevimento docente ogni giovedì dalle 14:00 alle 16:00 fino al 24/12/2026',
    new Date(2026, 11, 3)
  );
  assert.strictEqual(weeklyRec?.frequency, 'weekly');
  assert.deepStrictEqual(weeklyRec?.weekdays, [4]);
  assert.strictEqual(weeklyRec?.untilDate, '2026-12-24');

  const customRec = inferRecurrenceFromText('Lezioni di Basi di Dati ogni lunedì e mercoledì alle 09:00');
  assert.strictEqual(customRec?.frequency, 'custom');
  assert.deepStrictEqual(customRec?.weekdays, [1, 3]);

  const monthlyRec = inferRecurrenceFromText('Incontro periodico di dipartimento ogni mese');
  assert.strictEqual(monthlyRec?.frequency, 'monthly');

  // 20c: Heuristic scan extracts category + recurrence + next matching weekday start (not untilDate)
  const scanRefNow = new Date(2026, 11, 3, 10, 0, 0); // Thursday Dec 3, 2026
  const ricScan = parseWithHeuristics(
    'Ricevimento studenti Basi di Dati ogni giovedì dalle 14:00 alle 16:00 fino al 24/12/2026',
    'Moodle Basi di Dati',
    scanRefNow
  );
  assert.strictEqual(ricScan.detectedEvents.length, 1);
  const ricEvt = ricScan.detectedEvents[0];
  assert.strictEqual(ricEvt.category, 'ricevimento');
  assert.strictEqual(ricEvt.recurrence?.frequency, 'weekly');
  assert.strictEqual(ricEvt.recurrence?.untilDate, '2026-12-24');
  assert.ok(ricEvt.start, 'Recurring weekday event must compute an initial start date');
  assert.strictEqual(new Date(ricEvt.start!).getUTCDay(), 4, 'Initial start date must land on Thursday, not untilDate');

  // 20d: Confirm expansion generates linked recurring series sharing recurrenceGroupId
  const expanded = expandAiDetectedEvent(
    {
      title: 'Lezione Reti',
      course: 'Reti Logiche',
      start: new Date(2026, 11, 7, 9, 0, 0).toISOString(), // Monday Dec 7
      end: new Date(2026, 11, 7, 11, 0, 0).toISOString(),
      category: 'lezione',
      recurrence: {
        frequency: 'custom',
        weekdays: [1, 3],
        untilDate: '2026-12-16'
      }
    },
    false
  );
  assert.strictEqual(expanded.length, 4, 'Lun/Mer Dec 7..Dec 16 must expand to 4 occurrences (Dec 7, 9, 14, 16)');
  assert.ok(expanded[0].recurrenceGroupId, 'Expanded AI events must share recurrenceGroupId');
  assert.ok(expanded.every(e => e.recurrenceGroupId === expanded[0].recurrenceGroupId && e.source === 'ai_scan'));

  // 20e: AiScanReviewModal renders recognized category & recurrence chip while keeping Dettagli collapsed
  const reviewHtml = ReactDOMServer.renderToString(
    React.createElement(AiScanReviewModal, {
      events: [
        {
          title: 'Ricevimento Basi di Dati',
          start: new Date(2026, 11, 7, 14, 0, 0).toISOString(),
          end: new Date(2026, 11, 7, 16, 0, 0).toISOString(),
          category: 'ricevimento',
          recurrence: { frequency: 'custom', weekdays: [1, 3], untilDate: '2026-12-23' }
        }
      ],
      summary: '1 evento trovato',
      engineUsed: 'gemini',
      onConfirmEvents: () => {},
      onClose: () => {},
      isGoogleConnected: false,
      referenceDate: scanRefNow
    })
  ).replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(reviewHtml.includes('Ricevimento'), 'AiScanReviewModal must show recognized category label');
  assert.ok(reviewHtml.includes('ai-recurrence-badge-0') && reviewHtml.includes('Lun, Mer'), 'AiScanReviewModal must render detected recurrence pill');
  assert.ok(!reviewHtml.includes('Fino a..'), 'AiScanReviewModal recurrence editor must stay inside collapsed Dettagli by default');

  console.log('  ✓ Test 20 passed: AI Scan recurrence & event category detection verified.');
}

// Test 21: Zero-Knowledge E2EE Vault, Recovery Key & Passkey (WebAuthn ES256 + PRF)
console.log('Test 21: Zero-Knowledge E2EE Vault, Recovery Key & Passkey (WebAuthn ES256 + PRF)');
{
  const http = (await import('node:http')).default;
  const crypto = (await import('node:crypto')).default;
  const ReactDOMServer = (await import('react-dom/server')).default;
  const { DatabaseManager } = await import('../server/db');
  const { createApp } = await import('../server/index');
  const { AuthModal } = await import('../src/components/UniHubExtension/AuthModal');
  const {
    generateRecoveryKey,
    generateSaltBase64,
    generateDek,
    derivePasswordKek,
    deriveRecoveryKek,
    deriveRecoveryAuthProof,
    derivePrfKek,
    wrapDek,
    unwrapDek,
    encryptVaultPayload,
    decryptVaultPayload
  } = await import('../src/utils/e2eeCrypto');

  const e2eeDb = new DatabaseManager(':memory:');
  const { app } = createApp({ db: e2eeDb });

  async function e2eeReq(method: string, path: string, body?: any, token?: string): Promise<{ status: number; body: any }> {
    return new Promise((resolve) => {
      const server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        const reqPayload = body ? JSON.stringify(body) : undefined;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (reqPayload) headers['Content-Length'] = Buffer.byteLength(reqPayload).toString();
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const req = http.request({ hostname: '127.0.0.1', port: addr.port, path, method, headers }, (res: any) => {
          let data = '';
          res.on('data', (chunk: any) => { data += chunk; });
          res.on('end', () => {
            server.close();
            try {
              resolve({ status: res.statusCode, body: JSON.parse(data) });
            } catch {
              resolve({ status: res.statusCode, body: data });
            }
          });
        });
        if (reqPayload) req.write(reqPayload);
        req.end();
      });
    });
  }

  // 21a: Register user and setup E2EE with Password + Recovery Key (using fast iteration count for test speed)
  const regRes = await e2eeReq('POST', '/api/auth/register', {
    username: 'e2ee_student',
    password: 'OldSecretPassword1!'
  });
  assert.strictEqual(regRes.status, 201);
  const userId = regRes.body.user.id;
  const sessionToken = regRes.body.token;

  const saltB64 = generateSaltBase64();
  const testIterations = 10000;
  const dek = await generateDek();
  const recoveryKey = generateRecoveryKey();
  assert.match(recoveryKey, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){5}$/, 'Recovery key must be 24-char XXXX-XXXX-... format');

  const pwdKek = await derivePasswordKek('OldSecretPassword1!', saltB64, testIterations);
  const recKek = await deriveRecoveryKek(recoveryKey, saltB64, testIterations);
  const wrappedDekPassword = await wrapDek(dek, pwdKek);
  const wrappedDekRecovery = await wrapDek(dek, recKek);
  const recoveryAuthProof = await deriveRecoveryAuthProof(recoveryKey, saltB64);

  const secretPayload = {
    events: [{ id: 'ev-secret-1', title: 'Esame Segreto Analisi', category: 'esame', source: 'unihub' }],
    todos: [{ id: 'td-secret-1', text: 'Consegnare Tesi', priority: 'alta', completed: false, createdAt: '2026-12-03T10:00:00Z' }],
    snippets: [{ id: 'sn-secret-1', label: 'Codice Segreto', text: '99887766', category: 'Matricola', createdAt: '2026-12-03T10:00:00Z' }],
    pomodoroTasks: [],
    pomodoroSettings: null,
    gemini_api_key: 'AIzaSySecretZeroKnowledgeKey',
    authTokens: { google_access_token: 'ya29.secret_oauth', ics_feeds: [{ id: 'f1', name: 'Teams', url: 'https://teams.microsoft.com/secret.ics' }] }
  };

  const encryptedVault = await encryptVaultPayload(secretPayload, dek);
  assert.ok(!encryptedVault.includes('Esame Segreto Analisi') && !encryptedVault.includes('AIzaSySecretZeroKnowledgeKey'), 'Encrypted vault must not contain plaintext');

  const setupRes = await e2eeReq('POST', '/api/e2ee/setup', {
    kdfSalt: saltB64,
    kdfIterations: testIterations,
    wrappedDekPassword,
    wrappedDekRecovery,
    recoveryAuthProof,
    encryptedVault
  }, sessionToken);
  assert.strictEqual(setupRes.status, 200);
  assert.strictEqual(setupRes.body.e2ee.enabled, true);

  // 21b: Verify ZERO legacy plaintext tables exist in SQLite database
  const legacyTables = e2eeDb.db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('calendar_events','todo_items','clipboard_snippets','pomodoro_tasks','user_auth_tokens')")
    .all() as Array<{ name: string }>;
  assert.strictEqual(legacyTables.length, 0, 'No plaintext user tables must exist in SQLite schema');

  // Wrong password must fail to unwrap DEK
  const wrongKek = await derivePasswordKek('WrongPassword999!', saltB64, testIterations);
  await assert.rejects(() => unwrapDek(wrappedDekPassword, wrongKek), 'Wrong password must fail AES-GCM unwrap');

  // 21c: Password reset via Recovery Key (zero data loss, server never learns Recovery Key or DEK)
  const bundleRes = await e2eeReq('GET', '/api/e2ee/recovery-bundle?username=e2ee_student');
  assert.strictEqual(bundleRes.status, 200);
  const recKek2 = await deriveRecoveryKek(recoveryKey, bundleRes.body.kdfSalt, bundleRes.body.kdfIterations);
  const unwrappedViaRecovery = await unwrapDek(bundleRes.body.wrappedDekRecovery, recKek2);
  const newPwdKek = await derivePasswordKek('BrandNewPassword2!', bundleRes.body.kdfSalt, bundleRes.body.kdfIterations);
  const newWrappedDekPassword = await wrapDek(unwrappedViaRecovery, newPwdKek);
  const proof2 = await deriveRecoveryAuthProof(recoveryKey, bundleRes.body.kdfSalt);

  const recRes = await e2eeReq('POST', '/api/e2ee/recover-with-key', {
    username: 'e2ee_student',
    recoveryAuthProof: proof2,
    newPassword: 'BrandNewPassword2!',
    newWrappedDekPassword
  });
  assert.strictEqual(recRes.status, 200, 'Recovery with valid Recovery Key must succeed');

  const oldLoginFail = await e2eeReq('POST', '/api/auth/login', { username: 'e2ee_student', password: 'OldSecretPassword1!' });
  assert.strictEqual(oldLoginFail.status, 401, 'Old password must no longer work after recovery');

  const newLoginRes = await e2eeReq('POST', '/api/auth/login', { username: 'e2ee_student', password: 'BrandNewPassword2!' });
  assert.strictEqual(newLoginRes.status, 200);
  const newPwdKekVerify = await derivePasswordKek('BrandNewPassword2!', newLoginRes.body.e2ee.kdfSalt, newLoginRes.body.e2ee.kdfIterations);
  const unlockedDekAfterRecovery = await unwrapDek(newLoginRes.body.e2ee.wrappedDekPassword, newPwdKekVerify);
  const decryptedAfterRecovery = await decryptVaultPayload<any>(newLoginRes.body.e2ee.encryptedVault, unlockedDekAfterRecovery);
  assert.strictEqual(decryptedAfterRecovery.events[0].title, 'Esame Segreto Analisi');
  assert.strictEqual(decryptedAfterRecovery.gemini_api_key, 'AIzaSySecretZeroKnowledgeKey');

  // 21d: Passkey (WebAuthn ES256 P-256 + PRF DEK unlock) cryptographic round-trip
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  const credId = crypto.randomBytes(16).toString('base64url');
  const prfSecret = crypto.randomBytes(32);
  const prfKek = await derivePrfKek(prfSecret, saltB64);
  const wrappedDekPasskey = await wrapDek(unlockedDekAfterRecovery, prfKek);

  const regOptRes = await e2eeReq('POST', '/api/passkey/register/options', {}, newLoginRes.body.token);
  assert.strictEqual(regOptRes.status, 200);
  const regVerRes = await e2eeReq('POST', '/api/passkey/register/verify', {
    challenge: regOptRes.body.challenge,
    credentialId: credId,
    publicKeySpki: spkiDer.toString('base64url'),
    alg: -7,
    prfEnabled: true,
    wrappedDekPasskey,
    label: 'Windows Hello Test'
  }, newLoginRes.body.token);
  assert.strictEqual(regVerRes.status, 200);

  const authOptRes = await e2eeReq('POST', '/api/auth/passkey/options', { username: 'e2ee_student' });
  assert.strictEqual(authOptRes.status, 200);
  assert.ok(authOptRes.body.allowCredentialIds.includes(credId));

  const clientDataObj = { type: 'webauthn.get', challenge: authOptRes.body.challenge, origin: 'http://localhost:3001' };
  const clientDataJSON = Buffer.from(JSON.stringify(clientDataObj), 'utf-8');
  const rpIdHash = crypto.createHash('sha256').update('localhost').digest();
  const flagsAndCounter = Buffer.from([0x05, 0x00, 0x00, 0x00, 0x01]); // UP+UV + counter=1
  const authenticatorData = Buffer.concat([rpIdHash, flagsAndCounter]);
  const signedBytes = Buffer.concat([authenticatorData, crypto.createHash('sha256').update(clientDataJSON).digest()]);
  const signature = crypto.sign('sha256', signedBytes, privateKey);

  const passkeyLoginRes = await e2eeReq('POST', '/api/auth/passkey/verify', {
    challenge: authOptRes.body.challenge,
    credentialId: credId,
    clientDataJSON: clientDataJSON.toString('base64url'),
    authenticatorData: authenticatorData.toString('base64url'),
    signature: signature.toString('base64url')
  });
  assert.strictEqual(passkeyLoginRes.status, 200, 'Valid ES256 Passkey assertion must authenticate');
  assert.ok(passkeyLoginRes.body.token, 'Passkey login must issue session token');

  // Unwrap DEK via PRF and decrypt vault!
  const prfKekLogin = await derivePrfKek(prfSecret, passkeyLoginRes.body.e2ee.kdfSalt);
  const dekViaPasskey = await unwrapDek(passkeyLoginRes.body.passkey.wrappedDekPasskey, prfKekLogin);
  const decryptedViaPasskey = await decryptVaultPayload<any>(passkeyLoginRes.body.e2ee.encryptedVault, dekViaPasskey);
  assert.strictEqual(decryptedViaPasskey.snippets[0].text, '99887766');

  // Tampered challenge/signature must be rejected
  const authOpt2 = await e2eeReq('POST', '/api/auth/passkey/options', { username: 'e2ee_student' });
  const badSigRes = await e2eeReq('POST', '/api/auth/passkey/verify', {
    challenge: authOpt2.body.challenge,
    credentialId: credId,
    clientDataJSON: clientDataJSON.toString('base64url'), // stale challenge
    authenticatorData: authenticatorData.toString('base64url'),
    signature: signature.toString('base64url')
  });
  assert.strictEqual(badSigRes.status, 401, 'Replayed/mismatched Passkey challenge must fail with 401');

  // 21e: AuthModal SSR includes Passkey & Recovery Key controls
  const authModalHtml = ReactDOMServer.renderToString(
    React.createElement(AuthModal, {
      isOpen: true,
      onClose: () => {},
      events: [],
      todos: [],
      snippets: [],
      sources: { googleConnected: false, icsFeeds: [], unipiAgendaMockConnected: false },
      geminiApiKey: ''
    })
  );
  assert.ok(authModalHtml.includes('Accedi con Passkey'), 'AuthModal must render Passkey login button');
  assert.ok(authModalHtml.includes('Usa Recovery Key'), 'AuthModal must render Recovery Key password reset link');
  const authModalSrc21 = fs.readFileSync('src/components/UniHubExtension/AuthModal.tsx', 'utf-8');
  assert.ok(
    authModalSrc21.includes('syncedData?.e2ee') && authModalSrc21.includes('setE2eeStatus(remote.e2ee)'),
    'AuthModal must sync e2eeStatus immediately on login/register and profile reload'
  );

  // 21f: Passkey localhost bridge endpoints for Firefox/Chrome extensions
  const bridgeInitRes = await e2eeReq('POST', '/api/passkey/bridge/init', {
    mode: 'get',
    options: { challenge: 'bridge-chal-123', allowCredentialIds: [credId] }
  });
  assert.strictEqual(bridgeInitRes.status, 200);
  const bridgeId = bridgeInitRes.body.bridgeId;
  assert.ok(bridgeId, 'Bridge init must return bridgeId');

  const bridgeCompleteRes = await e2eeReq('POST', `/api/passkey/bridge/${bridgeId}/complete`, {
    encryptedResult: { iv: 'iv123', ciphertext: 'ct123' }
  });
  assert.strictEqual(bridgeCompleteRes.status, 200);

  const bridgePollRes = await e2eeReq('GET', `/api/passkey/bridge/${bridgeId}?consume=1`);
  assert.strictEqual(bridgePollRes.status, 200);
  assert.strictEqual(bridgePollRes.body.status, 'completed');
  assert.strictEqual(bridgePollRes.body.encryptedResult.ciphertext, 'ct123');

  const bridgePollAfterConsume = await e2eeReq('GET', `/api/passkey/bridge/${bridgeId}`);
  assert.strictEqual(bridgePollAfterConsume.status, 404, 'Consumed bridge session must be deleted');

  const passkeyClientSrc = fs.readFileSync('src/utils/passkeyClient.ts', 'utf-8');
  assert.ok(passkeyClientSrc.includes('runPasskeyViaBridge') && passkeyClientSrc.includes('/passkey-bridge'), 'passkeyClient must route extension WebAuthn calls through localhost bridge');

  console.log('  ✓ Test 21 passed: Zero-Knowledge E2EE vault, Recovery Key reset & Passkey (ES256 + PRF) verified.');
}

// Test 22: Teams & Google Sync Notifications (New & Modified Events) + Moodle Exclusion
console.log('Test 22: Teams & Google Sync Notifications (New & Modified Events) + Moodle Exclusion');
{
  const { reconcileSyncedEvents, mergeNotifications, filterAllowedNotifications } = await import('../src/utils/syncNotifications');

  const baseTeamsEvent: CalendarEvent = {
    id: 'ics-uid-1',
    title: 'Lezione Reti Logiche',
    course: 'Reti Logiche',
    start: '2026-12-10T09:00:00.000Z',
    end: '2026-12-10T11:00:00.000Z',
    location: 'Aula C2',
    category: 'lezione',
    source: 'teams_ics'
  };

  // 22a: First incremental Teams event triggers "Nuovo evento Teams"
  const teamsAdd = reconcileSyncedEvents({
    prevEvents: [],
    incomingEvents: [baseTeamsEvent],
    portal: 'Teams',
    sourceFilter: 'teams_ics',
    feedName: 'Canale Teams'
  });
  assert.strictEqual(teamsAdd.addedCount, 1);
  assert.strictEqual(teamsAdd.newNotifications.length, 1);
  assert.strictEqual(teamsAdd.newNotifications[0].portal, 'Teams');
  assert.ok(teamsAdd.newNotifications[0].title.includes('Nuovo evento Teams: Lezione Reti Logiche'));

  // 22b: Re-syncing identical event emits 0 notifications
  const teamsNoChange = reconcileSyncedEvents({
    prevEvents: teamsAdd.nextEvents,
    incomingEvents: [baseTeamsEvent],
    portal: 'Teams',
    sourceFilter: 'teams_ics',
    feedName: 'Canale Teams'
  });
  assert.strictEqual(teamsNoChange.addedCount, 0);
  assert.strictEqual(teamsNoChange.updatedCount, 0);
  assert.strictEqual(teamsNoChange.newNotifications.length, 0);

  // 22c: Modifying time/location in Teams .ics updates nextEvents AND notifies modification
  const modifiedTeamsEvent: CalendarEvent = {
    ...baseTeamsEvent,
    start: '2026-12-10T10:30:00.000Z',
    end: '2026-12-10T12:30:00.000Z',
    location: 'Aula Magna'
  };
  const teamsMod = reconcileSyncedEvents({
    prevEvents: teamsAdd.nextEvents,
    incomingEvents: [modifiedTeamsEvent],
    portal: 'Teams',
    sourceFilter: 'teams_ics',
    feedName: 'Canale Teams'
  });
  assert.strictEqual(teamsMod.updatedCount, 1);
  assert.strictEqual(teamsMod.nextEvents.find(e => e.id === 'ics-uid-1')?.location, 'Aula Magna');
  assert.strictEqual(teamsMod.newNotifications.length, 1);
  assert.ok(teamsMod.newNotifications[0].title.includes('Evento Teams modificato: Lezione Reti Logiche'));
  assert.ok(teamsMod.newNotifications[0].excerpt.includes('Nuovo luogo: Aula Magna'));
  assert.strictEqual(teamsMod.newNotifications[0].suggestedAction, undefined, 'Auto-applied Teams sync notifications must NOT prompt confirmation button');

  // 22d: Google Calendar sync notifies new & modified events
  const baseGoogleEvent: CalendarEvent = {
    id: 'gcal-ev-1',
    title: 'Ricevimento Prof',
    start: '2026-12-11T14:00:00.000Z',
    end: '2026-12-11T15:00:00.000Z',
    location: 'Studio 12',
    category: 'ricevimento',
    source: 'google'
  };
  const gcalAdd = reconcileSyncedEvents({
    prevEvents: teamsMod.nextEvents,
    incomingEvents: [baseGoogleEvent],
    portal: 'Google',
    sourceFilter: 'google'
  });
  assert.strictEqual(gcalAdd.addedCount, 1);
  assert.strictEqual(gcalAdd.newNotifications[0].portal, 'Google');
  assert.ok(gcalAdd.newNotifications[0].title.includes('Nuovo evento Google: Ricevimento Prof'));

  const gcalMod = reconcileSyncedEvents({
    prevEvents: gcalAdd.nextEvents,
    incomingEvents: [
      { ...baseGoogleEvent, start: '2026-12-11T16:00:00.000Z', end: '2026-12-11T17:00:00.000Z' },
      { ...baseGoogleEvent, id: 'gcal-ev-2', title: 'Seminario AI' }
    ],
    portal: 'Google',
    sourceFilter: 'google'
  });
  assert.strictEqual(gcalMod.addedCount, 1);
  assert.strictEqual(gcalMod.updatedCount, 1);
  assert.strictEqual(gcalMod.newNotifications.length, 2);
  assert.ok(gcalMod.newNotifications.some(n => n.title.includes('Nuovo evento Google: Seminario AI')));
  assert.ok(gcalMod.newNotifications.some(n => n.title.includes('Evento Google modificato: Ricevimento Prof')));
  assert.ok(gcalMod.newNotifications.every(n => !n.suggestedAction), 'Auto-applied Google sync notifications must NOT require confirmation button');

  const panelSyncSrc = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  assert.ok(
    panelSyncSrc.includes('updateGoogleCalendarEvent') && panelSyncSrc.includes('deleteGoogleCalendarEvent'),
    'UniHubExtensionPanel must sync event updates and deletions back to Google Calendar without duplicating'
  );

  // 22e: Moodle/Alice/Valutami strictly stripped and duplicate notifications prevented
  const merged = mergeNotifications(
    [{ id: 'm1', portal: 'Moodle', title: 'Vecchio Moodle', excerpt: 'x', timestamp: new Date().toISOString(), isRead: false }],
    [...teamsMod.newNotifications, ...teamsMod.newNotifications]
  );
  assert.strictEqual(merged.some(n => n.portal === 'Moodle'), false, 'Moodle notifications must be filtered out');
  assert.strictEqual(merged.length, 1, 'Duplicate identical notifications must be deduplicated');
  assert.strictEqual(filterAllowedNotifications(INITIAL_NOTIFICATIONS).some(n => n.portal === 'Moodle'), false);

  console.log('  ✓ Test 22 passed: Teams & Google sync notifications (new + modified) and Moodle removal verified.');
}

// =========================================================================
// TEST 23: Google Auth Auto-Refresh & 1-to-1 Google Event Tracking
// =========================================================================
{
  console.log('\nTest 23: Verifying Google OAuth auto-refresh handling and 1-to-1 googleEventId tracking...');
  const {
    GoogleAuthError,
    isGoogleAuthError,
    getLinkedGoogleEventId
  } = await import('../src/utils/googleCalendar');
  const { reconcileSyncedEvents } = await import('../src/utils/syncNotifications');

  // 23a: isGoogleAuthError recognizes real Google 401 payload ("invalid authentication credentials")
  assert.strictEqual(
    isGoogleAuthError(new Error('Request had invalid authentication credentials. Expected OAuth 2 access token.')),
    true,
    'Google 401 invalid authentication credentials error must trigger silent token refresh'
  );
  assert.strictEqual(isGoogleAuthError(new GoogleAuthError('Token expired', 401)), true);
  assert.strictEqual(isGoogleAuthError({ status: 403, message: 'Forbidden' }), true);
  assert.strictEqual(isGoogleAuthError(new Error('Network timeout')), false);

  // 23b: getLinkedGoogleEventId resolves both gcal-* and local manual/ai events with googleEventId
  assert.strictEqual(getLinkedGoogleEventId('gcal-abc123'), 'abc123');
  assert.strictEqual(
    getLinkedGoogleEventId({ id: 'manual-42', googleEventId: 'g-event-999' }),
    'g-event-999'
  );
  assert.strictEqual(getLinkedGoogleEventId({ id: 'manual-42' }), null);

  // 23c: reconcileSyncedEvents matches local event <-> gcal-* event 1-to-1 via googleEventId without duplicating
  const localLinkedEvent: CalendarEvent = {
    id: 'manual-ricerca-op',
    googleEventId: 'gcal-raw-101',
    title: 'Ricerca Operativa',
    course: 'Personale',
    start: '2026-12-08T10:00:00.000Z',
    end: '2026-12-08T12:00:00.000Z',
    location: 'Aula B',
    category: 'lezione',
    source: 'unihub',
    syncToGoogle: true
  };
  const gcalFetchedSame: CalendarEvent = {
    id: 'gcal-gcal-raw-101',
    googleEventId: 'gcal-raw-101',
    title: 'Ricerca Operativa',
    course: 'Google Calendar',
    start: '2026-12-08T10:00:00.000Z',
    end: '2026-12-08T12:00:00.000Z',
    location: 'Aula B',
    category: 'altro',
    description: '',
    source: 'google',
    syncToGoogle: true
  };

  const noDupResult = reconcileSyncedEvents({
    prevEvents: [localLinkedEvent],
    incomingEvents: [gcalFetchedSame],
    portal: 'Google',
    sourceFilter: 'google'
  });
  assert.strictEqual(noDupResult.nextEvents.length, 1, 'Linked local+Google event must stay 1-to-1 without duplicating');
  assert.strictEqual(noDupResult.nextEvents[0].id, 'manual-ricerca-op', 'Local event ID must be preserved on 1-to-1 match');
  assert.strictEqual(noDupResult.addedCount, 0);
  assert.strictEqual(noDupResult.updatedCount, 0);

  const gcalMovedResult = reconcileSyncedEvents({
    prevEvents: noDupResult.nextEvents,
    incomingEvents: [{ ...gcalFetchedSame, start: '2026-12-08T14:00:00.000Z', end: '2026-12-08T16:00:00.000Z' }],
    portal: 'Google',
    sourceFilter: 'google'
  });
  assert.strictEqual(gcalMovedResult.nextEvents.length, 1);
  assert.strictEqual(gcalMovedResult.nextEvents[0].id, 'manual-ricerca-op');
  assert.strictEqual(gcalMovedResult.nextEvents[0].start, '2026-12-08T14:00:00.000Z');
  assert.strictEqual(gcalMovedResult.updatedCount, 1);

  // 23d: Verify token auto-refresh & persistence wiring across files
  const sourcesModalSrc = fs.readFileSync('src/components/UniHubExtension/SourcesModal.tsx', 'utf-8');
  const extAppSrc = fs.readFileSync('src/ExtensionApp.tsx', 'utf-8');
  const webAppSrc = fs.readFileSync('src/App.tsx', 'utf-8');
  const panelSrc = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  const apiClientSrc = fs.readFileSync('src/utils/apiClient.ts', 'utf-8');
  const gcalUtilSrc = fs.readFileSync('src/utils/googleCalendar.ts', 'utf-8');

  assert.ok(sourcesModalSrc.includes('isGoogleAuthError'), 'SourcesModal must use isGoogleAuthError');
  assert.ok(extAppSrc.includes('runWithGoogleTokenRefresh'), 'ExtensionApp must use runWithGoogleTokenRefresh');
  assert.ok(webAppSrc.includes('runWithGoogleTokenRefresh'), 'App must use runWithGoogleTokenRefresh');
  assert.ok(
    panelSrc.includes('runWithGoogleTokenRefresh') && panelSrc.includes('getLinkedGoogleEventId'),
    'UniHubExtensionPanel must propagate updates/deletes with runWithGoogleTokenRefresh and getLinkedGoogleEventId'
  );
  assert.ok(apiClientSrc.includes('googleEventId:'), 'apiClient pushRemoteSync must persist googleEventId');
  assert.ok(
    gcalUtilSrc.includes('isPromiseIdentity'),
    'googleCalendar connectGoogleCalendar must support Promise-based browser.identity.launchWebAuthFlow'
  );

  console.log('  ✓ Test 23 passed: Google OAuth auto-refresh & 1-to-1 googleEventId tracking verified.');
}

// =========================================================================
// TEST 24: Persistent Background Pomodoro Timer & Catchup Rehydration
// =========================================================================
{
  console.log('\nTest 24: Verifying timestamp-based Pomodoro runtime persistence & catchup rehydration...');
  const {
    DEFAULT_POMODORO_SETTINGS,
    POMODORO_RUNTIME_STORAGE_KEY,
    rehydratePomodoroRuntime,
    applyCompletedPomodorosToTasks
  } = await import('../src/utils/pomodoro');

  const baseNow = 1_796_400_000_000;

  // 24a: Running Pomodoro keeps counting down cleanly while extension is closed
  const stillRunning = rehydratePomodoroRuntime(
    {
      mode: 'pomodoro',
      isRunning: true,
      remainingSeconds: 1500,
      totalSeconds: 1500,
      targetEndTimeMs: baseNow + 905_000,
      sessionActive: true,
      completedPomodorosInCycle: 0,
      activeTaskId: 'p1',
      updatedAtMs: baseNow - 595_000
    },
    DEFAULT_POMODORO_SETTINGS,
    baseNow
  );
  assert.strictEqual(stillRunning.state.isRunning, true);
  assert.strictEqual(stillRunning.state.remainingSeconds, 905);
  assert.strictEqual(stillRunning.completedPomodorosDelta, 0);

  // 24b: Timer finishing while closed (autoStartBreaks = false) advances to break paused & counts completed Pomodoro
  const endedManual = rehydratePomodoroRuntime(
    {
      mode: 'pomodoro',
      isRunning: true,
      remainingSeconds: 600,
      totalSeconds: 1500,
      targetEndTimeMs: baseNow - 120_000,
      sessionActive: true,
      completedPomodorosInCycle: 0,
      activeTaskId: 'p1',
      updatedAtMs: baseNow - 720_000
    },
    { ...DEFAULT_POMODORO_SETTINGS, autoStartBreaks: false },
    baseNow
  );
  assert.strictEqual(endedManual.mode, 'shortBreak');
  assert.strictEqual(endedManual.state.isRunning, false);
  assert.strictEqual(endedManual.state.remainingSeconds, 300);
  assert.strictEqual(endedManual.completedPomodorosDelta, 1);
  assert.strictEqual(endedManual.completedPomodorosInCycle, 1);
  assert.strictEqual(endedManual.lastCompletedPhase, 'pomodoro');

  // 24c: Timer finishing while closed (autoStartBreaks = true) lands inside ongoing break countdown
  const endedAutoBreak = rehydratePomodoroRuntime(
    {
      mode: 'pomodoro',
      isRunning: true,
      remainingSeconds: 600,
      totalSeconds: 1500,
      targetEndTimeMs: baseNow - 120_000,
      sessionActive: true,
      completedPomodorosInCycle: 0,
      activeTaskId: 'p1',
      updatedAtMs: baseNow - 720_000
    },
    { ...DEFAULT_POMODORO_SETTINGS, autoStartBreaks: true },
    baseNow
  );
  assert.strictEqual(endedAutoBreak.mode, 'shortBreak');
  assert.strictEqual(endedAutoBreak.state.isRunning, true);
  assert.strictEqual(endedAutoBreak.state.remainingSeconds, 180);
  assert.strictEqual(endedAutoBreak.completedPomodorosDelta, 1);

  // 24d: Paused timer preserves exact remainingSeconds without expiring
  const paused = rehydratePomodoroRuntime(
    {
      mode: 'pomodoro',
      isRunning: false,
      remainingSeconds: 420,
      totalSeconds: 1500,
      targetEndTimeMs: null,
      sessionActive: true,
      completedPomodorosInCycle: 0,
      activeTaskId: 'p1',
      updatedAtMs: baseNow - 600_000
    },
    DEFAULT_POMODORO_SETTINGS,
    baseNow
  );
  assert.strictEqual(paused.state.isRunning, false);
  assert.strictEqual(paused.state.remainingSeconds, 420);
  assert.strictEqual(paused.targetEndTimeMs, null);

  // 24e: Multiple Pomodoros completed offline credit tasks sequentially
  const catchupTasks = applyCompletedPomodorosToTasks(
    [
      { id: 't1', title: 'Ripasso Algebra', completedPomos: 1, targetPomos: 2, completed: false },
      { id: 't2', title: 'Esercizi Fisica', completedPomos: 0, targetPomos: 2, completed: false }
    ],
    2,
    't1',
    true
  );
  assert.strictEqual(catchupTasks.nextTasks[0].completedPomos, 2);
  assert.strictEqual(catchupTasks.nextTasks[0].completed, true);
  assert.strictEqual(catchupTasks.nextTasks[1].completedPomos, 1);
  assert.strictEqual(catchupTasks.nextActiveTaskId, 't2');

  // 24f: Background script & UniHubExtensionPanel persistence checks
  const panelSrc24 = fs.readFileSync('src/components/UniHubExtension/UniHubExtensionPanel.tsx', 'utf-8');
  const bgSrc24 = fs.readFileSync('public/background.js', 'utf-8');
  assert.ok(
    panelSrc24.includes('POMODORO_RUNTIME_STORAGE_KEY') &&
      panelSrc24.includes('rehydratePomodoroRuntime') &&
      panelSrc24.includes('pomodoroTargetEndTimeMs'),
    'UniHubExtensionPanel must persist & rehydrate Pomodoro timer via targetEndTimeMs'
  );
  assert.ok(
    bgSrc24.includes(POMODORO_RUNTIME_STORAGE_KEY) &&
      bgSrc24.includes('unihub_pomodoro_end') &&
      bgSrc24.includes('setBadgeText'),
    'background.js must schedule Pomodoro alarms and update toolbar badge text when closed'
  );

  console.log('  ✓ Test 24 passed: Persistent background Pomodoro timer & catchup rehydration verified.');
}

// =========================================================================
// TEST 25: Configurable BACKEND_SERVER_IP Resolution Across App & Build
// =========================================================================
{
  console.log('\nTest 25: Verifying configurable BACKEND_SERVER_IP resolution...');
  const { parseBackendOrigin, getBackendOrigin } = await import('../src/utils/backendConfig');
  const { getApiBaseUrl } = await import('../src/utils/apiClient');

  assert.strictEqual(parseBackendOrigin(undefined), 'http://localhost:3001');
  assert.strictEqual(parseBackendOrigin('192.168.1.42'), 'http://192.168.1.42:3001');
  assert.strictEqual(parseBackendOrigin('10.0.0.5:4500'), 'http://10.0.0.5:4500');
  assert.strictEqual(parseBackendOrigin('https://unihub.example.com/'), 'https://unihub.example.com');

  const prevIp = process.env.BACKEND_SERVER_IP;
  try {
    process.env.BACKEND_SERVER_IP = '192.168.1.99';
    assert.strictEqual(getBackendOrigin(), 'http://192.168.1.99:3001');
    assert.strictEqual(getApiBaseUrl(), 'http://192.168.1.99:3001/api');
  } finally {
    if (prevIp === undefined) {
      delete process.env.BACKEND_SERVER_IP;
    } else {
      process.env.BACKEND_SERVER_IP = prevIp;
    }
  }

  const extSrc25 = fs.readFileSync('src/ExtensionApp.tsx', 'utf-8');
  const sourcesSrc25 = fs.readFileSync('src/components/UniHubExtension/SourcesModal.tsx', 'utf-8');
  const viteSrc25 = fs.readFileSync('vite.config.ts', 'utf-8');
  const prepSrc25 = fs.readFileSync('scripts/prepare-extension.js', 'utf-8');
  const srvSrc25 = fs.readFileSync('server/index.ts', 'utf-8');

  assert.ok(!extSrc25.includes('http://localhost:3001'), 'ExtensionApp must not hardcode localhost:3001');
  assert.ok(!sourcesSrc25.includes('http://localhost:3001'), 'SourcesModal must not hardcode localhost:3001');
  assert.ok(viteSrc25.includes('BACKEND_SERVER_') && viteSrc25.includes('loadEnv'), 'vite.config.ts must expose & proxy BACKEND_SERVER_IP');
  assert.ok(prepSrc25.includes('BACKEND_SERVER_IP'), 'prepare-extension.js must inject BACKEND_SERVER_IP host_permissions');
  assert.ok(srvSrc25.includes('BACKEND_SERVER_IP'), 'server/index.ts must read BACKEND_SERVER_IP');

  console.log('  ✓ Test 25 passed: Configurable BACKEND_SERVER_IP verified.');
}

console.log('\n--- ALL VERIFICATION TESTS PASSED SUCCESSFULLY! ---');
