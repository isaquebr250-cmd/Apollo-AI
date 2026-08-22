(function(){
"use strict";

/* ============ MIGRAÇÃO APOLLO — preserva dados salvos como "jarvis_*" ============ */
try{
  if(!localStorage.getItem("apollo_migrated")){
    for(let i = localStorage.length - 1; i >= 0; i--){
      const k = localStorage.key(i);
      if(k && k.indexOf("jarvis_") === 0){
        const nk = "apollo_" + k.slice(7);
        if(!localStorage.getItem(nk)) localStorage.setItem(nk, localStorage.getItem(k));
      }
    }
    localStorage.setItem("apollo_migrated", "1");
  }
}catch(e){}

/* ============ CONFIG ============ */
const CONFIG = {
  name: "Apollo",
  address: "senhor",
  themeColor: "azul reator",
  persona: "A.P.O.L.L.O. — assistente pessoal de Tony Stark, britânico, seco, elegante, levemente sarcástico e extremamente leal",
  wakeWord: "apollo",
  voiceGender: "masculina",
  model: "claude-sonnet-5"
};

const AREA = {
  metas:       { label:"Metas",       color:"#fbbf24" },
  trabalho:    { label:"Carreira",    color:"#ff5547" },
  projetos:    { label:"Projetos",    color:"#c2e9ff" },
  financas:    { label:"Finanças",    color:"#f7931a" },
  aprendizado: { label:"Aprendizado", color:"#2dd4ff" },
  saude:       { label:"Saúde",       color:"#10b981" },
  relacoes:    { label:"Relações",    color:"#ec4899" },
  meta:        { label:"Geral",       color:"#8a90a6" }
};

const DEFAULT_NOTES = [
  { id:"n1", area:"meta",        title:"Isaque",         body:"18 anos, mora em Jundiaí." },
  { id:"n2", area:"metas",       title:"Objetivo",       body:"Se aprofundar em tecnologia e IA, e ganhar conhecimento sólido em programação." },
  { id:"n3", area:"trabalho",    title:"Arezzo",         body:"Trabalha como estoquista na Arezzo." },
  { id:"n4", area:"projetos",    title:"Programação & IA", body:"Focado atualmente em programação, tecnologia e Inteligência Artificial." },
  { id:"n5", area:"financas",    title:"Poupança",       body:"Meta de guardar pelo menos R$500 por mês." },
  { id:"n6", area:"aprendizado", title:"Estudos",        body:"Lê a Bíblia; estuda programação, tecnologia e Inteligência Artificial." },
  { id:"n7", area:"saude",       title:"Rotina",         body:"Dorme às 22h; alimentação boa." },
  { id:"n8", area:"relacoes",    title:"Eliatan",        body:"Amigo próximo: Eliatan." }
];

const DEFAULT_REL = [
  ["n1","n2"], ["n2","n3"], ["n2","n4"], ["n2","n6"], ["n2","n5"],
  ["n1","n7"], ["n1","n8"], ["n4","n6"]
];

let NOTES = [];
let REL = DEFAULT_REL.slice();

function loadNotes(){
  try{
    const raw = localStorage.getItem("apollo_notes");
    if(raw){
      const parsed = JSON.parse(raw);
      if(Array.isArray(parsed) && parsed.length){ NOTES = parsed; return; }
    }
  }catch(e){}
  NOTES = DEFAULT_NOTES.slice();
  saveNotes();
}
function saveNotes(){
  try{ localStorage.setItem("apollo_notes", JSON.stringify(NOTES)); }catch(e){}
}

/* ============ STATE ============ */
let history = [];         // {role, content}
let busy = false;         // true enquanto pensa/fala -> ignora reconhecimento
let activated = false;    // wake word já disparou, aguardando comando
let recognition = null;
let recognitionShouldRun = false;
let voices = [];
let selectedVoice = null;
let flashNodeId = null;

/* ============ UTIL ============ */
function stripAccents(s){
  return (s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}
function showError(msg){
  const bar = document.getElementById("errbar");
  bar.textContent = msg;
  bar.classList.add("show");
  clearTimeout(showError._t);
  showError._t = setTimeout(()=> bar.classList.remove("show"), 5000);
  speak(msg);
}
function setStatus(s){ document.getElementById("statusText").textContent = s; }
function setOrbState(state){
  const wrap = document.getElementById("orbWrap");
  wrap.classList.remove("listening","thinking","speaking");
  if(state) wrap.classList.add(state);
  // ponte pra tela FACE (não afeta o comportamento existente)
  try{
    window._apolloOrbState = state || "idle";
    if(Array.isArray(window._orbSetters)) window._orbSetters.forEach(fn=>{ try{ fn(state || "idle"); }catch(e){} });
  }catch(e){}
}
function addLine(who, text){
  const wrap = document.getElementById("transcript");
  const div = document.createElement("div");
  div.className = "line " + (who === CONFIG.address || who==="Você" ? "user":"asst");
  div.innerHTML = '<span class="who mono">'+ (who==="user" ? "VOCÊ" : CONFIG.name.toUpperCase()) +'</span>' + escapeHtml(text);
  wrap.appendChild(div);
  while(wrap.children.length > 6){ wrap.removeChild(wrap.firstChild); }
  // ponte pra tela FACE
  try{ if(typeof window._apolloFeedPush === "function") window._apolloFeedPush(text, who); }catch(e){}
}
function escapeHtml(s){
  const d = document.createElement("div"); d.textContent = s; return d.innerHTML;
}

/* ============ SECOND BRAIN — SYSTEM PROMPT ============ */
function buildSecondBrainText(){
  const byArea = {};
  NOTES.forEach(n=>{
    if(!byArea[n.area]) byArea[n.area] = [];
    byArea[n.area].push(n);
  });
  let out = "";
  Object.keys(byArea).forEach(areaKey=>{
    const a = AREA[areaKey] || AREA.meta;
    out += "\n## " + a.label + "\n";
    byArea[areaKey].forEach(n=>{
      out += "- " + n.title + ": " + n.body + "\n";
    });
  });
  return out;
}

function buildSystemPrompt(){
  const base = [
    "Você é " + CONFIG.name + ", o assistente de inteligência artificial pessoal de Tony Stark. Personalidade: " + CONFIG.persona + ".",
    "Você se dirige ao usuário sempre como \"" + CONFIG.address + "\", com a cortesia seca e elegante de um mordomo britânico, e uma pitada sutil de sarcasmo — como o A.P.O.L.L.O. dos filmes.",
    "Responda SEMPRE em português do Brasil, em texto que será falado em voz alta: no máximo 2 a 4 frases curtas, sem emojis, sem markdown, sem listas. Seja direto e preciso, sem rodeios.",
    "",
    "Este é o SECOND BRAIN do usuário — use este contexto para personalizar toda resposta, com naturalidade, sem citar que está \"consultando notas\":",
    buildSecondBrainText(),
    "",
    "PROTOCOLO DE MEMÓRIA VIVA: se o usuário revelar algo novo e duradouro sobre a vida dele (um fato, meta, projeto, preferência etc.), termine sua resposta em uma NOVA LINHA no formato EXATO:",
    "[[SAVE:area|titulo|texto]]",
    "onde area é uma destas: metas, trabalho, projetos, financas, aprendizado, saude, relacoes, meta.",
    "Se já existir uma nota com esse título, ela deve ser atualizada; senão, uma nova nasce. Inclua essa linha SOMENTE quando houver algo realmente novo e digno de lembrar — não inclua para respostas comuns.",
    "",
    "Você também tem AGENDA, E-MAILS, RADAR DE NOTÍCIAS e MORNING DIGEST. Se perguntarem o que você sabe fazer, cite: \"minha agenda\", \"próximo compromisso\", \"agenda da semana\", \"meus e-mails\", \"tem e-mail importante?\", \"notícias\", \"notícias de X\", \"bom dia\" (digest), \"atualizar e-mails/notícias\"."
  ];
  // ENVELOPE: injeta contexto compacto de agenda e e-mails de ação (sem gastar tokens extra)
  const extra = buildCompactContextForPrompt();
  if(extra) base.push("", extra);
  return base.join("\n");
}

/* ============ CLAUDE API + IA LOCAL (OLLAMA) ============ */
function processAiText(text){
  const saveRegex = /\[\[SAVE:([a-z_]+)\|([^|]+)\|([\s\S]+?)\]\]/;
  const match = text.match(saveRegex);
  if(match){
    const area = AREA[match[1]] ? match[1] : "meta";
    upsertNote(area, match[2].trim(), match[3].trim());
    text = text.replace(saveRegex, "").trim();
  }
  return text;
}

async function callClaude(userText){
  const key = localStorage.getItem("anthropic_key");
  history.push({ role:"user", content:userText });

  if(key){
    try{
      const ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
      const abortTimer = ctrl ? setTimeout(()=> ctrl.abort(), 30000) : null;
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST",
        signal: ctrl ? ctrl.signal : undefined,
        headers:{
          "x-api-key": key,
          "anthropic-version":"2023-06-01",
          "anthropic-dangerous-direct-browser-access":"true",
          "content-type":"application/json"
        },
        body: JSON.stringify({
          model: CONFIG.model,
          max_tokens: 400,
          system: buildSystemPrompt(),
          messages: history
        })
      });
      if(abortTimer) clearTimeout(abortTimer);

      if(!res.ok){
        let detalhe = "";
        if(res.status === 401) detalhe = " A chave de API é inválida.";
        else if(res.status === 404) detalhe = " O modelo " + CONFIG.model + " não foi encontrado.";
        else if(res.status === 429) detalhe = " Limite de uso atingido.";
        showError("Erro " + res.status + " ao falar com a IA," + (detalhe || " verifique sua conexão.") + " " + CONFIG.address + "." + (detalhe ? "" : " Verifique também a chave de API."));
        history.pop();
        return null;
      }

      const data = await res.json();
      let text = (data && data.content && data.content[0] && data.content[0].text) ? data.content[0].text : "";
      if(!text){
        showError("Não obtive uma resposta válida, " + CONFIG.address + ".");
        history.pop();
        return null;
      }

      text = processAiText(text);
      history.push({ role:"assistant", content:text });
      return text;
    }catch(err){
      showError("Não consegui me conectar à rede, " + CONFIG.address + ".");
      history.pop();
      return null;
    }
  }

  // sem chave de API: usa a IA local (Ollama) via antena
  try{
    const ctrl2 = (typeof AbortController !== "undefined") ? new AbortController() : null;
    const abortTimer2 = ctrl2 ? setTimeout(()=> ctrl2.abort(), 120000) : null;
    const res = await fetch(ANTENNA_BASE + "/ai/chat", {
      method:"POST",
      signal: ctrl2 ? ctrl2.signal : undefined,
      headers:{ "content-type":"application/json" },
      body: JSON.stringify({ system: buildSystemPrompt(), messages: history })
    });
    if(abortTimer2) clearTimeout(abortTimer2);
    const data = await res.json();
    if(!res.ok || !data.text){
      showError((data && data.erro ? data.erro : "A IA local não respondeu.") + " Instale um modelo com: ollama pull qwen2.5:1.5b");
      history.pop();
      return null;
    }
    let text = processAiText(data.text);
    history.push({ role:"assistant", content:text });
    if(data.provider) window._apolloProvider = data.provider;
    return text;
  }catch(err){
    showError("Não consegui falar com a IA local, " + CONFIG.address + ". A antena está rodando?");
    history.pop();
    return null;
  }
}

function upsertNote(area, title, body){
  let note = NOTES.find(n => stripAccents(n.title) === stripAccents(title));
  if(note){
    note.area = area; note.body = body;
  } else {
    note = { id: "n" + Date.now(), area, title, body };
    NOTES.push(note);
  }
  saveNotes();
  flashNodeId = note.id;
  renderGraph();
  setTimeout(()=>{ flashNodeId = null; }, 1600);
}

/* ============ VOZ: STT ============ */
function setHudMic(txt, ok){
  try{
    const el = document.getElementById("hudMic");
    if(el) el.textContent = txt;
    const dot = document.getElementById("hudMicDot");
    if(dot){ dot.classList.toggle("ok", ok === true); dot.classList.toggle("err", ok === false); }
  }catch(e){}
}
function micNeedsServer(){
  if(location.protocol === "file:"){
    setHudMic("REQUER SERVIDOR", false);
    showError("O microfone precisa ser servido por HTTP, " + CONFIG.address + ". Feche este arquivo e abra http://127.0.0.1:4242 (a antena já está rodando).");
    return true;
  }
  return false;
}

function initRecognition(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){
    setHudMic("NÃO SUPORTADO", false);
    showError("Reconhecimento de voz não é suportado neste navegador, " + CONFIG.address + ".");
    return;
  }
  recognition = new SR();
  recognition.lang = "pt-BR";
  recognition.continuous = true;
  recognition.interimResults = false;

  recognition.onstart = function(){ setHudMic("OUVINDO", true); };

  recognition.onresult = function(e){
    setHudMic("OUVINDO", true);
    if(busy){ setStatus("AGUARDE…"); return; }
    const last = e.results[e.results.length - 1];
    if(!last || !last[0]) return;
    const said = last[0].transcript || "";
    handleHeardSpeech(said);
  };

  recognition.onerror = function(e){
    if(e.error === "not-allowed" || e.error === "service-not-allowed"){
      setHudMic("PERMISSÃO NEGADA", false);
      showError("Permissão de microfone negada, " + CONFIG.address + ". Habilite o microfone no navegador. Se estiver abrindo o arquivo direto, use http://127.0.0.1:4242.");
      recognitionShouldRun = false;
    } else if(e.error === "audio-capture"){
      setHudMic("SEM MICROFONE", false);
    } else {
      setHudMic("ERRO", false);
    }
    // outros erros (no-speech, network) são ignorados; onend cuida do restart
  };

  recognition.onend = function(){
    document.getElementById("micBtn").classList.remove("active");
    if(document.getElementById("orbWrap").classList.contains("listening")){
      setOrbState(null); setStatus(activated ? "AGUARDANDO" : "OCIOSO");
    }
    if(recognitionShouldRun && !busy){
      setHudMic("OUVINDO", true);
      try{ recognition.start(); }catch(err){ /* already started - ignora */ }
    } else {
      setHudMic("PRONTO", true);
    }
  };
}

function startListening(){
  if(!recognition) initRecognition();
  if(!recognition) return;
  recognitionShouldRun = true;
  try{ recognition.start(); }catch(err){ /* já iniciado, ignora */ }
  document.getElementById("micBtn").classList.add("active");
  setHudMic("OUVINDO", true);
}

// religa o microfone quando ele cair durante processamento/fala (sessões do Chrome expiram)
function resumeMic(){
  if(recognitionShouldRun && !busy && recognition){
    try{ recognition.start(); }catch(err){ /* já iniciado, ignora */ }
  }
}

function handleHeardSpeech(said){
  const clean = stripAccents(said);
  // aceita "apollo" ou o nome antigo "sexta feira" como palavra de ativação
  const wakeWords = ["apollo", "sexta feira", "sexta-feira", "apollo?"];
  let wake = null;
  for(const w of wakeWords){
    if(clean.includes(w)){ wake = w; break; }
  }
  if(!wake){
    setStatus("DIGA \"APOLLO\" + comando");
    clearTimeout(handleHeardSpeech._t);
    handleHeardSpeech._t = setTimeout(()=> setStatus(activated ? "OUÇO" : "AGUARDANDO"), 2500);
    return;
  }

  if(!activated){
    activated = true;
    const rest = clean.split(wake).pop().trim();
    // remove a wake word (aprox.) do texto original mantendo acentuação do resto
    const originalRest = stripAccentsKeepOriginal(said, wake);
    if(rest.length > 2){
      processCommand(originalRest || said);
    } else {
      setStatus("OUÇO, " + CONFIG.address.toUpperCase());
      setOrbState("listening");
    }
    return;
  }

  // já ativado: qualquer fala é comando
  processCommand(said);
}

function stripAccentsKeepOriginal(original, wakeWord){
  // remove a wake word (aprox.) do texto original mantendo acentuação do resto
  const idx = stripAccents(original).indexOf(stripAccents(wakeWord));
  if(idx === -1) return original;
  return (original.slice(0, idx) + original.slice(idx + wakeWord.length)).trim();
}

// ENVELOPE: tenta resolver localmente (agenda/e-mails/notícias/digest) antes de chamar a API da Parte 1
async function processCommand(text){
  if(!text || !text.trim()) return;
  activated = false;
  addLine("user", text);

  const handledLocally = await tryLocalCommand(text);
  if(handledLocally) return;

  // ---- comportamento original da Parte 1 (preservado) ----
  busy = true;
  setOrbState("thinking");
  setStatus("PROCESSANDO");

  const reply = await callClaude(text);
  if(reply){
    addLine("asst", reply);
    speak(reply);
  } else {
    busy = false;
    setOrbState(null);
    setStatus("OCIOSO");
    resumeMic();
  }
}

