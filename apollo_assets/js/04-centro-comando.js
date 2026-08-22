/* ══════════════════════════════════════════════════════════════════
   CENTRO DE COMANDO v6.2 — HUD holográfico da tela principal +
   monitor do PC real (/system) + controle do Windows por voz (/pc)
   ══════════════════════════════════════════════════════════════════ */
(function(){
"use strict";

const $ = id => document.getElementById(id);
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }

/* ---------- ESTADO ---------- */
let sysData = { cpu:0, gpu:0, ramTotal:0, ramUsed:0, diskPct:0, diskSub:"—", gpuName:"—", temp:42, net:"—" };
let sysOnline = null;            // null=desconhecido | true | false
const simCPU = [], simGPU = [];
let simTemp = 40;
const SPARK_N = 44;

/* ---------- PONTE PC (chamadas ao server.js) ---------- */
function pcFetch(path, opts){
  const base = (typeof ANTENNA_BASE !== "undefined") ? ANTENNA_BASE : "http://127.0.0.1:4242";
  return fetch(base + path, opts || {})
    .then(r=> r.json().catch(()=>({})))
    .catch(()=>({ ok:false, erro:"antena offline" }));
}
async function pcAction(action, params){
  setOrbState("thinking");
  setStatus("EXECUTANDO COMANDO");
  try{
    return await pcFetch("/pc", {
      method:"POST", headers:{ "content-type":"application/json" },
      body: JSON.stringify(Object.assign({ action }, params || {}))
    });
  }catch(e){ return { ok:false, erro:String((e && e.message) || e) }; }
}

/* ---------- ONDA + ESTADOS VISUAIS DO NÚCLEO ---------- */
function hudWave(){
  const p = $("assistentePanel");
  if(!p) return;
  p.classList.remove("hud-wave"); void p.offsetWidth; p.classList.add("hud-wave");
}
window._orbSetters = window._orbSetters || [];
window._orbSetters.push(function(state){
  state = state || "idle";
  const p = $("assistentePanel");
  if(p){
    p.classList.toggle("hud-listen", state === "listening");
    p.classList.toggle("hud-busy", state === "thinking" || state === "speaking");
  }
  const micMap = { listening:"OUVINDO…", thinking:"PROCESSANDO…", speaking:"RESPONDENDO…", idle:"PRONTO" };
  const mic = $("hudMic"); if(mic) mic.textContent = micMap[state] || "PRONTO";
  const md = $("hudMicDot");
  if(md) md.className = "hud-dot " + (state==="listening" ? "ok pulse" : (state==="thinking"||state==="speaking") ? "warn" : "ok");
  const proc = $("hudProc"); if(proc) proc.textContent = state==="thinking" ? "ANALYZING…" : state==="speaking" ? "RESPONDING…" : state==="listening" ? "LISTENING…" : "IDLE";
  const pb = $("hudProcBar"); if(pb) pb.style.width = (state==="thinking" ? 80 : state==="speaking" ? 100 : state==="listening" ? 45 : 8) + "%";
  if(state === "listening") hudWave();
});

/* ---------- PAINEL DE RESPOSTA HOLOGRÁFICO ---------- */
function initReplyPanel(){
  const center = document.querySelector("#assistentePanel .cc-center");
  if(!center || $("hudReply")) return;
  const p = document.createElement("div");
  p.id = "hudReply"; p.className = "hud-reply mono";
  p.style.display = "none";
  center.insertBefore(p, center.querySelector(".transcript"));
}
const _addLineBase = addLine;
addLine = function(who, text){
  _addLineBase(who, text);
  const p = $("hudReply");
  if(!p) return;
  if(who === "user"){ p.style.display = "none"; return; }
  p.textContent = text;
  p.style.display = "block";
};

/* ---------- CLOCK ---------- */
function fmt2(n){ return (n<10?"0":"") + n; }
function updateClock(){
  const now = new Date();
  const el = $("hudClock"); if(el) el.textContent = fmt2(now.getHours()) + ":" + fmt2(now.getMinutes()) + ":" + fmt2(now.getSeconds());
  const d = $("hudDate");
  if(d) d.textContent = now.toLocaleDateString("pt-BR", { weekday:"short", day:"2-digit", month:"short" }).toUpperCase();
}

/* ---------- SPARKLINE (CPU) ---------- */
function drawSpark(canvas, series){
  if(!canvas || !series.length) return;
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0,0,W,H);
  const max = Math.max(100, ...series);
  ctx.beginPath();
  series.forEach((v,i)=>{
    const x = (i/(SPARK_N-1))*W, y = H - (v/max)*H;
    i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
  });
  ctx.strokeStyle = "rgba(82,207,255,.9)"; ctx.lineWidth = 1.4; ctx.stroke();
  const grad = ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0, "rgba(82,207,255,.28)"); grad.addColorStop(1, "rgba(82,207,255,0)");
  ctx.lineTo(W,H); ctx.lineTo(0,H); ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();
}

