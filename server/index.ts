import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { scanPageContent } from './geminiScanner';
import { isSafePublicUrl, parseIcsContent, getSampleTeamsIcs } from './icalParser';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    version: '1.0.0',
    name: 'UniHub Backend API',
    hasGeminiKey: !!process.env.GEMINI_API_KEY
  });
});

// AI Page Scanner endpoint
app.post('/api/scan', async (req, res) => {
  try {
    const { text, pageTitle, pageUrl, apiKey } = req.body;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Field "text" is required and must be a string' });
    }

    const hasUserKey = Boolean(apiKey && typeof apiKey === 'string' && apiKey.trim().length > 0);
    console.log(`\n================== [UniHub Scanner API] ==================`);
    console.log(`Richiesta ricevuta per: "${pageTitle || 'Senza titolo'}" (${pageUrl || 'Nessun URL'})`);
    console.log(`Chiave fornita da UI Fonti: ${hasUserKey ? 'SÌ (' + apiKey.trim().slice(0, 6) + '...' + apiKey.trim().slice(-4) + ')' : 'NO'}`);

    const result = await scanPageContent({
      text,
      pageTitle,
      pageUrl,
      apiKey: apiKey ? String(apiKey).trim() : undefined
    });

    console.log(`Risultato inviato al client: motore=${result.engineUsed}, eventi=${result.detectedEvents?.length || 0}`);
    console.log(`==========================================================\n`);

    res.json(result);
  } catch (err: any) {
    console.error('[UniHub Scanner API] Errore critico durante la scansione:', err);
    res.status(500).json({
      error: 'Failed to process page content',
      message: err.message || 'Internal error'
    });
  }
});

// iCalendar (.ics) Feed Parser endpoint with SSRF safety checks
app.post('/api/ical/parse', async (req, res) => {
  try {
    const { url, rawIcs } = req.body;

    if (rawIcs && typeof rawIcs === 'string') {
      const events = parseIcsContent(rawIcs);
      return res.json({ events, count: events.length, source: 'raw_ics' });
    }

    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'URL or rawIcs is required' });
    }

    // SSRF validation
    if (!isSafePublicUrl(url)) {
      return res.status(400).json({
        error: 'Invalid or restricted calendar URL. Only public HTTP/HTTPS endpoints are allowed.'
      });
    }

    // Fetch the ics feed
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'UniHub-Calendar-Sync/1.0',
        'Accept': 'text/calendar, text/plain, */*'
      },
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
      return res.status(response.status).json({
        error: `Failed to fetch calendar feed: HTTP ${response.status} ${response.statusText}`
      });
    }

    const icsText = await response.text();
    const events = parseIcsContent(icsText);

    res.json({
      events,
      count: events.length,
      source: url
    });
  } catch (err: any) {
    console.error('Error fetching/parsing iCal feed:', err);
    res.status(500).json({
      error: 'Failed to process iCalendar feed',
      message: err.message || 'Network or parse error'
    });
  }
});

// Sample mock iCal feed endpoint (for one-click testing of Teams calendar feeds)
app.get('/api/mock/teams.ics', (req, res) => {
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="teams-sample.ics"');
  res.send(getSampleTeamsIcs());
});

// Google Calendar Mock/Sync endpoint
app.post('/api/google/sync-event', (req, res) => {
  const { event, userEmail } = req.body;
  if (!event || !event.title) {
    return res.status(400).json({ error: 'Valid event object is required' });
  }

  // Simulated Google Calendar insertion confirmation
  res.json({
    success: true,
    message: `Evento "${event.title}" sincronizzato su Google Calendar (${userEmail || 'studente@unipi.it'})`,
    googleEventId: 'gcal-' + Math.random().toString(36).substring(2, 10),
    syncedAt: new Date().toISOString()
  });
});

// Serve frontend static build if dist exists
const distPath = path.resolve(__dirname, '../dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`UniHub backend server listening on http://localhost:${PORT}`);
});