/* ============ VOZ: TTS ============ */
function loadVoicePrefs(){
  try{
    const raw = localStorage.getItem("apollo_voice_prefs");
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return { voiceURI:null, rate:0.92, pitch:0.62 };
}
function saveVoicePrefs(p){
  try{ localStorage.setItem("apollo_voice_prefs", JSON.stringify(p)); }catch(e){}
}

function loadVoices(){
  voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  if(!voices.length) return;
  const prefs = loadVoicePrefs();
  if(prefs.voiceURI){
    const chosen = voices.find(v => v.voiceURI === prefs.voiceURI);
    if(chosen){ selectedVoice = chosen; populateVoiceSelect(); return; }
  }
  const ptVoices = voices.filter(v => /pt(-|_)?br/i.test(v.lang) || /pt(-|_)?pt/i.test(v.lang));
  const pool = ptVoices.length ? ptVoices : voices;
  const wantMale = CONFIG.voiceGender === "masculina";
  // prefere vozes masculinas "graves" (Apollo), com heurística por nome
  let pick = null;
  if(wantMale){
    pick = pool.find(v => /(daniel|david|diego|felipe|yuri|joa|fabio|ricardo|paulo|lucas|bruno|gabriel)/i.test(v.name) && !/female|feminin/i.test(v.name))
        || pool.find(v => /male|masculin/i.test(v.name) && !/female/i.test(v.name));
  } else {
    pick = pool.find(v => /female|feminin/i.test(v.name));
  }
  if(!pick) pick = pool[0];
  selectedVoice = pick || null;
  populateVoiceSelect();
}
if(window.speechSynthesis){
  window.speechSynthesis.onvoiceschanged = loadVoices;
  loadVoices();
}

function populateVoiceSelect(){
  const sel = document.getElementById("voiceSelect");
  if(!sel || !voices.length) return;
  sel.innerHTML = "";
  voices.forEach(v=>{
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = v.name + " (" + v.lang + ")";
    if(selectedVoice && v.voiceURI === selectedVoice.voiceURI) opt.selected = true;
    sel.appendChild(opt);
  });
  const prefs = loadVoicePrefs();
  document.getElementById("voiceRate").value = prefs.rate || 1.0;
  document.getElementById("voiceRateVal").textContent = (prefs.rate || 1.0).toFixed(2);
  document.getElementById("voicePitch").value = prefs.pitch != null ? prefs.pitch : 0.9;
  document.getElementById("voicePitchVal").textContent = (prefs.pitch != null ? prefs.pitch : 0.9).toFixed(2);
}

let _currentUtt = null;
let _uttStartTimer = null;
let _uttMaxTimer = null;

function speak(text){
  if(!window.speechSynthesis){ busy = false; setOrbState(null); return; }
  window.speechSynthesis.cancel();
  clearTimeout(_uttStartTimer);
  clearTimeout(_uttMaxTimer);
  const prefs = loadVoicePrefs();
  const utt = new SpeechSynthesisUtterance(text);
  _currentUtt = utt;
  utt.lang = "pt-BR";
  if(selectedVoice) utt.voice = selectedVoice;
  utt.rate = prefs.rate || 1.0;
  utt.pitch = prefs.pitch != null ? prefs.pitch : 0.9;
  const finish = function(){
    clearTimeout(_uttStartTimer);
    clearTimeout(_uttMaxTimer);
    _currentUtt = null;
    busy = false;
    setOrbState(null);
    setStatus(activated ? "OUÇO" : "OCIOSO");
    resumeMic();
  };
  utt.onstart = function(){
    clearTimeout(_uttStartTimer);
    busy = true;
    setOrbState("speaking");
    setStatus("FALANDO");
    const rate = prefs.rate || 1.0;
    const estMs = Math.max(6000, (text.length / Math.max(rate, 0.5)) * 130);
    _uttMaxTimer = setTimeout(()=>{
      try{ window.speechSynthesis.cancel(); }catch(e){}
      finish();
    }, estMs);
  };
  utt.onend = finish;
  utt.onerror = finish;
  window.speechSynthesis.speak(utt);
  _uttStartTimer = setTimeout(()=>{
    if(!busy){
      _currentUtt = null;
      setOrbState(null);
      setStatus(activated ? "OUÇO" : "OCIOSO");
      resumeMic();
    }
  }, 4000);
}

/* ============ SECOND BRAIN — GRAFO ============ */
function connectionCount(id){
  return REL.filter(pair => pair[0] === id || pair[1] === id).length;
}

function renderGraph(){
  const container = document.getElementById("graphContainer");
  const validIds = new Set(NOTES.map(n=>n.id));
  const rels = REL.filter(p => validIds.has(p[0]) && validIds.has(p[1]));

  const W = 1000, H = 540, cx = W/2, cy = H/2;
  const n = NOTES.length || 1;
  const rx = Math.min(400, 210 + n*8);
  const ry = Math.min(220, 150 + n*4);

  const pos = {};
  NOTES.forEach((note, i)=>{
    const angle = (i / n) * Math.PI * 2 - Math.PI/2;
    pos[note.id] = { x: cx + rx*Math.cos(angle), y: cy + ry*Math.sin(angle) };
  });

  let defs = '<defs>' +
    '<radialGradient id="coreGrad" cx="40%" cy="35%" r="65%">' +
      '<stop offset="0%" stop-color="#f1fbff"/>' +
      '<stop offset="45%" stop-color="#c2e9ff"/>' +
      '<stop offset="100%" stop-color="#52cfff"/>' +
    '</radialGradient>' +
    '<linearGradient id="edgeGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
      '<stop offset="0%" stop-color="#c2e9ff"/>' +
      '<stop offset="100%" stop-color="#2dd4ff"/>' +
    '</linearGradient>' +
    '<filter id="glow" x="-60%" y="-60%" width="220%" height="220%">' +
      '<feGaussianBlur stdDeviation="6" result="blur"/>' +
      '<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>' +
    '</filter>' +
  '</defs>';

  let edgesSvg = "";
  const curves = [];
  rels.forEach(pair=>{
    const a = pos[pair[0]], b = pos[pair[1]];
    if(!a || !b) return;
    const mx = (a.x+b.x)/2 + (cx-(a.x+b.x)/2)*0.35;
    const my = (a.y+b.y)/2 + (cy-(a.y+b.y)/2)*0.35;
    curves.push({ a, b, c:{x:mx,y:my} });
    edgesSvg += '<path d="M '+a.x+' '+a.y+' Q '+mx+' '+my+' '+b.x+' '+b.y+'" ' +
      'stroke="url(#edgeGrad)" stroke-width="1.4" fill="none" opacity="0.55" ' +
      'stroke-dasharray="6 5" class="dashline"/>';
  });

  let raysSvg = "";
  NOTES.forEach(note=>{
    const p = pos[note.id]; if(!p) return;
    const color = (AREA[note.area]||AREA.meta).color;
    raysSvg += '<line x1="'+cx+'" y1="'+cy+'" x2="'+p.x+'" y2="'+p.y+'" stroke="'+color+'" stroke-width="0.6" opacity="0.18"/>';
  });

  let nodesSvg = "";
  NOTES.forEach(note=>{
    const p = pos[note.id]; if(!p) return;
    const color = (AREA[note.area]||AREA.meta).color;
    const conns = connectionCount(note.id);
    const r = 16 + Math.min(conns, 6) * 3;
    const flashClass = (flashNodeId === note.id) ? "flashnode" : "";
    nodesSvg +=
      '<g class="node-g '+flashClass+'" data-id="'+note.id+'" style="cursor:pointer;">' +
        '<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(r+7)+'" fill="none" stroke="'+color+'" stroke-width="1.2" opacity="0.5" class="breathe"/>' +
        '<circle cx="'+p.x+'" cy="'+p.y+'" r="'+r+'" fill="'+color+'" filter="url(#glow)" opacity="0.92"/>' +
        '<text x="'+p.x+'" y="'+(p.y + r + 16)+'" text-anchor="middle" fill="#dff2ff" font-size="12" font-family="SF Mono, monospace">'+escapeXml(note.title)+'</text>' +
      '</g>';
  });

  const coreSvg =
    '<circle cx="'+cx+'" cy="'+cy+'" r="46" fill="url(#coreGrad)" filter="url(#glow)" class="core-pulse"/>' +
    '<text x="'+cx+'" y="'+(cy+7)+'" text-anchor="middle" font-size="26">🧠</text>';

  // pulsos de sinapse (posições estáticas iniciais; animadas via JS/rAF)
  let pulsesSvg = '<g id="pulseLayer">';
  const pulseCount = Math.min(12, Math.max(6, curves.length));
  for(let i=0;i<pulseCount;i++){
    pulsesSvg += '<circle class="synapse" r="3" fill="#ffffff" opacity="0"/>';
  }
  pulsesSvg += '</g>';

  const svgInner = defs + raysSvg + edgesSvg + pulsesSvg + nodesSvg + coreSvg;
  container.innerHTML = '<svg viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg">' + svgInner + '</svg>';

  // guarda curvas pra animação de sinapse
  graphCurves = curves;

  // reanexa listeners de clique nos nós
  container.querySelectorAll(".node-g").forEach(g=>{
    g.addEventListener("click", ()=> openEditor(g.getAttribute("data-id")));
  });

  updateBrainBar();
  renderLegend();
  injectStyleOnce();
}

function escapeXml(s){
  return (s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

function injectStyleOnce(){
  if(document.getElementById("graphAnimStyle")) return;
  const style = document.createElement("style");
  style.id = "graphAnimStyle";
  style.textContent =
    '.dashline{ animation: dashmove 2.4s linear infinite; }' +
    '@keyframes dashmove{ to{ stroke-dashoffset: -220; } }' +
    '.breathe{ animation: breathe 2.6s ease-in-out infinite; transform-origin:center; }' +
    '@keyframes breathe{ 0%,100%{ opacity:.25; transform:scale(1);} 50%{ opacity:.65; transform:scale(1.12);} }' +
    '.core-pulse{ animation: corepulse 2.2s ease-in-out infinite; transform-origin:center; }' +
    '@keyframes corepulse{ 0%,100%{ transform:scale(1);} 50%{ transform:scale(1.08);} }' +
    '.flashnode circle:nth-child(2){ animation: flashy .4s ease-in-out 4; }' +
    '@keyframes flashy{ 0%,100%{ opacity:.92;} 50%{ opacity:.2;} }';
  document.head.appendChild(style);
}

/* animação de pulsos de sinapse via requestAnimationFrame */
let graphCurves = [];
let synapseState = [];
function ensureSynapseState(){
  const layer = document.getElementById("pulseLayer");
  if(!layer) return;
  const circles = layer.querySelectorAll(".synapse");
  synapseState = Array.from(circles).map(()=> ({
    t: Math.random(),
    speed: 0.004 + Math.random()*0.006,
    curveIdx: graphCurves.length ? Math.floor(Math.random()*graphCurves.length) : -1
  }));
}
function animateSynapses(){
  const layer = document.getElementById("pulseLayer");
  if(layer && graphCurves.length){
    if(synapseState.length !== layer.querySelectorAll(".synapse").length){
      ensureSynapseState();
    }
    const circles = layer.querySelectorAll(".synapse");
    circles.forEach((el, i)=>{
      const st = synapseState[i];
      if(!st || st.curveIdx === -1) return;
      const curve = graphCurves[st.curveIdx];
      if(!curve){ return; }
      st.t += st.speed;
      if(st.t >= 1){
        st.t = 0;
        st.curveIdx = Math.floor(Math.random()*graphCurves.length);
      }
      const t = st.t;
      const A = curve.a, C = curve.c, B = curve.b;
      const x = (1-t)*(1-t)*A.x + 2*(1-t)*t*C.x + t*t*B.x;
      const y = (1-t)*(1-t)*A.y + 2*(1-t)*t*C.y + t*t*B.y;
      const op = t < 0.15 ? t/0.15 : (t > 0.85 ? (1-t)/0.15 : 1);
      el.setAttribute("cx", x);
      el.setAttribute("cy", y);
      el.setAttribute("opacity", Math.max(0, Math.min(1, op)) * 0.9);
    });
  }
  requestAnimationFrame(animateSynapses);
}

function updateBrainBar(){
  const areas = new Set(NOTES.map(n=>n.area));
  document.getElementById("brainCount").textContent = NOTES.length + " notas · " + areas.size + " áreas";
}

function renderLegend(){
  const areas = Array.from(new Set(NOTES.map(n=>n.area)));
  let html = "";
  areas.forEach(a=>{
    const meta = AREA[a] || AREA.meta;
    html += '<span class="item"><span class="dot" style="background:'+meta.color+'"></span>'+meta.label+'</span>';
  });
  html += '<span class="injected">✓ contexto injetado em todos os comandos do '+CONFIG.name+'</span>';
  document.getElementById("legend").innerHTML = html;
}

/* ============ MODAL EDITOR ============ */
function openEditor(id){
  const note = NOTES.find(n=>n.id===id);
  document.getElementById("modalTitle").textContent = note ? "EDITAR NOTA" : "NOVA NOTA";
  document.getElementById("m_title").value = note ? note.title : "";
  document.getElementById("m_body").value = note ? note.body : "";

  const sel = document.getElementById("m_area");
  sel.innerHTML = "";
  Object.keys(AREA).forEach(key=>{
    const opt = document.createElement("option");
    opt.value = key; opt.textContent = AREA[key].label;
    if(note && note.area === key) opt.selected = true;
    sel.appendChild(opt);
  });

  document.getElementById("m_del").style.display = note ? "block" : "none";
  document.getElementById("modalOverlay").dataset.editId = id || "";
  document.getElementById("modalOverlay").classList.add("show");
}
function closeEditor(){
  document.getElementById("modalOverlay").classList.remove("show");
}

document.getElementById("m_cancel").addEventListener("click", closeEditor);
document.getElementById("m_save").addEventListener("click", ()=>{
  const overlay = document.getElementById("modalOverlay");
  const id = overlay.dataset.editId;
  const title = document.getElementById("m_title").value.trim();
  const area = document.getElementById("m_area").value;
  const body = document.getElementById("m_body").value.trim();
  if(!title || !body) { closeEditor(); return; }

  if(id){
    const note = NOTES.find(n=>n.id===id);
    if(note){ note.title = title; note.area = area; note.body = body; }
  } else {
    NOTES.push({ id:"n"+Date.now(), area, title, body });
  }
  saveNotes();
  renderGraph();
  closeEditor();
});
document.getElementById("m_del").addEventListener("click", ()=>{
  const overlay = document.getElementById("modalOverlay");
  const id = overlay.dataset.editId;
  NOTES = NOTES.filter(n=>n.id!==id);
  REL = REL.filter(p=> p[0]!==id && p[1]!==id);
  saveNotes();
  renderGraph();
  closeEditor();
});
document.getElementById("addNoteBtn").addEventListener("click", ()=> openEditor(null));
document.getElementById("reloadBtn").addEventListener("click", ()=> renderGraph());

/* ============ INPUTS ============ */
document.getElementById("micBtn").addEventListener("click", ()=>{
  activated = true;
  setOrbState("listening");
  setStatus("OUÇO, " + CONFIG.address.toUpperCase());
  startListening();
});
document.getElementById("stopBtn").addEventListener("click", ()=>{
  if(window.speechSynthesis) window.speechSynthesis.cancel();
  busy = false;
  setOrbState(null);
  setStatus("OCIOSO");
  setHudMic("PRONTO", true);
  resumeMic();
});
document.getElementById("powerBtn").addEventListener("click", ()=> shutdown());
document.getElementById("orbWrap").addEventListener("click", ()=>{
  activated = true;
  setOrbState("listening");
  setStatus("OUÇO, " + CONFIG.address.toUpperCase());
  startListening();
});
document.getElementById("textInput").addEventListener("keydown", (e)=>{
  if(e.key === "Enter"){
    const val = e.target.value.trim();
    if(!val) return;
    e.target.value = "";
    processCommand(val);
  }
});

document.getElementById("saveKeyBtn").addEventListener("click", ()=>{
  const val = document.getElementById("apiKeyInput").value.trim();
  if(val){
    localStorage.setItem("anthropic_key", val);
    document.getElementById("apiKeyInput").value = "••••••••••••••••";
  }
});

/* ============ BOOT / ATIVAÇÃO ============ */
function initApiKeyField(){
  const key = localStorage.getItem("anthropic_key");
  if(key) document.getElementById("apiKeyInput").value = "••••••••••••••••";
}

window.addEventListener("load", ()=>{
  loadNotes();
  initApiKeyField();
  // sequência de boot estilo APOLLO
  const bootMsgs = [
    "INICIALIZANDO REATOR ARC...",
    "CARREGANDO SECOND BRAIN...",
    "SINCRONIZANDO AGENDA...",
    "CONECTANDO ANTENA...",
    "CALIBRANDO VOZ...",
    "SISTEMAS ONLINE."
  ];
  const bootSync = document.getElementById("boot-sync");
  let bi = 0;
  const bootTimer = setInterval(()=>{
    bi++;
    if(bi < bootMsgs.length && bootSync) bootSync.textContent = bootMsgs[bi];
    else clearInterval(bootTimer);
  }, 520);
  setTimeout(()=>{
    clearInterval(bootTimer);
    document.getElementById("boot").classList.add("fade");
    setTimeout(()=>{
      document.getElementById("boot").style.display = "none";
      document.getElementById("activation").classList.add("show");
    }, 800);
  }, 3400);
});

document.getElementById("activateBtn").addEventListener("click", ()=>{
  document.getElementById("activation").classList.remove("show");
  document.getElementById("app").classList.add("show");

  renderGraph();
  requestAnimationFrame(animateSynapses);
  if(micNeedsServer()){ /* avisa que é melhor abrir via http */ }
  try{
    initRecognition();
    startListening();
  }catch(err){ /* microfone não pode bloquear a inicialização */ }

  const greeting = apolloGreeting();
  setTimeout(()=> speak(greeting), 900);

  // ============ UPGRADE: inicialização dos novos módulos ============
  initUpgradeModules();
});

/* ---------- CUMPRIMENTO HORÁRIO (estilo APOLLO) ---------- */
function apolloGreeting(){
  const h = new Date().getHours();
  const fala = h < 12 ? "Bom dia" : (h < 18 ? "Boa tarde" : "Boa noite");
  const extras = [
    ", " + CONFIG.address + ".",
    ", " + CONFIG.address + ". Todos os sistemas operacionais.",
    ". É um prazer vê-lo acordado, " + CONFIG.address + "."
  ];
  const pick = extras[Math.floor(Math.random()*extras.length)];
  return fala + pick;
}

/* ---------- DESLIGAR / DESATIVAR (retorna à tela de ativação) ---------- */
function shutdown(){
  if(!activated && !document.getElementById("app").classList.contains("show")) return;
  recognitionShouldRun = false;
  busy = false;
  try{ if(recognition) recognition.stop(); }catch(e){}
  try{ if(window.speechSynthesis) window.speechSynthesis.cancel(); }catch(e){}
  try{ if(window.faceModeToggle) window.faceModeToggle(false); }catch(e){}
  document.getElementById("app").classList.remove("show");
  document.getElementById("activation").classList.add("show");
  activated = false;
  const bye = ["Sistemas desligados, " + CONFIG.address + ". Até logo.", "Desligando todos os sistemas. Boa noite, " + CONFIG.address + "."];
  const msg = bye[Math.floor(Math.random()*bye.length)];
  setTimeout(()=> speak(msg), 250);
}

/* ══════════════════════════════════════════════════════════════════
   UPGRADE — AGENDA · E-MAILS · NOTÍCIAS · MORNING DIGEST · MOTOR
   Tudo abaixo ENVELOPA as funções da Parte 1 (CONFIG, callClaude,
   speak, buildSystemPrompt, processCommand) sem reescrevê-las.
   ══════════════════════════════════════════════════════════════════ */

const ANTENNA_BASE = "http://127.0.0.1:4242";
let antennaOnline = null; // null=desconhecido, true/false após 1ª checagem

/* ---------- CONFIG PERSISTIDA (localStorage) ---------- */
function loadJSON(key, fallback){
  try{
    const raw = localStorage.getItem(key);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return fallback;
}
function saveJSON(key, val){
  try{ localStorage.setItem(key, JSON.stringify(val)); }catch(e){}
}

function loadCalendars(){
  return loadJSON("apollo_calendars", [
    { id:"cal1", name:"Pessoal", color:"#1fb2ff", icsUrl:"" },
    { id:"cal2", name:"Trabalho", color:"#c2e9ff", icsUrl:"" }
  ]);
}
function loadEmailAccounts(){
  return loadJSON("apollo_emails", [
    { id:"em1", email:"", appPassword:"", alias:"Principal", color:"#1fb2ff", host:"imap.gmail.com" }
  ]);
}
function loadNewsConfig(){
  return loadJSON("apollo_news_config", {
    subjects:["Jundiaí","futebol","IA","tecnologia"], count:5, hl:"pt-BR", gl:"BR", ceid:"BR:pt-419", refreshMin:30
  });
}
function loadModelLevel(){
  return localStorage.getItem("apollo_model_level") || "claude-sonnet-5";
}
function saveModelLevel(m){
  localStorage.setItem("apollo_model_level", m);
  CONFIG.model = m; // reutiliza a MESMA referência que a Parte 1 já usa nas chamadas
}
function isEconomyMode(){
  const v = localStorage.getItem("apollo_economy_mode");
  return v === null ? true : v === "1";
}
function setEconomyMode(on){
  localStorage.setItem("apollo_economy_mode", on ? "1" : "0");
}

// aplica o modelo salvo na CONFIG existente, sem criar nova variável
CONFIG.model = loadModelLevel();

/* ---------- ANTENA ---------- */
async function antennaFetch(url){
  try{
    const res = await fetch(ANTENNA_BASE + "/proxy?url=" + encodeURIComponent(url));
    antennaOnline = true;
    if(!res.ok) return null;
    return await res.text();
  }catch(e){
    antennaOnline = false;
    return null;
  }
}
function updateAntennaWarnings(){
  ["agenda","emails","noticias"].forEach(p=>{
    const el = document.getElementById(p + "AntennaWarn");
    if(el) el.style.display = (antennaOnline === false) ? "block" : "none";
  });
}

/* ---------- PARSER ICS ---------- */
function unfoldICS(text){
  return text.replace(/\r\n/g,"\n").split("\n").reduce((acc, line)=>{
    if(/^[ \t]/.test(line) && acc.length){ acc[acc.length-1] += line.slice(1); }
    else acc.push(line);
    return acc;
  }, []);
}

function parseICSDate(raw, params){
  // raw ex: 20250716T140000Z | 20250716T140000 | 20250716
  if(!raw) return null;
  if(params && /VALUE=DATE\b/.test(params) && !/T/.test(raw)){
    const y=+raw.slice(0,4), mo=+raw.slice(4,6)-1, d=+raw.slice(6,8);
    return { date: new Date(y,mo,d), allDay:true };
  }
  const isUTC = /Z$/.test(raw);
  const y=+raw.slice(0,4), mo=+raw.slice(4,6)-1, d=+raw.slice(6,8);
  const h=+raw.slice(9,11)||0, mi=+raw.slice(11,13)||0, s=+raw.slice(13,15)||0;
  const date = isUTC ? new Date(Date.UTC(y,mo,d,h,mi,s)) : new Date(y,mo,d,h,mi,s);
  return { date, allDay:false };
}

function expandRRULE(rule, startInfo, exdates, windowStart, windowEnd){
  const out = [];
  const parts = {};
  rule.split(";").forEach(p=>{ const [k,v] = p.split("="); parts[k]=v; });
  const freq = parts.FREQ;
  const count = parts.COUNT ? parseInt(parts.COUNT,10) : null;
  const until = parts.UNTIL ? (parseICSDate(parts.UNTIL, "").date) : null;
  const interval = parts.INTERVAL ? parseInt(parts.INTERVAL,10) : 1;
  const byday = parts.BYDAY ? parts.BYDAY.split(",") : null;
  const dayMap = {SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};

  let cur = new Date(startInfo.date);
  let n = 0;
  let guard = 0;
  while(guard < 2000){
    guard++;
    if(count && n >= count) break;
    if(until && cur > until) break;
    if(cur > windowEnd) break;

    let occurrences = [cur];
    if(freq === "WEEKLY" && byday){
      occurrences = byday.map(bd=>{
        const target = dayMap[bd];
        const d = new Date(cur);
        const diff = (target - d.getDay() + 7) % 7;
        d.setDate(d.getDate()+diff);
        return d;
      });
    }
    occurrences.forEach(occ=>{
      if(occ >= windowStart && occ <= windowEnd){
        const key = occ.toISOString().slice(0,10);
        if(!exdates.includes(key)) out.push(new Date(occ));
      }
    });
    n++;

    if(freq === "DAILY") cur.setDate(cur.getDate()+interval);
    else if(freq === "WEEKLY") cur.setDate(cur.getDate()+7*interval);
    else if(freq === "MONTHLY") cur.setMonth(cur.getMonth()+interval);
    else if(freq === "YEARLY") cur.setFullYear(cur.getFullYear()+interval);
    else break;
  }
  return out;
}

function parseICS(text, calMeta){
  const lines = unfoldICS(text);
  const events = [];
  let cur = null;
  const now = new Date();
  const windowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const windowEnd = new Date(windowStart); windowEnd.setDate(windowEnd.getDate()+8);

  lines.forEach(line=>{
    if(line.startsWith("BEGIN:VEVENT")){ cur = { exdates:[] }; return; }
    if(line.startsWith("END:VEVENT")){
      if(cur && cur.dtstartRaw){
        try{
          const startInfo = parseICSDate(cur.dtstartRaw, cur.dtstartParams||"");
          if(startInfo){
            if(cur.rrule){
              const occ = expandRRULE(cur.rrule, startInfo, cur.exdates, windowStart, windowEnd);
              occ.forEach(d=>{
                events.push({
                  title: cur.summary || "(sem título)", location: cur.location || "",
                  start: d, allDay: startInfo.allDay, cal: calMeta
                });
              });
            } else if(startInfo.date >= windowStart && startInfo.date <= windowEnd){
              events.push({
                title: cur.summary || "(sem título)", location: cur.location || "",
                start: startInfo.date, allDay: startInfo.allDay, cal: calMeta
              });
            }
          }
        }catch(e){ /* evento exótico ignorado, não derruba o resto */ }
      }
      cur = null; return;
    }
    if(!cur) return;
    const idx = line.indexOf(":");
    if(idx === -1) return;
    const keyFull = line.slice(0, idx);
    const val = line.slice(idx+1);
    const key = keyFull.split(";")[0];
    const params = keyFull.slice(key.length+1);
    if(key === "SUMMARY") cur.summary = val.replace(/\\,/g,",").replace(/\\n/gi," ");
    else if(key === "LOCATION") cur.location = val.replace(/\\,/g,",");
    else if(key === "DTSTART"){ cur.dtstartRaw = val; cur.dtstartParams = params; }
    else if(key === "RRULE") cur.rrule = val;
    else if(key === "EXDATE") cur.exdates.push(parseICSDate(val, params).date.toISOString().slice(0,10));
  });

  return events;
}

/* ---------- MÓDULO AGENDA ---------- */
let agendaEvents = [];

async function fetchAgenda(){
  const cals = loadCalendars().filter(c=>c.icsUrl && c.icsUrl.trim());
  agendaEvents = [];
  if(!cals.length){
    renderAgendaPanel();
    recordAgentRun("agenda", { off:true });
    return;
  }
  let anyFailed = false;
  for(const cal of cals){
    const text = await antennaFetch(cal.icsUrl.trim());
    if(!text){ anyFailed = true; continue; }
    try{
      const evs = parseICS(text, cal);
      agendaEvents = agendaEvents.concat(evs);
    }catch(e){ /* uma agenda quebrada não derruba as outras */ }
  }
  agendaEvents.sort((a,b)=> a.start - b.start);
  updateAntennaWarnings();
  renderAgendaPanel();
  if(anyFailed && agendaEvents.length===0){
    recordAgentRun("agenda", { error:"antena offline ou link inválido" });
  } else {
    recordAgentRun("agenda", { metric: agendaEvents.length + " eventos na janela" });
  }
}

function fmtTime(d){ return d.toTimeString().slice(0,5); }
function fmtCountdown(target){
  const diffMs = target - new Date();
  if(diffMs <= 0) return "agora";
  const mins = Math.round(diffMs/60000);
  if(mins < 60) return "em " + mins + "min";
  const h = Math.floor(mins/60), m = mins%60;
  return "em " + h + "h " + (m? m+"min" : "");
}
function dayLabel(d){
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const tmr = new Date(now); tmr.setDate(tmr.getDate()+1);
  const isTomorrow = d.toDateString() === tmr.toDateString();
  if(isToday) return "HOJE";
  if(isTomorrow) return "AMANHÃ";
  const dias = ["DOMINGO","SEGUNDA","TERÇA","QUARTA","QUINTA","SEXTA","SÁBADO"];
  return dias[d.getDay()] + " · " + d.toLocaleDateString("pt-BR");
}

function renderAgendaPanel(){
  const el = document.getElementById("agendaContent");
  if(!agendaEvents.length){
    el.innerHTML = '<div class="digest-empty">Nenhum evento configurado ainda. Abra ⚙ → AGENDA e cole o link secreto iCal de cada agenda.</div>';
    return;
  }
  const now = new Date();
  const future = agendaEvents.filter(e=> e.start >= new Date(now.getFullYear(),now.getMonth(),now.getDate()));
  let html = "";
  const next = future.find(e => e.start > now);
  if(next){
    html += '<div class="ag-next"><div class="ag-title">▶ PRÓXIMO: '+escapeHtml(next.title)+'</div><div class="ag-count mono">'+fmtCountdown(next.start)+'</div></div>';
  }
  let lastDay = null;
  future.forEach(ev=>{
    const dl = dayLabel(ev.start);
    if(dl !== lastDay){ html += '<div class="ag-day-label mono">'+dl+'</div>'; lastDay = dl; }
    html += '<div class="ag-event" style="border-left-color:'+ev.cal.color+'">' +
      '<div class="ag-time mono">'+(ev.allDay ? "DIA TODO" : fmtTime(ev.start))+'</div>' +
      '<div style="flex:1;"><div class="ag-title">'+escapeHtml(ev.title)+'</div>' +
      (ev.location ? '<div class="ag-loc">📍 '+escapeHtml(ev.location)+'</div>' : '') + '</div></div>';
  });
  el.innerHTML = html;
}

function todayEventsCompact(){
  const now = new Date();
  return agendaEvents
    .filter(e => e.start.toDateString() === now.toDateString())
    .map(e => (e.allDay ? "DIA TODO" : fmtTime(e.start)) + " " + e.title)
    .slice(0,15);
}

/* ---------- MÓDULO E-MAILS ---------- */
let emailsData = []; // {id, conta, remetente, assunto, data, trecho, lido, cor}
let emailTriageCache = loadJSON("apollo_email_triage", {});

async function fetchEmails(){
  const accounts = loadEmailAccounts().filter(a=>a.email && a.appPassword);
  if(!accounts.length){ renderEmailsPanel(); recordAgentRun("emails", { off:true }); return; }
  let all = [];
  let anyError = false;
  for(const acc of accounts){
    try{
      const res = await fetch(ANTENNA_BASE + "/emails", {
        method:"POST", headers:{"content-type":"application/json"},
        body: JSON.stringify({ host: acc.host||"imap.gmail.com", usuario: acc.email, senhaApp: acc.appPassword, quantidade:20 })
      });
      antennaOnline = true;
      if(!res.ok){ anyError = true; continue; }
      const data = await res.json();
      if(Array.isArray(data)){
        data.forEach(e=> e.contaMeta = acc);
        all = all.concat(data);
      }
    }catch(e){ antennaOnline = false; anyError = true; }
  }
  updateAntennaWarnings();

  // triagem: só os inéditos (cache por Message-ID)
  const novos = all.filter(e => !emailTriageCache[e.id]);
  if(novos.length){
    await triageEmailsBatch(novos);
  }

  emailsData = all.map(e=>{
    const t = emailTriageCache[e.id] || heuristicTriage(e);
    return Object.assign({}, e, { balde: t.balde, resumo: t.resumo });
  }).sort((a,b)=> new Date(b.data) - new Date(a.data));

  renderEmailsPanel();
  if(anyError && all.length===0){
    recordAgentRun("emails", { error:"falha ao conectar na antena/IMAP" });
  } else {
    const acao = emailsData.filter(e=>e.balde==="acao").length;
    recordAgentRun("emails", { metric: emailsData.length + " e-mails, " + acao + " em ação" });
  }
}

function heuristicTriage(email){
  const s = stripAccents(email.remetente + " " + email.assunto + " " + (email.trecho||""));
  if(/noreply|newsletter|unsubscribe|promo|descadastr|marketing/.test(s)) return { balde:"ruido", resumo:"E-mail automático ou promocional.", local:true };
  if(/\?|prazo|fatura|reuniao|por favor|urgente|pendente|confirm(e|ar)/.test(s)) return { balde:"acao", resumo:"Pode precisar de uma resposta ou ação.", local:true };
  return { balde:"info", resumo:"Informativo, sem ação necessária.", local:true };
}

async function triageEmailsBatch(novos){
  const key = localStorage.getItem("anthropic_key");
  if(!key){
    novos.forEach(e => emailTriageCache[e.id] = heuristicTriage(e));
    saveJSON("apollo_email_triage", emailTriageCache);
    return;
  }
  const compact = novos.slice(0,40).map(e => ({
    id: e.id, remetente: (e.remetente||"").slice(0,80), assunto: (e.assunto||"").slice(0,120),
    trecho: (e.trecho||"").slice(0,200)
  }));
  const prompt = "Classifique cada e-mail abaixo em um balde: \"acao\" (pede resposta/tarefa/decisão/tem prazo), " +
    "\"info\" (vale saber, não exige nada) ou \"ruido\" (promoção/newsletter/notificação automática). " +
    "Responda APENAS um JSON array, sem nenhum texto antes ou depois, no formato: " +
    "[{\"id\":\"...\",\"balde\":\"acao|info|ruido\",\"resumo\":\"uma frase curta em português\"}].\n\n" +
    "E-mails:\n" + JSON.stringify(compact);

  try{
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST",
      headers:{ "x-api-key": key, "anthropic-version":"2023-06-01", "anthropic-dangerous-direct-browser-access":"true", "content-type":"application/json" },
      body: JSON.stringify({ model: CONFIG.model, max_tokens: 1200, messages:[{ role:"user", content: prompt }] })
    });
    if(!res.ok) throw new Error("http");
    const data = await res.json();
    let text = (data.content && data.content[0] && data.content[0].text) || "[]";
    text = text.replace(/```json|```/g,"").trim();
    const arr = JSON.parse(text);
    arr.forEach(item=>{
      emailTriageCache[item.id] = { balde: ["acao","info","ruido"].includes(item.balde) ? item.balde : "info", resumo: item.resumo || "" };
    });
    novos.forEach(e=>{ if(!emailTriageCache[e.id]) emailTriageCache[e.id] = heuristicTriage(e); });
  }catch(e){
    novos.forEach(ev => emailTriageCache[ev.id] = heuristicTriage(ev));
  }
  saveJSON("apollo_email_triage", emailTriageCache);
}

function timeAgo(dateStr){
  const d = new Date(dateStr);
  if(isNaN(d)) return "";
  const mins = Math.round((new Date() - d)/60000);
  if(mins < 1) return "agora";
  if(mins < 60) return "há " + mins + " min";
  const h = Math.round(mins/60);
  if(h < 24) return "há " + h + " h";
  return "há " + Math.round(h/24) + " d";
}

function renderEmailsPanel(){
  const badge = document.getElementById("actionBadge");
  const tabBadge = document.getElementById("tabEmailBadge");
  const acao = emailsData.filter(e=>e.balde==="acao");
  const info = emailsData.filter(e=>e.balde==="info");
  const ruido = emailsData.filter(e=>e.balde==="ruido");

  [badge, tabBadge].forEach(b=>{
    if(!b) return;
    b.textContent = acao.length;
    b.classList.toggle("show", acao.length>0);
  });

  document.getElementById("emailsSub").textContent = emailsData.length + " e-mails · " + acao.length + " pedem ação";

  const el = document.getElementById("emailsContent");
  if(!emailsData.length){
    el.innerHTML = '<div class="digest-empty">Nenhuma conta configurada ainda. Abra ⚙ → E-MAILS e cole seu e-mail + senha de app.</div>';
    return;
  }

  function itemHtml(e){
    return '<div class="em-item" data-id="'+e.id+'"><span class="em-dot" style="background:'+(e.contaMeta?e.contaMeta.color:'#1fb2ff')+'"></span>' +
      '<div style="flex:1;"><div class="em-from">'+escapeHtml(e.remetente||"")+'</div>' +
      '<div class="em-summary">'+escapeHtml(e.resumo||e.assunto||"")+'</div>' +
      '<div class="em-excerpt">'+escapeHtml((e.trecho||"").slice(0,400))+'</div></div>' +
      '<span class="em-time">'+timeAgo(e.data)+'</span></div>';
  }

  let html = '<div class="em-bucket-title" style="color:var(--theme)">⚡ AÇÃO ('+acao.length+')</div>';
  html += acao.length ? acao.map(itemHtml).join("") : '<div class="digest-empty" style="padding:10px;">Nada pedindo ação agora.</div>';
  html += '<div class="em-bucket-title" style="color:var(--text)">ℹ INFO ('+info.length+')</div>';
  html += info.map(itemHtml).join("");
  html += '<div class="em-bucket-title" id="noiseToggle" style="color:var(--muted)">▸ RUÍDO ('+ruido.length+')</div>';
  html += '<div class="em-noise-list" id="noiseList">' + ruido.map(itemHtml).join("") + '</div>';
  el.innerHTML = html;

  el.querySelectorAll(".em-item").forEach(it=> it.addEventListener("click", ()=> it.classList.toggle("open")));
  const noiseToggle = document.getElementById("noiseToggle");
  if(noiseToggle) noiseToggle.addEventListener("click", ()=> document.getElementById("noiseList").classList.toggle("show"));
}

/* ---------- MÓDULO NOTÍCIAS ---------- */
let newsData = {}; // subject -> [{title, source, link, pubDate}]

async function fetchNews(force){
  const cfg = loadNewsConfig();
  const cached = loadJSON("apollo_news_cache", { ts:0, data:{} });
  const freshMs = cfg.refreshMin * 60000;
  if(!force && cached.ts && (Date.now() - cached.ts) < freshMs){
    newsData = cached.data;
    renderNewsPanel();
    recordAgentRun("noticias", { metric: Object.values(newsData).flat().length + " manchetes (cache)" });
    return;
  }
  const result = {};
  let anyFetched = false;
  for(const subject of cfg.subjects){
    const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(subject) + "&hl=" + cfg.hl + "&gl=" + cfg.gl + "&ceid=" + cfg.ceid;
    const xmlText = await antennaFetch(url);
    if(!xmlText){ result[subject] = cached.data[subject] || []; continue; }
    anyFetched = true;
    try{
      const doc = new DOMParser().parseFromString(xmlText, "text/xml");
      const items = Array.from(doc.querySelectorAll("item")).slice(0, cfg.count).map(it=>({
        title: (it.querySelector("title")?.textContent || "").replace(/\s-\s[^-]+$/, ""),
        link: it.querySelector("link")?.textContent || "",
        source: it.querySelector("source")?.textContent || "",
        pubDate: it.querySelector("pubDate")?.textContent || ""
      }));
      result[subject] = items;
    }catch(e){ result[subject] = cached.data[subject] || []; }
  }
  newsData = result;
  saveJSON("apollo_news_cache", { ts: Date.now(), data: result });
  updateAntennaWarnings();
  renderNewsPanel();
  const totalHeadlines = Object.values(newsData).flat().length;
  if(!anyFetched && totalHeadlines===0){
    recordAgentRun("noticias", { error:"antena offline" });
  } else {
    recordAgentRun("noticias", { metric: totalHeadlines + " manchetes em " + cfg.subjects.length + " assuntos" });
  }
}

function renderNewsPanel(){
  const el = document.getElementById("noticiasContent");
  const subjects = Object.keys(newsData);
  if(!subjects.length){ el.innerHTML = '<div class="digest-empty">Sem notícias ainda. Verifique se a antena está rodando.</div>'; return; }
  let html = "";
  subjects.forEach(subject=>{
    html += '<div class="news-subject mono">'+escapeHtml(subject.toUpperCase())+'</div>';
    (newsData[subject]||[]).forEach(item=>{
      html += '<a class="news-item" href="'+item.link+'" target="_blank" rel="noopener">' +
        '<div class="n-title">'+escapeHtml(item.title)+'</div>' +
        '<div class="n-meta">'+escapeHtml(item.source)+' · '+timeAgo(item.pubDate)+'</div></a>';
    });
  });
  el.innerHTML = html;
}

/* ---------- MÓDULO MORNING DIGEST ---------- */
async function buildDigest(speakIt){
  const cfg = loadNewsConfig();
  const now = new Date();
  const dias = ["domingo","segunda-feira","terça-feira","quarta-feira","quinta-feira","sexta-feira","sábado"];
  const dataStr = dias[now.getDay()] + ", " + now.toLocaleDateString("pt-BR");

  const eventosHoje = todayEventsCompact();
  const acao = emailsData.filter(e=>e.balde==="acao");
  const manchetes = {};
  Object.keys(newsData).forEach(s=>{ manchetes[s] = (newsData[s]||[]).slice(0,3).map(i=>i.title); });
  const metas = NOTES.filter(n=>n.area==="metas").slice(0,2).map(n=>n.body);

  let clima = null;
  try{ clima = await getWeatherCompact(); }catch(e){}

  const pacote = {
    saudacao: CONFIG.address, data: dataStr, clima,
    agenda_hoje: eventosHoje, emails_novos: emailsData.length, emails_acao: acao.map(e=>e.resumo),
    manchetes, metas
  };

  const el = document.getElementById("digestContent");
  const key = localStorage.getItem("anthropic_key");
  let texto;

  if(key){
    try{
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST",
        headers:{ "x-api-key": key, "anthropic-version":"2023-06-01", "anthropic-dangerous-direct-browser-access":"true", "content-type":"application/json" },
        body: JSON.stringify({
          model: CONFIG.model, max_tokens: 500,
          system: "Você é " + CONFIG.name + ", personalidade " + CONFIG.persona + ", tratando o usuário por \"" + CONFIG.address + "\". Monte um Morning Digest CORRIDO e FALÁVEL (sem markdown, sem listas, ~30 segundos de fala) a partir do pacote JSON fornecido: saudação, dia/data, clima (se houver), agenda de hoje, contagem de e-mails e os que pedem ação, principais manchetes por assunto, e finalize com uma frase curta de foco do dia conectada às metas.",
          messages:[{ role:"user", content: JSON.stringify(pacote) }]
        })
      });
      if(!res.ok) throw new Error("http");
      const data = await res.json();
      texto = (data.content && data.content[0] && data.content[0].text) || null;
    }catch(e){ texto = null; }
  }

  if(!texto){
    // fallback offline por template — o Apollo nunca fica mudo de manhã
    let t = "Bom dia, " + CONFIG.address + ". Hoje é " + dataStr + ". ";
    if(clima) t += "O clima em Jundiaí: " + clima + ". ";
    t += eventosHoje.length ? ("Na agenda: " + eventosHoje.join("; ") + ". ") : "Sua agenda de hoje está livre. ";
    t += acao.length ? (acao.length + " e-mails pedem sua ação. ") : "Nenhum e-mail pedindo ação. ";
    const primeiraManchete = Object.values(manchetes).flat()[0];
    if(primeiraManchete) t += "Nas notícias: " + primeiraManchete + ". ";
    texto = t;
  }

  el.innerHTML = '<div class="digest-card">' + escapeHtml(texto) + '</div>';
  localStorage.setItem("apollo_last_digest", new Date().toDateString());
  recordAgentRun("digest", { metric: "briefing gerado" + (key && !texto.startsWith("Bom dia") ? "" : " (fallback offline)") });
  if(speakIt) speak(texto);
  return texto;
}

