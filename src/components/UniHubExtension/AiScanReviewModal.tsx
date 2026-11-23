import React, { useState } from 'react';
import { Sparkles, Calendar, Clock, MapPin, Check, X, AlertCircle } from 'lucide-react';
import { CalendarEvent, EventCategory } from '../../types';
import { formatRelativeAcademicTime } from '../../utils/timeUtils';

interface AiScanReviewModalProps {
  events: Omit<CalendarEvent, 'id' | 'source'>[];
  summary: string;
  engineUsed: 'gemini' | 'heuristic_parser';
  onConfirmEvents: (eventsToAdd: Omit<CalendarEvent, 'id' | 'source'>[], syncToGoogle: boolean) => void;
  onClose: () => void;
  isGoogleConnected: boolean;
}

export const AiScanReviewModal: React.FC<AiScanReviewModalProps> = ({
  events,
  summary,
  engineUsed,
  onConfirmEvents,
  onClose,
  isGoogleConnected
}) => {
  const [editableEvents, setEditableEvents] = useState(events);
  const [syncToGoogle, setSyncToGoogle] = useState(isGoogleConnected);

  if (editableEvents.length === 0) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 border border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
              <Sparkles size={16} className="text-amber-500" />
              <span>Nessun evento rilevato</span>
            </div>
            <button onClick={onClose} className="text-slate-500 hover:text-slate-700" aria-label="Chiudi">
              <X size={16} />
            </button>
          </div>
          <p className="text-xs text-slate-600 mb-4">
            Non sono state individuate prove in itinere, scadenze o date esplicite nel testo della pagina selezionata.
          </p>
          <div className="text-right">
            <button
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-300 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-blue-600 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles size={17} className="text-blue-200" />
            <div>
              <h3 className="font-bold text-sm">UniHub AI — Revisione Eventi Estratti</h3>
              <div className="text-xs text-blue-100 font-medium">
                Motore: {engineUsed === 'gemini' ? 'Gemini 1.5 Flash' : 'Parser Semantico Universitario'}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="text-blue-100 hover:text-white transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Body content */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {summary && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-2.5 text-xs text-blue-900 flex items-center gap-2">
              <AlertCircle size={14} className="text-blue-600 shrink-0" />
              <span>{summary}</span>
            </div>
          )}

          {editableEvents.map((evt, idx) => {
            const relativeTime = formatRelativeAcademicTime(evt.start);
            return (
              <div key={idx} className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3">
                {/* Event Relative Time Header Badge */}
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-800 bg-blue-100 px-2 py-0.5 rounded">
                    {evt.category.replace('_', ' ')}
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
                    {relativeTime.label}
                  </span>
                </div>

                {/* Event Title */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Titolo Evento
                  </label>
                  <input
                    type="text"
                    value={evt.title}
                    onChange={(e) => handleFieldChange(idx, 'title', e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Course & Location */}
                <div className="grid grid-cols-2 gap-2">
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
                </div>

                {/* Date & Time */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Inizio (ISO)
                    </label>
                    <input
                      type="datetime-local"
                      value={new Date(evt.start).toISOString().slice(0, 16)}
                      onChange={(e) => {
                        const iso = new Date(e.target.value).toISOString();
                        handleFieldChange(idx, 'start', iso);
                      }}
                      className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Fine (ISO)
                    </label>
                    <input
                      type="datetime-local"
                      value={new Date(evt.end).toISOString().slice(0, 16)}
                      onChange={(e) => {
                        const iso = new Date(e.target.value).toISOString();
                        handleFieldChange(idx, 'end', iso);
                      }}
                      className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Description */}
                {evt.description && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Note e Istruzioni
                    </label>
                    <textarea
                      value={evt.description}
                      onChange={(e) => handleFieldChange(idx, 'description', e.target.value)}
                      rows={2}
                      className="w-full bg-white border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-700 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}
              </div>
            );
          })}

          {/* Sync to Google Calendar Confirmation Toggle */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-800">Sincronizza su Google Calendar</div>
              <div className="text-xs text-slate-600">
                {isGoogleConnected
                  ? 'Il tuo account Google è collegato. L\'evento verrà salvato su Google Calendar.'
                  : 'Abilita per sincronizzare anche sul tuo Google Calendar accademico.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={syncToGoogle}
              onChange={(e) => setSyncToGoogle(e.target.checked)}
              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Footer actions */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            Annulla
          </button>

          <button
            onClick={() => onConfirmEvents(editableEvents, syncToGoogle)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
          >
            <Check size={14} />
            <span>Aggiungi al Calendario ({editableEvents.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

