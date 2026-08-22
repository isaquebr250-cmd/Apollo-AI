#!/usr/bin/env node
/* ══════════════════════════════════════════════════════════════════
   ANTENA DO SEXTA-FEIRA — server.js
   Node puro (http, https, tls, url). Zero dependências, zero npm install.
   Escuta SOMENTE em 127.0.0.1.
     · PROXY de leitura para Google Calendar (iCal) e Google News (RSS)
     · MINI CLIENTE IMAP para o seu e-mail (Gmail), contornando CORS
     · PONTE PC: métricas reais do Windows (/system) e controle do PC
       via PowerShell (/pc): abrir apps, volume, brilho, screenshots,
       executar comandos, criar arquivos/pastas.
   ══════════════════════════════════════════════════════════════════ */

"use strict";
const http = require("http");
const https = require("https");
const tls = require("tls");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = 4242;
const HOST = "127.0.0.1";
const HTML_FILE = path.join(__dirname, "Apollo_AI.html");
const HTML_V6 = path.join(__dirname, "Apollo_AI.html");

const PROXY_ALLOWLIST = ["calendar.google.com", "news.google.com"];
const IMAP_ALLOWLIST = ["imap.gmail.com"];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type"
};

function send(res, status, body, extraHeaders){
  res.writeHead(status, Object.assign({}, CORS_HEADERS, extraHeaders || {}));
  res.end(body);
}
function sendJSON(res, status, obj){
  send(res, status, JSON.stringify(obj), { "content-type":"application/json; charset=utf-8" });
}

/* ---------- IA LOCAL (Ollama) — sem chave de API ---------- */
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "qwen2.5:1.5b";

function ollamaChat(messages, system, cb){
  const body = JSON.stringify({
    model: OLLAMA_MODEL,
    messages: system ? [{ role:"system", content: system }, ...messages] : messages,
    stream: false,
    options: { temperature: 0.7, num_predict: 400 }
  });
  const req = http.request(OLLAMA_URL + "/api/chat", {
    method:"POST",
    headers:{ "content-type":"application/json", "content-length": Buffer.byteLength(body) },
    timeout: 120000
  }, (resp)=>{
    let data = "";
    resp.on("data", c=> data += c);
    resp.on("end", ()=>{
      try{
        const j = JSON.parse(data);
        const text = j && j.message && j.message.content ? j.message.content.trim() : "";
        if(!text) return cb(new Error("Ollama devolveu resposta vazia"));
        cb(null, text);
      }catch(e){ cb(e); }
    });
  });
  req.on("error", cb);
  req.on("timeout", ()=>{ req.destroy(new Error("Ollama demorou demais")); });
  req.write(body);
  req.end();
}

function handleAiChat(req, res){
  let raw = "";
  req.on("data", c=>{ raw += c; if(raw.length > 512*1024) req.destroy(); });
  req.on("end", ()=>{
    let parsed;
    try{ parsed = JSON.parse(raw); }catch(e){ return sendJSON(res, 400, { erro:"JSON inválido." }); }
    const messages = Array.isArray(parsed.messages) ? parsed.messages.slice(-12) : [];
    if(!messages.length) return sendJSON(res, 400, { erro:"Nenhuma mensagem." });
    const system = typeof parsed.system === "string" ? parsed.system : "";

    const envKey = process.env.ANTHROPIC_API_KEY || "";
    if(envKey){
      const body = JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5",
        max_tokens: 400,
        system,
        messages
      });
      const areq = https.request("https://api.anthropic.com/v1/messages", {
        method:"POST",
        headers:{
          "x-api-key": envKey,
          "anthropic-version":"2023-06-01",
          "content-type":"application/json",
          "content-length": Buffer.byteLength(body)
        },
        timeout: 60000
      }, (ares)=>{
        let adata = "";
        ares.on("data", c=> adata += c);
        ares.on("end", ()=>{
          try{
            const aj = JSON.parse(adata);
            const text = aj && aj.content && aj.content[0] && aj.content[0].text;
            if(ares.statusCode === 200 && text) return sendJSON(res, 200, { text, provider:"claude" });
          }catch(e){}
          ollamaChat(messages, system, (err, otext)=>{
            if(err) return sendJSON(res, 502, { erro:"IA indisponível: " + err.message });
            sendJSON(res, 200, { text: otext, provider:"ollama" });
          });
        });
      });
      areq.on("error", ()=>{
        ollamaChat(messages, system, (err, otext)=>{
          if(err) return sendJSON(res, 502, { erro:"IA indisponível: " + err.message });
          sendJSON(res, 200, { text: otext, provider:"ollama" });
        });
      });
      areq.on("timeout", ()=> areq.destroy(new Error("timeout")));
      areq.write(body);
      areq.end();
      return;
    }

    ollamaChat(messages, system, (err, otext)=>{
      if(err) return sendJSON(res, 502, { erro:"IA local indisponível: " + err.message + ". Verifique se o Ollama está rodando e o modelo baixado." });
      sendJSON(res, 200, { text: otext, provider:"ollama" });
    });
  });
}

