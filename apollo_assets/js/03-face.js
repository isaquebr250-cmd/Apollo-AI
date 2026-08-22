/* ══════════════════════════════════════════════════════════════════
   TELA FACE 🛰 — cockpit em tela cheia, componente NOVO e AUTO-SUFICIENTE
   Usa os tokens da camada de design. Degrada com elegância se um hook
   do app não existir. Nunca quebra o app original.
   ══════════════════════════════════════════════════════════════════ */
(function(){
"use strict";

const FACE_CSS = `
#faceMode{
  position:fixed; inset:0; z-index:500; display:none; overflow:hidden;
  font-family:"Rajdhani","SF Mono",sans-serif; color:#eaf6ff;
  background:#030509;
}
#faceMode.on{ display:block; }
#faceMode .fm-bg{
  position:absolute; inset:0;
  background:
    radial-gradient(ellipse 1000px 700px at 50% 30%, rgba(82,207,255,.14), transparent 60%),
    radial-gradient(ellipse 800px 600px at 50% 100%, rgba(194,233,255,.10), transparent 55%),
    #030509;
}
#faceMode .fm-scan{
  position:absolute; inset:0; pointer-events:none; opacity:.15;
  background: repeating-linear-gradient(0deg, rgba(255,255,255,.06) 0px, transparent 1px, transparent 3px);
}
#faceMode .fm-aurora{
  position:absolute; inset:-20%; pointer-events:none; opacity:.35; filter:blur(40px);
  background: conic-gradient(from 0deg, rgba(82,207,255,.25), rgba(194,233,255,.2), transparent 40%, rgba(82,207,255,.2));
  animation: fmAuroraSpin 90s linear infinite;
}
@keyframes fmAuroraSpin{ to{ transform: rotate(360deg); } }
#faceMode .fm-corner{ position:absolute; width:34px; height:34px; border-color:#c2e9ff; opacity:.7; }
#faceMode .fm-corner.tl{ top:16px; left:16px; border-top:2px solid; border-left:2px solid; }
#faceMode .fm-corner.tr{ top:16px; right:16px; border-top:2px solid; border-right:2px solid; }
#faceMode .fm-corner.bl{ bottom:16px; left:16px; border-bottom:2px solid; border-left:2px solid; }
#faceMode .fm-corner.br{ bottom:16px; right:16px; border-bottom:2px solid; border-right:2px solid; }
#faceMode .fm-top{
  position:absolute; top:22px; left:60px; right:60px; display:flex; justify-content:space-between; align-items:flex-start;
}
#faceMode .fm-brand{
  font-family:"Orbitron",sans-serif; font-weight:900; letter-spacing:.3em; font-size:1.1rem;
  color:#52cfff; text-shadow: 0 0 20px rgba(82,207,255,.6);
}
#faceMode .fm-clock{ text-align:right; font-family:"Share Tech Mono",monospace; }
#faceMode .fm-clock .t{ font-size:1.6rem; font-variant-numeric:tabular-nums; color:#eaf6ff; }
#faceMode .fm-clock .d{ font-size:.7rem; letter-spacing:.15em; color:#93aac2; text-transform:uppercase; }
#faceMode .fm-center{
  position:absolute; left:50%; top:48%; transform:translate(-50%,-50%);
  display:flex; flex-direction:column; align-items:center; width:340px;
}
#faceMode .fm-orb-wrap{ position:relative; width:280px; height:280px; cursor:pointer; }
#faceMode .fm-orb-wrap canvas{ position:absolute; inset:0; width:100%; height:100%; }
#faceMode .fm-ring{ position:absolute; inset:0; border-radius:50%; }
#faceMode .fm-ring.r1{ background: conic-gradient(from 0deg, #52cfff, transparent 30%, #52cfff 60%, transparent 90%); mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px)); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px)); animation: fmSpin 9s linear infinite; opacity:.8;}
#faceMode .fm-ring.r2{ inset:20px; background: conic-gradient(from 90deg, #c2e9ff, transparent 25%, #c2e9ff 55%, transparent 85%); mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 2px)); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 2px)); animation: fmSpin 15s linear infinite reverse; opacity:.7; }
#faceMode .fm-ring.r3{ inset:44px; background: conic-gradient(from 180deg, #52cfff, transparent 20%, #c2e9ff 50%, transparent 80%); mask: radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.5px)); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 1.5px), #000 calc(100% - 1.5px)); animation: fmSpin 24s linear infinite; opacity:.6; }
#faceMode .fm-coil{
  position:absolute; inset:64px; border-radius:50%;
  background: repeating-conic-gradient(from 0deg, rgba(82,207,255,.9) 0deg 5deg, rgba(255,255,255,.05) 5deg 16deg);
  mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px));
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px));
  animation: fmSpin 12s linear infinite; opacity:.85;
}
#faceMode .fm-coil.c2{
  inset:80px;
  background: repeating-conic-gradient(from 0deg, rgba(194,233,255,.85) 0deg 7deg, rgba(255,255,255,.04) 7deg 18deg);
  mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
  animation: fmSpin 20s linear infinite reverse; opacity:.7;
}
@keyframes fmSpin{ to{ transform: rotate(360deg); } }
#faceMode .fm-core{
  position:absolute; left:50%; top:50%; width:76px; height:76px; margin:-38px 0 0 -38px; border-radius:50%;
  background: radial-gradient(circle at 35% 30%, #fff, #eafcff 35%, #52cfff 60%, #52cfff 95%);
  box-shadow: 0 0 60px 10px rgba(82,207,255,.6), inset 0 0 20px rgba(255,255,255,.5);
  animation: fmBreathe 4.5s ease-in-out infinite;
}
#faceMode .fm-core::after{
  content:""; position:absolute; inset:22%; border-radius:50%;
  background: radial-gradient(circle, #fff 0%, #dff6ff 45%, transparent 80%);
  animation: fmCorePulse 2.4s ease-in-out infinite;
}
@keyframes fmCorePulse{ 0%,100%{ transform:scale(1); opacity:.8;} 50%{ transform:scale(1.3); opacity:1;} }
@keyframes fmBreathe{ 0%,100%{ transform:scale(1); } 50%{ transform:scale(1.09); } }
#faceMode[data-s="listening"] .fm-ring{ animation-duration: 4s, 7s, 11s; }
#faceMode[data-s="thinking"] .fm-core{ animation-duration:.7s; }
#faceMode[data-s="speaking"] .fm-core{ animation-duration:1.1s; box-shadow:0 0 80px 16px rgba(82,207,255,.7); }
#faceMode .fm-statelabel{
  margin-top:26px; font-family:"Orbitron",sans-serif; letter-spacing:.35em; font-size:.85rem; color:#52cfff;
  text-shadow:0 0 14px rgba(82,207,255,.55);
}
#faceMode .fm-transcript{
  margin-top:14px; font-family:"Share Tech Mono",monospace; font-size:.82rem; color:#93aac2;
  text-align:center; min-height:20px; max-width:520px; padding:0 12px;
}
#faceMode .fm-hud{
  position:absolute; top:110px; bottom:70px; width:230px; display:flex; flex-direction:column; gap:14px;
  overflow:hidden;
}
#faceMode .fm-hud.left{ left:24px; } #faceMode .fm-hud.right{ right:24px; }
#faceMode .fm-panel{
  background: rgba(8,20,34,.5); border:1px solid rgba(120,215,255,.28); border-radius:8px; padding:12px;
  backdrop-filter: blur(10px);
  clip-path: polygon(0 10px, 10px 0, calc(100% - 10px) 0, 100% 10px, 100% calc(100% - 10px), calc(100% - 10px) 100%, 10px 100%, 0 calc(100% - 10px));
}
#faceMode .fm-panel h4{
  font-family:"Orbitron",sans-serif; font-size:.62rem; letter-spacing:.15em; color:#c2e9ff; margin-bottom:8px; text-transform:uppercase;
}
#faceMode .fm-vital{ display:flex; align-items:center; gap:8px; margin-bottom:6px; font-family:"Share Tech Mono",monospace; font-size:.68rem; color:#93aac2; }
#faceMode .fm-vital .bar{ flex:1; height:4px; background:rgba(255,255,255,.08); border-radius:2px; overflow:hidden; }
#faceMode .fm-vital .bar i{ display:block; height:100%; background:linear-gradient(90deg,#52cfff,#c2e9ff); width:0%; transition: width .4s ease; }
#faceMode .fm-status-line{ display:flex; align-items:center; gap:7px; font-size:.68rem; font-family:"Share Tech Mono",monospace; color:#93aac2; margin-bottom:6px; }
#faceMode .fm-dot{ width:7px; height:7px; border-radius:50%; background:#56698a; flex-shrink:0; }
#faceMode .fm-dot.ok{ background:#2ee6a6; box-shadow:0 0 6px #2ee6a6; }
#faceMode .fm-dot.warn{ background:#ffc857; box-shadow:0 0 6px #ffc857; }
#faceMode .fm-log{ font-family:"Share Tech Mono",monospace; font-size:.62rem; color:#56698a; line-height:1.6; max-height:160px; overflow:hidden; }
#faceMode .fm-log .l{ color:#7fd6ff; }
#faceMode .fm-feed-item{ font-size:.68rem; color:#c9ecff; margin-bottom:7px; line-height:1.4; font-family:"Rajdhani",sans-serif; }
#faceMode .fm-ticker{
  position:absolute; left:0; right:0; bottom:20px; text-align:center;
  font-family:"Share Tech Mono",monospace; font-size:.72rem; letter-spacing:.1em; color:#93aac2;
}
#faceMode .fm-ticker b{ color:#52cfff; }
#faceMode .fm-hint{
  position:absolute; bottom:20px; right:24px; font-family:"Share Tech Mono",monospace; font-size:.6rem; color:#3d4d68; letter-spacing:.08em;
}
@media (max-width:900px){
  #faceMode .fm-hud{ display:none; }
  #faceMode .fm-top{ left:20px; right:20px; }
  #faceMode .fm-center{ width:80vw; }
  #faceMode .fm-orb-wrap{ width:220px; height:220px; }
}
@media (prefers-reduced-motion: reduce){
  #faceMode .fm-aurora, #faceMode .fm-ring, #faceMode .fm-core{ animation:none !important; }
}
`;

function buildFaceDOM(){
  const style = document.createElement("style");
  style.textContent = FACE_CSS;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "faceMode";
  root.setAttribute("data-s","idle");
  root.innerHTML = `
    <div class="fm-bg"></div>
    <div class="fm-aurora"></div>
    <div class="fm-scan"></div>
    <div class="fm-corner tl"></div><div class="fm-corner tr"></div>
    <div class="fm-corner bl"></div><div class="fm-corner br"></div>
    <div class="fm-top">
      <div class="fm-brand">A.P.O.L.L.O.</div>
      <div class="fm-clock"><div class="t" id="fmClockTime">--:--:--</div><div class="d" id="fmClockDate">—</div></div>
    </div>
    <div class="fm-center">
      <div class="fm-orb-wrap" id="fmOrbWrap">
        <canvas id="fmCanvas" width="280" height="280"></canvas>
        <div class="fm-ring r1"></div><div class="fm-ring r2"></div><div class="fm-ring r3"></div>
        <div class="fm-coil"></div><div class="fm-coil c2"></div>
        <div class="fm-core"></div>
      </div>
      <div class="fm-statelabel" id="fmStateLabel">ONLINE</div>
      <div class="fm-transcript" id="fmTranscript">aguardando comando…</div>
    </div>
    <div class="fm-hud left">
      <div class="fm-panel"><h4>Vitals</h4><div id="fmVitals"></div></div>
      <div class="fm-panel"><h4>Status</h4><div id="fmStatus"></div></div>
    </div>
    <div class="fm-hud right">
      <div class="fm-panel"><h4>Logs</h4><div class="fm-log" id="fmLogs"></div></div>
      <div class="fm-panel"><h4>Feeds</h4><div id="fmFeeds"></div></div>
    </div>
    <div class="fm-ticker" id="fmTicker">₿ carregando… </div>
    <div class="fm-hint">F sai · ESC fecha · D desliga · clique no núcleo pra falar</div>
  `;
  // GOTCHA: reparenta pro body no load, senão pode nascer dentro de aba escondida
  document.body.appendChild(root);
  return root;
}

let faceRoot = null;
let rafId = null;
let panelIntervalId = null;
let clockIntervalId = null;
let angle = 0;
let fpsLast = performance.now();
let fpsFrames = 0;
let fpsValue = 60;
const logLines = [];

function safeCall(fn){ try{ return fn(); }catch(e){ return undefined; } }

function pushLog(text){
  const ts = new Date().toTimeString().slice(0,8);
  logLines.push('<span class="l">['+ts+']</span> '+text);
  if(logLines.length > 12) logLines.shift();
  const el = document.getElementById("fmLogs");
  if(el) el.innerHTML = logLines.join("<br>");
}

function updateClock(){
  const now = new Date();
  const t = document.getElementById("fmClockTime");
  const d = document.getElementById("fmClockDate");
  if(t) t.textContent = now.toLocaleTimeString("pt-BR");
  if(d){
    const dias = ["domingo","segunda-feira","terça-feira","quarta-feira","quinta-feira","sexta-feira","sábado"];
    d.textContent = dias[now.getDay()] + " · " + now.toLocaleDateString("pt-BR");
  }
}

function updateVitals(){
  const wrap = document.getElementById("fmVitals");
  if(!wrap) return;
  let rows = "";
  rows += vitalRow("FPS", Math.min(100, Math.round(fpsValue)), fpsValue.toFixed(0));
  const mem = safeCall(()=> performance.memory);
  if(mem){
    const pct = Math.round((mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 100);
    rows += vitalRow("HEAP", pct, pct+"%");
  }
  const data = safeCall(()=> window.DATA) || {};
  if(typeof data.emails === "number") rows += vitalRow("E-MAILS", Math.min(100, data.emails*4), String(data.emails));
  if(typeof data.agenda === "number") rows += vitalRow("AGENDA", Math.min(100, data.agenda*8), String(data.agenda));
  if(typeof data.notes === "number") rows += vitalRow("NOTAS", Math.min(100, data.notes*10), String(data.notes));
  wrap.innerHTML = rows;
}
function vitalRow(label, pct, valueText){
  return '<div class="fm-vital"><span style="width:52px;">'+label+'</span><span class="bar"><i style="width:'+Math.max(0,Math.min(100,pct))+'%"></i></span><span>'+valueText+'</span></div>';
}

function updateStatus(){
  const wrap = document.getElementById("fmStatus");
  if(!wrap) return;
  const data = safeCall(()=> window.DATA) || {};
  const antennaOk = data.antennaOnline === true;
  const antennaKnown = data.antennaOnline !== null && data.antennaOnline !== undefined;
  const voiceOk = !!(window.speechSynthesis && (window.SpeechRecognition || window.webkitSpeechRecognition));
  const emailsOk = typeof data.emails === "number" && data.emails >= 0;
  const newsOk = Array.isArray(data.news_headlines) && data.news_headlines.length > 0;
  let html = "";
  html += statusLine("Antena", antennaKnown ? (antennaOk?"ok":"warn") : "warn", antennaKnown ? (antennaOk?"ONLINE":"OFFLINE") : "—");
  html += statusLine("Voz", voiceOk?"ok":"warn", voiceOk?"PRONTA":"INDISPONÍVEL");
  html += statusLine("E-mails", emailsOk?"ok":"warn", emailsOk?(""+data.emails):"—");
  html += statusLine("Notícias", newsOk?"ok":"warn", newsOk?"SINCRONIZADO":"STANDBY");
  wrap.innerHTML = html;
}
function statusLine(label, cls, val){
  return '<div class="fm-status-line"><span class="fm-dot '+cls+'"></span>'+label+': '+val+'</div>';
}

function updateFeeds(){
  const wrap = document.getElementById("fmFeeds");
  if(!wrap) return;
  const data = safeCall(()=> window.DATA) || {};
  const items = Array.isArray(data.news_headlines) ? data.news_headlines : [];
  wrap.innerHTML = items.length
    ? items.map(t=>'<div class="fm-feed-item">▸ '+String(t).slice(0,70)+'</div>').join("")
    : '<div class="fm-feed-item" style="color:#56698a;">aguardando sync…</div>';
}

async function updateTicker(){
  const el = document.getElementById("fmTicker");
  if(!el) return;
  const data = safeCall(()=> window.DATA) || {};
  const acao = typeof data.emailsAction === "number" ? data.emailsAction : "—";
  let btcTxt = "—";
  try{
    const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,brl");
    if(r.ok){
      const j = await r.json();
      if(j.bitcoin) btcTxt = "$" + Math.round(j.bitcoin.usd).toLocaleString("pt-BR") + " · R$" + Math.round(j.bitcoin.brl).toLocaleString("pt-BR");
    }
  }catch(e){}
  let climaTxt = "";
  try{
    const c = await getWeatherCompact();
    if(c) climaTxt = " · clima: " + c;
  }catch(e){}
  const t = new Date().toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" });
  el.innerHTML = '<b>'+t+'</b> &nbsp;·&nbsp; ₿ <b>'+btcTxt+'</b>'+climaTxt+' &nbsp;·&nbsp; e-mails de ação: <b>'+acao+'</b>';
}

/* ---------- canvas: esfera fibonacci que pulsa/reage a áudio ---------- */
function drawSphere(canvas, t){
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height, cx = w/2, cy = h/2, R = w*0.36;
  ctx.clearRect(0,0,w,h);

  let audioLevel = 0;
  const getAudio = window._apolloAudioLevel || window._micLevel;
  if(typeof getAudio === "function"){ audioLevel = safeCall(()=> getAudio()) || 0; }
  else { audioLevel = 0.15 + Math.sin(t/600)*0.12; } // pulso demo suave

  const N = 260;
  angle += 0.0032;
  for(let i=0;i<N;i++){
    const y = 1 - (i/(N-1))*2;
    const radiusAtY = Math.sqrt(1 - y*y);
    const theta = 2.399963 * i + angle;
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;
    const pulse = 1 + audioLevel*0.35;
    const px = cx + x*R*pulse;
    const py = cy + y*R*pulse*0.94;
    const depth = (z+1)/2;
    const size = 0.6 + depth*1.7;
    const alpha = 0.15 + depth*0.55;
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI*2);
    ctx.fillStyle = "rgba(140,220,255,"+alpha.toFixed(2)+")";
    ctx.fill();
  }
}

function raf(){
  fpsFrames++;
  const now = performance.now();
  if(now - fpsLast >= 1000){ fpsValue = fpsFrames * 1000/(now-fpsLast); fpsFrames=0; fpsLast=now; }
  const canvas = document.getElementById("fmCanvas");
  if(canvas) drawSphere(canvas, now);
  rafId = requestAnimationFrame(raf);
}

/* ---------- registro no roteador de estado do orb (se existir) ---------- */
window._orbSetters = window._orbSetters || [];
window._orbSetters.push(function(state){
  if(!faceRoot) return;
  const map = { idle:"ONLINE", listening:"OUVINDO", thinking:"PROCESSANDO", speaking:"FALANDO" };
  faceRoot.setAttribute("data-s", state || "idle");
  const label = document.getElementById("fmStateLabel");
  if(label) label.textContent = map[state] || "ONLINE";
});

/* ---------- transcript (wrap defensivo, caso já exista) ---------- */
(function(){
  const original = window._apolloFeedPush;
  window._apolloFeedPush = function(text, who){
    if(typeof original === "function") safeCall(()=> original(text, who));
    const el = document.getElementById("fmTranscript");
    if(el) el.textContent = text;
    pushLog((who==="user" ? "VOCÊ" : "APOLLO") + ": " + String(text).slice(0,60));
  };
})();

/* ---------- ativação / atalhos ---------- */
window.faceModeToggle = function(force){
  if(!faceRoot) faceRoot = buildFaceDOM();
  const shouldOpen = typeof force === "boolean" ? force : !faceRoot.classList.contains("on");
  if(shouldOpen){
    faceRoot.classList.add("on");
    updateClock(); updateVitals(); updateStatus(); updateFeeds(); updateTicker();
    clockIntervalId = setInterval(updateClock, 1000);
    panelIntervalId = setInterval(()=>{
      if(!faceRoot.classList.contains("on")) return;
      updateVitals(); updateStatus(); updateFeeds();
    }, 15000);
    const tickerInterval = setInterval(()=>{ if(faceRoot.classList.contains("on")) updateTicker(); else clearInterval(tickerInterval); }, 60000);
    if(!rafId) raf();
    pushLog("núcleo sincronizado");
    setTimeout(()=> pushLog("varredura concluída"), 600);
  } else {
    faceRoot.classList.remove("on");
    if(rafId){ cancelAnimationFrame(rafId); rafId = null; }
    if(clockIntervalId) clearInterval(clockIntervalId);
    if(panelIntervalId) clearInterval(panelIntervalId);
  }
};

document.addEventListener("keydown", (e)=>{
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  if(tag === "INPUT" || tag === "TEXTAREA") return;
  if(e.key === "f" || e.key === "F"){ window.faceModeToggle(); }
  else if(e.key === "Escape"){ window.faceModeToggle(false); }
  else if(e.key === "d" || e.key === "D"){ shutdown(); }
});

window.addEventListener("load", ()=>{
  faceRoot = buildFaceDOM();

  document.getElementById("fmOrbWrap").addEventListener("click", ()=>{
    if(typeof window.toggleListening === "function") safeCall(()=> window.toggleListening());
  });

  if(location.search.includes("face=1")){
    window.faceModeToggle(true);
  }

  // modo "tela de entrada": abre a FACE após ativar o app, se a tela for larga e o usuário não desligou
  const activateBtn = document.getElementById("activateBtn");
  if(activateBtn){
    activateBtn.addEventListener("click", ()=>{
      const entryOff = localStorage.getItem("hub_face_entry") === "0";
      if(window.innerWidth > 900 && !entryOff){
        setTimeout(()=> window.faceModeToggle(true), 700);
      }
    });
  }
});

})();
