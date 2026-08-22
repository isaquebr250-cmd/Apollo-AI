/* ══════════════════════════════════════════════════════════════════
   MEMÓRIA E HISTÓRICO v6.5
   Histórico de conversa persistente (sobrevive a recarregamentos) +
   comandos de memória explícita: lembrar, recordar, esquecer, limpar.
   ══════════════════════════════════════════════════════════════════ */
(function(){
"use strict";

const HIST_KEY = "apollo_history";
let _histSig = "";

/* ---------- PERSISTÊNCIA DO HISTÓRICO ---------- */
function persistHistory(){
  const last = history.length ? history[history.length - 1] : null;
  const sig = last ? (last.role + "|" + last.content.slice(0, 80)) : "";
  if(sig === _histSig) return;
  _histSig = sig;
  try{ localStorage.setItem(HIST_KEY, JSON.stringify(history.slice(-60))); }catch(e){}
  updateMemoryChip();
}
function restoreHistory(){
  try{
    const saved = JSON.parse(localStorage.getItem(HIST_KEY) || "[]");
    if(Array.isArray(saved) && saved.length){
      history.splice(0, history.length);
      saved.forEach(m => history.push(m));
      const recent = saved.slice(-6);
      recent.forEach(m => {
        if(m && m.role && m.content){
          addLine(m.role === "user" ? "Você" : "asst", String(m.content).slice(0, 240));
        }
      });
    }
  }catch(e){}
  updateMemoryChip();
}

/* ---------- CATEGORIZAÇÃO AUTOMÁTICA ---------- */
function guessArea(text){
  const t = " " + stripAccents(text.toLowerCase()) + " ";
  const rules = [
    ["trabalho",    /\b(trabalho|emprego|chefe|entrevista|salario|empresa|carreira|reuniao|cliente|promocao)\b/g],
    ["projetos",    /\b(projeto|app|aplicativo|codigo|programa|jogo|github|site)\b/g],
    ["financas",    /\b(dinheiro|salario|gasto|economia|investimento|investir|renda|compra|divida|pix|banco|cartao|conta)\b/g],
    ["aprendizado", /\b(estudar|estudo|estudante|curso|faculdade|aula|aprender|prova|materia|disciplina|leitura)\b/g],
    ["saude",       /\b(saude|medico|medicamento|academia|exercicio|dormir|alimentacao|dieta|treino)\b/g],
    ["relacoes",    /\b(amigo|amigos|amiga|namor|familia|esposa|marido|mae|pai|irmao|aniversario|presente)\b/g]
  ];
  let best = "meta", bestScore = 0;
  for(const [area, re] of rules){
    const m = t.match(re);
    const score = m ? m.length : 0;
    if(score > bestScore){ best = area; bestScore = score; }
  }
  return best;
}

/* ---------- CHIP DE CONTADOR ---------- */
function updateMemoryChip(){
  const el = document.getElementById("hudMemory");
  if(!el) return;
  el.textContent = "MEMÓRIA · " + NOTES.length + " NOTAS · " + history.length + " MSG";
}
function renderMemoryChip(){
  const skills = document.getElementById("hudSkills");
  if(!skills || document.getElementById("hudMemory")) return;
  const el = document.createElement("div");
  el.id = "hudMemory";
  el.className = "hud-skills";
  el.style.marginTop = "4px";
  skills.parentNode.insertBefore(el, skills.nextSibling);
  updateMemoryChip();
}

/* ---------- COMANDOS DE MEMÓRIA ---------- */
async function handleMemory(text){
  const t = stripAccents ? stripAccents(text) : text;
  const skillSay = (msg)=>{ if(typeof addLine === "function") addLine("asst", msg); if(typeof speak === "function") speak(msg); };

  /* LIMPAR HISTÓRICO */
  if(/^(limpar|apagar|limpe|apague|zere|zera)\s+(?:o\s+|todo o\s+)?historico/.test(t)){
    history.splice(0, history.length);
    try{ localStorage.removeItem(HIST_KEY); }catch(e){}
    const tr = document.getElementById("transcript");
    if(tr) tr.innerHTML = "";
    _histSig = "";
    updateMemoryChip();
    skillSay("Histórico apagado. Começamos do zero, " + CONFIG.address + ".");
    return true;
  }

  /* LEMBRAR (memória explícita) */
  const memoMatch = t.match(/^(lembre(?: -se)?|memoriz(?:e|a)|guard(?:a|e)|anot(?:a|e))\s+(?:que|disso|de|este fato|essa informacao|este dado)?\s*(.+)$/);
  if(memoMatch){
    const conteudo = memoMatch[2].trim().replace(/^que\s+/i, "");
    if(conteudo){
      const area = guessArea(conteudo);
      const titulo = conteudo.slice(0, 48);
      upsertNote(area, titulo, conteudo);
      const label = AREA[area] ? AREA[area].label : "Geral";
      skillSay("Anotado no Second Brain, categoria " + label + ".");
      return true;
    }
  }

  /* RECORDAR / MOSTRAR MEMÓRIA */
  const recall = t.match(/^(?:o que|quem)\s+(?:voce\s+)?lembra\s+(?:sobre|de)?\s*(.+)$/) ||
                 t.match(/^voce\s+lembra\s+(?:de|sobre)?\s*(.+)$/) ||
                 t.match(/^o que\s+voce\s+sabe\s+sobre\s+(.+)$/) ||
                 t.match(/^minhas notas\s+(?:sobre|de)?\s*(.+)$/) ||
                 t.match(/^mostr(?:a|e)\s+(?:a\s+|toda\s+)?(?:memoria|minhas notas)|^o que voce sabe (?:de|sobre) mim$|^o que voce sabe$|^mostre a memoria$/);
  if(recall){
    if(recall[1]){
      const key = stripAccents(recall[1].toLowerCase());
      const hits = NOTES.filter(n => stripAccents(n.title + " " + n.body).toLowerCase().includes(key));
      if(hits.length){
        const linhas = hits.slice(0, 5).map(n => (AREA[n.area] ? AREA[n.area].label : "Geral") + " · " + n.title + ": " + n.body);
        skillSay("Encontrei " + hits.length + " nota(s): " + linhas.join(" | ").slice(0, 380));
      } else {
        skillSay("Não tenho nada anotado sobre " + recall[1] + ".");
      }
    } else {
      const total = NOTES.length;
      if(total){
        const porArea = {};
        NOTES.forEach(n => porArea[n.area] = (porArea[n.area] || 0) + 1);
        const resumo = Object.entries(porArea).map(([a, c]) => (AREA[a] ? AREA[a].label : "Geral") + ": " + c).join(", ");
        skillSay("Tenho " + total + " notas no Second Brain. " + resumo + ".");
      } else {
        skillSay("Meu Second Brain está vazio. Diga algo como \"lembre que...\" para começar.");
      }
    }
    return true;
  }

  /* ESQUECER NOTA */
  const forget = t.match(/^(?:esqueca|esquece|apague|remove|remova)\s+(?:a\s+nota\s+)?(?:sobre\s+|de\s+)?(.+)$/);
  if(forget && /lembra|nota/.test(t)){
    const key = stripAccents(forget[1].toLowerCase());
    const idx = NOTES.findIndex(n => stripAccents(n.title + " " + n.body).toLowerCase().includes(key));
    if(idx >= 0){
      const removida = NOTES[idx].title;
      NOTES.splice(idx, 1);
      saveNotes();
      if(typeof renderGraph === "function") renderGraph();
      skillSay("Esqueci a nota sobre " + removida + ".");
    } else {
      skillSay("Não encontrei nenhuma nota sobre " + forget[1] + ".");
    }
    return true;
  }

  return false;
}

/* ---------- ENVELOPE (camada mais externa) ---------- */
const _memoryBase = tryLocalCommand;
tryLocalCommand = async function(text){
  try{ if(await handleMemory(text)) return true; }catch(e){ console.error("[memoria]", e); }
  return _memoryBase(text);
};

/* ---------- INICIALIZAÇÃO ---------- */
window._memoryHandle = handleMemory;
function initMemory(){
  restoreHistory();
  renderMemoryChip();
  setInterval(()=>{ persistHistory(); updateMemoryChip(); }, 1500);
}
if(document.readyState === "loading"){
  window.addEventListener("DOMContentLoaded", initMemory);
} else {
  initMemory();
}

})();