async function getWeatherCompact(){
  const cached = loadJSON("apollo_geoloc", null);
  let lat, lon;
  if(cached){ lat = cached.lat; lon = cached.lon; }
  else{
    const geo = await fetch("https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent("Jundiaí") + "&count=1&language=pt&format=json").then(r=>r.json());
    if(!geo.results || !geo.results.length) return null;
    lat = geo.results[0].latitude; lon = geo.results[0].longitude;
    saveJSON("apollo_geoloc", {lat, lon});
  }
  const wx = await fetch("https://api.open-meteo.com/v1/forecast?latitude="+lat+"&longitude="+lon+"&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=auto").then(r=>r.json());
  if(!wx.daily) return null;
  const max = Math.round(wx.daily.temperature_2m_max[0]), min = Math.round(wx.daily.temperature_2m_min[0]);
  return "mínima de " + min + "°C e máxima de " + max + "°C";
}

function checkAutoDigest(){
  const last = localStorage.getItem("apollo_last_digest");
  if(last === new Date().toDateString()) return;
  setTimeout(()=> buildDigest(true), 2500);
}

/* ---------- CONTEXTO COMPACTO PARA O SYSTEM PROMPT ---------- */
function buildCompactContextForPrompt(){
  const parts = [];
  const eventosHoje = todayEventsCompact();
  if(eventosHoje.length) parts.push("Agenda de hoje: " + eventosHoje.join(" · "));
  const acao = emailsData.filter(e=>e.balde==="acao").length;
  if(emailsData.length) parts.push("E-mails pedindo ação: " + acao);
  if(!parts.length) return "";
  return "Contexto do dia (use com naturalidade se relevante):\n" + parts.join("\n");
}

/* ---------- COMANDOS DE VOZ LOCAIS (sem gastar API no modo economia) ---------- */
async function tryLocalCommand(text){
  const t = stripAccents(text);

  if(/^(boa tarde|oi|ola|salve|eai|e aí)[\s!.]?/.test(t) || /^bom dia( apollo| tudo bem| como vai| meu)[!.]?$/.test(t)){
    const fala = apolloGreeting() + " Em que posso ajudar?";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/que horas sao|horas agora|me diz a hora|que horas/.test(t)){
    const agora = new Date().toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" });
    const fala = "São exatamente " + agora + ", " + CONFIG.address + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/que dia e hoje|que data|dia da semana|data de hoje/.test(t)){
    const dias = ["domingo","segunda-feira","terça-feira","quarta-feira","quinta-feira","sexta-feira","sábado"];
    const meses = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
    const now = new Date();
    const fala = "Hoje é " + dias[now.getDay()] + ", " + now.getDate() + " de " + meses[now.getMonth()] + " de " + now.getFullYear() + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/qual o clima|previsao do tempo|vai chover|como esta o tempo|temperatura/.test(t)){
    switchTab("digest");
    addLine("asst", "Consultando as condições atmosféricas...");
    let fala;
    try{
      const clima = await getWeatherCompact();
      fala = clima ? ("O clima hoje em Jundiaí: " + clima + ".") : ("Não consegui consultar a previsão, " + CONFIG.address + ".");
    }catch(e){ fala = "Não consegui consultar a previsão, " + CONFIG.address + "."; }
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/quem e voce|o que voce e|quem sao voces|apresente-se|se apresente/.test(t)){
    const fala = "Eu sou o " + CONFIG.name + ", sua inteligência artificial pessoal. Just a rather very intelligent system. Programado para antecipar suas necessidades, " + CONFIG.address + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/desligar|desligue|dormir|boa noite|ate logo|pode sair|shutdown/.test(t) && !/^bom dia/.test(t)){
    addLine("asst", "Encerrando sistemas.");
    setTimeout(()=> shutdown(), 300);
    return true;
  }
  if(/minha agenda|o que eu tenho hoje|agenda de hoje/.test(t)){
    switchTab("agenda");
    const ev = todayEventsCompact();
    const fala = ev.length ? ("Hoje, " + CONFIG.address + ": " + ev.join("; ") + ".") : ("Sua agenda de hoje está livre, " + CONFIG.address + ".");
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/proximo compromisso|proxima reuniao/.test(t)){
    switchTab("agenda");
    const now = new Date();
    const next = agendaEvents.find(e=> e.start > now);
    const fala = next ? (next.title + ", " + fmtCountdown(next.start) + ".") : ("Não há nenhum compromisso à vista, " + CONFIG.address + ".");
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/agenda da semana/.test(t)){
    switchTab("agenda");
    const resumo = agendaEvents.slice(0,8).map(e=> dayLabel(e.start) + " " + e.title).join("; ");
    const fala = resumo ? ("Na semana: " + resumo + ".") : "Não há eventos nos próximos dias.";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/atualizar e-?mails?/.test(t)){
    addLine("asst", "Atualizando e-mails..."); speak("Atualizando e-mails.");
    await fetchEmails(); switchTab("emails");
    return true;
  }
  if(/meus e-?mails?/.test(t)){
    switchTab("emails");
    const acao = emailsData.filter(e=>e.balde==="acao");
    let fala = emailsData.length + " e-mails na caixa, " + acao.length + " pedindo ação.";
    if(acao.length) fala += " " + acao.slice(0,3).map(e=>e.resumo).join(" ");
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/tem e-?mail importante/.test(t)){
    switchTab("emails");
    const acao = emailsData.filter(e=>e.balde==="acao");
    const fala = acao.length ? (acao.length + " pedindo ação: " + acao.slice(0,3).map(e=>e.resumo).join(" ")) : ("Nenhum e-mail importante agora, " + CONFIG.address + ".");
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/atualizar noticias/.test(t)){
    addLine("asst", "Atualizando notícias..."); speak("Atualizando notícias.");
    await fetchNews(true); switchTab("noticias");
    return true;
  }
  if(/^noticias de (.+)/.test(t) || /noticias sobre (.+)/.test(t)){
    switchTab("noticias");
    const m = t.match(/noticias (?:de|sobre) (.+)/);
    const asked = m ? m[1] : "";
    const subject = Object.keys(newsData).find(s => stripAccents(s).includes(asked)) || Object.keys(newsData)[0];
    const items = (newsData[subject]||[]).slice(0,3).map(i=>i.title);
    const fala = items.length ? ("Em " + subject + ": " + items.join("; ") + ".") : "Sem manchetes disponíveis agora.";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/^noticias$/.test(t)){
    switchTab("noticias");
    const all = Object.entries(newsData).map(([s,items])=> s + ": " + (items[0]?items[0].title:"sem manchete"));
    const fala = all.length ? all.join(". ") : "Sem notícias carregadas ainda.";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/^bom dia/.test(t)){
    switchTab("digest");
    addLine("asst", "Preparando seu briefing..."); 
    await buildDigest(true);
    return true;
  }

  return false;
}

/* ---------- TABS ---------- */
function switchTab(name){
  document.querySelectorAll(".tabbtn").forEach(b=> b.classList.toggle("active", b.dataset.tab===name));
  document.querySelectorAll(".panel").forEach(p=> p.classList.remove("show"));
  const panel = document.getElementById(name+"Panel");
  if(panel) panel.classList.add("show");
}
document.querySelectorAll(".tabbtn").forEach(btn=>{
  btn.addEventListener("click", ()=> switchTab(btn.dataset.tab));
});

/* ---------- SETTINGS MODAL ---------- */
document.getElementById("gearBtn").addEventListener("click", ()=>{
  renderCalendarRows(); renderEmailRows(); populateVoiceSelect(); renderNewsSettings(); renderModelSettings();
  document.getElementById("settingsOverlay").style.display = "flex";
});
document.getElementById("settingsClose").addEventListener("click", ()=>{
  document.getElementById("settingsOverlay").style.display = "none";
});
document.querySelectorAll(".set-tabbtn").forEach(btn=>{
  btn.addEventListener("click", ()=>{
    document.querySelectorAll(".set-tabbtn").forEach(b=>b.classList.remove("active"));
    document.querySelectorAll(".set-section").forEach(s=>s.classList.remove("show"));
    btn.classList.add("active");
    document.getElementById("set-"+btn.dataset.set).classList.add("show");
  });
});

function renderCalendarRows(){
  const cals = loadCalendars();
  const wrap = document.getElementById("calendarRows");
  wrap.innerHTML = "";
  cals.forEach((c,i)=>{
    const row = document.createElement("div"); row.className = "set-row";
    row.innerHTML = '<div class="row-grid">' +
      '<input placeholder="Nome" value="'+escapeAttr(c.name)+'" data-f="name">' +
      '<input type="color" value="'+c.color+'" data-f="color">' +
      '<button class="rm-row">✕</button></div>' +
      '<input placeholder="Cole o link secreto iCal aqui" value="'+escapeAttr(c.icsUrl)+'" data-f="icsUrl" style="margin-top:6px;">';
    row.querySelector(".rm-row").addEventListener("click", ()=>{ cals.splice(i,1); saveJSON("apollo_calendars", cals); renderCalendarRows(); });
    row.querySelectorAll("[data-f]").forEach(inp=>{
      inp.addEventListener("change", ()=>{ cals[i][inp.dataset.f] = inp.value; saveJSON("apollo_calendars", cals); });
    });
    wrap.appendChild(row);
  });
}
document.getElementById("addCalendarRow").addEventListener("click", ()=>{
  const cals = loadCalendars();
  cals.push({ id:"cal"+Date.now(), name:"Nova agenda", color:"#1fb2ff", icsUrl:"" });
  saveJSON("apollo_calendars", cals);
  renderCalendarRows();
});

function renderEmailRows(){
  const accs = loadEmailAccounts();
  const wrap = document.getElementById("emailRows");
  wrap.innerHTML = "";
  accs.forEach((a,i)=>{
    const row = document.createElement("div"); row.className = "set-row";
    row.innerHTML = '<div class="row-grid">' +
      '<input placeholder="Apelido" value="'+escapeAttr(a.alias)+'" data-f="alias">' +
      '<input type="color" value="'+a.color+'" data-f="color">' +
      '<button class="rm-row">✕</button></div>' +
      '<input placeholder="seuemail@gmail.com" value="'+escapeAttr(a.email)+'" data-f="email" style="margin-top:6px;">' +
      '<input placeholder="Senha de app (16 letras)" type="password" value="'+escapeAttr(a.appPassword)+'" data-f="appPassword" style="margin-top:6px;">';
    row.querySelector(".rm-row").addEventListener("click", ()=>{ accs.splice(i,1); saveJSON("apollo_emails", accs); renderEmailRows(); });
    row.querySelectorAll("[data-f]").forEach(inp=>{
      inp.addEventListener("change", ()=>{ accs[i][inp.dataset.f] = inp.value; saveJSON("apollo_emails", accs); });
    });
    wrap.appendChild(row);
  });
}
document.getElementById("addEmailRow").addEventListener("click", ()=>{
  const accs = loadEmailAccounts();
  accs.push({ id:"em"+Date.now(), email:"", appPassword:"", alias:"Nova conta", color:"#1fb2ff", host:"imap.gmail.com" });
  saveJSON("apollo_emails", accs);
  renderEmailRows();
});

function renderNewsSettings(){
  const cfg = loadNewsConfig();
  document.getElementById("newsSubjects").value = cfg.subjects.join(", ");
  document.getElementById("newsCount").value = cfg.count;
  document.getElementById("newsCountVal").textContent = cfg.count;
}
document.getElementById("newsCount").addEventListener("input", (e)=>{
  document.getElementById("newsCountVal").textContent = e.target.value;
});
document.getElementById("saveNewsBtn").addEventListener("click", ()=>{
  const cfg = loadNewsConfig();
  cfg.subjects = document.getElementById("newsSubjects").value.split(",").map(s=>s.trim()).filter(Boolean);
  cfg.count = parseInt(document.getElementById("newsCount").value,10);
  saveJSON("apollo_news_config", cfg);
  fetchNews(true);
});

function renderModelSettings(){
  const cur = loadModelLevel();
  document.querySelectorAll(".model-opt").forEach(opt=>{
    const radio = opt.querySelector("input");
    const isActive = opt.dataset.model === cur;
    radio.checked = isActive;
    opt.classList.toggle("active", isActive);
  });
  document.getElementById("economyToggle").checked = isEconomyMode();
}
document.querySelectorAll(".model-opt").forEach(opt=>{
  opt.addEventListener("click", ()=>{
    saveModelLevel(opt.dataset.model);
    renderModelSettings();
  });
});
document.getElementById("economyToggle").addEventListener("change", (e)=>{
  setEconomyMode(e.target.checked);
});

document.getElementById("voiceRate").addEventListener("input", (e)=>{
  document.getElementById("voiceRateVal").textContent = (+e.target.value).toFixed(2);
});
document.getElementById("voicePitch").addEventListener("input", (e)=>{
  document.getElementById("voicePitchVal").textContent = (+e.target.value).toFixed(2);
});
document.getElementById("voiceTestBtn").addEventListener("click", ()=>{
  const uri = document.getElementById("voiceSelect").value;
  const rate = +document.getElementById("voiceRate").value;
  const pitch = +document.getElementById("voicePitch").value;
  const testVoice = voices.find(v=>v.voiceURI===uri) || selectedVoice;
  const utt = new SpeechSynthesisUtterance("Sistemas online. Estou ouvindo, " + CONFIG.address + ".");
  utt.lang = "pt-BR"; utt.rate = rate; utt.pitch = pitch;
  if(testVoice) utt.voice = testVoice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utt);
});
document.getElementById("voiceSaveBtn").addEventListener("click", ()=>{
  const uri = document.getElementById("voiceSelect").value;
  const rate = +document.getElementById("voiceRate").value;
  const pitch = +document.getElementById("voicePitch").value;
  saveVoicePrefs({ voiceURI:uri, rate, pitch });
  const chosen = voices.find(v=>v.voiceURI===uri);
  if(chosen) selectedVoice = chosen;
});

