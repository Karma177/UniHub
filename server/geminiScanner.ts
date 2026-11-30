import type { AiScanResult } from '../src/types/index';

interface ScanRequestPayload {
  text: string;
  pageTitle?: string;
  pageUrl?: string;
  apiKey?: string;
}

// Italian months dictionary
const italianMonths: Record<string, number> = {
  gennaio: 0, feb: 1, febbraio: 1, mar: 2, marzo: 2, apr: 3, aprile: 3,
  mag: 4, maggio: 4, giu: 5, giugno: 5, lug: 6, luglio: 6, ago: 7, agosto: 7,
  set: 8, settembre: 8, ott: 9, ottobre: 9, nov: 10, novembre: 10, dic: 11, dicembre: 11
};

export async function scanPageContent(payload: ScanRequestPayload): Promise<AiScanResult> {
  const { text, pageTitle = '', pageUrl = '', apiKey } = payload;
  const userConfiguredKey = apiKey?.trim();
  
  // Priorità assoluta alla chiave inserita dall'utente nella configurazione Motore AI (Fonti)
  const geminiApiKey = userConfiguredKey || process.env.GEMINI_API_KEY;

  if (userConfiguredKey) {
    console.log(`[Gemini Scanner] 🔑 Utilizzo CHIAVE UTENTE dalla configurazione Fonti UI (${userConfiguredKey.slice(0, 6)}...${userConfiguredKey.slice(-4)})`);
  } else if (process.env.GEMINI_API_KEY) {
    console.log(`[Gemini Scanner] ⚠️ Nessuna chiave fornita dall'utente nelle Fonti; utilizzo fallback da .env server (${process.env.GEMINI_API_KEY.slice(0, 6)}...)`);
  } else {
    console.log(`[Gemini Scanner] ℹ️ Nessuna chiave API trovata; attivazione parser euristico locale.`);
  }


  if (geminiApiKey) {
    const modelsToTry = [
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
      'gemini-3.1-flash-lite'
    ];

    const prompt = `Sei un assistente specializzato nell'estrazione di eventi universitari italiani (prove in itinere, appelli, scadenze tasse/iscrizioni, ricevimenti, lezioni straordinarie).
Analizza il seguente testo estratto da una pagina universitaria ("${pageTitle}", URL: "${pageUrl}"):

---
${text}
---

Restituisci un JSON rigorosamente formattato secondo questo schema:
{
  "summary": "Un riassunto in italiano, il più corto possibile. Massimo 15 parole",
  "events": [
    {
      "title": "Titolo chiaro e sintetico dell'evento (es. Seconda Prova in Itinere)",
      "course": "Nome del corso universitario (es. Basi di Dati)",
      "start": "Data e ora inizio in formato ISO 8601 (es. 2026-12-15T14:00:00Z)",
      "end": "Data e ora fine in formato ISO 8601 (es. 2026-12-15T16:30:00Z)",
      "location": "Aula o piattaforma (es. Aula C2 Polo Fibonacci o Microsoft Teams)",
      "category": "prova_itinere" | "esame" | "lezione" | "scadenza_admin" | "ricevimento" | "altro",
      "description": "Dettagli essenziali (max 2 frasi)"
    }
  ]
}

Se non trovi eventi specifici, restituisci "events": []. Rispondi SOLO con il JSON.`;

    for (const model of modelsToTry) {
      console.log(`[Gemini Scanner] 📡 Invio richiesta a Gemini API (Modello: "${model}", Timeout: 15s)...`);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1
            }
          }),
          signal: AbortSignal.timeout(15000)
        });

        if (response.ok) {
          const data = await response.json();
          const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}';
          const cleanJson = responseText.replace(/^```json/i, '').replace(/^```/i, '').replace(/```$/i, '').trim();
          const parsed = JSON.parse(cleanJson);

          console.log(`[Gemini Scanner] ✅ Risposta ricevuta con successo da "${model}"! Eventi estratti: ${parsed.events?.length || 0}`);

          return {
            detectedEvents: parsed.events || [],
            summary: parsed.summary || 'Eventi universitari rilevati con successo via Gemini AI',
            confidence: 0.95,
            engineUsed: 'gemini'
          };
        } else {
          const errData = await response.json().catch(() => ({}));
          console.error(`[Gemini Scanner] ❌ Errore risposta da Gemini (Modello: "${model}", Status: ${response.status} ${response.statusText}):`, errData.error?.message || errData.error || response.statusText);
          console.warn(`[Gemini Scanner] Provo il modello successivo nella catena di fallback...`);
        }
      } catch (err: any) {
        console.error(`[Gemini Scanner] ❌ Errore / timeout durante la chiamata a "${model}":`, err.message || err);
        console.warn(`[Gemini Scanner] Provo il modello successivo nella catena di fallback...`);
      }
    }
    console.warn('[Gemini Scanner] ⚠️ Tutti i modelli cloud hanno fallito o superato il timeout. Attivazione fallback euristico locale.');
  }

  // Heuristic rule-based natural language parser for Italian university announcements
  return parseWithHeuristics(text, pageTitle);
}

function parseWithHeuristics(text: string, pageTitle: string): AiScanResult {
  const detectedEvents: AiScanResult['detectedEvents'] = [];
  const normalized = text.toLowerCase();

  // Common patterns in Italian academia
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // Check for "prova in itinere" / "prova intermedia" / "compitino"
  const isItinere = /prova\s+(in\s+itinere|intermedia)|compitino|parziale/i.test(text);
  const isEsame = /appello|esame\s+orale|esame\s+scritto|sessione/i.test(text);
  const isScadenza = /scadenza|consegna|termine|entro\s+il/i.test(text);
  const isRicevimento = /ricevimento/i.test(text);

  let category: AiScanResult['detectedEvents'][0]['category'] = 'altro';
  if (isItinere) category = 'prova_itinere';
  else if (isEsame) category = 'esame';
  else if (isScadenza) category = 'scadenza_admin';
  else if (isRicevimento) category = 'ricevimento';

  // Extract date: "15 dicembre", "15/12/2026", "15-12-2026"
  const dateMatch = text.match(/(\d{1,2})\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(\s+(\d{4}))?/i) ||
                    text.match(/(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})/i);

  // Extract time: "ore 14:00", "dalle 14:30 alle 16:30", "14:00 - 16:00"
  const timeMatch = text.match(/(?:dalle\s+|ore\s+)?(\d{1,2})[:.](\d{2})(?:\s*(?:alle|-|a)\s*(\d{1,2})[:.](\d{2}))?/i);

  // Extract location: "Aula C2", "Polo Fibonacci", "Laboratorio L1", "Teams"
  const locationMatch = text.match(/(Aula\s+[A-Z0-9]+(?:\s+Polo\s+[A-Za-z]+)?|Polo\s+[A-Za-z0-9]+|Lab(?:oratorio)?\s+[A-Z0-9]+|Microsoft Teams|Online)/i);

  // Extract course name
  let course = '';
  if (/basi\s+di\s+dati/i.test(text)) course = 'Basi di Dati e Sistemi Informativi';
  else if (/reti\s+logiche/i.test(text)) course = 'Reti Logiche';
  else if (/algoritmi/i.test(text)) course = 'Algoritmi e Strutture Dati';
  else if (/analisi/i.test(text)) course = 'Analisi Matematica I';
  else if (/fisica/i.test(text)) course = 'Fisica Generale';
  else if (pageTitle && !pageTitle.toLowerCase().includes('moodle') && !pageTitle.toLowerCase().includes('teams')) {
    course = pageTitle;
  } else {
    course = 'Ingegneria Informatica';
  }

  // Construct dates
  const now = new Date();
  let eventYear = now.getFullYear();
  let eventMonth = now.getMonth();
  let eventDay = now.getDate() + 3;

  if (dateMatch) {
    if (dateMatch[2] && italianMonths[dateMatch[2].toLowerCase()] !== undefined) {
      eventDay = parseInt(dateMatch[1], 10);
      eventMonth = italianMonths[dateMatch[2].toLowerCase()];
      if (dateMatch[4]) eventYear = parseInt(dateMatch[4], 10);
    } else if (dateMatch[1] && dateMatch[2] && dateMatch[3]) {
      eventDay = parseInt(dateMatch[1], 10);
      eventMonth = parseInt(dateMatch[2], 10) - 1;
      eventYear = parseInt(dateMatch[3], 10);
    }
  }

  let startHour = 14;
  let startMin = 0;
  let endHour = 16;
  let endMin = 30;

  if (timeMatch) {
    startHour = parseInt(timeMatch[1], 10);
    startMin = parseInt(timeMatch[2], 10);
    if (timeMatch[3] && timeMatch[4]) {
      endHour = parseInt(timeMatch[3], 10);
      endMin = parseInt(timeMatch[4], 10);
    } else {
      endHour = (startHour + 2) % 24;
      endMin = startMin;
    }
  }

  const startDate = new Date(Date.UTC(eventYear, eventMonth, eventDay, startHour, startMin));
  const endDate = new Date(Date.UTC(eventYear, eventMonth, eventDay, endHour, endMin));

  let title = 'Evento Rilevato';
  if (category === 'prova_itinere') title = `Prova in Itinere — ${course}`;
  else if (category === 'esame') title = `Appello Esame — ${course}`;
  else if (category === 'scadenza_admin') title = `Scadenza Consegna / Pratica — ${course}`;
  else if (category === 'ricevimento') title = `Ricevimento Docente — ${course}`;
  else title = lines[0] ? lines[0].slice(0, 50) : `Evento Accademico — ${course}`;

  detectedEvents.push({
    title,
    course,
    start: startDate.toISOString(),
    end: endDate.toISOString(),
    location: locationMatch ? locationMatch[0] : 'Polo Universitario',
    category,
    description: lines.slice(0, 3).join(' ') || 'Rilevato automaticamente dalla pagina corrente'
  });

  return {
    detectedEvents,
    summary: `Estratta con successo 1 scadenza accademica per "${course}".`,
    confidence: 0.88,
    engineUsed: 'heuristic_parser'
  };
}
