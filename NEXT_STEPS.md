# UniHub — Prossimi Passi (Ripresa dopo Checkpoint 2)

> **Stato del run**: interrotto su richiesta dell'utente per esaurimento quota (`2026-11-30`).
> Il repository si trova in uno stato **pulito e verificato** al termine del **Checkpoint 2 (M1 + M2 completati e passati)**, senza modifiche parziali della parte M3.

---

## 1. Già completato e verificato

### Checkpoint 1 — R1: Timer Pomodoro nell'header (M1)
- `src/utils/pomodoro.ts`: stato/reducer/helper del timer Pomodoro (`1500s` default) e formattazione `MM:SS`.
- `src/components/UniHubExtension/UniHubHeader.tsx`: pulsante circolare con icona pomodoro sul lato destro (`data-testid="pomodoro-tomato-button"`) + sezione centrata di avanzamento (`data-testid="pomodoro-progress"`) tra `UniHub` e `SCAN` visibile solo quando il timer è attivo.
- `tests/verification.ts`: aggiunto `Test 11`.

### Checkpoint 2 — R2: PWA & Vista Sidebar Mobile (M2)
- `public/manifest.webmanifest`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/sw.js`, `index.html`, `src/main.tsx`: PWA installabile con service worker registrabile su `http:`/`https:`.
- `scripts/prepare-extension.js`: isola i file PWA fuori dai build estensione (`dist-chrome/` e `dist-firefox/`), mantenendo funzionanti entrambe le estensioni MV3.
- `src/App.tsx`, `src/index.css` e componenti in `src/components/UniHubExtension/`: modalità mobile simile alla sidebar (`< 768px` e standalone) senza overflow orizzontale (`320px–375px`).
- `tests/verification.ts`: aggiunti `Test 12` e `Test 13`/`13b`.
- **Verifiche passate al Checkpoint 2**: `npx tsc --noEmit`, `npm run build` (`dist/`, `dist-chrome/`, `dist-firefox/`), `npm test` (`Tests 1–13`).

---

## 2. Cosa manca da fare (M3 / R3)

Resta esclusivamente l'ultimo blocco applicativo (**R3 + Checkpoint 3**):

1. **File `.sql` dello schema database**:
   - Creare un file `.sql` valido ed eseguibile (compatibile con `node:sqlite` / SQLite in Node 24) centrato sull'identificatore utente (`user_id`), collegandovi:
     - account di login (`username` + `password_hash`, **mai** password in chiaro; account Google `google_sub`/email);
     - sessioni / auth token;
     - token o configurazioni di autenticazione per **Teams** e **Calendar** (`CalendarSourceState` / token OAuth);
     - **API key di Gemini**;
     - preferenze (`sidebar` o `floating`);
     - `CalendarEvent`, `TodoItem` e `ClipboardSnippet`.
2. **Backend / API (`server/`)**:
   - Inizializzazione automatica del database a partire dal file `.sql`.
   - Endpoint autenticazione:
     - registrazione/login con **username + password** (hashing sicuro, es. `crypto.scrypt` + salt);
     - flusso di login con **Google** verificabile localmente nei test senza segreti hardcodati nel repository;
     - protezione endpoint con token di sessione (rifiuto `401` per richieste non autenticate).
   - Endpoint autenticati di lettura/scrittura e sincronizzazione per preferenze (`sidebar`/`floating`), API key di Gemini, token Teams/Calendar, eventi (`CalendarEvent`), to-do (`TodoItem`) e appunti (`ClipboardSnippet`).
3. **Integrazione client (Webapp + PWA + Estensione)**:
   - UI/flusso di login (username+password e Google) e sincronizzazione verso il backend/API, mantenendo pienamente funzionanti i build estensione (`dist-chrome/`, `dist-firefox/`) e la modalità offline/locale.
4. **Test & Checkpoint finale**:
   - Aggiungere test di integrazione in `tests/verification.ts` per: inizializzazione DB dal file `.sql`, login username+password e Google, accesso autenticato vs non autenticato (`401`), e sincronizzazione di preferenze/token/API key/dati tra due sessioni/client distinti.
   - Eseguire `npm test` e `npm run build` verificando `dist/`, `dist-chrome/` e `dist-firefox/`.
   - *(Opzionale)* Valutare se completare o rimuovere la cartella parziale `tests/e2e/` creata durante lo scaffolding E2E.

---

## 3. Prompt pronto per riprendere quando si rigenera la quota

Puoi copiare e incollare questo prompt (con `[skip-interview]` per partire subito):

```text
[skip-interview] Continua il progetto UniHub in c:\Users\matti\Documents\test-unihub a partire da NEXT_STEPS.md.
Le feature R1 (Timer Pomodoro nell'header) e R2 (PWA + vista sidebar mobile) sono già completate e verificate (Tests 1-13).
Implementa ora esclusivamente la parte R3 mancante:
1. Un file .sql valido ed eseguibile per SQLite che definisca lo schema legato all'identificatore utente per login (username+password e Google), token/meccanismi Teams e Calendar, API key di Gemini, preferenze (sidebar o floating), CalendarEvent, TodoItem e ClipboardSnippet.
2. Backend/API in server/ con login username+password (password hashata, mai in chiaro), login Google verificabile localmente senza segreti hardcodati, ed endpoint autenticati per leggere/scrivere e sincronizzare preferenze, API key, token e dati.
3. Integrazione minima nel client (webapp/PWA ed estensione) mantenendo funzionanti dist-chrome e dist-firefox.
4. Test di integrazione in tests/verification.ts su DB .sql, auth, accesso protetto e sincronizzazione cross-client, verificando che npm test e npm run build passino con esito positivo (Checkpoint 3 finale).
```
