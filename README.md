# UniHub — Assistente Universitario (v1.0)

**UniHub** è un assistente personale per studenti universitari progettato per unificare in un unico spazio **calendario accademico, scadenze, to-do, appunti rapidi e timer di concentrazione**, riducendo la dispersione tra decine di portali, email, chat e fogli volanti.

È disponibile in tre formati sincronizzati tra loro:
- **Estensione Browser (Manifest V3)** con pannello laterale nativo (**Firefox Sidebar** & **Chrome Side Panel**) e modalità **Popup flottante**.
- **Web App Desktop** completa con simulatore di portali universitari integrato per test e dimostrazioni.
- **PWA Mobile installabile** su smartphone e tablet, con interfaccia adattiva e supporto offline locale.

---

## A chi è destinato: progettazione centrata sull'ADHD

La vita universitaria richiede continuamente di coordinare informazioni frammentate (avvisi su piattaforme diverse, link alle lezioni, cambi d'aula dell'ultimo minuto, date di appelli e prove in itinere nascoste in PDF o pagine web). Per uno studente con **ADHD** o difficoltà legate alle **funzioni esecutive**, questa frammentazione genera blocco all'avvio, ansia da dimenticanza e sovraccarico cognitivo.

UniHub è stato progettato fin dall'inizio attorno a quattro principi pensati per **alleggerire la mente di chi soffre di ADHD**, pur risultando intuitivo e veloce per qualunque studente:

### 1. Contrasto alla *Time Blindness* (Cecità Temporale)
Chi ha l'ADHD fatica spesso a percepire la distanza reale di una scadenza letta come semplice stringa numerica (`14/12/2026`).
- **Distanza temporale esplicita**: invece di mostrare solo date statiche, eventi e attività espongono etichette immediate come `Oggi · tra 2h`, `Domani · 15:30`, `Tra 3 giorni`, `Prossima settimana`.
- **Codifica cromatica dell'urgenza**: rosso per le scadenze critiche di oggi, giallo/ambra per i prossimi 3 giorni, toni neutri oltre la settimana.
- **Finestra visiva mirata (`1gg` / `3gg` / `Lista`)**: le viste predefinite a griglia oraria da 1 o 3 giorni impediscono di perdersi in un intero mese pieno di riquadri, portando subito l'attenzione su *cosa succede oggi* e sul blocco temporale successivo.

### 2. Riduzione della frizione esecutiva (*Executive Dysfunction*)
Ogni clic superfluo o campo macchinoso aumenta il rischio di rimandare l'inserimento di un impegno ("lo segno dopo" → dimenticato).
- **Cattura AI in 1 clic**: aprendo una pagina o un avviso universitario nel browser, lo scanner AI legge direttamente la scheda aperta, estrae date, orari, luoghi, categoria e ricorrenza e prepara gli eventi pronti da approvare.
- **Data `gg/mm/aa` assistita**: i campi data partono già precompilati alla data odierna.
- **Modifiche dirette senza burocrazia**: gli aggiornamenti approvati o sincronizzati vengono applicati immediatamente (con *Annulla* rapido ove utile) evitando dialoghi ridondanti.
- **Accesso immediato anche come Guest**: è possibile iniziare subito senza creare un account obbligatorio.

### 3. Contenimento del sovraccarico sensoriale e cognitivo
Interfacce affollate e notifiche continue rompono la concentrazione e paralizzano le scelte.
- **Header minimale ad icone** e card compatte con dettagli secondari collassati (espandibili solo su richiesta).
- **Gerarchia visiva pulita**: eventi già passati/scaduti e impegni oltre i 30 giorni (`Prossimi mesi`) vengono raggruppati in sezioni collassabili, separati dal flusso operativo di oggi.
- **Filtro anti-rumore sulle notifiche**: solo agli aggiornamenti utili di **Google Calendar** e **Microsoft Teams** (nuovi eventi o reali cambi di orario/aula/luogo).

