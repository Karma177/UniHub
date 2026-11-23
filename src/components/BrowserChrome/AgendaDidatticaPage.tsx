import React from 'react';
import { Calendar, Info, AlertCircle, RefreshCw, ExternalLink } from 'lucide-react';

export const AgendaDidatticaPage: React.FC = () => {
  return (
    <div className="bg-[#f8fafc] text-slate-800 p-6 min-h-full font-sans">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-6">
        <div>
          <div className="text-xs font-semibold tracking-wider text-blue-700 uppercase">Ateneo di Pisa · Servizi Didattici</div>
          <h1 className="text-xl font-bold text-slate-900">Agenda Didattica UniPi — Orario delle Lezioni</h1>
        </div>
        <div className="text-right text-xs text-slate-500">
          <div>Corso di Laurea in Ingegneria Informatica</div>
          <div>Anno Accademico 2026/2027 · 1° Semestre</div>
        </div>
      </div>

      {/* Realistic warning box as described in implementation plan */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 mb-6 text-xs text-slate-700 space-y-2">
        <div className="flex items-center gap-2 font-bold text-blue-900 text-sm">
          <Info size={16} className="text-blue-700" />
          Nota di Integrazione UniHub & Agenda Didattica UniPi
        </div>
        <p className="leading-relaxed">
          Come evidenziato nel piano di progetto, l'Agenda Didattica dell'Università di Pisa <strong>non fornisce attualmente API pubbliche aperte</strong> per la sincronizzazione diretta bidirezionale dei calendari.
        </p>
        <p className="leading-relaxed text-slate-600">
          Per garantire la massima affidabilità agli studenti, UniHub supporta la sincronizzazione automatica tramite il <strong>feed iCal (.ics) ufficiale di Microsoft Teams</strong> e il collegamento al tuo account <strong>Google Calendar</strong>. Il pulsante dedicato ad Agenda Didattica UniPi presente nell'estensione fornisce una modalità dimostrativa in attesa del rilascio di API d'Ateneo.
        </p>
      </div>

      {/* Mock timetable grid */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center justify-between">
          <span>Orario Settimanale — Canale A</span>
          <span className="text-xs font-normal text-slate-400">Ultimo aggiornamento: 01 Ottobre 2026</span>
        </h2>

        <div className="grid grid-cols-5 gap-3 text-xs">
          {['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì'].map((day, idx) => (
            <div key={day} className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
              <div className="font-bold text-slate-800 pb-2 border-b border-slate-200 mb-2 text-center">
                {day}
              </div>
              <div className="space-y-2">
                {idx === 0 && (
                  <div className="bg-blue-100/70 border border-blue-200 p-2 rounded text-blue-900">
                    <div className="font-semibold">09:00 - 11:00</div>
                    <div>Basi di Dati</div>
                    <div className="text-[10px] text-blue-700">Aula C2</div>
                  </div>
                )}
                {idx === 1 && (
                  <div className="bg-purple-100/70 border border-purple-200 p-2 rounded text-purple-900">
                    <div className="font-semibold">11:00 - 13:00</div>
                    <div>Reti Logiche</div>
                    <div className="text-[10px] text-purple-700">Aula F1</div>
                  </div>
                )}
                {idx === 2 && (
                  <div className="bg-emerald-100/70 border border-emerald-200 p-2 rounded text-emerald-900">
                    <div className="font-semibold">14:00 - 16:30</div>
                    <div>Algoritmi e Strutture Dati</div>
                    <div className="text-[10px] text-emerald-700">Aula C1</div>
                  </div>
                )}
                {idx === 3 && (
                  <div className="bg-amber-100/70 border border-amber-200 p-2 rounded text-amber-900">
                    <div className="font-semibold">09:00 - 11:30</div>
                    <div>Laboratorio Basi di Dati</div>
                    <div className="text-[10px] text-amber-700">Lab Fibonacci L1</div>
                  </div>
                )}
                {idx === 4 && (
                  <div className="bg-blue-100/70 border border-blue-200 p-2 rounded text-blue-900">
                    <div className="font-semibold">10:00 - 12:00</div>
                    <div>Reti Logiche</div>
                    <div className="text-[10px] text-blue-700">Aula F1</div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