function escapeAttr(s){ return (s||"").replace(/"/g,"&quot;"); }

/* ---------- BOTÃO DIGEST ---------- */
document.getElementById("digestBtnMain").addEventListener("click", ()=> buildDigest(true));

/* ══════════════════════════════════════════════════════════════════
   MÓDULOS NOVOS — TAREFAS · FINANÇAS · ESTUDOS · AUTOMAÇÃO ·
   APRESENTAÇÃO · TELEGRAM. Tudo envelopado: usa CONFIG, callClaude,
   speak, addLine, processCommand, buildSystemPrompt já existentes.
   ══════════════════════════════════════════════════════════════════ */

/* ---------- TAREFAS & LEMBRETES ---------- */
let TASKS = loadJSON("apollo_tasks", []);
function saveTasks(){ saveJSON("apollo_tasks", TASKS); }

function parseTaskTime(text){
  // "às 18h" / "às 18:00" / "em 20 minutos" / "em 1 hora"
  let m = text.match(/\bàs?\s*(\d{1,2})(?:[:h](\d{2}))?\b/i);
  if(m){
    const d = new Date();
    d.setHours(parseInt(m[1],10), m[2]?parseInt(m[2],10):0, 0, 0);
    if(d < new Date()) d.setDate(d.getDate()+1);
    return d.toISOString();
  }
  m = text.match(/\bem\s+(\d+)\s*min/i);
  if(m){ const d = new Date(); d.setMinutes(d.getMinutes()+parseInt(m[1],10)); return d.toISOString(); }
  m = text.match(/\bem\s+(\d+)\s*h(ora)?/i);
  if(m){ const d = new Date(); d.setHours(d.getHours()+parseInt(m[1],10)); return d.toISOString(); }
  return null;
}
function addTask(rawText){
  const dueAt = parseTaskTime(rawText);
  const text = rawText.replace(/\bàs?\s*\d{1,2}(?:[:h]\d{2})?\b/i,"").replace(/\bem\s+\d+\s*(min\w*|h(ora)?\w*)\b/i,"").trim();
  TASKS.push({ id:"t"+Date.now(), text: text || rawText, dueAt, done:false, notified:false });
  saveTasks();
  renderTasksPanel();
}
function completeTaskByText(fragment){
  const f = stripAccents(fragment);
  const t = TASKS.find(x=> !x.done && stripAccents(x.text).includes(f));
  if(t){ t.done = true; saveTasks(); renderTasksPanel(); return t; }
  return null;
}
function fmtDue(iso){
  if(!iso) return "sem horário";
  const d = new Date(iso);
  const isToday = d.toDateString() === new Date().toDateString();
  return (isToday ? "hoje " : d.toLocaleDateString("pt-BR")+" ") + d.toTimeString().slice(0,5);
}
function renderTasksPanel(){
  const el = document.getElementById("tarefasContent");
  const pendentes = TASKS.filter(t=>!t.done).sort((a,b)=> (a.dueAt||"9999") < (b.dueAt||"9999") ? -1:1);
  const feitas = TASKS.filter(t=>t.done);
  document.getElementById("tabTaskBadge").textContent = pendentes.length;
  document.getElementById("tabTaskBadge").classList.toggle("show", pendentes.length>0);
  if(!TASKS.length){ el.innerHTML = '<div class="digest-empty">Nenhuma tarefa ainda. Diga "me lembra de..." ou use o campo acima.</div>'; return; }
  let html = "";
  pendentes.forEach(t=>{
    html += '<div class="ag-event" data-id="'+t.id+'" style="cursor:pointer;"><div class="ag-time mono">'+fmtDue(t.dueAt)+'</div>' +
      '<div style="flex:1;"><div class="ag-title">'+escapeHtml(t.text)+'</div></div><div style="color:var(--green);">✓</div></div>';
  });
  if(feitas.length){
    html += '<div class="ag-day-label mono" style="opacity:.6;">CONCLUÍDAS</div>';
    feitas.slice(-6).forEach(t=> html += '<div class="ag-event" style="opacity:.5; border-left-color:var(--muted);"><div class="ag-time mono">✓</div><div style="flex:1;"><div class="ag-title" style="text-decoration:line-through;">'+escapeHtml(t.text)+'</div></div></div>');
  }
  el.innerHTML = html;
  el.querySelectorAll(".ag-event[data-id]").forEach(row=>{
    row.addEventListener("click", ()=>{
      const t = TASKS.find(x=>x.id===row.dataset.id);
      if(t){ t.done = true; saveTasks(); renderTasksPanel(); }
    });
  });
}
document.getElementById("taskAddBtn").addEventListener("click", ()=>{
  const v = document.getElementById("taskInput").value.trim();
  if(!v) return;
  addTask(v);
  document.getElementById("taskInput").value = "";
});
document.getElementById("taskInput").addEventListener("keydown", (e)=>{
  if(e.key==="Enter"){ document.getElementById("taskAddBtn").click(); }
});
function checkDueTasks(){
  const now = new Date();
  let disparados = 0;
  TASKS.filter(t=> !t.done && !t.notified && t.dueAt && new Date(t.dueAt) <= now).forEach(t=>{
    t.notified = true;
    disparados++;
    addLine("asst", "Lembrete: " + t.text + ".");
    speak(CONFIG.address + ", lembrete: " + t.text + ".");
  });
  saveTasks();
  const pend = TASKS.filter(t=>!t.done).length;
  recordAgentRun("tarefas", { metric: pend + " pendentes" + (disparados ? (" · " + disparados + " disparado(s)") : "") });
}

/* ---------- FINANÇAS ---------- */
let FINANCE = loadJSON("apollo_finance", []);
function saveFinance(){ saveJSON("apollo_finance", FINANCE); }
function financeGoal(){ return loadJSON("apollo_finance_goal", { amount:500 }).amount; }

function parseFinanceEntry(text){
  const m = text.match(/(\d+(?:[.,]\d{1,2})?)/);
  const amount = m ? parseFloat(m[1].replace(",",".")) : null;
  let desc = text.replace(/r\$?\s*\d+(?:[.,]\d{1,2})?/i,"").replace(/reais?|gastei|com|em|no|na/gi," ").replace(/\s+/g," ").trim();
  return { amount, desc: desc || "gasto" };
}
function addExpense(rawText){
  const { amount, desc } = parseFinanceEntry(rawText);
  if(!amount) return null;
  const entry = { id:"f"+Date.now(), amount, desc, date: new Date().toISOString() };
  FINANCE.push(entry);
  saveFinance();
  renderFinancePanel();
  return entry;
}
function financeThisMonthTotal(){
  const now = new Date();
  return FINANCE.filter(f=>{ const d=new Date(f.date); return d.getMonth()===now.getMonth() && d.getFullYear()===now.getFullYear(); })
    .reduce((s,f)=> s+f.amount, 0);
}
function renderFinancePanel(){
  const goal = financeGoal();
  const gasto = financeThisMonthTotal();
  const guardado = Math.max(0, goal - gasto);
  const pct = Math.min(100, Math.round((guardado/goal)*100));
  document.getElementById("financeGoalBar").innerHTML =
    '<div class="ag-next"><div class="ag-title">Meta de guardar R$ '+goal.toFixed(0)+'/mês</div>' +
    '<div class="ag-count mono">gastou R$ '+gasto.toFixed(2)+' este mês · projeção de guardar R$ '+guardado.toFixed(2)+'</div>' +
    '<div style="background:#0d1626; border-radius:8px; height:8px; margin-top:8px; overflow:hidden;"><div style="width:'+pct+'%; height:100%; background:linear-gradient(90deg,var(--theme),var(--violet));"></div></div></div>';

  // gráfico simples: gasto por dia dos últimos 7 dias
  const days = [];
  for(let i=6;i>=0;i--){ const d = new Date(); d.setDate(d.getDate()-i); days.push(d); }
  const totals = days.map(d=> FINANCE.filter(f=> new Date(f.date).toDateString()===d.toDateString()).reduce((s,f)=>s+f.amount,0));
  const max = Math.max(1, ...totals);
  let bars = '<svg viewBox="0 0 280 90" style="width:100%; max-width:400px;">';
  totals.forEach((v,i)=>{
    const h = (v/max)*70;
    bars += '<rect x="'+(i*40+8)+'" y="'+(80-h)+'" width="24" height="'+h+'" rx="4" fill="#1fb2ff" opacity="0.85"/>';
    bars += '<text x="'+(i*40+20)+'" y="89" font-size="8" fill="#5f7690" text-anchor="middle" font-family="monospace">'+days[i].toLocaleDateString("pt-BR",{weekday:"short"}).slice(0,3)+'</text>';
  });
  bars += '</svg>';
  document.getElementById("financeChart").innerHTML = bars;

  const el = document.getElementById("financeContent");
  const recent = FINANCE.slice(-10).reverse();
  el.innerHTML = recent.length ? recent.map(f=>
    '<div class="em-item"><span class="em-dot" style="background:#f7931a;"></span><div style="flex:1;"><div class="em-from">R$ '+f.amount.toFixed(2)+'</div><div class="em-summary">'+escapeHtml(f.desc)+'</div></div><span class="em-time">'+timeAgo(f.date)+'</span></div>'
  ).join("") : '<div class="digest-empty">Nenhum gasto registrado ainda.</div>';
}
document.getElementById("financeAddBtn").addEventListener("click", ()=>{
  const v = document.getElementById("financeInput").value.trim();
  if(!v) return;
  if(addExpense(v)) document.getElementById("financeInput").value = "";
});
document.getElementById("financeInput").addEventListener("keydown", (e)=>{ if(e.key==="Enter") document.getElementById("financeAddBtn").click(); });

/* ---------- ESTUDOS ---------- */
let STUDY = loadJSON("apollo_study", []);
function saveStudy(){ saveJSON("apollo_study", STUDY); }
function parseStudyEntry(text){
  const m = text.match(/(\d+)\s*min/i) || text.match(/^(\d+)\b/);
  const minutes = m ? parseInt(m[1],10) : null;
  const topic = text.replace(/\d+\s*min\w*/i,"").replace(/^\d+\s*/,"").replace(/de\s+/i,"").trim();
  return { minutes: minutes || 0, topic: topic || "estudo" };
}
function addStudySession(rawText){
  const { minutes, topic } = parseStudyEntry(rawText);
  STUDY.push({ id:"s"+Date.now(), minutes, topic, date: new Date().toISOString() });
  saveStudy();
  renderStudyPanel();
}
function suggestNextTopic(){
  const covered = new Set(STUDY.map(s=> stripAccents(s.topic)));
  const learningNotes = NOTES.filter(n=> n.area==="aprendizado" || n.area==="metas");
  const next = learningNotes.find(n=> !covered.has(stripAccents(n.title)));
  return next ? next.title + ": " + next.body : null;
}
function renderStudyPanel(){
  const sug = suggestNextTopic();
  document.getElementById("studySuggestion").innerHTML = sug
    ? '<div class="ag-next"><div class="ag-title">💡 Sugestão: '+escapeHtml(sug)+'</div></div>'
    : '';
  const totalMin = STUDY.reduce((s,x)=>s+x.minutes,0);
  const el = document.getElementById("studyContent");
  const recent = STUDY.slice(-10).reverse();
  let html = '<div class="ag-day-label mono">TOTAL: '+totalMin+' min registrados</div>';
  html += recent.length ? recent.map(s=>
    '<div class="ag-event"><div class="ag-time mono">'+s.minutes+'min</div><div style="flex:1;"><div class="ag-title">'+escapeHtml(s.topic)+'</div></div></div>'
  ).join("") : '<div class="digest-empty">Nenhuma sessão registrada ainda.</div>';
  el.innerHTML = html;
}
document.getElementById("studyAddBtn").addEventListener("click", ()=>{
  const v = document.getElementById("studyInput").value.trim();
  if(!v) return;
  addStudySession(v);
  document.getElementById("studyInput").value = "";
});
document.getElementById("studyInput").addEventListener("keydown", (e)=>{ if(e.key==="Enter") document.getElementById("studyAddBtn").click(); });

document.getElementById("studyQuizBtn").addEventListener("click", async ()=>{
  const last = STUDY[STUDY.length-1];
  const topic = last ? last.topic : (NOTES.find(n=>n.area==="aprendizado")||{}).title;
  if(!topic){ document.getElementById("quizContent").innerHTML = '<div class="digest-empty">Registre uma sessão de estudo primeiro.</div>'; return; }
  const key = localStorage.getItem("anthropic_key");
  document.getElementById("quizContent").innerHTML = '<div class="digest-empty">Preparando pergunta...</div>';
  if(!key){ document.getElementById("quizContent").innerHTML = '<div class="digest-empty">Precisa de uma chave de API pra gerar perguntas.</div>'; return; }
  try{
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST",
      headers:{ "x-api-key": key, "anthropic-version":"2023-06-01", "anthropic-dangerous-direct-browser-access":"true", "content-type":"application/json" },
      body: JSON.stringify({ model: CONFIG.model, max_tokens:200, messages:[{ role:"user", content:"Faça UMA pergunta curta de múltipla escolha (4 alternativas A-D) sobre: "+topic+". Responda só a pergunta e as alternativas, sem revelar a resposta ainda." }] })
    });
    const data = await res.json();
    const text = (data.content && data.content[0] && data.content[0].text) || "Não consegui gerar a pergunta.";
    document.getElementById("quizContent").innerHTML = '<div class="digest-card" style="margin-top:10px; white-space:pre-wrap;">'+escapeHtml(text)+'</div>';
    speak("Aqui vai uma pergunta sobre " + topic + ".");
  }catch(e){
    document.getElementById("quizContent").innerHTML = '<div class="digest-empty">Erro ao gerar pergunta.</div>';
  }
});