### 4. Supporto esterno alla *Working Memory* (Memoria di Lavoro)
- **Sempre accanto al contenuto**: in modalità sidebar, UniHub resta aperto mentre si naviga su portali, dispense o email, evitando di dover cambiare finestra perdendo il filo mentale.
- **Persistenza totale del Focus Timer**: se si chiude l'estensione durante una sessione Pomodoro, il timer continua a scorrere in background tramite timestamp e badge sulla toolbar.

---

## Funzionalità principali (e beneficio pratico per l'ADHD)

### 1. Calendario Unificato & Sincronizzazione bidirezionale Google Calendar
- **Tre modalità di lettura (`1gg`, `3gg`, `Lista`)** con barra controlli fissa (*sticky*) e separatori giornalieri continui (`Oggi`, `Domani`, `gg/mm`).
- **Categorie accademiche dedicate**: `Lezione`, `Prova in itinere`, `Esame`, `Ricevimento`, `Scadenza Admin`, `Altro`.
- **Eventi ricorrenti intelligenti**: frequenza `Una volta`, `Ogni giorno`, `Ogni settimana`, `Ogni mese` o `Personalizzato` (selezione multipla dei giorni della settimana e data di fine), con modifica ed eliminazione granulare (`Solo questo evento`, `Questo e i successivi`, `Tutti gli eventi della serie`).
- **Tracciamento 1-a-1 con Google Calendar**: ogni evento creato in UniHub o importato via AI conserva il proprio `googleEventId`; modifiche ed eliminazioni eseguite in UniHub si propagano su Google Calendar senza creare duplicati, e il token OAuth viene rinnovato silenziosamente alla riapertura del browser.
- **Come aiuta l'ADHD**: mantiene un'unica fonte di verità sempre allineata tra smartphone, Google Calendar e browser, eliminando la doppia trascrizione manuale e gli errori di dimenticanza tra calendari diversi.

### 2. Scanner AI di Pagina & Riconoscimento Ricorrenze
- Analizza il testo della pagina web corrente (o testo incollato liberamente) tramite **Google Gemini** (`gemini-3.8-flash` con fallback automatici `flash-lite`), affiancato da un **parser euristico locale** sempre disponibile in assenza di API key.
- Rileva automaticamente date, orari, luoghi, tipo di evento e pattern ricorrenti espressi in linguaggio naturale italiano (es. *"ogni martedì e giovedì dalle 14 alle 16 fino al..."*).
- Segnala possibili **duplicati** già presenti in calendario e gestisce in modo esplicito eventuali date mancanti (*Data da definire*) evitando date inventate.
- **Come aiuta l'ADHD**: trasforma un blocco di testo burocratico o un avviso prolisso in card strutturate pronte da salvare in pochi secondi.

