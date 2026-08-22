/* ══════════════════════════════════════════════════════════════════
   SISTEMA DE SKILLS v6.4
   skill_pc · skill_arquivos · skill_web · skill_estudos ·
   skill_programacao · skill_rotinas · skill_sistema
   Rotinas/sequências inteligentes + monitores + sessões de foco.
   ══════════════════════════════════════════════════════════════════ */
(function(){
"use strict";

const $ = id => document.getElementById(id);
function hudApi(action, payload){
  const base = (typeof ANTENNA_BASE !== "undefined") ? ANTENNA_BASE : "http://127.0.0.1:4242";
  return fetch(base + "/pc", { method:"POST", headers:{ "content-type":"application/json" },
    body: JSON.stringify({ action:action, ...(payload||{}) }) })
    .then(r=> r.json().catch(()=>({})))
    .catch(()=>({ ok:false, erro:"antena offline" }));
}
function skillSay(msg){
  if(typeof addLine === "function") addLine("asst", msg);
  if(typeof speak === "function") speak(msg);
}
function skillNotify(title, body){
  if(window._apolloNotify) window._apolloNotify(title, body);
}
function skillState(st){
  if(typeof setOrbState === "function") setOrbState(st);
  if(typeof setStatus === "function") setStatus(String(st || "").toUpperCase());
}
async function skillsAskClaude(userText, extraSystem){
  const key = localStorage.getItem("anthropic_key");
  if(!key) return null;
  try{
    const system = (typeof buildSystemPrompt === "function" ? buildSystemPrompt() : "") + (extraSystem ? "\n\n" + extraSystem : "");
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST",
      headers:{
        "x-api-key": key, "anthropic-version":"2023-06-01",
        "anthropic-dangerous-direct-browser-access":"true", "content-type":"application/json"
      },
      body: JSON.stringify({ model: CONFIG.model, max_tokens: 900, system, messages:[{ role:"user", content: userText }] })
    });
    if(!res.ok) return null;
    const data = await res.json();
    return (data && data.content && data.content[0] && data.content[0].text) || null;
  }catch(e){ return null; }
}
function showStudy(text, title){
  const p = document.getElementById("studyPanel");
  if(p && p.classList.contains("show")){
    const body = p.querySelector(".study-body");
    if(body){ body.textContent = text; return; }
  }
  if(window._showStudyPanel) window._showStudyPanel(text, title);
}
function openApps(names){
  return Promise.all(names.map(n => hudApi("open", { app:n })));
}

/* ---------- CONFIG DE SKILLS (localStorage) ---------- */
const CFG_KEY = "apollo_skills_cfg";
const DEFAULT_CFG = {
  studyMaterials: ["https://www.khanacademy.org", "https://pt.wikipedia.org"],
  devProject: "",
  devEditor: "code",
  distractions: ["discord", "spotify"],
  focusMinutes: 25,
  routineApps: ["https://mail.google.com", "https://news.google.com"],
  mediaSite: "https://www.youtube.com"
};
function getCfg(){
  try{ return Object.assign({}, DEFAULT_CFG, JSON.parse(localStorage.getItem(CFG_KEY) || "{}")); }
  catch(e){ return Object.assign({}, DEFAULT_CFG); }
}

/* ---------- SKILLS ---------- */
const SKILLS = [
  { id:"skill_pc", nome:"PC", ativo:true },
  { id:"skill_arquivos", nome:"ARQUIVOS", ativo:true },
  { id:"skill_web", nome:"WEB", ativo:true },
  { id:"skill_estudos", nome:"ESTUDOS", ativo:true },
  { id:"skill_programacao", nome:"PROGRAMAÇÃO", ativo:true },
  { id:"skill_rotinas", nome:"ROTINAS", ativo:true },
  { id:"skill_sistema", nome:"SISTEMA", ativo:true }
];

