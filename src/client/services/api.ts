import type { ChatMessage, SystemStats, PCAction, PCActionResult, SearchResult, Email, CalendarEvent, NewsItem } from '@shared/types';

import { configStore } from '../stores';

const API_BASE = '/api';
const WS_BASE = '/ws';

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

function getHeaders(): HeadersInit {
  const headers: HeadersInit = {
    'Content-Type': 'application/json'
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }
  return response.json();
}

export const api = {
  // Chat
  async chat(messages: ChatMessage[]): Promise<string> {
    const config = configStore.getState();
    const response = await fetch(`${API_BASE}/chat`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ messages, model: config.model, economyMode: config.economyMode })
    });
    const data = await handleResponse<{ text: string }>(response);
    return data.text;
  },

  // System
  async getSystemStats(): Promise<SystemStats> {
    const response = await fetch(`${API_BASE}/system`, { headers: getHeaders() });
    return handleResponse<SystemStats>(response);
  },

  // PC Control
  async pcAction(action: PCAction): Promise<PCActionResult> {
    const response = await fetch(`${API_BASE}/pc`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(action)
    });
    return handleResponse<PCActionResult>(response);
  },

  // Emails
  async getEmails(account?: string): Promise<Email[]> {
    const params = account ? `?account=${encodeURIComponent(account)}` : '';
    const response = await fetch(`${API_BASE}/emails${params}`, { headers: getHeaders() });
    return handleResponse<Email[]>(response);
  },

  async refreshEmails(): Promise<Email[]> {
    const response = await fetch(`${API_BASE}/emails/refresh`, { method: 'POST', headers: getHeaders() });
    return handleResponse<Email[]>(response);
  },

  // Calendar
  async getCalendarEvents(): Promise<CalendarEvent[]> {
    const response = await fetch(`${API_BASE}/calendar`, { headers: getHeaders() });
    return handleResponse<CalendarEvent[]>(response);
  },

  async createCalendarEvent(event: Omit<CalendarEvent, 'id'>): Promise<CalendarEvent> {
    const response = await fetch(`${API_BASE}/calendar`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(event)
    });
    return handleResponse<CalendarEvent>(response);
  },

  // News
  async getNews(): Promise<NewsItem[]> {
    const response = await fetch(`${API_BASE}/news`, { headers: getHeaders() });
    return handleResponse<NewsItem[]>(response);
  },

  async refreshNews(): Promise<NewsItem[]> {
    const response = await fetch(`${API_BASE}/news/refresh`, { method: 'POST', headers: getHeaders() });
    return handleResponse<NewsItem[]>(response);
  },

  // Search
  async search(query: string): Promise<SearchResult[]> {
    const response = await fetch(`${API_BASE}/search?q=${encodeURIComponent(query)}`, { headers: getHeaders() });
    return handleResponse<SearchResult[]>(response);
  },

  // Config
  async saveConfig(config: Partial<typeof configStore.getState>): Promise<void> {
    const response = await fetch(`${API_BASE}/config`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(config)
    });
    await handleResponse(response);
  },

  // Auth
  async login(password: string): Promise<{ token: string }> {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    return handleResponse<{ token: string }>(response);
  },

  // WebSocket
  createWebSocket(): WebSocket {
    const ws = new WebSocket(`${WS_BASE}?token=${authToken}`);
    return ws;
  }
};

// WebSocket message types
export interface WSMessage {
  type: 'system' | 'email' | 'calendar' | 'news' | 'notification' | 'transcript' | 'orbState';
  payload: unknown;
}

export function onWSMessage(ws: WebSocket, handler: (msg: WSMessage) => void) {
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data) as WSMessage;
      handler(msg);
    } catch (e) {
      console.warn('[WS] Failed to parse message:', e);
    }
  };
}