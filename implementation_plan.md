# UniHub — Piano di Implementazione

UniHub è un prototipo di estensione browser minimalista progettata per studenti universitari (con particolare attenzione alla riduzione del carico cognitivo e della *time blindness* per studenti con ADHD). Riunisce in un'interfaccia pulita bianco e blu un calendario accademico unificato, un flusso notifiche multi-portale, una To-Do list, una Clipboard per messaggi rapidi e uno scanner AI capace di estrarre automaticamente prove in itinere e scadenze dalle pagine web aperte neeams il simulatore browser.

---

## Decisioni Confermate e Punti da Verificare

> [!IMPORTANT]
> Riepilogo delle scelte confermate nella fase iniziale e dei passaggi operativi previsti durante l'esecuzione.

- **Formato Prototipo Confermato**: Simulatore di browser desktop con schede universitarie navigabili e icona dell'estensione **UniHub** apribile direttamente dalla barra degli strumenti per testare la scansione AI in tempo reale.
- **Nome dell'Estensione Confermato**: **UniHub**.
- **Integrazioni Calendario Confermate**: Collegamento reale a **Google Calendar** (tramite accesso Google) unito all'importazione di feed **iCalendar (`.ics`)** per Microsoft Teams, più un pulsante dimostrativo dedicato all'**Agenda Didattica dell'Università di Pisa**.
- **Persistenza Dati Confermata**: Salvataggio locale automatico nel browser (`localStorage`) per scadenze, attività To-Do, appunti in Clipboard e URL feed `.ics`, senza registrazione obbligatoria.
- **Nota Operativa per Google Calendar**: Dopo l'approvazione di questo piano, avvieremo la configurazione guidata per abilitare i permessi di lettura e creazione eventi su Google Calendar (i token resteranno esclusivamente in memoria per la sessione attiva).

---

## 1. Panoramica e Concetto Principale

- **Cosa Fa**: Simula un browser moderno con portali universitari reali (e-learning/Moodle, Microsoft Teams, Alice, Valutami, Agenda Didattica UniPi e una scheda di testo libero personalizzabile). Premendo l'icona **UniHub** nella barra del browser (o il comando di scansione), l'estensione apre il proprio pannello e analizza il contenuto della pagina corrente tramite AI per proporre l'aggiunta immediata di prove in itinere, appelli o scadenze al calendario.
- **Target Principale**: Studenti universitari — in particolare matricole e studenti con ADHD o difficoltà esecutive — che devono tenere sotto controllo più portali accademici senza dispersione visiva.
- **Valore Chiave**: Riduce cinque piattaforme scollegate a **due sole schermate ordinate**, rendendo visibile lo scorrere del tempo tramite etichette relative chiare (*"Oggi · 14:30"*, *"Tra 3 giorni"*, *"Scadenza tra 5 ore"*) al posto di elenchi dispersivi.

---

## 2. Esperienza Utente e Design Visivo

### Flussi Utente Principali
1. **Navigazione nel Browser Simulato**: Lo studente seleziona una scheda nella parte superiore del simulatore (es. un avviso Moodle su una *prova in itinere*, una chat di *Microsoft Teams*, una scadenza tasse su *Alice*, o una pagina personalizzata modificabile a mano per testare qualsiasi testo).
2. **Attivazione dell'Estensione & Scansione AI**: Cliccando l'icona **UniHub** nella barra degli indirizzi del browser simulato, si apre il pannello dell'estensione (espandibile anche in vista estesa dentro il workspace). Un'azione immediata avvia la scansione AI della scheda attiva: se viene rilevato un evento universitario (es. data, ora, aula, corso, tipologia), appare una scheda di revisione rapida con aggiunta automatica in 1 clic al calendario UniHub (e opzionalmente a Google Calendar previa conferma).
3. **Schermata 1 — Oggi, Calendario e Notifiche**:
   - **Calendario Integrato**: Vista settimanale/agenda ordinata cronologicamente che fonde eventi locali/scansionati, eventi **Google Calendar**, lezioni da feed **`.ics` di Teams**, più un banner di gestione fonti con il pulsante mock per **Agenda Didattica UniPi** (chiaramente segnalato come connettore dimostrativo non attivo in attesa di API di Ateneo).
   - **Flusso Notifiche Unificato**: Feed cronologico ordinato di avvisi dai portali (Moodle, Teams, Alice, Valutami, Email) filtrabile per portale o stato non letto, con possibilità di trasformare un avviso in attività To-Do o salvarlo nella Clipboard.
