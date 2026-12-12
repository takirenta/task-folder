"use strict";
/* 何も書き換える前に、開いた直後のHTMLを型紙として取る。保存はこれにJSONだけを差し替える。 */
const PRISTINE = "<!doctype html>\n" + document.documentElement.outerHTML + "\n";
const $ = id => document.getElementById(id);
const clone = x => JSON.parse(JSON.stringify(x));
const STATUSES = ["未着手","対応中","返事待ち","完了"];
const BOSS_FILE = "上司.html";
const TEMPLATE_FILE = "係員用ひな形.html";
const OWN_FILE = (()=>{ const n=location.pathname.split("/").filter(Boolean).pop()||"";
  try{ return decodeURIComponent(n); }catch(e){ return n; } })();
function fileStem(name){ return String(name||"").replace(/\.html?$/i,""); }
const ICONS = {
  inbox:'<path d="M3 13.5h4.8l1.7 2.6h4l1.7-2.6H21"/><path d="M5.6 5.5h12.8a1.6 1.6 0 0 1 1.5 1.2l1.4 6.8v3.7a2 2 0 0 1-2 2H4.7a2 2 0 0 1-2-2v-3.7l1.4-6.8a1.6 1.6 0 0 1 1.5-1.2z"/>',
  today:'<rect x="4" y="6" width="16" height="14" rx="2.5"/><path d="M4 10.5h16M8 4v4M16 4v4"/><circle cx="12" cy="15.4" r="1.7" fill="currentColor" stroke="none"/>',
  week:'<rect x="4" y="6" width="16" height="14" rx="2.5"/><path d="M4 10.5h16M8 4v4M16 4v4"/><g fill="currentColor" stroke="none"><circle cx="8.4" cy="14" r="1.15"/><circle cx="12" cy="14" r="1.15"/><circle cx="15.6" cy="14" r="1.15"/><circle cx="8.4" cy="17.4" r="1.15"/><circle cx="12" cy="17.4" r="1.15"/></g>',
  alert:'<path d="M5.5 21V4"/><path d="M5.5 5h11.5l-2.6 3.5 2.6 3.5H5.5"/>',
  all:'<path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20"/><g fill="currentColor" stroke="none"><circle cx="5" cy="6.5" r="1.35"/><circle cx="5" cy="12" r="1.35"/><circle cx="5" cy="17.5" r="1.35"/></g>',
  done:'<path d="M4.5 12.5l5 5L19.5 6.5"/>',
  empty:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.5l2.5 2.5 4.5-5.5"/>',
  share:'<path d="M12 15V4.2M8.2 7.6L12 3.8l3.8 3.8"/><path d="M5 12.5V19a1.8 1.8 0 0 0 1.8 1.8h10.4A1.8 1.8 0 0 0 19 19v-6.5"/>',
  import:'<path d="M12 4v10.8M8.2 11L12 14.8l3.8-3.8"/><path d="M5 15.5V19a1.8 1.8 0 0 0 1.8 1.8h10.4A1.8 1.8 0 0 0 19 19v-3.5"/>',
  print:'<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 13.5h10V20H7z"/>',
  appearance:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>'
};
function svgIcon(name,size){
  const s=document.createElement("span");
  s.innerHTML='<svg class="icn" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+"</svg>";
  return s.firstChild;
}
function storeGet(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
function storeSet(k,v){ try { localStorage.setItem(k,v); } catch(e){} }
let themeMode = storeGet("task-folder-theme") || "auto";
function applyTheme(){
  if(themeMode==="auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme",themeMode);
  const b=$("theme-btn");
  b.textContent="外観："+({auto:"自動",light:"ライト",dark:"ダーク"})[themeMode];
  b.prepend(svgIcon("appearance",17));
}
applyTheme();

/* ---------- データ。台帳だけを持つ ---------- */
function cleanTags(list){
  const out=[], seen=new Set();
  for(const raw of (Array.isArray(list)?list:[])){
    const t=String(raw==null?"":raw).trim().replace(/^#+/,"").trim();
    if(!t||seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase()); out.push(t);
  }
  return out;
}
function parseData(html,filename){
  const m=String(html).match(/<script[^>]*id="app-data"[^>]*>([\s\S]*?)<\/script>/i);
  if(!m) throw new Error("台帳のデータが見つかりません");
  const d=JSON.parse(m[1]);
  if(!d || typeof d!=="object" || !Array.isArray(d.tasks) || !Array.isArray(d.requests))
    throw new Error("データの形が違います");
  /* 旧4ファイル版には kind がない。boss / staff1〜3 から読み取る。 */
  d.kind = (d.kind==="boss"||d.kind==="staff") ? d.kind
    : d.id==="boss" ? "boss" : /^staff\d+$/.test(String(d.id||"")) ? "staff" : "";
  if(!d.kind) throw new Error("データの形が違います");
  if(d.kind==="boss"){ d.id="boss"; d.initialized=true; }
  else{
    d.id=String(d.id||"");
    d.initialized = d.initialized!==false && !!d.id;
    /* ひな形のコピーは、初回接続まではファイル名が身元。接続時にそのIDを中へ固定する。 */
    if(!d.id && filename) d.id="file:"+filename;
    if(!d.initialized && filename) d.name=fileStem(filename);
  }
  if(!d.id) throw new Error("データの形が違います");
  d.name=String(d.name||(d.kind==="boss"?"上司":"係員"));
  d.accepted = Array.isArray(d.accepted) ? d.accepted : [];
  d.tasks.forEach(t=>{ t.tags=cleanTags(t.tags); });
  return d;
}
function serialize(template,d){
  const json=JSON.stringify(d).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
  let done=false;
  const out=String(template).replace(/(<script[^>]*id="app-data"[^>]*>)[\s\S]*?(<\/script>)/i,(m,a,b)=>{done=true;return a+json+b;});
  if(!done) throw new Error("保存先の型紙が壊れています");
  return out;
}
let data = parseData(PRISTINE,OWN_FILE);
const ME = data.id, IS_BOSS = data.kind==="boss";
let baseRevision = data.revision;
let peers = {};                 /* id -> {data, file, error}。読めなかった回は前回読めた中身を残す */
let staffIds = [];              /* 上司が専用フォルダから見つけた係員。人数は固定しない */
let discoveryProblems = [];
const peerCache = new Map();    /* ファイル名 -> {sig, result}。大きさと更新時刻が同じなら中身を読み直さない */
const knownStaffByFile = new Map();
let dir = null, storedDir = null, connected = false;
let dirty=false, saving=false, saveAgain=false, saveTimer=null, conflict=null;
let lastSavedAt="", lastResult="まだつないでいません", bannerMsg="";
let view = IS_BOSS ? "alert" : "today", scope="all", selected="", query="", visible=[];
let tagFilter=[], tagMode="all";
let lastImport=null;
const lingeringDone=new Map();   /* 完了済みだが、今の一覧に10秒だけ残す表示状態 */
const VIEWS = IS_BOSS
  ? [["inbox","未確認の依頼","inbox"],["alert","要確認","alert"],["today","今日","today"],["week","今週","week"],["all","すべて","all"],["done","完了","done"]]
  : [["inbox","受信箱","inbox"],["today","今日","today"],["week","今週","week"],["alert","要確認","alert"],["all","すべて","all"],["done","完了","done"]];

function uid(){ return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10)); }
function nowIso(){ return new Date().toISOString(); }
function el(tag,cls,text){ const n=document.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n; }
function btn(text,cls,fn){ const b=el("button",cls||"btn",text); b.type="button"; b.addEventListener("click",fn); return b; }
function pad(n){ return String(n).padStart(2,"0"); }
function dateStr(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function todayStr(){ return dateStr(new Date()); }
function addDays(s,n){ const d=new Date(s+"T12:00:00"); d.setDate(d.getDate()+n); return dateStr(d); }
function daysBetween(a,b){ return Math.round((new Date(b+"T12:00:00")-new Date(a+"T12:00:00"))/86400000); }
function fmtDate(s){ if(!s)return "期限なし"; const p=s.split("-"); return Number(p[1])+"/"+Number(p[2]); }
function fmtTime(iso){ if(!iso)return "—"; const d=new Date(iso); if(isNaN(d))return iso;
  return d.getFullYear()+"/"+pad(d.getMonth()+1)+"/"+pad(d.getDate())+" "+pad(d.getHours())+":"+pad(d.getMinutes()); }
function dateOfIso(iso){ const d=new Date(iso); return isNaN(d)?todayStr():dateStr(d); }
function fileOf(id){
  if(id===ME) return OWN_FILE;
  if(id==="boss") return BOSS_FILE;
  const p=peers[id]; if(p&&p.file) return p.file;
  if(String(id||"").startsWith("file:")) return String(id).slice(5);
  return {staff1:"係員1.html",staff2:"係員2.html",staff3:"係員3.html"}[id] || String(id||"");
}
function nameOf(id){
  if(id===ME) return data.name;
  const p=peers[id];
  return (p&&p.data&&p.data.name) || (id==="boss"?"上司":fileStem(fileOf(id))) || "—";
}
function avatar(id){
  const name=nameOf(id), num=name.match(/^係員(\d+)$/);
  let h=0; for(const ch of String(id)) h=(h*31+ch.codePointAt(0))>>>0;
  const a=el("span","avatar "+(id==="boss"?"p-boss":"p-c"+(h%8)),num?num[1]:([...name][0]||"?"));
  a.title=name; return a;
}

/* ---------- 中身の集め方。書くのは自分のファイルだけ ---------- */
function myTasks(){ return data.tasks.map(t=>({kind:"task",owner:ME,t})); }
function staffTasks(){
  const out=[];
  for(const id of staffIds){ const p=peers[id]; if(p&&p.data) for(const t of p.data.tasks) out.push({kind:"task",owner:id,t}); }
  return out;
}
function scopedTasks(){
  const list = IS_BOSS ? staffTasks() : myTasks();
  return IS_BOSS && scope!=="all" ? list.filter(x=>x.owner===scope) : list;
}
function pendingRequests(){
  if(IS_BOSS){
    return data.requests.filter(r=>{
      if(scope!=="all" && r.assignee!==scope) return false;
      const p=peers[r.assignee];
      return !(p&&p.data&&p.data.accepted.includes(r.id));   /* 受け取り済みは二重に出さない */
    }).map(r=>({kind:"req",owner:"boss",t:r}));
  }
  const p=peers.boss;
  if(!p||!p.data) return [];
  return p.data.requests.filter(r=>r.assignee===ME && !data.accepted.includes(r.id))
                        .map(r=>({kind:"req",owner:"boss",t:r}));
}
function reasons(t){
  if(t.status==="完了") return [];
  const today=todayStr(), out=[];
  if(t.due && t.due<today) out.push("期限を"+daysBetween(t.due,today)+"日超過");
  if(t.status==="返事待ち"){
    const d=daysBetween(dateOfIso(t.statusChangedAt||t.updatedAt||t.createdAt),today);
    if(d>=5) out.push("返事待ち "+d+"日");
  }
  if(!t.due){
    const d=daysBetween(dateOfIso(t.createdAt),today);
    if(d>=7) out.push("期限なしで"+d+"日");
  }
  const stale=daysBetween(dateOfIso(t.updatedAt||t.createdAt),today);
  if(stale>=7) out.push(stale+"日未更新");
  if(!String(t.nextAction||"").trim()) out.push("次の一手が空欄");
  return out;
}
function inView(t,v){
  const today=todayStr();
  if(v==="done") return t.status==="完了";
  if(t.status==="完了") return false;
  if(v==="all") return true;
  if(v==="alert") return reasons(t).length>0;
  if(v==="today") return !!t.due && t.due<=today;
  if(v==="week") return !!t.due && t.due<=addDays(today,6);
  return true;
}
function tagsOf(x){ return x.kind==="req" ? cleanTags([x.t.tag]) : (x.t.tags||[]); }
function matches(x){
  if(!query) return true;
  const t=x.t;
  const hay=[t.title,...tagsOf(x),...tagsOf(x).map(s=>"#"+s),t.nextAction,t.status,nameOf(x.owner),
             x.kind==="req"?nameOf(t.assignee):""].join("\n").toLowerCase();
  return hay.includes(query.toLowerCase());
}
function sortItems(list){
  return list.slice().sort((a,b)=>
    String(a.t.due||"9999-12-31").localeCompare(String(b.t.due||"9999-12-31")) ||
    String(a.t.createdAt).localeCompare(String(b.t.createdAt)));
}
function commit(keepDetail){
  dirty=true;
  lastResult = connected ? "変更あり。自動保存を待っています" : "変更あり。つなぐと保存されます";
  render(keepDetail); scheduleSave();
}
function scheduleSave(){ clearTimeout(saveTimer); if(connected&&dirty&&!conflict) saveTimer=setTimeout(saveNow,500); }

/* 完了した行は、表示や絞り込みを変えない間だけ現在の一覧に残す。
   データと件数は待たずに完了として扱う。 */
function listContext(){ return JSON.stringify([view,scope,query,tagFilter,tagMode]); }
function clearLingeringDone(id){
  const e=lingeringDone.get(id); if(!e) return;
  clearTimeout(e.timer); clearTimeout(e.fadeTimer); lingeringDone.delete(id);
}
function syncLingeringDone(){
  const context=listContext();
  for(const [id,e] of lingeringDone) if(e.context!==context) clearLingeringDone(id);
}
function holdDone(t,previousStatus){
  clearLingeringDone(t.id);
  if(view==="done"||view==="inbox") return;
  const entry={context:listContext(),previousStatus,leaving:false,timer:null,fadeTimer:null};
  lingeringDone.set(t.id,entry);
  entry.timer=setTimeout(()=>{
    if(lingeringDone.get(t.id)!==entry) return;
    entry.leaving=true;
    const row=document.querySelector('.row[data-key="'+CSS.escape("task:"+ME+":"+t.id)+'"]');
    if(row) row.classList.add("leaving");
    entry.fadeTimer=setTimeout(()=>{
      if(lingeringDone.get(t.id)!==entry) return;
      lingeringDone.delete(t.id); render();
    },240);
  },10000);
}

/* ---------- タグ。台帳の索引 ---------- */
function tagClass(name){ let h=0; for(const c of String(name||"")) h=(h*31+c.charCodeAt(0))>>>0; return "c"+(h%5); }
function allTags(){
  const m=new Map();
  for(const x of scopedTasks()) if(x.t.status!=="完了")
    for(const n of (x.t.tags||[])) m.set(n,(m.get(n)||0)+1);
  return [...m.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"ja"));
}
function hasTag(x,name){ return tagsOf(x).some(s=>s.toLowerCase()===String(name).toLowerCase()); }
function tagPicked(name){ return tagFilter.some(s=>s.toLowerCase()===String(name).toLowerCase()); }
function toggleTagFilter(name){
  tagFilter = tagPicked(name) ? tagFilter.filter(s=>s.toLowerCase()!==String(name).toLowerCase()) : tagFilter.concat(name);
  if(!tagFilter.length) tagMode="all";
  view="all";   /* 表示とタグは排他。タグでは期限や要確認の条件を重ねない */
  render();
}
function clearTagFilter(){ tagFilter=[]; tagMode="all"; view="all"; }
function matchesTagFilter(x){
  if(!tagFilter.length) return true;
  return tagMode==="any" ? tagFilter.some(n=>hasTag(x,n)) : tagFilter.every(n=>hasTag(x,n));
}
function pruneTagFilter(tags){
  const alive=new Map(tags.map(([n])=>[n.toLowerCase(),n]));
  /* 完了で件数が0になったタグでも、行が残る10秒間は絞り込みを崩さない */
  for(const id of lingeringDone.keys()){
    const t=data.tasks.find(s=>s.id===id);
    for(const n of (t&&t.tags||[])) if(!alive.has(n.toLowerCase())) alive.set(n.toLowerCase(),n);
  }
  tagFilter=tagFilter.map(n=>alive.get(n.toLowerCase())).filter(Boolean);
  if(!tagFilter.length) tagMode="all";
}
function tagChip(name){
  const on=tagPicked(name);
  const b=el("button","tag "+tagClass(name)+(on?" picked":""),"#"+name); b.type="button";
  b.setAttribute("aria-pressed",String(on));
  b.title=on?"タグ「"+name+"」を絞り込みから外す":"タグ「"+name+"」で絞る";
  b.addEventListener("click",e=>{ e.stopPropagation(); toggleTagFilter(name); });
  return b;
}
function tagEditor(initial,onChange){
  let tags=cleanTags(initial), active=-1, composing=false, menu=null;
  const wrap=el("div","tagedit"), box=el("div","tagbox"), input=document.createElement("input");
  input.type="text"; input.placeholder="タグを打って Enter"; input.autocomplete="off";
  input.setAttribute("aria-label","タグ"); input.className="tag-input";
  wrap.append(box);
  function closeMenu(){ if(menu){menu.remove();menu=null;} active=-1; }
  function candidates(){
    const q=input.value.trim().replace(/^#+/,"").toLowerCase();
    return allTags().filter(([n])=>!tags.some(t=>t.toLowerCase()===n.toLowerCase()) && (!q||n.toLowerCase().includes(q))).slice(0,8);
  }
  function showMenu(){
    closeMenu();
    const cs=candidates(); if(!cs.length) return;
    menu=el("div","suggest");
    for(const [name,n] of cs){
      const b=el("button"); b.type="button"; b.dataset.tag=name;
      b.append(el("span","hash "+tagClass(name),"#"),el("span","tagname",name),el("span","n",String(n)));
      b.addEventListener("mousedown",e=>{ e.preventDefault(); add([name]); });
      menu.append(b);
    }
    wrap.append(menu);
  }
  function paint(){
    box.textContent="";
    for(const name of tags){
      const c=el("span","chip "+tagClass(name));
      c.append(document.createTextNode("#"+name));
      const x=el("button","","×"); x.type="button"; x.title="タグを外す";
      x.addEventListener("click",()=>{ tags=tags.filter(t=>t!==name); changed(); input.focus(); });
      c.append(x); box.append(c);
    }
    box.append(input);
  }
  function changed(){ paint(); if(onChange) onChange(tags.slice()); }
  function add(list,refocus){
    const next=cleanTags(tags.concat(list));
    input.value=""; closeMenu();
    if(JSON.stringify(next)!==JSON.stringify(tags)){ tags=next; changed(); } else paint();
    if(refocus!==false){ input.focus(); closeMenu(); }   /* 確定直後に候補でボタンを覆わない */
  }
  function commitInput(refocus){
    const parts=input.value.split(/[,，、]/);
    if(parts.some(s=>s.trim())) add(parts,refocus); else input.value="";
  }
  input.addEventListener("compositionstart",()=>{composing=true;});
  input.addEventListener("compositionend",()=>{composing=false;showMenu();});
  input.addEventListener("keydown",e=>{
    if(composing||e.isComposing||e.keyCode===229) return;
    if(e.key==="Enter"){ e.preventDefault();
      if(menu&&active>=0&&menu.children[active]) add([menu.children[active].dataset.tag]); else commitInput(); }
    else if(e.key===","||e.key==="，"||e.key==="、"){ e.preventDefault(); commitInput(); }
    else if(e.key==="ArrowDown"||e.key==="ArrowUp"){
      if(!menu) showMenu();
      if(menu){ e.preventDefault();
        active=Math.max(0,Math.min(menu.children.length-1,active+(e.key==="ArrowDown"?1:-1)));
        [...menu.children].forEach((c,i)=>c.classList.toggle("on",i===active)); }
    }
    else if(e.key==="Escape"&&menu){ e.stopPropagation(); closeMenu(); }
    else if(e.key==="Backspace"&&!input.value&&tags.length){ tags=tags.slice(0,-1); changed(); input.focus(); }
  });
  input.addEventListener("input",()=>{
    if(composing) return;
    if(/[,，、]/.test(input.value)){ const p=input.value.split(/[,，、]/), rest=p.pop(); add(p); input.value=rest; }
    showMenu();
  });
  input.addEventListener("focus",showMenu);
  input.addEventListener("blur",()=>{ closeMenu(); commitInput(false); });
  box.addEventListener("click",e=>{ if(e.target===box) input.focus(); });
  paint();
  return {node:wrap,input,getTags:()=>cleanTags(tags.concat(input.value.split(/[,，、]/)))};
}

/* ---------- 描画 ---------- */
function render(keepDetail){
  syncLingeringDone(); pruneTagFilter(allTags());
  renderSide(); renderNav(); renderTags(); renderHead(); renderList(); renderFoot();
  if(!keepDetail) renderDetail();
}
function renderSide(){
  const box=$("who-box"); box.textContent="";
  box.append(el("small","",OWN_FILE+"　書くのはこのファイルだけ"));
  const row=el("div","peoplerow");
  row.append(avatar(ME));
  const nm=el("b","whoname",data.name); row.append(nm);
  row.append(btn("名前","namebtn",openName));
  box.append(row);
  const sb=$("scope-box"); sb.textContent="";
  if(!IS_BOSS) return;
  sb.append(el("small","","見る範囲"));
  const sc=document.createElement("select"); sc.id="scope-select"; sc.setAttribute("aria-label","見る範囲");
  for(const [v,label] of [["all","全員"],...staffIds.map(id=>[id,nameOf(id)])]){
    const o=el("option","",label); o.value=v; o.selected=v===scope; sc.append(o);
  }
  sc.addEventListener("change",()=>{ scope=sc.value; render(); });
  sb.append(sc);
}
function openName(){
  modal(m=>{
    m.append(el("h2","","名前を変える"));
    m.append(el("p","","このファイルの表示名です。"+(IS_BOSS?"係員の画面にも":"上司の画面にも")+"この名前で出ます。"));
    const i=document.createElement("input"); i.value=data.name; i.maxLength=12; i.id="name-input";
    m.append(field("表示名",i));
    const a=el("div","actions");
    a.append(btn("やめる","btn",closeModal),btn("保存する","btn primary",()=>{
      const v=i.value.trim(); closeModal();
      if(v&&v!==data.name){ data.name=v; commit(); } else render();
    }));
    m.append(a); i.focus();
  });
}
function renderNav(){
  const nav=$("nav"); nav.textContent="";
  for(const [v,label,ic] of VIEWS){
    const b=el("button","item"+(!tagFilter.length&&v===view?" on":"")); b.type="button"; b.dataset.view=v;
    const disc=el("span","disc "+(v==="inbox"?"inbox":v)); disc.append(svgIcon(ic,16));
    b.append(disc,document.createTextNode(label));
    const n = v==="inbox" ? pendingRequests().length : scopedTasks().filter(x=>inView(x.t,v)).length;
    b.append(el("span","n"+((v==="alert"||v==="inbox")&&n?" alert":""),String(n)));
    b.addEventListener("click",()=>{ tagFilter=[]; tagMode="all"; view=v; render(); });
    nav.append(b);
  }
}
function renderTags(){
  const box=$("tag-section"); box.textContent="";
  const tags=allTags(); pruneTagFilter(tags);
  if(!tags.length) return;
  box.append(el("div","navlabel","タグ"));
  const nav=el("nav"); nav.id="tag-nav";
  for(const [name,n] of tags){
    const b=el("button","item"+(tagPicked(name)?" on":"")); b.type="button"; b.dataset.tag=name;
    b.setAttribute("aria-pressed",String(tagPicked(name)));
    b.append(el("span","hash "+tagClass(name),"#"),el("span","tagname",name),el("span","n",String(n)));
    b.addEventListener("click",()=>toggleTagFilter(name));
    nav.append(b);
  }
  box.append(nav);
}
function peerProblems(){
  return [...new Set([...discoveryProblems,
    ...Object.values(peers).filter(p=>p&&p.error).map(p=>p.file+"："+p.error)])];
}
function renderHead(){
  const label=tagFilter.length
    ? "#"+tagFilter[0]+(tagFilter.length>1?" ほか"+(tagFilter.length-1)+"タグ":"")
    : (VIEWS.find(v=>v[0]===view)||[])[1]||"";
  const h=$("view-title"); h.textContent=label; h.className=tagFilter.length?"v-all":"v-"+view;
  const d=new Date();
  $("today-label").textContent=(d.getMonth()+1)+"月"+d.getDate()+"日（"+"日月火水木金土"[d.getDay()]+"）";
  const rest=scopedTasks().filter(x=>x.t.status!=="完了");
  const late=rest.filter(x=>x.t.due&&x.t.due<todayStr()).length;
  $("summary").textContent="残り "+rest.length+" 件 ／ 期限切れ "+late+" 件 ／ 未確認 "+pendingRequests().length+" 件";
  const bn=$("banner"); bn.textContent="";
  const msgs=[];
  if(bannerMsg) msgs.push(bannerMsg);
  if(!connected) msgs.push("まだつないでいません。"+(IS_BOSS?"係員のファイルは、つなぐと読めます。":"自分のタスクは見えています。保存と上司の依頼は、つなぐと使えます。"));
  if(connected&&IS_BOSS&&!staffIds.length)
    msgs.push("係員ファイルが見つかりません。係員用ひな形を人数分コピーし、名前を変えてこのフォルダに置いてください。");
  msgs.push(...peerProblems());
  for(const s of msgs){ const b=el("div","banner",s); bn.append(b); }
  if(lastImport){
    const b=el("div","banner imported");
    b.append(el("span","",lastImport.count+"件を取り込みました。"));
    const u=btn("まとめて取り消す","btn",undoLastImport); u.id="import-undo";
    const x=btn("×","banner-close",()=>{ lastImport=null; render(); });
    x.setAttribute("aria-label","閉じる");
    b.append(u,x); bn.append(b);
  }
  const f=$("filter"); f.textContent="";
  if(tagFilter.length){
    const bar=el("div","filterbar"); bar.append(el("span","","絞り込み中"));
    for(const n of tagFilter){
      const c=el("span","chip "+tagClass(n)); c.append(document.createTextNode("#"+n));
      const x=el("button","","×"); x.type="button"; x.title="外す";
      x.addEventListener("click",()=>toggleTagFilter(n)); c.append(x); bar.append(c);
    }
    if(tagFilter.length>1){
      const seg=el("div","modeseg");
      for(const [v,l] of [["all","すべて持つ"],["any","どれか持つ"]]){
        const b=btn(l,tagMode===v?"on":"",()=>{ tagMode=v; render(); }); b.className=tagMode===v?"on":""; seg.append(b);
      }
      bar.append(seg);
    }
    bar.append(btn("全部解除","btn",()=>{ clearTagFilter(); render(); }));
    f.append(bar);
  }
  const cards=$("cards"); cards.textContent="";
  if(view==="alert"&&!tagFilter.length){
    const today=todayStr();
    const c=el("div","cards");
    const defs=[["期限切れ",rest.filter(x=>x.t.due&&x.t.due<today).length,true],
                ["今週が期限",rest.filter(x=>inView(x.t,"week")).length,false],
                ["返事待ち",rest.filter(x=>x.t.status==="返事待ち").length,false],
                ["7日以上未更新",rest.filter(x=>daysBetween(dateOfIso(x.t.updatedAt||x.t.createdAt),today)>=7).length,false]];
    for(const [l,n,al] of defs){ const k=el("div","card"+(al&&n?" alert":"")); k.append(el("span","",l),el("b","",String(n))); c.append(k); }
    cards.append(c);
    if(IS_BOSS&&staffIds.length){
      const bd=el("div","breakdown");
      for(const id of staffIds){
        const mine=staffTasks().filter(x=>x.owner===id);
        const al=mine.filter(x=>inView(x.t,"alert")).length;
        const b=el("button","personstat"); b.type="button"; b.dataset.person=id;
        b.append(avatar(id),document.createTextNode(nameOf(id)+" "),el("span","","要確認 "),
                 el("b",al?"":"zero",String(al)),el("span",""," 残り"+mine.filter(x=>x.t.status!=="完了").length));
        b.addEventListener("click",()=>{ scope = scope===id?"all":id; render(); });
        bd.append(b);
      }
      cards.append(bd);
    }
  }
}
function currentItems(){
  syncLingeringDone();
  const base = tagFilter.length ? scopedTasks().filter(x=>x.t.status!=="完了")
    : view==="inbox" ? pendingRequests() : scopedTasks().filter(x=>inView(x.t,view));
  const list = base.filter(x=>matches(x)&&matchesTagFilter(x));
  const seen=new Set(list.map(keyOf));
  for(const id of lingeringDone.keys()){
    const t=data.tasks.find(s=>s.id===id);
    if(!t||t.status!=="完了"){ clearLingeringDone(id); continue; }
    const x={kind:"task",owner:ME,t};
    if(!seen.has(keyOf(x))) list.push(x);
  }
  /* 並びは期限と記録順のままなので、完了しても行は跳ねない */
  return sortItems(list);
}
function keyOf(x){ return x.kind+":"+x.owner+":"+x.t.id; }
function renderList(){
  const box=$("list"); box.textContent="";
  visible=currentItems();
  if(!visible.some(x=>keyOf(x)===selected)) selected = visible.length?keyOf(visible[0]):"";
  if(!visible.length){
    const e=el("div","empty");
    const disc=el("div","disc"); disc.append(svgIcon("empty",30)); e.append(disc);
    e.append(el("div","", tagFilter.length ? "選んだタグに合うものはありません。"
      : view==="inbox" ? (IS_BOSS?"未確認の依頼はありません。":"受信箱は空です。")
      : view==="alert" ? "要確認はありません。" : "ここには何もありません。"));
    if(tagFilter.length) e.append(btn("絞り込みを解除","btn",()=>{clearTagFilter();render();}));
    box.append(e); return;
  }
  for(const x of visible) box.append(rowNode(x));
}
function rowNode(x){
  const t=x.t, lingering=x.kind==="task" ? lingeringDone.get(t.id) : null;
  const row=el("div","row"+(keyOf(x)===selected?" sel":"")+(t.status==="完了"?" done-row":"")
    +(lingering?" lingering-done":"")+(lingering&&lingering.leaving?" leaving":""));
  row.dataset.key=keyOf(x); row.dataset.id=t.id;
  row.addEventListener("click",()=>{ selected=keyOf(x); render(); });
  if(x.kind==="task" && !IS_BOSS){
    const c=el("button","check"+(t.status==="完了"?" done":""),t.status==="完了"?"✓":""); c.type="button";
    c.title=t.status==="完了"?"未完了に戻す":"完了にする";
    c.addEventListener("click",e=>{ e.stopPropagation(); selected=keyOf(x); toggleDone(t); });
    row.append(c);
  } else if(x.kind==="req") row.append(avatar(IS_BOSS?t.assignee:"boss"));
  else if(IS_BOSS) row.append(avatar(x.owner));
  const main=el("div","rowmain");
  main.append(el("div","ttl",t.title));
  const sub=el("div","sub");
  if(x.kind==="req"){
    sub.append(el("span","reason","未確認　"),
      document.createTextNode(IS_BOSS ? "担当 "+nameOf(t.assignee)+"　"+fmtTime(t.createdAt)+" に記録"
                                      : nameOf("boss")+"から　"+fmtTime(t.createdAt)));
  } else {
    const rs=reasons(t);
    if(rs.length && view!=="done") sub.append(el("span","reason",rs.join(" ／ ")+"　"));
    const bits=[];
    if(t.nextAction) bits.push("次："+t.nextAction);
    bits.push(t.status);
    if(IS_BOSS) bits.push("担当 "+nameOf(x.owner));
    sub.append(document.createTextNode(bits.join("　")));
  }
  main.append(sub); row.append(main);
  const tags=tagsOf(x);
  if(tags.length){ const tw=el("div","rowtags"); tags.slice(0,3).forEach(n=>tw.append(tagChip(n)));
    if(tags.length>3) tw.append(el("span","tagmore","+"+(tags.length-3))); row.append(tw); }
  const due=el("div","due"+(t.due&&t.due<todayStr()&&t.status!=="完了"?" late":""));
  due.append(el("b","",x.kind==="req"&&t.due?"希望 "+fmtDate(t.due):fmtDate(t.due)));
  due.append(el("span","",x.kind==="req"?"未確認":t.status));
  row.append(due);
  return row;
}
function setTaskStatus(t,status){
  if(t.status===status){ if(status!=="完了") clearLingeringDone(t.id); return; }
  const previous=t.status;
  t.status=status; t.statusChangedAt=nowIso(); t.updatedAt=nowIso();
  if(status==="完了") holdDone(t,previous); else clearLingeringDone(t.id);
  commit();
}
function toggleDone(t){
  const lingering=lingeringDone.get(t.id);
  setTaskStatus(t,t.status==="完了" ? (lingering&&lingering.previousStatus)||"未着手" : "完了");
}
function field(label,node){ const f=el("div","field"); f.append(el("label","",label),node); return f; }
function textInput(value,id,type){ const i=document.createElement("input"); if(type)i.type=type; i.value=value||""; if(id)i.id=id; return i; }
function renderDetail(){
  const box=$("detail"); box.textContent="";
  const x=visible.find(v=>keyOf(v)===selected);
  if(!x){ const n=el("div","none"); const d=el("div","disc"); d.append(svgIcon("empty",26));
    n.append(d,el("div","","左の一覧から選んでください。")); box.append(n); return; }
  if(x.kind==="req") return IS_BOSS ? detailRequestBoss(box,x) : detailRequestStaff(box,x);
  return IS_BOSS ? detailTaskReadOnly(box,x) : detailTaskMine(box,x);
}
function detailTaskMine(box,x){
  const t=x.t;
  const crumb=el("div","crumb");
  (t.tags||[]).forEach(n=>crumb.append(tagChip(n)));
  crumb.append(el("span","meta",fmtTime(t.createdAt)+" に記録"));
  box.append(crumb);
  const title=textInput(t.title,"d-title");
  title.addEventListener("change",()=>{ const v=title.value.trim(); if(v){t.title=v;t.updatedAt=nowIso();commit(true);} else title.value=t.title; });
  box.append(field("件名",title));
  const rs=reasons(t);
  if(rs.length) box.append(el("div","reasons","要確認："+rs.join(" ／ ")));
  const g=el("div","grid2");
  const due=textInput(t.due,"d-due","date");
  due.addEventListener("change",()=>{ t.due=due.value; t.updatedAt=nowIso(); commit(true); });
  const st=document.createElement("select"); st.id="d-status";
  for(const s of STATUSES){ const o=el("option","",s); o.value=s; o.selected=s===t.status; st.append(o); }
  st.addEventListener("change",()=>setTaskStatus(t,st.value));
  g.append(field("期限",due),field("状態",st)); box.append(g);
  const next=textInput(t.nextAction,"d-next");
  next.addEventListener("change",()=>{ t.nextAction=next.value.trim(); t.updatedAt=nowIso(); commit(true); });
  box.append(field("次の一手",next));
  const te=tagEditor(t.tags,tags=>{ t.tags=tags; t.updatedAt=nowIso(); dirty=true; renderTags(); renderList(); renderFoot(); scheduleSave(); });
  box.append(field("タグ",te.node));
  const a=el("div","actions");
  a.append(btn(t.status==="完了"?"未完了に戻す":"完了にする","btn primary",()=>toggleDone(t)));
  a.append(btn("削除","btn danger",()=>{
    if(!confirm("「"+t.title+"」を削除しますか？")) return;
    clearLingeringDone(t.id);
    data.tasks=data.tasks.filter(s=>s.id!==t.id); selected=""; commit();
  }));
  box.append(a);
  box.append(el("div","note","更新 "+fmtTime(t.updatedAt)+"　相談や連絡は、メールや口頭で。"));
}
function detailTaskReadOnly(box,x){
  const t=x.t;
  const crumb=el("div","crumb");
  (t.tags||[]).forEach(n=>crumb.append(tagChip(n)));
  crumb.append(el("span","meta",fileOf(x.owner)));
  box.append(crumb, el("h2","",t.title));
  const pills=el("div");
  pills.append(el("span","pill",t.status),el("span","pill","担当："+nameOf(x.owner)));
  box.append(pills);
  const rs=reasons(t);
  if(rs.length) box.append(el("div","reasons","要確認："+rs.join(" ／ ")));
  for(const [l,v] of [["期限",t.due||"期限なし"],["次の一手",t.nextAction||"（空欄）"],
                      ["記録",fmtTime(t.createdAt)],["更新",fmtTime(t.updatedAt)]])
    box.append(field(l,el("div","ro",v)));
  box.append(el("div","note","この台帳は担当者のものです。滞っていたら、声をかけてください。"));
}
function detailRequestStaff(box,x){
  const r=x.t;
  box.append(el("div","crumb",nameOf("boss")+"からの依頼 ・ 未確認"), el("h2","",r.title));
  if(r.due) box.append(el("div","note","希望期限 "+r.due));
  const due=textInput(r.due,"a-due","date");
  const next=textInput("","a-next"); next.placeholder="最初にやること";
  const te=tagEditor(cleanTags([r.tag]));
  box.append(field("期限（自分で決める）",due), field("次の一手",next), field("タグ",te.node));
  const a=el("div","actions");
  a.append(btn("受け取る","btn primary",()=>{
    const now=nowIso();
    data.tasks.push({id:uid(),title:r.title,due:due.value,status:"未着手",
      nextAction:next.value.trim(),tags:te.getTags(),requestId:r.id,
      createdAt:now,updatedAt:now,statusChangedAt:now});
    data.accepted.push(r.id);
    tagFilter=[]; tagMode="all"; view="all"; selected=""; commit();
  }));
  box.append(a);
  box.append(el("div","note","詳しい話は既存の経路で。ここに残るのは台帳の記録だけです。"));
}
function detailRequestBoss(box,x){
  const r=x.t;
  box.append(el("div","crumb","未確認の依頼"), el("h2","",r.title));
  for(const [l,v] of [["担当",nameOf(r.assignee)],["希望期限",r.due||"なし"],
                      ["タグ",r.tag?"#"+r.tag:"なし"],["記録",fmtTime(r.createdAt)]])
    box.append(field(l,el("div","ro",v)));
  const a=el("div","actions");
  a.append(btn("依頼を取り下げる","btn danger",()=>{
    if(!confirm("「"+r.title+"」を取り下げますか？")) return;
    data.requests=data.requests.filter(s=>s.id!==r.id); selected=""; commit();
  }));
  box.append(a);
}
function renderFoot(){
  const f=$("save-foot"); f.textContent="";
  const s=el("div","saved "+(conflict?"err":dirty?"dirty":connected?"ok":""));
  s.append(el("i"),document.createTextNode(conflict?"別の画面で更新されています":dirty?"未保存の変更あり":connected?"保存済み":"未接続"));
  f.append(s, el("div","",OWN_FILE));
  if(lastSavedAt) f.append(el("div","","最終保存 "+fmtTime(lastSavedAt)));
  f.append(el("div","",lastResult));
  $("connect-btn").textContent = connected ? "接続済み・読み直す" : "つなぐ";
}

/* ---------- ダイアログ ---------- */
function modal(build){
  closeModal();
  const o=el("div","overlay"); o.id="overlay";
  const m=el("div","modal"); o.append(m);
  o.addEventListener("mousedown",e=>{ if(e.target===o) closeModal(); });
  $("modal-root").append(o); build(m);
  return m;
}
function closeModal(){ const o=$("overlay"); if(o) o.remove(); }
function openNew(){
  if(IS_BOSS) return openNewRequest();
  modal(m=>{
    m.append(el("h2","","新しいタスク"));
    const title=textInput("","n-title"); title.placeholder="件名";
    const due=textInput("","n-due","date");
    const next=textInput("","n-next"); next.placeholder="最初にやること";
    const te=tagEditor(tagFilter.slice());
    m.append(field("件名",title));
    const g=el("div","grid2"); g.append(field("期限",due),field("次の一手",next)); m.append(g);
    m.append(field("タグ",te.node));
    m.append(el("div","note","整理はタグだけで十分です。あとからタグで絞れます。"));
    const a=el("div","actions");
    const add=()=>{
      const v=title.value.trim(); if(!v){ title.focus(); return; }
      const now=nowIso();
      data.tasks.push({id:uid(),title:v,due:due.value,status:"未着手",nextAction:next.value.trim(),
        tags:te.getTags(),createdAt:now,updatedAt:now,statusChangedAt:now});
      closeModal(); if(view==="inbox"||view==="done") view="all"; commit();
    };
    a.append(btn("やめる","btn",closeModal),btn("追加する","btn primary",add)); m.append(a);
    title.addEventListener("keydown",e=>{ if(e.key==="Enter"&&!e.isComposing&&e.keyCode!==229) add(); });
    title.focus();
  });
}
function openNewRequest(){
  modal(m=>{
    m.append(el("h2","","依頼を記録する"));
    if(!staffIds.length){
      m.append(el("p","",connected
        ? "係員ファイルが見つかりません。係員用ひな形を人数分コピーし、名前を変えて専用フォルダに置いてから読み直してください。"
        : "先に専用フォルダへつないでください。係員ファイルは自動で見つけます。"));
      const a=el("div","actions"); a.append(btn("閉じる","btn primary",closeModal)); m.append(a); return;
    }
    m.append(el("p","","残すのは件名・担当・希望期限・タグだけです。詳しい話はメールや口頭で。"));
    const who=document.createElement("select"); who.id="n-assignee";
    for(const id of staffIds){ const o=el("option","",nameOf(id)); o.value=id; who.append(o); }
    if(scope!=="all") who.value=scope;
    const title=textInput("","n-title"); title.placeholder="件名";
    const due=textInput("","n-due","date");
    const tag=textInput(tagFilter[0]||"","n-tag"); tag.placeholder="タグ1個（任意）";
    tag.setAttribute("list","known-tags");
    const dl=document.createElement("datalist"); dl.id="known-tags";
    allTags().forEach(([n])=>{ const o=document.createElement("option"); o.value=n; dl.append(o); });
    m.append(field("担当",who),field("件名",title));
    const g=el("div","grid2"); g.append(field("希望期限",due),field("タグ",tag)); m.append(g,dl);
    const a=el("div","actions");
    const add=()=>{
      const v=title.value.trim(); if(!v){ title.focus(); return; }
      data.requests.push({id:uid(),title:v,assignee:who.value,due:due.value,
        tag:cleanTags([tag.value])[0]||"",createdAt:nowIso()});
      closeModal(); tagFilter=[]; tagMode="all"; view="inbox"; commit();
    };
    a.append(btn("やめる","btn",closeModal),btn("依頼する","btn primary",add)); m.append(a);
    title.addEventListener("keydown",e=>{ if(e.key==="Enter"&&!e.isComposing&&e.keyCode!==229) add(); });
    title.focus();
  });
}

/* ---------- フォルダと保存 ---------- */
function idb(){
  return new Promise((res,rej)=>{
    const r=indexedDB.open("task-folder-"+ME,1);
    r.onupgradeneeded=()=>r.result.createObjectStore("h");
    r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error);
  });
}
async function idbGet(){
  try{ const db=await idb(); return await new Promise(res=>{
    const q=db.transaction("h").objectStore("h").get("dir");
    q.onsuccess=()=>res(q.result||null); q.onerror=()=>res(null); });
  }catch(e){ return null; }
}
async function idbPut(h){
  try{ const db=await idb(); db.transaction("h","readwrite").objectStore("h").put(h,"dir"); }catch(e){}
}
async function readNamedFile(name){
  const fh=await dir.getFileHandle(name);
  const f=await fh.getFile();
  return {handle:fh, data:parseData(await f.text(),name)};
}
async function inspectHtml(handle,name,force){
  const f=await handle.getFile();
  const sig=f.size+":"+f.lastModified;
  const c=peerCache.get(name);
  if(!force && c && c.sig===sig) return c.result;   /* 変わっていないファイルの中身は読まない */
  const text=await f.text();
  let result;
  if(!/id\s*=\s*["']app-data["']/i.test(text)) result={type:"ignore",file:name};
  else{
    try{ const d=parseData(text,name); result={type:d.kind,file:name,data:d}; }
    catch(e){ result={type:"error",file:name,error:"読めません（"+(e&&e.message?e.message:e)+"）"}; }
  }
  peerCache.set(name,{sig,result});
  return result;
}
async function refreshBossPeers(force){
  const handles=[];
  for await (const h of dir.values())
    if(h.kind==="file" && /\.html?$/i.test(h.name)) handles.push(h);
  handles.sort((a,b)=>a.name.localeCompare(b.name,"ja",{numeric:true}));
  const present=new Set(handles.map(h=>h.name));
  for(const n of [...peerCache.keys()]) if(!present.has(n)) peerCache.delete(n);
  for(const n of [...knownStaffByFile.keys()]) if(!present.has(n)) knownStaffByFile.delete(n);
  const problems=[], found=[];
  for(const h of handles){          /* 共有フォルダへ負荷をかけないよう、1つずつ順に見る */
    if(h.name===OWN_FILE || h.name===BOSS_FILE || h.name===TEMPLATE_FILE) continue;
    let r;
    try{ r=await inspectHtml(h,h.name,force); }
    catch(e){ r={type:"error",file:h.name,error:"読めません（"+(e&&e.message?e.message:e)+"）"}; }
    if(r.type==="ignore") continue;  /* 関係ないHTMLは黙って飛ばす */
    if(r.type==="boss"){ problems.push(h.name+"：上司用ファイルが複数あるので読みません"); continue; }
    if(r.type==="error"){
      const old=knownStaffByFile.get(h.name);
      if(old) found.push({file:h.name,data:old,error:r.error+"。前回読めた中身を表示しています"});
      else problems.push(h.name+"："+r.error);
      continue;
    }
    found.push({file:h.name,data:r.data,error:""});
  }
  const byId=new Map();
  for(const x of found){
    if(!byId.has(x.data.id)) byId.set(x.data.id,[]);
    byId.get(x.data.id).push(x);
  }
  const valid=[];
  for(const group of byId.values()){
    if(group.length>1)
      problems.push(group.map(x=>x.file).join("、")+"：同じ人のファイルが複数あるので、どれも読みません。使い済みファイルのコピーを取り除いてください");
    else valid.push(group[0]);
  }
  valid.sort((a,b)=>a.file.localeCompare(b.file,"ja",{numeric:true}));
  peers={}; staffIds=valid.map(x=>x.data.id);
  for(const x of valid){ peers[x.data.id]=x; if(!x.error) knownStaffByFile.set(x.file,x.data); }
  discoveryProblems=problems;
  if(scope!=="all" && !staffIds.includes(scope)) scope="all";
}
async function refreshStaffPeer(force){
  try{
    const h=await dir.getFileHandle(BOSS_FILE);
    const r=await inspectHtml(h,BOSS_FILE,force);
    if(r.type!=="boss") throw new Error(r.type==="error" ? r.error : "中身が上司用ファイルではありません");
    peers.boss={data:r.data,file:BOSS_FILE,error:""};
  }catch(e){
    const old=(peers.boss||{}).data||null;
    const raw=e&&e.message?e.message:String(e);
    const msg = e&&e.name==="NotFoundError" ? "フォルダにありません"
      : (raw.startsWith("読めません") ? raw : "読めません（"+raw+"）")+(old?"。前回読めた中身を表示しています":"");
    peers.boss={data:old,file:BOSS_FILE,error:msg};
  }
  discoveryProblems=[];
}
async function refreshPeers(force){ return IS_BOSS ? refreshBossPeers(force) : refreshStaffPeer(force); }
async function connect(){
  if(connected){ await refreshAll(true); return; }
  if(!IS_BOSS && OWN_FILE===TEMPLATE_FILE){
    bannerMsg="これはひな形です。人数分コピーし、係員1.html などに名前を変えたファイルを開いてください。"; render(); return;
  }
  if(!window.showDirectoryPicker){
    bannerMsg="このブラウザではフォルダにつなげません。EdgeかChromeで開いてください。"; render(); return;
  }
  try{
    let h=storedDir;
    if(h && h.requestPermission){
      const p=await h.requestPermission({mode:"readwrite"});
      if(p!=="granted") h=null;
    }
    if(!h){ h=await showDirectoryPicker({mode:"readwrite"}); idbPut(h); }
    dir=h;
    let mine;
    try{ mine=await readNamedFile(OWN_FILE); }
    catch(e){
      dir=null;
      bannerMsg = e&&e.name==="NotFoundError"
        ? "選んだフォルダに "+OWN_FILE+" がありません。このファイルのある専用フォルダを選び直してください。"
        : OWN_FILE+" が読めません（"+(e&&e.message?e.message:e)+"）。";
      render(); return;
    }
    if(mine.data.kind!==data.kind || mine.data.id!==ME){
      dir=null; bannerMsg="選んだフォルダの "+OWN_FILE+" は別の人のファイルです。"; render(); return;
    }
    connected=true; bannerMsg="";
    await refreshPeers(true);
    if(mine.data.revision!==baseRevision){
      if(dirty){ conflict=mine.data; lastResult="別の画面で更新されています"; render(); return openConflict(); }
      data=mine.data; baseRevision=data.revision;
    }
    if(!IS_BOSS && !data.initialized){ data.initialized=true; dirty=true; }  /* ファイル名から決めたIDを中へ固定する */
    lastResult="つながりました";
    render(); scheduleSave();
  }catch(e){
    if(e&&e.name==="AbortError") return;
    bannerMsg="つなげませんでした（"+(e&&e.message?e.message:e)+"）。"; render();
  }
}
async function refreshAll(force){
  if(!connected) return;
  try{
    const mine=await readNamedFile(OWN_FILE);
    if(mine.data.revision!==baseRevision && !dirty && !conflict){ data=mine.data; baseRevision=data.revision; }
  }catch(e){ /* 自分のファイルが一時的に読めなくても画面は残す */ }
  await refreshPeers(!!force);
  render();
}
function openConflict(){
  modal(m=>{
    m.append(el("h2","","別の画面で更新されています"));
    m.append(el("p","","同じファイルを2つのタブやPCで開いたようです。黙って潰さないよう、どちらを残すか選んでください。"));
    const a=el("div","actions");
    a.append(
      btn("ファイルの新しい方を読む","btn",()=>{
        data=conflict; baseRevision=data.revision; conflict=null; dirty=false;
        lastResult="ファイルの新しい方を読みました"; closeModal(); render();
      }),
      btn("この画面で上書きする","btn primary",async()=>{
        baseRevision=conflict.revision; conflict=null; closeModal(); dirty=true; await saveNow();
      }));
    m.append(a);
  });
}
async function saveNow(){
  if(!connected||!dirty||conflict) return;
  if(saving){ saveAgain=true; return; }
  saving=true;
  const t0=performance.now();
  try{
    const mine=await readNamedFile(OWN_FILE); /* 版の確認だけ。三者統合はしない */
    if(mine.data.revision!==baseRevision){
      conflict=mine.data; lastResult="別の画面で更新されています"; saving=false; render(); return openConflict();
    }
    data.schema=2; data.kind=IS_BOSS?"boss":"staff";
    if(!IS_BOSS) data.initialized=true;
    data.revision=uid(); data.updatedAt=nowIso();
    const w=await mine.handle.createWritable();
    await w.write(serialize(PRISTINE,data));
    await w.close();
    baseRevision=data.revision; dirty=false; lastSavedAt=nowIso();
    window.__lastSaveMs=performance.now()-t0;
    lastResult="保存しました";
  }catch(e){
    lastResult="保存できませんでした（"+(e&&e.message?e.message:e)+"）";
  }
  saving=false; renderFoot();
  if(saveAgain){ saveAgain=false; scheduleSave(); }
}

/* ---------- まとめて取り込む。Excelの表・CSV・1行1件 ---------- */
const IMP_HEADERS = {
  title:["件名","タスク","仕事","内容","項目","案件","案件名","タイトル","やること","title","task"],
  due:["期限","希望期限","期日","締切","締め切り","提出期限","対応期限","日付","due","deadline"],
  status:["状態","状況","進捗","ステータス","status"],
  nextAction:["次の一手","次にやること","次の作業","次のアクション","アクション","next","nextaction"],
  tags:["タグ","プロジェクト","分類","カテゴリ","カテゴリー","tag","tags","project"],
  assignee:["担当","担当者","宛先","係員","assignee"]
};
function impNorm(s){
  return String(s==null?"":s).normalize("NFKC").trim().toLowerCase()
    .replace(/[\s　_\-・:：()（）\[\]【】]/g,"");
}
function impHeaderKey(cell){
  const n=impNorm(cell); if(!n) return "";
  for(const [k,list] of Object.entries(IMP_HEADERS))
    if(list.some(a=>impNorm(a)===n)) return k;
  return "";
}
function impDelimited(text,delim){
  const rows=[]; let row=[], cell="", quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c==='"'){ if(text[i+1]==='"'){ cell+='"'; i++; } else quoted=false; }
      else cell+=c;
    }
    else if(c==='"' && cell==="") quoted=true;
    else if(c===delim){ row.push(cell); cell=""; }
    else if(c==="\r"||c==="\n"){
      if(c==="\r"&&text[i+1]==="\n") i++;
      row.push(cell); rows.push(row); row=[]; cell="";
    }
    else cell+=c;
  }
  if(cell!==""||row.length){ row.push(cell); rows.push(row); }
  return rows;
}
function impValidDate(y,m,d){
  const x=new Date(y,m-1,d);
  return x.getFullYear()===y&&x.getMonth()===m-1&&x.getDate()===d
    ? y+"-"+pad(m)+"-"+pad(d) : "";
}
function impDate(raw){
  const original=String(raw==null?"":raw).trim();
  if(!original) return {due:"",warning:""};
  const s=original.normalize("NFKC").trim();
  let m=s.match(/^(?:令和|R)\s*(\d{1,2})\s*(?:年|[./-])\s*(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})日?/i);
  let due=m?impValidDate(2018+Number(m[1]),Number(m[2]),Number(m[3])):"";
  if(!m){
    m=s.match(/^(\d{4})\s*(?:年|[./-])\s*(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})日?/)
      || s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if(m) due=impValidDate(Number(m[1]),Number(m[2]),Number(m[3]));
  }
  if(!m){
    m=s.match(/^(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})日?/);
    if(m) due=impValidDate(new Date().getFullYear(),Number(m[1]),Number(m[2]));
  }
  return due ? {due,warning:""}
             : {due:"",warning:"期限「"+original+"」は読めないので空欄"};
}
function impStatus(raw){
  const original=String(raw==null?"":raw).trim();
  if(!original) return {status:"未着手",warning:""};
  const n=impNorm(original);
  const map={
    "未着手":["未着手","未対応","未処理","未完了","未","新規","これから","todo","open","×","✕"],
    "対応中":["対応中","進行中","作業中","実施中","処理中","着手中","取り組み中","確認中","doing","inprogress","△"],
    "返事待ち":["返事待ち","回答待ち","返信待ち","相手待ち","先方待ち","待ち","保留","waiting"],
    "完了":["完了","済み","済","終了","対応済み","提出済み","done","complete","completed","○","●","✓","✔"]
  };
  for(const [k,list] of Object.entries(map))
    if(list.some(a=>impNorm(a)===n)) return {status:k,warning:""};
  if(n.startsWith("未")) return {status:"未着手",warning:""};
  if(/返事待ち|回答待ち|返信待ち|相手待ち|先方待ち/.test(n)) return {status:"返事待ち",warning:""};
  if(/完了|済/.test(n)) return {status:"完了",warning:""};
  if(/進行中|対応中|作業中/.test(n)) return {status:"対応中",warning:""};
  return {status:"未着手",warning:"状態「"+original+"」は分からないので未着手"};
}
function impTags(raw){
  return cleanTags(String(raw==null?"":raw).split(/[,，、;；\/|・\s　]+/));
}
function impAssignee(raw){
  const n=impNorm(raw); if(!n) return "";
  const hits=[];
  for(const id of staffIds){
    const file=fileOf(id), stem=fileStem(file);
    const num=(stem.match(/(\d+)$/)||[])[1] || (String(id).match(/^staff(\d+)$/)||[])[1] || "";
    const cands=[id,nameOf(id),file,stem,num];
    if(cands.some(c=>c && impNorm(c)===n)) hits.push(id);
  }
  return hits.length===1 ? hits[0] : "";   /* 同じ表示名や同じ番号が複数なら、勝手に決めない */
}
function impLooksCsv(text){
  const rows=impDelimited(text,",").filter(r=>r.some(c=>String(c).trim()));
  if(!rows.length||rows[0].length<2) return false;
  const keys=rows[0].map(impHeaderKey).filter(Boolean);
  if(keys.includes("title")||keys.length>=2) return true;
  const multi=rows.filter(r=>r.length>=2);
  if(rows.length>=2&&multi.length>=Math.ceil(rows.length/2)) return true;
  const r=rows[0];
  return !!(impDate(r[1]).due||impDate(r[2]).due||impAssignee(r[0]));
}
function impKey(owner,title,due){
  return [owner||"",String(title||"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase(),due||""].join("\n");
}
function impAnalyze(text,forced,skipDup){
  text=String(text==null?"":text).replace(/^\ufeff/,"");
  if(!text.trim()) return {rows:[],format:"",header:false};
  const format=forced||(text.includes("\t")?"tsv":impLooksCsv(text)?"csv":"text");
  let rawRows;
  if(format==="text"){
    const lines=text.split(/\r\n|\r|\n/);
    if(lines.length&&lines[lines.length-1]==="") lines.pop();
    rawRows=lines.map(s=>[s.replace(/^\s*[-・•□☐]\s+/,"")]);
  } else rawRows=impDelimited(text,format==="csv"?",":"\t");

  const first=rawRows.findIndex(r=>r.some(c=>String(c).trim()));
  const firstCells=first>=0?rawRows[first]:[];
  const keys=firstCells.map(impHeaderKey);
  const recognized=keys.filter(Boolean);
  const header=keys.includes("title")||recognized.length>=2;
  const defaults=IS_BOSS?["assignee","title","due","tags"]:["title","due","status","nextAction","tags"];
  const mapping={};
  if(header) keys.forEach((k,i)=>{ if(k&&mapping[k]===undefined) mapping[k]=i; });
  else defaults.forEach((k,i)=>{ mapping[k]=i; });
  const baseLen=header?firstCells.length:defaults.length;
  const cell=(cells,k)=>{
    const i=mapping[k]; if(i===undefined) return "";
    if(k==="tags"&&i===baseLen-1&&cells.length>baseLen) return cells.slice(i).join(",");
    return String(cells[i]==null?"":cells[i]).trim();
  };

  const seen=new Map();
  if(IS_BOSS){
    data.requests.forEach(r=>seen.set(impKey(r.assignee,r.title,r.due),"既存の依頼"));
    for(const id of staffIds){ const p=peers[id];
      if(p&&p.data) p.data.tasks.forEach(t=>{
        const k=impKey(id,t.title,t.due); if(!seen.has(k)) seen.set(k,"担当者の台帳");
      }); }
  } else data.tasks.forEach(t=>seen.set(impKey(ME,t.title,t.due),"既存"));

  const rows=[];
  rawRows.forEach((cells,idx)=>{
    if(header&&idx===first) return;
    const row={line:idx+1,title:"",due:"",status:IS_BOSS?"":"未着手",nextAction:"",
               tags:[],assignee:"",warnings:[],state:"import",reason:""};
    if(!cells.some(c=>String(c).trim())){
      row.state="skip"; row.reason="空行"; rows.push(row); return;
    }
    row.title=cell(cells,"title");
    if(!row.title){ row.state="skip"; row.reason="件名がありません"; rows.push(row); return; }
    const d=impDate(cell(cells,"due")); row.due=d.due;
    if(d.warning) row.warnings.push(d.warning);
    row.tags=impTags(cell(cells,"tags"));
    if(IS_BOSS){
      const rawWho=cell(cells,"assignee");
      row.assignee=impAssignee(rawWho);
      if(cell(cells,"status")||cell(cells,"nextAction"))
        row.warnings.push("状態と次の一手は依頼には入りません");
      if(row.tags.length>1){ row.tags=row.tags.slice(0,1); row.warnings.push("タグは先頭の1個だけ"); }
      if(!row.assignee){
        row.state="skip";
        row.reason=rawWho?"担当「"+rawWho+"」が特定できません":"担当がありません";
        rows.push(row); return;
      }
    } else {
      const s=impStatus(cell(cells,"status")); row.status=s.status;
      if(s.warning) row.warnings.push(s.warning);
      row.nextAction=cell(cells,"nextAction");
    }
    const k=impKey(IS_BOSS?row.assignee:ME,row.title,row.due);
    if(seen.has(k)){
      if(skipDup){ row.state="duplicate"; row.reason=seen.get(k)+"と件名・期限が同じ"; }
      else row.warnings.push(seen.get(k)+"と重複しそう");
    } else seen.set(k,"この取り込み");
    rows.push(row);
  });
  return {rows,format,header};
}
async function impDecode(file){
  const buf=await file.arrayBuffer();
  try{ return new TextDecoder("utf-8",{fatal:true}).decode(buf); }
  catch(e){ return new TextDecoder("shift-jis").decode(buf); }  /* ExcelのCSVはShift_JISのことがある */
}
function undoLastImport(){
  if(!lastImport) return;
  if(!confirm("いま取り込んだ"+lastImport.count+"件を、まとめて取り消しますか？")) return;
  const ids=new Set(lastImport.ids);
  if(IS_BOSS) data.requests=data.requests.filter(r=>!ids.has(r.id));
  else data.tasks=data.tasks.filter(t=>!ids.has(t.id));
  lastImport=null; selected=""; commit();
}
function openImport(){
  let forced="", analysis={rows:[],format:"",header:false};
  modal(m=>{
    m.classList.add("import-modal");
    m.append(el("h2","",IS_BOSS?"依頼をまとめて記録する":"まとめて取り込む"));
    m.append(el("p","",IS_BOSS
      ? "Excelで範囲を選んでコピーし、ここへ貼ってください。見出しがあれば列の順番は問いません。担当が特定できない行は取り込みません。"
      : "Excelで範囲を選んでコピーし、ここへ貼ってください。見出しがあれば列の順番は問いません。1行に1件の文字だけでも入ります。"));
    m.append(el("div","note",IS_BOSS
      ? "列：担当・件名・希望期限・タグ。担当は表示名かファイル名で（拡張子なしでも可）。既存は上書きしません。"
      : "列：件名・期限・状態・次の一手・タグ。件名だけでも可。既存は上書きしません。"));
    const ta=document.createElement("textarea");
    ta.id="import-text"; ta.rows=7; ta.spellcheck=false;
    ta.setAttribute("aria-label","取り込む表や文字");
    ta.placeholder=IS_BOSS
      ? "担当\t件名\t希望期限\tタグ\n係員1\t会議資料の確認\t12/18\t会議"
      : "件名\t期限\t状態\t次の一手\tタグ\n会議資料の確認\t12/18\t対応中\t資料を読む\t会議";
    m.append(field("貼り付け",ta));

    const controls=el("div","import-controls");
    const file=document.createElement("input");
    file.type="file"; file.id="import-file"; file.accept=".csv,.tsv,.txt,text/csv,text/plain";
    file.style.display="none";
    const fileBtn=btn("CSVファイルを選ぶ","btn",()=>file.click()); fileBtn.id="import-file-btn";
    const dupLabel=el("label","import-check");
    const dup=document.createElement("input");
    dup.type="checkbox"; dup.id="import-skip-dup"; dup.checked=true;
    dupLabel.append(dup,document.createTextNode("重複しそうな行を飛ばす"));
    const fileName=el("span","note","");
    controls.append(fileBtn,file,dupLabel,fileName);
    m.append(controls);

    const preview=el("div","import-preview"); preview.id="import-preview";
    m.append(preview);
    const a=el("div","actions");
    const runBtn=btn("取り込む","btn primary",()=>run()); runBtn.id="import-run";
    a.append(btn("やめる","btn",closeModal),runBtn); m.append(a);
    m.append(el("div","note","Ctrl+Enterでも取り込めます。取り込んだ直後は、まとめて取り消せます。"));

    function update(){
      analysis=impAnalyze(ta.value,forced,dup.checked);
      preview.textContent="";
      const n=analysis.rows.filter(r=>r.state==="import").length;
      const d=analysis.rows.filter(r=>r.state==="duplicate").length;
      const s=analysis.rows.filter(r=>r.state==="skip").length;
      runBtn.disabled=!n;
      runBtn.textContent=n?n+"件を取り込む":"取り込む";
      if(!ta.value.trim()){
        preview.append(el("div","import-empty","貼ると、取り込む前に中身を確認できます。"));
        return;
      }
      const fmt={tsv:"表（タブ区切り）",csv:"CSV",text:"1行1件"}[analysis.format]||"";
      const summary=el("div","import-summary");
      summary.id="import-summary";
      summary.append(el("b","","取り込む "+n+"件"),
        el("span","",d?"重複で飛ばす "+d+"件":""),
        el("span","",s?"飛ばす "+s+"件":""),
        el("span","import-format",fmt+(analysis.header?"・見出しあり":"")));
      preview.append(summary);
      const wrap=el("div","import-tablewrap");
      const table=document.createElement("table"); table.className="import-table";
      const head=IS_BOSS?["行","扱い","担当","件名","希望期限","タグ","注意"]
                        :["行","扱い","件名","期限","状態","次の一手","タグ","注意"];
      const thead=document.createElement("thead"), htr=document.createElement("tr");
      head.forEach(h=>htr.append(el("th","",h))); thead.append(htr); table.append(thead);
      const tbody=document.createElement("tbody");
      analysis.rows.slice(0,100).forEach(r=>{
        const tr=document.createElement("tr"); tr.className="imp-"+r.state;
        const state=el("td","");
        state.append(el("span","imp-badge "+r.state,
          r.state==="import"?"取り込む":r.state==="duplicate"?"重複":"飛ばす"));
        const cells=[el("td","imp-line",String(r.line)),state];
        if(IS_BOSS) cells.push(el("td","",r.assignee?nameOf(r.assignee):"—"));
        cells.push(el("td","imp-title",r.title||"（件名なし）"),
                   el("td","imp-date",r.due||"—"));
        if(!IS_BOSS) cells.push(el("td","imp-status",r.status),el("td","imp-next",r.nextAction||"—"));
        cells.push(el("td","imp-tags",r.tags.map(t=>"#"+t).join(" ")||"—"),
                   el("td","imp-note",[r.reason,...r.warnings].filter(Boolean).join("／")));
        tr.append(...cells); tbody.append(tr);
      });
      table.append(tbody); wrap.append(table); preview.append(wrap);
      if(analysis.rows.length>100)
        preview.append(el("div","note","先頭100行だけ表示しています。取り込みは全"+analysis.rows.length+"行が対象です。"));
    }
    function run(){
      const rows=analysis.rows.filter(r=>r.state==="import");
      if(!rows.length) return;
      const ids=[], base=Date.now();
      rows.forEach((r,i)=>{
        const id=uid(), now=new Date(base+i).toISOString(); ids.push(id);
        if(IS_BOSS) data.requests.push({id,title:r.title,assignee:r.assignee,due:r.due,
          tag:r.tags[0]||"",createdAt:now});
        else data.tasks.push({id,title:r.title,due:r.due,status:r.status,
          nextAction:r.nextAction,tags:r.tags,createdAt:now,updatedAt:now,statusChangedAt:now});
      });
      lastImport={ids,count:ids.length};
      closeModal(); tagFilter=[]; tagMode="all"; query=""; $("search").value="";
      view=IS_BOSS?"inbox":"all"; selected=""; commit();
      const u=$("import-undo"); if(u) u.focus();
    }
    ta.addEventListener("paste",()=>{ forced=""; fileName.textContent=""; });
    ta.addEventListener("input",update);
    dup.addEventListener("change",update);
    file.addEventListener("change",async()=>{
      const f=file.files&&file.files[0]; if(!f) return;
      try{
        ta.value=await impDecode(f);
        forced=/\.csv$/i.test(f.name)?"csv":/\.tsv$/i.test(f.name)?"tsv":"";
        fileName.textContent=f.name;
      }catch(e){ fileName.textContent="ファイルを読めませんでした"; }
      update(); ta.focus();
    });
    m.addEventListener("keydown",e=>{
      if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){ e.preventDefault(); run(); }
    });
    update(); ta.focus();
  });
}

/* ---------- CSV ---------- */
function exportCsv(){
  const q=s=>'"'+String(s==null?"":s).replace(/"/g,'""')+'"';
  const rows=[["担当","件名","期限","状態","次の一手","タグ","記録","更新"]];
  for(const x of sortItems(IS_BOSS?staffTasks():myTasks()))
    rows.push([nameOf(x.owner),x.t.title,x.t.due,x.t.status,x.t.nextAction,(x.t.tags||[]).join(" / "),fmtTime(x.t.createdAt),fmtTime(x.t.updatedAt)]);
  const blob=new Blob(["\ufeff"+rows.map(r=>r.map(q).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download="task-folder-"+todayStr()+".csv"; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

/* ---------- 操作 ---------- */
$("connect-btn").addEventListener("click",connect);
$("new-btn").addEventListener("click",openNew);
$("new-btn").firstChild.textContent = IS_BOSS ? "＋ 依頼を記録する" : "＋ 新しいタスク";
$("import-btn").addEventListener("click",openImport);
$("import-btn").prepend(svgIcon("import",17));
$("csv-btn").addEventListener("click",exportCsv);
$("csv-btn").prepend(svgIcon("share",17));
$("print-btn").addEventListener("click",()=>window.print());
$("print-btn").prepend(svgIcon("print",17));
$("theme-btn").addEventListener("click",()=>{
  themeMode = themeMode==="auto"?"light":themeMode==="light"?"dark":"auto";
  storeSet("task-folder-theme",themeMode); applyTheme();
});
$("search").addEventListener("input",e=>{ query=e.target.value.trim(); renderList(); renderDetail(); });
document.addEventListener("keydown",e=>{
  const tag=(document.activeElement||{}).tagName;
  const typing=["INPUT","TEXTAREA","SELECT"].includes(tag);
  if(e.key==="Escape"){ if($("overlay")) closeModal(); else if(typing) document.activeElement.blur(); return; }
  if(typing||e.metaKey||e.ctrlKey||e.altKey||$("overlay")) return;
  const i=visible.findIndex(x=>keyOf(x)===selected);
  if(e.key==="n"||e.key==="N"){ e.preventDefault(); openNew(); }
  else if(e.key==="/"){ e.preventDefault(); $("search").focus(); }
  else if(e.key==="ArrowDown"||e.key==="ArrowUp"){
    e.preventDefault();
    const n=visible[Math.max(0,Math.min(visible.length-1,i+(e.key==="ArrowDown"?1:-1)))];
    if(n){ selected=keyOf(n); render();
      const r=document.querySelector('.row[data-key="'+CSS.escape(selected)+'"]');
      if(r) r.scrollIntoView({block:"nearest"}); }
  }
  else if(e.key===" "){ const x=visible[i];
    if(x&&x.kind==="task"&&!IS_BOSS){ e.preventDefault(); toggleDone(x.t); } }
  else if(e.key==="e"||e.key==="E"||e.key==="Enter"){
    const t=$("d-title")||$("a-next"); if(t){ e.preventDefault(); t.focus(); t.select&&t.select(); } }
});
window.addEventListener("focus",()=>{ if(connected) refreshAll(); });
document.addEventListener("visibilitychange",()=>{ if(!document.hidden&&connected) refreshAll(); });
setInterval(()=>{ if(connected&&!document.hidden) refreshAll(); },60000);   /* 控えめな間隔 */
window.addEventListener("beforeunload",e=>{ if(dirty){ e.preventDefault(); e.returnValue=""; } });
document.title="Task Folder - "+data.name;
idbGet().then(h=>{ storedDir=h; });
render();