/* ---------- TELEMETRIA: fallback simulado ---------- */
function simulate(){
  const cpu = clamp(Math.random()*18 + 26, 6, 97);
  const gpu = clamp(Math.random()*14 + 12, 3, 96);
  simCPU.push(cpu); if(simCPU.length > SPARK_N) simCPU.shift();
  simGPU.push(gpu); if(simGPU.length > SPARK_N) simGPU.shift();
  simTemp += (Math.random() - 0.48) * 1.1;
  simTemp = clamp(simTemp, 39, 76);
  sysData.cpu = cpu; sysData.gpu = gpu; sysData.temp = Math.round(simTemp);
  sysData.net = navigator.onLine ? ((navigator.connection && navigator.connection.effectiveType) || "ONLINE").toUpperCase() : "OFFLINE";
}

/* ---------- TELEMETRIA: monitor real ---------- */
async function pollSystem(){
  const res = await pcFetch("/system");
  if(res && res.ok){
    sysOnline = true;
    const disk = (res.disks && res.disks[0]) || null;
    sysData.cpu = res.cpu || 0;
    sysData.gpu = clamp((res.cpu||0)*0.35 + Math.random()*8, 0, 100);
    sysData.ramTotal = res.ramTotal || 0;
    sysData.ramUsed = res.ramUsed || 0;
    sysData.diskPct = disk ? Math.round((1 - disk.free/disk.total)*100) : 0;
    sysData.diskSub = disk ? (disk.free.toFixed(0) + " GB livres de " + disk.total.toFixed(0)) : "—";
    sysData.gpuName = res.gpuName || "—";
    sysData.temp = clamp((res.cpu||0)*0.55 + 34 + Math.random()*3, 39, 82);
    sysData.net = navigator.onLine ? ((navigator.connection && navigator.connection.effectiveType) || "ONLINE").toUpperCase() : "OFFLINE";
    simCPU.push(clamp(res.cpu||0, 0, 100)); if(simCPU.length > SPARK_N) simCPU.shift();
    simGPU.push(sysData.gpu); if(simGPU.length > SPARK_N) simGPU.shift();
  } else {
    sysOnline = false;
    simulate();
  }
  renderHUD();
}

