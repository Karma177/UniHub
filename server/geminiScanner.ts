import type { AiDetectedEvent, AiDetectedRecurrence, AiScanResult, EventCategory } from '../src/types/index';

interface ScanRequestPayload {
  text: string;
  pageTitle?: string;
  pageUrl?: string;
  apiKey?: string;
}

// Italian months dictionary
const italianMonths: Record<string, number> = {
  gen: 0, gennaio: 0,
  feb: 1, febbraio: 1,
  mar: 2, marzo: 2,
  apr: 3, aprile: 3,
  mag: 4, maggio: 4,
  giu: 5, giugno: 5,
  lug: 6, luglio: 6,
  ago: 7, agosto: 7,
  set: 8, settembre: 8,
  ott: 9, ottobre: 9,
  nov: 10, novembre: 10,
  dic: 11, dicembre: 11
};

const VALID_CATEGORIES = new Set<EventCategory>([
  'prova_itinere',
  'esame',
  'lezione',
  'scadenza_admin',
  'ricevimento',
  'altro'
]);

const VALID_FREQUENCIES = new Set<AiDetectedRecurrence['frequency']>([
  'once',
  'daily',
  'weekly',
  'monthly',
  'custom'
]);

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toYyyyMmDd(year: number, monthIndex0: number, day: number): string {
  return `${year}-${pad2(monthIndex0 + 1)}-${pad2(day)}`;
}

function normalizeYear2Or4(rawYear: string | undefined, fallbackYear: number): number {
  if (!rawYear) return fallbackYear;
  const parsed = parseInt(rawYear, 10);
  if (isNaN(parsed)) return fallbackYear;
  return parsed < 100 ? 2000 + parsed : parsed;
}

function parseItalianDatePhrase(fragment: string, referenceNow: Date): string | undefined {
  const monthNamesPattern = 'gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic';
  const namedMatch = fragment.match(
    new RegExp(`(\\d{1,2})\\s+(${monthNamesPattern})(?:\\s+(\\d{2,4}))?`, 'i')
  );
  if (namedMatch) {
    const day = parseInt(namedMatch[1], 10);
    const month = italianMonths[namedMatch[2].toLowerCase()];
    const year = normalizeYear2Or4(namedMatch[3], referenceNow.getFullYear());
    if (month !== undefined && day >= 1 && day <= 31) {
      return toYyyyMmDd(year, month, day);
    }
  }

  const numericMatch = fragment.match(/(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?/);
  if (numericMatch) {
    const day = parseInt(numericMatch[1], 10);
    const month = parseInt(numericMatch[2], 10) - 1;
    const year = normalizeYear2Or4(numericMatch[3], referenceNow.getFullYear());
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return toYyyyMmDd(year, month, day);
    }
  }

  return undefined;
}

