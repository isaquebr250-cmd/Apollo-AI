/* ══════════════════════════════════════════════════════════════════
   SKILL CALENDAR v1.0 — calendário completo: datas, feriados BR,
   eventos, recorrência, lembretes, voz, contagem regressiva, HUD.
   Núcleo 100% local (localStorage). Fechado em IIFE, envelopa
   tryLocalCommand na camada mais externa.
   ══════════════════════════════════════════════════════════════════ */
(function(){
"use strict";

const $ = id => document.getElementById(id);

/* ---------- PERSISTÊNCIA ---------- */
const K = { events:"apollo_cal_events", custom:"apollo_cal_holidays_custom", loc:"apollo_cal_loc", prefs:"apollo_cal_prefs", fired:"apollo_cal_fired" };
function cLoad(key, fb){ try{ const r=localStorage.getItem(key); if(r) return JSON.parse(r); }catch(e){} return fb; }
function cSave(key, v){ try{ localStorage.setItem(key, JSON.stringify(v)); }catch(e){} }
function loadEvents(){ return cLoad(K.events, []); }
function saveEvents(v){ cSave(K.events, v); }
function loadCustom(){ return cLoad(K.custom, []); }
function saveCustom(v){ cSave(K.custom, v); holCache = {}; }
function loadLoc(){ return Object.assign({ state:"", city:"" }, cLoad(K.loc, {})); }
function saveLoc(v){ cSave(K.loc, v); holCache = {}; }
function loadPrefs(){ return Object.assign({ user:"Isaque", sound:true, voice:true, auto:true }, cLoad(K.prefs, {})); }
function savePrefs(v){ cSave(K.prefs, v); }

/* ---------- MATEMÁTICA DE DATAS ---------- */
const pad2 = n => String(n).padStart(2,"0");
const dateKey = d => d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate());
function parseKey(k){ const [y,m,d]=k.split("-").map(Number); return new Date(y,m-1,d); }
function sameDay(a,b){ return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate(); }
function isLeapYear(y){ return (y%4===0 && y%100!==0) || y%400===0; }
function daysInMonth(y,m){ return [31,isLeapYear(y)?29:28,31,30,31,30,31,31,30,31,30,31][m]; }
function isoWeek(d){
  const dt=new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dn=dt.getUTCDay()||7;
  dt.setUTCDate(dt.getUTCDate()+4-dn);
  const ys=new Date(Date.UTC(dt.getUTCFullYear(),0,1));
  return Math.ceil((((dt-ys)/86400000)+1)/7);
}
function startOfDay(d){ return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function addDays(d,n){ const x=new Date(d); x.setDate(x.getDate()+n); return x; }
function fmtDateBR(d){ return pad2(d.getDate())+"/"+pad2(d.getMonth()+1)+"/"+d.getFullYear(); }
const MONTHS = ["JANEIRO","FEVEREIRO","MARÇO","ABRIL","MAIO","JUNHO","JULHO","AGOSTO","SETEMBRO","OUTUBRO","NOVEMBRO","DEZEMBRO"];
const DAYS_SHORT = ["DOM","SEG","TER","QUA","QUI","SEX","SÁB"];
const DAYS_LONG = ["DOMINGO","SEGUNDA-FEIRA","TERÇA-FEIRA","QUARTA-FEIRA","QUINTA-FEIRA","SEXTA-FEIRA","SÁBADO"];

/* ---------- FERIADOS DO BRASIL (fixos + móveis + estaduais + custom) ---------- */
function easterDate(y){
  const a=y%19, b=Math.floor(y/100), c=y%100;
  const d=Math.floor(b/4), e=b%4, f=Math.floor((b+8)/25), g=Math.floor((b-f+1)/3);
  const h=(19*a+b-d-g+15)%30, i=Math.floor(c/4), k=c%4;
  const l=(32+2*e+2*i-h-k)%7, m=Math.floor((a+11*h+22*l)/451);
  const mo=Math.floor((h+l-7*m+114)/31), da=((h+l-7*m+114)%31)+1;
  return new Date(y, mo-1, da);
}
function dayOffset(base, off){ const d=new Date(base); d.setDate(d.getDate()+off); return d; }
const STATE_HOLIDAYS = {
  SP:[{m:6,d:9,name:"Revolução Constitucionalista de 1932"}],
  RJ:[{m:4,d:23,name:"Dia de São Jorge"}],
  MG:[{m:4,d:21,name:"Data Magna de Minas Gerais"}],
  BA:[{m:7,d:2,name:"Independência da Bahia"}],
  PE:[{m:3,d:6,name:"Revolução Pernambucana"},{m:6,d:24,name:"São João"}],
  CE:[{m:3,d:25,name:"Data Magna do Ceará"}],
  ES:[{m:10,d:28,name:"Dia do Servidor Público"}],
  GO:[{m:7,d:26,name:"Aniversário de Goiás"}],
  MT:[{m:11,d:20,name:"Consciência Negra"},{m:2,d:11,name:"Data Magna de Mato Grosso"}],
  MS:[{m:10,d:11,name:"Criação do Estado"},{m:1,d:24,name:"Data Magna"}],
  AM:[{m:9,d:5,name:"Elevação do Amazonas a província"}],
  PA:[{m:8,d:15,name:"Adesão do Pará à Independência"},{m:11,d:11,name:"Data Magna"}],
  PB:[{m:8,d:5,name:"Festa das Neves"},{m:9,d:23,name:"Data Magna"}],
  PI:[{m:10,d:19,name:"Dia do Piauí"}],
  PR:[{m:12,d:19,name:"Emancipação do Paraná"}],
  RN:[{m:10,d:3,name:"Mártires de Cunhaú e Uruaçu"}],
  RO:[{m:1,d:4,name:"Criação do Estado"}],
  RR:[{m:10,d:5,name:"Criação do Estado"}],
  SC:[{m:8,d:11,name:"Criação da Capitania"},{m:11,d:25,name:"Catarinense"}],
  SE:[{m:7,d:8,name:"Emancipação Política de Sergipe"}],
  TO:[{m:3,d:18,name:"Autonomia do Tocantins"}],
  AL:[{m:9,d:16,name:"Emancipação Política de Alagoas"}],
  AP:[{m:3,d:19,name:"Criação do Estado"}]
};
let holCache = {};
function getHolidays(year){
  if(holCache[year]) return holCache[year];
  const loc = loadLoc();
  const easter = easterDate(year);
  const list = [];
  const add = (m,d,name,type) => list.push({ date:new Date(year, m-1, d), name, type: type||"nacional" });
  add(1,1,"Confraternização Universal","nacional");
  add(4,21,"Tiradentes","nacional");
  add(5,1,"Dia do Trabalho","nacional");
  add(9,7,"Independência do Brasil","nacional");
  add(10,12,"Nossa Senhora Aparecida","nacional");
  add(11,2,"Finados","nacional");
  add(11,15,"Proclamação da República","nacional");
  add(11,20,"Dia da Consciência Negra","nacional");
  add(12,25,"Natal","nacional");
  const carnaval = dayOffset(easter, -47);
  list.push({ date:carnaval, name:"Carnaval", type:"facultativo" });
  list.push({ date:dayOffset(carnaval, -1), name:"Segunda de Carnaval", type:"facultativo" });
  list.push({ date:dayOffset(easter, -2), name:"Sexta-feira Santa", type:"nacional" });
  list.push({ date:easter, name:"Páscoa", type:"facultativo" });
  list.push({ date:dayOffset(easter, 60), name:"Corpus Christi", type:"facultativo" });
  const stH = STATE_HOLIDAYS[String(loc.state).toUpperCase()];
  (stH||[]).forEach(h=> add(h.m, h.d, h.name, "estadual"));
  loadCustom().forEach(h=>{
    if(!h || !h.date) return;
    const [y,m,d] = String(h.date).split("-").map(Number);
    if(y === year && m>=1 && m<=12 && d>=1 && d<=daysInMonth(y, m-1)) add(m, d, h.name || "Feriado", h.type || "municipal");
  });
  holCache[year] = list;
  return list;
}
function holidayOn(date){
  return getHolidays(date.getFullYear()).filter(h=> sameDay(h.date, date));
}

/* ---------- EVENTOS ---------- */
function occursOn(e, dayKey){
  if(e.done) return false;
  const start = parseKey(e.date);
  const day = parseKey(dayKey);
  if(e.repeat && e.repeat !== "none"){
    const endD = e.repeatEnd ? parseKey(e.repeatEnd) : null;
    if(endD && day > endD) return false;
    if(day < start) return false;
    const diffDays = Math.round((day - start)/86400000);
    switch(e.repeat){
      case "daily": return true;
      case "weekly": return diffDays % 7 === 0;
      case "biweekly": return diffDays % 14 === 0;
      case "monthly": return day.getDate() === start.getDate();
      case "yearly": return day.getDate() === start.getDate() && day.getMonth() === start.getMonth();
      case "weekdays": { const dw=day.getDay(); return dw>=1 && dw<=5; }
      case "weekends": { const dw=day.getDay(); return dw===0 || dw===6; }
      case "custom": return Array.isArray(e.repeatDays) && e.repeatDays.includes(day.getDay());
    }
    return false;
  }
  return e.date === dayKey;
}
function eventsOn(date){
  const k = dateKey(date);
  return loadEvents().filter(e=> occursOn(e, k)).sort((a,b)=> (a.start||"99:99").localeCompare(b.start||"99:99"));
}
function candidateDates(e, from, horizon){
  const start = parseKey(e.date);
  const endD = e.repeatEnd ? parseKey(e.repeatEnd) : null;
  const out = [];
  if(!e.repeat || e.repeat === "none"){
    if(!endD || start <= endD) out.push(start);
    return out;
  }
  let cur = new Date(start);
  let guard = 0;
  while(cur <= horizon && guard < 2200){
    guard++;
    if(!endD || cur <= endD){
      if(occursOn(e, dateKey(cur))) out.push(new Date(cur));
    }
    cur = addDays(cur, 1);
  }
  return out;
}
function earliestInstance(e, from){
  const best = candidateDates(e, from, addDays(from, 400))
    .map(c=>{
      const t = new Date(c);
      if(e.start && e.start.length===5) t.setHours(+e.start.slice(0,2), +e.start.slice(3,5), 0, 0);
      return { c, t };
    })
    .filter(x=> x.t > from)
    .sort((a,b)=> a.t-b.t)[0];
  return best ? { date: best.c, when: best.t } : null;
}
function calendarNext(){
  const now = new Date();
  let best = null;
  loadEvents().filter(e=>!e.done).forEach(e=>{
    const inst = earliestInstance(e, now);
    if(inst && (!best || inst.when < best.when)) best = { ev:e, ...inst };
  });
  return best;
}
function nextEventInstance(){
  const now = new Date();
  let best = calendarNext();
  try{
    if(typeof agendaEvents !== "undefined" && Array.isArray(agendaEvents)){
      agendaEvents.forEach(ae=>{
        if(ae.start > now && (!best || ae.start < best.when)){
          best = { ev:{ title:ae.title, start: ae.allDay ? "" : fmtTime(ae.start) }, date:ae.start, when:ae.start };
        }
      });
    }
  }catch(e){}
  return best;
}
function mergedEventsFor(date){
  const out = [];
  eventsOn(date).forEach(e=> out.push({ title:e.title, time:e.start || "dia todo" }));
  try{
    if(typeof agendaEvents !== "undefined" && Array.isArray(agendaEvents)){
      agendaEvents.forEach(ae=>{ if(ae.start && sameDay(ae.start, date)) out.push({ title:ae.title, time: ae.allDay ? "dia todo" : fmtTime(ae.start) }); });
    }
  }catch(e){}
  out.sort((a,b)=> a.time.localeCompare(b.time));
  return out;
}
function countdownText(target){
  const diff = target - Date.now();
  if(diff <= 0) return "AGORA";
  const s = Math.floor(diff/1000);
  const h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sec = s%60;
  if(h > 0) return pad2(h)+"h "+pad2(m)+"min";
  if(m > 0) return pad2(m)+"min "+pad2(sec)+"s";
  return pad2(sec)+"s";
}

/* ---------- INTERPRETAÇÃO DE DATAS NATURAIS ---------- */
function parseTime(text){
  const t = stripAccents(String(text||"").toLowerCase());
  let m = t.match(/(\d{1,2}):(\d{2})/);
  if(m) return { h:+m[1], min:+m[2] };
  m = t.match(/(?:as|a)\s+(\d{1,2})\s*(?:h|horas?)(?:\s*(?:e\s*)?(\d{1,2})\s*(?:min|minutos?))?/);
  if(m) return { h:+m[1], min: m[2] ? +m[2] : 0 };
  m = t.match(/(\d{1,2})\s*h\s*(\d{2})/);
  if(m) return { h:+m[1], min:+m[2] };
  return null;
}
function parseNaturalDate(text){
  const t = stripAccents(String(text||"").toLowerCase()).trim();
  const now = new Date();
  const dow = now.getDay();
  let m = t.match(/(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?/);
  if(m){
    const day=+m[1], mo=+m[2]-1, y = m[3] ? (+m[3]<100 ? 2000+(+m[3]) : +m[3]) : now.getFullYear();
    if(mo>=0 && mo<12 && day>=1 && day<=daysInMonth(y,mo)) return new Date(y,mo,day);
  }
  m = t.match(/(\d{1,2})\s+de\s+([a-zç]+)/);
  if(m){
    const names = ["janeiro","fevereiro","marco","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
    const idx = names.findIndex(n=> n === m[2] || (m[2].length>=3 && n.startsWith(m[2])));
    const day = +m[1];
    const y = (t.match(/\b(?:19|20)\d{2}\b/) || [,""])[1] ? +t.match(/\b(?:19|20)\d{2}\b/)[0] : now.getFullYear();
    if(idx>=0 && day>=1 && day<=daysInMonth(y,idx)) return new Date(y,idx,day);
  }
  if(t.includes("depois de amanha")) return addDays(startOfDay(now), 2);
  if(t.includes("amanha")) return addDays(startOfDay(now), 1);
  if(t.includes("ontem")) return addDays(startOfDay(now), -1);
  m = t.match(/daqui a\s+(\d+)\s*(?:dia|dias)/) || t.match(/em\s+(\d+)\s*(?:dia|dias)/) || t.match(/(\d+)\s+dias?\s+a\s+partir\s+de\s+hoje/);
  if(m) return addDays(startOfDay(now), +m[1]);
  m = t.match(/daqui a\s+(\d+)\s*semanas?/) || t.match(/em\s+(\d+)\s*semanas?/);
  if(m) return addDays(startOfDay(now), +m[1]*7);
  if(t.includes("semana que vem") || t.includes("proxima semana")){
    let diff = (1 - dow + 7) % 7; if(diff===0) diff=7;
    return addDays(startOfDay(now), diff+7);
  }
  const dnames = ["domingo","segunda","terca","quarta","quinta","sexta","sabado"];
  for(let i=0;i<7;i++){
    if(new RegExp("proxim[ao] "+dnames[i]+"|"+dnames[i]+" que vem").test(t)){
      let diff = (i - dow + 7) % 7; if(diff===0) diff=7;
      return addDays(startOfDay(now), diff);
    }
  }
  if(t.includes("proximo mes")) return new Date(now.getFullYear(), now.getMonth()+1, 1);
  if(t.includes("proximo ano") || t.includes("ano que vem")) return new Date(now.getFullYear()+1, now.getMonth(), now.getDate());
  m = t.match(/dia\s+(\d{1,2})(?!\s+de)/);
  if(m){
    const day=+m[1];
    if(day>=1 && day<=daysInMonth(now.getFullYear(), now.getMonth())) return new Date(now.getFullYear(), now.getMonth(), day);
  }
  if(t.includes("hoje")) return startOfDay(now);
  return null;
}
function repeatLabel(r, days){
  if(r==="daily") return "todos os dias";
  if(r==="weekly") return "toda semana";
  if(r==="biweekly") return "a cada 2 semanas";
  if(r==="monthly") return "todo mês";
  if(r==="yearly") return "todo ano";
  if(r==="weekdays") return "dias de semana";
  if(r==="weekends") return "fins de semana";
  if(r==="custom" && Array.isArray(days)) return days.map(i=> DAYS_SHORT[i]).join(" e ");
  return r;
}
function extractEventFields(rest){
  const t = stripAccents(rest).toLowerCase().replace(/\s+/g," ").trim();
  let title = rest.trim();
  let date = parseNaturalDate(rest);
  let start = null;
  const tm = parseTime(rest);
  if(tm) start = pad2(tm.h)+":"+pad2(tm.min);
  let repeat = "none", repeatDays = null;
  if(/(todos os dias|todo dia)/.test(t)) repeat = "daily";
  else if(/(toda semana|todas as semanas|semanalmente)/.test(t)) repeat = "weekly";
  else if(/(a cada 2 semanas|a cada duas semanas|quinzenal)/.test(t)) repeat = "biweekly";
  else if(/(todo mes|mensalmente|mensal)/.test(t)) repeat = "monthly";
  else if(/(todo ano|anualmente|anual)/.test(t)) repeat = "yearly";
  else if(/(de segunda a sexta|dias uteis)/.test(t)) repeat = "weekdays";
  else if(/fins de semana/.test(t)) repeat = "weekends";
  else{
    const dnames = ["domingo","segunda","terca","quarta","quinta","sexta","sabado"];
    const found = [];
    dnames.forEach((n,i)=>{
      if(new RegExp("(tod[ao]s?|nas)\\s+"+n+"s?").test(t) || new RegExp("toda "+n+"-feira").test(t)) found.push(i);
    });
    if(found.length){ repeat="custom"; repeatDays=found; }
  }
  if(!date && repeat==="custom" && repeatDays && repeatDays.length){
    let d = startOfDay(new Date());
    for(let i=0;i<8;i++){ if(repeatDays.includes(d.getDay())){ date=d; break; } d=addDays(d,1); }
  }
  let clean = rest.trim();
  clean = clean.replace(/[àa]s?\s*\d{1,2}(?::\d{2})?\s*(?:h|hora|horas)?(?:\s*(?:e\s*)?\d{1,2}\s*(?:min|minutos?))?/gi, " ");
  const phrases = ["depois de amanh[aã]","amanh[aã]","ontem","semana que vem","pr[oó]xima semana","pr[oó]ximo m[eê]s","pr[oó]ximo ano","ano que vem","hoje"];
  phrases.forEach(p=> clean = clean.replace(new RegExp("\\b"+p+"\\b","gi"), " "));
  clean = clean.replace(/daqui a\s+\d+\s*(?:dia|dias|semana|semanas)/gi," ").replace(/(?:em|daqui a)\s+\d+\s*(?:dia|dias|semana|semanas)/gi," ");
  clean = clean.replace(/\d+\s+dias?\s+a\s+partir\s+de\s+hoje/gi," ");
  clean = clean.replace(/dia\s+\d{1,2}(?!\s+de)/gi," ");
  clean = clean.replace(/\d{1,2}\s+de\s+[a-zç]+/gi," ").replace(/\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?/g," ");
  clean = clean.replace(/pr[oó]xim[ao]\s+[a-zç]+/gi," ");
  clean = clean.replace(/(todos os dias|todo dia|toda semana|todas as semanas|a cada\s+\d+\s+semanas?|quinzenal|todo m[eê]s|mensalmente|mensal|todo ano|anualmente|anual|de segunda a sexta|dias [uú]teis|fins de semana|tod[ao]s?\s+(?:segunda|terça|terca|quarta|quinta|sexta|s[aá]bado|domingo)s?)/gi," ");
  clean = clean.replace(/\s+/g," ").trim();
  clean = clean.replace(/^[,.;:]\s*/,"").trim();
  if(clean) title = clean;
  return { title, date, start, repeat, repeatDays };
}

/* ---------- ESTADO DA VIEW ---------- */
let viewYear, viewMonth, selectedKey;

/* ---------- TOAST ---------- */
let toastTimer = null;
function hideToast(){ const el=$("calToast"); if(el) el.classList.remove("show"); }
function showToast(title, body, actions){
  let el = $("calToast");
  if(!el){ el=document.createElement("div"); el.id="calToast"; document.body.appendChild(el); }
  const acts = (actions||[]).map(a=> '<button class="cal-btn '+(a.cls||"")+'" data-i="'+(actions.indexOf(a))+'">'+escapeHtml(a.label)+'</button>').join("");
  el.innerHTML = '<div class="toast-title">'+escapeHtml(title)+'</div><div class="toast-body">'+escapeHtml(body)+'</div>'+(acts?'<div class="toast-actions">'+acts+'</div>':'');
  el.classList.add("show");
  el.querySelectorAll("button").forEach(b=>{
    b.addEventListener("click", ()=>{ const a=(actions||[])[+b.dataset.i]; if(a && a.onClick) a.onClick(); else hideToast(); });
  });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 60000);
}

/* ---------- RENDER ---------- */
function renderAll(){
  if(!$("calGrid")) return;
  if($("calMonthSel")) $("calMonthSel").value = viewMonth;
  if($("calYearSel")) $("calYearSel").value = viewYear;
  if($("calMonthYear")) $("calMonthYear").textContent = MONTHS[viewMonth] + " " + viewYear;
  if($("calSub")) $("calSub").textContent = "SEMANA " + isoWeek(new Date()) + " · " + DAYS_LONG[new Date().getDay()];
  renderGrid();
  renderDayDetail();
  renderHolidays();
  renderSummary();
  renderLegend();
  computeNext();
}
function renderGrid(){
  const grid = $("calGrid");
  const now = new Date();
  const todayKey = dateKey(now);
  const first = new Date(viewYear, viewMonth, 1);
  const startOffset = first.getDay();
  const gridStart = addDays(first, -startOffset);
  let html = '<div class="cal-row head"><div class="cal-weeknum">SEM</div>' + DAYS_SHORT.map(d=> '<div class="cal-day-head">'+d+'</div>').join("") + '</div>';
  let week = isoWeek(gridStart);
  for(let i=0;i<42;i++){
    const d = addDays(gridStart, i);
    if(i%7===0) html += '<div class="cal-row"><div class="cal-weeknum">'+week+'</div>';
    const k = dateKey(d);
    const inMonth = d.getMonth()===viewMonth;
    const isToday = k===todayKey;
    const isSel = k===selectedKey;
    const hols = inMonth ? holidayOn(d) : [];
    const evs = inMonth ? eventsOn(d) : [];
    let cls = "cal-day" + (inMonth?"":" out") + (isToday?" today":"") + (isSel?" selected":"") + (hols.length?" holiday":"");
    let inner = '<div class="cal-day-num">'+d.getDate()+'</div>';
    if(hols.length) inner += '<div class="cal-hol" title="'+escapeHtml(hols[0].name)+'">★ '+escapeHtml(hols[0].name)+'</div>';
    if(evs.length){
      inner += '<div class="cal-chips">';
      evs.slice(0,2).forEach(e=>{
        const cChip = e.priority==="urgente" ? "imp" : (e.reminder>0 ? "rem" : "evt");
        inner += '<div class="cal-chip '+cChip+'" title="'+escapeHtml(e.title)+'">'+(e.start?e.start:"·")+' '+escapeHtml(e.title)+'</div>';
      });
      if(evs.length>2) inner += '<div class="cal-chip more">+'+(evs.length-2)+' mais</div>';
      inner += '</div>';
    }
    html += '<div class="'+cls+'" data-k="'+k+'">'+inner+'</div>';
    if(i%7===6){ html += '</div>'; week = isoWeek(addDays(gridStart, i+1)); }
  }
  grid.innerHTML = html;
  grid.querySelectorAll(".cal-day").forEach(cell=>{
    cell.addEventListener("click", ()=>{ selectedKey = cell.dataset.k; renderAll(); });
  });
}
function renderDayDetail(){
  const el = $("calDayDetail");
  if(!selectedKey) return;
  const d = parseKey(selectedKey);
  const hols = holidayOn(d);
  const evs = eventsOn(d);
  let html = '<div class="cal-dd-head"><div class="cal-dd-date">'+DAYS_LONG[d.getDay()]+' · '+fmtDateBR(d)+'</div>' +
    '<button class="cal-btn primary" id="calNewEvtBtn">+ NOVO EVENTO</button></div>';
  if(hols.length) html += '<div class="cal-dd-hol">★ ' + hols.map(h=> escapeHtml(h.name)+(h.type!=="nacional"?" ("+escapeHtml(h.type)+")":"")).join(" · ") + '</div>';
  if(evs.length){
    evs.forEach((e,i)=>{
      const tag = e.priority==="urgente" ? "p0" : (e.priority==="importante" ? "p1" : "p2");
      html += '<div class="cal-event-item" data-idx="'+i+'">' +
        '<span class="ev-time">'+(e.start?e.start:(e.end?"→":"DIA"))+'</span>' +
        '<div class="ev-title'+(e.done?" done":"")+'">'+escapeHtml(e.title)+'</div>' +
        (e.location?'<span class="dim" style="font-size:.72rem;">📍 '+escapeHtml(e.location)+'</span>':'') +
        '<span class="ev-tag '+tag+'">'+(e.priority==="urgente"?"URGENTE":e.priority==="importante"?"IMPORTANTE":"NORMAL")+'</span>' +
        '<button class="done" title="Concluir" data-act="done">✓</button>' +
        '<button class="edit" title="Editar" data-act="edit">✎</button>' +
        '<button class="del" title="Excluir" data-act="del">✕</button></div>';
    });
  } else {
    html += '<div class="dim">Nenhum evento neste dia.</div>';
  }
  el.innerHTML = html;
  const nb = $("calNewEvtBtn");
  if(nb) nb.onclick = ()=> openForm(selectedKey, null);
  el.querySelectorAll(".cal-event-item button").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const act = btn.dataset.act;
      const ev = evs[+btn.closest(".cal-event-item").dataset.idx];
      if(!ev) return;
      if(act==="done") toggleDone(ev.id);
      else if(act==="edit") openForm(selectedKey, ev);
      else if(act==="del") confirmDeleteEvent(ev);
    });
  });
}
function renderHolidays(){
  const el = $("calHolidays");
  const hols = getHolidays(viewYear).filter(h=> h.date.getMonth()===viewMonth);
  if(!hols.length){ el.innerHTML = '<div class="dim">Nenhum feriado neste mês.</div>'; return; }
  el.innerHTML = hols.map(h=>{
    const color = h.type==="nacional" ? "#ffcf70" : h.type==="facultativo" ? "#c2e9ff" : h.type==="estadual" ? "#36eeb0" : "#ec4899";
    return '<div class="cal-hol-row"><span class="hol-flag" style="background:'+color+';box-shadow:0 0 8px '+color+'"></span><span style="flex:1;">'+escapeHtml(h.name)+'</span><span class="mono dim" style="font-size:.7rem;">'+pad2(h.date.getDate())+'/'+pad2(h.date.getMonth()+1)+'</span></div>';
  }).join("");
}
function renderSummary(){
  const el = $("calSummary");
  const now = new Date();
  const todayEvs = eventsOn(now).length;
  const tmrEvs = eventsOn(addDays(now,1)).length;
  let weekCount = 0;
  for(let i=0;i<7;i++) weekCount += eventsOn(addDays(now,i)).length;
  let pendingTasks = 0;
  try{ if(typeof TASKS !== "undefined" && Array.isArray(TASKS)) pendingTasks = TASKS.filter(t=>!t.done).length; }catch(e){}
  let nextHol = null;
  for(let i=0;i<45;i++){ const hol = holidayOn(addDays(now,i)); if(hol.length){ nextHol={ date:addDays(now,i), name:hol[0].name }; break; } }
  const nx = nextEventInstance();
  let html = '<div class="cal-sum-row"><span>Eventos hoje</span><b>'+todayEvs+'</b></div>';
  html += '<div class="cal-sum-row"><span>Eventos amanhã</span><b>'+tmrEvs+'</b></div>';
  html += '<div class="cal-sum-row"><span>Eventos na semana</span><b>'+weekCount+'</b></div>';
  html += '<div class="cal-sum-row"><span>Tarefas pendentes</span><b>'+pendingTasks+'</b></div>';
  html += '<div class="cal-sum-row"><span>Próximo feriado</span><b>'+escapeHtml(nextHol ? nextHol.name : "—")+'</b></div>';
  if(nextHol){
    const days = Math.round((startOfDay(nextHol.date)-startOfDay(now))/86400000);
    html += '<div class="cal-sum-row"><span>Faltam p/ feriado</span><b>'+days+' dia'+(days>1?"s":"")+'</b></div>';
  }
  if(nx) html += '<div class="cal-sum-row"><span>Próximo compromisso</span><b>'+escapeHtml(nx.ev.title)+'</b></div>';
  el.innerHTML = html;
}
function renderLegend(){
  const el = $("calLegend");
  if(!el) return;
  el.innerHTML = '<div class="cal-legend">' +
    '<span><i style="background:#f1fbff"></i> Dia normal</span>' +
    '<span><i style="background:var(--dl-green)"></i> Evento</span>' +
    '<span><i style="background:var(--dl-yellow)"></i> Lembrete</span>' +
    '<span><i style="background:var(--dl-red)"></i> Importante</span>' +
    '<span><i style="background:#ffcf70"></i> Feriado</span>' +
    '<span><i style="background:var(--dl-grad)"></i> Dia atual</span></div>';
}
let curNext = null;
function computeNext(){
  curNext = nextEventInstance();
  renderNext();
}
function renderNext(){
  const el = $("calNext"), cd = $("calCountdown");
  if(!el || !cd) return;
  if(!curNext){
    el.innerHTML = '<div class="dim">Nenhum evento futuro.</div>';
    cd.innerHTML = '<div class="dim">—</div>';
    return;
  }
  const d = curNext.when;
  const hoje = sameDay(d,new Date()) ? "HOJE" : (sameDay(d,addDays(new Date(),1)) ? "AMANHÃ" : fmtDateBR(d));
  el.innerHTML = '<div class="mono" style="color:var(--dl-txt);font-weight:700;">'+escapeHtml(curNext.ev.title)+'</div>' +
    '<div class="dim">'+hoje+' — '+(curNext.ev.start||"dia todo")+'</div>';
  cd.innerHTML = '<div class="count-big">FALTAM '+countdownText(curNext.when)+'</div>' +
    '<div class="dim">até '+escapeHtml(curNext.ev.title)+'</div>';
}