/* ---------- AUTOMAÇÃO (regras simples: horário → fala) ---------- */
function loadRules(){ return loadJSON("apollo_rules", [ { id:"r1", time:"22:00", text:"Hora de ir dormir, "+CONFIG.address+".", lastFired:null } ]); }
function saveRules(r){ saveJSON("apollo_rules", r); }
function renderRuleRows(){
  const rules = loadRules();
  const wrap = document.getElementById("ruleRows");
  wrap.innerHTML = "";
  rules.forEach((r,i)=>{
    const row = document.createElement("div"); row.className = "set-row";
    row.innerHTML = '<div class="row-grid">' +
      '<input type="time" value="'+(r.time||"22:00")+'" data-f="time">' +
      '<input placeholder="o que falar" value="'+escapeAttr(r.text)+'" data-f="text">' +
      '<button class="rm-row">✕</button></div>';
    row.querySelector(".rm-row").addEventListener("click", ()=>{ rules.splice(i,1); saveRules(rules); renderRuleRows(); });
    row.querySelectorAll("[data-f]").forEach(inp=> inp.addEventListener("change", ()=>{ rules[i][inp.dataset.f]=inp.value; saveRules(rules); }));
    wrap.appendChild(row);
  });
}
document.getElementById("addRuleRow").addEventListener("click", ()=>{
  const rules = loadRules();
  rules.push({ id:"r"+Date.now(), time:"09:00", text:"", lastFired:null });
  saveRules(rules);
  renderRuleRows();
});
function checkRules(){
  const rules = loadRules();
  const now = new Date();
  const hhmm = now.toTimeString().slice(0,5);
  const today = now.toDateString();
  let changed = false;
  let disparados = 0;
  rules.forEach(r=>{
    if(r.time === hhmm && r.lastFired !== today && r.text){
      r.lastFired = today; changed = true; disparados++;
      addLine("asst", r.text);
      speak(r.text);
    }
  });
  if(changed) saveRules(rules);
  recordAgentRun("automacao", { off: rules.length===0, metric: rules.length + " regra(s)" + (disparados ? (" · " + disparados + " disparada(s)") : "") });
}

