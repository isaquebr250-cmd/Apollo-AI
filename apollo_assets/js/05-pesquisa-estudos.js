/* ══════════════════════════════════════════════════════════════════
   PESQUISA WEB + MODO ESTUDANTE v6.3
   Busca (/search), resumo de páginas (/fetch), explicações didáticas,
   perguntas, cronogramas e modos de personalidade.
   ══════════════════════════════════════════════════════════════════ */
(function(){
"use strict";

const $ = id => document.getElementById(id);
function apiFetch(path, opts){
  const base = (typeof ANTENNA_BASE !== "undefined") ? ANTENNA_BASE : "http://127.0.0.1:4242";
  return fetch(base + path, opts || {})
    .then(r=> r.json().catch(()=>({})))
    .catch(()=>({ ok:false, erro:"antena offline" }));
}

/* ---------- MODOS DE PERSONALIDADE ---------- */
const MODES = {
  normal:     { nome:"NORMAL",          persona:"" },
  estudo:     { nome:"MODO ESTUDO",     persona:"Modo estudante ativo: responda com didática, estruturas claras, exemplos práticos e, ao final, sugira uma pergunta de fixação." },
  programacao:{ nome:"MODO PROGRAMAÇÃO",persona:"Modo programação ativo: respostas técnicas e diretas, com código quando útil e nomes corretos de funções/APIs." },
  pesquisa:   { nome:"MODO PESQUISA",   persona:"Modo pesquisa ativo: seja objetivo, cite fontes e números quando houver, organize por tópicos." },
  pc:         { nome:"MODO PC",         persona:"Modo PC ativo: foco em controle do computador, sistema operacional e automação." }
};
let currentMode = "normal";
const MODE_KEYS = { estudo:"estudo", estudante:"estudo", programacao:"programacao", programar:"programacao", pesquisa:"pesquisa", investigacao:"pesquisa", pc:"pc", computador:"pc", normal:"normal", padrao:"normal" };

/* ---------- CHIP DE MODO ---------- */
function renderModeChip(){
  const center = document.querySelector("#assistentePanel .cc-center");
  if(!center || $("hudModeChip")) return;
  const chip = document.createElement("div");
  chip.id = "hudModeChip";
  chip.className = "hud-modechip mono";
  const status = $("statusText");
  center.insertBefore(chip, status ? status.nextSibling : null);
  updateModeChip();
}
function updateModeChip(){
  const chip = $("hudModeChip");
  if(chip) chip.textContent = MODES[currentMode].nome;
}

/* ---------- CHAMADA DIDÁTICA (sem poluir o histórico principal) ---------- */
async function askClaude(userText, extraSystem){
  const key = localStorage.getItem("anthropic_key");
  if(!key) return null;
  const system = buildSystemPrompt() + (extraSystem ? "\n\n" + extraSystem : "");
  try{
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST",
      headers:{
        "x-api-key": key,
        "anthropic-version":"2023-06-01",
        "anthropic-dangerous-direct-browser-access":"true",
        "content-type":"application/json"
      },
      body: JSON.stringify({ model: CONFIG.model, max_tokens: 900, system, messages:[{ role:"user", content: userText }] })
    });
    if(!res.ok) return null;
    const data = await res.json();
    return (data && data.content && data.content[0] && data.content[0].text) || null;
  }catch(e){ return null; }
}

/* ---------- PAINEL DE BUSCA ---------- */
function renderSearchResults(results, query){
  let p = $("searchPanel");
  if(!p){
    p = document.createElement("div");
    p.id = "searchPanel";
    p.className = "search-panel mono";
    const transcript = $("transcript");
    const center = document.querySelector("#assistentePanel .cc-center");
    center.insertBefore(p, transcript);
  }
  p.innerHTML = '<div class="search-head">BUSCA · ' + query.toUpperCase() + ' · ' + results.length + ' RESULTADOS</div>' +
    results.map(r=>'<a class="search-item" target="_blank" rel="noopener" href="'+escapeAttr(r.link)+'">' +
      '<span class="search-src">' + escapeHtml(r.fonte.toUpperCase()) + '</span>' +
      '<span class="search-title">' + escapeHtml(r.titulo) + '</span>' +
      (r.resumo ? '<span class="search-snip">' + escapeHtml(r.resumo) + '</span>' : '') +
    '</a>').join("");
  p.classList.add("show");
}