/* ---------- SESSÕES (foco / estudos / monitores) ---------- */
let activeSession = null;   // { tipo, titulo, fim, intervalId }
let newsMonitors = [];      // { topic, ids, intervalId }
let priceMonitors = [];     // { alvo, site, ultimo, intervalId }

function endSession(){
  if(!activeSession) return;
  clearInterval(activeSession.intervalId);
  if(activeSession.tipo === "estudo"){
    const cfg = getCfg();
    const min = activeSession.minutes;
    const topic = activeSession.topic;
    if(typeof addStudySession === "function") addStudySession(topic + " " + min + " min");
    skillSay("Sessão de estudos concluída. Registrei " + min + " minutos de " + topic + " no histórico.");
  } else if(activeSession.tipo === "foco"){
    skillSay("Modo foco concluído. Bom trabalho, " + CONFIG.address + ".");
  }
  skillNotify(activeSession.titulo, "Período concluído.");
  activeSession = null;
  if(typeof setStatus === "function") setStatus("PRONTO");
}
function startSession(tipo, titulo, minutes, topic){
  if(activeSession){ clearInterval(activeSession.intervalId); activeSession = null; }
  const fim = Date.now() + minutes * 60000;
  activeSession = { tipo, titulo, minutes:minutes, topic:topic || "", fim, intervalId:setInterval(()=>{
    const restante = Math.round((activeSession.fim - Date.now()) / 1000);
    if(restante <= 0) return endSession();
    if(typeof setStatus === "function"){
      setStatus(titulo.toUpperCase() + " · " + Math.floor(restante/60) + ":" + String(restante%60).padStart(2,"0"));
    }
  }, 1000) };
  if(typeof setStatus === "function") setStatus(titulo.toUpperCase() + " · " + minutes + ":00");
}

