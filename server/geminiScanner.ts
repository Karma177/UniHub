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

REGOLA FONDAMENTALE E RIGOROSA SUI CAMPI:
- Un campo non trovato o non esplicitamente presente nella pagina DEVE rimanere NULL. MAI inventare o dedurre valori né usare date/orari di default (come 2026-01-01, 1970-01-01, o 12:00 AM).
- "start": Data e ora inizio in formato ISO 8601 (es. "2026-12-15T14:00:00Z"). Se nel testo NON c'è una data esplicita, DEVE essere null. Se c'è solo la data senza orario, usa "YYYY-MM-DDT09:00:00Z" oppure imposta null per l'ora.
- "end": Data e ora fine ISO 8601 o null se assente.
- "course": Nome del corso universitario se presente nel testo, altrimenti null.
- "location": Aula o link/piattaforma se presente, altrimenti null.
- "category": "prova_itinere" | "esame" | "lezione" | "scadenza_admin" | "ricevimento" | "altro".
- Se il testo segnala "lezione sospesa/annullata", classificalo come avviso in "altro". Se indica scadenze di compiti ("consegna entro il..."), imposta "scadenza_admin".

Restituisci un JSON rigorosamente formattato secondo questo schema:
{
  "summary": "Breve riassunto in italiano (massimo 12 parole)",
  "events": [
    {
      "title": "Titolo chiaro e sintetico dell'evento",
      "course": "Nome del corso o null",
      "start": "ISO 8601 o null",
      "end": "ISO 8601 o null",
      "location": "Aula o piattaforma o null",
      "category": "prova_itinere" | "esame" | "lezione" | "scadenza_admin" | "ricevimento" | "altro",
      "description": "Dettagli essenziali o null"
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

          const cleanedEvents = cleanScannedEvents(parsed.events || [], text);
          return {
            detectedEvents: cleanedEvents,
            summary: parsed.summary || `${cleanedEvents.length} eventi universitari rilevati con successo`,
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

function cleanScannedEvents(events: any[], rawText: string): AiScanResult['detectedEvents'] {
  if (!Array.isArray(events)) return [];

  const textLower = (rawText || '').toLowerCase();
  const mentionsJanFirst = textLower.includes('1 gennaio') || textLower.includes('01/01') || textLower.includes('1/1') || textLower.includes('capodanno');

  return events.map(evt => {
    let start = evt.start;
    let end = evt.end;

    // Check if start is null, undefined, or string literal "null"
    if (!start || start === 'null' || typeof start !== 'string' || start.trim() === '') {
      start = null;
    } else {
      const parsed = new Date(start);
      if (isNaN(parsed.getTime())) {
        start = null;
      } else {
        const iso = parsed.toISOString();
        // Flag typical LLM hallucination default dates (e.g. 1970-01-01 or 2026-01-01) when text does NOT mention Jan 1
        if ((iso.startsWith('1970-01-01') || iso.startsWith('2026-01-01')) && !mentionsJanFirst) {
          start = null;
        }
      }
    }

    if (!end || end === 'null' || typeof end !== 'string' || end.trim() === '' || !start) {
      end = null;
    } else {
      const parsed = new Date(end);
      if (isNaN(parsed.getTime())) {
        end = null;
      }
    }

    const course = (evt.course && evt.course !== 'null' && typeof evt.course === 'string' && evt.course.trim().length > 0)
      ? evt.course.trim()
      : undefined;

    const location = (evt.location && evt.location !== 'null' && typeof evt.location === 'string' && evt.location.trim().length > 0)
      ? evt.location.trim()
      : undefined;

    return {
      title: evt.title || 'Evento Rilevato',
      course,
      start,
      end,
      location,
      category: evt.category || 'altro',
      description: evt.description || undefined
    };
  });
}

function parseWithHeuristics(text: string, pageTitle: string): AiScanResult {
  const detectedEvents: AiScanResult['detectedEvents'] = [];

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
  }

  // Construct dates - If NO date is present in text, leave as null!
  let startDateIso: string | null = null;
  let endDateIso: string | null = null;

  if (dateMatch) {
    const now = new Date();
    let eventYear = now.getFullYear();
    let eventMonth = now.getMonth();
    let eventDay = now.getDate();

    if (dateMatch[2] && italianMonths[dateMatch[2].toLowerCase()] !== undefined) {
      eventDay = parseInt(dateMatch[1], 10);
      eventMonth = italianMonths[dateMatch[2].toLowerCase()];
      if (dateMatch[4]) eventYear = parseInt(dateMatch[4], 10);
    } else if (dateMatch[1] && dateMatch[2] && dateMatch[3]) {
      eventDay = parseInt(dateMatch[1], 10);
      eventMonth = parseInt(dateMatch[2], 10) - 1;
      eventYear = parseInt(dateMatch[3], 10);
    }

    if (timeMatch) {
      const startHour = parseInt(timeMatch[1], 10);
      const startMin = parseInt(timeMatch[2], 10);
      let endHour = (startHour + 2) % 24;
      let endMin = startMin;
      if (timeMatch[3] && timeMatch[4]) {
        endHour = parseInt(timeMatch[3], 10);
        endMin = parseInt(timeMatch[4], 10);
      }
      startDateIso = new Date(Date.UTC(eventYear, eventMonth, eventDay, startHour, startMin)).toISOString();
      endDateIso = new Date(Date.UTC(eventYear, eventMonth, eventDay, endHour, endMin)).toISOString();
    } else {
      // Whole day or event with date only
      startDateIso = new Date(Date.UTC(eventYear, eventMonth, eventDay, 9, 0)).toISOString();
      endDateIso = null;
    }
  }

  let title = 'Evento Rilevato';
  if (category === 'prova_itinere') title = course ? `Prova in Itinere — ${course}` : 'Prova in Itinere';
  else if (category === 'esame') title = course ? `Appello Esame — ${course}` : 'Appello Esame';
  else if (category === 'scadenza_admin') title = course ? `Scadenza — ${course}` : 'Scadenza Accademica';
  else if (category === 'ricevimento') title = course ? `Ricevimento Docente — ${course}` : 'Ricevimento Docente';
  else title = lines[0] ? lines[0].slice(0, 50) : (course ? `Evento — ${course}` : 'Evento Accademico');

  detectedEvents.push({
    title,
    course: course || undefined,
    start: startDateIso,
    end: endDateIso,
    location: locationMatch ? locationMatch[0] : undefined,
    category,
    description: lines.slice(0, 3).join(' ') || undefined
  });

  return {
    detectedEvents,
    summary: course ? `Estratta con successo 1 scadenza accademica per "${course}".` : 'Estratto 1 evento accademico.',
    confidence: 0.88,
    engineUsed: 'heuristic_parser'
  };
}
