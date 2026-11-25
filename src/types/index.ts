export type EventCategory = 'prova_itinere' | 'esame' | 'lezione' | 'scadenza_admin' | 'ricevimento' | 'altro';
export type EventSource = 'unihub' | 'google' | 'teams_ics' | 'ai_scan';
export type CalendarViewMode = 'list' | '3days' | '30days';
export type CalendarSectionKey = 'oggi' | 'domani' | 'entro_7gg' | 'questo_mese';

export interface CalendarEvent {
  id: string;
  title: string;
  course?: string;
  start: string; // ISO string
  end: string;   // ISO string
  location?: string;
  category: EventCategory;
  source: EventSource;
  description?: string;
  syncToGoogle?: boolean;
}

export type PortalType = 'Moodle' | 'Teams' | 'Alice' | 'Valutami' | 'Email' | 'Classroom';

export interface UnifiedNotification {
  id: string;
  portal: PortalType;
  title: string;
  excerpt: string;
  timestamp: string; // ISO string
  isRead: boolean;
  course?: string;
  suggestedAction?: {
    type: 'create_todo' | 'add_event' | 'copy_clipboard';
    label: string;
    payload?: any;
  };
}

export type PriorityLevel = 'alta' | 'media' | 'bassa';

export interface TodoItem {
  id: string;
  text: string;
  course?: string;
  dueDate?: string; // ISO string
  priority: PriorityLevel;
  completed: boolean;
  createdAt: string;
}

export interface ClipboardSnippet {
  id: string;
  label: string;
  text: string;
  category?: string;
  createdAt: string;
}

export interface IcsFeedConfig {
  id: string;
  name: string;
  url: string;
  lastUpdated?: string;
  eventCount: number;
}

export interface CalendarSourceState {
  googleConnected: boolean;
  googleAccountEmail?: string;
  icsFeeds: IcsFeedConfig[];
  unipiAgendaMockConnected: boolean;
}

export interface AiScanResult {
  detectedEvents: Omit<CalendarEvent, 'id' | 'source'>[];
  summary: string;
  confidence: number;
  engineUsed: 'gemini' | 'heuristic_parser';
}

