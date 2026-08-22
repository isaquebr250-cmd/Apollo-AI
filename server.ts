#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════════════
   ANTENA DO APOLLO — server.ts
   Node puro + TypeScript. Zero dependências externas pesadas.
   Escuta SOMENTE em 127.0.0.1 (ou 0.0.0.0 no Docker).
   · PROXY: Google Calendar (iCal) + Google News (RSS)
   · IMAP: Gmail (leitura apenas)
   · PC CONTROL: PowerShell para métricas e controle Windows
   · WEB SEARCH: Wikipedia + DuckDuckGo/Google News
   · WEBSOCKET: Real-time push para frontend
   · AUTH: Token simples via header Authorization
   ══════════════════════════════════════════════════════════════════ */

import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import tls from 'tls';
import { URL } from 'url';

import { Anthropic } from '@anthropic-ai/sdk';
import pino from 'pino';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = parseInt(process.env.PORT || '4242', 10);
const HOST = process.env.HOST || '127.0.0.1';
const API_TOKEN = process.env.API_TOKEN || '';
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || '';

const logger = pino({ level: process.env.NODE_ENV === 'production' ? 'info' : 'debug' });

const HTML_FILE = path.join(__dirname, '../dist/client/index.html');
const PUBLIC_DIR = path.join(__dirname, '../public');

const PROXY_ALLOWLIST = ['calendar.google.com', 'news.google.com'];
const IMAP_ALLOWLIST = ['imap.gmail.com'];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization'
};

interface AuthenticatedRequest extends http.IncomingMessage {
  user?: { token: string };
}

function send(res: http.ServerResponse, status: number, body: string | object, extraHeaders: Record<string, string> = {}) {
  res.writeHead(status, { ...CORS_HEADERS, ...extraHeaders });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function sendJSON(res: http.ServerResponse, status: number, obj: object) {
  send(res, status, obj, { 'content-type': 'application/json; charset=utf-8' });
}

function authenticate(req: http.IncomingMessage): boolean {
  if (!API_TOKEN) return true; // No token configured = open (dev mode)
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return false;
  return auth.slice(7) === API_TOKEN;
}

function authMiddleware(req: http.IncomingMessage, res: http.ServerResponse): boolean {
  if (!authenticate(req)) {
    sendJSON(res, 401, { error: 'Unauthorized' });
    return false;
  }
  return true;
}

/* ---------- PROXY (agenda + notícias) ---------- */
function fetchWithRedirects(targetUrl: string, redirectsLeft: number): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    let parsed: URL;
    try { parsed = new URL(targetUrl); } catch (e) { return reject(new Error('URL inválida')); }

    const req = https.request({
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept': '*/*'
      },
      timeout: 12000
    }, (resp) => {
      if ([301, 302, 303, 307, 308].includes(resp.statusCode || 0) && resp.headers.location && redirectsLeft > 0) {
        resp.resume();
        const nextUrl = new URL(resp.headers.location, targetUrl).toString();
        return fetchWithRedirects(nextUrl, redirectsLeft - 1).then(resolve).catch(reject);
      }
      const chunks: Buffer[] = [];
      resp.on('data', d => chunks.push(d));
      resp.on('end', () => resolve({ status: resp.statusCode || 200, body: Buffer.concat(chunks).toString('utf-8') }));
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    req.on('error', reject);
    req.end();
  });
}

function handleProxy(req: http.IncomingMessage, res: http.ServerResponse, parsedUrl: URL) {
  const target = parsedUrl.searchParams.get('url');
  if (!target) return sendJSON(res, 400, { erro: 'Parâmetro url ausente.' });

  let targetHost: string;
  try { targetHost = new URL(target).hostname; } catch (e) { return sendJSON(res, 400, { erro: 'URL inválida.' }); }

  if (!PROXY_ALLOWLIST.some(h => targetHost === h || targetHost.endsWith('.' + h))) {
    return sendJSON(res, 403, { erro: 'Domínio não permitido: ' + targetHost });
  }

  fetchWithRedirects(target, 3)
    .then(result => send(res, result.status, result.body, { 'content-type': 'text/plain; charset=utf-8' }))
    .catch(err => sendJSON(res, 502, { erro: 'Falha ao buscar: ' + err.message }));
}

/* ---------- MINI CLIENTE IMAP (nativo, via tls) ---------- */
function imapConnect(host: string, port: number): Promise<{ socket: tls.TLSSocket; drain: () => string }> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: true }, () => {});
    let buffer = '';
    let greeted = false;
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('binary');
      if (!greeted && /^\* OK/m.test(buffer)) {
        greeted = true;
        socket.removeListener('data', onData);
        resolve({ socket, drain: () => { const b = buffer; buffer = ''; return b; } });
      }
    };
    socket.on('data', onData);
    socket.on('error', reject);
    socket.setTimeout(15000, () => { socket.destroy(); reject(new Error('timeout de conexão IMAP')); });
  });
}