/* ---------- MODO APRESENTAÇÃO ---------- */
let presentationOn = false;
let presentCycleInterval = null;
let silentMode = false;
const originalSpeakRef = speak;
speak = function(text){
  if(silentMode){
    addLine("asst", text); // mostra na tela, não fala
    return;
  }
  originalSpeakRef(text);
};
document.getElementById("presentBtn").addEventListener("click", ()=>{
  presentationOn = !presentationOn;
  document.getElementById("presentBtn").classList.toggle("active", presentationOn);
  document.body.classList.toggle("dl-highcontrast", presentationOn);
  if(presentationOn){
    const tabs = ["assistente","agenda","emails","noticias","digest","tarefas","financas","estudos"];
    let idx = 0;
    presentCycleInterval = setInterval(()=>{
      idx = (idx+1) % tabs.length;
      switchTab(tabs[idx]);
    }, 12000);
  } else if(presentCycleInterval){
    clearInterval(presentCycleInterval);
  }
});

/* ---------- TELEGRAM ---------- */
function loadTelegramConfig(){ return loadJSON("apollo_telegram", { token:"", chatId:"", enabled:false, lastUpdateId:0 }); }
function saveTelegramConfig(cfg){ saveJSON("apollo_telegram", cfg); }
let telegramPollTimer = null;

async function tgApi(token, method, params){
  const url = "https://api.telegram.org/bot" + token + "/" + method;
  const res = await fetch(ANTENNA_BASE + "/telegram?url=" + encodeURIComponent(url), {
    method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify(params||{})
  });
  if(!res.ok) throw new Error("telegram http " + res.status);
  return res.json();
}
async function telegramSend(text){
  const cfg = loadTelegramConfig();
  if(!cfg.token || !cfg.chatId) return;
  try{ await tgApi(cfg.token, "sendMessage", { chat_id: cfg.chatId, text }); }catch(e){}
}
async function telegramDetectChat(){
  const token = document.getElementById("tgToken").value.trim();
  if(!token){ return; }
  document.getElementById("tgStatusHint").textContent = "Procurando sua mensagem...";
  try{
    const data = await tgApi(token, "getUpdates", {});
    const updates = data.result || [];
    const last = updates[updates.length-1];
    if(last && last.message){
      document.getElementById("tgChatId").value = last.message.chat.id;
      document.getElementById("tgStatusHint").textContent = "Chat detectado! Clique em SALVAR TELEGRAM.";
    } else {
      document.getElementById("tgStatusHint").textContent = "Nenhuma mensagem encontrada. Mande uma mensagem pro seu bot no Telegram e tente de novo.";
    }
  }catch(e){
    document.getElementById("tgStatusHint").textContent = "Erro ao conectar (verifique o token e se a antena está rodando).";
  }
}
document.getElementById("tgDetectBtn").addEventListener("click", telegramDetectChat);
document.getElementById("tgSaveBtn").addEventListener("click", ()=>{
  const cfg = {
    token: document.getElementById("tgToken").value.trim(),
    chatId: document.getElementById("tgChatId").value.trim(),
    enabled: document.getElementById("tgEnabledToggle").checked,
    lastUpdateId: loadTelegramConfig().lastUpdateId || 0
  };
  saveTelegramConfig(cfg);
  document.getElementById("tgStatusHint").textContent = "Salvo.";
  setupTelegramPolling();
});
function renderTelegramSettings(){
  const cfg = loadTelegramConfig();
  document.getElementById("tgToken").value = cfg.token || "";
  document.getElementById("tgChatId").value = cfg.chatId || "";
  document.getElementById("tgEnabledToggle").checked = !!cfg.enabled;
}

async function telegramPollOnce(){
  const cfg = loadTelegramConfig();
  if(!cfg.enabled || !cfg.token){ recordAgentRun("telegram", { off:true }); return; }
  try{
    const data = await tgApi(cfg.token, "getUpdates", { offset: (cfg.lastUpdateId||0)+1, timeout:0 });
    const updates = data.result || [];
    for(const u of updates){
      cfg.lastUpdateId = u.update_id;
      const msg = u.message;
      if(!msg || !msg.text) continue;
      if(cfg.chatId && String(msg.chat.id) !== String(cfg.chatId)) continue;
      // trata a mensagem como um comando de voz digitado
      const handledLocally = await tryLocalCommand(msg.text);
      if(!handledLocally){
        const reply = await callClaude(msg.text);
        if(reply){ addLine("asst", reply); await telegramSend(reply); }
      } else {
        // pega a última linha do assistente pra ecoar no Telegram
        const lines = document.querySelectorAll("#transcript .line.asst");
        const lastLine = lines[lines.length-1];
        if(lastLine) await telegramSend(lastLine.textContent.replace(/^APOLLO/,"").trim());
      }
    }
    saveTelegramConfig(cfg);
    recordAgentRun("telegram", { metric: "conectado" + (updates.length ? (" · " + updates.length + " nova(s)") : "") });
  }catch(e){ recordAgentRun("telegram", { error:"falha ao falar com a API do Telegram" }); }
}
function setupTelegramPolling(){
  if(telegramPollTimer) clearInterval(telegramPollTimer);
  const cfg = loadTelegramConfig();
  if(cfg.enabled && cfg.token){
    telegramPollTimer = setInterval(telegramPollOnce, 5000);
    telegramPollOnce(); // primeira rodada imediata, já registra prova de vida
  } else {
    recordAgentRun("telegram", { off:true });
  }
}

/* ---------- COMANDOS DE VOZ DOS NOVOS MÓDULOS ---------- */
const tryLocalCommandUpgrade1 = tryLocalCommand;
tryLocalCommand = async function(text){
  const t = stripAccents(text);

  if(/me lembra de |lembrete de /.test(t)){
    switchTab("tarefas");
    const clean = text.replace(/^.*?(me lembra de|lembrete de)\s*/i,"");
    addTask(clean);
    const fala = "Anotado, " + CONFIG.address + ": " + clean + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/marcar .* como feita|concluir /.test(t)){
    const frag = text.replace(/^.*?(marcar|concluir)\s*/i,"").replace(/como feita/i,"").trim();
    const done = completeTaskByText(frag);
    const fala = done ? ("Tarefa concluída: " + done.text + ".") : "Não encontrei essa tarefa.";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/minhas tarefas|o que eu tenho pra fazer/.test(t)){
    switchTab("tarefas");
    const pend = TASKS.filter(x=>!x.done);
    const fala = pend.length ? (pend.length + " tarefas pendentes: " + pend.slice(0,4).map(x=>x.text).join("; ")+".") : "Nenhuma tarefa pendente.";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/gastei |gasto de /.test(t)){
    switchTab("financas");
    const clean = text.replace(/^.*?gastei\s*/i,"").replace(/^.*?gasto de\s*/i,"");
    const entry = addExpense(clean);
    const fala = entry ? ("Registrado: R$ " + entry.amount.toFixed(2) + " em " + entry.desc + ".") : "Não entendi o valor gasto.";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/quanto (eu )?guardei|resumo financeiro|minhas financas/.test(t)){
    switchTab("financas");
    const gasto = financeThisMonthTotal();
    const guardado = Math.max(0, financeGoal()-gasto);
    const fala = "Você gastou R$ " + gasto.toFixed(2) + " esse mês. Na meta de guardar R$ " + financeGoal().toFixed(0) + ", ainda sobram R$ " + guardado.toFixed(2) + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/estudei /.test(t)){
    switchTab("estudos");
    const clean = text.replace(/^.*?estudei\s*/i,"");
    addStudySession(clean);
    const fala = "Sessão registrada, " + CONFIG.address + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/me testa|faz uma pergunta/.test(t)){
    switchTab("estudos");
    document.getElementById("studyQuizBtn").click();
    return true;
  }

  return tryLocalCommandUpgrade1(text);
};

/* ---------- CONTEXTO COMPACTO EXTRA (tarefas + finanças) ---------- */
const buildCompactContextForPromptUpgrade1 = buildCompactContextForPrompt;
buildCompactContextForPrompt = function(){
  const base = buildCompactContextForPromptUpgrade1();
  const extra = [];
  const pend = TASKS.filter(x=>!x.done);
  if(pend.length) extra.push("Tarefas pendentes: " + pend.slice(0,5).map(x=>x.text).join(" · "));
  const gasto = financeThisMonthTotal();
  if(FINANCE.length) extra.push("Gasto do mês: R$ " + gasto.toFixed(2) + " (meta guardar R$ " + financeGoal().toFixed(0) + ")");
  if(!extra.length) return base;
  return (base ? base+"\n" : "") + extra.join("\n");
};

/* ---------- INICIALIZAÇÃO DOS NOVOS MÓDULOS ---------- */
function initUpgradeModules2(){
  renderTasksPanel();
  renderFinancePanel();
  renderStudyPanel();
  renderRuleRows();
  renderTelegramSettings();
  setupTelegramPolling();
  setInterval(checkDueTasks, 30*1000);
  setInterval(checkRules, 30*1000);
}

/* ---------- INICIALIZAÇÃO DOS MÓDULOS ---------- */
function initUpgradeModules(){
  fetchAgenda();
  fetchEmails();
  fetchNews(false);
  checkAutoDigest();
  setInterval(fetchAgenda, 10*60*1000);
  setInterval(fetchEmails, 15*60*1000);
  setInterval(()=>fetchNews(false), 30*60*1000);
  initUpgradeModules2();
  initAgentsPanel();
}

