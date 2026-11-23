import React from 'react';
import { Sparkles, FileEdit, Copy, Check } from 'lucide-react';

interface CustomTextPageProps {
  customText: string;
  setCustomText: (text: string) => void;
  onScanRequest?: () => void;
}

export const CustomTextPage: React.FC<CustomTextPageProps> = ({
  customText,
  setCustomText,
  onScanRequest
}) => {
  const sampleSnippets = [
    {
      label: 'Compitino Algoritmi',
      text: `AVVISO UFFICIALE:
Prima Prova in Itinere di Algoritmi e Strutture Dati
Data: 18 Dicembre 2026
Orario: dalle ore 09:30 alle ore 12:00
Aula: Aula Magna del Polo Fibonacci
Argomenti: Tabelle hash, alberi red-black e algoritmi greedy.
Iscrizioni su Moodle entro il 14 Dicembre ore 23:59.`
    },
    {
      label: 'Scadenza Progetto Web',
      text: `Promemoria per tutti gli studenti:
Scadenza consegna progetto finale di Ingegneria del Software entro il 20 Gennaio 2027 alle ore 23:59.
Caricare repository GitHub e relazione su Moodle.
Presentazioni orali dal 25 Gennaio in Aula B1.`
    },
    {
      label: 'Ricevimento Straordinario',
      text: `Gentili studenti,
comunico che terrò una sessione straordinaria di ricevimento Lunedì 15 Dicembre dalle ore 10:00 alle 12:00 presso il mio studio (Dipartimento di Informatica, stanza 342) oppure via Microsoft Teams per chi è a distanza.`
    }
  ];

  return (
    <div className="bg-[#f8fafc] text-slate-800 p-6 min-h-full font-sans">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-4">
        <div>
          <div className="text-xs font-semibold tracking-wider text-blue-700 uppercase">Test Scanner AI Libero</div>
          <h1 className="text-xl font-bold text-slate-900">Pagina Personalizzata & Text Sandbox</h1>
        </div>
        {onScanRequest && (
          <button
            onClick={onScanRequest}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs px-3.5 py-2 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
          >
            <Sparkles size={14} /> Scansiona con UniHub AI
          </button>
        )}
      </div>

      <p className="text-xs text-slate-600 mb-3">
        Incolla o digita qui qualsiasi testo contenente avvisi, email di docenti o comunicazioni di esame. Premi l'icona UniHub nella barra del browser o il pulsante di scansione per estrarre istantaneamente scadenze ed eventi nel calendario.
      </p>

      {/* Quick sample templates */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="text-xs text-slate-500 font-medium">Modelli di prova:</span>
        {sampleSnippets.map((s, idx) => (
          <button
            key={idx}
            onClick={() => setCustomText(s.text)}
            className="text-xs bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 px-2.5 py-1 rounded-md transition-colors"
          >
            + {s.label}
          </button>
        ))}
        <button
          onClick={() => setCustomText('')}
          className="text-xs text-slate-400 hover:text-slate-600 underline ml-auto"
        >
          Cancella tutto
        </button>
      </div>

      {/* Editable Area */}
      <div className="relative">
        <textarea
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="Incolla qui il testo dell'avviso da scansionare (es. 'Prova intermedia il 15 Dicembre ore 14:00 in Aula C2')..."
          rows={12}
          className="w-full bg-white border border-slate-300 rounded-xl p-4 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-inner resize-y leading-relaxed"
        />
      </div>
    </div>
  );
};

