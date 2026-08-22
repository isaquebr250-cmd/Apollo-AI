import type { OrbState } from '@shared/types';

import { api, onWSMessage, type WSMessage } from '../services/api';
import { uiStore, configStore, transcriptStore, brainStore } from '../stores';

type WSHandler = (msg: WSMessage) => void;

export function useWebSocket() {
  let ws: WebSocket | null = null;
  let connected = false;
  let reconnectTimeout: NodeJS.Timeout | null = null;
  let reconnectAttempts = 0;
  const handlers = new Set<WSHandler>();

  function connect() {
    const token = configStore.getState().anthropicKey;
    const newWs = api.createWebSocket();
    
    newWs.onopen = () => {
      connected = true;
      reconnectAttempts = 0;
      console.log('[WS] Connected');
    };

    newWs.onclose = () => {
      connected = false;
      ws = null;
      console.log('[WS] Disconnected');
      
      const delay = Math.min(1000 * 2 ** reconnectAttempts, 30000);
      reconnectAttempts++;
      reconnectTimeout = setTimeout(connect, delay);
    };

    newWs.onerror = (err) => {
      console.error('[WS] Error:', err);
    };

    onWSMessage(newWs, (msg) => {
      handlers.forEach(h => h(msg));
      handleWSMessage(msg);
    });

    ws = newWs;
  }

  const handleWSMessage = (msg: WSMessage) => {
    switch (msg.type) {
      case 'orbState':
        uiStore.setState({ orbState: msg.payload as OrbState });
        break;
    }
  };

  const subscribe = (handler: WSHandler) => {
    handlers.add(handler);
    return () => handlers.delete(handler);
  };

  const send = (msg: WSMessage) => {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  };

  // Auto-connect
  connect();

  return {
    get connected() { return connected; },
    send,
    subscribe,
    destroy: () => {
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      ws?.close();
    }
  };
}

export function useSpeech() {
  let recognition: any = null;
  let voices: SpeechSynthesisVoice[] = [];
  let selectedVoice: SpeechSynthesisVoice | null = null;
  let listening = false;
  let speaking = false;
  let shouldListen = false;

  // Initialize recognition
  if (typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    recognition = new SR();
    recognition.lang = 'pt-BR';
    recognition.continuous = true;
    recognition.interimResults = false;
  }

  // Load voices
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const loadVoices = () => {
      voices = window.speechSynthesis.getVoices();
      const ptMale = voices.find(v => 
        /pt(-|_)?br/i.test(v.lang) && 
        /male|masculin|daniel|david|diego|felipe|yuri|joa|fabio|ricardo|paulo|lucas|bruno|gabriel/i.test(v.name) &&
        !/female|feminin/i.test(v.name)
      );
      if (ptMale) selectedVoice = ptMale;
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  const startListening = () => {
    if (recognition && !listening) {
      shouldListen = true;
      recognition.onstart = () => { listening = true; uiStore.setState({ orbState: 'listening' }); };
      // Chrome encerra sessões contínuas periodicamente; religa sozinho
      recognition.onend = () => {
        listening = false;
        uiStore.setState({ orbState: 'idle' });
        if (shouldListen && !speaking) {
          setTimeout(() => { try { recognition?.start(); } catch { /* já iniciado */ } }, 300);
        }
      };
      recognition.onerror = (e: any) => { console.error('[STT] Error:', e.error); listening = false; };
      recognition.onresult = (e: any) => {
        const text = e.results[e.results.length - 1][0].transcript;
        handleHeardSpeech(text);
      };
      recognition.start();
    }
  };

  const stopListening = () => {
    shouldListen = false;
    recognition?.stop();
    listening = false;
  };

  const handleHeardSpeech = (text: string) => {
    const clean = text.toLowerCase().trim();
    const wakeWords = ['apollo', 'sexta feira', 'sexta-feira'];
    const wake = wakeWords.find(w => clean.includes(w));
    
    if (!uiStore.getState().isActivated) {
      if (wake) {
        uiStore.setState({ isActivated: true });
        const rest = clean.split(wake).pop()?.trim();
        if (rest && rest.length > 2) {
          processCommand(rest);
        } else {
          uiStore.setState({ orbState: 'listening' });
        }
      }
    } else {
      processCommand(text);
    }
  };

  const processCommand = async (text: string) => {
    uiStore.setState({ isBusy: true, orbState: 'thinking', isActivated: false });
    transcriptStore.setState(s => [...s, { who: 'user', text, timestamp: Date.now() }]);
    
    try {
      const transcript = transcriptStore.getState().slice(-10);
      const messages: any[] = [
        { role: 'system', content: buildSystemPrompt() },
        ...transcript.map(t => ({ 
          role: (t.who === 'user' ? 'user' : 'assistant') as 'user' | 'assistant', 
          content: t.text 
        }))
      ];
      
      const reply = await api.chat(messages);
      transcriptStore.setState(s => [...s, { who: 'assistant', text: reply, timestamp: Date.now() }]);
      speak(reply);
    } catch (e) {
      console.error('[CMD] Error:', e);
    } finally {
      uiStore.setState({ isBusy: false, orbState: 'idle' });
    }
  };

  const speak = (text: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    
    const prefs = configStore.getState().voice;
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'pt-BR';
    if (selectedVoice) utt.voice = selectedVoice;
    utt.rate = prefs.rate;
    utt.pitch = prefs.pitch;
    
    utt.onstart = () => { speaking = true; uiStore.setState({ orbState: 'speaking' }); };
    utt.onend = () => { speaking = false; uiStore.setState({ orbState: 'idle' }); };
    utt.onerror = () => { speaking = false; uiStore.setState({ orbState: 'idle' }); };
    
    window.speechSynthesis.speak(utt);
  };

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel();
    speaking = false;
    uiStore.setState({ orbState: 'idle' });
  };

  function buildSystemPrompt(): string {
    const notes = brainStore.getState().notes;
    const byArea: Record<string, typeof notes> = {};
    notes.forEach(n => { if (!byArea[n.area]) byArea[n.area] = []; byArea[n.area].push(n); });
    
    let brainText = '';
    Object.entries(byArea).forEach(([area, notes]) => {
      brainText += `\n## ${area}\n`;
      notes.forEach(n => { brainText += `- ${n.title}: ${n.body}\n`; });
    });

    return [
      `Você é A.P.O.L.L.O., assistente pessoal de Tony Stark. Personalidade: britânico, seco, elegante, levemente sarcástico e extremamente leal.`,
      `Você se dirige ao usuário sempre como "senhor", com cortesia seca e elegante.`,
      `Responda SEMPRE em português do Brasil, em texto para voz: no máximo 2-4 frases curtas, sem emojis, sem markdown, sem listas. Seja direto e preciso.`,
      `SECOND BRAIN do usuário: ${brainText}`,
      `PROTOCOLO DE MEMÓRIA: se o usuário revelar algo novo e duradouro, termine com [[SAVE:area|titulo|texto]]`
    ].join('\n');
  }

  return {
    get listening() { return listening; },
    get speaking() { return speaking; },
    get voices() { return voices; },
    get selectedVoice() { return selectedVoice; },
    setSelectedVoice(v: SpeechSynthesisVoice | null) { selectedVoice = v; },
    startListening,
    stopListening,
    speak,
    stopSpeaking
  };
}