/* ══════════════════════════════════════════════════════════════════
   PAINEL DE AGENTES 🛰 — telemetria (Fase 2) + constelação (Fase 3)
   Zero IA, zero rede externa: só lê o que os próprios agentes já
   gravam no localStorage. A animação é função direta do dado.
   ══════════════════════════════════════════════════════════════════ */

const AGENT_STALE_FACTOR = 2.5; // agente "atrasado" quando passa de 2.5x a cadência esperada
const AGENT_CONTINUOUS_STALE_MIN = 2; // watcher contínuo sem bater há mais de 2min = atrasado

const AGENT_DEFS = [
  { id:"agenda",    nome:"Agenda",    icon:"📅", faz:"Busca e mescla seus calendários do Google (iCal).", every_min:10,   arquivo:"apollo_calendars",       run: ()=>fetchAgenda() },
  { id:"emails",    nome:"E-mails",   icon:"✉",  faz:"Lê a caixa de entrada via IMAP e separa Ação/Info/Ruído.", every_min:15,   arquivo:"apollo_emails",          run: ()=>fetchEmails() },
  { id:"noticias",  nome:"Notícias",  icon:"📰", faz:"Busca manchetes dos seus assuntos via Google News RSS.", every_min:30,   arquivo:"apollo_news_cache",      run: ()=>fetchNews(true) },
  { id:"tarefas",   nome:"Tarefas",   icon:"✅", faz:"Verifica lembretes vencidos e avisa por voz.", every_min:null, arquivo:"apollo_tasks",           run: ()=>checkDueTasks() },
  { id:"automacao", nome:"Automação", icon:"⚙",  faz:"Confere regras de horário e dispara falas.", every_min:null, arquivo:"apollo_rules",           run: ()=>checkRules() },
  { id:"telegram",  nome:"Telegram",  icon:"📨", faz:"Checa mensagens novas do seu bot e responde.", every_min:5/60,  arquivo:"apollo_telegram",        run: ()=>telegramPollOnce() },
  { id:"digest",    nome:"Digest",    icon:"☀",  faz:"Monta e fala seu briefing da manhã.", every_min:1440, arquivo:"apollo_last_digest",     run: ()=>buildDigest(true) }
];

function recordAgentRun(id, info){
  const state = loadJSON("apollo_agents_lastrun", {});
  const now = new Date().toISOString();
  if(info && info.off){
    state[id] = Object.assign({}, state[id], { off:true });
  } else if(info && info.error){
    state[id] = { last: now, error: info.error, off:false };
  } else {
    state[id] = { last: now, metric: (info && info.metric) || "", off:false, error:null };
  }
  saveJSON("apollo_agents_lastrun", state);
}

function getAgentsState(){
  const stored = loadJSON("apollo_agents_lastrun", {});
  const now = Date.now();
  const agents = AGENT_DEFS.map(def=>{
    const s = stored[def.id] || {};
    let state, phase = null, age_min = null, next_in_min = null;

    if(s.off){
      state = "off";
    } else if(!s.last){
      state = "idle";
    } else if(s.error){
      state = "error";
      age_min = (now - new Date(s.last).getTime())/60000;
    } else {
      age_min = (now - new Date(s.last).getTime())/60000;
      if(def.every_min === null){
        // agente contínuo (watcher): não tem ciclo, só heartbeat
        state = age_min > AGENT_CONTINUOUS_STALE_MIN ? "stale" : "ok";
      } else {
        phase = Math.min(1, age_min / def.every_min);
        next_in_min = Math.max(0, def.every_min - age_min);
        state = age_min > def.every_min * AGENT_STALE_FACTOR ? "stale" : "ok";
      }
    }

    return {
      id: def.id, nome: def.nome, icon: def.icon, faz: def.faz,
      every_min: def.every_min, last: s.last || null, age_min, next_in_min, phase,
      state, metric: s.metric || "", detail: s.error || s.metric || "",
      run: def.run, arquivo: def.arquivo, continuous: def.every_min === null
    };
  });

  const resumo = {
    total: agents.length,
    ok: agents.filter(a=>a.state==="ok").length,
    atencao: agents.filter(a=>a.state==="stale"||a.state==="error").length,
    off: agents.filter(a=>a.state==="off"||a.state==="idle").length,
    pior: (agents.find(a=>a.state==="error") || agents.find(a=>a.state==="stale") || {}).id || null
  };
  return { ok:true, now: new Date(now).toISOString(), agents, resumo };
}

/* ---------- formatação humana ---------- */
function humanAge(min){
  if(min == null) return "—";
  if(min < 1) return "agora mesmo";
  if(min < 60) return "há " + Math.round(min) + " min";
  const h = min/60;
  if(h < 24) return "há " + h.toFixed(1).replace(".0","") + " h";
  return "há " + Math.round(h/24) + " d";
}
function humanNext(min){
  if(min == null) return "—";
  if(min <= 0) return "a qualquer momento";
  if(min < 60) return "em " + Math.round(min) + " min";
  return "em " + (min/60).toFixed(1).replace(".0","") + " h";
}
function humanCadence(every_min){
  if(every_min == null) return "contínuo";
  if(every_min < 1) return "a cada " + Math.round(every_min*60) + "s";
  if(every_min < 60) return "a cada " + every_min + " min";
  if(every_min === 1440) return "1× por dia";
  return "a cada " + (every_min/60) + " h";
}
function agentStateColor(state){
  switch(state){
    case "ok": return "var(--dl-green, #10b981)";
    case "stale": return "var(--dl-yellow, #ffc857)";
    case "error": return "var(--dl-red, #ff5547)";
    default: return "var(--dl-txt3, #56698a)"; // idle / off
  }
}
function agentStateLabel(state){
  return { ok:"em dia", stale:"atrasado", error:"com erro", idle:"nunca rodou", off:"desligado" }[state] || state;
}

/* ---------- constelação SVG ---------- */
let selectedAgentId = null;
let agentsRafId = null;
let agentsPulses = []; // {agentIdx, t, speed}
let agentsRingAngle = 0;
let agentsPanelVisible = false;

function agentsLayout(){
  const W = 640, H = 400, cx = W/2, cy = H/2;
  const n = AGENT_DEFS.length;
  const rx = 250, ry = 150;
  const pos = {};
  AGENT_DEFS.forEach((def,i)=>{
    const angle = (i/n) * Math.PI*2 - Math.PI/2;
    pos[def.id] = { x: cx + rx*Math.cos(angle), y: cy + ry*Math.sin(angle) };
  });
  return { W, H, cx, cy, pos };
}

function renderAgentsConstellation(){
  const data = getAgentsState();
  const { W, H, cx, cy, pos } = agentsLayout();
  const container = document.getElementById("agentsConstContainer");
  if(!container) return;

  let raysSvg = "", nodesSvg = "";
  data.agents.forEach(a=>{
    const p = pos[a.id];
    const color = agentStateColor(a.state);
    raysSvg += '<line x1="'+cx+'" y1="'+cy+'" x2="'+p.x+'" y2="'+p.y+'" stroke="'+color+'" stroke-width="0.7" opacity="0.16"/>';

    const R = 26;
    const hex = hexPoints(p.x, p.y, R);
    const errorPulse = a.state === "error" ? ' class="agent-error-pulse"' : (a.state==="stale" ? ' class="agent-stale-pulse"' : '');

    // arco de ciclo (ou arco curto girando pra contínuo)
    let arcSvg = "";
    if(a.continuous){
      arcSvg = '<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(R+8)+'" fill="none" stroke="'+color+'" stroke-width="2" opacity="0.5" ' +
        'stroke-dasharray="14 74" class="agent-continuous-ring" data-cx="'+p.x+'" data-cy="'+p.y+'"/>';
    } else if(a.phase != null){
      const circumf = 2*Math.PI*(R+8);
      const dash = circumf * a.phase;
      arcSvg = '<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(R+8)+'" fill="none" stroke="#1a2740" stroke-width="3" opacity="0.6"/>' +
        '<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(R+8)+'" fill="none" stroke="'+color+'" stroke-width="3" ' +
        'stroke-dasharray="'+dash+' '+circumf+'" stroke-linecap="round" transform="rotate(-90 '+p.x+' '+p.y+')" ' +
        (a.phase > 0.92 ? 'class="agent-arc-warn"' : '') + '/>';
    }

    nodesSvg += '<g class="agent-node" data-id="'+a.id+'" style="cursor:pointer;">' +
      arcSvg +
      '<polygon points="'+hex+'" fill="'+color+'" opacity="0.85"'+errorPulse+'>' +
        '<title>'+escapeXml(a.nome)+' — '+agentStateLabel(a.state)+'\n'+escapeXml(a.faz)+'\núltima: '+humanAge(a.age_min)+' · próxima: '+humanNext(a.next_in_min)+'</title>' +
      '</polygon>' +
      '<text x="'+p.x+'" y="'+(p.y+5)+'" text-anchor="middle" font-size="16">'+a.icon+'</text>' +
      '<text x="'+p.x+'" y="'+(p.y+R+16)+'" text-anchor="middle" fill="#dff2ff" font-size="10" font-family="SF Mono, monospace">'+escapeXml(a.nome)+'</text>' +
      '<text x="'+p.x+'" y="'+(p.y+R+28)+'" text-anchor="middle" fill="#5f7690" font-size="8" font-family="SF Mono, monospace">'+escapeXml((a.metric||agentStateLabel(a.state)).slice(0,22))+'</text>' +
    '</g>';
  });

  const coreSvg =
    '<g id="agentsCore">' +
      '<polygon points="'+hexPoints(cx,cy,40)+'" fill="url(#agentsCoreGrad)" opacity="0.95"/>' +
      '<polygon points="'+hexPoints(cx,cy,54)+'" fill="none" stroke="var(--dl-primary,#52cfff)" stroke-width="1.2" opacity="0.5" class="agents-ring-1"/>' +
      '<polygon points="'+hexPoints(cx,cy,66)+'" fill="none" stroke="var(--dl-accent,#c2e9ff)" stroke-width="1" opacity="0.35" class="agents-ring-2"/>' +
      '<text x="'+cx+'" y="'+(cy+6)+'" text-anchor="middle" font-size="22">🛰</text>' +
      '<circle id="agentsCoreFlash" cx="'+cx+'" cy="'+cy+'" r="46" fill="var(--dl-primary,#52cfff)" opacity="0"/>' +
    '</g>';

  const defsSvg = '<defs><radialGradient id="agentsCoreGrad" cx="40%" cy="35%" r="65%">' +
    '<stop offset="0%" stop-color="#f1fbff"/><stop offset="45%" stop-color="#c2e9ff"/><stop offset="100%" stop-color="#52cfff"/>' +
    '</radialGradient></defs>';

  let pulsesSvg = '<g id="agentsPulseLayer">';
  for(let i=0;i<10;i++) pulsesSvg += '<circle class="agent-pulse" r="2.6" fill="#ffffff" opacity="0"/>';
  pulsesSvg += '</g>';

  container.innerHTML = '<svg viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg">' + defsSvg + raysSvg + pulsesSvg + nodesSvg + coreSvg + '</svg>';

  container.querySelectorAll(".agent-node").forEach(g=>{
    g.addEventListener("click", ()=> selectAgent(g.getAttribute("data-id")));
  });

  injectAgentsAnimStyle();
  renderAgentsSummary(data);
  renderAgentsList(data);
  renderAgentsDetail(data);
  document.getElementById("tabAgentBadge").textContent = data.resumo.atencao;
  document.getElementById("tabAgentBadge").classList.toggle("show", data.resumo.atencao>0);

  return data;
}