/* ---------- PROXY (agenda + notícias) ---------- */
function fetchWithRedirects(targetUrl, redirectsLeft, cb){
  let parsed;
  try{ parsed = new URL(targetUrl); }catch(e){ return cb(new Error("URL inválida")); }

  const req = https.request({
    hostname: parsed.hostname,
    path: parsed.pathname + parsed.search,
    method: "GET",
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      "Accept": "*/*"
    },
    timeout: 12000
  }, (resp)=>{
    if([301,302,303,307,308].includes(resp.statusCode) && resp.headers.location && redirectsLeft > 0){
      resp.resume();
      const nextUrl = new URL(resp.headers.location, targetUrl).toString();
      return fetchWithRedirects(nextUrl, redirectsLeft-1, cb);
    }
    let chunks = [];
    resp.on("data", d=> chunks.push(d));
    resp.on("end", ()=> cb(null, { status: resp.statusCode, body: Buffer.concat(chunks).toString("utf-8") }));
  });
  req.on("timeout", ()=>{ req.destroy(new Error("timeout")); });
  req.on("error", (err)=> cb(err));
  req.end();
}

function handleProxy(req, res, parsedReqUrl){
  const target = parsedReqUrl.searchParams.get("url");
  if(!target) return sendJSON(res, 400, { erro:"Parâmetro url ausente." });

  let targetHost;
  try{ targetHost = new URL(target).hostname; }catch(e){ return sendJSON(res, 400, { erro:"URL inválida." }); }

  if(!PROXY_ALLOWLIST.some(h => targetHost === h || targetHost.endsWith("." + h))){
    return sendJSON(res, 403, { erro:"Domínio não permitido: " + targetHost });
  }

  fetchWithRedirects(target, 3, (err, result)=>{
    if(err) return sendJSON(res, 502, { erro:"Falha ao buscar: " + err.message });
    send(res, result.status || 200, result.body, { "content-type":"text/plain; charset=utf-8" });
  });
}

/* ---------- MINI CLIENTE IMAP (nativo, via tls) ---------- */
function imapConnect(host, port){
  return new Promise((resolve, reject)=>{
    const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: true }, ()=> {});
    let buffer = "";
    let greeted = false;
    const onData = (chunk)=>{
      buffer += chunk.toString("binary");
      if(!greeted && /^\* OK/m.test(buffer)){
        greeted = true;
        socket.removeListener("data", onData);
        resolve({ socket, drain: ()=>{ const b = buffer; buffer=""; return b; } });
      }
    };
    socket.on("data", onData);
    socket.on("error", reject);
    socket.setTimeout(15000, ()=>{ socket.destroy(); reject(new Error("timeout de conexão IMAP")); });
  });
}

function imapCommand(socket, tag, command, timeoutMs){
  return new Promise((resolve, reject)=>{
    let buffer = "";
    const timer = setTimeout(()=>{
      socket.removeListener("data", onData);
      reject(new Error("timeout aguardando resposta IMAP"));
    }, timeoutMs || 20000);

    function onData(chunk){
      buffer += chunk.toString("binary");
      // procura a linha de conclusão da tag: "<tag> OK ..." / "<tag> NO ..." / "<tag> BAD ..."
      const re = new RegExp("(^|\\r\\n)" + tag + " (OK|NO|BAD)", "i");
      if(re.test(buffer)){
        clearTimeout(timer);
        socket.removeListener("data", onData);
        resolve(buffer);
      }
    }
    socket.on("data", onData);
    socket.write(tag + " " + command + "\r\n", "binary");
  });
}

function parseExistsCount(examineResponse){
  const m = examineResponse.match(/\*\s+(\d+)\s+EXISTS/i);
  return m ? parseInt(m[1],10) : 0;
}

// decodifica MIME encoded-word: =?UTF-8?B?...?= ou =?UTF-8?Q?...?=
function decodeMimeWord(str){
  if(!str) return "";
  return str.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (m, charset, enc, text)=>{
    try{
      if(enc.toUpperCase() === "B"){
        return Buffer.from(text, "base64").toString(charset.toLowerCase().includes("utf") ? "utf-8" : "latin1");
      } else {
        const cleaned = text.replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, (m2,h)=> String.fromCharCode(parseInt(h,16)));
        return Buffer.from(cleaned, "latin1").toString(charset.toLowerCase().includes("utf") ? "utf-8" : "latin1");
      }
    }catch(e){ return text; }
  }).replace(/\s+/g," ").trim();
}