/* ---------- FORMULÁRIO DE EVENTOS ---------- */
function openForm(k, ev){
  let overlay = $("calFormOverlay");
  if(!overlay){ overlay=document.createElement("div"); overlay.id="calFormOverlay"; document.body.appendChild(overlay); }
  const isEdit = !!ev;
  const v = ev || { title:"", date:k, start:"", end:"", desc:"", location:"", category:"pessoal", priority:"normal", repeat:"none", repeatDays:null, repeatEnd:"", reminder:0, auto:false, apps:["code"] };
  overlay.innerHTML = '<div class="cal-form-card">' +
    '<h3>'+(isEdit?"EDITAR EVENTO":"NOVO EVENTO")+'</h3>' +
    '<label>TÍTULO *</label><input id="f_title" value="'+escapeAttr(v.title)+'" placeholder="Estudar programação">' +
    '<div class="cal-form-row"><div><label>DATA *</label><input id="f_date" type="date" value="'+escapeAttr(v.date)+'"></div>' +
    '<div><label>HORA INÍCIO</label><input id="f_start" type="time" value="'+escapeAttr(v.start||"")+'"></div>' +
    '<div><label>HORA FIM</label><input id="f_end" type="time" value="'+escapeAttr(v.end||"")+'"></div></div>' +
    '<div class="cal-form-row"><div><label>CATEGORIA</label><select id="f_cat">' +
    '<option value="pessoal">Pessoal</option><option value="estudo">Estudo</option><option value="programacao">Programação</option><option value="trabalho">Trabalho</option><option value="saude">Saúde</option><option value="financeiro">Financeiro</option>' +
    '</select></div>' +
    '<div><label>PRIORIDADE</label><select id="f_prio">' +
    '<option value="normal">Normal</option><option value="importante">Importante</option><option value="urgente">Urgente</option>' +
    '</select></div>' +
    '<div><label>LEMBRETE (min antes)</label><select id="f_rem">' +
    '<option value="0">Sem</option><option value="5">5 min</option><option value="10">10 min</option><option value="15">15 min</option><option value="30">30 min</option><option value="60">60 min</option>' +
    '</select></div></div>' +
    '<div class="cal-form-row"><div><label>REPETIÇÃO</label><select id="f_rep">' +
    '<option value="none">Não repete</option><option value="daily">Todos os dias</option><option value="weekly">Toda semana</option><option value="biweekly">A cada 2 semanas</option><option value="monthly">Todo mês</option><option value="yearly">Todo ano</option><option value="weekdays">Dias de semana</option><option value="weekends">Fins de semana</option>' +
    '</select></div>' +
    '<div><label>REPETIR ATÉ</label><input id="f_repEnd" type="date" value="'+escapeAttr(v.repeatEnd||"")+'"></div></div>' +
    '<label>LOCAL</label><input id="f_loc" value="'+escapeAttr(v.location||"")+'" placeholder="Local (opcional)">' +
    '<label>DESCRIÇÃO</label><textarea id="f_desc" rows="2" placeholder="Detalhes (opcional)">'+escapeHtml(v.desc||"")+'</textarea>' +
    '<div class="toggle-row"><span>AUTOMAÇÃO (abrir apps no início)</span>' +
    '<label class="switch"><input type="checkbox" id="f_auto"'+(v.auto?" checked":"")+'><span class="slider-tog"></span></label></div>' +
    '<label>APPS P/ AUTOMAÇÃO (separados por vírgula)</label><input id="f_apps" value="'+escapeAttr(Array.isArray(v.apps)?v.apps.join(", "):"code")+'">' +
    '<div class="cal-form-actions">' +
    '<button class="cal-btn primary" id="f_save">SALVAR</button>' +
    '<button class="cal-btn" id="f_cancel">CANCELAR</button>' +
    (isEdit?'<button class="cal-btn" id="f_del" style="margin-left:auto;border-color:var(--dl-red);color:var(--dl-red);">EXCLUIR</button>':'') +
    '</div></div>';
  overlay.classList.add("show");
  $("f_cat").value = v.category || "pessoal";
  $("f_prio").value = v.priority || "normal";
  $("f_rem").value = String(v.reminder || 0);
  if(v.repeat === "custom" && Array.isArray(v.repeatDays) && v.repeatDays.length){
    $("f_rep").value = v.repeatDays.every(d=> d>=1 && d<=5) ? "weekdays" : (v.repeatDays.every(d=> d===0 || d===6) ? "weekends" : "weekly");
  } else {
    $("f_rep").value = v.repeat || "none";
  }
  $("f_cancel").onclick = ()=> overlay.classList.remove("show");
  $("f_save").onclick = ()=> saveForm(isEdit, ev);
  if(isEdit && $("f_del")) $("f_del").onclick = ()=>{ overlay.classList.remove("show"); confirmDeleteEvent(ev); };
}
function saveForm(isEdit, old){
  const title = $("f_title").value.trim();
  const date = $("f_date").value;
  if(!title || !date){
    const fala = "Preciso do título e da data para salvar, " + CONFIG.address + ".";
    addLine("asst", fala); speak(fala);
    return;
  }
  const data = {
    title, date,
    start: $("f_start").value || "",
    end: $("f_end").value || "",
    desc: $("f_desc").value.trim(),
    location: $("f_loc").value.trim(),
    category: $("f_cat").value,
    priority: $("f_prio").value,
    repeat: $("f_rep").value,
    repeatDays: ($("f_rep").value === "custom" && old && Array.isArray(old.repeatDays)) ? old.repeatDays : null,
    repeatEnd: $("f_repEnd").value || "",
    reminder: +$("f_rem").value || 0,
    auto: !!$("f_auto").checked,
    apps: $("f_apps").value.split(",").map(s=>s.trim()).filter(Boolean),
    done: old ? old.done : false,
    created: old ? old.created : Date.now()
  };
  const evs = loadEvents();
  if(isEdit && old){
    const i = evs.findIndex(x=> x.id===old.id);
    if(i>=0) evs[i] = Object.assign({}, evs[i], data);
  } else {
    data.id = "ev"+Date.now()+Math.floor(Math.random()*999);
    evs.push(data);
  }
  saveEvents(evs);
  $("calFormOverlay").classList.remove("show");
  selectedKey = date;
  renderAll();
  const fala = "Evento salvo, " + CONFIG.address + ".";
  addLine("asst", fala); speak(fala);
}
function toggleDone(id){
  const evs = loadEvents();
  const ev = evs.find(e=> e.id===id);
  if(ev){ ev.done = !ev.done; saveEvents(evs); renderAll(); }
}
function confirmDeleteEvent(ev){
  showToast("EXCLUIR EVENTO", "Excluir \""+ev.title+"\"?", [
    { label:"SIM, EXCLUIR", cls:"primary", onClick: ()=>{ saveEvents(loadEvents().filter(e=> e.id!==ev.id)); hideToast(); renderAll(); } },
    { label:"NÃO", onClick: hideToast }
  ]);
}

