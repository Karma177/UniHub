import React, { useState } from 'react';
import { Sparkles, Calendar, Check, X, ChevronDown, Plus, AlertTriangle, Repeat } from 'lucide-react';
import { AiDetectedEvent, AiDetectedRecurrence, CalendarEvent, EventCategory } from '../../types';
import {
  formatRelativeAcademicTime,
  formatIsoToItalianDateTime,
  parseItalianDateTimeInput,
  formatItalianSlashDate,
  autoFormatItalianDateSlashInput,
  parseItalianDateToYyyyMmDd
} from '../../utils/timeUtils';
import {
  ITALIAN_WEEKDAY_OPTIONS,
  RecurrenceFrequency,
  formatRecurrenceSummaryLabel,
  getDefaultUntilDate,
  formatYyyyMmDd
} from '../../utils/recurrenceUtils';

interface AiScanReviewModalProps {
  events: AiDetectedEvent[];
  summary: string;
  engineUsed: 'gemini' | 'heuristic_parser';
  existingEvents?: CalendarEvent[];
  onConfirmEvents: (eventsToAdd: AiDetectedEvent[], syncToGoogle: boolean) => void;
  onImportSingleEvent?: (eventToAdd: AiDetectedEvent, syncToGoogle: boolean) => void;
  onClose: () => void;
  isGoogleConnected: boolean;
  referenceDate?: Date;
}

const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  lezione: 'Lezione',
  ricevimento: 'Ricevimento',
  prova_itinere: 'Prova in itinere',
  esame: 'Esame',
  scadenza_admin: 'Scadenza Admin',
  altro: 'Altro'
};

const RECURRENCE_FREQUENCY_OPTIONS: Array<{ value: RecurrenceFrequency; label: string }> = [
  { value: 'once', label: 'Una volta' },
  { value: 'daily', label: 'Ogni giorno' },
  { value: 'weekly', label: 'Ogni settimana' },
  { value: 'monthly', label: 'Ogni mese' },
  { value: 'custom', label: 'Personalizzato' }
];

function formatDateTimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export const AiScanReviewModal: React.FC<AiScanReviewModalProps> = ({
  events,
  engineUsed,
  existingEvents = [],
  onConfirmEvents,
  onImportSingleEvent,
  onClose,
  isGoogleConnected,
  referenceDate
}) => {
  const refNow = referenceDate ?? new Date();

  // Clean initial events: sanitize hallucinated default dates (e.g. 2026-01-01 when text had no date)
  const [editableEvents, setEditableEvents] = useState<AiDetectedEvent[]>(() => {
    return events.map(e => {
      let start = e.start;
      let end = e.end;
      if (!start || start === 'null' || start === '') {
        start = null;
      } else {
        const d = new Date(start);
        if (isNaN(d.getTime())) {
          start = null;
        } else {
          const iso = d.toISOString();
          if (iso.startsWith('1970-01-01') || (iso.startsWith('2026-01-01') && !e.title?.toLowerCase().includes('capodanno') && !e.title?.toLowerCase().includes('1 gennaio'))) {
            start = null;
          }
        }
      }
      return {
        ...e,
        start,
        end: start ? end : null
      };
    });
  });

  const [syncToGoogle, setSyncToGoogle] = useState(isGoogleConnected);
  const [expandedDetails, setExpandedDetails] = useState<Record<number, boolean>>({});
  const [importedIndices, setImportedIndices] = useState<Set<number>>(new Set());
  const [highlightedDateIndex, setHighlightedDateIndex] = useState<number | null>(null);
  const [showPastSection, setShowPastSection] = useState(false);
  const [rawDateInputs, setRawDateInputs] = useState<{ [key: string]: string }>({});

  // Duplicate detection against existing calendar events
  const isDuplicate = (evt: AiDetectedEvent): boolean => {
    if (!existingEvents || existingEvents.length === 0) return false;
    const normTitle = evt.title.trim().toLowerCase();
    return existingEvents.some(ex => {
      const exTitle = ex.title.trim().toLowerCase();
      if (exTitle === normTitle) {
        if (!evt.start && !ex.start) return true;
        if (evt.start && ex.start) {
          return new Date(evt.start).toDateString() === new Date(ex.start).toDateString();
        }
      }
      return false;
    });
  };

  // Past event check (only if valid date exists)
  const isPastEvent = (evt: AiDetectedEvent): boolean => {
    if (!evt.start) return false;
    const t = new Date(evt.start).getTime();
    return !isNaN(t) && t < refNow.getTime();
  };

  // Smart initial selection:
  // - Valid future date & not duplicate: selected
  // - No date or duplicate or past: unselected
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(() => {
    const initial = new Set<number>();
    editableEvents.forEach((evt, idx) => {
      const dup = isDuplicate(evt);
      const past = isPastEvent(evt);
      const hasDate = !!evt.start;
      if (hasDate && !past && !dup) {
        initial.add(idx);
      }
    });
    // Fallback: if single event with date, select it
    if (initial.size === 0 && editableEvents.length === 1 && editableEvents[0].start) {
      initial.add(0);
    }
    return initial;
  });

  const toggleSelect = (index: number) => {
    const next = new Set(selectedIndices);
    if (next.has(index)) {
      next.delete(index);
    } else {
      next.add(index);
      // If event has no date, expand details to let user add date immediately
      if (!editableEvents[index].start) {
        setHighlightedDateIndex(index);
      }
    }
    setSelectedIndices(next);
  };

  const toggleDetails = (index: number) => {
    setExpandedDetails(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  const handleFieldChange = (index: number, field: string, value: any) => {
    const updated = [...editableEvents];
    updated[index] = { ...updated[index], [field]: value };
    setEditableEvents(updated);
    if (field === 'start' && value) {
      setHighlightedDateIndex(null);
    }
  };

  const handleDateTimeChange = (index: number, field: 'start' | 'end', rawValue: string) => {
    if (!rawValue) {
      handleFieldChange(index, field, null);
      return;
    }
    const parsed = new Date(rawValue);
    if (isNaN(parsed.getTime())) return;
    handleFieldChange(index, field, parsed.toISOString());
  };

  const handleImportSingle = (index: number) => {
    const eventToImport = editableEvents[index];
    if (onImportSingleEvent) {
      onImportSingleEvent(eventToImport, syncToGoogle);
    } else {
      onConfirmEvents([eventToImport], syncToGoogle);
      return;
    }

    const nextImported = new Set(importedIndices);
    nextImported.add(index);
    setImportedIndices(nextImported);

    // Remove from selected list
    const nextSelected = new Set(selectedIndices);
    nextSelected.delete(index);
    setSelectedIndices(nextSelected);

    if (nextImported.size >= editableEvents.length) {
      onClose();
    }
  };

  const handleConfirmSelected = () => {
    const eventsToAdd = editableEvents.filter((_, idx) => selectedIndices.has(idx) && !importedIndices.has(idx));
    if (eventsToAdd.length > 0) {
      onConfirmEvents(eventsToAdd, syncToGoogle);
    } else if (importedIndices.size > 0) {
      onClose();
    }
  };

  if (editableEvents.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 border border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
              <Sparkles size={16} className="text-amber-500" aria-hidden="true" />
              <span>Nessun evento rilevato</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-500 hover:text-slate-700"
              aria-label="Chiudi"
              title="Chiudi"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <p className="text-xs text-slate-600 mb-4">
            Non sono state individuate prove in itinere, scadenze o date esplicite nel testo della pagina selezionata.
          </p>
          <div className="text-right">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg"
            >
              Chiudi
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Split into active vs past events
  const activeEventsWithIndex = editableEvents
    .map((evt, idx) => ({ evt, idx }))
    .filter(({ evt }) => !isPastEvent(evt));

  const pastEventsWithIndex = editableEvents
    .map((evt, idx) => ({ evt, idx }))
    .filter(({ evt }) => isPastEvent(evt));

  const countActiveSelected = selectedIndices.size;

  const renderEventCard = (evt: AiDetectedEvent, idx: number, isPast: boolean = false) => {
    const isDetailsOpen = !!expandedDetails[idx];
    const isSelected = selectedIndices.has(idx);
    const isImported = importedIndices.has(idx);
    const isDup = isDuplicate(evt);
    const hasDate = !!evt.start;
    const isHighlighted = highlightedDateIndex === idx;
    const recSummary = formatRecurrenceSummaryLabel(evt.recurrence);
    const activeFrequency: RecurrenceFrequency = evt.recurrence?.frequency || 'once';

    // Relative countdown is computed ONLY if date is present
    const relativeTime = hasDate ? formatRelativeAcademicTime(evt.start, refNow) : null;

    const handleRecurrenceChange = (nextRec: AiDetectedRecurrence | undefined) => {
      handleFieldChange(idx, 'recurrence', nextRec);
    };

    return (
      <div
        key={idx}
        className={`border rounded-xl p-4 bg-slate-50/50 space-y-3 transition-all ${
          isHighlighted ? 'border-amber-400 ring-2 ring-amber-200' : 'border-slate-200'
        } ${isPast ? 'opacity-75' : ''}`}
      >
        {/* Event Header: Checkbox + Category + Recurrence Badge + Relative Countdown */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <input
              type="checkbox"
              checked={isSelected}
              disabled={isImported}
              onChange={() => toggleSelect(idx)}
              aria-label={`Seleziona ${evt.title}`}
              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <span className="text-xs font-bold uppercase tracking-wider text-blue-800 bg-blue-100 px-2 py-0.5 rounded">
              {EVENT_CATEGORY_LABELS[evt.category] || evt.category.replace('_', ' ')}
            </span>
            {recSummary && (
              <span
                data-testid={`ai-recurrence-badge-${idx}`}
                className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200"
              >
                <Repeat size={10} aria-hidden="true" />
                <span>{recSummary}</span>
              </span>
            )}
            {isDup && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                Già nel calendario
              </span>
            )}
          </div>

          <div>
            {relativeTime && relativeTime.label ? (
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded border ${
                  relativeTime.urgency === 'critical'
                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                    : relativeTime.urgency === 'warning'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : relativeTime.urgency === 'past'
                    ? 'bg-slate-200 text-slate-800 border-slate-300'
                    : 'bg-blue-50 text-blue-800 border-blue-200'
                }`}
              >
                {relativeTime.label}
              </span>
            ) : (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded border border-dashed bg-slate-100 text-slate-600 border-slate-300">
                Aggiungi data
              </span>
            )}
          </div>
        </div>

        {/* Essential Field 1: Titolo */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
            Titolo
          </label>
          <input
            type="text"
            value={evt.title}
            onChange={(e) => handleFieldChange(idx, 'title', e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500"
          />
        </div>

        {/* Essential Field 2: Data Inizio */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
            Data Inizio (gg-mm-aa)
          </label>
          <input
            type="text"
            value={rawDateInputs[`start-${idx}`] ?? formatIsoToItalianDateTime(evt.start)}
            onChange={(e) => {
              const val = e.target.value;
              setRawDateInputs(prev => ({ ...prev, [`start-${idx}`]: val }));
              if (!val.trim()) {
                handleFieldChange(idx, 'start', null);
              } else {
                const parsed = parseItalianDateTimeInput(val);
                if (parsed) {
                  handleFieldChange(idx, 'start', parsed);
                }
              }
            }}
            onBlur={() => {
              if (evt.start) {
                setRawDateInputs(prev => ({ ...prev, [`start-${idx}`]: formatIsoToItalianDateTime(evt.start) }));
              }
            }}
            placeholder="gg-mm-aa, HH:mm (es. 05-11-26, 15:00)"
            className={`w-full bg-white border rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500 ${
              isHighlighted ? 'border-amber-400 ring-1 ring-amber-300' : 'border-slate-300'
            }`}
          />
        </div>

        {/* Collapsible Dettagli Dropdown */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => toggleDetails(idx)}
            aria-expanded={isDetailsOpen}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-blue-700 py-1.5 px-2.5 rounded-lg bg-white border border-slate-200 transition-colors cursor-pointer"
          >
            <span>Dettagli</span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`transform transition-transform ${isDetailsOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {isDetailsOpen && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 space-y-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Data Fine (gg-mm-aa)
                </label>
                <input
                  type="text"
                  value={rawDateInputs[`end-${idx}`] ?? formatIsoToItalianDateTime(evt.end)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRawDateInputs(prev => ({ ...prev, [`end-${idx}`]: val }));
                    if (!val.trim()) {
                      handleFieldChange(idx, 'end', null);
                    } else {
                      const parsed = parseItalianDateTimeInput(val);
                      if (parsed) {
                        handleFieldChange(idx, 'end', parsed);
                      }
                    }
                  }}
                  onBlur={() => {
                    if (evt.end) {
                      setRawDateInputs(prev => ({ ...prev, [`end-${idx}`]: formatIsoToItalianDateTime(evt.end) }));
                    }
                  }}
                  placeholder="gg-mm-aa, HH:mm (es. 05-11-26, 17:00)"
                  className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Aula / Luogo
                  </label>
                  <input
                    type="text"
                    value={evt.location || ''}
                    onChange={(e) => handleFieldChange(idx, 'location', e.target.value)}
                    placeholder="es. Aula C2 o Teams"
                    className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Insegnamento / Corso
                  </label>
                  <input
                    type="text"
                    value={evt.course || ''}
                    onChange={(e) => handleFieldChange(idx, 'course', e.target.value)}
                    placeholder="es. Basi di Dati"
                    className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Tipo Evento
                </label>
                <select
                  value={evt.category}
                  onChange={(e) => handleFieldChange(idx, 'category', e.target.value as EventCategory)}
                  aria-label="Tipo Evento"
                  className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                >
                  {(Object.keys(EVENT_CATEGORY_LABELS) as EventCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EVENT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Ripetizione */}
              <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-700">
                  <Repeat size={12} className="text-blue-600" aria-hidden="true" />
                  <span>Ripetizione</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RECURRENCE_FREQUENCY_OPTIONS.map((opt) => {
                    const isActive = activeFrequency === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          if (opt.value === 'once') {
                            handleRecurrenceChange(undefined);
                            return;
                          }
                          const baseStartYmd = evt.start ? formatYyyyMmDd(new Date(evt.start)) : formatYyyyMmDd(refNow);
                          const baseDay = evt.start ? new Date(evt.start).getDay() : refNow.getDay();
                          handleRecurrenceChange({
                            frequency: opt.value,
                            weekdays:
                              opt.value === 'custom'
                                ? (evt.recurrence?.weekdays?.length ? evt.recurrence.weekdays : [baseDay])
                                : evt.recurrence?.weekdays,
                            untilDate: evt.recurrence?.untilDate || getDefaultUntilDate(baseStartYmd, opt.value)
                          });
                        }}
                        className={`px-2 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {activeFrequency === 'custom' && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {ITALIAN_WEEKDAY_OPTIONS.map((dayOpt) => {
                      const currentDays = evt.recurrence?.weekdays || [];
                      const selected = currentDays.includes(dayOpt.value);
                      return (
                        <button
                          key={dayOpt.value}
                          type="button"
                          onClick={() => {
                            const nextDays = selected
                              ? currentDays.filter((d) => d !== dayOpt.value)
                              : [...currentDays, dayOpt.value];
                            handleRecurrenceChange({
                              ...evt.recurrence,
                              frequency: 'custom',
                              weekdays: nextDays.length > 0 ? nextDays : [dayOpt.value]
                            });
                          }}
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border cursor-pointer ${
                            selected
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {dayOpt.short}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeFrequency !== 'once' && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-[11px] font-semibold text-slate-600 shrink-0">Fino a..</span>
                    <input
                      type="text"
                      value={
                        rawDateInputs[`until-${idx}`] ??
                        (evt.recurrence?.untilDate ? formatItalianSlashDate(`${evt.recurrence.untilDate}T12:00:00`) : '')
                      }
                      onChange={(e) => {
                        const prevVal =
                          rawDateInputs[`until-${idx}`] ??
                          (evt.recurrence?.untilDate ? formatItalianSlashDate(`${evt.recurrence.untilDate}T12:00:00`) : '');
                        const formatted = autoFormatItalianDateSlashInput(e.target.value, prevVal);
                        setRawDateInputs((prev) => ({ ...prev, [`until-${idx}`]: formatted }));
                        const parsedYmd = parseItalianDateToYyyyMmDd(formatted);
                        if (parsedYmd) {
                          handleRecurrenceChange({
                            ...evt.recurrence,
                            frequency: activeFrequency,
                            untilDate: parsedYmd
                          });
                        }
                      }}
                      placeholder="gg/mm/aa"
                      className="flex-1 bg-white border border-slate-300 rounded-md px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Note e Istruzioni
                </label>
                <textarea
                  value={evt.description || ''}
                  onChange={(e) => handleFieldChange(idx, 'description', e.target.value)}
                  rows={2}
                  placeholder="Aggiungi note o istruzioni..."
                  className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-700 focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Google Calendar sync toggle */}
              <label className="bg-white border border-slate-200 rounded-lg px-2.5 py-2 flex items-center justify-between cursor-pointer hover:border-blue-300 transition-colors">
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <rect x="3" y="4" width="18" height="18" rx="3" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
                    <path d="M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2H3V7z" fill="#4285F4" />
                    <rect x="6" y="12" width="4" height="4" rx="0.8" fill="#34A853" />
                    <rect x="14" y="12" width="4" height="4" rx="0.8" fill="#FBBC05" />
                    <rect x="10" y="12" width="4" height="4" rx="0.8" fill="#EA4335" />
                  </svg>
                  <span>Google Calendar</span>
                </span>
                <input
                  type="checkbox"
                  checked={syncToGoogle}
                  onChange={(e) => setSyncToGoogle(e.target.checked)}
                  aria-label="Sincronizza su Google Calendar"
                  title="Sincronizza su Google Calendar"
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
              </label>
            </div>
          )}
        </div>

        {/* Pulsante per importare l'evento singolarmente */}
        <div className="flex justify-end pt-1">
          {importedIndices.has(idx) ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg">
              <Check size={12} className="text-emerald-600" aria-hidden="true" />
              <span>Importato</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => handleImportSingle(idx)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 active:bg-blue-200 border border-blue-200 rounded-lg transition-colors cursor-pointer shadow-2xs hover:shadow-xs"
              title="Importa questo evento singolarmente"
            >
              <Plus size={12} aria-hidden="true" />
              <span>Importa questo evento</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-300 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="bg-blue-600 text-white px-3.5 sm:px-5 py-3.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Calendar size={17} className="text-blue-100" aria-hidden="true" />
            <h3 className="font-bold text-sm">Nuovo Evento</h3>
            {engineUsed === 'gemini' && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 shadow-xs"
                title="Rilevato con Gemini AI"
              >
                <Sparkles size={10} className="text-amber-700" aria-hidden="true" />
                AI
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            title="Chiudi"
            className="text-blue-100 hover:text-white transition-colors cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Body content */}
        <div className="p-3.5 sm:p-5 space-y-4 min-h-0 overflow-y-auto flex-1">
          {/* Exact count banner when 2+ events */}
          {editableEvents.length >= 2 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-xs font-semibold text-blue-900 flex items-center justify-between">
              <span>{editableEvents.length} eventi trovati</span>
              <span className="text-[11px] font-normal text-blue-700">{selectedIndices.size} selezionati</span>
            </div>
          )}

          {/* Active events list */}
          <div className="space-y-3">
            {activeEventsWithIndex.map(({ evt, idx }) => renderEventCard(evt, idx, false))}
          </div>

          {/* Collapsible Past Events section */}
          {pastEventsWithIndex.length > 0 && (
            <div className="pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowPastSection(!showPastSection)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-500 hover:text-slate-800 py-1.5 px-2 rounded-lg bg-slate-50 border border-slate-200 transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <AlertTriangle size={13} className="text-slate-400" />
                  <span>Eventi passati ({pastEventsWithIndex.length})</span>
                </span>
                <ChevronDown
                  size={14}
                  className={`transform transition-transform ${showPastSection ? 'rotate-180' : ''}`}
                />
              </button>

              {showPastSection && (
                <div className="mt-2 space-y-3">
                  {pastEventsWithIndex.map(({ evt, idx }) => renderEventCard(evt, idx, true))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="bg-slate-50 border-t border-slate-200 px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            {importedIndices.size > 0 ? 'Chiudi' : 'Annulla'}
          </button>

          <button
            type="button"
            onClick={handleConfirmSelected}
            disabled={countActiveSelected === 0 && importedIndices.size === 0}
            className={`px-4 py-2 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors ${
              countActiveSelected === 0 && importedIndices.size === 0
                ? 'bg-blue-400 cursor-not-allowed opacity-75'
                : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800 cursor-pointer'
            }`}
          >
            <Check size={14} aria-hidden="true" />
            <span>Aggiungi al Calendario ({countActiveSelected})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