/* ---------- MANIPULADORES ---------- */
async function handleSkills(text){
  const t = stripAccents ? stripAccents(text) : text;
  const cfg = getCfg();

  /* ── CONFIGURAÇÕES ── */
  if(/^(abrir|abra|abre|mostre|mostra|ver|veja)\s+(a\s+|as\s+)?(configurac|settings)|^configurar\s*$|^configuracoes(?:\s+de\s+automacao)?$/.test(t)){
    cfgOpen();
    skillSay("Abrindo configurações de automação, " + CONFIG.address + ".");
    return true;
  }

  /* ── ROTINA ── */
  if(/^comeca(?:r)? minha rotina|minha rotina|rotina matinal|iniciar minha rotina|planejamento diario|planeja meu dia/.test(t)){
    skillState(null); skillSay("Iniciando sua rotina, " + CONFIG.address + ".");
    openApps(cfg.routineApps);
    const agora = new Date().toLocaleTimeString("pt-BR", { hour:"2-digit", minute:"2-digit" });
    skillSay("Rotina iniciada às " + agora + ". Abri seus aplicativos e sites principais. Bom dia.");
    if(window._apolloDigest) window._apolloDigest();
    return true;
  }

  /* ── MODO CINEMA ── */
  if(/^modo cinema|cine$/.test(t)){
    skillState("CINEMA"); skillSay("Preparando modo cinema.");
    await hudApi("brightness", { level:25 });
    await hudApi("volume", { dir:"down" });
    openApps([cfg.mediaSite]);
    setTimeout(()=> skillSay("Luzes baixas, volume reduzido e mídia aberta. Aproveite o filme, " + CONFIG.address + "."), 3500);
    return true;
  }

  /* ── AMBIENTE DE PROGRAMAÇÃO (sequência inteligente) ── */
  if(/^modo (desenvolvimento|dev|developer)\s*$|preparar (o )?(meu )?ambiente( de programacao)?/.test(t)){
    skillState("DEV"); skillSay("Preparando ambiente de desenvolvimento.");
    await openApps([cfg.devEditor || "code"]);
    if(cfg.devProject) await hudApi("open", { app:cfg.devProject });
    await hudApi("open", { app:"wt" }).catch(()=>{});
    await hudApi("open", { app:"https://developer.mozilla.org" });
    if(window._setMode) window._setMode("programacao");
    setTimeout(()=> skillSay("Editor, projeto, terminal e documentação abertos. Ambiente pronto, " + CONFIG.address + "."), 4000);
    return true;
  }

  /* ── SESSÃO DE ESTUDOS ── */
  if(/iniciar (uma )?sessao de estudos|sessao de estudos|sessao de estudo|vamos estudar/.test(t)){
    const cfg2 = getCfg();
    const topicMatch = t.match(/sobre (.+)$/);
    const topic = topicMatch ? topicMatch[1].trim() : "foco de estudos";
    skillState(null); skillSay("Iniciando sessão de estudos sobre " + topic + " por " + cfg2.focusMinutes + " minutos.");
    openApps(cfg2.studyMaterials);
    skillNotify("Sessão de estudos", topic + " · " + cfg2.focusMinutes + " minutos");
    startSession("estudo", "SESSÃO DE ESTUDOS", cfg2.focusMinutes, topic);
    return true;
  }

  /* ── MODO FOCO ── */
  if(/^modo foco|sessao de foco|iniciar foco|modo de foco/.test(t)){
    const cfg2 = getCfg();
    skillState("FOCO"); skillSay("Modo foco ativado por " + cfg2.focusMinutes + " minutos.");
    if(cfg2.distractions.length){
      const closes = cfg2.distractions.map(n=> hudApi("close", { name:n }));
      Promise.all(closes).then(()=> skillSay("Bloqueei distrações: " + cfg2.distractions.join(", ") + "."));
    }
    await hudApi("volume", { dir:"down" });
    startSession("foco", "MODO FOCO", cfg2.focusMinutes, "");
    return true;
  }

  /* ── FECHAR PROGRAMA ── */
  const closeMatch = t.match(/^(fecha|feche|fechar|encerra|encerre|encerrar|mate|mata)\s+(.+)$/);
  if(closeMatch){
    const app = closeMatch[2].replace(/ (o|a|os|as)$/,"").trim();
    const res = await hudApi("close", { name:app });
    skillSay(res.ok ? ("Fechei " + app + ", " + CONFIG.address + ".") : ("Não consegui fechar " + app + ". " + (res.erro || "")));
    return true;
  }

  /* ── ABRIR VÁRIOS PROGRAMAS ── */
  const openMatch = t.match(/^(abrir|abra|abre|inicie|inicia|iniciar)\s+(.+)$/);
  if(openMatch && / e |,/.test(openMatch[2])){
    const names = openMatch[2].split(/,|\s+e\s+/i).map(s=> s.replace(/\s*e\s*$/,"").trim()).filter(Boolean);
    if(names.length > 1){
      skillSay("Abrindo " + names.length + " aplicativos: " + names.join(", ") + ".");
      await openApps(names);
      return true;
    }
  }

  /* ── ORGANIZAR PASTA ── */
  const orgMatch = t.match(/organiz(?:a|ar|e)? (a )?pasta\s+(.+)|organiz(?:a|ar|e)? (a )?minha pasta de downloads|organize downloads/);
  if(orgMatch || /organiz(?:a|ar|e)? downloads|organiz(?:a|ar|e)? (a )?minha pasta/.test(t)){
    const dir = orgMatch && orgMatch[2] ? orgMatch[2].replace(/^minha\s+/,"").trim() : "";
    const target = dir ? ("C:\\Users\\isaqu\\" + dir.replace(/\//g,"\\")) : undefined;
    skillState("ORGANIZANDO"); skillSay("Organizando a pasta " + (dir || "Downloads") + ".");
    const res = await hudApi("organize", target ? { dir:target } : {});
    skillState(null);
    if(res.ok){
      const det = Object.entries(res.porCategoria || {}).map(([k,v])=>k+" ("+v+")").join(", ");
      skillSay("Organizei " + res.movidos + " arquivos: " + (det || "nada para mover") + ".");
    } else {
      skillSay("Não consegui organizar. " + (res.erro || "Pasta não encontrada."));
    }
    return true;
  }

  /* ── PROCURAR ARQUIVO ── */
  const findMatch = t.match(/^(procurar|procurar por|encontrar|localizar|ache|acha) (o |a |os |as )?arquivo\s+(.+)$/);
  if(findMatch){
    const name = findMatch[3].trim();
    skillState("BUSCANDO"); skillSay("Procurando arquivos com \"" + name + "\" em Downloads.");
    const res = await hudApi("find", { name });
    skillState(null);
    if(res.ok && res.hits.length){
      const p = document.getElementById("studyPanel");
      showStudy("Encontrei " + res.hits.length + " arquivo(s):\n\n" + res.hits.map(h=>"• " + h).join("\n"), "ARQUIVOS ENCONTRADOS");
      skillSay("Encontrei " + res.hits.length + " arquivo(s) com esse nome.");
    } else {
      skillSay("Não encontrei arquivos com esse nome em Downloads.");
    }
    return true;
  }

  /* ── ARQUIVOS DUPLICADOS ── */
  if(/duplicados|arquivos repetidos|arquivos iguais/.test(t)){
    skillState("VERIFICANDO"); skillSay("Verificando arquivos duplicados em Downloads.");
    const res = await hudApi("dupes", {});
    skillState(null);
    if(res.ok && res.total){
      const p = document.getElementById("studyPanel");
      const detalhe = res.grupos.map((g,i)=>(i+1)+") " + g.join("  ≡  ")).join("\n\n");
      showStudy("Encontrei " + res.total + " grupo(s) de arquivos duplicados:\n\n" + detalhe, "ARQUIVOS DUPLICADOS");
      skillSay("Encontrei " + res.total + " grupo(s) de duplicados em Downloads. Liste no painel de estudo.");
    } else {
      skillSay("Nenhum arquivo duplicado encontrado em Downloads.");
    }
    return true;
  }

  /* ── BACKUP ── */
  const bkMatch = t.match(/backup (da pasta |de )?(.+)$/);
  if(/backup|fazer uma copia|fazer copia/.test(t)){
    const nome = bkMatch && bkMatch[2] ? bkMatch[2].replace(/^minha\s+/,"").trim() : "";
    const dir = nome ? ("C:\\Users\\isaqu\\" + nome.replace(/\//g,"\\")) : undefined;
    skillState("BACKUP"); skillSay("Fazendo backup da pasta " + (nome || "Downloads") + ". Isso pode levar alguns instantes.");
    const res = await hudApi("backup", dir ? { dir } : {});
    skillState(null);
    if(res.ok) skillSay("Backup concluído em " + res.destino + ".");
    else skillSay("Não consegui fazer o backup. " + (res.erro || "Pasta não encontrada."));
    return true;
  }

  /* ── CRIAR PDF ── */
  const pdfMatch = t.match(/criar (um )?pdf( com(?: o)? texto)?:?\s+(.+)$/);
  if(pdfMatch){
    const conteudo = pdfMatch[3].trim();
    const titulo = conteudo.split(/[.!?]/)[0].slice(0, 60) || "APOLLO";
    skillState("GERANDO PDF"); skillSay("Gerando PDF com seu texto.");
    const res = await hudApi("pdf", { title:titulo, text:conteudo });
    skillState(null);
    if(res.ok) skillSay("PDF criado em " + res.path + ".");
    else skillSay("Não consegui criar o PDF. " + (res.erro || ""));
    return true;
  }

  /* ── PROGRAMA TRAVADO ── */
  if(/travad|congelad|não responde|nao responde|sem resposta/.test(t)){
    skillState("VERIFICANDO"); skillSay("Verificando programas travados.");
    const res = await hudApi("frozen", {});
    skillState(null);
    if(res.ok && res.travados.length){
      const nomes = res.travados.map(p=>p.nome).join(", ");
      skillSay("Programas travados: " + nomes + ". Quer que eu feche algum?");
    } else {
      skillSay("Nenhum programa travado agora. Tudo está respondendo.");
    }
    return true;
  }

  /* ── EXECUTAR POWERSHELL ── */
  const psMatch = t.match(/powershell[:;\s]+(.+)$/);
  if(psMatch){
    const cmd = psMatch[1].trim();
    skillState("EXECUTANDO"); skillSay("Executando no PowerShell.");
    const res = await hudApi("ps", { cmd });
    skillState(null);
    if(res.ok && res.saida.trim()) skillSay("Saída: " + res.saida.trim().slice(0, 400));
    else if(res.ok) skillSay("Comando executado sem saída.");
    else skillSay("Erro: " + (res.erro || "comando inválido"));
    return true;
  }

  /* ── ACOMPANHAR NOTÍCIAS ── */
  const newsMatch = t.match(/acompanhar noticias (sobre |de )?(.+)|monitorar noticias (sobre |de )?(.+)/);
  if(newsMatch){
    const topic = (newsMatch[2] || newsMatch[4] || "").trim() || "notícias";
    if(!newsMonitors.some(m=> m.topic === topic)){
      const monitor = { topic, ids:[], intervalId:null };
      const check = async ()=>{
        const base = (typeof ANTENNA_BASE !== "undefined") ? ANTENNA_BASE : "http://127.0.0.1:4242";
        const res = await fetch(base + "/search?q=" + encodeURIComponent(topic)).then(r=> r.json()).catch(()=>({}));
        if(res.ok && res.results){
          const novos = res.results.filter(r=> !monitor.ids.includes(r.link));
          monitor.ids = res.results.map(r=>r.link);
          if(novos.length){
            const titulo = novos[0].titulo;
            skillNotify("Novidade sobre " + topic, titulo);
            skillSay("Nova notícia sobre " + topic + ": " + titulo.slice(0, 120));
          }
        }
      };
      monitor.intervalId = setInterval(check, 5 * 60 * 1000);
      check();
      newsMonitors.push(monitor);
    }
    skillSay("Acompanhando notícias sobre " + topic + ". Aviso quando houver novidade.");
    return true;
  }

  /* ── MONITORAR SITE / PREÇO ── */
  const priceMatch = t.match(/monitorar preco (de |do )?(.+)/);
  if(priceMatch){
    const alvo = priceMatch[2].trim();
    const base = (typeof ANTENNA_BASE !== "undefined") ? ANTENNA_BASE : "http://127.0.0.1:4242";
    skillSay("Monitorando preço de " + alvo + ". Aviso se houver mudança.");
    const m = { alvo, ultimo:null, intervalId:null };
    const check = async ()=>{
      const res = await fetch(base + "/fetch?url=" + encodeURIComponent(alvo)).then(r=> r.json()).catch(()=>({}));
      if(res.ok && res.texto){
        const nums = res.texto.match(/R\$\s?\d[\d.,]*/g) || [];
        if(nums.length){
          const atual = nums[0].replace(/\s/g,"");
          if(m.ultimo && m.ultimo !== atual){
            skillNotify("Preço mudou", alvo + " · " + atual + " (antes " + m.ultimo + ")");
            skillSay("O preço mudou para " + atual + ".");
          }
          m.ultimo = atual;
        }
      }
    };
    m.intervalId = setInterval(check, 10 * 60 * 1000);
    check();
    priceMonitors.push(m);
    return true;
  }

  return false;
}

/* ---------- ENVELOPE (camada mais externa) ---------- */
const _skillsBase = tryLocalCommand;
tryLocalCommand = async function(text){
  try{ if(await handleSkills(text)) return true; }catch(e){ console.error("[skills]", e); }
  return _skillsBase(text);
};

/* ---------- PAINEL DE CONFIGURAÇÃO ---------- */
function cfgSay(msg){
  if(typeof addLine === "function") addLine("asst", msg);
  if(typeof speak === "function") speak(msg);
}
function cfgOpen(){
  const c = getCfg();
  const set = (id, val)=>{ const el = document.getElementById(id); if(el) el.value = val; };
  set("cfgMaterials", c.studyMaterials.join("\n"));
  set("cfgProject", c.devProject);
  set("cfgEditor", c.devEditor);
  set("cfgDistractions", c.distractions.join(", "));
  set("cfgFocus", c.focusMinutes);
  set("cfgRoutine", c.routineApps.join("\n"));
  set("cfgMedia", c.mediaSite);
  const p = document.getElementById("cfgPanel");
  if(p) p.classList.add("show");
}
function cfgClose(){
  const p = document.getElementById("cfgPanel");
  if(p) p.classList.remove("show");
}
function cfgSave(){
  const get = id =>{ const el = document.getElementById(id); return el ? el.value.trim() : ""; };
  const lines = v => v.split("\n").map(s=> s.trim()).filter(Boolean);
  const cfg = {
    studyMaterials: lines(get("cfgMaterials")).length ? lines(get("cfgMaterials")) : DEFAULT_CFG.studyMaterials,
    devProject: get("cfgProject"),
    devEditor: get("cfgEditor") || DEFAULT_CFG.devEditor,
    distractions: get("cfgDistractions").split(",").map(s=> s.trim()).filter(Boolean),
    focusMinutes: parseInt(get("cfgFocus"), 10) || DEFAULT_CFG.focusMinutes,
    routineApps: lines(get("cfgRoutine")).length ? lines(get("cfgRoutine")) : DEFAULT_CFG.routineApps,
    mediaSite: get("cfgMedia") || DEFAULT_CFG.mediaSite
  };
  try{ localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); }catch(e){}
  cfgClose();
  cfgSay("Configurações de automação salvas, " + CONFIG.address + ".");
}
function initConfigUI(){
  const openBtn = document.getElementById("cfgBtn");
  if(openBtn) openBtn.addEventListener("click", cfgOpen);
  const save = document.getElementById("cfgSave");
  if(save) save.addEventListener("click", cfgSave);
  const cancel = document.getElementById("cfgCancel");
  if(cancel) cancel.addEventListener("click", cfgClose);
  const panel = document.getElementById("cfgPanel");
  if(panel) panel.addEventListener("click", e=>{ if(e.target === panel) cfgClose(); });
}

/* ---------- CHIP DE SKILLS ---------- */
function renderSkillChips(){
  const center = document.querySelector("#assistentePanel .cc-center");
  if(!center || $("hudSkills")) return;
  const wrap = document.createElement("div");
  wrap.id = "hudSkills";
  wrap.className = "hud-skills";
  const chip = $("hudModeChip");
  center.insertBefore(wrap, chip ? chip.nextSibling : null);
  SKILLS.forEach(s=>{
    const el = document.createElement("span");
    el.textContent = s.nome;
    el.className = s.ativo ? "on" : "";
    wrap.appendChild(el);
  });
}

function initSkills(){
  renderSkillChips();
  window.APOLLO_SKILLS = SKILLS.map(s=>s.id);
  initConfigUI();
  try{
    const cc = document.querySelector("#assistentePanel .cc-center");
    if(cc && !cc.classList.contains("boot-glitch")) cc.classList.add("boot-glitch");
  }catch(e){}
}
window._skillsHandle = handleSkills;
window._skillsApi = { openApps, startSession, endSession, getCfg };
if(document.readyState === "loading"){
  window.addEventListener("DOMContentLoaded", initSkills);
} else {
  initSkills();
}

})();