/* ---------- NAVEGAÇÃO ---------- */
function goToMonth(m){
  viewMonth = m;
  if(viewMonth<0){ viewMonth=11; viewYear--; }
  if(viewMonth>11){ viewMonth=0; viewYear++; }
  if(viewYear<1900) viewYear=1900;
  if(viewYear>2200) viewYear=2200;
  renderAll();
}
function goToYear(y){
  viewYear = Math.min(2200, Math.max(1900, y));
  renderAll();
}

/* ---------- LEMBRETES ---------- */
const firedCache = cLoad(K.fired, {});
const snoozes = {};
function beep(){
  try{
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = 880; o.type = "sine";
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime+0.6);
    o.start(); o.stop(ctx.currentTime+0.62);
  }catch(e){}
}
function snoozeEvent(id){
  snoozes[id] = Date.now() + 10*60000;
  const todayKey = dateKey(new Date());
  delete firedCache[id+":"+todayKey];
  cSave(K.fired, firedCache);
  hideToast();
}
function runAutomation(ev){
  const prefs = loadPrefs();
  const apps = (Array.isArray(ev.apps) && ev.apps.length) ? ev.apps : null;
  if(apps && apps.length){
    setTimeout(()=>{ apps.forEach(app=>{ try{ if(typeof pcAction==="function") pcAction("open", { app }).catch(()=>{}); }catch(e){} }); }, 3000);
  }
  try{
    if((ev.category==="estudo"||ev.category==="programacao") && typeof setStatus==="function"){
      setStatus("MODO ESTUDO");
      setTimeout(()=>{ try{ setStatus("OCIOSO"); }catch(e){} }, 20000);
    }
  }catch(e){}
}
function checkReminders(){
  const prefs = loadPrefs();
  const now = new Date();
  const todayKey = dateKey(now);
  const user = prefs.user ? ("senhor " + prefs.user) : CONFIG.address;
  loadEvents().forEach(e=>{
    if(e.done || !e.start) return;
    if(!occursOn(e, todayKey)) return;
    const [hh,mm] = e.start.split(":").map(Number);
    const startD = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
    const lead = (e.reminder || 0) * 60000;
    const dueAt = startD - lead;
    const key = e.id + ":" + todayKey;
    if(now >= dueAt && now <= startD + 6*3600*1000 && !firedCache[key]){
      if(snoozes[e.id] && now < snoozes[e.id]) return;
      firedCache[key] = true;
      cSave(K.fired, firedCache);
      const isStart = now >= startD;
      const body = (isStart ? "Hora de: " : "Lembrete: ") + e.title;
      if(prefs.sound) beep();
      if(prefs.voice){
        const fala = user + ", " + (isStart ? ("seu horário de " + e.title + " começou.") : ("faltam " + (e.reminder||0) + " minutos para " + e.title + "."));
        speak(fala);
      }
      showToast(isStart ? "⏰ HORÁRIO" : "🔔 LEMBRETE", body, [
        { label:"ADIAR +10MIN", onClick: ()=> snoozeEvent(e.id) },
        { label:"OK", cls:"primary", onClick: hideToast }
      ]);
      try{ notify(isStart ? "⏰ Calendário" : "🔔 Calendário", body); }catch(err){}
      if(isStart && prefs.auto) runAutomation(e);
    }
  });
}

