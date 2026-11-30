import React, { useState } from 'react';
import { Sparkles, Calendar, Check, X, ChevronDown, Plus } from 'lucide-react';
import { CalendarEvent } from '../../types';
import { formatRelativeAcademicTime } from '../../utils/timeUtils';

interface AiScanReviewModalProps {
  events: Omit<CalendarEvent, 'id' | 'source'>[];
  summary: string;
  engineUsed: 'gemini' | 'heuristic_parser';
  onConfirmEvents: (eventsToAdd: Omit<CalendarEvent, 'id' | 'source'>[], syncToGoogle: boolean) => void;
  onImportSingleEvent?: (eventToAdd: Omit<CalendarEvent, 'id' | 'source'>, syncToGoogle: boolean) => void;
  onClose: () => void;
  isGoogleConnected: boolean;
  referenceDate?: Date;
}

function formatDateTimeLocal(iso?: string): string {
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
  onConfirmEvents,
  onImportSingleEvent,
  onClose,
  isGoogleConnected,
  referenceDate
}) => {
  const refNow = referenceDate ?? new Date();
  const [editableEvents, setEditableEvents] = useState(events);
  const [syncToGoogle, setSyncToGoogle] = useState(isGoogleConnected);
  const [expandedDetails, setExpandedDetails] = useState<Record<number, boolean>>({});
  const [importedIndices, setImportedIndices] = useState<Set<number>>(new Set());

  const toggleDetails = (index: number) => {
    setExpandedDetails(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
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

    if (nextImported.size >= editableEvents.length) {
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

  const handleFieldChange = (index: number, field: string, value: any) => {
    const updated = [...editableEvents];
    updated[index] = { ...updated[index], [field]: value };
    setEditableEvents(updated);
  };

  const handleDateTimeChange = (index: number, field: 'start' | 'end', rawValue: string) => {
    if (!rawValue) return;
    const parsed = new Date(rawValue);
    if (isNaN(parsed.getTime())) return;
    handleFieldChange(index, field, parsed.toISOString());
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-300 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-blue-600 text-white px-5 py-3.5 flex items-center justify-between">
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
            className="text-blue-100 hover:text-white transition-colors"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Body content */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {editableEvents.length >= 2 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-xs font-semibold text-blue-900">
              {editableEvents.length}+ eventi trovati
            </div>
          )}

          {editableEvents.map((evt, idx) => {
            const relativeTime = formatRelativeAcademicTime(evt.start, refNow);
            const isDetailsOpen = !!expandedDetails[idx];

            return (
              <div key={idx} className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3">
                {/* Event Relative Countdown Badge */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-800 bg-blue-100 px-2 py-0.5 rounded">
                    {evt.category.replace('_', ' ')}
                  </span>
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
                    Data Inizio
                  </label>
                  <input
                    type="datetime-local"
                    value={formatDateTimeLocal(evt.start)}
                    onChange={(e) => handleDateTimeChange(idx, 'start', e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-md px-2 py-1.5 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Collapsible Dettagli Dropdown */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => toggleDetails(idx)}
                    aria-expanded={isDetailsOpen}
                    className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-blue-700 py-1.5 px-2.5 rounded-lg bg-white border border-slate-200 transition-colors"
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
                          Data Fine
                        </label>
                        <input
                          type="datetime-local"
                          value={formatDateTimeLocal(evt.end)}
                          onChange={(e) => handleDateTimeChange(idx, 'end', e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                            Aula / Luogo
                          </label>
                          <input
                            type="text"
                            value={evt.location || ''}
                            onChange={(e) => handleFieldChange(idx, 'location', e.target.value)}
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
                            className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                          />
                        </div>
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

                      {/* Google Calendar sync toggle inside Dettagli */}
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
          })}
        </div>

        {/* Footer actions */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            {importedIndices.size > 0 ? 'Chiudi' : 'Annulla'}
          </button>

          <button
            type="button"
            onClick={() => {
              const remainingEvents = editableEvents.filter((_, i) => !importedIndices.has(i));
              if (remainingEvents.length > 0) {
                onConfirmEvents(remainingEvents, syncToGoogle);
              } else {
                onClose();
              }
            }}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
          >
            <Check size={14} aria-hidden="true" />
            <span>
              {importedIndices.size > 0
                ? `Aggiungi rimanenti (${editableEvents.length - importedIndices.size})`
                : `Aggiungi al Calendario (${editableEvents.length})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