/* ---------- PAINEL DE ESTUDO ---------- */
function showStudyPanel(text, title){
  let p = $("studyPanel");
  if(!p){
    p = document.createElement("div");
    p.id = "studyPanel";
    p.className = "study-panel";
    document.body.appendChild(p);
  }
  const close = document.createElement("button");
  close.className = "study-close"; close.textContent = "✕";
  close.addEventListener("click", ()=> p.classList.remove("show"));
  const head = document.createElement("div");
  head.className = "study-head"; head.textContent = title;
  const body = document.createElement("div");
  body.className = "study-body"; body.textContent = text;
  p.innerHTML = "";
  p.appendChild(close); p.appendChild(head); p.appendChild(body);
  p.classList.add("show");
}

/* ---------- COMANDOS DE PESQUISA + ESTUDO ---------- */
async function handleSearchStudyCommand(originalText){
  const t = stripAccents(originalText);

  // MODO (estudo / programação / pesquisa / pc / normal)
  const modeMatch = t.match(/^modo\s+(estudo|estudante|programacao|programar|pesquisa|investigacao|pc|computador|normal|padrao)\s*$/);
  if(modeMatch){
    currentMode = MODE_KEYS[modeMatch[1]] || "normal";
    updateModeChip();
    const fala = MODES[currentMode].nome + " ativado, " + CONFIG.address + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }

  // BUSCA NA WEB
  const sMatch = t.match(/^(pesquis(e|ar|a)|busque|busca|procurar|procure)\s+(?:sobre\s+|por\s+)?(.+)$/);
  if(sMatch){
    const q = sMatch[3].trim();
    setOrbState("thinking"); setStatus("PESQUISANDO");
    const res = await apiFetch("/search?q=" + encodeURIComponent(q));
    setOrbState(null);
    if(res.ok && res.results.length){
      renderSearchResults(res.results, q);
      const top = res.results[0];
      const fala = "Encontrei " + res.results.length + " resultados sobre " + q + ". " + top.titulo + ": " + (top.resumo || "").slice(0, 140) + ".";
      addLine("asst", fala); speak(fala);
    } else {
      const fala = "Não encontrei resultados para " + q + ", " + CONFIG.address + ".";
      addLine("asst", fala); speak(fala);
    }
    return true;
  }

  // RESUMIR PÁGINA
  const urlMatch = t.match(/https?:\/\/[^\s]+/);
  if(urlMatch && /resum|sumariz|leia|analis/.test(t)){
    setOrbState("thinking"); setStatus("LENDO PÁGINA");
    const res = await apiFetch("/fetch?url=" + encodeURIComponent(urlMatch[0]));
    setOrbState(null);
    if(res.ok && res.texto){
      const reply = await askClaude("Resuma esta página em poucos parágrafos, em português: \n\n" + res.texto.slice(0, 9000), MODES.pesquisa.persona);
      if(reply){
        showStudyPanel(reply, "RESUMO DA PÁGINA");
        const fala = reply.split("\n")[0].slice(0, 180);
        addLine("asst", fala); speak(fala);
      } else {
        addLine("asst", "Não consegui resumir agora. Verifique sua chave de API."); speak("Não consegui resumir agora.");
      }
    } else {
      const fala = "Não consegui ler essa página. " + (res.erro || "");
      addLine("asst", fala); speak(fala);
    }
    return true;
  }

  // EXPLICAR (didático)
  const eMatch = t.match(/^(explica|explique|me ensina|ensine|defina|explicar)\s+(.+)$/);
  if(eMatch){
    const topic = eMatch[2].trim();
    setOrbState("thinking"); setStatus("EXPLICANDO");
    const reply = await askClaude("Explique de forma didática: " + topic + ". Estruture em tópicos curtos.", MODES.estudo.persona);
    setOrbState(null);
    if(reply){
      showStudyPanel(reply, "EXPLICAÇÃO · " + topic.toUpperCase());
      const fala = reply.split("\n")[0].slice(0, 200) || reply.slice(0, 200);
      addLine("asst", fala); speak(fala);
    } else {
      addLine("asst", "Não consegui elaborar uma explicação agora."); speak("Não consegui elaborar uma explicação agora.");
    }
    return true;
  }

  // RESUMO DE TÓPICO
  const rMatch = t.match(/^(resuma|resume|sumarize)\s+(.+)$/);
  if(rMatch){
    const topic = rMatch[2].trim();
    setOrbState("thinking"); setStatus("RESUMINDO");
    const reply = await askClaude("Faça um resumo conciso e organizado sobre: " + topic, MODES.estudo.persona);
    setOrbState(null);
    if(reply){
      showStudyPanel(reply, "RESUMO · " + topic.toUpperCase());
      const fala = reply.split("\n")[0].slice(0, 200);
      addLine("asst", fala); speak(fala);
    } else {
      addLine("asst", "Não consegui fazer o resumo agora."); speak("Não consegui fazer o resumo agora.");
    }
    return true;
  }

  // PERGUNTAS DE ESTUDO
  if(/crie perguntas|gera perguntas|perguntas sobre|quiz sobre|faça perguntas sobre/.test(t)){
    const topic = t.replace(/^(crie|gera|faca)\s+(perguntas|um quiz|quiz)\s*(?:sobre|de)?\s*/i, "").trim() || "o assunto pedido";
    setOrbState("thinking"); setStatus("GERANDO PERGUNTAS");
    const reply = await askClaude("Crie 5 perguntas de estudo sobre: " + topic + ". Numere cada uma. Ao final, dê as respostas em bloco separado.", MODES.estudo.persona);
    setOrbState(null);
    if(reply){
      showStudyPanel(reply, "PERGUNTAS · " + topic.toUpperCase());
      addLine("asst", "Perguntas criadas sobre " + topic + ". Abri o painel de estudo.");
      speak("Perguntas criadas sobre " + topic + ".");
    } else {
      addLine("asst", "Não consegui criar as perguntas agora."); speak("Não consegui criar as perguntas agora.");
    }
    return true;
  }

  // CRONOGRAMA DE ESTUDOS
  if(/cronograma|plano de estudos|planejamento de estudos|monta um plano de estudo/.test(t)){
    setOrbState("thinking"); setStatus("MONTANDO CRONOGRAMA");
    const reply = await askClaude("Monte um cronograma de estudos semanal, simples e realista, com horários sugeridos e pausas.", MODES.estudo.persona);
    setOrbState(null);
    if(reply){
      showStudyPanel(reply, "CRONOGRAMA DE ESTUDOS");
      addLine("asst", "Cronograma montado. Abri o painel de estudo.");
      speak("Cronograma montado, " + CONFIG.address + ".");
    } else {
      addLine("asst", "Não consegui montar o cronograma agora."); speak("Não consegui montar o cronograma agora.");
    }
    return true;
  }

  return false;
}

/* ---------- ENVELOPE (roda antes dos comandos de PC) ---------- */
const _searchStudyBase = tryLocalCommand;
tryLocalCommand = async function(text){
  if(await handleSearchStudyCommand(text)) return true;
  return _searchStudyBase(text);
};

/* ---------- SUFIXO DE MODO NO SISTEMA ---------- */
const _buildSysBase = buildSystemPrompt;
buildSystemPrompt = function(){
  const base = _buildSysBase();
  if(currentMode !== "normal" && MODES[currentMode].persona){
    return base + "\n\nINSTRUÇÃO EXTRA DE MODO:\n" + MODES[currentMode].persona;
  }
  return base;
};

/* ---------- INICIALIZAÇÃO ---------- */
function initSearchStudy(){
  renderModeChip();
}
window._showStudyPanel = showStudyPanel;
window._setMode = function(key){ currentMode = MODE_KEYS[key] || "normal"; updateModeChip(); };
if(document.readyState === "loading"){
  window.addEventListener("DOMContentLoaded", initSearchStudy);
} else {
  initSearchStudy();
}

})();
