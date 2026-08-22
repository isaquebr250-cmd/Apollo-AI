/* ══════════════════════════════════════════════════════════════════
   VISÃO E OLHOS v6.7
   Captura da tela + Claude Vision: descrever, ler texto e listar apps.
   ══════════════════════════════════════════════════════════════════ */
(function(){
"use strict";

const $ = id => document.getElementById(id);
function visionApi(action, payload){
  const base = (typeof ANTENNA_BASE !== "undefined") ? ANTENNA_BASE : "http://127.0.0.1:4242";
  return fetch(base + "/pc", { method:"POST", headers:{ "content-type":"application/json" },
    body: JSON.stringify({ action:action, ...(payload||{}) }) })
    .then(r=> r.json().catch(()=>({})))
    .catch(()=>({ ok:false, erro:"antena offline" }));
}
function visionSay(msg){
  if(typeof addLine === "function") addLine("asst", msg);
  if(typeof speak === "function") speak(msg);
}
function visionState(st){
  if(typeof setOrbState === "function") setOrbState(st);
  if(typeof setStatus === "function") setStatus(String(st || "").toUpperCase());
}
function showShot(src){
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
async function visionAsk(imageBase64, promptText){
  const key = localStorage.getItem("anthropic_key");
  if(!key) return null;
  try{
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST",
      headers:{
        "x-api-key": key,
        "anthropic-version":"2023-06-01",
        "anthropic-dangerous-direct-browser-access":"true",
        "content-type":"application/json"
      },
      body: JSON.stringify({
        model: CONFIG.model,
        max_tokens: 600,
        system: (typeof buildSystemPrompt === "function" ? buildSystemPrompt() : "Você é APOLLO."),
        messages:[{
          role:"user",
          content:[
            { type:"image", source:{ type:"base64", media_type:"image/png", data: imageBase64 } },
            { type:"text", text: promptText }
          ]
        }]
      })
    });
    if(!res.ok) return null;
    const data = await res.json();
    return (data && data.content && data.content[0] && data.content[0].text) || null;
  }catch(e){ return null; }
}

async function handleVision(text){
  const t = stripAccents ? stripAccents(text) : text;
  let mode = null;
  if(/^olhe (?:para |a )?(?:minha |a minha )?tela|^veja (?:a |a minha |minha )?tela|^olha (?:para |a )?(?:minha |a minha )?tela|^o que (?:tem|esta) (?:na|em) (?:a |a minha |minha )?tela|^o que esta (?:na|em) (?:a |a minha |minha )?tela|^descrev(?:a|e) (?:a |a minha |minha )?tela|^me descrev(?:a|e) (?:a )?tela|^o que voce esta vendo/.test(t)){
    mode = "desc";
  } else if(/^leia (?:a |a minha |minha )?tela|^transcrev(?:a|e) (?:a |a minha |minha )?tela|^o que esta escrito (?:na|em) (?:a |a minha |minha )?tela|^leia o texto da tela/.test(t)){
    mode = "read";
  } else if(/^o que tem aberto|^quais (apps|programas|janelas) (estao|estao abertos)|^o que esta aberto/.test(t)){
    mode = "apps";
  }
  if(!mode) return false;

  const key = localStorage.getItem("anthropic_key");
  if(!key){
    visionSay("Preciso da chave de API para enxergar, " + CONFIG.address + ". Cole no campo do topo.");
    return true;
  }

  visionState("CAPTURANDO TELA");
  const shot = await visionApi("screenshot", {});
  visionState("ANALISANDO");
  if(!shot.ok || !shot.image){
    visionState(null);
    visionSay("Não consegui capturar a tela. " + (shot.erro || "Antena offline?"));
    return true;
  }
  const base64 = shot.image.replace(/^data:image\/png;base64,/, "");
  const prompt = mode === "desc"
    ? "Esta é uma captura da tela do PC do usuário. Descreva em português do Brasil o que está visível, de forma objetiva: janelas, aplicativos e o conteúdo principal. Máximo 4 frases curtas, sem markdown."
    : mode === "read"
    ? "Transcreva em português o texto visível na tela, de forma organizada. Se não houver texto legível, diga isso."
    : "Liste em português os aplicativos/janelas visíveis na tela, um por linha, sem markdown.";

  const desc = await visionAsk(base64, prompt);
  visionState(null);
  showShot(shot.image);
  if(desc){
    visionSay(desc);
  } else {
    visionSay("Capturei a tela, mas não consegui analisá-la agora.");
  }
  return true;
}

/* ---------- ENVELOPE (camada mais externa) ---------- */
const _visionBase = tryLocalCommand;
tryLocalCommand = async function(text){
  try{ if(await handleVision(text)) return true; }catch(e){ console.error("[visao]", e); }
  return _visionBase(text);
};

window._visionHandle = handleVision;
})();