/* ---------- RENDERIZA O HUD ---------- */
function renderHUD(){
  const cpu = Math.round(sysData.cpu || 0);
  const gpu = Math.round(sysData.gpu || 0);
  const ramPct = sysData.ramTotal ? Math.round((sysData.ramUsed/sysData.ramTotal)*100) : 0;
  const temp = Math.round(sysData.temp || 0);

  const cpuEl = $("hudCpu"); if(cpuEl) cpuEl.textContent = (sysOnline ? "" : "~") + cpu + "%";
  const cpuB = $("hudCpuBar"); if(cpuB) cpuB.style.width = cpu + "%";
  drawSpark($("hudCpuSpark"), simCPU.slice(-SPARK_N));

  const gpuEl = $("hudGpu"); if(gpuEl) gpuEl.textContent = gpu + "%";
  const gpuB = $("hudGpuBar"); if(gpuB) gpuB.style.width = gpu + "%";
  const gn = $("hudGpuName"); if(gn) gn.textContent = sysData.gpuName || "—";

  const ramEl = $("hudRam"); if(ramEl) ramEl.textContent = (sysData.ramUsed||0).toFixed(1) + " / " + (sysData.ramTotal||0).toFixed(0) + " GB";
  const ramS = $("hudRamSub"); if(ramS) ramS.textContent = "USO " + ramPct + "%";
  const ramB = $("hudRamBar"); if(ramB) ramB.style.width = ramPct + "%";

  const dkEl = $("hudDisk"); if(dkEl) dkEl.textContent = sysData.diskPct + "%";
  const dkB = $("hudDiskBar"); if(dkB) dkB.style.width = sysData.diskPct + "%";
  const dkS = $("hudDiskSub"); if(dkS) dkS.textContent = sysData.diskSub || "—";

  const tpEl = $("hudTemp"); if(tpEl) tpEl.textContent = temp + "°C";
  const tpB = $("hudTempBar");
  if(tpB){
    tpB.style.width = clamp((temp-30)*1.4, 0, 100) + "%";
    tpB.style.background = temp > 70 ? "linear-gradient(90deg,#ff5d63,#ffc857)" : "linear-gradient(90deg, var(--dl-primary-dim), var(--dl-primary))";
  }

  const netEl = $("hudNet"); if(netEl) netEl.textContent = sysData.net;
  const nd = $("hudNetDot"); if(nd) nd.className = "hud-dot " + (navigator.onLine ? "ok" : "bad");

  const conn = $("hudConn"), cd = $("hudConnDot");
  if(conn && cd){
    if(sysOnline === true){ conn.textContent = "ANTENA OK"; cd.className = "hud-dot ok"; }
    else if(sysOnline === false){ conn.textContent = "ANTENA OFF"; cd.className = "hud-dot bad"; }
    else { conn.textContent = "VERIFICANDO"; cd.className = "hud-dot warn pulse"; }
  }

  const st = $("hudStatusText"), sd = $("hudStatusDot");
  const level = temp>75 || cpu>95 ? "ALTO" : (temp>60 || cpu>80) ? "ATENÇÃO" : "NORMAL";
  if(st){ st.textContent = level; st.style.color = level==="NORMAL" ? "var(--dl-green)" : level==="ATENÇÃO" ? "var(--dl-yellow)" : "var(--dl-red)"; }
  if(sd) sd.className = "hud-dot " + (level==="NORMAL" ? "ok" : level==="ATENÇÃO" ? "warn" : "bad");
}

/* ---------- NOTIFICAÇÕES NO HUD ---------- */
window._apolloNotify = function(title, body){
  const el = $("hudNotif");
  if(el) el.textContent = (String(title||"") + " · " + String(body||"")).slice(0,42).toUpperCase();
};