function imapCommand(socket: tls.TLSSocket, tag: string, command: string, timeoutMs = 20000): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      socket.removeListener('data', onData);
      reject(new Error('timeout aguardando resposta IMAP'));
    }, timeoutMs);

    function onData(chunk: Buffer) {
      buffer += chunk.toString('binary');
      const re = new RegExp(`(^|\\r\\n)${tag} (OK|NO|BAD)`, 'i');
      if (re.test(buffer)) {
        clearTimeout(timer);
        socket.removeListener('data', onData);
        resolve(buffer);
      }
    }
    socket.on('data', onData);
    socket.write(`${tag} ${command}\r\n`, 'binary');
  });
}

function parseExistsCount(response: string): number {
  const m = response.match(/\*\s+(\d+)\s+EXISTS/i);
  return m ? parseInt(m[1], 10) : 0;
}

function decodeMimeWord(str: string): string {
  if (!str) return '';
  return str.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (m: string, charset: string, enc: string, text: string) => {
    try {
      if (enc.toUpperCase() === 'B') {
        return Buffer.from(text, 'base64').toString(charset.toLowerCase().includes('utf') ? 'utf-8' : 'latin1');
      } else {
        const cleaned = text.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (m2, h) => String.fromCharCode(parseInt(h, 16)));
        return Buffer.from(cleaned, 'latin1').toString(charset.toLowerCase().includes('utf') ? 'utf-8' : 'latin1');
      }
    } catch { return text; }
  }).replace(/\s+/g, ' ').trim();
}

function decodeQuotedPrintable(str: string): string {
  return str.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&/g, '&').replace(/</g, '<').replace(/>/g, '>')
    .replace(/\s+/g, ' ').trim();
}

function extractHeader(headerBlock: string, name: string): string {
  const re = new RegExp(`^${name}:\\s*(.+(?:\\r?\\n[ \\t].+)*)`, 'im');
  const m = headerBlock.match(re);
  if (!m) return '';
  return m[1].replace(/\r?\n[ \t]/g, ' ').trim();
}

function extractLiteral(raw: string, fromIndex: number): { text: string; end: number } | null {
  const m = /\{(\d+)\}\r\n/.exec(raw.slice(fromIndex, fromIndex + 40));
  if (!m) return null;
  const size = parseInt(m[1], 10);
  const start = fromIndex + m.index! + m[0].length;
  return { text: raw.slice(start, start + size), end: start + size };
}

async function fetchAccountEmails(host: string, usuario: string, senhaApp: string, quantidade = 20) {
  if (!IMAP_ALLOWLIST.includes(host)) throw new Error('Host IMAP não permitido: ' + host);
  
  const { socket } = await imapConnect(host, 993);
  try {
    const loginResp = await imapCommand(socket, 'a1', `LOGIN "${usuario.replace(/"/g, '\\"')}" "${senhaApp.replace(/"/g, '\\')}"`, 15000);
    if (!/a1 OK/i.test(loginResp)) {
      throw new Error('Senha de app inválida ou verificação em 2 etapas desativada');
    }

    const examineResp = await imapCommand(socket, 'a2', 'EXAMINE INBOX', 15000);
    const total = parseExistsCount(examineResp);
    if (total === 0) return [];

    const n = Math.min(quantidade, total);
    const start = Math.max(1, total - n + 1);
    const range = `${start}:${total}`;

    const fetchResp = await imapCommand(
      socket, 'a3',
      `FETCH ${range} (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID)] BODY.PEEK[TEXT]<0.900> FLAGS)`,
      30000
    );

    const emails: any[] = [];
    let idx = 0;
    while (idx < fetchResp.length) {
      const headerLit = extractLiteral(fetchResp, idx);
      if (!headerLit) break;
      const headerBlock = headerLit.text;
      idx = headerLit.end;

      const bodyLit = extractLiteral(fetchResp, idx);
      let bodyText = '';
      if (bodyLit) { bodyText = bodyLit.text; idx = bodyLit.end; }

      const flagsMatch = fetchResp.slice(idx, idx + 200).match(/FLAGS \(([^)]*)\)/i);
      const lido = flagsMatch ? /\\Seen/i.test(flagsMatch[1]) : false;

      const remetente = decodeMimeWord(extractHeader(headerBlock, 'From'));
      const assunto = decodeMimeWord(extractHeader(headerBlock, 'Subject'));
      const data = extractHeader(headerBlock, 'Date');
      const messageId = extractHeader(headerBlock, 'Message-ID') || `${usuario}-${emails.length}-${Date.now()}`;

      let trecho = bodyText;
      if (/quoted-printable/i.test(headerBlock)) trecho = decodeQuotedPrintable(trecho);
      if (/<[a-z][\s\S]*>/i.test(trecho)) trecho = stripHtml(trecho);
      trecho = Buffer.from(trecho, 'binary').toString('utf-8', 0).slice(0, 500);

      if (remetente || assunto) {
        emails.push({
          id: messageId, conta: usuario, remetente, assunto,
          data: data ? new Date(data).toISOString() : new Date().toISOString(),
          trecho, lido
        });
      }

      const nextHeaderProbe = fetchResp.indexOf('{', idx);
      if (nextHeaderProbe === -1) break;
      idx = nextHeaderProbe;
    }

    await imapCommand(socket, 'a4', 'LOGOUT', 5000).catch(() => {});
    return emails;
  } finally {
    setTimeout(() => { try { socket.end(); } catch (e) {} }, 500);
  }
}