### 3. Feed `.ics` (Microsoft Teams) & Centro Notifiche Intelligente
- Collegamento a feed iCal (`.ics`) universitari e di Microsoft Teams con sincronizzazione automatica periodica ogni **15 minuti** (via alarm in background nell'estensione o polling web) e controllo manuale in ogni momento.
- **Rilevamento differenze (`reconcileSyncedEvents`)**: confronta gli eventi appena scaricati con quelli salvati, distinguendo tra **nuovi eventi** e **variazioni effettive** (nuovo orario, nuova aula, titolo o dettagli cambiati) per Google Calendar e Teams, generando notifiche mirate ed evitando duplicazioni.
- **Come aiuta l'ADHD**: elimina la paura costante di essersi persi un cambio d'aula o uno spostamento d'orario senza dover ricontrollare compulsivamente dieci portali al giorno.

### 4. To-Do & Scadenze Accademiche
- Creazione e modifica rapida di attività associate a corso, priorità (`Alta`, `Media`, `Bassa`) e scadenza opzionale con ora.
- Autocompletamento assistito della data in formato `gg/mm/aa` senza spostamento del cursore durante la modifica o la cancellazione.
- Card compatte con descrizione collassata, etichetta temporale relativa e collegamento diretto con i task del Pomodoro.
- **Come aiuta l'ADHD**: spezza il carico accademico in micro-azioni ordinate per urgenza visiva, impedendo che una consegna importante sparisca tra le righe di testo.

### 5. Focus Timer Pomodoro Persistente & Integrato con i To-Do
- Cicli configurabili per **Focus** (default `25 min`), **Pausa breve** (`5 min`) e **Pausa lunga** (`15 min`), intervallo pausa lunga, avvio automatico opzionale e temi cromatici dedicati per distinguere visivamente il lavoro dalla pausa.
- **Lista task Pomodoro dedicata**: stima dei cicli (`completati / target`), ora di fine stimata calcolata in tempo reale, avanzamento automatico al task successivo e spunta automatica sia del task Pomodoro sia del **To-Do collegato**.
- **Continuità reale alla chiusura dell'estensione**: lo stato runtime salva l'istante di fine previsto (`targetEndTimeMs`) in `storage.local` + `localStorage`; chiudendo e riaprendo sidebar o popup il timer non si azzera, recupera automaticamente eventuali cicli terminati nel frattempo e aggiorna in background il **badge sull'icona dell'estensione** (minuti mancanti e `✓` al termine).
- **Come aiuta l'ADHD**: riduce l'inerzia nell'iniziare lo studio, rende tangibile il passare del tempo (*time pacing*) e protegge lo stato di concentrazione anche chiudendo per errore il pannello.

### 6. Appunti Rapidi & Snippets (Clipboard Manager)
- Archivio istantaneo per elementi usati continuamente durante la giornata accademica: `Template Email` per i docenti, link alle stanze/portali, numero di matricola o credenziali/codici sensibili (con oscuramento opzionale).
- Ricerca testuale, filtro per categoria e **copia negli appunti in un clic**.
- **Come aiuta l'ADHD**: compensa le cadute della memoria di lavoro ed evita di dover interrompere un'attività per cercare per l'ennesima volta la matricola, un codice corso o l'oggetto giusto per scrivere a un professore.

### 7. Flessibilità di Interfaccia & Modalità Guest / Multi-Account
- Passaggio immediato nell'estensione tra **Sidebar ancorata** e **Popup finestra**, oltre a una versione web responsive installabile come **PWA Mobile**.
- Funzionamento completo in **Modalità Guest** (salvataggio locale) oppure tramite account sincronizzato con **Username + Password**, **Google OAuth** o **Passkey biometrica**, con ripristino automatico tra dispositivi.

### 8. Privacy Zero-Knowledge (End-to-End Encrypted Sync)
- Quando si usa la sincronizzazione cloud, **tutti i dati utente** (eventi, to-do, appunti, task e impostazioni Pomodoro, API key personale di Gemini e token/email di collegamento Google/Teams) vengono cifrati **sul dispositivo prima dell'invio al server** con **AES-256-GCM**.
- Nessun dato sensibile risiede in chiaro sul database server. Sono disponibili sia una **Recovery Key** leggibile da 24 caratteri sia lo sblocco tramite **Passkey WebAuthn (ES256 + estensione PRF)**.

---

## Come funziona a livello tecnico

### Architettura generale
UniHub è composto da tre livelli coordinati:
1. **Client UI (React 19 + TypeScript + Vite + Tailwind CSS)**:
   - Un unico core UI (`src/components/UniHubExtension/UniHubExtensionPanel.tsx`) alimenta sia l'entrypoint **Web/PWA** (`index.html` → `src/main.tsx` → `src/App.tsx`), sia l'entrypoint **Estensione** (`sidepanel.html` → `src/sidepanel.tsx` → `src/ExtensionApp.tsx`).
   - Lo stato locale usa `extensionStorage.ts` (doppio layer sincrono `localStorage` + asincrono `chrome.storage.local` / `browser.storage.local`) mentre la sincronizzazione cloud (`useCloudSync.ts`) esegue pull al login/avvio e push debounced verso `/api/sync`.
2. **Extension Layer (Manifest V3 — Firefox & Chrome)**:
   - `public/background.js`: gestisce lo switch tra Sidebar (`browser.sidebarAction` / `chrome.sidePanel`) e Popup (`sidepanel.html?mode=popup`), lo scheduler `chrome.alarms` per il refresh periodico dei feed ogni 15 minuti (`BACKGROUND_SYNC_TRIGGER`) e l'aggiornamento live di badge e allarmi del Pomodoro (`unihub_pomodoro_end`, `unihub_pomodoro_badge`).
   - `public/content.js`: estrae il testo visibile della scheda attiva su richiesta dello Scanner AI e permette l'integrazione con la pagina web aperta.
   - `scripts/prepare-extension.js`: genera i pacchetti isolati `dist-firefox` e `dist-chrome` rimuovendo i file esclusivamente PWA (`sw.js`, `manifest.webmanifest`) e applicando il manifest specifico per ciascun browser.
3. **Backend API & SQLite (`server/`)**:
   - Server **Express** (`server/index.ts`) su porta predefinita `3001` con database **SQLite** gestito tramite il modulo nativo `node:sqlite` (`server/db.ts`) inizializzato automaticamente da `server/schema.sql`.
   - Gestisce autenticazione (`scrypt` + token Bearer, Google OAuth, Passkey WebAuthn + bridge locale `/passkey-bridge` per le estensioni), archiviazione del vault cifrato E2EE, scansione AI tramite `@google/generative-ai` (`/api/scan`) e parsing sicuro dei feed `.ics` (`/api/ical/parse` tramite parser iCalendar RFC 5545 integrato con blocco SSRF su host locali/privati via `isSafePublicUrl`).

### Sicurezza & Flusso Zero-Knowledge E2EE (`src/utils/e2eeCrypto.ts` + `server/schema.sql`)
- Lo schema `server/schema.sql` contiene esclusivamente 5 tabelle: `users`, `user_sessions`, `user_preferences`, `user_e2ee_keys` e `user_passkeys`. Non esiste alcuna tabella in chiaro per eventi, attività, appunti o token esterni.
- Alla registrazione/setup E2EE il client genera una **DEK** (*Data Encryption Key*) casuale a 256 bit (`AES-256-GCM`) che cifra l'intero payload JSON (`encrypted_vault`) prima di qualsiasi richiesta `POST /api/sync`.
- La DEK viene salvata sul server solo in forma cifrata (*key wrapping*):
  - `wrapped_dek_password`: avvolta con chiave derivata da password tramite `PBKDF2-SHA256` (`210.000` iterazioni);
  - `wrapped_dek_recovery`: avvolta con chiave derivata dalla **Recovery Key** (24 caratteri alfanumerici, 120 bit di entropia) con verifica di integrità (`recovery_proof_hash`) per il recupero/reset password zero-knowledge;
  - `wrapped_dek_passkey` (opzionale): avvolta tramite output **WebAuthn PRF** su passkey **ES256** registrata, con supporto al ponte localhost `/passkey-bridge` quando la UI gira in contesto `moz-extension:` o `chrome-extension:`.

### Sincronizzazione Google Calendar & Continuità Pomodoro
- **Google OAuth + Refresh Silenzioso (`src/utils/googleCalendar.ts`)**: `launchWebAuthFlow` supporta sia l'API a Promise (`browser.identity` su Firefox) sia quella a callback/Promise (`chrome.identity` su Chrome). Il wrapper condiviso `runWithGoogleTokenRefresh` intercetta gli errori 401/403 (`GoogleAuthError` / `isGoogleAuthError`), rinnova in silenzio il token con `prompt=none` + `login_hint` evitando popup ripetuti e ripete l'operazione automaticamente; `reconcileSyncedEvents` abbina gli eventi locali tramite `googleEventId` mantenendo corrispondenza 1-a-1.
- **Pomodoro Persistent Runtime (`src/utils/pomodoro.ts`)**: `POMODORO_RUNTIME_STORAGE_KEY` salva `mode`, `isRunning`, `remainingSeconds`, `totalSeconds`, `targetEndTimeMs` e stato ciclo; al ripristino `rehydratePomodoroRuntime` ricalcola il tempo trascorso e avanza automaticamente eventuali fasi concluse offline.

### Endpoint principali del Backend (`server/index.ts`)
- **Stato & Auth**: `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/link-google`, `POST /api/auth/unlink-google`, `GET /api/auth/me`, `POST /api/auth/logout`.
- **Vault E2EE & Sync**: `GET /api/sync`, `POST /api/sync`, `PUT /api/sync/preferences`, `GET /api/e2ee/status`, `POST /api/e2ee/setup`, `GET /api/e2ee/recovery-bundle`, `POST /api/e2ee/recover-with-key`.
- **Passkey WebAuthn & Bridge Estensione**: `POST /api/passkey/register/options`, `POST /api/passkey/register/verify`, `DELETE /api/passkey/:credentialId`, `POST /api/auth/passkey/options`, `POST /api/auth/passkey/verify`, `POST /api/passkey/bridge/init`, `GET /api/passkey/bridge/:id`, `POST /api/passkey/bridge/:id/complete`, `GET /passkey-bridge`.
- **AI & Calendari**: `POST /api/scan`, `POST /api/ical/parse`, `GET /api/mock/teams.ics`, `POST /api/google/sync-event`.

---

## Struttura della repository

```text
.
├── index.html                  # Entrypoint Web App / PWA Mobile
├── sidepanel.html              # Entrypoint Estensione Browser (Sidebar / Popup)
├── package.json                # Script npm e dipendenze
├── vite.config.ts              # Build multi-entrypoint (index + sidepanel) e proxy /api
├── tailwind.config.js          # Configurazione stili Tailwind
├── public/
│   ├── background.js           # Service worker / background script MV3 (sidebar, alarms, badge Pomodoro)
│   ├── content.js              # Content script per lettura pagina attiva nello Scanner AI
│   ├── manifest.chrome.json    # Manifest MV3 specifico Chrome (sidePanel)
│   ├── manifest.firefox.json   # Manifest MV3 specifico Firefox (sidebar_action)
│   ├── manifest.json           # Manifest base per controlli configurazione
│   ├── manifest.webmanifest    # Manifest installazione PWA Mobile
│   ├── sw.js                   # Service Worker PWA
│   └── icons/                  # Icone estensione e PWA (16..512px)
├── scripts/
│   └── prepare-extension.js    # Genera i bundle isolati dist/, dist-chrome/, dist-firefox/
├── server/
│   ├── index.ts                # Server Express, API REST e bridge Passkey
│   ├── db.ts                   # Accesso SQLite tramite node:sqlite e query E2EE/Passkey
│   ├── schema.sql              # Schema SQL Zero-Knowledge (nessun dato utente in chiaro)
│   ├── auth.ts                 # Hashing scrypt, sessioni Bearer e verifica Google OAuth
│   ├── passkeyAuth.ts          # Verifica WebAuthn ES256/PRF e sessioni bridge
│   ├── geminiScanner.ts        # Estrazione eventi AI (Gemini) + fallback parser euristico italiano
│   └── icalParser.ts           # Parsing .ics (RFC 5545) + protezione SSRF
├── src/
│   ├── App.tsx                 # Shell Web Desktop (con BrowserWindow) e PWA Mobile adattiva
│   ├── ExtensionApp.tsx        # Shell Estensione MV3 (storage locale, auto-sync, scan tab)
│   ├── main.tsx / sidepanel.tsx# Bootstrap React per Web App ed Estensione
│   ├── types/index.ts          # Contratti TypeScript (CalendarEvent, TodoItem, ClipboardSnippet, ecc.)
│   ├── data/mockData.ts        # Stato iniziale pulito per onboarding
│   ├── components/
│   │   ├── BrowserChrome/      # Finestra browser simulata e pagine demo (Teams, Agenda, Custom, ecc.)
│   │   └── UniHubExtension/    # UI modulare dell'assistente (Calendar, Todos, Clipboard, Pomodoro, Notifications, AI Review, Auth, Sources, Header, Welcome)
│   └── utils/
│       ├── apiClient.ts        # Client API + cifratura/decifratura automatica vault E2EE
│       ├── backendConfig.ts    # Risoluzione IP/origine server backend da BACKEND_SERVER_IP (.env)
│       ├── e2eeCrypto.ts       # Primitive Web Crypto (AES-256-GCM, PBKDF2, HKDF, Recovery Key)
│       ├── googleCalendar.ts   # OAuth MV3/GIS, CRUD Google Calendar, GoogleAuthError, runWithGoogleTokenRefresh
│       ├── pomodoro.ts         # Reducer, temi, stime, reidratazione timestamp e completamento task
│       ├── recurrenceUtils.ts  # Generazione e modifica serie ricorrenti (single / following / all)
│       ├── syncNotifications.ts# Confronto eventi e filtro notifiche anti-rumore
│       ├── timeUtils.ts        # Formattazione temporale anti-Time Blindness, input date gg/mm/aa e urgenza
│       ├── passkeyClient.ts    # Flussi WebAuthn client + bridge localhost per estensioni
│       ├── extensionStorage.ts # Persistenza cross-browser (localStorage + chrome.storage.local)
│       └── useCloudSync.ts     # Hook React per ripristino iniziale e push debounced
└── tests/
    └── verification.ts         # Suite completa di verifica (24 gruppi di test: UI SSR, E2EE, Passkey, DB, Sync, Pomodoro)
```

---

## Installazione, Avvio e Release 1.0

### Prerequisiti
- **Node.js ≥ 22** (necessario per il modulo nativo `node:sqlite`)
- **npm**

### Configurazione ambiente (`.env`)
Crea un file `.env` nella root del progetto:
```env
GEMINI_API_KEY=la_tua_chiave_default_gemini_opzionale
VITE_GOOGLE_CLIENT_ID=il_tuo_oauth_client_id_google_opzionale
BACKEND_SERVER_IP=localhost
```
> Senza chiavi configurate, UniHub funziona ugualmente in locale utilizzando il parser euristico per lo Scanner AI e i feed `.ics` / inserimento manuale (non garantiamo la qualità del parser euristico...).

### Avvio in sviluppo
```bash
npm install
npm run dev
```
- **Frontend Web/PWA**: `http://localhost:5173` (con proxy `/api` verso la porta `3001`)
- **Backend API**: `http://localhost:3001`

### Build completa (Web + Estensioni Chrome & Firefox)
```bash
npm run build
```
Il comando compila TypeScript, esegue la build Vite e lancia `scripts/prepare-extension.js` generando:
- `dist/` — Web App / PWA + pacchetto compatibile Firefox
- `dist-firefox/` — Estensione pronta per Firefox (`sidebar_action`, zero warning sui permessi non richiesti)
- `dist-chrome/` — Estensione pronta per Chrome (`sidePanel`)

### Caricare l'estensione localmente
- **Firefox**: apri `about:debugging#/runtime/this-firefox` → *Carica componente aggiuntivo temporaneo* → seleziona `dist-firefox/manifest.json`.
- **Chrome / Edge**: apri `chrome://extensions` → attiva *Modalità sviluppatore* → *Carica estensione non pacchettizzata* → seleziona la cartella `dist-chrome/`.

### Deploy con Docker / Portainer (Self-Hosting Server)
Ogni push su `main` pubblica automaticamente l'immagine pronta su GitHub Container Registry (`ghcr.io/karma177/unihub:latest`).
Su **Portainer** (o con Docker Compose) puoi avviare backend API e Web App/PWA senza compilare nulla sul server:
```bash
docker compose up -d
```
Oppure con comando diretto:
```bash
docker run -d --name unihub -p 3001:3001 -e GEMINI_API_KEY=... -e VITE_GOOGLE_CLIENT_ID=... -v unihub_data:/app/data ghcr.io/karma177/unihub:latest
```
Il database SQLite viene salvato in modo persistente nel volume `/app/data` (`UNIHUB_DB_PATH`) e il servizio risponde sulla porta `3001` (healthcheck `/api/health`).

### Verifica e Test
```bash
npx tsc --noEmit
npm test
```
Esegue il type-check completo e l'intera suite `tests/verification.ts` (**Test 1–25**).