function decodeQuotedPrintable(str){
  return str.replace(/=\r?\n/g,"").replace(/=([0-9A-F]{2})/gi, (m,h)=> String.fromCharCode(parseInt(h,16)));
}

function stripHtml(html){
  return html.replace(/<style[\s\S]*?<\/style>/gi,"")
             .replace(/<script[\s\S]*?<\/script>/gi,"")
             .replace(/<[^>]+>/g," ")
             .replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">")
             .replace(/\s+/g," ").trim();
}

function extractHeader(headerBlock, name){
  const re = new RegExp("^" + name + ":\\s*(.+(?:\\r?\\n[ \\t].+)*)", "im");
  const m = headerBlock.match(re);
  if(!m) return "";
  return m[1].replace(/\r?\n[ \t]/g," ").trim();
}

// extrai o conteúdo de literais IMAP {N} dentro da resposta de FETCH
function extractLiteral(raw, fromIndex){
  const m = /\{(\d+)\}\r\n/.exec(raw.slice(fromIndex, fromIndex+40));
  if(!m) return null;
  const size = parseInt(m[1],10);
  const start = fromIndex + m.index + m[0].length;
  return { text: raw.slice(start, start+size), end: start+size };
}

async function fetchAccountEmails(host, usuario, senhaApp, quantidade){
  if(!IMAP_ALLOWLIST.includes(host)){
    throw new Error("Host IMAP não permitido: " + host);
  }
  const { socket } = await imapConnect(host, 993);
  try{
    const loginResp = await imapCommand(socket, "a1", 'LOGIN "' + usuario.replace(/"/g,'\\"') + '" "' + senhaApp.replace(/"/g,'\\"') + '"', 15000);
    if(!/a1 OK/i.test(loginResp)){
      throw new Error("Senha de app inválida ou verificação em 2 etapas desativada — refaça em myaccount.google.com/apppasswords");
    }

    const examineResp = await imapCommand(socket, "a2", "EXAMINE INBOX", 15000);
    const total = parseExistsCount(examineResp);
    if(total === 0){ return []; }

    const n = Math.min(quantidade || 20, total);
    const start = Math.max(1, total - n + 1);
    const range = start + ":" + total;

    const fetchResp = await imapCommand(
      socket, "a3",
      "FETCH " + range + " (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID)] BODY.PEEK[TEXT]<0.900> FLAGS)",
      30000
    );

    // parse sequencial dos literais na resposta bruta
    const emails = [];
    let idx = 0;
    while(idx < fetchResp.length){
      const headerLit = extractLiteral(fetchResp, idx);
      if(!headerLit) break;
      const headerBlock = headerLit.text;
      idx = headerLit.end;

      const bodyLit = extractLiteral(fetchResp, idx);
      let bodyText = "";
      if(bodyLit){ bodyText = bodyLit.text; idx = bodyLit.end; }

      const flagsMatch = fetchResp.slice(idx, idx+200).match(/FLAGS \(([^)]*)\)/i);
      const lido = flagsMatch ? /\\Seen/i.test(flagsMatch[1]) : false;

      const remetente = decodeMimeWord(extractHeader(headerBlock, "From"));
      const assunto = decodeMimeWord(extractHeader(headerBlock, "Subject"));
      const data = extractHeader(headerBlock, "Date");
      const messageId = extractHeader(headerBlock, "Message-ID") || (usuario + "-" + emails.length + "-" + Date.now());

      let trecho = bodyText;
      if(/quoted-printable/i.test(headerBlock)) trecho = decodeQuotedPrintable(trecho);
      if(/<[a-z][\s\S]*>/i.test(trecho)) trecho = stripHtml(trecho);
      trecho = Buffer.from(trecho, "binary").toString("utf-8", 0).slice(0,500);

      if(remetente || assunto){
        emails.push({
          id: messageId, conta: usuario, remetente, assunto,
          data: data ? new Date(data).toISOString() : new Date().toISOString(),
          trecho, lido
        });
      }

      const nextHeaderProbe = fetchResp.indexOf("{", idx);
      if(nextHeaderProbe === -1) break;
      idx = nextHeaderProbe;
    }

    imapCommand(socket, "a4", "LOGOUT", 5000).catch(()=>{});
    return emails;
  } finally {
    setTimeout(()=>{ try{ socket.end(); }catch(e){} }, 500);
  }
}

function handleEmails(req, res){
  let body = "";
  req.on("data", d=> body += d);
  req.on("end", async ()=>{
    let payload;
    try{ payload = JSON.parse(body); }catch(e){ return sendJSON(res, 400, { erro:"JSON inválido." }); }

    const { host, usuario, senhaApp, quantidade } = payload || {};
    if(!host || !usuario || !senhaApp){
      return sendJSON(res, 400, { erro:"Campos obrigatórios: host, usuario, senhaApp." });
    }
    // NUNCA logar credenciais — só um rastro mascarado
    console.log("[e-mails] buscando conta:", usuario.replace(/(.{2}).+(@.+)/, "$1***$2"));

    try{
      const emails = await fetchAccountEmails(host, usuario, senhaApp, quantidade || 20);
      sendJSON(res, 200, emails);
    }catch(err){
      sendJSON(res, 502, { erro: err.message || "Falha ao conectar ao IMAP." });
    }
  });
}

/* ══════════════════════════════════════════════════════════════════
   PONTE PC — leitura do sistema + controle do Windows (PowerShell)
   Segue o mesmo modelo da antena: escuta SÓ em 127.0.0.1.
   ══════════════════════════════════════════════════════════════════ */
const { exec, execFile } = require("child_process");

const POWERSHELL = (process.env.windir || "C:\\Windows") + "\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
const CMD = (process.env.windir || "C:\\Windows") + "\\System32\\cmd.exe";

function runPowershell(script, timeoutMs){
  return new Promise((resolve, reject)=>{
    execFile(POWERSHELL, ["-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-Command", script],
      { windowsHide:true, timeout: timeoutMs || 20000, maxBuffer: 8*1024*1024 },
      (err, stdout, stderr)=>{
        if(err){
          const msg = (stderr || err.message || "").trim().split(/\r?\n/)[0].slice(0,300);
          return reject(new Error(msg || "falha no PowerShell"));
        }
        resolve(stdout.trim());
      });
  });
}

function runCmd(args){
  return new Promise((resolve, reject)=>{
    exec(CMD + " /c " + args, { windowsHide:true, timeout: 20000, maxBuffer: 4*1024*1024 },
      (err, stdout, stderr)=>{
        if(err) return reject(new Error((stderr || err.message || "").trim().split(/\r?\n/)[0].slice(0,300)));
        resolve(stdout.trim() || "ok");
      });
  });
}

// ── GET /system — métricas reais do Windows ──
async function getSystemStats(){
  const script = [
    "$os = Get-CimInstance Win32_OperatingSystem",
    "$p1 = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor | Where-Object { $_.Name -eq '_Total' }).PercentProcessorTime",
    "Start-Sleep -Milliseconds 900",
    "$p2 = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor | Where-Object { $_.Name -eq '_Total' }).PercentProcessorTime",
    "$cpu = [math]::Round(($p1 + $p2) / 2, 1)",
    "$gpu = Get-CimInstance Win32_VideoController | Select-Object -First 1",
    "$disks = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { [pscustomobject]@{ drive=$_.DeviceID; total=[math]::Round($_.Size/1GB,1); free=[math]::Round($_.FreeSpace/1GB,1) } })",
    "[pscustomobject]@{",
    "  cpu=$cpu",
    "  ramTotal=[math]::Round($os.TotalVisibleMemorySize/1MB,1)",
    "  ramFree=[math]::Round($os.FreePhysicalMemory/1MB,1)",
    "  ramUsed=[math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory)/1MB,1)",
    "  gpuName=$gpu.Name",
    "  gpuRam=[math]::Round(($gpu.AdapterRAM/1GB),1)",
    "  gpuDrv=$gpu.DriverVersion",
    "  disks=@($disks)",
    "  host=$env:COMPUTERNAME",
    "  up=[math]::Round(((Get-Date) - $os.LastBootUpTime).TotalMinutes,0)",
    "} | ConvertTo-Json -Compress"
  ].join("\n");
  const out = await runPowershell(script, 20000);
  return JSON.parse(out);
}

// ── POST /pc — ações de controle ──
async function pcAction(action, payload){
  switch(action){
    case "open": {
      const app = String(payload.app || "").replace(/"/g,"").trim();
      if(!app) throw new Error("programa não informado");
      await runCmd('start "" "' + app + '"');
      return { ok:true };
    }
    case "exec": {
      const cmd = String(payload.cmd || "").replace(/"/g,'"').trim();
      if(!cmd) throw new Error("comando vazio");
      const out = await runCmd(cmd);
      return { ok:true, saida: String(out).slice(0,2000) };
    }
    case "volume": {
      const code = ({ up:175, down:174, mute:173, max:181 })[payload.dir];
      if(!code) throw new Error("direção de volume inválida");
      const script = "$ws = New-Object -ComObject WScript.Shell; $ws.SendKeys([char]" + code + ")";
      await runPowershell(script, 10000);
      return { ok:true };
    }
    case "brightness": {
      const level = Math.max(0, Math.min(100, parseInt(payload.level, 10)));
      if(isNaN(level)) throw new Error("nível de brilho inválido");
      const script = [
        "$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop",
        "if(-not $m){ throw 'sem monitor com controle DDC (desktop?)' }",
        "$m.WmiSetBrightness(1, " + level + ")",
        "'ok'"
      ].join("; ");
      await runPowershell(script, 15000);
      return { ok:true, level };
    }
    case "screenshot": {
      const script = [
        "Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing",
        "$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds",
        "$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height",
        "$g = [System.Drawing.Graphics]::FromImage($bmp)",
        "$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)",
        "$ms = New-Object System.IO.MemoryStream",
        "$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)",
        "[System.Convert]::ToBase64String($ms.ToArray())"
      ].join("; ");
      const out = await runPowershell(script, 20000);
      return { ok:true, image:"data:image/png;base64," + out };
    }
    case "file": {
      const type = payload.type;
      const name = String(payload.name || "").replace(/[<>:|?"*]/g,"").trim();
      if(!name) throw new Error("nome de arquivo/pasta vazio");
      const base = String(payload.base || "").replace(/[<>:|?"*]/g,"").trim() || process.env.USERPROFILE;
      if(type === "mkdir"){
        const fs = require("fs"), path = require("path");
        const dir = path.join(base, name);
        fs.mkdirSync(dir, { recursive:true });
        return { ok:true, path: dir };
      }
      if(type === "write"){
        const fs = require("fs"), path = require("path");
        const file = path.join(base, name);
        fs.writeFileSync(file, String(payload.content || ""), "utf-8");
        return { ok:true, path: file };
      }
      throw new Error("tipo de arquivo inválido");
    }
    case "close": {
      let name = String(payload.name || "").replace(/[<>:|?"*]/g,"").trim();
      if(!name) throw new Error("programa não informado");
      if(!/\.exe$/i.test(name)) name += ".exe";
      const out = await runCmd('taskkill /IM "' + name + '" /F');
      return { ok:true, processo:name };
    }
    case "ps": {
      const cmd = String(payload.cmd || "").trim();
      if(!cmd) throw new Error("comando vazio");
      const out = await runPowershell(cmd, 20000);
      return { ok:true, saida: String(out).slice(0,2000) };
    }
    case "wifi": {
      const on = payload.on ? "enable" : "disable";
      const out = await runPowershell('netsh interface set interface "Wi-Fi" ' + on, 12000);
      return { ok:true, estado: on ? "ligado" : "desligado" };
    }
    case "frozen": {
      const script = "Get-Process -ErrorAction SilentlyContinue | Where-Object { try { -not $_.Responding } catch { $false } } | Select-Object -First 10 Name,Id | ConvertTo-Json -Compress";
      const out = await runPowershell(script, 15000);
      const data = JSON.parse(out || "[]");
      const arr = Array.isArray(data) ? data : [data];
      return { ok:true, travados: arr.filter(Boolean).map(p=>({ nome:p.Name, pid:p.Id })) };
    }
    case "list": {
      const fs = require("fs"), path = require("path");
      const dir = String(payload.dir || "").trim() || path.join(process.env.USERPROFILE, "Downloads");
      if(!fs.existsSync(dir)) throw new Error("pasta não encontrada: " + dir);
      const entries = fs.readdirSync(dir, { withFileTypes:true }).slice(0, 100)
        .map(e=>({ nome:e.name, pasta:e.isDirectory() }));
      return { ok:true, pasta:dir, itens:entries };
    }
    case "find": {
      const fs = require("fs"), path = require("path");
      const dir = String(payload.dir || "").trim() || path.join(process.env.USERPROFILE, "Downloads");
      const name = String(payload.name || "").toLowerCase();
      if(!name) throw new Error("nome de arquivo vazio");
      if(!fs.existsSync(dir)) throw new Error("pasta não encontrada: " + dir);
      const hits = [];
      const walk = d=>{
        if(hits.length >= 30) return;
        let list; try{ list = fs.readdirSync(d, { withFileTypes:true }); }catch(e){ return; }
        for(const e of list){
          if(hits.length >= 30) return;
          if(e.isDirectory()){ walk(path.join(d, e.name)); }
          else if(e.name.toLowerCase().includes(name)){ hits.push(path.join(d, e.name)); }
        }
      };
      walk(dir);
      return { ok:true, pasta:dir, hits };
    }
    case "dupes": {
      const fs = require("fs"), path = require("path"), crypto = require("crypto");
      const dir = String(payload.dir || "").trim() || path.join(process.env.USERPROFILE, "Downloads");
      if(!fs.existsSync(dir)) throw new Error("pasta não encontrada: " + dir);
      const sizes = {};
      const walk = d=>{
        let list; try{ list = fs.readdirSync(d, { withFileTypes:true }); }catch(e){ return; }
        for(const e of list){
          if(e.isDirectory()){ walk(path.join(d, e.name)); continue; }
          try{
            const p = path.join(d, e.name), st = fs.statSync(p);
            if(st.size < 1 || st.size > 100*1024*1024) continue;
            (sizes[st.size] = sizes[st.size] || []).push(p);
          }catch(e2){}
        }
      };
      walk(dir);
      const grupos = [];
      for(const key of Object.keys(sizes)){
        const arr = sizes[key];
        if(arr.length < 2) continue;
        const byHash = {};
        for(const p of arr){
          try{
            const h = crypto.createHash("md5");
            h.update(fs.readFileSync(p));
            const k = h.digest("hex");
            (byHash[k] = byHash[k] || []).push(p);
          }catch(e){}
        }
        for(const k of Object.keys(byHash)){
          if(byHash[k].length > 1) grupos.push(byHash[k]);
        }
      }
      return { ok:true, pasta:dir, grupos: grupos.slice(0, 20), total: grupos.length };
    }
    case "organize": {
      const fs = require("fs"), path = require("path");
      const dir = String(payload.dir || "").trim() || path.join(process.env.USERPROFILE, "Downloads");
      if(!fs.existsSync(dir)) throw new Error("pasta não encontrada: " + dir);
      const TYPES = {
        "Documentos":  /\.(docx?|txt|odt|rtf|xlsx?|pptx?|md|tex)$/i,
        "Imagens":     /\.(jpe?g|png|gif|bmp|webp|svg|heic|ico)$/i,
        "Videos":      /\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v)$/i,
        "PDFs":        /\.pdf$/i,
        "Audios":      /\.(mp3|wav|flac|ogg|aac|m4a)$/i,
        "Programas":   /\.(exe|msi|appx|bat|cmd)$/i,
        "Compactados": /\.(zip|rar|7z|tar|gz)$/i
      };
      const files = fs.readdirSync(dir, { withFileTypes:true }).filter(e=>e.isFile());
      const moved = {}; let count = 0;
      for(const e of files){
        let target = "Outros";
        for(const [cat, re] of Object.entries(TYPES)){
          if(re.test(e.name)){ target = cat; break; }
        }
        const targetDir = path.join(dir, target);
        fs.mkdirSync(targetDir, { recursive:true });
        try{
          fs.renameSync(path.join(dir, e.name), path.join(targetDir, e.name));
          moved[target] = (moved[target] || 0) + 1; count++;
        }catch(e2){}
      }
      return { ok:true, pasta:dir, movidos:count, porCategoria: moved };
    }
    case "backup": {
      const fs = require("fs"), path = require("path");
      const dir = String(payload.dir || "").trim() || path.join(process.env.USERPROFILE, "Downloads");
      if(!fs.existsSync(dir)) throw new Error("pasta não encontrada: " + dir);
      const stamp = new Date().toISOString().slice(0,10).replace(/-/g,"");
      const dest = path.join(path.dirname(dir), path.basename(dir) + "_backup_" + stamp);
      const copy = (s,d)=>{
        fs.mkdirSync(d, { recursive:true });
        for(const e of fs.readdirSync(s, { withFileTypes:true })){
          const sp = path.join(s, e.name), dp = path.join(d, e.name);
          if(e.isDirectory()) copy(sp, dp);
          else { try{ fs.copyFileSync(sp, dp); }catch(err){} }
        }
      };
      copy(dir, dest);
      return { ok:true, origem:dir, destino:dest };
    }
    case "pdf": {
      const fs = require("fs"), path = require("path");
      const title = String(payload.title || "APOLLO").slice(0, 80);
      const text = String(payload.text || "").slice(0, 3000);
      const outPath = path.join(process.env.USERPROFILE || ".", "APOLLO_" + Date.now() + ".pdf");
      const latin = s => Buffer.from(s, "utf-8").toString("latin1");
      const esc = s => s.replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)").replace(/\r/g,"");
      const body = [];
      body.push("BT /F1 16 Tf 50 770 Td (" + esc(latin(title)) + ") Tj ET");
      let y = 742;
      String(text).split("\n").forEach(line=>{
        const segs = line.match(/.{1,88}/g) || [""];
        segs.forEach(seg=>{ if(y > 50){ body.push("BT /F1 10 Tf 50 " + y + " Td (" + esc(latin(seg)) + ") Tj ET"); } y -= 13; });
      });
      const stream = body.join("\n");
      const objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
      ];
      let pdf = "%PDF-1.4\n";
      const offsets = [];
      objs.forEach((o,i)=>{ offsets.push(pdf.length); pdf += (i+1) + " 0 obj " + o + "\nendobj\n"; });
      const xrefStart = pdf.length;
      pdf += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
      offsets.forEach(off => pdf += String(off).padStart(10,"0") + " 00000 n \n");
      pdf += "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF";
      fs.writeFileSync(outPath, pdf, "binary");
      return { ok:true, path: outPath };
    }
    default:
      throw new Error("ação desconhecida: " + action);
  }
}

function handlePc(req, res){
  let body = "";
  req.on("data", d=> body += d);
  req.on("end", async ()=>{
    let payload = {};
    try{ payload = JSON.parse(body || "{}"); }catch(e){ return sendJSON(res, 400, { erro:"JSON inválido." }); }
    const { action, ...rest } = payload;
    if(!action) return sendJSON(res, 400, { erro:"Ação obrigatória." });
    try{
      const result = await pcAction(action, rest);
      sendJSON(res, 200, result);
    }catch(err){
      console.log("[pc] " + action + " → erro:", err.message);
      sendJSON(res, 422, { ok:false, erro: err.message || "Falha ao executar ação." });
    }
  });
}

function handleSystem(req, res){
  getSystemStats()
    .then(data=> sendJSON(res, 200, Object.assign({ ok:true, ts: Date.now() }, data)))
    .catch(err=> sendJSON(res, 502, { ok:false, erro: err.message || "Falha ao ler sistema." }));
}

/* ══════════════════════════════════════════════════════════════════
   PESQUISA WEB + LEITURA DE PÁGINAS
   /search?q=...  → Wikipedia (pt/en) + DuckDuckGo Lite
   /fetch?url=... → texto limpo de uma página http(s)
   ══════════════════════════════════════════════════════════════════ */
function fetchTextUrl(url, timeoutMs){
  return new Promise((resolve, reject)=>{
    fetchWithRedirects(url, 3, (err, r)=>{
      if(err) return reject(err);
      if(!r || r.status < 200 || r.status >= 400) return reject(new Error("HTTP " + (r && r.status)));
      resolve(r.body);
    });
  });
}

async function webSearch(query){
  const out = [];
  for(const lang of ["pt", "en"]){
    try{
      const host = lang + ".wikipedia.org";
      const url = "https://" + host + "/w/api.php?action=query&list=search&srsearch=" + encodeURIComponent(query) + "&format=json&srlimit=4";
      const data = JSON.parse(await fetchTextUrl(url));
      (data.query && data.query.search || []).forEach(h=>{
        out.push({
          fonte:"wiki",
          titulo: stripHtml(h.title).slice(0,160),
          resumo: stripHtml(h.snippet).slice(0,260),
          link: "https://" + host + "/wiki/" + encodeURIComponent(h.title.replace(/ /g,"_"))
        });
      });
    }catch(e){}
  }
  try{
    const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=pt-BR&gl=BR&ceid=BR:pt-pt";
    const xml = await fetchTextUrl(url);
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    items.slice(0,5).forEach(it=>{
      const block = it[1];
      const title = (block.match(/<title>(.*?)<\/title>/) || [,""])[1];
      const link = (block.match(/<link>(.*?)<\/link>/) || [,""])[1];
      const desc = (block.match(/<description>(.*?)<\/description>/) || [,""])[1];
      out.push({
        fonte:"news",
        titulo: stripHtml(title).slice(0,160),
        resumo: stripHtml(desc).replace(/&amp;/g,"&").slice(0,280),
        link: stripHtml(link).trim()
      });
    });
  }catch(e){}
  return out.slice(0, 12);
}

function handleSearch(req, res, parsedUrl){
  const q = (parsedUrl.searchParams.get("q") || "").trim();
  if(!q) return sendJSON(res, 400, { erro:"Consulta vazia." });
  webSearch(q)
    .then(results=> sendJSON(res, 200, { ok:true, query:q, results }))
    .catch(err=> sendJSON(res, 502, { ok:false, erro: err.message }));
}

function handleFetch(req, res, parsedUrl){
  const url = (parsedUrl.searchParams.get("url") || "").trim();
  if(!/^https?:\/\//i.test(url)) return sendJSON(res, 400, { erro:"URL inválida." });
  fetchTextUrl(url)
    .then(body=>{
      const texto = stripHtml(body).replace(/\s+/g," ").trim().slice(0, 14000);
      sendJSON(res, 200, { ok:true, url, texto });
    })
    .catch(err=> sendJSON(res, 502, { ok:false, erro: err.message }));
}

/* ---------- SERVIDOR HTTP ---------- */
const server = http.createServer((req, res)=>{
  const parsedUrl = new URL(req.url, "http://" + HOST + ":" + PORT);

  if(req.method === "OPTIONS"){
    return send(res, 204, "");
  }
  if(req.method === "GET" && parsedUrl.pathname === "/proxy"){
    return handleProxy(req, res, parsedUrl);
  }
  if(req.method === "POST" && parsedUrl.pathname === "/emails"){
    return handleEmails(req, res);
  }
  if(req.method === "GET" && parsedUrl.pathname === "/system"){
    return handleSystem(req, res);
  }
  if(req.method === "GET" && parsedUrl.pathname === "/search"){
    return handleSearch(req, res, parsedUrl);
  }
  if(req.method === "GET" && parsedUrl.pathname === "/fetch"){
    return handleFetch(req, res, parsedUrl);
  }
  if(req.method === "POST" && parsedUrl.pathname === "/pc"){
    return handlePc(req, res);
  }
  if((req.method === "POST") && parsedUrl.pathname === "/ai/chat"){
    return handleAiChat(req, res);
  }
  if(req.method === "GET" && parsedUrl.pathname === "/ai/status"){
    return ollamaChat([{ role:"user", content:"ping" }], "", (err)=>{
      sendJSON(res, 200, { ollama: !err, model: OLLAMA_MODEL });
    });
  }
  if((req.method === "GET" || req.method === "HEAD") && (parsedUrl.pathname === "/" || parsedUrl.pathname === "/app")){
    try{
      const html = fs.readFileSync(HTML_FILE);
      send(res, 200, html, { "content-type":"text/html; charset=utf-8", "cache-control":"no-store" });
    }catch(err){
      sendJSON(res, 500, { erro:"Não consegui ler Apollo_AI.html: " + err.message });
    }
    return;
  }
  // compatibilidade com atalhos antigos
  if(req.method === "GET" && (parsedUrl.pathname === "/JARVIS_v6.html" || parsedUrl.pathname === "/jarvis_v6.html")){
    res.writeHead(302, { Location:"/v6" }); res.end(); return;
  }
  if(req.method === "GET" && parsedUrl.pathname === "/JARVIS_HUD.html"){
    res.writeHead(302, { Location:"/" }); res.end(); return;
  }
  if((req.method === "GET" || req.method === "HEAD") && parsedUrl.pathname === "/v6"){
    try{
      const html = fs.readFileSync(HTML_V6);
      send(res, 200, html, { "content-type":"text/html; charset=utf-8", "cache-control":"no-store" });
    }catch(err){
      sendJSON(res, 500, { erro:"Não consegui ler Apollo_AI.html: " + err.message });
    }
    return;
  }
  if((req.method === "GET" || req.method === "HEAD") && parsedUrl.pathname.startsWith("/apollo_assets/")){
    const assetsRoot = path.join(__dirname, "apollo_assets");
    const filePath = path.join(assetsRoot, path.normalize(parsedUrl.pathname).replace(/^[/\\]*apollo_assets[/\\]?/, ""));
    if(!filePath.startsWith(assetsRoot + path.sep)){
      sendJSON(res, 403, { erro:"Acesso negado." }); return;
    }
    fs.readFile(filePath, (err, data)=>{
      if(err){ sendJSON(res, 404, { erro:"Arquivo não encontrado: " + parsedUrl.pathname }); return; }
      const ext = path.extname(filePath).toLowerCase();
      const mime = {
        ".css":"text/css; charset=utf-8",
        ".js":"text/javascript; charset=utf-8",
        ".mjs":"text/javascript; charset=utf-8",
        ".json":"application/json; charset=utf-8",
        ".png":"image/png",
        ".jpg":"image/jpeg",
        ".jpeg":"image/jpeg",
        ".gif":"image/gif",
        ".svg":"image/svg+xml",
        ".webp":"image/webp",
        ".ico":"image/x-icon",
        ".woff":"font/woff",
        ".woff2":"font/woff2",
        ".ttf":"font/ttf",
        ".mp3":"audio/mpeg",
        ".wav":"audio/wav"
      };
      send(res, 200, data, { "content-type": mime[ext] || "application/octet-stream", "cache-control":"no-store" });
    });
    return;
  }
  if(req.method === "GET" && parsedUrl.pathname === "/health"){
    return send(res, 200, "Antena do Sexta-Feira online.", { "content-type":"text/plain; charset=utf-8" });
  }
  if(req.method === "GET" && parsedUrl.pathname === "/favicon.ico"){
    return send(res, 204, "");
  }
  sendJSON(res, 404, { erro:"Rota não encontrada." });
});

server.on("error", (err)=>{
  if(err.code === "EADDRINUSE"){
    console.error("❌ A porta " + PORT + " já está em uso. Feche o outro processo (ou reinicie o terminal) e tente de novo.");
  } else {
    console.error("❌ Erro na antena:", err.message);
  }
  process.exit(1);
});

server.listen(PORT, HOST, ()=>{
  console.log("⚡ ANTENA DO APOLLO ONLINE — porta " + PORT + ".");
  console.log("🌐 ABRA A INTERFACE EM: http://127.0.0.1:" + PORT + "  (microfone funciona nesse endereço)");
  console.log("🖥 Ponte PC ativa: /system (métricas) e /pc (controle) via PowerShell.");
});