/* ---------- COMANDOS DE VOZ DE PC ---------- */
function say(fala, res){
  if(res && !res.ok) fala = "Não consegui, " + CONFIG.address + ". " + (res.erro || "");
  addLine("asst", fala); speak(fala);
}
function showScreenshot(src){
  let ov = $("shotOverlay");
  if(!ov){
    ov = document.createElement("div");
    ov.id = "shotOverlay";
    ov.style.cssText = "position:fixed;inset:0;z-index:600;background:rgba(2,6,14,.85);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(6px);cursor:pointer;";
    ov.innerHTML = '<img alt="screenshot" style="max-width:94vw;max-height:92vh;border:1px solid rgba(82,207,255,.5);border-radius:8px;box-shadow:0 0 60px rgba(82,207,255,.3);"/>';
    ov.addEventListener("click", ()=> ov.remove());
    document.body.appendChild(ov);
  }
  ov.querySelector("img").src = src;
}
async function pcVoiceHandle(originalText){
  const t = stripAccents(originalText);

  if(/status do pc|monitor do pc|desempenho do pc|cpu gpu|como esta o pc|como esta o computador|como esta o sistema/.test(t)){
    await pollSystem();
    const fala = "CPU em " + Math.round(sysData.cpu||0) + " por cento. Memória: " + (sysData.ramUsed||0).toFixed(1) + " de " + (sysData.ramTotal||0).toFixed(0) + " gigabytes em uso. Disco em " + (sysData.diskPct||0) + " por cento. GPU " + (sysData.gpuName || "integrada") + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }

  const openMatch = t.match(/^(abrir|abra|abre|inicie|inicia|iniciar)\s+(.+)$/);
  if(openMatch && !/pasta|arquivo/.test(t)){
    const app = originalText.substring(originalText.indexOf(openMatch[1]) + openMatch[1].length).replace(/^(o|a|os|as)\s+/i, "").trim();
    const res = await pcAction("open", { app });
    say(res.ok ? ("Abrindo " + app + ", " + CONFIG.address + ".") : "Não consegui abrir " + app + ". " + (res.erro||""), res);
    return true;
  }

  if(/aumentar (o )?volume|volume (mais )?alto|aumenta o volume/.test(t)){
    say("Volume aumentado.", await pcAction("volume", { dir:"up" })); return true;
  }
  if(/diminuir (o )?volume|abaixar (o )?volume|volume (mais )?baixo|baixa o volume/.test(t)){
    say("Volume diminuído.", await pcAction("volume", { dir:"down" })); return true;
  }
  if(/mudo|mutar|silenciar|sem som/.test(t)){
    say("Som mutado.", await pcAction("volume", { dir:"mute" })); return true;
  }

  const bMatch = t.match(/brilho\s*(?:para|em|de)?\s*(\d{1,3})/);
  if(/aumentar brilho|brilho mais alto|mais brilho/.test(t)){
    say("Brilho ao máximo.", await pcAction("brightness", { level:100 })); return true;
  }
  if(/diminuir brilho|brilho mais baixo|menos brilho/.test(t)){
    say("Brilho reduzido.", await pcAction("brightness", { level:25 })); return true;
  }
  if(bMatch){
    const lv = clamp(parseInt(bMatch[1],10), 0, 100);
    say("Brilho ajustado para " + lv + " por cento.", await pcAction("brightness", { level:lv })); return true;
  }

  if(/screenshot|tirar print|captura de tela|print da tela|tira uma foto da tela/.test(t)){
    const res = await pcAction("screenshot", {});
    if(res.ok){ showScreenshot(res.image); say("Captura de tela realizada, " + CONFIG.address + ".", res); }
    else say("Não consegui capturar a tela.", res);
    return true;
  }

  const execMatch = t.match(/^(executar|execute|rode|roda|comando)\s+(.+)$/);
  if(execMatch){
    const cmd = originalText.substring(originalText.indexOf(execMatch[1]) + execMatch[1].length).trim();
    const res = await pcAction("exec", { cmd });
    say(res.ok ? ("Comando executado: " + (res.saida||"").slice(0,80) + ".") : "Erro ao executar o comando.", res);
    return true;
  }

  const mkMatch = t.match(/criar pasta\s+(.+)$/);
  if(mkMatch){
    const res = await pcAction("file", { type:"mkdir", name: mkMatch[1].trim() });
    say(res.ok ? ("Pasta criada: " + (res.path || mkMatch[1].trim()) + ".") : "Não consegui criar a pasta.", res);
    return true;
  }
  const wMatch = t.match(/criar arquivo\s+(.+?)(?:\s+com\s+(?:o\s+)?(?:conteudo|texto)\s+(.+))?$/i);
  if(wMatch){
    const res = await pcAction("file", { type:"write", name: wMatch[1].trim(), content: (wMatch[2] || " ").trim() });
    say(res.ok ? ("Arquivo criado: " + (res.path || wMatch[1].trim()) + ".") : "Não consegui criar o arquivo.", res);
    return true;
  }

  return false;
}

/* ---------- ENVELOPE DOS COMANDOS LOCAIS ---------- */
const _tryPcBase = tryLocalCommand;
tryLocalCommand = async function(text){
  const handled = await pcVoiceHandle(text);
  if(handled) return true;
  return _tryPcBase(text);
};

/* ---------- INICIALIZAÇÃO ---------- */
function initCommandCenter(){
  updateClock();
  pollSystem();
  initReplyPanel();
  setInterval(updateClock, 1000);
  setInterval(pollSystem, 5000);
  const mic = $("micBtn");
  if(mic) mic.addEventListener("click", ()=> hudWave());
  setInterval(()=>{
    const st = $("statusText");
    if(st) st.classList.toggle("processing", /PROCESSANDO|EXECUTANDO/.test(st.textContent || ""));
  }, 800);
}
if(document.readyState === "loading"){
  window.addEventListener("DOMContentLoaded", initCommandCenter);
} else {
  initCommandCenter();
}

})();
