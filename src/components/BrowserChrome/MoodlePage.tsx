import React from 'react';
import { Calendar, Clock, MapPin, AlertCircle, FileText, Download, CheckCircle2 } from 'lucide-react';

interface MoodlePageProps {
  onScanRequest?: () => void;
}

export const MoodlePage: React.FC<MoodlePageProps> = ({ onScanRequest }) => {
  return (
    <div className="bg-[#f8fafc] text-slate-800 p-6 min-h-full font-sans">
      {/* Moodle Header */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-orange-500 text-white flex items-center justify-center font-bold text-lg shadow-sm">
            M
          </div>
          <div>
            <div className="text-xs font-semibold tracking-wider text-orange-600 uppercase">E-Learning UniPi · Ingegneria</div>
            <h1 className="text-xl font-bold text-slate-900">Basi di Dati e Sistemi Informativi (a.a. 2026/2027)</h1>
          </div>
        </div>
        <div className="text-right text-xs text-slate-500">
          <div>Docente: Prof. A. Ghelli</div>
          <div className="font-mono text-slate-400">Codice corso: 593AA</div>
        </div>
      </div>

      {/* Primary Highlighted Announcement: Prova in Itinere */}
      <div className="bg-white border-2 border-blue-500/30 rounded-xl p-5 mb-6 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 left-0 bottom-0 w-1.5 bg-blue-600" />
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="bg-blue-100 text-blue-700 font-semibold text-xs px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <AlertCircle size={13} /> AVVISO UFFICIALE DOCENTE
              </span>
              <span className="text-xs text-slate-400">Pubblicato: Oggi alle 09:15</span>
            </div>

            <h2 className="text-lg font-bold text-slate-900">
              Seconda Prova Intermedia (Compitino) di Basi di Dati
            </h2>

            <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
              Si comunica a tutte le studentesse e gli studenti che la seconda prova in itinere per l’insegnamento di Basi di Dati e Sistemi Informativi si terrà il giorno <strong>15 Dicembre 2026</strong> dalle <strong>ore 14:00</strong> alle <strong>ore 16:30</strong> presso l'<strong>Aula C2 del Polo Fibonacci</strong>.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-200">
                <Calendar size={15} className="text-blue-600 shrink-0" />
                <span><strong>Data:</strong> 15 Dicembre 2026</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-200">
                <Clock size={15} className="text-blue-600 shrink-0" />
                <span><strong>Orario:</strong> 14:00 – 16:30</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-200">
                <MapPin size={15} className="text-blue-600 shrink-0" />
                <span><strong>Luogo:</strong> Aula C2 Polo Fibonacci</span>
              </div>
            </div>

            <div className="text-xs text-slate-500 pt-1">
              Nota: L'iscrizione è obbligatoria entro il 10 Dicembre tramite il form Moodle sottostante. Presentarsi muniti di tesserino universitario o documento di riconoscimento valido.
            </div>
          </div>

          {onScanRequest && (
            <button
              onClick={onScanRequest}
              className="shrink-0 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold px-3 py-2 rounded-lg border border-blue-200 flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 size={14} className="text-blue-600" />
              Scansiona con UniHub
            </button>
          )}
        </div>
      </div>

      {/* Course Sections */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wide">Materiale Didattico & Sezioni</h3>
        
        <div className="bg-white border border-slate-200 rounded-lg p-4 divide-y divide-slate-100">
          <div className="py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileText size={18} className="text-blue-500" />
              <div>
                <div className="text-sm font-medium text-slate-800">Lezione 14 — Algebra Relazionale ed Ottimizzazione Query</div>
                <div className="text-xs text-slate-400">PDF · 3.4 MB · Caricato il 20 Novembre 2026</div>
              </div>
            </div>
            <button className="text-slate-400 hover:text-slate-600 p-1.5 rounded">
              <Download size={16} />
            </button>
          </div>

          <div className="py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileText size={18} className="text-blue-500" />
              <div>
                <div className="text-sm font-medium text-slate-800">Traccia Esercitazione Laboratorio 4 — Triggers e Funzioni PL/pgSQL</div>
                <div className="text-xs text-slate-400">PDF · 1.1 MB · Caricato il 18 Novembre 2026</div>
              </div>
            </div>
            <button className="text-slate-400 hover:text-slate-600 p-1.5 rounded">
              <Download size={16} />
            </button>
          </div>

          <div className="py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileText size={18} className="text-blue-500" />
              <div>
                <div className="text-sm font-medium text-slate-800">Compiti d'Esame Anni Precedenti con Soluzioni</div>
                <div className="text-xs text-slate-400">Archivio ZIP · 12.8 MB</div>
              </div>
            </div>
            <button className="text-slate-400 hover:text-slate-600 p-1.5 rounded">
              <Download size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