function extractUntilClause(text: string, referenceNow: Date): { untilDate?: string; strippedText: string } {
  const untilRegex = /\b(?:fino\s+al(?:l['’])?|fino\s+a|termina\s+il)\s+([^\n,;]+)/i;
  const match = text.match(untilRegex);
  if (!match) {
    return { strippedText: text };
  }
  const untilDate = parseItalianDatePhrase(match[1], referenceNow);
  const strippedText = untilDate ? text.replace(match[0], ' ') : text;
  return { untilDate, strippedText };
}

function detectWeekdaysInText(text: string): number[] {
  const days = new Set<number>();
  const lower = text.toLowerCase();

  // Nomi completi (nota: in JS \b non tratta 'ì' come \w, quindi usiamo lookahead esplicito)
  if (/(?<![a-zàèéìòù])domen(?:ica|iche)(?![a-zàèéìòù])/i.test(lower)) days.add(0);
  if (/(?<![a-zàèéìòù])luned[ìi](?![a-zàèéìòù])/i.test(lower)) days.add(1);
  if (/(?<![a-zàèéìòù])marted[ìi](?![a-zàèéìòù])/i.test(lower)) days.add(2);
  if (/(?<![a-zàèéìòù])mercoled[ìi](?![a-zàèéìòù])/i.test(lower)) days.add(3);
  if (/(?<![a-zàèéìòù])gioved[ìi](?![a-zàèéìòù])/i.test(lower)) days.add(4);
  if (/(?<![a-zàèéìòù])venerd[ìi](?![a-zàèéìòù])/i.test(lower)) days.add(5);
  if (/(?<![a-zàèéìòù])sabat[oi](?![a-zàèéìòù])/i.test(lower)) days.add(6);

  // Abbreviazioni (es. "lun, mer, ven" o "lun/mer"), escludendo date tipo "15 mar"
  const shortTokens: Array<[RegExp, number]> = [
    [/(?<!\d\s)\bdom\b/i, 0],
    [/(?<!\d\s)\blun\b/i, 1],
    [/(?<!\d\s)\bmar\b/i, 2],
    [/(?<!\d\s)\bmer\b/i, 3],
    [/(?<!\d\s)\bgio\b/i, 4],
    [/(?<!\d\s)\bven\b/i, 5],
    [/(?<!\d\s)\bsab\b/i, 6]
  ];
  const matchedShorts = shortTokens.filter(([re]) => re.test(lower)).map(([, val]) => val);
  if (matchedShorts.length >= 2 || (matchedShorts.length === 1 && /\b(?:ogni|tutti\s+i|tutte\s+le)\b/i.test(lower))) {
    matchedShorts.forEach((d) => days.add(d));
  }

  // Ordine Lun..Dom leggibile
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order.filter((d) => days.has(d));
}

/**
 * Classifica la categoria accademica dell'evento a partire dal testo italiano.
 */
export function classifyEventCategoryFromText(text: string): EventCategory {
  const src = (text || '').trim();
  if (!src) return 'altro';

  const isSuspended =
    /(?:lezion[ei]|attivit[àa]\s+didattic[ae])[^\n.]{0,40}\b(?:sospes[ae]|annullat[ae]|cancellat[ae])\b/i.test(src) ||
    /\bsospensione\s+(?:dell[ae]\s+)?lezion/i.test(src);
  const isRecovery = /\b(?:lezione\s+di\s+recupero|recupero\s+lezione|lezione\s+straordinaria)\b/i.test(src);
  if (isSuspended && !isRecovery) {
    return 'altro';
  }

  if (/\b(?:prova\s+(?:in\s+itinere|intermedia)|compitino|parziale)\b/i.test(src)) {
    return 'prova_itinere';
  }
  if (/\b(?:ricevimento(?:\s+(?:studenti|docente|prof|settimanale))?|office\s+hours|sportello\s+didattico)\b/i.test(src)) {
    return 'ricevimento';
  }
  if (
    /\b(?:appello(?:\s+d['’]?esame)?|esam[ei]\s+(?:scritt[oi]|oral[ei]|pratic[oi]|di\s+profitto)|sessione\s+(?:d['’]?esame|estiva|invernale|autunnale|straordinaria)|preappello)\b/i.test(src) ||
    /\b(?:appello|esame)\b/i.test(src)
  ) {
    return 'esame';
  }
  if (
    /\b(?:scadenz[ae]|consegn[ae]|termine\s+(?:ultimo|per)|entro\s+il|tass[ae]|contribut[io]|iscrizion[ei]|immatricolazion[ei]|piano\s+di\s+studi|isee|bando|graduatori[ae]|domanda\s+di\s+laurea|segreteria\s+studenti|pagopa|bollettin[oi]|amministrativ[aoe]|admin)\b/i.test(src)
  ) {
    return 'scadenza_admin';
  }
  if (
    /\b(?:lezion[ei]|orario\s+(?:dell[ae]\s+)?lezion[ei]|lezione\s+di\s+recupero|lezione\s+straordinaria|esercitazion[ei]|laborator[io]|seminari[o]|tutorat[o])\b/i.test(src)
  ) {
    return 'lezione';
  }

  return 'altro';
}

/**
 * Normalizza la categoria restituita da Gemini (o da testo libero) in EventCategory valida.
 */
export function normalizeEventCategory(rawCategory: unknown, title?: string, contextText?: string): EventCategory {
  const combinedText = `${title || ''} ${contextText || ''}`.trim();
  const normalizedRaw = typeof rawCategory === 'string' ? rawCategory.trim().toLowerCase() : '';

  if (VALID_CATEGORIES.has(normalizedRaw as EventCategory)) {
    const direct = normalizedRaw as EventCategory;
    if (direct === 'altro' && combinedText) {
      return classifyEventCategoryFromText(combinedText);
    }
    return direct;
  }

  const aliasMap: Record<string, EventCategory> = {
    admin: 'scadenza_admin',
    amministrativo: 'scadenza_admin',
    amministrativa: 'scadenza_admin',
    scadenza: 'scadenza_admin',
    scadenza_amministrativa: 'scadenza_admin',
    tasse: 'scadenza_admin',
    segreteria: 'scadenza_admin',
    consegna: 'scadenza_admin',
    compitino: 'prova_itinere',
    parziale: 'prova_itinere',
    prova_intermedia: 'prova_itinere',
    appello: 'esame',
    lezioni: 'lezione',
    esercitazione: 'lezione',
    laboratorio: 'lezione',
    seminario: 'lezione',
    tutorato: 'lezione',
    office_hours: 'ricevimento',
    sportello: 'ricevimento'
  };

  if (normalizedRaw && aliasMap[normalizedRaw]) {
    return aliasMap[normalizedRaw];
  }

  return classifyEventCategoryFromText(combinedText);
}

/**
 * Rileva automaticamente regole di ripetizione dal testo italiano dell'annuncio.
 */
export function inferRecurrenceFromText(text: string, referenceNow: Date = new Date()): AiDetectedRecurrence | undefined {
  const src = (text || '').trim();
  if (!src) return undefined;

  const { untilDate } = extractUntilClause(src, referenceNow);

  if (/\bdal\s+luned[ìi]\s+al\s+venerd[ìi](?![a-zàèéìòù])/i.test(src)) {
    return {
      frequency: 'custom',
      weekdays: [1, 2, 3, 4, 5],
      ...(untilDate ? { untilDate } : {})
    };
  }

  if (/\b(?:ogni\s+giorno|tutti\s+i\s+giorni|quotidian[aoe]?|giornalier[aoe]?|a\s+cadenza\s+giornaliera)\b/i.test(src)) {
    return {
      frequency: 'daily',
      ...(untilDate ? { untilDate } : {})
    };
  }

  if (/\b(?:ogni\s+mese|tutti\s+i\s+mesi|mensil[ei]|mensilmente|a\s+cadenza\s+mensile)\b/i.test(src)) {
    return {
      frequency: 'monthly',
      ...(untilDate ? { untilDate } : {})
    };
  }

  const weekdays = detectWeekdaysInText(src);
  const hasRecurrenceCue =
    /\b(?:ogni|tutti\s+i|tutte\s+le|settimanal(?:e|mente)|ogni\s+settimana|a\s+cadenza\s+settimanale|ricorrent[ei]|ripet(?:e|izione|uto))\b/i.test(src);

  // Es. "ogni lunedì e mercoledì", "tutti i martedì e giovedì", "lun/mer/ven"
  if (weekdays.length >= 2 && (hasRecurrenceCue || /\b(?:lezion[ei]|ricevimento|orario|esercitazion[ei]|tutorat[o])\b/i.test(src))) {
    return {
      frequency: 'custom',
      weekdays,
      ...(untilDate ? { untilDate } : {})
    };
  }

  // Singolo giorno ripetuto: "ogni giovedì", "tutti i venerdì"
  if (weekdays.length === 1 && hasRecurrenceCue) {
    return {
      frequency: 'weekly',
      weekdays,
      ...(untilDate ? { untilDate } : {})
    };
  }

  if (/\b(?:ogni\s+settimana|tutte\s+le\s+settimane|settimanal(?:e|mente)|a\s+cadenza\s+settimanale)\b/i.test(src)) {
    return {
      frequency: 'weekly',
      ...(untilDate ? { untilDate } : {})
    };
  }

  return undefined;
}

function normalizeAiRecurrence(
  rawRecurrence: any,
  fallbackText: string,
  referenceNow: Date = new Date()
): AiDetectedRecurrence | undefined {
  if (rawRecurrence && typeof rawRecurrence === 'object') {
    const rawFreq = typeof rawRecurrence.frequency === 'string' ? rawRecurrence.frequency.trim().toLowerCase() : '';
    if (VALID_FREQUENCIES.has(rawFreq as AiDetectedRecurrence['frequency']) && rawFreq !== 'once') {
      const freq = rawFreq as AiDetectedRecurrence['frequency'];
      let weekdays: number[] | undefined;
      if (Array.isArray(rawRecurrence.weekdays)) {
        const cleaned = Array.from(
          new Set(
            rawRecurrence.weekdays
              .map((d: any) => Number(d))
              .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
          )
        ) as number[];
        if (cleaned.length > 0) weekdays = cleaned;
      }

      let untilDate: string | undefined;
      if (typeof rawRecurrence.untilDate === 'string' && rawRecurrence.untilDate.trim() && rawRecurrence.untilDate !== 'null') {
        const rawUntil = rawRecurrence.untilDate.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawUntil)) {
          untilDate = rawUntil;
        } else {
          untilDate = parseItalianDatePhrase(rawUntil, referenceNow);
        }
      }

      return {
        frequency: freq === 'custom' && (!weekdays || weekdays.length === 0) ? 'weekly' : freq,
        ...(weekdays ? { weekdays } : {}),
        ...(untilDate ? { untilDate } : {})
      };
    }
  }

  return inferRecurrenceFromText(fallbackText, referenceNow);
}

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
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite'
    ];

    const prompt = `Sei un assistente specializzato nell'estrazione di eventi universitari italiani (lezioni ordinarie/straordinarie, ricevimenti, prove in itinere, appelli d'esame, scadenze amministrative/tasse/segreteria).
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
- "category": classifica attentamente il tipo di evento usando ESATTAMENTE uno di questi valori:
  - "lezione": lezioni ordinarie, straordinarie, di recupero, esercitazioni, laboratori, seminari, tutorati (ATTENZIONE: se segnala "lezione sospesa/annullata" usa "altro").
  - "ricevimento": ricevimento docenti/studenti, sportello didattico, office hours.
  - "prova_itinere": prove in itinere, prove intermedie, compitini, parziali.
  - "esame": appelli d'esame, esami scritti/orali/pratici, sessioni d'esame.
  - "scadenza_admin": scadenze amministrative (tasse, iscrizioni, immatricolazioni, ISEE, piano di studi, domanda di laurea, bandi, segreteria) oppure consegne ("consegna entro il...").
  - "altro": avvisi generici, lezioni sospese/annullate o eventi diversi dai precedenti.
- "recurrence": riconosci se l'evento si ripete nel tempo:
  - Se è singolo/non ripetuto usa null oppure { "frequency": "once" }.
  - "frequency": "once" | "daily" | "weekly" | "monthly" | "custom".
  - Usa "daily" per eventi giornalieri ("ogni giorno", "tutti i giorni").
  - Usa "weekly" per eventi settimanali ("ogni settimana", "ogni giovedì").
  - Usa "monthly" per eventi mensili ("ogni mese").
  - Usa "custom" quando si ripete in uno o più giorni specifici della settimana (es. "ogni lunedì e mercoledì", "dal lunedì al venerdì"), indicando "weekdays" come numeri JS Date (0=Dom, 1=Lun, 2=Mar, 3=Mer, 4=Gio, 5=Ven, 6=Sab).
  - "untilDate": se è indicata una data di fine ripetizione ("fino al..."), formattala "YYYY-MM-DD", altrimenti null.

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
      "description": "Dettagli essenziali o null",
      "recurrence": {
        "frequency": "once" | "daily" | "weekly" | "monthly" | "custom",
        "weekdays": [1, 3],
        "untilDate": "YYYY-MM-DD o null"
      }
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

function cleanScannedEvents(events: any[], rawText: string): AiDetectedEvent[] {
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

    const description = (evt.description && evt.description !== 'null' && typeof evt.description === 'string' && evt.description.trim().length > 0)
      ? evt.description.trim()
      : undefined;

    const title = evt.title || 'Evento Rilevato';
    const perEventContext = events.length === 1
      ? `${title} ${description || ''} ${rawText}`
      : `${title} ${description || ''}`;
    const category = normalizeEventCategory(evt.category, title, description);
    const recurrence = normalizeAiRecurrence(evt.recurrence, perEventContext);

    return {
      title,
      course,
      start,
      end,
      location,
      category,
      description,
      ...(recurrence ? { recurrence } : {})
    };
  });
}

function findNextOccurrenceYmd(weekdays: number[], now: Date): { year: number; month: number; day: number } {
  const targetSet = new Set(weekdays);
  for (let offset = 0; offset < 7; offset++) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    if (targetSet.has(candidate.getDay())) {
      return {
        year: candidate.getFullYear(),
        month: candidate.getMonth(),
        day: candidate.getDate()
      };
    }
  }
  return {
    year: now.getFullYear(),
    month: now.getMonth(),
    day: now.getDate()
  };
}

export function parseWithHeuristics(text: string, pageTitle: string = '', referenceNow?: Date): AiScanResult {
  const now = referenceNow ?? new Date();
  const detectedEvents: AiDetectedEvent[] = [];
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  const category = classifyEventCategoryFromText(text);
  const { untilDate, strippedText } = extractUntilClause(text, now);
  const recurrence = inferRecurrenceFromText(text, now);
  if (recurrence && untilDate && !recurrence.untilDate) {
    recurrence.untilDate = untilDate;
  }

  // Extract start date from text excluding "fino al ..." end boundary
  const dateMatch =
    strippedText.match(/(\d{1,2})\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(\s+(\d{2,4}))?/i) ||
    strippedText.match(/(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{2,4})/i);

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

  let eventYmd: { year: number; month: number; day: number } | null = null;
  if (dateMatch) {
    let eventYear = now.getFullYear();
    let eventMonth = now.getMonth();
    let eventDay = now.getDate();

    if (dateMatch[2] && italianMonths[dateMatch[2].toLowerCase()] !== undefined) {
      eventDay = parseInt(dateMatch[1], 10);
      eventMonth = italianMonths[dateMatch[2].toLowerCase()];
      if (dateMatch[4]) eventYear = normalizeYear2Or4(dateMatch[4], eventYear);
    } else if (dateMatch[1] && dateMatch[2] && dateMatch[3]) {
      eventDay = parseInt(dateMatch[1], 10);
      eventMonth = parseInt(dateMatch[2], 10) - 1;
      eventYear = normalizeYear2Or4(dateMatch[3], eventYear);
    }
    eventYmd = { year: eventYear, month: eventMonth, day: eventDay };
  } else if (recurrence?.weekdays && recurrence.weekdays.length > 0) {
    eventYmd = findNextOccurrenceYmd(recurrence.weekdays, now);
  }

  let startDateIso: string | null = null;
  let endDateIso: string | null = null;

  if (eventYmd) {
    if (timeMatch) {
      const startHour = parseInt(timeMatch[1], 10);
      const startMin = parseInt(timeMatch[2], 10);
      let endHour = (startHour + 2) % 24;
      let endMin = startMin;
      if (timeMatch[3] && timeMatch[4]) {
        endHour = parseInt(timeMatch[3], 10);
        endMin = parseInt(timeMatch[4], 10);
      }
      startDateIso = new Date(Date.UTC(eventYmd.year, eventYmd.month, eventYmd.day, startHour, startMin)).toISOString();
      endDateIso = new Date(Date.UTC(eventYmd.year, eventYmd.month, eventYmd.day, endHour, endMin)).toISOString();
    } else {
      startDateIso = new Date(Date.UTC(eventYmd.year, eventYmd.month, eventYmd.day, 9, 0)).toISOString();
      endDateIso = null;
    }
  }

  let title = 'Evento Rilevato';
  if (category === 'prova_itinere') title = course ? `Prova in Itinere — ${course}` : 'Prova in Itinere';
  else if (category === 'esame') title = course ? `Appello Esame — ${course}` : 'Appello Esame';
  else if (category === 'scadenza_admin') title = course ? `Scadenza — ${course}` : 'Scadenza Accademica';
  else if (category === 'ricevimento') title = course ? `Ricevimento Docente — ${course}` : 'Ricevimento Docente';
  else if (category === 'lezione') title = course ? `Lezione — ${course}` : (lines[0] ? lines[0].slice(0, 50) : 'Lezione Universitaria');
  else title = lines[0] ? lines[0].slice(0, 50) : (course ? `Evento — ${course}` : 'Evento Accademico');

  detectedEvents.push({
    title,
    course: course || undefined,
    start: startDateIso,
    end: endDateIso,
    location: locationMatch ? locationMatch[0] : undefined,
    category,
    description: lines.slice(0, 3).join(' ') || undefined,
    ...(recurrence ? { recurrence } : {})
  });

  return {
    detectedEvents,
    summary: course ? `Estratta con successo 1 scadenza accademica per "${course}".` : 'Estratto 1 evento accademico.',
    confidence: 0.88,
    engineUsed: 'heuristic_parser'
  };
}
