# Apollo AI / A.P.O.L.L.O. v6.0

Personal AI Assistant with Iron Man HUD interface. Built with zero-dependency Node.js backend and modular TypeScript frontend.

## Features

- **Holographic HUD Interface** — Iron Man style UI with arc reactor orb, real-time system telemetry, scanlines, corner brackets
- **Voice Interaction** — Wake word ("Apollo" / "Sexta-feira") + STT/TTS via Web Speech API
- **Second Brain** — Knowledge graph with areas (Metas, Trabalho, Projetos, Finanças, Aprendizado, Saúde, Relações), auto-save via `[[SAVE:area|titulo|texto]]` protocol
- **System Control** — Real-time CPU/RAM/GPU/Disk metrics via PowerShell, PC control (apps, volume, brightness, screenshots, files, processes)
- **Email Integration** — IMAP Gmail (read-only, BODY.PEEK) with triage via Anthropic
- **Calendar** — Google Calendar iCal proxy, events, holidays, countdown
- **News Radar** — Google News RSS by subject
- **Morning Digest** — Daily summary (agenda + emails + news)
- **Tasks/Finance/Studies** — Local tracking with voice commands
- **Agents Panel** — Autonomous process constellation (UI ready, scheduler pending)
- **Telegram Bot** — Remote control via Telegram (token + chat ID)
- **WebSocket** — Real-time push for metrics, notifications, emails
- **Service Worker** — Offline support, caching
- **Docker** — Production-ready multi-stage build

## Quick Start

### Development

```bash
# Install dependencies
npm install

# Copy env and configure
cp .env.example .env
# Edit .env with your ANTHROPIC_API_KEY and API_TOKEN

# Start dev servers (backend + frontend)
npm run dev
```

Opens:
- Frontend (Vite): http://localhost:5173 (proxies to backend)
- Backend API: http://127.0.0.1:4242
- WebSocket: ws://127.0.0.1:4242/ws?token=YOUR_API_TOKEN

### Production (Docker)

```bash
# Build and run
npm run docker:build
npm run docker:up

# Or with docker-compose
docker-compose up -d
```

### Legacy (Windows)

```cmd
iniciar.bat
```

### Legacy (WSL/Linux)

```bash
./abrir_apollo.sh
```

## Configuration

### Environment Variables (`.env`)

```env
ANTHROPIC_API_KEY=sk-ant-your-key-here
PORT=4242
HOST=127.0.0.1
NODE_ENV=production
API_TOKEN=your-secure-random-token
```

### Frontend Settings (Settings Modal ⚙)

- **VOZ** — Voice selection, rate, pitch, sound effects
- **AGENDA** — Google Calendar iCal URLs (secret links)
- **CALENDÁRIO** — User name, state/city for holidays, custom holidays
- **E-MAILS** — Gmail app passwords (2FA required)
- **NOTÍCIAS** — Subjects, headline count
- **MOTOR** — Model tier (Haiku/Sonnet/Opus), Economy mode
- **AUTOMAÇÃO** — Time-based notification rules
- **TELEGRAM** — Bot token, chat ID (auto-detect)
- **DADOS** — Export/Import full backup JSON

## Architecture

```
apollo-ai/
├── server.ts              # Backend: HTTP + WebSocket, proxy, IMAP, PC control, chat
├── src/
│   ├── client/            # Frontend (Vite + TypeScript)
│   │   ├── main.ts        # Entry point
│   │   ├── components/    # UI components (Orb, Panels, Modals, HUD)
│   │   ├── hooks/         # useSpeech, useWebSocket, useSecondBrain
│   │   ├── services/      # api.ts, pc.ts
│   │   ├── stores/        # Reactive stores (config, ui, brain, data)
│   │   ├── styles/        # CSS modules (tokens, base, components, panels, hud, animations)
│   │   └── utils/         # sw.ts (service worker)
│   └── shared/
│       └── types.ts       # Shared TypeScript interfaces
├── public/
│   └── sw.js              # Service Worker
├── package.json
├── tsconfig.json
├── vite.config.ts
├── eslint.config.js
├── .prettierrc
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

## API Endpoints

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/health` | Health check | No |
| GET | `/api/proxy?url=` | Proxy Calendar/News | Yes |
| POST | `/api/emails` | Fetch emails (IMAP) | Yes |
| GET | `/api/system` | System stats | Yes |
| POST | `/api/pc` | PC control actions | Yes |
| GET | `/api/search?q=` | Web search (Wiki/News) | Yes |
| GET | `/api/fetch?url=` | Fetch page text | Yes |
| POST | `/api/chat` | Anthropic chat | Yes |
| GET | `/api/config` | Get config | Yes |
| PATCH | `/api/config` | Update config | Yes |
| WS | `/ws?token=` | Real-time events | Yes |

### PC Actions (`POST /api/pc`)

```json
{ "action": "open", "payload": { "app": "notepad.exe" } }
{ "action": "exec", "payload": { "cmd": "dir" } }
{ "action": "volume", "payload": { "dir": "up|down|mute|max" } }
{ "action": "brightness", "payload": { "level": 50 } }
{ "action": "screenshot", "payload": {} }
{ "action": "file", "payload": { "type": "write|mkdir", "name": "file.txt", "content": "..." } }
{ "action": "close", "payload": { "name": "notepad.exe" } }
{ "action": "ps", "payload": { "cmd": "Get-Process" } }
{ "action": "wifi", "payload": { "on": true } }
{ "action": "frozen", "payload": {} }
{ "action": "list", "payload": { "dir": "C:\\Users\\..." } }
{ "action": "find", "payload": { "name": "foo", "dir": "..." } }
{ "action": "dupes", "payload": { "dir": "..." } }
{ "action": "organize", "payload": { "dir": "..." } }
{ "action": "backup", "payload": { "dir": "..." } }
{ "action": "pdf", "payload": { "title": "Title", "text": "Content" } }
```

## Voice Commands

| Command | Action |
|---------|--------|
| "Apollo, como está o sistema?" | System stats |
| "Apollo, próximo compromisso" | Next calendar event |
| "Apollo, ver e-mails" | Fetch & triage emails |
| "Apollo, notícias do dia" | News headlines |
| "Apollo, bom dia" | Morning digest |
| "Apollo, me lembra de X às HH:MM" | Create task |
| "Apollo, gastei 40 reais no mercado" | Log expense |
| "Apollo, estudei 30 minutos de python" | Log study session |
| "Apollo, abre o notepad" | Open app |
| "Apollo, captura a tela" | Screenshot |
| "Apollo, volume máximo" | Volume control |

## Second Brain Protocol

When the assistant learns something new about you, it appends:

```
[[SAVE:area|titulo|texto]]
```

Example: `[[SAVE:metas|Meta 2025|Completar certificação AWS até junho]]`

Areas: `metas`, `trabalho`, `projetos`, `financas`, `aprendizado`, `saude`, `relacoes`, `meta`

## Development

```bash
# Lint
npm run lint
npm run lint:fix

# Format
npm run format

# Type check
npm run build

# Tests
npm run test
npm run test:watch
```

## License

MIT — Personal project for portfolio.