4. **Schermata 2 — To-Do, Clipboard e Fonti**:
   - **To-Do List**: Elenco essenziale di attività con spunta immediata, corso di riferimento, scadenza temporale e priorità visiva testuale.
   - **Clipboard Universitaria**: Archivio rapido di messaggi testuali, link aule virtuali Teams, codici appello o risposte precompilate per docenti, con copia istantanea negli appunti di sistema e inserimento rapido.

### Identità Visiva e Tema
- **Direzione Estetica**: Utilitarismo accademico pulito e inclusivo, privo di rumore visivo, pensato per ridurre l'affaticamento cognitivo.
- **Palette Bianco e Blu (Regola 60-30-10)**:
  - *60% Sfondo Neutro*: Bianco puro (`#FFFFFF`) e superficie carta chiara (`#F8FAFC`) per il pannello estensione; grigio freddo leggero (`#F1F5F9`) per la cornice del browser simulato.
  - *30% Struttura*: Bordi sottili `1px` (`#E2E8F0`), superfici blu ghiaccio (`#EFF6FF`) per selezioni attive e separatori tipografici puliti.
  - *10% Accento Universitario*: Blu cobalto accademico (`#1D4ED8` / `#2563EB`) riservato alle azioni primarie, alla tab attiva e al pulsante di scansione AI; stati semantici discreti (verde `#15803D`, ambra `#B45309`, rosso `#B91C1C`) sempre accompagnati da etichetta testuale esplicita.
- **Tipografia e Disciplina Numerica**: `Plus Jakarta Sans` per titoli e navigazione, `DM Sans` per il corpo ad alta leggibilità e `JetBrains Mono` con `tabular-nums` per orari, date, countdown delle scadenze e codici appello.
- **Pulizia Componenti**: Nessuna pillola decorativa sui metadati (separatori testuali `·` o `/`), nessuna barra laterale spessa colorata sui box, nessun indicatore di stato decorativo pulsante, elevazione piatta a singolo livello con separatori sottili.

---

## 3. Decisioni di Prodotto e Compromessi

- **Simulatore Browser Integrato + Estensione Apribile**:
  - *Scelta*: Costruire un'unica applicazione desktop a 1440px divisa tra una finestra browser realistica (con schede UniPi realistiche e un'area testo editabile) e il pannello estensione UniHub ancorato a destra (con modalità compatta stile popup/side-panel ed espandibile).
  - *Perché*: Una vera estensione Chrome richiederebbe installazione manuale del pacchetto fuori dall'anteprima web; il simulatore rende immediatamente testabile il flusso "apro pagina universitaria → premo icona estensione → l'AI estrae l'evento" senza uscire dal browser.
- **Separazione tra Dati Locali e Sessione Google**:
  - *Scelta*: Tutti i dati creati dall'utente (eventi locali, notifiche, To-Do, Clipboard, link `.ics`) persistono in `localStorage`, mentre il token di accesso Google Calendar viene gestito unicamente in memoria RAM tramite Firebase Auth.
  - *Perché*: Garantisce utilizzo immediato senza registrazione, rispettando al contempo la sicurezza della sessione OAuth senza mai salvare credenziali nello storage persistente.
