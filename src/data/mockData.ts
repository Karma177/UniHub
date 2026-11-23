import { CalendarEvent, UnifiedNotification, TodoItem, ClipboardSnippet } from '../types/index.js';

// Realistic sample calendar events
export const INITIAL_CALENDAR_EVENTS: CalendarEvent[] = [
  {
    id: 'evt-1',
    title: 'Lezione Basi di Dati: Indici B-Tree & Ottimizzatore',
    course: 'Basi di Dati e Sistemi Informativi',
    start: new Date(Date.now() + 2 * 3600 * 1000).toISOString(), // Today in 2 hours
    end: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
    location: 'Aula C2 — Polo Fibonacci',
    category: 'lezione',
    source: 'unihub',
    description: 'Portare notebook per laboratorio query explain plan.'
  },
  {
    id: 'evt-2',
    title: 'Basi di Dati — Esercitazione Query SQL Avanzate',
    course: 'Basi di Dati e Sistemi Informativi',
    start: new Date(Date.now() + 26 * 3600 * 1000).toISOString(), // Tomorrow morning
    end: new Date(Date.now() + 28 * 3600 * 1000).toISOString(),
    location: 'Microsoft Teams (Canale Generale)',
    category: 'lezione',
    source: 'teams_ics',
    description: 'Esercitazione sincrona su Teams con il docente.'
  },
  {
    id: 'evt-3',
    title: 'Prova in Itinere (Compitino) — Algoritmi',
    course: 'Algoritmi e Strutture Dati',
    start: new Date(Date.now() + 72 * 3600 * 1000).toISOString(), // In 3 days
    end: new Date(Date.now() + 75 * 3600 * 1000).toISOString(),
    location: 'Aula Magna — Polo Fibonacci',
    category: 'prova_itinere',
    source: 'ai_scan',
    description: 'Prova scritta intermedia. Copre grafi, visite BFS/DFS e programmazione dinamica.'
  },
  {
    id: 'evt-4',
    title: 'Scadenza Pagamento Seconda Rata Tasse',
    course: 'Segreteria Studenti',
    start: new Date(Date.now() + 120 * 3600 * 1000).toISOString(), // In 5 days
    end: new Date(Date.now() + 120 * 3600 * 1000).toISOString(),
    location: 'Portale Alice / PagoPA',
    category: 'scadenza_admin',
    source: 'unihub',
    description: 'Pagamento tramite PagoPA su portale Alice per mantenere regolarità iscrizione.'
  },
  {
    id: 'evt-5',
    title: 'Ricevimento Studenti Prof. Crescenzi',
    course: 'Algoritmi e Strutture Dati',
    start: new Date(Date.now() + 144 * 3600 * 1000).toISOString(),
    end: new Date(Date.now() + 146 * 3600 * 1000).toISOString(),
    location: 'Studio 340 — Dipartimento di Informatica',
    category: 'ricevimento',
    source: 'unihub',
    description: 'Chiarimenti su grafi bipartiti e flusso massimo.'
  }
];

export const INITIAL_NOTIFICATIONS: UnifiedNotification[] = [
  {
    id: 'notif-1',
    portal: 'Moodle',
    title: 'Basi di Dati: Avviso Seconda Prova in Itinere',
    excerpt: 'È stata confermata la seconda prova intermedia per il 15 Dicembre alle 14:00 in Aula C2. Iscrizioni aperte su Moodle fino al 10 Dicembre.',
    timestamp: new Date(Date.now() - 25 * 60 * 1000).toISOString(), // 25 mins ago
    isRead: false,
    course: 'Basi di Dati',
    suggestedAction: {
      type: 'add_event',
      label: 'Aggiungi a Calendario',
      payload: {
        title: 'Seconda Prova in Itinere — Basi di Dati',
        course: 'Basi di Dati e Sistemi Informativi',
        start: '2026-12-15T14:00:00Z',
        end: '2026-12-15T16:30:00Z',
        location: 'Aula C2 — Polo Fibonacci',
        category: 'prova_itinere'
      }
    }
  },
  {
    id: 'notif-2',
    portal: 'Teams',
    title: 'Canale Generale Reti Logiche: Materiale VHDL',
    excerpt: 'Il docente ha caricato nella scheda File i testbench per la sintesi su FPGA dell\'architettura a 16 bit.',
    timestamp: new Date(Date.now() - 3 * 3600 * 1000).toISOString(), // 3 hours ago
    isRead: false,
    course: 'Reti Logiche',
    suggestedAction: {
      type: 'create_todo',
      label: 'Crea To-Do',
      payload: {
        text: 'Scaricare testbench VHDL da Teams e provare sintesi',
        course: 'Reti Logiche'
      }
    }
  },
  {
    id: 'notif-5',
    portal: 'Email',
    title: 'Prof. Rossi: Ricevimento straordinario giovedì',
    excerpt: 'Comunico che giovedì il ricevimento si terrà online via Teams anziché in presenza dalle ore 10:30.',
    timestamp: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
    isRead: true,
    course: 'Analisi Matematica I'
  }
];

export const INITIAL_TODOS: TodoItem[] = [
  {
    id: 'todo-1',
    text: 'Completare schema Concettuale ER per il progetto di Basi di Dati',
    course: 'Basi di Dati',
    dueDate: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
    priority: 'alta',
    completed: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'todo-2',
    text: 'Pagare seconda rata PagoPA prima della chiusura finestra Alice',
    course: 'Segreteria',
    dueDate: new Date(Date.now() + 120 * 3600 * 1000).toISOString(),
    priority: 'alta',
    completed: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'todo-3',
    text: 'Rivedere dimostrazione dell\'algoritmo di Dijkstra con heap binari',
    course: 'Algoritmi',
    dueDate: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
    priority: 'media',
    completed: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 'todo-4',
    text: 'Compilare questionario Valutami per sbloccare iscrizione appello',
    course: 'Valutami',
    dueDate: new Date(Date.now() + 180 * 3600 * 1000).toISOString(),
    priority: 'bassa',
    completed: true,
    createdAt: new Date().toISOString()
  }
];

export const INITIAL_CLIPBOARD: ClipboardSnippet[] = [
  {
    id: 'clip-1',
    label: 'Email Richiesta Ricevimento Docente',
    text: 'Gentile Professore,\nle scrivo per chiederle cortesemente la disponibilità a svolgere un breve colloquio di ricevimento, in presenza o su Teams, per un chiarimento relativo agli argomenti trattati a lezione.\nResto a sua completa disposizione per giorno e orario.\nRingraziandola cordialmente,\nNome Cognome (Matr. 123456)',
    category: 'Template Email',
    createdAt: new Date().toISOString()
  },
  {
    id: 'clip-2',
    label: 'Link Canale Teams Ufficiale Corso',
    text: 'https://teams.microsoft.com/l/team/19%3Abasi-di-dati-2026%40thread.tacv2/conversations',
    category: 'Link Utili',
    createdAt: new Date().toISOString()
  },
  {
    id: 'clip-3',
    label: 'Codice Iscrizione Moodle Ingegneria',
    text: 'BD-INF-2026-KEY',
    category: 'Codici Accesso',
    createdAt: new Date().toISOString()
  },
  {
    id: 'clip-4',
    label: 'Dati Matricola & Corso di Laurea',
    text: 'Matricola: 618942 · CdL: Ingegneria Informatica (WII-L) · Università di Pisa',
    category: 'Dati Personali',
    createdAt: new Date().toISOString()
  }
];

