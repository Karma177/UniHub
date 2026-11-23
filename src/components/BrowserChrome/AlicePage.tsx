import React from 'react';
import { CreditCard, CalendarCheck, FileCheck, AlertTriangle, ShieldCheck } from 'lucide-react';

interface AlicePageProps {
  onScanRequest?: () => void;
}

export const AlicePage: React.FC<AlicePageProps> = ({ onScanRequest }) => {
  return (
    <div className="bg-[#f8fafc] text-slate-800 p-6 min-h-full font-sans">
      {/* Alice Portal Header */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-6">
        <div>
          <div className="text-xs font-semibold tracking-wider text-blue-700 uppercase">Università di Pisa · Portale Alice</div>
          <h1 className="text-xl font-bold text-slate-900">Area Riservata Studente</h1>
        </div>
        <div className="text-right text-xs">
          <div className="font-bold text-slate-800">Matteo Bianchi (Matr. 618942)</div>
          <div className="text-emerald-600 font-medium flex items-center justify-end gap-1">
            <ShieldCheck size={13} /> Iscrizione regolare (a.a. 2026/27)
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Tuition Fees Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="text-blue-600" size={18} />
              <h2 className="text-sm font-bold text-slate-900">Situazione Tasse e Contributi</h2>
            </div>
            <span className="text-[11px] font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
              In scadenza
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
              <div className="flex justify-between font-semibold text-slate-800 mb-1">
                <span>Seconda Rata Contributo Onnicomprensivo</span>
                <span>€ 412,00</span>
              </div>
              <div className="text-slate-500 flex items-center justify-between">
                <span>Scadenza pagamento: <strong>28 Febbraio 2027</strong></span>
                <span className="text-amber-700 font-medium">PagoPA Disponibile</span>
              </div>
            </div>

            <p className="text-slate-500 text-[11px]">
              Il mancato rispetto del termine comporta un'indennità di mora secondo il regolamento tasse di Ateneo.
            </p>
          </div>
        </div>

        {/* Exam Sessions / Appelli */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <CalendarCheck className="text-blue-600" size={18} />
              <h2 className="text-sm font-bold text-slate-900">Prenotazione Appelli d'Esame</h2>
            </div>
            <span className="text-[11px] font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
              Sessione Invernale
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="border border-slate-200 p-2.5 rounded-lg hover:border-blue-300 transition-colors">
              <div className="flex justify-between font-semibold text-slate-900">
                <span>Reti Logiche — 1° Appello</span>
                <span className="text-emerald-700">Iscrizioni aperte</span>
              </div>
              <div className="text-slate-500 text-[11px] mt-1">
                Data esame: <strong>12 Gennaio 2027 ore 09:00</strong> · Aula Magna Ingegneria
              </div>
              <div className="text-slate-400 text-[10px] mt-0.5">
                Chiusura iscrizioni: 07 Gennaio 2027 ore 23:59
              </div>
            </div>

            <div className="border border-slate-200 p-2.5 rounded-lg hover:border-blue-300 transition-colors">
              <div className="flex justify-between font-semibold text-slate-900">
                <span>Algoritmi e Strutture Dati — 1° Appello</span>
                <span className="text-slate-600">Apertura dal 15 Dicembre</span>
              </div>
              <div className="text-slate-500 text-[11px] mt-1">
                Data esame: <strong>20 Gennaio 2027 ore 09:30</strong> · Polo Fibonacci
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Valutami Reminder */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="text-amber-600 shrink-0 mt-0.5" size={18} />
        <div className="text-xs text-amber-900">
          <strong>Promemoria Questionari Valutami:</strong> Prima di procedere all'iscrizione agli appelli della sessione invernale è obbligatorio compilare le schede di valutazione della didattica sul portale Valutami per ciascun insegnamento frequentato.
        </div>
      </div>
    </div>
  );
};

