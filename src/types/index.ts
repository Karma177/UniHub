export type EventCategory = 'prova_itinere' | 'esame' | 'lezione' | 'scadenza_admin' | 'ricevimento' | 'altro';
export type EventSource = 'unihub' | 'google' | 'teams_ics' | 'ai_scan';
export type CalendarViewMode = '1day' | '3days' | 'list';

export interface CalendarEvent {
  id: string;
  title: string;
  course?: string;
  start?: string | null; // ISO string or null if date is not specified
  end?: string | null;   // ISO string or null
  location?: string;
  category: EventCategory;
  source: EventSource;
  description?: string;
  syncToGoogle?: boolean;
  googleEventId?: string;
  recurrenceGroupId?: string;
}

export type PortalType = 'Moodle' | 'Teams' | 'Google' | 'Alice' | 'Valutami' | 'Email' | 'Classroom';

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
  googleAccessToken?: string;
  icsFeeds: IcsFeedConfig[];
  unipiAgendaMockConnected: boolean;
}

export interface AiDetectedRecurrence {
  frequency: 'once' | 'daily' | 'weekly' | 'monthly' | 'custom';
  weekdays?: number[]; // 0 = Dom, 1 = Lun, ..., 6 = Sab
  untilDate?: string;  // YYYY-MM-DD (inclusivo)
}

export type AiDetectedEvent = Omit<CalendarEvent, 'id' | 'source'> & {
  recurrence?: AiDetectedRecurrence;
};

export interface AiScanResult {
  detectedEvents: AiDetectedEvent[];
  summary: string;
  confidence: number;
  engineUsed: 'gemini' | 'heuristic_parser';
}

export interface UserProfile {
  id: string;
  username: string | null;
  email: string | null;
  createdAt: string;
}

export interface UserPreferences {
  layoutMode: 'sidebar' | 'floating' | 'popup';
  geminiApiKey?: string | null;
}

export interface AuthSession {
  token: string;
  user: UserProfile;
  preferences?: UserPreferences;
  authTokens?: any;
}