- **Connettore Mock Dedicato per Agenda Didattica UniPi**:
  - *Scelta*: Inserire il pulsante esplicito *"Collega Agenda Didattica (UniPi)"* nella sezione fonti calendario con feedback chiaro sul suo stato non funzionante / simulato.
  - *Perché*: Rispecchia fedelmente i rischi reali di integrazione descritti nel brief (assenza di API pubbliche aperte di Ateneo) distinguendolo nettamente dai connettori realmente operativi (Google Calendar e feed `.ics` Teams).

---

## 4. Architettura Tecnica e Strategia Dati

### Diagramma Architetturale
```
┌───────────────────────────────────────────────────────────────────────────┐
│                    BROWSER SIMULATO + ESTENSIONE UNIHUB                   │
│                                                                           │
│  ┌──────────────────────────────────┐   ┌──────────────────────────────┐  │
│  │ Finestra Browser (Schede UniPi)  │   │ Pannello Estensione UniHub   │  │
│  │ - Moodle (Prova in itinere)      │   │ - Header + Pulsante Scan AI  │  │
│  │ - Teams (Canale & Avvisi)        │──▶│ - Schermata 1: Calendario &  │  │
│  │ - Alice / Valutami (Tasse/Esami) │   │   Notifiche Unificate        │  │
│  │ - Pagina Custom (Testo Libero)   │   │ - Schermata 2: To-Do,        │  │
│  └──────────────────────────────────┘   │   Clipboard & Fonti          │  │
│                 │                       └──────────┬──────────┬────────┘  │
│                 │ testo pagina                     │          │           │
└─────────────────┼──────────────────────────────────┼──────────┼───────────┘
                  │                                  │          │
                  ▼                                  ▼          ▼
        ┌───────────────────┐             ┌────────────────┐  ┌──────────────┐
        │ Backend Express   │             │ Google APIs    │  │ localStorage │
        │ - POST /api/scan  │             │ (Client OAuth  │  │ - Eventi     │
        │   (Gemini SDK)    │             │  in memoria)   │  │ - To-Do      │
        │ - POST /api/ical  │             │ Calendar v3    │  │ - Clipboard  │
        │   (Parser .ics)   │             │ Read / Insert  │  │ - Feed URLs  │
        └───────────────────┘             └────────────────┘  └──────────────┘
```

### Modello Dati e Stato
- **Eventi Calendario (`CalendarEvent`)**: ID, titolo, corso, data/ora inizio e fine, aula/luogo, categoria (`lezione`, `prova_itinere`, `esame`, `scadenza_admin`), fonte (`unihub`, `google`, `teams_ics`, `ai_scan`).
- **Notifiche (`UnifiedNotification`)**: ID, portale (`Moodle`, `Teams`, `Alice`, `Valutami`, `Classroom`), titolo, estratto, timestamp, stato letto/non letto, eventuale azione suggerita.
- **Attività (`TodoItem`)**: ID, testo, corso, scadenza opzionale, completamento booleano.
- **Appunti (`ClipboardSnippet`)**: ID, etichetta, testo salvato, data creazione.
- **Fonti Calendario**: Stato connessione Google Calendar (utente + token in memoria), lista feed `.ics` Teams con ultimo aggiornamento, e stato dimostrativo per Agenda Didattica UniPi.

### Sicurezza e Confini Architetturali
- La chiave Gemini resta esclusivamente sul backend Express dietro `POST /api/scan-page`, che restituisce JSON strutturato validato tramite schema (`gemini-4-hydrogen`).
- Il proxy `POST /api/ical/fetch` verifica che l'URL fornito dal feed Teams `.ics` usi solo protocollo `https:` o `http:` verso host pubblici validi, bloccando indirizzi privati o locali, e limita dimensione e timeout della risposta prima di estrarre gli eventi `VEVENT`.
- Ogni scrittura verso Google Calendar richiede prima una finestra di conferma esplicita all'utente con riepilogo dettagliato di titolo, data e orario dell'evento.