function handleEmails(req: http.IncomingMessage, res: http.ServerResponse) {
  let body = '';
  req.on('data', d => body += d);
  req.on('end', async () => {
    let payload: any;
    try { payload = JSON.parse(body); } catch (e) { return sendJSON(res, 400, { erro: 'JSON inválido.' }); }

    const { host, usuario, senhaApp, quantidade } = payload || {};
    if (!host || !usuario || !senhaApp) {
      return sendJSON(res, 400, { erro: 'Campos obrigatórios: host, usuario, senhaApp.' });
    }

    console.log('[e-mails] buscando conta:', usuario.replace(/(.{2}).+(@.+)/, '$1***$2'));

    try {
      const emails = await fetchAccountEmails(host, usuario, senhaApp, quantidade || 20);
      sendJSON(res, 200, emails);
    } catch (err: any) {
      sendJSON(res, 502, { erro: err.message || 'Falha ao conectar ao IMAP.' });
    }
  });
}

/* ---------- PC BRIDGE (PowerShell) ---------- */
const { execFile } = require('child_process');

const POWERSHELL = (process.env.windir || 'C:\\Windows') + '\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
const CMD = (process.env.windir || 'C:\\Windows') + '\\System32\\cmd.exe';

function runPowershell(script: string, timeoutMs = 20000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
      (err: any, stdout: string, stderr: string) => {
        if (err) {
          const msg = (stderr || err.message || '').trim().split(/\r?\n/)[0].slice(0, 300);
          return reject(new Error(msg || 'falha no PowerShell'));
        }
        resolve(stdout.trim());
      });
  });
}

function runCmd(args: string): Promise<string> {
  return new Promise((resolve, reject) => {
    require('child_process').exec(CMD + ' /c ' + args, { windowsHide: true, timeout: 20000, maxBuffer: 4 * 1024 * 1024 },
      (err: any, stdout: string, stderr: string) => {
        if (err) return reject(new Error((stderr || err.message || '').trim().split(/\r?\n/)[0].slice(0, 300)));
        resolve(stdout.trim() || 'ok');
      });
  });
}

async function getSystemStats() {
  const script = [
    '$os = Get-CimInstance Win32_OperatingSystem',
    '$p1 = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor | Where-Object { $_.Name -eq \'_Total\' }).PercentProcessorTime',
    'Start-Sleep -Milliseconds 900',
    '$p2 = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor | Where-Object { $_.Name -eq \'_Total\' }).PercentProcessorTime',
    '$cpu = [math]::Round(($p1 + $p2) / 2, 1)',
    '$gpu = Get-CimInstance Win32_VideoController | Select-Object -First 1',
    '$disks = @(Get-CimInstance Win32_LogicalDisk -Filter \'DriveType=3\' | ForEach-Object { [pscustomobject]@{ drive=$_.DeviceID; total=[math]::Round($_.Size/1GB,1); free=[math]::Round($_.FreeSpace/1GB,1) } })',
    '[pscustomobject]@{',
    '  cpu=$cpu',
    '  ramTotal=[math]::Round($os.TotalVisibleMemorySize/1MB,1)',
    '  ramFree=[math]::Round($os.FreePhysicalMemory/1MB,1)',
    '  ramUsed=[math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory)/1MB,1)',
    '  gpuName=$gpu.Name',
    '  gpuRam=[math]::Round(($gpu.AdapterRAM/1GB),1)',
    '  gpuDrv=$gpu.DriverVersion',
    '  disks=@($disks)',
    '  host=$env:COMPUTERNAME',
    '  up=[math]::Round(((Get-Date) - $os.LastBootUpTime).TotalMinutes,0)',
    '} | ConvertTo-Json -Compress'
  ].join('\n');
  const out = await runPowershell(script, 20000);
  return JSON.parse(out);
}

