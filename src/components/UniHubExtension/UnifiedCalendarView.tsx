import React, { useState } from 'react';
import { CalendarEvent, EventCategory } from '../../types';
import { formatRelativeAcademicTime, formatEventDateTimeHeader } from '../../utils/timeUtils';
import { Plus, Trash2, Calendar, MapPin, ChevronDown } from 'lucide-react';

interface UnifiedCalendarViewProps {
  events: CalendarEvent[];
  onAddEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
}

export const UnifiedCalendarView: React.FC<UnifiedCalendarViewProps> = ({
  events,
  onAddEvent,
  onDeleteEvent
}) => {
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [expandedEventIds, setExpandedEventIds] = useState<Set<string>>(new Set());

  // New event form state
  const [newTitle, setNewTitle] = useState('');
  const [newCourse, setNewCourse] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('14:00');
  const [newEndTime, setNewEndTime] = useState('16:00');
  const [newLocation, setNewLocation] = useState('');
  const [newCategory, setNewCategory] = useState<EventCategory>('lezione');

  // Toggle expand/collapse of event card
  const toggleExpand = (id: string) => {
    setExpandedEventIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Sort chronologically
  const sortedEvents = [...events].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

  const filteredEvents = sortedEvents.filter(e => {
    if (filterCategory === 'all') return true;
    return e.category === filterCategory;
  });

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newDate) return;

    const startIso = new Date(`${newDate}T${newStartTime}:00`).toISOString();
    const endIso = new Date(`${newDate}T${newEndTime}:00`).toISOString();

    const created: CalendarEvent = {
      id: 'manual-' + Math.random().toString(36).substring(2, 9),
      title: newTitle,
      course: newCourse || 'Personale',
      start: startIso,
      end: endIso,
      location: newLocation || 'Università di Pisa',
      category: newCategory,
      source: 'unihub'
    };

    onAddEvent(created);
    setNewTitle('');
    setNewCourse('');
    setNewLocation('');
    setShowAddModal(false);
  };

  const getCategoryBadgeClass = (category: EventCategory) => {
    switch (category) {
      case 'prova_itinere':
        return 'text-rose-700 bg-rose-50 border-rose-200';
      case 'esame':
        return 'text-amber-800 bg-amber-50 border-amber-200';
      case 'lezione':
        return 'text-blue-700 bg-blue-50 border-blue-200';
      case 'scadenza_admin':
        return 'text-purple-700 bg-purple-50 border-purple-200';
      case 'ricevimento':
        return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      default:
        return 'text-slate-700 bg-slate-50 border-slate-200';
    }
  };

  return (
    <div className="space-y-3 font-sans">
      {/* Calendar Bar: Title & Filter */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <Calendar size={16} className="text-blue-600 shrink-0" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
            Calendario Accademico ({filteredEvents.length})
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-700 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">Tutte le categorie</option>
            <option value="prova_itinere">Prove in itinere</option>
            <option value="esame">Appelli esami</option>
            <option value="lezione">Lezioni</option>
            <option value="scadenza_admin">Scadenze tasse/admin</option>
            <option value="ricevimento">Ricevimenti</option>
          </select>

          <button
            onClick={() => setShowAddModal(true)}
            className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-2.5 py-1 rounded-lg border border-blue-200 flex items-center gap-1 transition-colors"
          >
            <Plus size={14} /> Aggiungi
          </button>
        </div>
      </div>

      {/* Events List */}
      <div className="space-y-2.5">
        {filteredEvents.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200 font-medium">
            Nessun evento in questa vista. Scansiona una pagina per estrarne di nuovi.
          </div>
        ) : (
          filteredEvents.map((evt) => {
            const relTime = formatRelativeAcademicTime(evt.start);
            const dateTimeHeader = formatEventDateTimeHeader(evt.start, evt.end);
            const isExpanded = expandedEventIds.has(evt.id);

            let urgencyBorder = 'border-slate-200';
            let urgencyBg = 'bg-white';
            if (relTime.urgency === 'critical') {
              urgencyBorder = 'border-rose-300';
              urgencyBg = 'bg-rose-50/20';
            } else if (relTime.urgency === 'warning') {
              urgencyBorder = 'border-amber-300';
              urgencyBg = 'bg-amber-50/20';
            }

            return (
              <div
                key={evt.id}
                className={`border ${urgencyBorder} ${urgencyBg} rounded-xl p-3 shadow-2xs hover:shadow-xs transition-all`}
              >
                {/* Top line: Course Name (in place of source badge) + Category badge + Delete */}
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span
                      className="font-bold text-xs text-blue-700 truncate"
                      title={evt.course && evt.course.trim().length > 0 ? evt.course.trim() : 'Attività Accademica'}
                    >
                      {evt.course && evt.course.trim().length > 0 ? evt.course.trim() : 'Attività Accademica'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-xs font-semibold border px-2 py-0.5 rounded uppercase ${getCategoryBadgeClass(
                        evt.category
                      )}`}
                    >
                      {evt.category.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteEvent(evt.id);
                      }}
                      className="text-slate-500 hover:text-rose-600 p-1 rounded hover:bg-slate-100 transition-colors"
                      title="Elimina evento"
                      aria-label="Elimina evento"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Date/Day header alongside time range (e.g. "sab 28 nov · 12:30 - 14:30") */}
                <div className="flex items-center mb-1.5 text-xs">
                  <div
                    className={`inline-flex items-center gap-1.5 font-bold font-mono rounded transition-colors ${
                      relTime.urgency === 'warning'
                        ? 'bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5'
                        : relTime.urgency === 'critical'
                        ? 'bg-rose-100 text-rose-900 border border-rose-300 px-2 py-0.5'
                        : 'text-slate-800 px-0.5 py-0.5'
                    }`}
                  >
                    <Calendar
                      size={13}
                      className={`shrink-0 ${
                        relTime.urgency === 'warning'
                          ? 'text-amber-700'
                          : relTime.urgency === 'critical'
                          ? 'text-rose-700'
                          : 'text-blue-600'
                      }`}
                    />
                    <span>{dateTimeHeader || 'Data da definire'}</span>
                  </div>
                </div>

                {/* Event Title - Clickable & Keyboard Accessible */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => toggleExpand(evt.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleExpand(evt.id);
                    }
                  }}
                  aria-expanded={isExpanded}
                  className="font-bold text-sm text-slate-900 leading-snug cursor-pointer hover:text-blue-700 transition-colors mb-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded"
                  title="Clicca per mostrare o nascondere dettagli"
                >
                  {evt.title}
                </div>

                {/* Expand / Collapse toggle button */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => toggleExpand(evt.id)}
                    className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-blue-700 transition-colors focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-1 -ml-1"
                    aria-expanded={isExpanded}
                  >
                    <ChevronDown
                      size={14}
                      className={`transform transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                    />
                    <span>{isExpanded ? 'Nascondi dettagli aula' : 'Mostra aula e dettagli'}</span>
                  </button>
                </div>

                {/* Collapsible Location details (hidden by default, revealed on expansion) */}
                {isExpanded && (
                  <div className="pt-2.5 mt-2 border-t border-slate-200/80 space-y-1.5 animate-in fade-in duration-150">
                    {evt.location && evt.location.trim().length > 0 ? (
                      <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                        <MapPin size={14} className="text-rose-500 shrink-0" />
                        <span>
                          <strong className="text-slate-800">Aula / Luogo:</strong> {evt.location.trim()}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 italic">Nessun luogo specificato.</div>
                    )}
                    {evt.description && evt.description.trim().length > 0 && (
                      <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-2 rounded-lg border border-slate-200">
                        {evt.description.trim()}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Manual Add Event Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-4 border border-slate-300">
            <h3 className="font-bold text-sm text-slate-900 mb-3">Aggiungi Evento a UniHub</h3>
            <form onSubmit={handleCreateEvent} className="space-y-2.5 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Titolo *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Es. Ricevimento straordinario..."
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Insegnamento
                </label>
                <input
                  type="text"
                  value={newCourse}
                  onChange={(e) => setNewCourse(e.target.value)}
                  placeholder="Es. Basi di Dati"
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Inizio</label>
                  <input
                    type="time"
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Fine</label>
                  <input
                    type="time"
                    value={newEndTime}
                    onChange={(e) => setNewEndTime(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Categoria</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as EventCategory)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  >
                    <option value="lezione">Lezione</option>
                    <option value="prova_itinere">Prova in Itinere</option>
                    <option value="esame">Esame</option>
                    <option value="scadenza_admin">Scadenza Admin</option>
                    <option value="ricevimento">Ricevimento</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Aula / Luogo</label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Es. Aula C2"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200 mt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded text-xs font-medium"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold text-xs shadow-xs"
                >
                  Salva Evento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
