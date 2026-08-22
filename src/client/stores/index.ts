import type { AppConfig, TabId, OrbState, ToastMessage, VoicePrefs, Note, Relation, Email, CalendarEvent, NewsItem, SystemStats, SearchResult } from '@shared/types';

import { createStore } from './store-utils';

// Config store
export const configStore = createStore<AppConfig>('config', {
  anthropicKey: '',
  model: 'claude-sonnet-5',
  voice: { voiceURI: null, rate: 0.92, pitch: 0.62 },
  calendars: [],
  emails: [],
  news: { subjects: [], count: 5 },
  rules: [],
  telegram: { token: '', chatId: '', enabled: false },
  economyMode: false,
  soundEnabled: true,
  calSoundEnabled: true,
  calVoiceEnabled: true,
  calUserName: 'Senhor',
  calState: '',
  calCity: '',
  customHolidays: []
});

// UI store
export const uiStore = createStore<{
  activeTab: TabId;
  orbState: OrbState;
  isActivated: boolean;
  isBusy: boolean;
  toasts: ToastMessage[];
  modals: { settings: boolean; noteEditor: boolean; hudConfig: boolean };
  sidebarOpen: boolean;
}>('ui', {
  activeTab: 'assistente',
  orbState: 'idle',
  isActivated: false,
  isBusy: false,
  toasts: [],
  modals: { settings: false, noteEditor: false, hudConfig: false },
  sidebarOpen: false
});

// Second Brain store
export const brainStore = createStore<{
  notes: Note[];
  relations: Relation[];
  selectedNodeId: string | null;
  flashNodeId: string | null;
}>('brain', {
  notes: [],
  relations: [],
  selectedNodeId: null,
  flashNodeId: null
});

// Data stores
export const emailsStore = createStore<Email[]>('emails', []);
export const calendarStore = createStore<CalendarEvent[]>('calendar', []);
export const newsStore = createStore<NewsItem[]>('news', []);
export const systemStore = createStore<SystemStats | null>('system', null);
export const searchStore = createStore<SearchResult[]>('search', []);
export const transcriptStore = createStore<Array<{ who: string; text: string; timestamp: number }>>('transcript', []);

export function initStores() {
  // Load from localStorage on init
  configStore.load();
  uiStore.load();
  brainStore.load();
  emailsStore.load();
  calendarStore.load();
  newsStore.load();
  transcriptStore.load();
  
  // Migrate legacy localStorage keys
  migrateLegacyStorage();
}

function migrateLegacyStorage() {
  // Bulk-copy every legacy jarvis_* key to apollo_* (one-time)
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('jarvis_')) {
        const nk = `apollo_${k.slice(7)}`;
        if (!localStorage.getItem(nk)) localStorage.setItem(nk, localStorage.getItem(k)!);
      }
    }
  } catch {}

  // Migrate legacy jarvis_notes
  try {
    const legacyNotes = localStorage.getItem('jarvis_notes');
    if (legacyNotes) {
      const parsed = JSON.parse(legacyNotes);
      if (Array.isArray(parsed) && parsed.length) {
        brainStore.setState({ notes: parsed });
        brainStore.persist();
      }
    }
  } catch {}

  // Migrate legacy jarvis_voice_prefs
  try {
    const legacyVoice = localStorage.getItem('jarvis_voice_prefs');
    if (legacyVoice) {
      const parsed = JSON.parse(legacyVoice);
      configStore.setState(s => ({ ...s, voice: parsed }));
      configStore.persist();
    }
  } catch {}
}