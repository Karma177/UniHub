import React from 'react';
import { Video, Calendar, MessageSquare, AtSign, Clock, Users } from 'lucide-react';

interface TeamsPageProps {
  onScanRequest?: () => void;
}

export const TeamsPage: React.FC<TeamsPageProps> = ({ onScanRequest }) => {
  return (
    <div className="bg-[#f0f2f5] text-slate-800 h-full flex flex-col font-sans">
      {/* Teams Top Bar */}
      <div className="bg-[#464775] text-white px-4 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-white/20 flex items-center justify-center font-bold text-sm">
            T
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">Ingegneria Informatica — Canale Generale</div>
            <div className="text-xs text-indigo-200">142 membri · Canale didattica ufficiale</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="bg-indigo-600/80 hover:bg-indigo-600 text-xs px-3 py-1.5 rounded flex items-center gap-1.5 font-medium">
            <Video size={14} /> Riunione immediata
          </button>
        </div>
      </div>

      {/* Main chat stream */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* Message 1: Professor announcement on project deadline */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                PR
              </div>
              <div>
                <span className="font-semibold text-xs text-slate-900">Prof. Riccardo Rossi</span>
                <span className="text-xs text-slate-400 ml-2">Ieri alle 16:45</span>
              </div>
            </div>
            <span className="text-[11px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded font-mono">
              Reti Logiche
            </span>
          </div>

          <div className="text-xs text-slate-700 space-y-2 leading-relaxed">
            <p>
              Ricordo a tutti i gruppi di progetto che la <strong>scadenza per la consegna del Checkpoint 1 VHDL</strong> è fissata per <strong>Venerdì 28 Novembre 2026 alle ore 23:59</strong>.
            </p>
            <p>
              La consegna va effettuata caricando l'archivio ZIP con i sorgenti e il report di sintesi su Moodle. Coloro che necessitano di chiarimenti possono partecipare alla sessione Q&A su Teams Giovedì alle 15:00.
            </p>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1 text-slate-500 hover:text-slate-800 cursor-pointer">
                <MessageSquare size={13} /> 12 risposte
              </span>
              <span className="flex items-center gap-1 text-slate-500">
                <Clock size={13} /> Scadenza: 28 Nov 2026 23:59
              </span>
            </div>
            {onScanRequest && (
              <button
                onClick={onScanRequest}
                className="text-blue-600 hover:text-blue-800 font-medium"
              >
                Estrai con UniHub
              </button>
            )}
          </div>
        </div>

        {/* Message 2: Teaching Assistant with iCal feed and lecture link */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center">
                TA
              </div>
              <div>
                <span className="font-semibold text-xs text-slate-900">Dott.ssa Elena Conti (Tutor)</span>
                <span className="text-xs text-slate-400 ml-2">Oggi alle 08:30</span>
              </div>
            </div>
            <span className="text-[11px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-mono">
              Calendario Lezioni
            </span>
          </div>

          <div className="text-xs text-slate-700 space-y-2 leading-relaxed">
            <p>
              Buongiorno! Abbiamo aggiornato il calendario iCal sincronizzato per le sessioni di esercitazione su Teams.
              La prossima esercitazione congiunta si svolgerà <strong>Lunedì prossimo alle ore 09:00</strong>.
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded p-2.5 font-mono text-[11px] text-slate-600 flex items-center justify-between">
              <span>Feed iCal: https://teams.microsoft.com/calendars/ing-inf-2026.ics</span>
              <span className="text-emerald-700 font-sans font-medium text-[10px] bg-emerald-100 px-1.5 py-0.5 rounded">
                Feed Attivo
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