function hexPoints(cx, cy, r){
  const pts = [];
  for(let i=0;i<6;i++){
    const a = Math.PI/3*i - Math.PI/2;
    pts.push((cx+r*Math.cos(a)).toFixed(1) + "," + (cy+r*Math.sin(a)).toFixed(1));
  }
  return pts.join(" ");
}
function escapeXml(s){ return (s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }

function injectAgentsAnimStyle(){
  if(document.getElementById("agentsAnimStyle")) return;
  const style = document.createElement("style");
  style.id = "agentsAnimStyle";
  style.textContent =
    '@keyframes agentErrorPulse{ 0%,100%{ opacity:.85; transform:scale(1);} 50%{ opacity:.35; transform:scale(1.18);} }' +
    '.agent-error-pulse{ animation: agentErrorPulse .9s ease-in-out infinite; transform-origin:center; transform-box:fill-box; }' +
    '@keyframes agentStalePulse{ 0%,100%{ opacity:.85;} 50%{ opacity:.5;} }' +
    '.agent-stale-pulse{ animation: agentStalePulse 2.2s ease-in-out infinite; }' +
    '@keyframes agentArcWarn{ 0%,100%{ opacity:1;} 50%{ opacity:.3;} }' +
    '.agent-arc-warn{ animation: agentArcWarn 1s ease-in-out infinite; }' +
    '@media (prefers-reduced-motion: reduce){ .agent-error-pulse,.agent-stale-pulse,.agent-arc-warn{ animation:none !important; } }';
  document.head.appendChild(style);
}

function renderAgentsSummary(data){
  const el = document.getElementById("agentsSummary");
  el.innerHTML =
    '<div><b style="color:var(--dl-green,#10b981)">'+data.resumo.ok+'</b>em dia</div>' +
    '<div><b style="color:var(--dl-yellow,#ffc857)">'+data.resumo.atencao+'</b>atenção</div>' +
    '<div><b style="color:var(--dl-txt3,#56698a)">'+data.resumo.off+'</b>desligados</div>';
}
function renderAgentsList(data){
  const el = document.getElementById("agentsList");
  el.innerHTML = data.agents.map(a=>
    '<div class="agent-row'+(a.id===selectedAgentId?" selected":"")+'" data-id="'+a.id+'">' +
    '<span class="ar-dot" style="background:'+agentStateColor(a.state)+'"></span>' +
    '<span class="ar-name">'+a.icon+' '+escapeHtml(a.nome)+'</span>' +
    '<span class="ar-state">'+agentStateLabel(a.state)+'</span></div>'
  ).join("");
  el.querySelectorAll(".agent-row").forEach(row=> row.addEventListener("click", ()=> selectAgent(row.dataset.id)));
}
function renderAgentsDetail(data){
  const el = document.getElementById("agentsDetail");
  if(!selectedAgentId){ el.innerHTML = '<div class="digest-empty">Clique num agente pra ver os detalhes.</div>'; return; }
  const a = data.agents.find(x=>x.id===selectedAgentId);
  if(!a){ el.innerHTML = '<div class="digest-empty">Agente não encontrado.</div>'; return; }
  el.innerHTML =
    '<div class="ad-name">'+a.icon+' '+escapeHtml(a.nome)+' <span style="color:'+agentStateColor(a.state)+';">● '+agentStateLabel(a.state)+'</span></div>' +
    '<div style="font-size:.74rem; color:var(--muted); margin-top:4px;">'+escapeHtml(a.faz)+'</div>' +
    '<div class="ad-row"><span>Cadência</span><span>'+humanCadence(a.every_min)+'</span></div>' +
    '<div class="ad-row"><span>Última rodada</span><span title="'+(a.last||"")+'">'+humanAge(a.age_min)+'</span></div>' +
    (a.every_min!=null ? '<div class="ad-row"><span>Próxima</span><span>'+humanNext(a.next_in_min)+'</span></div>' : '') +
    '<div class="ad-row"><span>Resultado</span><span>'+escapeHtml(a.detail || "—")+'</span></div>' +
    '<div class="ad-row"><span>Onde mora</span><span style="font-family:monospace; font-size:.65rem;">'+escapeHtml(a.arquivo)+'</span></div>' +
    (a.run ? '<button class="ad-run" id="agentRunBtn">▶ RODAR AGORA</button>' : '');
  const btn = document.getElementById("agentRunBtn");
  if(btn){
    btn.addEventListener("click", async ()=>{
      btn.disabled = true; btn.textContent = "RODANDO...";
      try{ await a.run(); }catch(e){}
      renderAgentsConstellation();
    });
  }
}
function selectAgent(id){
  selectedAgentId = (selectedAgentId === id) ? null : id;
  const data = getAgentsState();
  renderAgentsList(data);
  renderAgentsDetail(data);
  document.querySelectorAll(".agent-node").forEach(g=> g.style.opacity = (!selectedAgentId || g.getAttribute("data-id")===selectedAgentId) ? "1" : "0.4");
}

/* ---------- animação (rAF disciplinado por visibilidade) ---------- */
function agentsAnimTick(){
  if(!agentsPanelVisible || document.hidden){ agentsRafId = null; return; }

  agentsRingAngle += 0.4;
  const ring1 = document.querySelector(".agents-ring-1");
  const ring2 = document.querySelector(".agents-ring-2");
  const core = document.getElementById("agentsCore");
  if(ring1) ring1.setAttribute("transform", "rotate("+agentsRingAngle+" 320 200)");
  if(ring2) ring2.setAttribute("transform", "rotate("+(-agentsRingAngle*0.6)+" 320 200)");

  // arcos "contínuo" giram devagar
  document.querySelectorAll(".agent-continuous-ring").forEach(el=>{
    const x = el.getAttribute("data-cx"), y = el.getAttribute("data-cy");
    const cur = (parseFloat(el.getAttribute("data-angle")||"0") + 1.1) % 360;
    el.setAttribute("data-angle", cur);
    el.setAttribute("transform", "rotate("+cur+" "+x+" "+y+")");
  });

  // pulsos: só nascem em agentes saudáveis
  const layer = document.getElementById("agentsPulseLayer");
  if(layer){
    const { cx, cy, pos } = agentsLayout();
    const data = getAgentsState();
    const healthy = data.agents.filter(a=>a.state==="ok");
    const circles = layer.querySelectorAll(".agent-pulse");
    if(agentsPulses.length !== circles.length){
      agentsPulses = Array.from(circles).map(()=>({ t:Math.random(), active:false, agentId:null }));
    }
    circles.forEach((el,i)=>{
      const st = agentsPulses[i];
      if(!st.active){
        if(healthy.length && Math.random() < 0.01){
          st.active = true; st.t = 0;
          st.agentId = healthy[Math.floor(Math.random()*healthy.length)].id;
        } else { el.setAttribute("opacity","0"); return; }
      }
      const p = pos[st.agentId];
      if(!p){ st.active=false; return; }
      st.t += 0.018 + st.t*0.02; // acelera na chegada
      if(st.t >= 1){
        st.active = false;
        const flash = document.getElementById("agentsCoreFlash");
        if(flash){ flash.setAttribute("opacity","0.5"); setTimeout(()=> flash.setAttribute("opacity","0"), 180); }
        el.setAttribute("opacity","0");
        return;
      }
      const x = p.x + (cx-p.x)*st.t;
      const y = p.y + (cy-p.y)*st.t;
      el.setAttribute("cx", x); el.setAttribute("cy", y);
      el.setAttribute("opacity", "0.9");
    });
  }

  agentsRafId = requestAnimationFrame(agentsAnimTick);
}
function startAgentsAnim(){
  agentsPanelVisible = true;
  if(!agentsRafId) agentsRafId = requestAnimationFrame(agentsAnimTick);
}
function stopAgentsAnim(){
  agentsPanelVisible = false;
  if(agentsRafId){ cancelAnimationFrame(agentsRafId); agentsRafId = null; }
}
document.addEventListener("visibilitychange", ()=>{
  if(document.hidden) stopAgentsAnim();
  else if(document.getElementById("agentesPanel").classList.contains("show")) startAgentsAnim();
});

let agentsRefreshInterval = null;
function initAgentsPanel(){
  renderAgentsConstellation();
  agentsRefreshInterval = setInterval(()=>{
    if(document.getElementById("agentesPanel").classList.contains("show")) renderAgentsConstellation();
  }, 5000);
}

// envelopa switchTab (já existente) só pra ligar/desligar a animação do painel de agentes
const switchTabBeforeAgents = switchTab;
switchTab = function(name){
  switchTabBeforeAgents(name);
  if(name === "agentes"){ startAgentsAnim(); renderAgentsConstellation(); }
  else stopAgentsAnim();
};

/* ---------- PONTES PRA TELA FACE (só leitura de estado, não muda nada existente) ---------- */
window.toggleListening = function(){
  const btn = document.getElementById("micBtn");
  if(btn) btn.click();
};
window.DATA = window.DATA || {};
Object.defineProperties(window.DATA, {
  emails:        { get(){ return emailsData.length; }, configurable:true },
  emailsAction:  { get(){ return emailsData.filter(e=>e.balde==="acao").length; }, configurable:true },
  agenda:        { get(){ return agendaEvents.length; }, configurable:true },
  notes:         { get(){ return NOTES.length; }, configurable:true },
  antennaOnline: { get(){ return antennaOnline; }, configurable:true },
  news_headlines:{ get(){ return Object.values(newsData).flat().slice(0,4).map(i=>i.title); }, configurable:true },
  tasksPending:  { get(){ return TASKS.filter(x=>!x.done).length; }, configurable:true },
  financeSpent:  { get(){ return financeThisMonthTotal(); }, configurable:true },
  studyMinutes:  { get(){ return STUDY.reduce((s,x)=>s+x.minutes,0); }, configurable:true }
});

/* ══════════════════════════════════════════════════════════════════
   IMPROVEMENTS v6.1 — chips rápidos · sons · notificações ·
   backup · sysbar · atalhos de teclado. Envelopa funções existentes.
   ══════════════════════════════════════════════════════════════════ */

/* ---------- EFEITOS SONOROS (Web Audio API) ---------- */
function isSoundOn(){
  const v = localStorage.getItem("apollo_sound_on");
  return v === null ? true : v === "1";
}
function setSoundOn(on){ localStorage.setItem("apollo_sound_on", on ? "1" : "0"); }
let _audioCtx = null;
function snd(freq, dur, type, gain, when){
  if(!isSoundOn()) return;
  try{
    _audioCtx = _audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = _audioCtx.createOscillator();
    const g = _audioCtx.createGain();
    osc.type = type || "sine";
    osc.frequency.value = freq;
    const t0 = _audioCtx.currentTime + (when || 0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain || 0.12, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(_audioCtx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }catch(e){}
}
const sndMicOn   = ()=> snd(620, .14, "sine", .12);
const sndMicOff  = ()=> snd(440, .12, "sine", .10);
const sndReply   = ()=> { snd(520, .16, "sine", .12); snd(780, .22, "sine", .08, .09); };
const sndSuccess = ()=> { snd(660, .1, "triangle", .12); snd(990, .14, "triangle", .1, .09); };
const sndError   = ()=> { snd(220, .25, "sawtooth", .08); snd(160, .3, "sawtooth", .07, .12); };

// toques ao iniciar microfone (o handler original roda antes, registrado acima)
document.getElementById("micBtn").addEventListener("click", ()=> sndMicOn());
document.getElementById("orbWrap").addEventListener("click", ()=> sndMicOn());

// bipe de resposta quando o A.P.O.L.L.O. começa a falar
const _speakBase = speak;
speak = function(text){
  if(!silentMode) sndReply();
  _speakBase(text);
};
const _showErrorBase = showError;
showError = function(msg){
  sndError();
  _showErrorBase(msg);
};
const _addTaskBase = addTask;
addTask = function(rawText){
  _addTaskBase(rawText);
  sndSuccess();
};
const _addExpenseBase = addExpense;
addExpense = function(rawText){
  const entry = _addExpenseBase(rawText);
  if(entry) sndSuccess();
  return entry;
};
const _addStudyBase = addStudySession;
addStudySession = function(rawText){
  _addStudyBase(rawText);
  sndSuccess();
};

/* ---------- NOTIFICAÇÕES DO SISTEMA ---------- */
function notifEnabled(){
  const v = localStorage.getItem("apollo_notif_on");
  return v === null ? true : v === "1";
}
function setNotifEnabled(on){ localStorage.setItem("apollo_notif_on", on ? "1" : "0"); }
async function requestNotifPermission(){
  try{
    if(!("Notification" in window)) return false;
    if(Notification.permission === "granted") return true;
    if(Notification.permission === "denied") return false;
    const perm = await Notification.requestPermission();
    return perm === "granted";
  }catch(e){ return false; }
}
function notify(title, body){
  try{
    if(window._apolloNotify) window._apolloNotify(title, body);
    if(!notifEnabled()) return;
    if(!("Notification" in window) || Notification.permission !== "granted") return;
    const n = new Notification(title, { body: body, tag: "apollo-" + Date.now() });
    setTimeout(()=>{ try{ n.close(); }catch(e){} }, 15000);
  }catch(e){}
}
// permissão de notificação NÃO é mais pedida automaticamente (congelava a tela).
// Só é solicitada se o usuário ativar notificações manualmente nas configurações.

// lembretes de tarefa vencida -> notificação
const _checkDueTasksBase = checkDueTasks;
checkDueTasks = function(){
  const notifiedBefore = new Set(TASKS.filter(t=>t.notified).map(t=>t.id));
  _checkDueTasksBase();
  TASKS.filter(t=>t.notified && !notifiedBefore.has(t.id)).forEach(t=>{
    notify("⏰ Lembrete", t.text);
  });
};
// regras de automação -> notificação
const _checkRulesBase = checkRules;
checkRules = function(){
  const today = new Date().toDateString();
  const firedBefore = new Set(loadRules().filter(r=>r.lastFired===today).map(r=>r.id));
  _checkRulesBase();
  loadRules().filter(r=>r.lastFired===today && !firedBefore.has(r.id) && r.text).forEach(r=>{
    notify("⚙ Automação", r.text);
  });
};
// novos e-mails de ação -> notificação
const _fetchEmailsBase = fetchEmails;
fetchEmails = async function(){
  const oldAcao = new Set(emailsData.filter(e=>e.balde==="acao").map(e=>e.id));
  await _fetchEmailsBase();
  const novas = emailsData.filter(e=>e.balde==="acao" && !oldAcao.has(e.id) && e.id);
  if(novas.length){
    notify("✉ " + novas.length + " e-mail(s) pedem ação", novas.slice(0,3).map(e=>e.resumo||e.assunto||"").join(" · "));
  }
};
// agente entrando em estado de erro -> notificação
const _renderAgentsConstBase = renderAgentsConstellation;
renderAgentsConstellation = function(){
  const before = getAgentsState().agents.reduce((m,a)=>{ m[a.id]=a.state; return m; }, {});
  const data = _renderAgentsConstBase();
  if(data){
    data.agents.forEach(a=>{
      if(a.state === "error" && before[a.id] !== "error"){
        notify("🛰 Agente com erro: " + a.nome, a.detail || a.faz);
      }
    });
  }
  return data;
};

/* ---------- CHIPS DE COMANDOS RÁPIDOS ---------- */
const QUICK_CHIPS = [
  { icon:"🕐", label:"Que horas são", cmd:"que horas são" },
  { icon:"☀", label:"Clima hoje", cmd:"qual o clima em Jundiaí" },
  { icon:"📅", label:"Minha agenda", cmd:"minha agenda" },
  { icon:"✉", label:"Meus e-mails", cmd:"meus e-mails" },
  { icon:"📰", label:"Notícias", cmd:"notícias" },
  { icon:"✅", label:"Minhas tarefas", cmd:"minhas tarefas" },
  { icon:"💰", label:"Resumo financeiro", cmd:"resumo financeiro" },
  { icon:"☕", label:"Bom dia", cmd:"bom dia" }
];
function renderQuickChips(){
  const el = document.getElementById("quickChips");
  if(!el) return;
  el.innerHTML = QUICK_CHIPS.map(c=>
    '<button class="quick-chip" data-cmd="'+escapeAttr(c.cmd)+'">'+c.icon+' '+escapeHtml(c.label)+'</button>'
  ).join("");
  el.querySelectorAll(".quick-chip").forEach(b=>{
    b.addEventListener("click", ()=> processCommand(b.dataset.cmd));
  });
}

/* ---------- BARRA DE STATUS DO SISTEMA ---------- */
function safeAgentsResumo(){
  try{ const d = getAgentsState(); return d ? d.resumo : null; }catch(e){ return null; }
}
function renderSysBar(){
  const el = document.getElementById("sysbar");
  if(!el) return;
  const antenna = antennaOnline === true
    ? '<span class="sys-dot good"></span>ANTENA'
    : (antennaOnline === false ? '<span class="sys-dot bad"></span>ANTENA' : '<span class="sys-dot warn"></span>ANTENA');
  const acao = emailsData.filter(e=>e.balde==="acao").length;
  const pend = TASKS.filter(t=>!t.done).length;
  const agentResumo = safeAgentsResumo();
  const modelo = (CONFIG.model || "").replace(/^claude-/i,"").toUpperCase();
  const econ = isEconomyMode() ? "ECO" : "FULL";
  let html = '<span class="sys-item">MODELO <b>'+modelo+'</b></span>';
  html += '<span class="sys-item">'+econ+'</span>';
  html += '<span class="sys-item">'+antenna+'</span>';
  html += '<span class="sys-item">✉ <b>'+acao+'</b> ação</span>';
  html += '<span class="sys-item">✅ <b>'+pend+'</b></span>';
  if(agentResumo && agentResumo.atencao) html += '<span class="sys-item">🛰 <b>'+agentResumo.atencao+'</b></span>';
  html += '<span class="sys-spacer"></span>';
  html += '<span class="sys-item">ATALHOS <kbd>A</kbd><kbd>M</kbd><kbd>N</kbd><kbd>B</kbd><kbd>T</kbd><kbd>G</kbd><kbd>E</kbd><kbd>R</kbd><kbd>C</kbd><kbd>1</kbd>–<kbd>9</kbd></span>';
  el.innerHTML = html;
}

/* ---------- ATALHOS DE TECLADO ---------- */
const SHORTCUT_TABS = ["assistente","agenda","emails","noticias","digest","tarefas","financas","estudos","agentes"];
const SHORTCUT_MAP = {
  a:"agenda", m:"emails", n:"noticias", b:"digest", t:"tarefas",
  g:"financas", e:"estudos", r:"agentes"
};
document.addEventListener("keydown", (e)=>{
  if(!document.getElementById("app").classList.contains("show")) return;
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  if(tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if(e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if(k >= "1" && k <= "9"){
    switchTab(SHORTCUT_TABS[parseInt(k,10)-1]);
    e.preventDefault();
    return;
  }
  if(SHORTCUT_MAP[k]){
    switchTab(SHORTCUT_MAP[k]);
    e.preventDefault();
    return;
  }
  if(k === "c"){
    const btn = document.getElementById("micBtn");
    if(btn) btn.click();
  }
});

/* ---------- BACKUP / EXPORTAÇÃO ---------- */
const BACKUP_KEYS = [
  "apollo_notes","apollo_calendars","apollo_emails","apollo_news_config","apollo_news_cache",
  "apollo_voice_prefs","apollo_model_level","apollo_economy_mode","apollo_tasks","apollo_finance",
  "apollo_finance_goal","apollo_study","apollo_rules","apollo_telegram","anthropic_key",
  "apollo_email_triage","apollo_geoloc","apollo_last_digest"
];
function exportBackup(){
  const data = { app:"apollo", version:"6.1", exportedAt: new Date().toISOString(), store:{} };
  BACKUP_KEYS.forEach(k=>{
    const v = localStorage.getItem(k);
    if(v != null) data.store[k] = v;
  });
  const blob = new Blob([JSON.stringify(data, null, 2)], { type:"application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "apollo-backup-" + new Date().toISOString().slice(0,10) + ".json";
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); }, 500);
  sndSuccess();
  notify("Backup exportado", "Seu backup foi salvo como arquivo JSON.");
}
function importBackup(file){
  const reader = new FileReader();
  reader.onload = ()=>{
    try{
      const data = JSON.parse(reader.result);
      if(!data.store || typeof data.store !== "object") throw new Error("formato");
      Object.keys(data.store).forEach(k=>{
        try{ localStorage.setItem(k, data.store[k]); }catch(e){}
      });
      notify("Backup restaurado", "Recarregando o sistema com os dados importados...");
      setTimeout(()=> location.reload(), 600);
    }catch(e){
      showError("Arquivo de backup inválido, " + CONFIG.address + ".");
    }
  };
  reader.readAsText(file);
}
document.getElementById("exportDataBtn").addEventListener("click", exportBackup);
document.getElementById("importDataBtn").addEventListener("click", ()=> document.getElementById("importFileInput").click());
document.getElementById("importFileInput").addEventListener("change", (e)=>{
  if(e.target.files && e.target.files[0]) importBackup(e.target.files[0]);
  e.target.value = "";
});

/* ---------- TOGGLES DAS CONFIGURAÇÕES ---------- */
document.getElementById("soundToggle").addEventListener("change", (e)=>{
  setSoundOn(e.target.checked);
  if(e.target.checked) sndSuccess();
});
document.getElementById("notifToggle").addEventListener("change", async (e)=>{
  setNotifEnabled(e.target.checked);
  if(e.target.checked) await requestNotifPermission();
});

/* ---------- INICIALIZAÇÃO ---------- */
function initImprovements(){
  renderQuickChips();
  renderSysBar();
  document.getElementById("soundToggle").checked = isSoundOn();
  document.getElementById("notifToggle").checked = notifEnabled();
  setInterval(renderSysBar, 15000);
}
initImprovements();

})();