async function pcAction(action: string, payload: any): Promise<any> {
  switch (action) {
    case 'open': {
      const app = String(payload.app || '').replace(/"/g, '').trim();
      if (!app) throw new Error('programa não informado');
      await runCmd(`start "" "${app}"`);
      return { ok: true };
    }
    case 'exec': {
      const cmd = String(payload.cmd || '').replace(/"/g, '"').trim();
      if (!cmd) throw new Error('comando vazio');
      const out = await runCmd(cmd);
      return { ok: true, saida: String(out).slice(0, 2000) };
    }
    case 'volume': {
      const code: Record<string, number> = { up: 175, down: 174, mute: 173, max: 181 };
      const keyCode = code[payload.dir];
      if (!keyCode) throw new Error('direção de volume inválida');
      const script = `$ws = New-Object -ComObject WScript.Shell; $ws.SendKeys([char]${keyCode})`;
      await runPowershell(script, 10000);
      return { ok: true };
    }
    case 'brightness': {
      const level = Math.max(0, Math.min(100, parseInt(payload.level, 10)));
      if (isNaN(level)) throw new Error('nível de brilho inválido');
      const script = [
        '$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop',
        'if(-not $m){ throw \'sem monitor com controle DDC (desktop?)\' }',
        `$m.WmiSetBrightness(1, ${level})`,
        '\'ok\''
      ].join('; ');
      await runPowershell(script, 15000);
      return { ok: true, level };
    }
    case 'screenshot': {
      const script = [
        'Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing',
        '$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds',
        '$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height',
        '$g = [System.Drawing.Graphics]::FromImage($bmp)',
        '$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)',
        '$ms = New-Object System.IO.MemoryStream',
        '$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)',
        '[System.Convert]::ToBase64String($ms.ToArray())'
      ].join('; ');
      const out = await runPowershell(script, 20000);
      return { ok: true, image: 'data:image/png;base64,' + out };
    }
    case 'file': {
      const fs = require('fs'), path = require('path');
      const type = payload.type;
      const name = String(payload.name || '').replace(/[<>:|?"*]/g, '').trim();
      if (!name) throw new Error('nome de arquivo/pasta vazio');
      const base = String(payload.base || '').replace(/[<>:|?"*]/g, '').trim() || process.env.USERPROFILE;
      if (type === 'mkdir') {
        const dir = path.join(base, name);
        fs.mkdirSync(dir, { recursive: true });
        return { ok: true, path: dir };
      }
      if (type === 'write') {
        const file = path.join(base, name);
        fs.writeFileSync(file, String(payload.content || ''), 'utf-8');
        return { ok: true, path: file };
      }
      throw new Error('tipo de arquivo inválido');
    }
    case 'close': {
      let name = String(payload.name || '').replace(/[<>:|?"*]/g, '').trim();
      if (!name) throw new Error('programa não informado');
      if (!/\.exe$/i.test(name)) name += '.exe';
      const out = await runCmd(`taskkill /IM "${name}" /F`);
      return { ok: true, processo: name };
    }
    case 'ps': {
      const cmd = String(payload.cmd || '').trim();
      if (!cmd) throw new Error('comando vazio');
      const out = await runPowershell(cmd, 20000);
      return { ok: true, saida: String(out).slice(0, 2000) };
    }
    case 'wifi': {
      const on = payload.on ? 'enable' : 'disable';
      const out = await runPowershell(`netsh interface set interface "Wi-Fi" ${on}`, 12000);
      return { ok: true, estado: on ? 'ligado' : 'desligado' };
    }
    case 'frozen': {
      const script = 'Get-Process -ErrorAction SilentlyContinue | Where-Object { try { -not $_.Responding } catch { $false } } | Select-Object -First 10 Name,Id | ConvertTo-Json -Compress';
      const out = await runPowershell(script, 15000);
      const data = JSON.parse(out || '[]');
      const arr = Array.isArray(data) ? data : [data];
      return { ok: true, travados: arr.filter(Boolean).map((p: any) => ({ nome: p.Name, pid: p.Id })) };
    }
    case 'list': {
      const fs = require('fs'), path = require('path');
      const dir = String(payload.dir || '').trim() || path.join(process.env.USERPROFILE || '', 'Downloads');
      if (!fs.existsSync(dir)) throw new Error('pasta não encontrada: ' + dir);
      const entries = fs.readdirSync(dir, { withFileTypes: true }).slice(0, 100)
        .map((e: any) => ({ nome: e.name, pasta: e.isDirectory() }));
      return { ok: true, pasta: dir, itens: entries };
    }
    case 'find': {
      const fs = require('fs'), path = require('path');
      const dir = String(payload.dir || '').trim() || path.join(process.env.USERPROFILE || '', 'Downloads');
      const name = String(payload.name || '').toLowerCase();
      if (!name) throw new Error('nome de arquivo vazio');
      if (!fs.existsSync(dir)) throw new Error('pasta não encontrada: ' + dir);
      const hits: string[] = [];
      const walk = (d: string) => {
        if (hits.length >= 30) return;
        let list: any[]; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
        for (const e of list) {
          if (hits.length >= 30) return;
          if (e.isDirectory()) walk(path.join(d, e.name));
          else if (e.name.toLowerCase().includes(name)) hits.push(path.join(d, e.name));
        }
      };
      walk(dir);
      return { ok: true, pasta: dir, hits };
    }
    case 'dupes': {
      const fs = require('fs'), path = require('path'), crypto = require('crypto');
      const dir = String(payload.dir || '').trim() || path.join(process.env.USERPROFILE || '', 'Downloads');
      if (!fs.existsSync(dir)) throw new Error('pasta não encontrada: ' + dir);
      const sizes: Record<number, string[]> = {};
      const walk = (d: string) => {
        let list: any[]; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
        for (const e of list) {
          if (e.isDirectory()) { walk(path.join(d, e.name)); continue; }
          try {
            const p = path.join(d, e.name), st = fs.statSync(p);
            if (st.size < 1 || st.size > 100 * 1024 * 1024) continue;
            (sizes[st.size] = sizes[st.size] || []).push(p);
          } catch (e2) {}
        }
      };
      walk(dir);
      const grupos: string[][] = [];
      for (const key of Object.keys(sizes)) {
        const arr = sizes[parseInt(key, 10)];
        if (arr.length < 2) continue;
        const byHash: Record<string, string[]> = {};
        for (const p of arr) {
          try {
            const h = crypto.createHash('md5');
            h.update(fs.readFileSync(p));
            const k = h.digest('hex');
            (byHash[k] = byHash[k] || []).push(p);
          } catch (e) {}
        }
        for (const k of Object.keys(byHash)) {
          if (byHash[k].length > 1) grupos.push(byHash[k]);
        }
      }
      return { ok: true, pasta: dir, grupos: grupos.slice(0, 20), total: grupos.length };
    }
    case 'organize': {
      const fs = require('fs'), path = require('path');
      const dir = String(payload.dir || '').trim() || path.join(process.env.USERPROFILE || '', 'Downloads');
      if (!fs.existsSync(dir)) throw new Error('pasta não encontrada: ' + dir);
      const TYPES: Record<string, RegExp> = {
        Documentos: /\.(docx?|txt|odt|rtf|xlsx?|pptx?|md|tex)$/i,
        Imagens: /\.(jpe?g|png|gif|bmp|webp|svg|heic|ico)$/i,
        Videos: /\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v)$/i,
        PDFs: /\.pdf$/i,
        Audios: /\.(mp3|wav|flac|ogg|aac|m4a)$/i,
        Programas: /\.(exe|msi|appx|bat|cmd)$/i,
        Compactados: /\.(zip|rar|7z|tar|gz)$/i
      };
      const files = fs.readdirSync(dir, { withFileTypes: true }).filter((e: any) => e.isFile());
      const moved: Record<string, number> = {}; let count = 0;
      for (const e of files) {
        let target = 'Outros';
        for (const [cat, re] of Object.entries(TYPES)) {
          if (re.test(e.name)) { target = cat; break; }
        }
        const targetDir = path.join(dir, target);
        fs.mkdirSync(targetDir, { recursive: true });
        try {
          fs.renameSync(path.join(dir, e.name), path.join(targetDir, e.name));
          moved[target] = (moved[target] || 0) + 1; count++;
        } catch (e2) {}
      }
      return { ok: true, pasta: dir, movidos: count, porCategoria: moved };
    }
    case 'backup': {
      const fs = require('fs'), path = require('path');
      const dir = String(payload.dir || '').trim() || path.join(process.env.USERPROFILE || '', 'Downloads');
      if (!fs.existsSync(dir)) throw new Error('pasta não encontrada: ' + dir);
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const dest = path.join(path.dirname(dir), path.basename(dir) + '_backup_' + stamp);
      const copy = (s: string, d: string) => {
        fs.mkdirSync(d, { recursive: true });
        for (const e of fs.readdirSync(s, { withFileTypes: true })) {
          const sp = path.join(s, e.name), dp = path.join(d, e.name);
          if (e.isDirectory()) copy(sp, dp);
          else { try { fs.copyFileSync(sp, dp); } catch (err) {} }
        }
      };
      copy(dir, dest);
      return { ok: true, origem: dir, destino: dest };
    }
    case 'pdf': {
      const fs = require('fs'), path = require('path');
      const title = String(payload.title || 'APOLLO').slice(0, 80);
      const text = String(payload.text || '').slice(0, 3000);
      const outPath = path.join(process.env.USERPROFILE || '.', 'APOLLO_' + Date.now() + '.pdf');
      const latin = (s: string) => Buffer.from(s, 'utf-8').toString('latin1');
      const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/\r/g, '');
      const body: string[] = [];
      body.push(`BT /F1 16 Tf 50 770 Td (${esc(latin(title))}) Tj ET`);
      let y = 742;
      String(text).split('\n').forEach(line => {
        const segs = line.match(/.{1,88}/g) || [''];
        segs.forEach(seg => { if (y > 50) { body.push(`BT /F1 10 Tf 50 ${y} Td (${esc(latin(seg))}) Tj ET`); } y -= 13; });
      });
      const stream = body.join('\n');
      const objs = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
      ];
      let pdf = '%PDF-1.4\n';
      const offsets: number[] = [];
      objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj ${o}\nendobj\n`; });
      const xrefStart = pdf.length;
      pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
      offsets.forEach(off => pdf += String(off).padStart(10, '0') + ' 00000 n \n');
      pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
      fs.writeFileSync(outPath, pdf, 'binary');
      return { ok: true, path: outPath };
    }
    default:
      throw new Error('ação desconhecida: ' + action);
  }
}

function handlePc(req: http.IncomingMessage, res: http.ServerResponse) {
  let body = '';
  req.on('data', d => body += d);
  req.on('end', async () => {
    let payload: any = {};
    try { payload = JSON.parse(body || '{}'); } catch (e) { return sendJSON(res, 400, { erro: 'JSON inválido.' }); }
    const { action, ...rest } = payload;
    if (!action) return sendJSON(res, 400, { erro: 'Ação obrigatória.' });
    try {
      const result = await pcAction(action, rest);
      sendJSON(res, 200, result);
    } catch (err: any) {
      console.log('[pc] ' + action + ' → erro:', err.message);
      sendJSON(res, 422, { ok: false, erro: err.message || 'Falha ao executar ação.' });
    }
  });
}

function handleSystem(req: http.IncomingMessage, res: http.ServerResponse) {
  getSystemStats()
    .then(data => sendJSON(res, 200, { ok: true, ts: Date.now(), ...data }))
    .catch(err => sendJSON(res, 502, { ok: false, erro: err.message || 'Falha ao ler sistema.' }));
}

/* ---------- WEB SEARCH + FETCH ---------- */
async function fetchTextUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    fetchWithRedirects(url, 3).then(r => {
      if (!r || r.status < 200 || r.status >= 400) return reject(new Error('HTTP ' + (r && r.status)));
      resolve(r.body);
    }).catch(reject);
  });
}

async function webSearch(query: string) {
  const out: any[] = [];
  for (const lang of ['pt', 'en']) {
    try {
      const host = lang + '.wikipedia.org';
      const url = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=4`;
      const data = JSON.parse(await fetchTextUrl(url));
      (data.query?.search || []).forEach((h: any) => {
        out.push({
          fonte: 'wiki',
          titulo: stripHtml(h.title).slice(0, 160),
          resumo: stripHtml(h.snippet).slice(0, 260),
          link: `https://${host}/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}`
        });
      });
    } catch (e) {}
  }
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=pt-BR&gl=BR&ceid=BR:pt-pt`;
    const xml = await fetchTextUrl(url);
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    items.slice(0, 5).forEach(it => {
      const block = it[1];
      const title = (block.match(/<title>(.*?)<\/title>/) || [, ''])[1];
      const link = (block.match(/<link>(.*?)<\/link>/) || [, ''])[1];
      const desc = (block.match(/<description>(.*?)<\/description>/) || [, ''])[1];
      out.push({
        fonte: 'news',
        titulo: stripHtml(title).slice(0, 160),
        resumo: stripHtml(desc).replace(/&/g, '&').slice(0, 280),
        link: stripHtml(link).trim()
      });
    });
  } catch (e) {}
  return out.slice(0, 12);
}

function handleSearch(req: http.IncomingMessage, res: http.ServerResponse, parsedUrl: URL) {
  const q = (parsedUrl.searchParams.get('q') || '').trim();
  if (!q) return sendJSON(res, 400, { erro: 'Consulta vazia.' });
  webSearch(q)
    .then(results => sendJSON(res, 200, { ok: true, query: q, results }))
    .catch(err => sendJSON(res, 502, { ok: false, erro: err.message }));
}

function handleFetch(req: http.IncomingMessage, res: http.ServerResponse, parsedUrl: URL) {
  const url = (parsedUrl.searchParams.get('url') || '').trim();
  if (!/^https?:\/\//i.test(url)) return sendJSON(res, 400, { erro: 'URL inválida.' });
  fetchTextUrl(url)
    .then(body => {
      const texto = stripHtml(body).replace(/\s+/g, ' ').trim().slice(0, 14000);
      sendJSON(res, 200, { ok: true, url, texto });
    })
    .catch(err => sendJSON(res, 502, { ok: false, erro: err.message }));
}

/* ---------- CHAT (Anthropic) ---------- */
const anthropic = ANTHROPIC_KEY ? new Anthropic({ apiKey: ANTHROPIC_KEY }) : null;

async function handleChat(req: http.IncomingMessage, res: http.ServerResponse) {
  if (!anthropic) return sendJSON(res, 503, { error: 'API key not configured' });
  
  let body = '';
  req.on('data', d => body += d);
  req.on('end', async () => {
    let payload: { messages: any[]; model?: string; economyMode?: boolean };
    try { payload = JSON.parse(body); } catch (e) { return sendJSON(res, 400, { error: 'JSON inválido' }); }

    const { messages, model = 'claude-sonnet-5', economyMode = false } = payload;
    if (!messages || !Array.isArray(messages)) {
      return sendJSON(res, 400, { error: 'messages array required' });
    }

    try {
      const response = await anthropic.messages.create({
        model,
        max_tokens: economyMode ? 300 : 400,
        system: buildSystemPrompt(),
        messages: messages.map(m => ({ role: m.role, content: m.content }))
      });
      
      const text = response.content[0]?.type === 'text' ? response.content[0].text : '';
      sendJSON(res, 200, { text });
    } catch (err: any) {
      logger.error({ err }, 'Chat error');
      sendJSON(res, 502, { error: err.message || 'Falha na API' });
    }
  });
}

function buildSystemPrompt(): string {
  // This would ideally come from the frontend's Second Brain
  return `Você é A.P.O.L.L.O., assistente pessoal de Tony Stark. Personalidade: britânico, seco, elegante, levemente sarcástico e extremamente leal.
Você se dirige ao usuário sempre como "senhor", com cortesia seca e elegante.
Responda SEMPRE em português do Brasil, em texto para voz: no máximo 2-4 frases curtas, sem emojis, sem markdown, sem listas. Seja direto e preciso.`;
}

/* ---------- CONFIG ENDPOINTS ---------- */
function handleConfigGet(req: http.IncomingMessage, res: http.ServerResponse) {
  // Return sanitized config (no passwords)
  sendJSON(res, 200, { 
    model: 'claude-sonnet-5',
    economyMode: false,
    // ... other config
  });
}

function handleConfigPatch(req: http.IncomingMessage, res: http.ServerResponse) {
  let body = '';
  req.on('data', d => body += d);
  req.on('end', () => {
    try {
      const config = JSON.parse(body);
      // Save to file or memory
      sendJSON(res, 200, { ok: true });
    } catch (e) {
      sendJSON(res, 400, { error: 'Invalid JSON' });
    }
  });
}

/* ---------- HEALTH ---------- */
function handleHealth(req: http.IncomingMessage, res: http.ServerResponse) {
  send(res, 200, 'APOLLO Antena Online', { 'content-type': 'text/plain; charset=utf-8' });
}

/* ---------- STATIC FILES ---------- */
function serveStatic(req: http.IncomingMessage, res: http.ServerResponse) {
  let filePath = req.url === '/' || req.url === '/app' ? HTML_FILE : path.join(PUBLIC_DIR, req.url || '');
  
  // Security: prevent directory traversal
  filePath = path.normalize(filePath);
  if (!filePath.startsWith(PUBLIC_DIR) && filePath !== HTML_FILE) {
    return sendJSON(res, 403, { error: 'Forbidden' });
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') return sendJSON(res, 404, { error: 'Not found' });
      return sendJSON(res, 500, { error: 'Internal error' });
    }
    
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.ts': 'application/typescript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.ico': 'image/x-icon',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2'
    };
    
    send(res, 200, data, { 'content-type': mimeTypes[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
  });
}

/* ---------- HTTP SERVER ---------- */
const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  // CORS preflight
  if (req.method === 'OPTIONS') {
    return send(res, 204, '');
  }

  // API routes (require auth)
  if (parsedUrl.pathname.startsWith('/api/')) {
    if (!authMiddleware(req, res)) return;
  }

  // Route handling
  if (req.method === 'GET' && parsedUrl.pathname === '/api/proxy') {
    return handleProxy(req, res, parsedUrl);
  }
  if (req.method === 'POST' && parsedUrl.pathname === '/api/emails') {
    return handleEmails(req, res);
  }
  if (req.method === 'GET' && parsedUrl.pathname === '/api/system') {
    return handleSystem(req, res);
  }
  if (req.method === 'POST' && parsedUrl.pathname === '/api/pc') {
    return handlePc(req, res);
  }
  if (req.method === 'GET' && parsedUrl.pathname === '/api/search') {
    return handleSearch(req, res, parsedUrl);
  }
  if (req.method === 'GET' && parsedUrl.pathname === '/api/fetch') {
    return handleFetch(req, res, parsedUrl);
  }
  if (req.method === 'POST' && parsedUrl.pathname === '/api/chat') {
    return handleChat(req, res);
  }
  if (req.method === 'GET' && parsedUrl.pathname === '/api/config') {
    return handleConfigGet(req, res);
  }
  if (req.method === 'PATCH' && parsedUrl.pathname === '/api/config') {
    return handleConfigPatch(req, res);
  }
  if (req.method === 'GET' && parsedUrl.pathname === '/health') {
    return handleHealth(req, res);
  }

  // Static files
  if (req.method === 'GET' || req.method === 'HEAD') {
    return serveStatic(req, res);
  }

  sendJSON(res, 404, { erro: 'Rota não encontrada.' });
});

/* ---------- WEBSOCKET SERVER ---------- */
const wss = new WebSocketServer({ noServer: true });

const wsClients = new Set<WebSocket>();

wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
  // Verify token from URL
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const token = url.searchParams.get('token');
  if (API_TOKEN && token !== API_TOKEN) {
    ws.close(4001, 'Unauthorized');
    return;
  }

  wsClients.add(ws);
  logger.info({ clients: wsClients.size }, 'WS client connected');

  ws.on('close', () => {
    wsClients.delete(ws);
    logger.info({ clients: wsClients.size }, 'WS client disconnected');
  });

  ws.on('error', (err) => {
    logger.error({ err }, 'WS error');
    wsClients.delete(ws);
  });
});

// Broadcast to all connected clients
function broadcast(type: string, payload: any) {
  const msg = JSON.stringify({ type, payload, ts: Date.now() });
  wsClients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  });
}

// Periodic system stats broadcast
setInterval(async () => {
  if (wsClients.size === 0) return;
  try {
    const stats = await getSystemStats();
    broadcast('system', stats);
  } catch (e) {
    logger.warn({ err: e }, 'Failed to broadcast system stats');
  }
}, 5000);

/* ---------- UPGRADE HANDLER ---------- */
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  if (url.pathname === '/ws') {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  } else {
    socket.destroy();
  }
});

/* ---------- GRACEFUL SHUTDOWN ---------- */
function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down...');
  wsClients.forEach(ws => ws.close(1001, 'Server shutting down'));
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

/* ---------- START ---------- */
server.on('error', (err: any) => {
  if (err.code === 'EADDRINUSE') {
    logger.error(`Porta ${PORT} já está em uso.`);
  } else {
    logger.error({ err }, 'Server error');
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  logger.info(`⚡ ANTENA DO APOLLO ONLINE — porta ${PORT} em ${HOST}`);
  logger.info(`🌐 Interface: http://${HOST}:${PORT}`);
  logger.info(`🔌 WebSocket: ws://${HOST}:${PORT}/ws`);
  logger.info(`🖥 Ponte PC ativa: /api/system e /api/pc via PowerShell`);
});