/* ---------- CONFIRMAÇÃO POR VOZ ---------- */
let calPendingConfirm = null;

/* ---------- COMANDOS DE VOZ ---------- */
function userName(){ const p=loadPrefs(); return p.user ? ("senhor "+p.user) : CONFIG.address; }

async function handleCalendar(text){
  const t = stripAccents(String(text||"")).toLowerCase().trim();
  const user = userName();

  if(calPendingConfirm){
    if(/\b(sim|confirmo|confirmar|pode|claro|ok|afirma|positivo|vai)\b/.test(t)){
      const c = calPendingConfirm; calPendingConfirm = null;
      const fala = "Ação confirmada, " + user + ".";
      addLine("asst", fala); speak(fala);
      try{ c.fn(); }catch(e){ console.error("[calendar]", e); }
      return true;
    }
    if(/\b(nao|não|cancelar|cancela|pare|nega)\b/.test(t)){
      calPendingConfirm = null;
      const fala = "Ação cancelada, " + user + ".";
      addLine("asst", fala); speak(fala);
      return true;
    }
    const fala = calPendingConfirm.msg + " Deseja continuar, " + user + "?";
    addLine("asst", fala); speak(fala);
    return true;
  }

  /* mostrar calendário */
  if(/^(?:mostre|mostrar|abrir|abra|abre|exibir|exiba)\s+(?:o |meu |minha |a |me )*calendari?[oa]/.test(t) || t === "calendario" || /^meu calendari?[oa]/.test(t)){
    switchTab("calendario");
    const fala = "Abrindo o calendário, " + user + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }
  let m = t.match(/calendari?[oa]\s+de\s+(\d{4})/);
  if(m){
    switchTab("calendario");
    goToYear(+m[1]);
    const fala = "Calendário de " + m[1] + ", " + user + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }

  /* compromissos */
  if(/compromissos hoje|compromisso hoje|o que tenho hoje|minha agenda de hoje|agenda de hoje|eventos de hoje|tenho algo hoje|quais sao meus eventos hoje/.test(t)){
    switchTab("calendario");
    const evs = mergedEventsFor(new Date());
    const fala = evs.length ? ("Hoje, " + user + ": " + evs.map(e=>e.time+" "+e.title).join("; ") + ".") : ("Você não tem compromissos hoje, " + user + ".");
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/^(?:quais|o que|meus|minha|compromissos|eventos|agenda).*\bamanha/.test(t) && !/feriados?/.test(t)){
    switchTab("calendario");
    const evs = mergedEventsFor(addDays(new Date(),1));
    const fala = evs.length ? ("Amanhã, " + user + ": " + evs.map(e=>e.time+" "+e.title).join("; ") + ".") : ("Você não tem compromissos amanhã, " + user + ".");
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/proximos eventos|proximos compromissos|quais sao meus proximos|proximo compromisso|proxima reuniao|proximo evento/.test(t)){
    switchTab("calendario");
    const nx = nextEventInstance();
    const fala = nx ? ("Seu próximo compromisso é " + nx.ev.title + ", " + (sameDay(nx.when,new Date())?"hoje":sameDay(nx.when,addDays(new Date(),1))?"amanhã":fmtDateBR(nx.when)) + " às " + (nx.ev.start||"") + ". Faltam " + countdownText(nx.when) + ".") : ("Nenhum evento futuro, " + user + ".");
    addLine("asst", fala); speak(fala);
    return true;
  }
  if(/quanto tempo falta|quanto falta|quanto tempo para/.test(t) && !/feriado/.test(t)){
    const nx = nextEventInstance();
    const fala = nx ? ("Faltam " + countdownText(nx.when) + " para " + nx.ev.title + ", " + user + ".") : ("Sem próximos eventos, " + user + ".");
    addLine("asst", fala); speak(fala);
    return true;
  }

  /* feriados */
  if(/feriados?/.test(t)){
    switchTab("calendario");
    const monthNames = ["janeiro","fevereiro","marco","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
    let mo = -1;
    monthNames.forEach((n,i)=>{ if(t.includes("de "+n) || t.includes("em "+n)) mo=i; });
    if(mo===-1 && /deste mes|do mes/.test(t)) mo = viewMonth;
    if(mo>=0){
      const hols = getHolidays(viewYear).filter(h=> h.date.getMonth()===mo);
      const fala = hols.length ? ("Feriados de " + monthNames[mo] + " de " + viewYear + ": " + hols.map(h=> h.date.getDate()+" - "+h.name).join("; ") + ".") : ("Nenhum feriado em " + monthNames[mo] + " de " + viewYear + ".");
      addLine("asst", fala); speak(fala);
      return true;
    }
    const hols = getHolidays(viewYear);
    const fala = hols.length ? ("Feriados de " + viewYear + ": " + hols.map(h=> pad2(h.date.getDate())+"/"+pad2(h.date.getMonth()+1)+" "+h.name).join("; ").slice(0,260) + ".") : "Nenhum feriado.";
    addLine("asst", fala); speak(fala);
    return true;
  }

  /* eventos em uma data específica */
  if(/^(?:o que tenho|que tenho|meus eventos|meus compromissos|eventos|compromissos)\b.*(\bamanha\b|depois de amanha|dia \d|\d{1,2}\/\d{1,2})/.test(t)){
    const when = parseNaturalDate(t);
    if(when){
      switchTab("calendario");
      const evs = mergedEventsFor(when);
      const fala = evs.length ? ("Em " + fmtDateBR(when) + ": " + evs.map(e=>e.time+" "+e.title).join("; ") + ".") : ("Nada em " + fmtDateBR(when) + ", " + user + ".");
      addLine("asst", fala); speak(fala);
      return true;
    }
  }

  /* adicionar evento */
  if(/^(?:adicionar|adiciona|criar|cria|marcar|marca|agendar|agenda)\s+(?:um |uma |o |a |um novo )*(?:evento|compromisso|lembrete)?\s+/i.test(t) || /^adicionar evento/.test(t)){
    let rest = text.replace(/^(?:adicionar|adiciona|criar|cria|marcar|marca|agendar|agenda)\s+/i, "");
    rest = rest.replace(/^(?:um |uma |o |a |um novo )*(?:evento|compromisso|lembrete)\s*/i, "");
    const fields = extractEventFields(rest);
    if(!fields.title){
      const fala = "O que devo adicionar, " + user + "?";
      addLine("asst", fala); speak(fala);
      return true;
    }
    const data = fields.date || startOfDay(new Date());
    const ev = {
      id: "ev"+Date.now()+Math.floor(Math.random()*999),
      title: fields.title,
      date: dateKey(data),
      start: fields.start || "",
      end: "", desc:"", location:"",
      category:"pessoal",
      priority:"normal",
      repeat: fields.repeat || "none",
      repeatDays: fields.repeatDays || null,
      repeatEnd:"",
      reminder:0,
      done:false,
      created: Date.now()
    };
    const evs = loadEvents();
    const dup = evs.some(x=> x.title.toLowerCase()===ev.title.toLowerCase() && x.date===ev.date && (x.start||"")===(ev.start||""));
    if(!dup){ evs.push(ev); saveEvents(evs); }
    const quando = fields.start ? (" às " + fields.start) : "";
    const repet = fields.repeat!=="none" ? (", repetindo " + repeatLabel(fields.repeat, fields.repeatDays)) : "";
    const fala = "Evento \"" + fields.title + "\" " + (sameDay(data,new Date()) ? "hoje" : "dia " + fmtDateBR(data)) + quando + " adicionado" + repet + ", " + user + ".";
    addLine("asst", fala); speak(fala);
    renderAll();
    return true;
  }

  /* cancelar evento das 19h */
  if(/cancelar|remover|apagar|excluir/.test(t) && /evento|compromisso|lembrete/.test(t) && !/todos os eventos|tudo|limpar tudo/.test(t)){
    const tm = parseTime(t);
    const when = parseNaturalDate(t) || startOfDay(new Date());
    const evs = eventsOn(when).filter(e=> !tm || (e.start||"").startsWith(pad2(tm.h)));
    if(!evs.length){
      const fala = "Não encontrei nenhum evento para cancelar, " + user + ".";
      addLine("asst", fala); speak(fala);
      return true;
    }
    const alvo = evs[0];
    calPendingConfirm = {
      msg: "Isso cancelará \"" + alvo.title + "\".",
      fn: ()=>{ saveEvents(loadEvents().filter(e=> e.id!==alvo.id)); renderAll(); }
    };
    const fala = calPendingConfirm.msg + " Deseja continuar, " + user + "?";
    addLine("asst", fala); speak(fala);
    return true;
  }

  /* excluir TODOS os eventos */
  if(/excluir todos os eventos|apagar todos os eventos|remover todos os eventos|cancelar todos os eventos|limpar tudo/.test(t)){
    const n = loadEvents().length;
    if(!n){ const fala = "Não há eventos para excluir, " + user + "."; addLine("asst", fala); speak(fala); return true; }
    calPendingConfirm = {
      msg: "Esta ação removerá todos os " + n + " eventos.",
      fn: ()=>{ saveEvents([]); renderAll(); }
    };
    const fala = user + ", esta ação removerá todos os " + n + " eventos. Deseja continuar?";
    addLine("asst", fala); speak(fala);
    return true;
  }

  /* marcar evento como concluído */
  if(/marcar.*(?:concluido|concluir)|(?:concluido|concluir).*evento/.test(t)){
    const when = parseNaturalDate(t) || startOfDay(new Date());
    const tm = parseTime(t);
    const evs = eventsOn(when).filter(e=> !e.done && (!tm || (e.start||"").startsWith(pad2(tm.h))));
    if(!evs.length){
      const fala = "Não encontrei evento pendente para concluir, " + user + ".";
      addLine("asst", fala); speak(fala);
      return true;
    }
    const alvo = evs[0];
    const list = loadEvents();
    const ev = list.find(e=> e.id===alvo.id);
    if(ev){ ev.done = true; saveEvents(list); renderAll(); }
    const fala = "\"" + alvo.title + "\" marcado como concluído, " + user + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }

  /* lembrete antes de um compromisso */
  let m2 = t.match(/me lembr(?:e|ar)\s+(\d+)\s+min(?:utos)?\s+antes/);
  if(m2){
    const nx = nextEventInstance();
    if(!nx){ const fala = "Não há próximo compromisso para lembrar, " + user + "."; addLine("asst", fala); speak(fala); return true; }
    const list = loadEvents();
    const ev = list.find(e=> e.id===nx.ev.id);
    if(ev){ ev.reminder = +m2[1]; saveEvents(list); renderAll(); }
    const fala = "Vou avisar " + m2[1] + " minutos antes de \"" + nx.ev.title + "\", " + user + ".";
    addLine("asst", fala); speak(fala);
    return true;
  }

  return false;
}

/* ---------- SAUDAÇÃO POR HORÁRIO + PRÓXIMO COMPROMISSO ---------- */
const _baseGreeting = typeof apolloGreeting === "function" ? apolloGreeting : null;
apolloGreeting = function(){
  const prefs = loadPrefs();
  const h = new Date().getHours();
  const saud = h < 12 ? "Bom dia" : (h < 18 ? "Boa tarde" : "Boa noite");
  const alvo = prefs.user ? ("senhor " + prefs.user) : CONFIG.address;
  let f = saud + ", " + alvo + ".";
  const nx = nextEventInstance();
  if(nx && nx.when - new Date() < 24*3600*1000){
    const parte = sameDay(nx.when, new Date()) ? ("hoje às " + nx.ev.start) : "amanhã às " + nx.ev.start;
    f += " Seu próximo compromisso é " + nx.ev.title + ", " + parte + ".";
  }
  return f;
};

/* ---------- CONFIGURAÇÕES ---------- */
function renderCustomHolidayRows(){
  const wrap = $("calCustomHolidayRows");
  if(!wrap) return;
  const list = loadCustom();
  wrap.innerHTML = "";
  list.forEach((h,i)=>{
    const row = document.createElement("div"); row.className = "set-row";
    row.innerHTML = '<div class="row-grid">' +
      '<input type="date" value="'+escapeAttr(h.date)+'" data-f="date">' +
      '<select data-f="type"><option value="municipal">Municipal</option><option value="estadual">Estadual</option><option value="nacional">Nacional</option><option value="outro">Outro</option></select>' +
      '<button class="rm-row">✕</button></div>' +
      '<input placeholder="Nome do feriado" value="'+escapeAttr(h.name)+'" data-f="name" style="margin-top:6px;">';
    row.querySelector("select").value = h.type || "municipal";
    row.querySelector(".rm-row").onclick = ()=>{ list.splice(i,1); saveCustom(list); renderCustomHolidayRows(); };
    row.querySelectorAll("[data-f]").forEach(inp=>{
      inp.addEventListener("change", ()=>{ list[i][inp.dataset.f]=inp.value; saveCustom(list); });
    });
    wrap.appendChild(row);
  });
}
function renderCalendarSettings(){
  const prefs = loadPrefs(); const loc = loadLoc();
  if($("calUserName")) $("calUserName").value = prefs.user || "";
  if($("calState")) $("calState").value = loc.state || "";
  if($("calCity")) $("calCity").value = loc.city || "";
  if($("calSoundToggle")) $("calSoundToggle").checked = !!prefs.sound;
  if($("calVoiceToggle")) $("calVoiceToggle").checked = !!prefs.voice;
  renderCustomHolidayRows();
}

/* ---------- INICIALIZAÇÃO ---------- */
function initCalendar(){
  const now = new Date();
  viewYear = now.getFullYear(); viewMonth = now.getMonth();
  selectedKey = dateKey(now);
  const ms = $("calMonthSel"), ys = $("calYearSel");
  if(ms){
    ms.innerHTML = MONTHS.map((mo,i)=> '<option value="'+i+'">'+mo+'</option>').join("");
    ms.value = viewMonth;
    ms.onchange = ()=> goToMonth(+ms.value);
  }
  if(ys){
    ys.innerHTML = "";
    for(let y=1900;y<=2200;y++) ys.appendChild(new Option(y, y));
    ys.value = viewYear;
    ys.onchange = ()=> goToYear(+ys.value);
  }
  const wire = (id, fn)=>{ const el=$(id); if(el) el.onclick = fn; };
  wire("calPrevYear", ()=>{ viewYear--; renderAll(); });
  wire("calNextYear", ()=>{ viewYear++; renderAll(); });
  wire("calPrevMonth", ()=> goToMonth(viewMonth-1));
  wire("calNextMonth", ()=> goToMonth(viewMonth+1));
  wire("calTodayBtn", ()=>{ viewYear=now.getFullYear(); viewMonth=now.getMonth(); selectedKey=dateKey(new Date()); renderAll(); });
  wire("addCustomHolidayRow", ()=>{
    const list = loadCustom();
    list.push({ id:"ch"+Date.now(), date: dateKey(new Date()), name:"", type:"municipal" });
    saveCustom(list); renderCustomHolidayRows();
  });
  wire("saveCalSettingsBtn", ()=>{
    savePrefs({
      user: ($("calUserName").value.trim() || "Isaque"),
      sound: $("calSoundToggle").checked,
      voice: $("calVoiceToggle").checked,
      auto: true
    });
    saveLoc({ state: $("calState").value.trim().toUpperCase(), city: $("calCity").value.trim() });
    renderAll();
    speak("Configurações do calendário salvas, " + userName() + ".");
  });
  const gear = document.getElementById("gearBtn");
  if(gear) gear.addEventListener("click", ()=> setTimeout(renderCalendarSettings, 0));
  renderAll();
  setInterval(()=> computeNext(), 10000);
  setInterval(()=>{
    const cd = $("calCountdown");
    if(cd && curNext) cd.innerHTML = '<div class="count-big">FALTAM '+countdownText(curNext.when)+'</div><div class="dim">até '+escapeHtml(curNext.ev.title)+'</div>';
  }, 1000);
  setInterval(checkReminders, 15000);
}

/* ---------- ENVELOPE (camada mais externa) ---------- */
const _calBase = typeof tryLocalCommand === "function" ? tryLocalCommand : null;
tryLocalCommand = async function(text){
  try{ if(await handleCalendar(text)) return true; }catch(e){ console.error("[calendar]", e); }
  return _calBase ? _calBase(text) : false;
};

window._calHandle = handleCalendar;
initCalendar();
})();
