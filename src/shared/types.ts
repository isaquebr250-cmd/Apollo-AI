export interface Note {
  id: string;
  area: AreaKey;
  title: string;
  body: string;
  createdAt: number;
  updatedAt: number;
}

export type AreaKey =
  | 'metas'
  | 'trabalho'
  | 'projetos'
  | 'financas'
  | 'aprendizado'
  | 'saude'
  | 'relacoes'
  | 'meta';

export interface AreaConfig {
  label: string;
  color: string;
}

export const AREAS: Record<AreaKey, AreaConfig> = {
  metas: { label: 'Metas', color: '#fbbf24' },
  trabalho: { label: 'Carreira', color: '#ff5547' },
  projetos: { label: 'Projetos', color: '#c2e9ff' },
  financas: { label: 'Finanças', color: '#f7931a' },
  aprendizado: { label: 'Aprendizado', color: '#2dd4ff' },
  saude: { label: 'Saúde', color: '#10b981' },
  relacoes: { label: 'Relações', color: '#ec4899' },
  meta: { label: 'Geral', color: '#8a90a6' }
};

export interface Relation {
  source: string;
  target: string;
}

export interface Email {
  id: string;
  account: string;
  from: string;
  subject: string;
  date: string;
  snippet: string;
  read: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  location?: string;
  description?: string;
  calendarId: string;
}

export interface NewsItem {
  source: string;
  title: string;
  summary: string;
  link: string;
  date: string;
}

export interface SystemStats {
  cpu: number;
  ramTotal: number;
  ramFree: number;
  ramUsed: number;
  gpuName: string;
  gpuRam: number;
  gpuDrv: string;
  disks: Array<{ drive: string; total: number; free: number }>;
  host: string;
  up: number;
  ok: boolean;
  ts: number;
}

export interface PCAction {
  action: string;
  payload: Record<string, unknown>;
}

export interface PCActionResult {
  ok: boolean;
  erro?: string;
  [key: string]: unknown;
}

export interface SearchResult {
  source: 'wiki' | 'news';
  title: string;
  summary: string;
  link: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface VoicePrefs {
  voiceURI: string | null;
  rate: number;
  pitch: number;
}

export interface CalendarConfig {
  icalUrl: string;
  name: string;
  color: string;
  enabled: boolean;
}

export interface EmailAccount {
  host: string;
  user: string;
  appPassword: string;
  enabled: boolean;
}

export interface NewsConfig {
  subjects: string[];
  count: number;
}

export interface AutomationRule {
  id: string;
  time: string;
  message: string;
  enabled: boolean;
}

export interface TelegramConfig {
  token: string;
  chatId: string;
  enabled: boolean;
}

export interface AppConfig {
  anthropicKey: string;
  model: string;
  voice: VoicePrefs;
  calendars: CalendarConfig[];
  emails: EmailAccount[];
  news: NewsConfig;
  rules: AutomationRule[];
  telegram: TelegramConfig;
  economyMode: boolean;
  soundEnabled: boolean;
  calSoundEnabled: boolean;
  calVoiceEnabled: boolean;
  calUserName: string;
  calState: string;
  calCity: string;
  customHolidays: Array<{ date: string; name: string }>;
}

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type TabId =
  | 'assistente'
  | 'agenda'
  | 'calendario'
  | 'emails'
  | 'noticias'
  | 'digest'
  | 'tarefas'
  | 'financas'
  | 'estudos'
  | 'agentes';

export interface ToastMessage {
  type: 'error' | 'info' | 'success';
  message: string;
  duration?: number;
}