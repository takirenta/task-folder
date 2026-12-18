"use strict";
/* 何も書き換える前に、開いた直後のHTMLを型紙として取る。保存はこれにJSONだけを差し替える。 */
const PRISTINE = "<!doctype html>\n" + document.documentElement.outerHTML + "\n";
const $ = id => document.getElementById(id);
const clone = x => JSON.parse(JSON.stringify(x));
const STATUSES = ["未着手","対応中","返事待ち","完了"];
const TEMPLATE_FILE = "ひな形.html";
const OWN_FILE = (()=>{ const n=location.pathname.split("/").filter(Boolean).pop()||"";
  try{ return decodeURIComponent(n); }catch(e){ return n; } })();
function fileStem(name){ return String(name||"").replace(/\.html?$/i,""); }
/* 開いているHTMLの置き場所。画面に出すだけで、データにもファイルにも保存しない。
   ブラウザの安全制限で、この場所を自動で許可したり、選択画面をここで開いたりはできない
   （showDirectoryPickerのstartInに渡せるのは既知フォルダか取得済みハンドルだけ）。 */
function ownFolderPath(){
  if(location.protocol!=="file:") return "";
  let x=location.pathname;
  try{ x=decodeURIComponent(x); }catch(e){}
  x=x.slice(0,x.lastIndexOf("/"))||"/";
  if(location.hostname && location.hostname!=="localhost")
    return "\\\\"+location.hostname+x.replace(/\//g,"\\");   /* 共有フォルダのUNCパス */
  if(/^\/[A-Za-z]:\//.test(x)) return x.slice(1).replace(/\//g,"\\"); /* Windows */
  return x;
}
function ownFolderName(){
  const parts=ownFolderPath().split(/[\\/]/).filter(Boolean);
  return parts.length?parts[parts.length-1]:"";
}
function osKind(){
  const u=String((navigator.userAgentData&&navigator.userAgentData.platform)||navigator.platform||navigator.userAgent||"");
  if(/mac/i.test(u)) return "mac";
  if(/win/i.test(u)) return "windows";
  return "other";
}
async function copyText(text){
  try{ await navigator.clipboard.writeText(text); return true; }catch(e){}
  const ta=document.createElement("textarea"); ta.value=text;
  ta.style.position="fixed"; ta.style.opacity="0"; document.body.append(ta);
  ta.select(); let ok=false;
  try{ ok=document.execCommand("copy"); }catch(e){}
  ta.remove(); return ok;
}
function connectGuide(){
  const box=el("div","connectguide"); box.id="connect-guide";
  box.append(el("b","",storedDir
    ? "保存するには、前回のフォルダを許可してください。ブラウザが許可を聞きます。"
    : "保存するには、このファイルのあるフォルダを選んでください。"));
  const path=ownFolderPath();
  if(path){
    box.append(el("span","connectnote","ブラウザの安全制限で、置き場所を自動では選べません。このファイルはここにあります。"));
    const row=el("div","connectpath");
    const code=el("code","",path); code.id="own-folder-path";
    const c=btn("場所をコピー","btn",async()=>{
      c.textContent=await copyText(path)?"コピーしました":"コピーできませんでした";
    }); c.id="copy-folder-path";
    row.append(code,c); box.append(row);
    const os=osKind();
    box.append(el("span","connectnote",
      os==="mac" ? "「場所をコピー」→「フォルダを選ぶ」→ 選択画面で Command+Shift+G を押して貼ると、その場所へ行けます。"
      : os==="windows" ? "「場所をコピー」→「フォルダを選ぶ」→ 選択画面のアドレス欄に貼ると、その場所へ行けます。"
      : "「場所をコピー」して、フォルダ選択画面でその場所へ行ってください。"));
  }
  if(window.DataTransferItem && "getAsFileSystemHandle" in DataTransferItem.prototype)
    box.append(el("span","connectnote","フォルダをこの画面へドラッグ＆ドロップしても選べます（ファイルではなくフォルダです）。"));
  const go=btn(storedDir?"前回のフォルダを許可する":"フォルダを選ぶ","btn primary",connect);
  go.id="connect-guide-btn"; box.append(go);
  return box;
}
const ICONS = {
  today:'<rect x="4" y="6" width="16" height="14" rx="2.5"/><path d="M4 10.5h16M8 4v4M16 4v4"/><circle cx="12" cy="15.4" r="1.7" fill="currentColor" stroke="none"/>',
  week:'<rect x="4" y="6" width="16" height="14" rx="2.5"/><path d="M4 10.5h16M8 4v4M16 4v4"/><g fill="currentColor" stroke="none"><circle cx="8.4" cy="14" r="1.15"/><circle cx="12" cy="14" r="1.15"/><circle cx="15.6" cy="14" r="1.15"/><circle cx="8.4" cy="17.4" r="1.15"/><circle cx="12" cy="17.4" r="1.15"/></g>',
  alert:'<path d="M5.5 21V4"/><path d="M5.5 5h11.5l-2.6 3.5 2.6 3.5H5.5"/>',
  undated:'<rect x="4" y="6" width="16" height="14" rx="2.5"/><path d="M4 10.5h16M8 4v4M16 4v4M9 15.4h6"/>',
  all:'<path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20"/><g fill="currentColor" stroke="none"><circle cx="5" cy="6.5" r="1.35"/><circle cx="5" cy="12" r="1.35"/><circle cx="5" cy="17.5" r="1.35"/></g>',
  done:'<path d="M4.5 12.5l5 5L19.5 6.5"/>',
  empty:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.5l2.5 2.5 4.5-5.5"/>',
  share:'<path d="M12 15V4.2M8.2 7.6L12 3.8l3.8 3.8"/><path d="M5 12.5V19a1.8 1.8 0 0 0 1.8 1.8h10.4A1.8 1.8 0 0 0 19 19v-6.5"/>',
  import:'<path d="M12 4v10.8M8.2 11L12 14.8l3.8-3.8"/><path d="M5 15.5V19a1.8 1.8 0 0 0 1.8 1.8h10.4A1.8 1.8 0 0 0 19 19v-3.5"/>',
  print:'<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 13.5h10V20H7z"/>',
  template:'<path d="M12 3.5l8 4.2-8 4.2-8-4.2z"/><path d="M4.6 12.2L12 16l7.4-3.8M4.6 16.4L12 20.2l7.4-3.8"/>',
  tools:'<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>',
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
  const b=$("theme-btn"); if(!b) return;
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
/* 要確認を出す日数。nullはその条件を出さない。何日前からは0（当日だけ）、
   何日続いたら・たったらは1から。設定は見る側（自分のファイル）のものを使う。 */
const ALERT_FIELDS=[
  ["unstarted","未着手は、期限の何日前から",7,0],
  ["near","次の一手が空欄・未更新は、期限の何日前から",14,0],
  ["stale","未更新が何日続いたら",7,1],
  ["waiting","返事待ちが何日続いたら",7,1],
  ["noDue","期限なしで何日たったら",14,1]];
function cleanAlerts(raw){
  const out={};
  for(const [key,,def,min] of ALERT_FIELDS){
    out[key]=def;
    if(!raw||typeof raw!=="object"||!(key in raw)) continue;
    const v=raw[key];
    if(v===null||v===""){ out[key]=null; continue; }
    if(typeof v!=="number"&&typeof v!=="string") continue;
    const n=Number(v);
    if(Number.isInteger(n)&&n>=min&&n<=365) out[key]=n;
  }
  return out;
}
function parseData(html,filename){
  const m=String(html).match(/<script[^>]*id="app-data"[^>]*>([\s\S]*?)<\/script>/i);
  if(!m) throw new Error("台帳のデータが見つかりません");
  const d=JSON.parse(m[1]);
  if(!d || typeof d!=="object" || !Array.isArray(d.tasks))
    throw new Error("データの形が違います");
  if(d.kind!=="person") throw new Error("階層版の人のファイルではありません");
  d.id=String(d.id||"");
  d.initialized = d.initialized!==false && !!d.id;
  if(!d.id && filename) d.id="file:"+filename;
  if(!d.initialized && filename) d.name=fileStem(filename);
  if(!d.id) throw new Error("データの形が違います");
  d.name=String(d.name||"担当者");
  d.title=String(d.title||""); d.unit=String(d.unit||"");
  d.managerId=String(d.managerId||""); d.configured=!!d.configured;
  /* 古い requests / accepted は、画面に出さなくても中身を消さない */
  d.templates = (Array.isArray(d.templates)?d.templates:[])
    .filter(x=>x&&typeof x.text==="string").map(x=>({id:String(x.id||""),text:x.text}));
  d.alerts=cleanAlerts(d.alerts);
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
const ME = data.id;
let baseRevision = data.revision;
let peers = {};                 /* id -> {data, file, error}。読めなかった回は前回読めた中身を残す */
let peerIds = [];               /* 専用フォルダから見つけた他の人 */
let discoveryProblems = [];
const peerCache = new Map();    /* ファイル名 -> {sig, result}。大きさと更新時刻が同じなら中身を読み直さない */
const knownByFile = new Map();
let discoveryStats={files:0,read:0,cached:0,people:0};
let dir = null, storedDir = null, connected = false;
let dirty=false, saving=false, saveAgain=false, saveTimer=null, conflict=null;
let lastSavedAt="", lastResult="まだフォルダを選んでいません", bannerMsg="";
let view="today", scope="me", scopeTouched=false, selected="", query="", visible=[];
let tagFilter=[], tagMode="all", tagQuery="", tagsExpanded=false;
let listLimit=200, listLimitContext="", ownSig="";
let lastImport=null;
let pinnedFlow=null;   /* 線から選んだ完了段階を、その絞り込みの間だけ一覧にも出す */
const lingeringDone=new Map();   /* 完了済みだが、今の一覧に10秒だけ残す表示状態 */
/* 4つ目は表示切替の1文字キー。Today / Week / Check / Undated / All / Done。 */
const VIEWS=[["today","今日","today","t"],["week","今週","week","w"],["alert","要確認","alert","c"],["undated","期限なし","undated","u"],["all","すべて","all","a"],["done","完了","done","d"]];

function uid(){ return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10)); }
function nowIso(){ return new Date().toISOString(); }
function el(tag,cls,text){ const n=document.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n; }
function btn(text,cls,fn){ const b=el("button",cls||"btn",text); b.type="button"; b.addEventListener("click",fn); return b; }
function pad(n){ return String(n).padStart(2,"0"); }
function dateStr(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function todayStr(){ return dateStr(new Date()); }
function addDays(s,n){ const d=new Date(s+"T12:00:00"); d.setDate(d.getDate()+n); return dateStr(d); }
function daysBetween(a,b){ return Math.round((new Date(b+"T12:00:00")-new Date(a+"T12:00:00"))/86400000); }
function fmtDate(s){ return fmtDue(s); }
/* 一覧は期限順なので、期限は件名より先に置く。年が違う時だけ年も出す。 */
function fmtDue(s){
  if(!s) return "期限なし";
  const d=new Date(s+"T12:00:00"), p=s.split("-");
  const base=(d.getFullYear()!==new Date().getFullYear()?p[0]+"/":"")+Number(p[1])+"/"+Number(p[2]);
  return base+"("+"日月火水木金土"[d.getDay()]+")";
}
/* 一覧の要確認理由は、左の期限欄で分かることを繰り返さない短い形。判定は reasons() のまま。 */
function rowReasons(t){
  const undatedView=!query&&view==="undated"&&!tagFilter.length;
  return reasons(t).flatMap(r=>{
    let m;
    if(/^期限を\d+日超過$/.test(r)) return []; /* 何日超過かは期限欄に出す */
    if(m=r.match(/^期限なしで(\d+)日$/)) return undatedView?[]:[m[1]+"日経過"];
    if(r==="今日が期限で未着手"||/^期限まで\d+日で未着手$/.test(r)) return ["未着手"];
    if(m=r.match(/^期限が近いのに(\d+)日未更新$/)) return ["未更新"+m[1]+"日"];
    if(r==="期限が近いのに次の一手が空欄") return ["次の一手なし"];
    return [r.replace(/^返事待ち (\d+日)$/,"返事待ち$1")];
  });
}
function fmtTime(iso){ if(!iso)return "—"; const d=new Date(iso); if(isNaN(d))return iso;
  return d.getFullYear()+"/"+pad(d.getMonth()+1)+"/"+pad(d.getDate())+" "+pad(d.getHours())+":"+pad(d.getMinutes()); }
function dateOfIso(iso){ const d=new Date(iso); return isNaN(d)?todayStr():dateStr(d); }
function fileOf(id){
  if(id===ME) return OWN_FILE;
  const p=peers[id]; if(p&&p.file) return p.file;
  return String(id||"").startsWith("file:") ? String(id).slice(5) : String(id||"");
}
function personData(id){ return id===ME ? data : (peers[id]&&peers[id].data) || null; }
function nameOf(id){ const d=personData(id); return (d&&d.name) || fileStem(fileOf(id)) || "—"; }
function labelOf(id){ const d=personData(id); return nameOf(id)+((d&&d.title&&d.title!==d.name)?"（"+d.title+"）":""); }
function avatar(id){
  const name=nameOf(id); let h=0;
  for(const ch of String(id)) h=(h*31+ch.codePointAt(0))>>>0;
  const a=el("span","avatar p-c"+(h%8),[...name][0]||"?"); a.title=labelOf(id); return a;
}
function allIds(){ return [ME,...peerIds]; }
function parentMap(){
  const ids=new Set(allIds()), map=new Map();
  for(const id of ids){ const d=personData(id), m=d?d.managerId:""; map.set(id,(m&&m!==id&&ids.has(m))?m:""); }
  const cyclic=new Set();
  for(const id of ids){
    const seen=new Map(); let x=id;
    while(x && !seen.has(x)){ seen.set(x,seen.size); x=map.get(x)||""; }
    if(x && seen.has(x)){ let y=x; do{ cyclic.add(y); y=map.get(y)||""; }while(y&&y!==x); }
  }
  for(const id of cyclic) map.set(id,"");
  return map;
}
function orgProblems(){
  const ids=new Set(allIds()), out=[], cyclic=new Set();
  for(const id of ids){
    const d=personData(id); if(!d) continue;
    if(d.managerId===id) out.push(nameOf(id)+"：直属の上司が自分になっています");
    else if(d.managerId&&!ids.has(d.managerId)) out.push(nameOf(id)+"：直属の上司のファイルが見つかりません");
    const seen=new Set(); let x=id;
    while(x&&ids.has(x)&&!seen.has(x)){ seen.add(x); x=(personData(x)||{}).managerId||""; }
    if(x&&seen.has(x)) cyclic.add(x);
  }
  if(cyclic.size) out.push("上司の指定が循環している人がいます。その輪は階層から外して表示しています");
  return out;
}
function directReports(id,map){ map=map||parentMap(); return allIds().filter(x=>map.get(x)===id); }
function descendants(id,map){
  map=map||parentMap(); const out=[], seen=new Set([id]), q=directReports(id,map);
  while(q.length){ const x=q.shift(); if(seen.has(x)) continue; seen.add(x); out.push(x); q.push(...directReports(x,map)); }
  return out;
}
/* 集計カードでは一本道を畳む。課長→課長補佐1人→係長4人なら、課長には4係が見える。
   これは見せ方だけの話で、書くのは本人だけ。 */
function effectiveChildren(id,map){
  map=map||parentMap();
  let children=directReports(id,map);
  while(children.length===1){
    const next=directReports(children[0],map);
    if(!next.length) break;
    children=next;
  }
  return children;
}
/* ---------- 中身の集め方。書くのは自分のファイルだけ ---------- */
function tasksOf(id){ const d=personData(id); return d ? d.tasks.map(t=>({kind:"task",owner:id,t})) : []; }
function myTasks(){ return tasksOf(ME); }
function ownersForScope(){
  const desc=descendants(ME);
  if(scope==="direct") return directReports(ME);
  if(scope==="subtree") return desc;
  if(scope.startsWith("branch:")){ const id=scope.slice(7); return desc.includes(id)?[id,...descendants(id)]:[ME]; }
  if(scope.startsWith("person:")){ const id=scope.slice(7); return (id===ME||desc.includes(id))?[id]:[ME]; }
  return [ME];
}
function scopedTasks(){ return ownersForScope().flatMap(tasksOf); }
/* 数か月先の仕事は静かに寝かせ、期限が近づいてから拾う。
   日数は自分の設定（data.alerts）。空欄（null）の条件は出さず、期限切れだけはいつも出す。 */
function reasons(t){
  if(t.status==="完了") return [];
  const today=todayStr(), out=[], a=data.alerts;
  const waiting=t.status==="返事待ち"
    ? daysBetween(dateOfIso(t.statusChangedAt||t.updatedAt||t.createdAt),today) : 0;
  const waitingDue=a.waiting!==null&&t.status==="返事待ち"&&waiting>=a.waiting;
  if(!t.due){
    if(waitingDue) out.push("返事待ち "+waiting+"日");
    const d=daysBetween(dateOfIso(t.createdAt),today);
    if(a.noDue!==null&&d>=a.noDue) out.push("期限なしで"+d+"日");
    return out;
  }
  const until=daysBetween(today,t.due);
  if(until<0){
    out.push("期限を"+(-until)+"日超過");
    if(waitingDue) out.push("返事待ち "+waiting+"日");
    return out;
  }
  if(a.unstarted!==null&&until<=a.unstarted && t.status==="未着手")
    out.push(until===0 ? "今日が期限で未着手" : "期限まで"+until+"日で未着手");
  if(waitingDue && until<30) out.push("返事待ち "+waiting+"日");
  if(a.near!==null&&until<=a.near){
    const stale=daysBetween(dateOfIso(t.updatedAt||t.createdAt),today);
    if(a.stale!==null&&stale>=a.stale) out.push("期限が近いのに"+stale+"日未更新");
    if(!String(t.nextAction||"").trim()) out.push("期限が近いのに次の一手が空欄");
  }
  return out;
}
function inView(t,v){
  const today=todayStr();
  if(v==="done") return t.status==="完了";
  if(t.status==="完了") return false;
  if(v==="all") return true;
  if(v==="alert") return reasons(t).length>0;
  if(v==="undated") return !t.due;   /* 期限なしは一覧の底に沈むので、左に常時1行置く。嘘の期限は入れない */
  if(v==="today") return !!t.due && t.due<=today;
  if(v==="week") return !!t.due && t.due<=addDays(today,6);
  return true;
}
function tagsOf(x){ return x.t.tags||[]; }
function matches(x){
  if(!query) return true;
  const t=x.t;
  const hay=[t.title,...tagsOf(x),...tagsOf(x).map(s=>"#"+s),t.nextAction,t.status,nameOf(x.owner)]
    .join("\n").toLowerCase();
  return hay.includes(query.toLowerCase());
}
function sortItems(list){
  return list.slice().sort((a,b)=>
    String(a.t.due||"9999-12-31").localeCompare(String(b.t.due||"9999-12-31")) ||
    String(a.t.createdAt).localeCompare(String(b.t.createdAt)));
}
function commit(keepDetail){
  dirty=true;
  lastResult = connected ? "変更あり。自動保存を待っています" : "変更あり。フォルダを選ぶと保存されます";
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
  if(query||view==="done") return; /* 検索では完了も残るので、消えて戻る演出をしない */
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
function tagHue(name){
  let h=0; for(const c of String(name||"")) h=(h*31+c.charCodeAt(0))>>>0;
  /* fmix32 で攪拌してから色相にする。素朴な % のままだと日本語タグで特定色に寄る */
  h^=h>>>16; h=Math.imul(h,0x85ebca6b); h^=h>>>13; h=Math.imul(h,0xc2b2ae35); h^=h>>>16;
  return (h>>>0)%360;
}
function tagColored(node,name){ node.classList.add("tagc"); node.style.setProperty("--th",String(tagHue(name))); return node; }
function tagCounts(list){
  const m=new Map();
  for(const x of list) if(x.t.status!=="完了")
    for(const n of (x.t.tags||[])) m.set(n,(m.get(n)||0)+1);
  return [...m.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"ja"));
}
function allTags(){ return tagCounts(scopedTasks()); }
function hasTag(x,name){ return tagsOf(x).some(s=>s.toLowerCase()===String(name).toLowerCase()); }
function tagPicked(name){ return tagFilter.some(s=>s.toLowerCase()===String(name).toLowerCase()); }
function toggleTagFilter(name){
  const wasSearching=!!query; clearSearch();
  tagFilter = wasSearching ? [name]
    : tagPicked(name) ? tagFilter.filter(s=>s.toLowerCase()!==String(name).toLowerCase()) : tagFilter.concat(name);
  if(!tagFilter.length) tagMode="all";
  view="all";   /* 表示とタグは排他。タグでは期限や要確認の条件を重ねない */
  render();
}
function clearTagFilter(){ tagFilter=[]; tagMode="all"; view="all"; }
function clearSearch(){ query=""; const i=$("search"); if(i) i.value=""; }
function matchesTagFilter(x){
  if(!tagFilter.length) return true;
  return tagMode==="any" ? tagFilter.some(n=>hasTag(x,n)) : tagFilter.every(n=>hasTag(x,n));
}
/* 上部の件数は全件ではなく、今の見る範囲・表示・タグ・検索の中だけ。 */
function inCurrentCondition(x){
  if(query) return matches(x); /* 検索は今の見る範囲の中で、分類とタグを越える */
  if(!matchesTagFilter(x)) return false;
  return tagFilter.length ? x.t.status!=="完了" : inView(x.t,view);
}
function pruneTagFilter(tags){
  const alive=new Map(tags.map(([n])=>[n.toLowerCase(),n]));
  /* 完了で件数が0になったタグでも、行が残る10秒間は絞り込みを崩さない */
  for(const id of lingeringDone.keys()){
    const t=data.tasks.find(s=>s.id===id);
    for(const n of (t&&t.tags||[])) if(!alive.has(n.toLowerCase())) alive.set(n.toLowerCase(),n);
  }
  /* 全部終わった案件でも、選んでいる間は線と絞り込みを残す */
  for(const x of scopedTasks()) for(const n of (x.t.tags||[]))
    if(tagFilter.some(v=>v.toLowerCase()===n.toLowerCase())&&!alive.has(n.toLowerCase())) alive.set(n.toLowerCase(),n);
  tagFilter=tagFilter.map(n=>alive.get(n.toLowerCase())).filter(Boolean);
  if(!tagFilter.length) tagMode="all";
}
function tagChip(name){
  const on=!query&&tagPicked(name);
  const b=tagColored(el("button","tag"+(on?" picked":""),"#"+name),name); b.type="button";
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
      b.append(tagColored(el("span","hash","#"),name),el("span","tagname",name),el("span","n",String(n)));
      b.addEventListener("mousedown",e=>{ e.preventDefault(); add([name]); });
      menu.append(b);
    }
    wrap.append(menu);
  }
  function paint(){
    box.textContent="";
    for(const name of tags){
      const c=tagColored(el("span","chip"),name);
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
  syncLingeringDone(); renderSide(); pruneTagFilter(allTags());
  renderNav(); renderTags(); renderHead(); renderList(); renderFoot();
  if(!keepDetail) renderDetail();
}
function renderSide(){
  const box=$("who-box"); box.textContent="";
  const row=el("div","peoplerow");
  row.append(avatar(ME),el("b","whoname",labelOf(ME)),btn("設定","namebtn",()=>openProfile(false)));
  box.append(row);
  if(data.unit) box.append(el("small","",data.unit));
  const sb=$("scope-box"); sb.textContent="";
  const direct=directReports(ME), desc=descendants(ME);
  if(!desc.length){ scope="me"; return; } /* 部下がいなければ「自分」だけの選択肢を出さない */
  const scopeLabel=el("small","","見る範囲"); scopeLabel.append(el("kbd","","S")); sb.append(scopeLabel);
  const sc=document.createElement("select"); sc.id="scope-select"; sc.setAttribute("aria-label","見る範囲");
  const opts=[["me","自分"]];
  if(direct.length) opts.push(["direct","直属"],["subtree","配下全部（"+desc.length+"人）"]);
  for(const id of effectiveChildren(ME)) opts.push(["branch:"+id,nameOf(id)+"の配下"]);
  /* カードや人検索で掘った先は、直属でなくても選択肢に残す */
  if((scope.startsWith("branch:")||scope.startsWith("person:")) && !opts.some(([v])=>v===scope)){
    const id=scope.slice(7);
    if(desc.includes(id)) opts.push([scope,scope.startsWith("branch:")?nameOf(id)+"の配下":"人："+labelOf(id)]);
  }
  if(!opts.some(([v])=>v===scope)) scope="me";
  for(const [v,label] of opts){ const o=el("option","",label); o.value=v; o.selected=v===scope; sc.append(o); }
  sc.addEventListener("change",()=>{ scope=sc.value; scopeTouched=true; render(); });
  sb.append(sc);
  if(desc.length){
    /* 部全体では100人超をプルダウンに並べない。名前・所属・ファイル名で探す */
    const search=textInput("","person-search","search");
    search.placeholder="配下の人を探す"; search.setAttribute("list","person-options");
    search.setAttribute("aria-label","配下の人を探す");
    const dl=document.createElement("datalist"); dl.id="person-options";
    const byLabel=new Map();
    for(const id of desc){
      const d=personData(id)||{};
      const label=labelOf(id)+((d.unit)?" ／ "+d.unit:"")+" ／ "+fileStem(fileOf(id));
      byLabel.set(label,id);
      const o=document.createElement("option"); o.value=label; dl.append(o);
    }
    search.addEventListener("change",()=>{
      const id=byLabel.get(search.value);
      if(id){ scope="person:"+id; scopeTouched=true; render(); }
    });
    sb.append(search,dl);
  }
}
function openProfile(first){
  modal(m=>{
    m.append(el("h2","",first?"最初に、自分のことを決める":"自分の設定"));
    m.append(el("p","","持つのは直属の上司だけです。役職名で権限は決めません。最上位の人は「上司なし」にしてください。"));
    const name=textInput(data.name,"p-name"), title=textInput(data.title,"p-title"), unit=textInput(data.unit,"p-unit");
    title.placeholder="部長、課長、課長補佐、係長、係員など"; unit.placeholder="任意";
    const mgr=document.createElement("select"); mgr.id="p-manager";
    const none=el("option","","上司なし（最上位）"); none.value=""; mgr.append(none);
    const desc=new Set(descendants(ME));
    for(const id of peerIds.filter(id=>!desc.has(id))){
      const o=el("option","",labelOf(id)+((personData(id).unit)?" ／ "+personData(id).unit:""));
      o.value=id; o.selected=id===data.managerId; mgr.append(o);
    }
    m.append(field("表示名",name),field("役職",title),field("所属",unit),field("直属の上司",mgr));
    if(!connected) m.append(el("div","note","上司は、専用フォルダを選んだあとに選べます。"));
    const alertInputs={};
    if(!first){
      m.append(el("h3","alerthead","要確認を出すタイミング"));
      for(const [key,label,,min] of ALERT_FIELDS){
        const i=textInput(data.alerts[key]===null?"":String(data.alerts[key]),"p-alert-"+key);
        i.inputMode="numeric"; i.autocomplete="off"; i.dataset.min=String(min);
        i.addEventListener("input",()=>i.setCustomValidity(""));
        alertInputs[key]=i;
        const row=el("div","alertrow");
        row.append(el("label","",label),i,el("span","","日"));
        m.append(row);
      }
      m.append(el("div","note","期限切れはいつも出ます。空欄にした条件は出ません。"));
      m.append(el("h3","alerthead","データ"));
      const ex=btn("データを書き出す","btn",exportData); ex.id="export-data-btn"; m.append(ex);
      m.append(el("div","note","タスクや型など、このファイルの中身をそのまま保存します。"));
    }
    const a=el("div","actions");
    const saveProfile=()=>{
      const v=name.value.trim(); if(!v){ name.focus(); return; }
      const alerts={...data.alerts};
      for(const [key,, ,min] of ALERT_FIELDS){
        const i=alertInputs[key]; if(!i) continue;
        const s=i.value.trim();
        if(!s){ alerts[key]=null; continue; }
        const n=/^\d+$/.test(s)?Number(s):NaN;
        if(!Number.isInteger(n)||n<min||n>365){
          i.setCustomValidity(min+"から365までの整数を入れるか、空欄にしてください。");
          i.reportValidity(); i.focus(); return;
        }
        alerts[key]=n;
      }
      data.name=v; data.title=title.value.trim(); data.unit=unit.value.trim();
      data.managerId=mgr.value; data.configured=true; data.alerts=alerts; scope="me"; scopeTouched=false;
      document.title="Task Folder - "+data.name; closeModal(); commit();
    };
    a.append(btn(first?"あとで":"やめる","btn",closeModal),btn("保存する","btn primary",saveProfile));
    submitOnCtrlEnter(m,saveProfile);
    m.append(a); name.focus();
  });
}
function selectView(v){ clearSearch(); tagFilter=[]; tagMode="all"; view=v; render(); }
function renderNav(){
  const nav=$("nav"); nav.textContent="";
  for(const [v,label,ic,key] of VIEWS){
    const b=el("button","item"+(!query&&!tagFilter.length&&v===view?" on":"")); b.type="button"; b.dataset.view=v;
    b.title=label+"（"+key.toUpperCase()+"）";
    const disc=el("span","disc "+v); disc.append(svgIcon(ic,16));
    b.append(disc,document.createTextNode(label));
    const n=scopedTasks().filter(x=>inView(x.t,v)&&matches(x)).length;
    b.append(el("kbd","key",key.toUpperCase()),
      el("span","n"+(v==="alert"&&n?" alert":""),String(n)));
    b.addEventListener("click",()=>selectView(v));
    nav.append(b);
  }
}
function renderTags(){
  const box=$("tag-section"); box.textContent="";
  pruneTagFilter(allTags());
  const tags=query?tagCounts(scopedTasks().filter(matches)):allTags();
  if(!tags.length) return;
  const tagLabel=el("div","navlabel","タグ"); tagLabel.append(el("kbd","","F")); box.append(tagLabel);
  if(tags.length>12){
    const search=textInput(tagQuery,"tag-search","search");
    search.placeholder="タグを探す"; search.setAttribute("aria-label","タグを探す");
    search.addEventListener("input",()=>{
      tagQuery=search.value;
      const at=search.selectionStart; renderTags();
      const next=$("tag-search"); if(next){ next.focus(); next.setSelectionRange(at,at); }
    });
    box.append(search);
  }
  const q=tagQuery.trim().replace(/^#+/,"").toLowerCase();
  const matched=q ? tags.filter(([n])=>n.toLowerCase().includes(q)) : tags;
  /* 部全体ではタグが何十種類にもなる。普段は多い順に12個と選択中だけ出し、道具を埋めない */
  const shown=(q||tagsExpanded) ? matched
    : matched.filter(([n],i)=>i<12||tagPicked(n));
  const nav=el("nav"); nav.id="tag-nav";
  for(const [name,n] of shown){
    const b=el("button","item"+(!query&&tagPicked(name)?" on":"")); b.type="button"; b.dataset.tag=name;
    b.setAttribute("aria-pressed",String(!query&&tagPicked(name)));
    b.append(tagColored(el("span","hash","#"),name),el("span","tagname",name),el("span","n",String(n)));
    b.addEventListener("click",()=>toggleTagFilter(name));
    nav.append(b);
  }
  box.append(nav);
  if(!q && tags.length>12)
    box.append(btn(tagsExpanded?"タグをたたむ":"他"+(tags.length-shown.length)+"種類のタグ","tagmorebtn",
      ()=>{ tagsExpanded=!tagsExpanded; renderTags(); }));
  else if(q && !matched.length) box.append(el("div","tagnone","合うタグはありません"));
}
/* タグは数が増えるので、Fで開いて打って絞り、↑↓とEnterで選ぶ。Enterは複数選べるよう開いたまま。 */
function openTagPicker(){
  const tags=allTags(); if(!tags.length) return;
  let cursor=0, shown=tags;
  modal(m=>{
    m.append(el("h2","","タグで絞る"));
    const q=textInput("","tag-pick-q","search"); q.placeholder="タグを探す"; q.autocomplete="off";
    q.setAttribute("aria-label","タグを探す");
    const list=el("div","tagpick"); list.id="tag-pick-list";
    m.append(field("タグ",q),list,
      el("div","note","↑↓で選び、Enterで付け外し。Escで閉じます。"));
    function paint(){
      const s=q.value.trim().replace(/^#+/,"").toLowerCase();
      shown=s?tags.filter(([n])=>n.toLowerCase().includes(s)):tags;
      cursor=Math.max(0,Math.min(shown.length-1,cursor));
      list.textContent="";
      if(!shown.length){ list.append(el("div","tagnone","合うタグはありません")); return; }
      shown.forEach(([name,n],i)=>{
        const b=el("button","item"+(i===cursor?" cursor":"")); b.type="button"; b.dataset.tag=name;
        b.setAttribute("aria-pressed",String(!query&&tagPicked(name)));
        b.append(el("span","checkmark",tagPicked(name)?"✓":""),
          tagColored(el("span","hash","#"),name),el("span","tagname",name),el("span","n",String(n)));
        b.addEventListener("click",()=>{ cursor=i; toggleTagFilter(name); paint(); q.focus(); });
        list.append(b);
      });
      const cur=list.children[cursor]; if(cur) cur.scrollIntoView({block:"nearest"});
    }
    q.addEventListener("input",()=>{ cursor=0; paint(); });
    q.addEventListener("keydown",e=>{
      if(e.isComposing||e.keyCode===229) return;
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){
        e.preventDefault(); cursor+=e.key==="ArrowDown"?1:-1; paint();
      }else if(e.key==="Enter"&&shown[cursor]){
        e.preventDefault(); toggleTagFilter(shown[cursor][0]); paint();
      }
    });
    paint(); q.focus();
  });
}
function peerProblems(){
  return [...new Set([...discoveryProblems,
    ...Object.values(peers).filter(p=>p&&p.error).map(p=>p.file+"："+p.error),...(connected?orgProblems():[])])];
}
function renderHead(){
  const label=query ? "検索結果" : tagFilter.length
    ? "#"+tagFilter[0]+(tagFilter.length>1?" ほか"+(tagFilter.length-1)+"タグ":"")
    : (VIEWS.find(v=>v[0]===view)||[])[1]||"";
  const h=$("view-title"); h.textContent=label; h.className=(query||tagFilter.length)?"v-all":"v-"+view;
  const d=new Date();
  $("today-label").textContent=(d.getMonth()+1)+"月"+d.getDate()+"日("+"日月火水木金土"[d.getDay()]+")";
  const rest=scopedTasks().filter(x=>x.t.status!=="完了"&&matches(x)); /* 要確認カード用 */
  const shownRest=scopedTasks().filter(x=>x.t.status!=="完了"&&inCurrentCondition(x));
  const late=shownRest.filter(x=>x.t.due&&x.t.due<todayStr()).length;
  if(query){
    const found=scopedTasks().filter(matches), done=found.length-shownRest.length;
    $("summary").textContent=found.length+" 件（残り "+shownRest.length+" 件・完了 "+done+" 件）";
  } else $("summary").textContent="残り "+shownRest.length+" 件 ／ 期限切れ "+late+" 件";
  const bn=$("banner"); bn.textContent="";
  const msgs=[];
  if(bannerMsg) msgs.push(bannerMsg);
  msgs.push(...peerProblems());
  for(const s of msgs){ const b=el("div","banner",s); bn.append(b); }
  if(!data.initialized) bn.append(carryoverGuide());
  if(!connected && OWN_FILE!==TEMPLATE_FILE) bn.append(connectGuide());
  if(lastImport){
    const b=el("div","banner imported");
    b.append(el("span","",lastImport.count+"件を取り込みました。"));
    const u=btn("まとめて取り消す","btn",undoLastImport); u.id="import-undo";
    const x=btn("×","banner-close",()=>{ lastImport=null; render(); });
    x.setAttribute("aria-label","閉じる");
    b.append(u,x); bn.append(b);
  }
  const f=$("filter"); f.textContent="";
  if(!query&&tagFilter.length){
    const bar=el("div","filterbar"); bar.append(el("span","","絞り込み中"));
    for(const n of tagFilter){
      const c=tagColored(el("span","chip"),n); c.append(document.createTextNode("#"+n));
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
    if(tagFilter.length===1 && scopedTasks().some(x=>hasTag(x,tagFilter[0]))){
      const tb=btn("この並びを型にする","btn",()=>openTemplateEditor(parseTemplateText(templateTextFromTag(tagFilter[0])),"tag"));
      tb.id="tag-to-template"; bar.append(tb);
    }
    bar.append(btn("全部解除","btn",()=>{ clearTagFilter(); render(); }));
    f.append(bar);
  }
  const cards=$("cards"); cards.textContent="";
  if(!query&&tagFilter.length===1) renderFlows(cards);
  if(!query&&view==="alert"&&!tagFilter.length){
    const today=todayStr();
    const c=el("div","cards");
    const defs=[["期限切れ",rest.filter(x=>x.t.due&&x.t.due<today).length,true],
                ["期限まで7日以内",rest.filter(x=>x.t.due&&daysBetween(today,x.t.due)>=0&&daysBetween(today,x.t.due)<=7).length,false],
                [data.alerts.waiting===null?"返事待ち":"返事待ち"+data.alerts.waiting+"日以上",rest.filter(x=>reasons(x.t).some(r=>r.startsWith("返事待ち"))).length,false],
                ["要確認",rest.filter(x=>reasons(x.t).length>0).length,false]];
    for(const [l,n,al] of defs){ const k=el("div","card"+(al&&n?" alert":"")); k.append(el("span","",l),el("b","",String(n))); c.append(k); }
    cards.append(c);
    const root=scope.startsWith("branch:")?scope.slice(7):scope.startsWith("person:")?scope.slice(7):ME;
    const children=effectiveChildren(root);
    if(children.length){
      const bd=el("div","breakdown");
      for(const id of children){
        const mine=[id,...descendants(id)].flatMap(tasksOf);
        const al=mine.filter(x=>inView(x.t,"alert")).length;
        const b=el("button","personstat"); b.type="button"; b.dataset.person=id; b.dataset.branch=id;
        b.title=nameOf(id)+"の配下を見る";
        b.append(avatar(id),document.createTextNode(nameOf(id)+" "),el("span","","要確認 "),
                 el("b",al?"":"zero",String(al)),el("span",""," 残り"+mine.filter(x=>x.t.status!=="完了").length));
        b.addEventListener("click",()=>{ scope="branch:"+id; scopeTouched=true; render(); });
        bd.append(b);
      }
      cards.append(bd);
    }
  }
}
function currentItems(){
  syncLingeringDone();
  const list = query ? scopedTasks().filter(matches)
    : (tagFilter.length ? scopedTasks().filter(x=>x.t.status!=="完了")
      : scopedTasks().filter(x=>inView(x.t,view))).filter(matchesTagFilter);
  const seen=new Set(list.map(keyOf));
  for(const id of query?[]:lingeringDone.keys()){
    const t=data.tasks.find(s=>s.id===id);
    if(!t||t.status!=="完了"){ clearLingeringDone(id); continue; }
    const x={kind:"task",owner:ME,t};
    if(!seen.has(keyOf(x))) list.push(x);
  }
  if(!query && pinnedFlow && pinnedFlow.context===listContext() && !seen.has(pinnedFlow.key)){
    const x=scopedTasks().find(v=>keyOf(v)===pinnedFlow.key);
    if(x&&matchesTagFilter(x)) list.push(x);
  }
  /* 検索では古い完了が未完了を押し出さないよう、未完了を先に置く。 */
  return query ? [...sortItems(list.filter(x=>x.t.status!=="完了")),
                  ...sortItems(list.filter(x=>x.t.status==="完了"))] : sortItems(list);
}
function keyOf(x){ return x.kind+":"+x.owner+":"+x.t.id; }
function renderList(){
  const box=$("list"); box.textContent="";
  visible=currentItems();
  if(!visible.some(x=>keyOf(x)===selected)) selected = visible.length?keyOf(visible[0]):"";
  if(!visible.length){
    const e=el("div","empty");
    const disc=el("div","disc"); disc.append(svgIcon("empty",30)); e.append(disc);
    e.append(el("div","", query ? "合うタスクはありません。" : tagFilter.length ? "選んだタグに合うものはありません。"
      : view==="alert" ? "要確認はありません。" : view==="undated" ? "期限なしのタスクはありません。"
      : "ここには何もありません。"));
    if(!query&&tagFilter.length) e.append(btn("絞り込みを解除","btn",()=>{clearTagFilter();render();}));
    box.append(e); return;
  }
  /* 部全体の配下全部は数千件になる。件数は正しく出し、行はまず200件だけ描く */
  const ctx=listContext();
  if(ctx!==listLimitContext){ listLimitContext=ctx; listLimit=200; }
  for(const x of visible.slice(0,listLimit)) box.append(rowNode(x));
  if(visible.length>listLimit){
    const more=btn("さらに"+Math.min(200,visible.length-listLimit)+"件（全"+visible.length+"件）","btn morerows",
      ()=>{ listLimit+=200; renderList(); });
    box.append(more);
  }
}
function rowNode(x){
  const t=x.t, lingering=lingeringDone.get(t.id), today=todayStr();
  const row=el("div","row"+(keyOf(x)===selected?" sel":"")+(t.status==="完了"?" done-row":"")
    +(lingering?" lingering-done":"")+(lingering&&lingering.leaving?" leaving":""));
  row.dataset.key=keyOf(x); row.dataset.id=t.id;
  row.addEventListener("click",()=>{ selected=keyOf(x); render(); });
  const lead=el("div","rowlead");
  if(x.owner===ME){
    const c=el("button","check"+(t.status==="完了"?" done":""),t.status==="完了"?"✓":""); c.type="button";
    c.title=t.status==="完了"?"未完了に戻す":"完了にする";
    c.addEventListener("click",e=>{ e.stopPropagation(); selected=keyOf(x); toggleDone(t); });
    lead.append(c);
  } else lead.append(avatar(x.owner));
  row.append(lead);
  /* 期限が並び順そのものなので、固定幅で件名の前に置く。 */
  const undatedRow=!query&&view==="undated"&&!tagFilter.length&&!t.due;
  const until=t.due?daysBetween(today,t.due):null;
  const late=until!==null&&until<0&&t.status!=="完了";
  const due=el("div","due"+(!t.due?" undated":"")+(late?" late":""));
  due.append(el("b","",fmtDue(t.due)));
  if(undatedRow){
    const d=Math.max(0,daysBetween(dateOfIso(t.createdAt),today));
    due.append(el("span","",d+"日経過"));
  } else if(late) due.append(el("span","late-note",(-until)+"日超過"));
  else if(until===0&&t.status!=="完了") due.append(el("span","soon","今日"));
  else if(until===1&&t.status!=="完了") due.append(el("span","soon","明日"));
  row.append(due);
  const main=el("div","rowmain");
  main.append(el("div","ttl",t.title));
  const sub=el("div","sub");
  const rs=!query&&view==="done"?[]:rowReasons(t);
  if(rs.length) sub.append(el("span","reason",rs.join(" ／ ")+"　"));
  if(t.nextAction) sub.append(el("span","next","次："+t.nextAction));
  const bits=[];
  /* 状態は1か所だけ。要確認の札に状態が出ている時は重ねない。 */
  if(!rs.some(r=>r.includes(t.status))) bits.push(t.status);
  if(x.owner!==ME) bits.push("担当 "+labelOf(x.owner));
  if(bits.length) sub.append(document.createTextNode((t.nextAction?"　":"")+bits.join("　")));
  main.append(sub); row.append(main);
  const tags=tagsOf(x);
  if(tags.length){ const tw=el("div","rowtags"); tags.slice(0,3).forEach(n=>tw.append(tagChip(n)));
    if(tags.length>3) tw.append(el("span","tagmore","+"+(tags.length-3))); row.append(tw); }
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
/* 日付はYYYYMMDDが主。1218（今日以降で最初に来る12月18日）と+7（7日後）も受ける。 */
function dateInput(value,id){
  const i=textInput(String(value||"").replace(/-/g,""),id);
  i.placeholder="20261218"; i.autocomplete="off"; i.maxLength=10;
  i.addEventListener("input",()=>{ i.setCustomValidity(""); paintDateNote(i,""); });
  i.addEventListener("blur",()=>{ const out=parseYmd(i.value);
    if(out){ i.value=out.replace(/-/g,""); paintDateNote(i,out); } });
  setTimeout(()=>paintDateNote(i,parseYmd(i.value)),0);
  return i;
}
function paintDateNote(i,out){
  if(!i.parentNode) return;
  let n=i.nextElementSibling;
  if(!n||!n.classList.contains("date-weekday")){ n=el("div","date-weekday"); i.after(n); }
  n.textContent=out?fmtFullDate(out):"";
}
function validDate(y,mo,d){
  const x=new Date(y,mo-1,d);
  return x.getFullYear()===y&&x.getMonth()===mo-1&&x.getDate()===d
    ? y+"-"+pad(mo)+"-"+pad(d) : "";
}
function parseYmd(v){
  const s=String(v||"").trim(); let m;
  if(m=s.match(/^(\d{4})[-\/]?(\d{2})[-\/]?(\d{2})$/)) return validDate(+m[1],+m[2],+m[3]);
  if(m=s.match(/^(\d{2})(\d{2})$/)){
    const today=todayStr(), y=new Date().getFullYear();
    for(let k=0;k<=8;k++){ const out=validDate(y+k,+m[1],+m[2]); if(out&&out>=today) return out; }
    return "";
  }
  if(m=s.match(/^\+(\d{1,4})$/)) return +m[1]<=3650 ? addDays(todayStr(),+m[1]) : "";
  return "";
}
function readDateInput(i){
  const v=i.value.trim(); if(!v) return "";
  const out=parseYmd(v);
  if(!out){ i.setCustomValidity("日付は20261218、1218、+7の形で、実在する日を入れてください。");
    i.reportValidity(); i.focus(); return null; }
  i.value=out.replace(/-/g,""); paintDateNote(i,out);
  return out;
}
function renderDetail(){
  const box=$("detail"); box.textContent="";
  const x=visible.find(v=>keyOf(v)===selected);
  if(!x){ const n=el("div","none"); const d=el("div","disc"); d.append(svgIcon("empty",26));
    n.append(d,el("div","","左の一覧から選んでください。")); box.append(n); return; }
  return x.owner===ME ? detailTaskMine(box,x) : detailTaskReadOnly(box,x);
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
  const due=dateInput(t.due,"d-due");
  due.addEventListener("change",()=>{ const v=readDateInput(due); if(v===null) return; t.due=v; t.updatedAt=nowIso(); commit(true); });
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
  box.append(el("div","note","更新 "+fmtTime(t.updatedAt)));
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
  for(const [l,v] of [["期限",fmtFullDate(t.due)],["次の一手",t.nextAction||"（空欄）"],
                      ["記録",fmtTime(t.createdAt)],["更新",fmtTime(t.updatedAt)]])
    box.append(field(l,el("div","ro",v)));
  box.append(el("div","note","この台帳は担当者のものです。滞っていたら、声をかけてください。"));
}
function renderFoot(){
  const f=$("save-foot"); f.textContent="";
  const s=el("div","saved "+(conflict?"err":dirty?"dirty":connected?"ok":""));
  s.append(el("i"),document.createTextNode(conflict?"別の画面で更新されています":dirty?"未保存の変更あり":connected?"保存済み":storedDir?"フォルダ未許可":"フォルダ未選択"));
  f.append(s);
  if(lastSavedAt) f.append(el("div","","最終保存 "+fmtTime(lastSavedAt)));
  f.append(el("div","",lastResult));
  $("connect-btn").textContent = connected ? "読み直す" : storedDir ? "前回のフォルダを許可する" : "フォルダを選ぶ";
}

/* ---------- ダイアログ ---------- */
let modalReturn=null;
function modal(build){
  if(!$("overlay")) modalReturn=document.activeElement;
  const o0=$("overlay"); if(o0) o0.remove();
  const o=el("div","overlay"); o.id="overlay";
  const m=el("div","modal"); o.append(m);
  o.addEventListener("mousedown",e=>{ if(e.target===o) closeModal(); });
  $("modal-root").append(o); build(m);
  return m;
}
function closeModal(){
  const o=$("overlay"); if(!o) return; o.remove();
  if(modalReturn&&modalReturn.isConnected&&modalReturn.focus) modalReturn.focus();
  modalReturn=null;
}
/* ダイアログのどこにいても Ctrl+Enter（Macは Cmd+Enter も）で登録。
   捕捉段階で止めるので、タグ欄の Enter 確定や件名の Enter と二重には走らない。
   タグ欄の未確定の文字は getTags() が拾う。IME変換中は暴発させない。 */
function submitOnCtrlEnter(m,add){
  m.addEventListener("keydown",e=>{
    if(e.key!=="Enter"||!(e.ctrlKey||e.metaKey)) return;
    if(e.isComposing||e.keyCode===229) return;
    e.preventDefault(); e.stopPropagation(); add();
  },true);
}
function openNew(){
  modal(m=>{
    m.append(el("h2","","新しいタスク"));
    const title=textInput("","n-title"); title.placeholder="件名";
    const due=dateInput("","n-due");
    const next=textInput("","n-next"); next.placeholder="最初にやること";
    const te=tagEditor(tagFilter.slice());
    m.append(field("件名",title));
    const g=el("div","grid2"); g.append(field("期限",due),field("次の一手",next)); m.append(g);
    m.append(field("タグ",te.node));
    m.append(el("div","note","整理はタグだけで十分です。Ctrl+Enterで追加できます。"));
    const fromTemplate=btn("決まった並びなら、型から作る","tagmorebtn",()=>openTemplateCreate());
    fromTemplate.id="new-from-template"; m.append(fromTemplate);
    const a=el("div","actions");
    const add=()=>{
      const v=title.value.trim(); if(!v){ title.focus(); return; }
      const dv=readDateInput(due); if(dv===null) return;
      const now=nowIso();
      data.tasks.push({id:uid(),title:v,due:dv,status:"未着手",nextAction:next.value.trim(),
        tags:te.getTags(),createdAt:now,updatedAt:now,statusChangedAt:now});
      closeModal(); clearSearch(); scope="me"; scopeTouched=true; if(view==="done") view="all"; commit();
    };
    a.append(btn("やめる","btn",closeModal),btn("追加する","btn primary",add)); m.append(a);
    submitOnCtrlEnter(m,add);
    title.addEventListener("keydown",e=>{ if(e.key==="Enter"&&!e.isComposing&&e.keyCode!==229) add(); });
    title.focus();
  });
}
/* ---------- 型。最初に一式を押すだけ。あとは普通のタスク ---------- */
const BUILTIN_TEMPLATES=[
`名前: 入札契約
基準: 入札日、履行期限
入札日-35 仕様書 | 仕様書を作る | 前年度の仕様書を開く
入札日-28 事前伺い | 事前伺いを起案する | 決裁区分と添付書類を確認する
入札日-21 予定価格 | 予定価格を積算する | 見積りと積算根拠をそろえる
入札日-14 広告 | 入札広告を出す | 広告文と入札説明書を確認する
入札日 入札 | 入札する | 入札書の受付と開札の段取りをする
入札日+3 落札決定 | 落札者を決定する | 開札結果を整理して決定伺いを作る
入札日+10 契約 | 契約書を作る | 契約条項と仕様書を照らし合わせる
履行期限-14 進み具合 | 業務の進み具合を確認する | 相手方に進み具合を聞く
履行期限 完了報告 | 完了報告を受ける | 完了届と成果品を受け取る
履行期限+5 検査 | 検査する | 仕様書と成果品を照らし合わせる
履行期限+12 支払い | 支払いを起案する | 請求書と検査調書をそろえる`,
`名前: 随意契約
基準: 契約日、履行期限
契約日-21 仕様書 | 仕様書を作る | 前年度の仕様書を開く
契約日-14 見積り | 見積りを取る | 相手方へ仕様書を送る
契約日-7 事前伺い | 事前伺いを起案する | 随意契約の理由と根拠を確認する
契約日 契約 | 契約書を作る | 契約条項と仕様書を照らし合わせる
履行期限-14 進み具合 | 業務の進み具合を確認する | 相手方に進み具合を聞く
履行期限 完了報告 | 完了報告を受ける | 完了届と成果品を受け取る
履行期限+5 検査 | 検査する | 仕様書と成果品を照らし合わせる
履行期限+12 支払い | 支払いを起案する | 請求書と検査調書をそろえる`,
`名前: 照会回答
基準: 提出期限
提出期限-14 受付 | 照会内容を確認する | 様式と提出先を開く
提出期限-10 材料集め | 材料を集める | 関係する係へ材料を頼む
提出期限-5 回答案 | 回答案を作る | 昨年度の回答と並べる
提出期限-2 最終確認 | 最終確認をする | 数字と宛先をもう一度見る
提出期限 提出 | 提出する | 送った文書番号を控える`,
`名前: 会議
基準: 会議日
会議日-21 日程 | 日程と会場を決める | 会場の空きを確認する
会議日-14 開催案内 | 開催案内を送る | 出席者名簿を確認する
会議日-7 資料集め | 資料を集める | 未提出の所へ声をかける
会議日-2 資料確定 | 資料を確定する | 部数と次第を確認する
会議日 会議 | 会議を開く | 会場と資料を準備する
会議日+3 議事録 | 議事録を作る | 決まったことだけ先に書く
会議日+7 結果共有 | 結果を共有する | 記録を関係先へ送る`];
function parseTemplateText(text){
  let name="自分の型"; const anchors=[], steps=[]; let tags=[];
  for(const raw of String(text||"").split(/\r?\n/)){
    const line=raw.trim(); if(!line) continue;
    let m=line.match(/^名前\s*[:：]\s*(.+)$/);
    if(m){ name=m[1].trim()||name; continue; }
    m=line.match(/^基準\s*[:：]\s*(.+)$/);
    if(m){ for(const a of m[1].split(/[、,]/).map(x=>x.trim()).filter(Boolean))
      if(!anchors.includes(a)) anchors.push(a); continue; }
    /* 型全体にいつも付けるタグ。行がない古い型はタグなしのまま読む */
    m=line.match(/^タグ\s*[:：]\s*(.*)$/);
    if(m){ tags=cleanTags(tags.concat(m[1].split(/[,，、]/))); continue; }
    /* 線に出る名前は省略可（「入札日-35 | 仕様書を作る」）。名前ありの旧形式も読む */
    m=line.match(/^(\S+?)([+-]\d+)?(?:\s+([^|]+?))?\s*\|\s*([^|]+?)(?:\s*\|\s*(.*))?$/);
    if(!m) throw new Error("読めない行があります：「"+line+"」");
    /* 「日付なし | …」は期限を持たない段階。日付は型の必須ではない */
    const anchor=m[1].trim()==="日付なし" ? "" : m[1].trim();
    if(anchor&&!anchors.includes(anchor)) anchors.push(anchor);
    steps.push({anchor,offset:anchor&&m[2]?Number(m[2]):0,label:String(m[3]||"").trim(),title:m[4].trim(),
      nextAction:String(m[5]||"").trim()});
  }
  if(!steps.length) throw new Error("段階が1つもありません。");
  return {name,anchors,tags,steps,text:String(text||"").trim()};
}
function templateList(){
  const out=BUILTIN_TEMPLATES.map((text,i)=>({key:"builtin:"+i,ownId:"",...parseTemplateText(text)}));
  for(const x of data.templates){
    try{ out.push({key:"own:"+x.id,ownId:x.id,...parseTemplateText(x.text)}); }catch(e){}
  }
  return out;
}
function previousWeekday(s){
  const d=new Date(s+"T12:00:00");
  while(d.getDay()===0||d.getDay()===6) d.setDate(d.getDate()-1);
  return dateStr(d);
}
function templateDue(step,anchors){
  const base=step.anchor?anchors[step.anchor]:"";
  return base ? previousWeekday(addDays(base,step.offset)) : "";
}
function fmtFullDate(s){
  if(!s) return "期限なし";
  const d=new Date(s+"T12:00:00");
  return d.getFullYear()+"/"+(d.getMonth()+1)+"/"+d.getDate()+"("+"日月火水木金土"[d.getDay()]+")";
}
function openTemplateCreate(initialKey){
  const templates=templateList();
  let current=templates.find(x=>x.key===initialKey)||templates[0];
  let caseName="", tagName="", tagTouched=false;
  const anchorValues={};
  modal(m=>{
    m.classList.add("template-modal");
    m.append(el("h2","","型から作る"));
    m.append(el("p","","決まった並びを最初に一式出すだけです。作ったあとは普通のタスクなので、削除も日付変更も、順番を飛ばした完了も自由です。"));
    const pick=el("div","template-pick");
    const sel=document.createElement("select"); sel.id="template-select"; sel.setAttribute("aria-label","型");
    for(const x of templates){
      const o=el("option","",x.name+(x.ownId?"（自分の型）":""));
      o.value=x.key; o.selected=x.key===current.key; sel.append(o);
    }
    const edit=btn("型を編集","btn",()=>openTemplateEditor()); /* 既定はブランク */
    edit.id="template-edit";
    pick.append(sel,edit); m.append(pick);
    const body=el("div"); m.append(body);
    function paint(){
      body.textContent="";
      const checked=new Set(current.steps.map((x,i)=>i));
      const caseInput=textInput(caseName,"template-case");
      caseInput.placeholder=current.name==="会議"?"例：定例連絡会議":"例：庁舎案内表示改修業務委託";
      const tagInput=textInput(tagName,"template-tag"); tagInput.placeholder="案件タグ";
      const g=el("div","grid2");
      g.append(field("案件名",caseInput),field("案件タグ",tagInput)); body.append(g);
      /* 型のタグはこの回だけの控え。外しても足しても、型そのものは変わらない。
         型を切り替えると paint し直すので、前の型の変更は持ち越さない。 */
      const runTags=tagEditor(current.tags||[]);
      runTags.node.id="template-run-tags";
      runTags.input.setAttribute("aria-label","型のタグ");
      body.append(field("型のタグ（この回だけ変更できます）",runTags.node));
      const preview=el("div","template-preview"); preview.id="template-preview"; body.append(preview);
      const anchorInputs={};
      if(current.anchors.length){
        body.append(el("div","tpl-datenote","日付は任意です。入れた基準日だけ期限を逆算・順算し、空のままなら期限なしで出ます。"));
        const ag=el("div","grid2");
        for(const a of current.anchors){
          const i=dateInput("", "template-anchor-"+a);
          i.value=anchorValues[a]||""; i.dataset.anchor=a; anchorInputs[a]=i;
          ag.append(field(a+"（任意・YYYYMMDD）",i));
        }
        body.append(ag);
      }
      const actions=el("div","actions");
      const create=btn("作る","btn primary",()=>{
        caseName=caseInput.value.trim();
        if(!caseName){ caseInput.focus(); return; }
        tagName=cleanTags([tagInput.value||caseName])[0]||caseName;
        const anchors={};
        for(const a of current.anchors){
          const v=readDateInput(anchorInputs[a]);
          if(v===null) return; /* 空は期限なし。入れた日付が実在しないときだけ止める */
          anchors[a]=v;
        }
        const chosen=current.steps.map((step,i)=>({step,i})).filter(x=>checked.has(x.i));
        if(!chosen.length) return;
        const flowId=uid(), now=nowIso(), made=[];
        for(const {step,i} of chosen){
          const t={id:uid(),
            title:step.title.includes("{案件}") ? step.title.replaceAll("{案件}",caseName)
              : caseName+"："+step.title,
            due:templateDue(step,anchors),status:"未着手",nextAction:step.nextAction,
            tags:cleanTags([tagName,...runTags.getTags()]),createdAt:now,updatedAt:now,statusChangedAt:now,
            flow:{id:flowId,case:caseName,template:current.name,order:i,label:step.label||step.title}};
          data.tasks.push(t); made.push(t);
        }
        closeModal(); clearSearch(); scope="me"; scopeTouched=true; view="all";
        tagFilter=[tagName]; tagMode="all"; pinnedFlow=null;
        selected="task:"+ME+":"+made[0].id; commit();
      });
      create.id="template-create";
      actions.append(btn("やめる","btn",closeModal),create); body.append(actions);
      function update(){
        caseName=caseInput.value.trim();
        if(!tagTouched){ tagName=caseName; tagInput.value=caseName; }
        else tagName=tagInput.value.trim();
        const anchors={};
        for(const a of current.anchors){
          anchorValues[a]=anchorInputs[a].value;
          anchors[a]=parseYmd(anchorInputs[a].value);
        }
        preview.textContent="";
        const head=el("div","template-preview-head");
        head.append(el("b","","出るタスク"),el("span","","日付を入れた所だけ、土日は前の平日へずらします"));
        preview.append(head);
        for(const a of current.anchors)
          if(anchorInputs[a].value.trim()&&!anchors[a])
            preview.append(el("div","tpl-errors",a+"は20261218、1218、+7の形で実在する日を入れてください。空なら期限なしです。"));
        {
          current.steps.forEach((step,i)=>{
            const row=el("label","template-step");
            const c=document.createElement("input"); c.type="checkbox"; c.checked=checked.has(i);
            c.dataset.step=String(i); c.dataset.label=step.label||step.title;
            c.addEventListener("change",()=>{ c.checked?checked.add(i):checked.delete(i); updateCount(); });
            const main=el("span","template-step-main");
            main.append(el("b","",step.label||step.title),
              el("span","",(step.label?step.title:"")+(step.nextAction?(step.label?"　":"")+"次："+step.nextAction:"")));
            row.append(c,main,el("span","template-step-date",fmtFullDate(templateDue(step,anchors))));
            preview.append(row);
          });
        }
        updateCount();
      }
      function updateCount(){
        create.textContent=checked.size+"件を作る"; create.disabled=!checked.size;
      }
      caseInput.addEventListener("input",update);
      tagInput.addEventListener("input",()=>{ tagTouched=true; update(); });
      Object.values(anchorInputs).forEach(i=>i.addEventListener("input",update));
      update(); caseInput.focus();
    }
    sel.addEventListener("change",()=>{
      current=templates.find(x=>x.key===sel.value)||templates[0]; paint();
    });
    submitOnCtrlEnter(m,()=>{ const c=$("template-create"); if(c&&!c.disabled) c.click(); });
    paint();
  });
}
function templateTextOf(name,anchors,steps,tags){
  const lines=["名前: "+name];
  const clean=cleanTags(tags||[]);
  if(clean.length) lines.push("タグ: "+clean.join("、"));
  if(anchors.length) lines.push("基準: "+anchors.join("、"));
  for(const s of steps)
    lines.push((s.anchor||"日付なし")+(s.anchor&&s.offset>0?"+"+s.offset:s.anchor&&s.offset<0?s.offset:"")
      +(s.label?" "+s.label:"")+" | "+s.title+(s.nextAction?" | "+s.nextAction:""));
  return lines.join("\n");
}
/* 型の編集は表で。文字形式は係の人と渡し合うときだけ、奥に置く。 */
function openTemplateEditor(source,origin){
  /* 既定はブランク。既存の型は、画面の中で明示的に選んで読み込んだときだけ入る */
  if(!source){ source={name:"",anchors:[],tags:[],steps:[],ownId:"",key:""}; origin="blank"; }
  origin=origin||(source.ownId?"own":"builtin");
  let seq=0;
  const anchors=source.anchors.map(name=>({id:"a"+(++seq),name}));
  const idOf=name=>name ? (anchors.find(a=>a.name===name)||{}).id||"" : "";
  const draft={name:source.name,anchors,
    steps:source.steps.map(s=>({anchorId:idOf(s.anchor),
      dir:s.offset<0?"before":s.offset>0?"after":"same",
      days:s.offset?String(Math.abs(s.offset)):"",
      label:s.label,title:s.title,nextAction:s.nextAction||""}))};
  modal(m=>{
    m.classList.add("template-modal","template-editor");
    m.append(el("h2","","型を編集"));
    const loadRow=el("div","template-pick");
    const loadSel=document.createElement("select"); loadSel.id="template-load-select";
    loadSel.setAttribute("aria-label","読み込む型");
    const ph=el("option","","既存の型を選ぶ"); ph.value=""; loadSel.append(ph);
    for(const x of templateList()){
      const o=el("option","",x.name+(x.ownId?"（自分の型）":"")); o.value=x.key; loadSel.append(o);
    }
    const loadBtn=btn("読み込む","btn",()=>{
      const x=templateList().find(t=>t.key===loadSel.value);
      if(x) openTemplateEditor(x); else loadSel.focus();
    }); loadBtn.id="template-load";
    const blankBtn=btn("ブランク","btn",()=>openTemplateEditor()); blankBtn.id="template-blank";
    loadRow.append(loadSel,loadBtn,blankBtn); m.append(loadRow);
    m.append(el("p","",origin==="blank" ? "空の型です。まずは踏む段階を並べてください。日付は任意で、あとから下で足せます。既存の型を直すときは、上で選んで読み込んでください。"
      : origin==="own" ? "自分の型です。保存すると上書きします。"
      : origin==="tag" ? "案件の並びから作った型です。直して、自分の型として保存できます。"
      : "最初から入っている型です。直して保存すると、自分の型として別に保存されます。元の型はそのまま残ります。"));
    const nameInput=textInput(draft.name,"template-name");
    nameInput.addEventListener("input",()=>{ draft.name=nameInput.value; nameInput.classList.remove("invalid"); });
    const anchorsBox=el("div","tpl-anchors"); anchorsBox.id="template-anchors";
    m.append(field("型の名前",nameInput));
    const defaultTags=tagEditor(source.tags||[]);
    defaultTags.node.id="template-default-tags";
    defaultTags.input.setAttribute("aria-label","いつも付けるタグ");
    m.append(field("いつも付けるタグ",defaultTags.node));
    const head=el("div","tpl-row tpl-head");
    for(const h of ["やること","次の一手","線に出る名前（空でよい）","期限（任意）",""]) head.append(el("span","",h));
    m.append(head);
    const rowsBox=el("div","tpl-rows"); rowsBox.id="template-rows"; m.append(rowsBox);
    const add=btn("＋ 段階を足す","btn tpl-add",()=>{
      draft.steps.push({anchorId:"",dir:"same",days:"",label:"",title:"",nextAction:""});
      renderRows(); renderAnchors();
      const r=rowRefs[rowRefs.length-1]; r.row.scrollIntoView({block:"nearest"}); r.title.focus();
    });
    add.id="template-add-step"; m.append(add);
    const dateBox=el("div","tpl-datebox");
    dateBox.append(el("b","","日付（任意）"),
      el("div","tpl-datenote","段階ごとに期限を逆算・順算したいときだけ、入札日のような基準日を足して、上の「期限（任意）」で選んでください。なければ期限なしの型になります。"),
      anchorsBox);
    m.append(dateBox);
    const errBox=el("div","tpl-errors"); errBox.id="template-errors"; errBox.setAttribute("role","alert");
    m.append(errBox);
    let rowRefs=[], anchorRefs=new Map();

    function renderAnchors(){
      anchorsBox.textContent=""; anchorRefs=new Map();
      for(const a of draft.anchors){
        const box=el("span","tpl-anchorbox");
        const i=textInput(a.name); i.className="tpl-anchor-name";
        i.setAttribute("aria-label","基準日の名前"); i.placeholder="例：入札日";
        i.addEventListener("input",()=>{
          a.name=i.value; i.classList.remove("invalid");
          for(const r of rowRefs) for(const o of r.anchorSel.options)
            if(o.value===a.id) o.textContent=a.name.trim()||"（名前なし）";
        });
        const used=draft.steps.some(s=>s.anchorId===a.id);
        const x=btn("✕","tpl-icon",()=>{
          draft.anchors=draft.anchors.filter(s=>s.id!==a.id); renderAnchors(); renderRows();
        });
        x.disabled=used;
        x.title=used?"段階で使っている基準日は消せません":"基準日を消す";
        x.setAttribute("aria-label",x.title);
        box.append(i,x); anchorsBox.append(box); anchorRefs.set(a.id,i);
      }
      const plus=btn("＋ 基準日","btn tpl-small",()=>{
        const a={id:"a"+(++seq),name:""}; draft.anchors.push(a);
        renderAnchors(); renderRows(); anchorRefs.get(a.id).focus();
      });
      plus.id="template-add-anchor"; anchorsBox.append(plus);
    }
    function renderRows(){
      rowsBox.textContent=""; rowRefs=[];
      draft.steps.forEach((s,i)=>{
        const row=el("div","tpl-row"); row.dataset.index=String(i);
        const when=el("div","tpl-when");
        const anchorSel=document.createElement("select"); anchorSel.className="tpl-anchor";
        anchorSel.setAttribute("aria-label",(i+1)+"行目の期限");
        const none=el("option","","期限なし"); none.value=""; none.selected=!s.anchorId;
        anchorSel.append(none);
        for(const a of draft.anchors){
          const o=el("option","",a.name.trim()||"（名前なし）");
          o.value=a.id; o.selected=a.id===s.anchorId; anchorSel.append(o);
        }
        anchorSel.addEventListener("change",()=>{ s.anchorId=anchorSel.value; renderRows(); renderAnchors();
          const r=rowRefs[i]; if(r) (s.anchorId?r.dir:r.anchorSel).focus(); });
        const days=textInput(s.days); days.className="tpl-days"; days.inputMode="numeric";
        days.setAttribute("aria-label",(i+1)+"行目の日数"); days.disabled=!s.anchorId||s.dir==="same";
        days.addEventListener("input",()=>{ s.days=days.value; days.classList.remove("invalid"); row.classList.remove("invalid"); });
        const dir=document.createElement("select"); dir.className="tpl-dir";
        dir.setAttribute("aria-label",(i+1)+"行目の前後"); dir.disabled=!s.anchorId;
        for(const [v,t] of [["before","日前"],["same","当日"],["after","日後"]]){
          const o=el("option","",t); o.value=v; o.selected=v===s.dir; dir.append(o);
        }
        dir.addEventListener("change",()=>{
          s.dir=dir.value;
          if(s.dir==="same"){ s.days=""; days.value=""; days.disabled=true; days.classList.remove("invalid"); }
          else { days.disabled=false; days.focus(); days.select(); }
        });
        when.append(anchorSel,days,dir);
        const mk=(cls,key,ph,name)=>{
          const n=textInput(s[key]); n.className=cls; n.placeholder=ph;
          n.setAttribute("aria-label",(i+1)+"行目の"+(name||ph));
          n.addEventListener("input",()=>{ s[key]=n.value; n.classList.remove("invalid"); row.classList.remove("invalid"); });
          return n;
        };
        const title=mk("tpl-title","title","例：仕様書を作る","やること");
        const label=mk("tpl-label","label","例：仕様書","線に出る名前（空でよい）");
        const next=mk("tpl-next","nextAction","例：前年度の仕様書を開く","次の一手");
        const ops=el("div","tpl-ops");
        const move=(d,act)=>{
          const j=i+d; if(j<0||j>=draft.steps.length) return;
          [draft.steps[i],draft.steps[j]]=[draft.steps[j],draft.steps[i]];
          renderRows();
          const b=rowRefs[j][act]; if(b&&!b.disabled) b.focus(); else rowRefs[j].title.focus();
        };
        const up=btn("↑","tpl-icon",()=>move(-1,"up"));
        up.disabled=i===0; up.title="上へ"; up.setAttribute("aria-label",(i+1)+"行目を上へ"); up.dataset.act="up";
        const down=btn("↓","tpl-icon",()=>move(1,"down"));
        down.disabled=i===draft.steps.length-1; down.title="下へ";
        down.setAttribute("aria-label",(i+1)+"行目を下へ"); down.dataset.act="down";
        const del=btn("✕","tpl-icon tpl-del",()=>{
          draft.steps.splice(i,1); renderRows(); renderAnchors();
          const r=rowRefs[Math.min(i,rowRefs.length-1)]; if(r) r.title.focus(); else add.focus();
        });
        del.title="この段階を消す"; del.setAttribute("aria-label",(i+1)+"行目を消す"); del.dataset.act="del";
        ops.append(up,down,del);
        row.append(title,next,label,when,ops);
        rowsBox.append(row);
        rowRefs.push({row,anchorSel,days,dir,label,title,next,up,down,del});
      });
    }
    /* 間違いは、その行と欄を赤くして言葉でも知らせる */
    function validate(){
      const errors=[];
      const bad=(msg,node,row)=>{ errors.push({msg,node});
        if(node) node.classList.add("invalid"); if(row) row.classList.add("invalid"); };
      errBox.textContent="";
      m.querySelectorAll(".invalid").forEach(n=>n.classList.remove("invalid"));
      const name=draft.name.trim();
      if(!name) bad("型の名前が空欄です。",nameInput);
      const seen=new Set();
      const usedAnchors=draft.anchors.filter(a=>draft.steps.some(s=>s.anchorId===a.id));
      for(const a of usedAnchors){
        const n=a.name.trim(), input=anchorRefs.get(a.id);
        if(!n) bad("使っている基準日の名前が空欄です。",input);
        else if(n==="日付なし"||/[\s|、,:：]/.test(n)||/[+-]\d+$/.test(n))
          bad("基準日「"+n+"」に空白や | は使えません。",input);
        else if(seen.has(n)) bad("基準日「"+n+"」が重なっています。",input);
        seen.add(n);
      }
      if(!draft.steps.length) bad("段階が1つもありません。「＋ 段階を足す」から足してください。",add);
      const steps=draft.steps.map((s,i)=>{
        const r=rowRefs[i], label=s.label.trim(), title=s.title.trim();
        const where=(i+1)+"行目"+((label||title)?"（"+(label||title)+"）":"")+"：";
        let offset=0;
        if(s.anchorId&&s.dir!=="same"){
          const v=String(s.days).trim();
          if(!/^\d+$/.test(v)) bad(where+"日数は 35 のような数字で入れてください。",r.days,r.row);
          else if(Number(v)===0) bad(where+"0日なら「当日」を選んでください。",r.days,r.row);
          else if(Number(v)>3650) bad(where+"日数が大きすぎます。",r.days,r.row);
          else offset=(s.dir==="before"?-1:1)*Number(v);
        }
        /* 線に出る名前は空でよい。空なら「やること」をそのまま線に出す */
        if(label.includes("|")) bad(where+"線に出る名前に | は使えません。",r.label,r.row);
        if(!title) bad(where+"やることが空欄です。",r.title,r.row);
        else if(title.includes("|")) bad(where+"やることに | は使えません。",r.title,r.row);
        const a=draft.anchors.find(x=>x.id===s.anchorId);
        return {anchor:a?a.name.trim():"",offset,label,title,nextAction:s.nextAction.trim()};
      });
      if(errors.length){
        for(const e of errors) errBox.append(el("div","",e.msg));
        const first=errors[0].node;
        if(first){ first.scrollIntoView({block:"nearest"}); first.focus(); }
        return null;
      }
      return {name,anchors:usedAnchors.map(a=>a.name.trim()),tags:defaultTags.getTags(),steps};
    }
    function save(){
      const v=validate(); if(!v) return;
      const text=templateTextOf(v.name,v.anchors,v.steps,v.tags);
      let saved=origin==="own" ? data.templates.find(x=>x.id===source.ownId) : null;
      if(saved) saved.text=text;
      else { saved={id:uid(),text}; data.templates.push(saved); }
      commit(); openTemplateCreate("own:"+saved.id);
    }
    const foot=el("div","tpl-footer");
    const asText=btn("文字でコピー・貼る","tpl-textlink",()=>{
      if(!draft.name.trim()&&!draft.steps.length){
        openTemplateText("","",()=>openTemplateEditor()); return;
      }
      const v=validate(); if(!v) return;
      openTemplateText(templateTextOf(v.name,v.anchors,v.steps,v.tags),
        origin==="own"?source.ownId:"",()=>openTemplateEditor({...source,...v},origin));
    });
    asText.id="template-text-open";
    asText.title="係の人と型を渡し合うとき用です";
    const saveBtn=btn(origin==="own"?"上書き保存":"自分の型として保存","btn primary",save);
    saveBtn.id="template-editor-save";
    foot.append(asText,el("span","tpl-spacer"),
      btn("戻る","btn",()=>openTemplateCreate(source.key||"")));
    if(origin==="own"){
      const del=btn("この型を消す","btn danger",()=>{
        if(!confirm("「"+draft.name.trim()+"」を消しますか？")) return;
        data.templates=data.templates.filter(x=>x.id!==source.ownId);
        commit(); openTemplateCreate();
      });
      del.id="template-editor-delete"; foot.append(del);
    }
    foot.append(saveBtn); m.append(foot);
    submitOnCtrlEnter(m,save);
    renderRows(); renderAnchors(); nameInput.focus(); nameInput.select();
  });
}
function openTemplateText(text,ownId,back){
  modal(m=>{
    m.classList.add("template-modal");
    m.append(el("h2","","文字でコピー・貼る"));
    m.append(el("p","","1行が1段階です。「入札日-35 仕様書 | 仕様書を作る | 前年度の仕様書を開く」のように、基準日からの日数、線に出る名前、やること、次の一手を書きます。線に出る名前は「入札日-35 | 仕様書を作る」のように省いてもかまいません。期限を持たない段階は「日付なし | 仕様書を作る」と書きます。いつも付けるタグは「タグ: 契約、入札」の1行です。コピーして係の人に渡し、もらった人はここへ貼って自分の型にできます。"));
    const ta=document.createElement("textarea"); ta.id="template-text"; ta.rows=15; ta.spellcheck=false;
    ta.value=text||""; m.append(field("型",ta));
    const msg=el("div","note"); msg.id="template-text-msg"; m.append(msg);
    const a=el("div","actions");
    const copy=btn("コピーする","btn",async()=>{
      ta.select();
      try{ await navigator.clipboard.writeText(ta.value); }
      catch(e){ document.execCommand("copy"); }
      msg.textContent="コピーしました。";
    });
    copy.id="template-copy";
    const save=btn("自分の型として保存","btn primary",()=>{
      let tpl;
      try{ tpl=parseTemplateText(ta.value); }
      catch(e){ msg.textContent=e.message; ta.focus(); return; }
      let saved=ownId ? data.templates.find(x=>x.id===ownId) : null;
      if(!saved) saved=data.templates.find(x=>{
        try{ return parseTemplateText(x.text).name===tpl.name; }catch(e){ return false; }
      });
      if(saved) saved.text=tpl.text;
      else { saved={id:uid(),text:tpl.text}; data.templates.push(saved); }
      commit(); openTemplateCreate("own:"+saved.id);
    });
    save.id="template-save";
    a.append(btn("戻る","btn",back||(()=>openTemplateCreate(ownId?"own:"+ownId:""))),copy,save);
    if(ownId){
      const del=btn("この型を消す","btn danger",()=>{
        data.templates=data.templates.filter(x=>x.id!==ownId); commit(); openTemplateCreate();
      });
      del.id="template-delete"; a.append(del);
    }
    submitOnCtrlEnter(m,()=>save.click());
    m.append(a); ta.focus();
  });
}
function templateTextFromTag(tag){
  const tasks=scopedTasks().filter(x=>hasTag(x,tag)).map(x=>x.t)
    .sort((a,b)=>((a.flow&&a.flow.order)??999)-((b.flow&&b.flow.order)??999)
      || String(a.due||"9999-12-31").localeCompare(String(b.due||"9999-12-31"))
      || String(a.createdAt).localeCompare(String(b.createdAt)));
  const anchor=tasks.map(t=>t.due).filter(Boolean).sort()[0]||"";
  const lines=["名前: "+tag+"の並び"];
  if(anchor) lines.push("基準: 基準日");
  for(const t of tasks){
    const title=String(t.title||"").includes("：")
      ? String(t.title).split("：").slice(1).join("：") : String(t.title||"");
    /* 線の名前が「やること」と同じなら空欄だったものとして、空のまま戻す */
    const raw=String((t.flow&&t.flow.label)||"").replace(/\|/g,"");
    const label=t.flow ? (raw===title?"":raw)
      : title.replace(/を.*$/,"").slice(0,6).replace(/\|/g,"");
    const offset=t.due?daysBetween(anchor,t.due):0;
    lines.push((t.due?"基準日":"日付なし")+(t.due&&offset>0?"+"+offset:t.due&&offset<0?offset:"")+(label?" "+label:"")+" | "+title
      +(t.nextAction?" | "+t.nextAction:""));
  }
  return lines.join("\n");
}
/* 線は進み方の表示だけ。飛ばして終わった段階は丸だけ埋め、線は嘘をつかない。 */
function renderFlows(box){
  const groups=new Map();
  for(const x of scopedTasks()){
    const f=x.t.flow;
    if(!f||!f.id||!hasTag(x,tagFilter[0])) continue;
    const key=x.owner+":"+f.id;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(x);
  }
  for(const steps of groups.values()){
    steps.sort((a,b)=>(a.t.flow.order??999)-(b.t.flow.order??999)
      || String(a.t.due||"").localeCompare(String(b.t.due||"")));
    const f=steps[0].t.flow, done=steps.filter(x=>x.t.status==="完了").length;
    let current=steps.findIndex(x=>x.t.status!=="完了");
    if(current<0) current=steps.length;
    const card=el("section","flowcard"); card.dataset.flow=f.id;
    const head=el("div","flowhead");
    head.append(el("b","",f.case||tagFilter[0]),
      el("span","",(f.template?f.template+"　":"")+done+" / "+steps.length+" 完了"));
    card.append(head);
    const scroll=el("div","flowscroll"), track=el("div","flowsteps");
    track.style.minWidth=Math.max(520,steps.length*62)+"px";
    steps.forEach((x,i)=>{
      const t=x.t, isDone=t.status==="完了";
      const late=!isDone&&t.due&&t.due<todayStr();
      const b=el("button","flowstep"+(isDone?" done":"")+(i===current?" current":"")
        +(late?" late":"")+(!isDone&&(t.status==="対応中"||t.status==="返事待ち")?" active":"")
        +(keyOf(x)===selected?" selected":""));
      b.type="button"; b.dataset.label=t.flow.label||""; b.dataset.key=keyOf(x);
      b.title=t.title+"　"+fmtFullDate(t.due)+"　"+t.status;
      b.setAttribute("aria-label",b.title);
      if(i<steps.length-1) b.append(el("span","flowseg"+(i<current?" lit":"")));
      b.append(el("span","flownode",isDone?"✓":""),
        el("span","flowlabel",t.flow.label||t.title),
        el("span","flowdate",fmtDate(t.due)));
      b.addEventListener("click",()=>{
        pinnedFlow={key:keyOf(x),context:listContext()}; selected=keyOf(x); render();
        const r=document.querySelector('.row[data-key="'+CSS.escape(selected)+'"]');
        if(r) r.scrollIntoView({block:"nearest"});
      });
      track.append(b);
    });
    scroll.append(track); card.append(scroll); box.append(card);
  }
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
async function idbClear(){
  try{ const db=await idb(); db.transaction("h","readwrite").objectStore("h").delete("dir"); }catch(e){}
}
async function readNamedFile(name){
  const fh=await dir.getFileHandle(name);
  const f=await fh.getFile();
  const sig=f.size+":"+f.lastModified;
  if(name===OWN_FILE) ownSig=sig;
  return {handle:fh, sig, data:parseData(await f.text(),name)};
}
async function inspectHtml(handle,name,force){
  const f=await handle.getFile();
  const sig=f.size+":"+f.lastModified;
  const c=peerCache.get(name);
  if(!force && c && c.sig===sig) return {...c.result,cached:true};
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
async function refreshPeers(force){
  const handles=[];
  for await (const h of dir.values())
    if(h.kind==="file" && /\.html?$/i.test(h.name)) handles.push(h);
  handles.sort((a,b)=>a.name.localeCompare(b.name,"ja",{numeric:true}));
  const present=new Set(handles.map(h=>h.name));
  for(const n of [...peerCache.keys()]) if(!present.has(n)) peerCache.delete(n);
  for(const n of [...knownByFile.keys()]) if(!present.has(n)) knownByFile.delete(n);
  const problems=[], found=[]; let read=0,cached=0;
  for(const h of handles){          /* 共有フォルダへ負荷をかけないよう、1つずつ順に見る */
    if(h.name===OWN_FILE || h.name===TEMPLATE_FILE) continue;
    let r;
    try{ r=await inspectHtml(h,h.name,force); }
    catch(e){ r={type:"error",file:h.name,error:"読めません（"+(e&&e.message?e.message:e)+"）"}; }
    if(r.cached) cached++; else read++;
    if(r.type==="ignore") continue;
    if(r.type==="error"){
      const old=knownByFile.get(h.name);
      if(old) found.push({file:h.name,data:old,error:r.error+"。前回読めた中身を表示しています"});
      else problems.push(h.name+"："+r.error);
      continue;
    }
    found.push({file:h.name,data:r.data,error:""});
  }
  for(const x of found.filter(x=>x.data.id===ME)) problems.push(x.file+"：自分のファイルと同じIDなので読みません");
  const found2=found.filter(x=>x.data.id!==ME);
  const byId=new Map();
  for(const x of found2){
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
  peers={}; peerIds=valid.map(x=>x.data.id);
  for(const x of valid){ peers[x.data.id]=x; if(!x.error) knownByFile.set(x.file,x.data); }
  discoveryProblems=problems;
  discoveryStats={files:handles.length,read,cached,people:valid.length+1}; window.__discoveryStats=discoveryStats;
}
function forgetStored(h){
  if(storedDir===h){ storedDir=null; idbClear(); }
}
async function connectWithHandle(h){
  if(h && h.requestPermission){
    const p=await h.requestPermission({mode:"readwrite"});
    if(p!=="granted"){ bannerMsg="フォルダへの許可がありませんでした。"; render(); return false; }
  }
  dir=h;
  let mine;
  try{ mine=await readNamedFile(OWN_FILE); }
  catch(e){
    dir=null; forgetStored(h);
    const right=ownFolderName();
    bannerMsg = e&&e.name==="NotFoundError"
      ? "選んだのは「"+(h.name||"不明")+"」で、そこに "+OWN_FILE+" がありません。"
        +(right ? (right===(h.name||"") ? "名前は同じでも別の場所のようです。下の場所の「"+right+"」を選んでください。"
                                        : "正しいのは「"+right+"」です。") : "下の場所のフォルダを選んでください。")
      : OWN_FILE+" が読めません（"+(e&&e.message?e.message:e)+"）。";
    render(); return false;
  }
  if(mine.data.kind!==data.kind || mine.data.id!==ME){
    dir=null; forgetStored(h);
    bannerMsg="選んだ「"+(h.name||"不明")+"」の "+OWN_FILE+" は別の人のファイルです。"
      +(ownFolderName()?"正しいのは「"+ownFolderName()+"」です。":"");
    render(); return false;
  }
  /* 覚えるのは、正しいフォルダだと確かめてから。間違いを覚えると次も同じ所で止まる */
  storedDir=h; idbPut(h);
  connected=true; bannerMsg="";
  await refreshPeers(true);
  if(mine.data.revision!==baseRevision){
    if(dirty){ conflict=mine.data; lastResult="別の画面で更新されています"; render(); openConflict(); return true; }
    data=mine.data; baseRevision=data.revision;
  }
  if(!data.initialized){ data.initialized=true; dirty=true; }
  if(!scopeTouched && directReports(ME).length){ scope="direct"; view="alert"; }
  lastResult="フォルダを読みました";
  render(); scheduleSave(); if(!data.configured) openProfile(true);
  return true;
}
async function connect(){
  if(connected){ await refreshAll(true); return; }
  if(OWN_FILE===TEMPLATE_FILE){
    bannerMsg="これはひな形です。人数分コピーし、一人ずつ名前を変えたファイルを開いてください。"; render(); return;
  }
  if(!window.showDirectoryPicker){
    bannerMsg="このブラウザではフォルダを選べません。EdgeかChromeで開いてください。"; render(); return;
  }
  try{
    /* idを付けると、選択画面は前回この用途で選んだ場所から開きやすくなる */
    const h=storedDir || await showDirectoryPicker({mode:"readwrite",id:"task-folder"});
    await connectWithHandle(h);
  }catch(e){
    if(e&&e.name==="AbortError") return;
    bannerMsg="フォルダを読めませんでした（"+(e&&e.message?e.message:e)+"）。"; render();
  }
}
async function refreshAll(force){
  if(!connected) return;
  try{
    /* 自分のファイルも、大きさと更新時刻が同じなら中身を読み直さない */
    const fh=await dir.getFileHandle(OWN_FILE), f=await fh.getFile();
    if(force || f.size+":"+f.lastModified!==ownSig){
      ownSig=f.size+":"+f.lastModified;
      const mine=parseData(await f.text(),OWN_FILE);
      if(mine.revision!==baseRevision && !dirty && !conflict){ data=mine; baseRevision=data.revision; }
    }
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
    data.schema=3; data.kind="person"; data.initialized=true;
    data.revision=uid(); data.updatedAt=nowIso();
    const w=await mine.handle.createWritable();
    await w.write(serialize(PRISTINE,data));
    await w.close();
    try{ const f=await mine.handle.getFile(); ownSig=f.size+":"+f.lastModified; }catch(e){ ownSig=""; }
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
  tags:["タグ","プロジェクト","分類","カテゴリ","カテゴリー","tag","tags","project"]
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
function impLooksCsv(text){
  const rows=impDelimited(text,",").filter(r=>r.some(c=>String(c).trim()));
  if(!rows.length||rows[0].length<2) return false;
  const keys=rows[0].map(impHeaderKey).filter(Boolean);
  if(keys.includes("title")||keys.length>=2) return true;
  const multi=rows.filter(r=>r.length>=2);
  if(rows.length>=2&&multi.length>=Math.ceil(rows.length/2)) return true;
  const r=rows[0];
  return !!(impDate(r[1]).due||impDate(r[2]).due);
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
  const defaults=["title","due","status","nextAction","tags"];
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
  data.tasks.forEach(t=>seen.set(impKey(ME,t.title,t.due),"既存"));

  const rows=[];
  rawRows.forEach((cells,idx)=>{
    if(header&&idx===first) return;
    const row={line:idx+1,title:"",due:"",status:"未着手",nextAction:"",
               tags:[],warnings:[],state:"import",reason:""};
    if(!cells.some(c=>String(c).trim())){
      row.state="skip"; row.reason="空行"; rows.push(row); return;
    }
    row.title=cell(cells,"title");
    if(!row.title){ row.state="skip"; row.reason="件名がありません"; rows.push(row); return; }
    const d=impDate(cell(cells,"due")); row.due=d.due;
    if(d.warning) row.warnings.push(d.warning);
    row.tags=impTags(cell(cells,"tags"));
      const s=impStatus(cell(cells,"status")); row.status=s.status;
      if(s.warning) row.warnings.push(s.warning);
      row.nextAction=cell(cells,"nextAction");
    const k=impKey(ME,row.title,row.due);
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
  data.tasks=data.tasks.filter(t=>!ids.has(t.id));
  lastImport=null; selected=""; commit();
}
function openImport(){
  let forced="", analysis={rows:[],format:"",header:false};
  modal(m=>{
    m.classList.add("import-modal");
    m.append(el("h2","","まとめて取り込む"));
    m.append(el("p","","Excelで範囲を選んでコピーし、ここへ貼ってください。見出しがあれば列の順番は問いません。1行に1件の文字だけでも入ります。"));
    m.append(el("div","note","列：件名・期限・状態・次の一手・タグ。件名だけでも可。既存は上書きしません。"));
    const ta=document.createElement("textarea");
    ta.id="import-text"; ta.rows=7; ta.spellcheck=false;
    ta.setAttribute("aria-label","取り込む表や文字");
    ta.placeholder="件名\t期限\t状態\t次の一手\tタグ\n会議資料の確認\t12/18\t対応中\t資料を読む\t会議";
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
      const head=["行","扱い","件名","期限","状態","次の一手","タグ","注意"];
      const thead=document.createElement("thead"), htr=document.createElement("tr");
      head.forEach(h=>htr.append(el("th","",h))); thead.append(htr); table.append(thead);
      const tbody=document.createElement("tbody");
      analysis.rows.slice(0,100).forEach(r=>{
        const tr=document.createElement("tr"); tr.className="imp-"+r.state;
        const state=el("td","");
        state.append(el("span","imp-badge "+r.state,
          r.state==="import"?"取り込む":r.state==="duplicate"?"重複":"飛ばす"));
        const cells=[el("td","imp-line",String(r.line)),state];
        cells.push(el("td","imp-title",r.title||"（件名なし）"),
                   el("td","imp-date",r.due?fmtFullDate(r.due):"—"));
        cells.push(el("td","imp-status",r.status),el("td","imp-next",r.nextAction||"—"));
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
        data.tasks.push({id,title:r.title,due:r.due,status:r.status,
          nextAction:r.nextAction,tags:r.tags,createdAt:now,updatedAt:now,statusChangedAt:now});
      });
      lastImport={ids,count:ids.length};
      closeModal(); tagFilter=[]; tagMode="all"; query=""; $("search").value="";
      view="all"; scope="me"; scopeTouched=true; selected=""; commit();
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
    submitOnCtrlEnter(m,run);
    update(); ta.focus();
  });
}

/* ---------- 更新の引き継ぎ。新しいひな形が、古い自分のファイルを飲み込む ----------
   中身をこの画面で見てから決める。最後は同じ名前・同じ場所のファイルへ置き換えるので、
   同じIDのファイルが並ぶ後始末は作らない。古い requests / accepted / requestId も消さない。 */
function carryoverGuide(){
  const box=el("div","connectguide carryoverguide"); box.id="carryover-guide";
  box.append(el("b","","前のファイルがある人は、ここから引き継げます。"));
  box.append(el("span","connectnote","古い画面を閉じてから、いつもの自分のHTMLを選んでください。中身を見てから決められます。"));
  const go=btn("前のファイルから引き継ぐ","btn primary",startCarryover);
  go.id="carryover-btn"; box.append(go);
  return box;
}
function plainError(message){ const e=new Error(message); e.plain=true; return e; }
function stableJson(x){
  if(Array.isArray(x)) return "["+x.map(stableJson).join(",")+"]";
  if(x&&typeof x==="object")
    return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+stableJson(x[k])).join(",")+"}";
  return JSON.stringify(x);
}
function inspectCarryover(html,filename){
  const m=String(html).match(/<script[^>]*id="app-data"[^>]*>([\s\S]*?)<\/script>/i);
  if(!m) throw plainError("Task Folderのファイルではないようです。いつもの自分のHTMLを選んでください。");
  let raw;
  try{ raw=JSON.parse(m[1]); }
  catch(e){ throw plainError("中身を読めませんでした。ファイルが壊れているかもしれません。"); }
  if(!raw||typeof raw!=="object"||Array.isArray(raw))
    throw plainError("中身を読めませんでした。ファイルが壊れているかもしれません。");
  if(raw.kind!=="person")
    throw plainError("人のファイルではないようです。いつもの自分のHTMLを選んでください。");
  const schema=Number(raw.schema);
  if(!Number.isInteger(schema)||schema<1)
    throw plainError("中身の形が分かりませんでした。");
  if(schema>3)
    throw plainError("このひな形より新しいファイルです。新しい方のひな形で開いてください。");
  if(raw.initialized===false||!String(raw.id||""))
    throw plainError("これは空のひな形です。いつもの自分のファイルを選んでください。");
  if(!Array.isArray(raw.tasks)
      || ["requests","accepted","templates"].some(k=>raw[k]!==undefined&&!Array.isArray(raw[k]))
      || raw.tasks.some(t=>!t||typeof t!=="object"||!String(t.id||"")||typeof t.title!=="string"))
    throw plainError("中身を読めませんでした。ファイルが壊れているかもしれません。");
  let shown;
  try{ shown=parseData(html,filename); }
  catch(e){ throw plainError("中身を読めませんでした。ファイルが壊れているかもしれません。"); }
  return {raw,shown};
}
function carryoverError(message,retry){
  modal(m=>{
    m.append(el("h2","","引き継げませんでした"),el("p","",message));
    const a=el("div","actions");
    a.append(btn("閉じる","btn",closeModal));
    if(retry!==false){
      const again=btn("もう一度選ぶ","btn primary",startCarryover); again.id="carryover-retry"; a.append(again);
    }
    m.append(a);
  });
}
async function startCarryover(){
  if(!window.showOpenFilePicker){
    carryoverError("このブラウザでは、ファイルを選んで新しくできません。EdgeかChromeで開いてください。",false);
    return;
  }
  let handle;
  try{
    [handle]=await window.showOpenFilePicker({multiple:false,
      types:[{description:"Task FolderのHTML",accept:{"text/html":[".html",".htm"]}}]});
  }catch(e){
    if(e&&e.name==="AbortError") return;
    carryoverError("ファイルを選べませんでした。"); return;
  }
  if(!handle) return;
  try{
    const file=await handle.getFile(), html=await file.text();
    openCarryoverConfirm(handle,handle.name||file.name,html,inspectCarryover(html,handle.name||file.name));
  }catch(e){
    carryoverError(e&&e.plain ? e.message : "ファイルを読めませんでした。");
  }
}
function openCarryoverConfirm(handle,filename,original,found){
  const d=found.shown, rest=d.tasks.filter(t=>t.status!=="完了"), done=d.tasks.length-rest.length;
  modal(m=>{
    m.classList.add("carryover-modal");
    m.append(el("h2","","前のファイルから引き継ぐ"));
    m.append(el("p","","まだ何も書き換えていません。古い画面が開いていたら、閉じてから進んでください。"));
    const box=el("div","carryover-preview"); box.id="carryover-preview";
    const head=el("div","carryover-head");
    head.append(el("b","",d.name+(d.unit?"（"+d.unit+"）":"")),el("span","",filename));
    box.append(head);
    box.append(el("div","carryover-counts",
      "タスク"+d.tasks.length+"件（未完了"+rest.length+"件／完了"+done+"件）・型"+d.templates.length+"個"));
    const list=el("div","carryover-tasks");
    if(!rest.length) list.append(el("div","carryover-empty","未完了のタスクはありません。"));
    sortItems(rest.map(t=>({t}))).slice(0,6).forEach(({t})=>{
      const row=el("div","carryover-task");
      row.append(el("span","carryover-title",t.title),
        el("span","carryover-due",(t.due?fmtDate(t.due):"期限なし")+"・"+t.status));
      list.append(row);
    });
    box.append(list);
    if(rest.length>6) box.append(el("div","note","ほか未完了"+(rest.length-6)+"件"));
    m.append(box);
    const oldRequests=Array.isArray(found.raw.requests)?found.raw.requests.length:0;
    if(oldRequests)
      m.append(el("div","note","前の依頼が"+oldRequests+"件あります。新しい画面には出ませんが、中身には残します。"));
    const a=el("div","actions");
    const go=btn("この中身で"+filename+"を新しくする","btn primary",async()=>{
      go.disabled=true;
      try{ await finishCarryover(handle,filename,original,found); }
      catch(e){
        carryoverError(e&&e.plain ? e.message
          : "新しくできませんでした。ファイルを開き直して、中身を確かめてください。");
      }
    });
    go.id="carryover-confirm";
    a.append(btn("やめる","btn",closeModal),go); m.append(a);
  });
}
async function finishCarryover(handle,filename,original,found){
  if(handle.requestPermission){
    const p=await handle.requestPermission({mode:"readwrite"});
    if(p!=="granted") throw plainError("ファイルへの許可がありませんでした。何も書き換えていません。");
  }
  const current=await (await handle.getFile()).text();
  if(current!==original)
    throw plainError("確認している間にファイルが変わりました。何も書き換えていません。もう一度選んでください。");
  const next=clone(found.raw);
  next.schema=3; next.kind="person"; next.initialized=true;
  next.revision=uid(); next.updatedAt=nowIso();   /* 古いタブが残っていても競合として止まる */
  const generated=serialize(PRISTINE,next);
  if(stableJson(inspectCarryover(generated,filename).raw)!==stableJson(next))
    throw plainError("引き継ぐ中身を確かめられませんでした。何も書き換えていません。");
  const w=await handle.createWritable();
  await w.write(generated);
  await w.close();
  const written=await (await handle.getFile()).text();
  if(stableJson(inspectCarryover(written,filename).raw)!==stableJson(next))
    throw plainError("書き換えた中身を確かめられませんでした。ファイルを開き直して確かめてください。");
  modal(m=>{
    m.append(el("h2","","引き継ぎました"));
    m.append(el("p","","ひな形を閉じて、いつもの"+filename+"を開いてください。"));
    const a=el("div","actions"); a.append(btn("閉じる","btn primary",closeModal)); m.append(a);
  });
}
async function exportData(){
  const text=JSON.stringify(data,null,2)+"\n";
  const name=fileStem(OWN_FILE)+"-データ-"+todayStr()+".json";
  if(window.showSaveFilePicker){
    try{
      const h=await window.showSaveFilePicker({suggestedName:name,
        types:[{description:"Task Folderのデータ",accept:{"application/json":[".json"]}}]});
      const w=await h.createWritable(); await w.write(text); await w.close(); return;
    }catch(e){ if(e&&e.name==="AbortError") return; }
  }
  const blob=new Blob([text],{type:"application/json;charset=utf-8"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download=name; document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

/* ---------- CSV ---------- */
function exportCsv(){
  const q=s=>'"'+String(s==null?"":s).replace(/"/g,'""')+'"';
  const rows=[["担当","件名","期限","状態","次の一手","タグ","記録","更新"]];
  for(const x of sortItems(scopedTasks()))
    rows.push([nameOf(x.owner),x.t.title,x.t.due,x.t.status,x.t.nextAction,(x.t.tags||[]).join(" / "),fmtTime(x.t.createdAt),fmtTime(x.t.updatedAt)]);
  const blob=new Blob(["\ufeff"+rows.map(r=>r.map(q).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download="task-folder-"+todayStr()+".csv"; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

/* 珍しい道具は左に並べず、1か所から開く。 */
function openTools(){
  modal(m=>{
    m.append(el("h2","","その他の道具"));
    const list=el("div","toolslist");
    const add=(id,label,icon,fn)=>{ const b=btn(label,"toolbtn",fn); b.id=id; b.prepend(svgIcon(icon,17)); list.append(b); return b; };
    const first=add("import-btn","まとめて取り込む","import",openImport);
    add("csv-btn","CSVを書き出す","share",()=>{ closeModal(); exportCsv(); });
    add("print-btn","印刷","print",()=>{ closeModal(); window.print(); });
    add("theme-btn","","appearance",()=>{
      themeMode = themeMode==="auto"?"light":themeMode==="light"?"dark":"auto";
      storeSet("task-folder-theme",themeMode); applyTheme();
    });
    m.append(list); applyTheme(); first.focus();
  });
}

/* ---------- 操作 ---------- */
$("connect-btn").addEventListener("click",connect);
$("new-btn").addEventListener("click",openNew);
$("template-btn").addEventListener("click",()=>openTemplateCreate());
$("template-btn").prepend(svgIcon("template",17));
$("tools-btn").addEventListener("click",openTools);
$("tools-btn").prepend(svgIcon("tools",17));
$("search").addEventListener("input",e=>{ query=e.target.value.trim(); renderNav(); renderTags(); renderHead(); renderList(); renderDetail(); });
document.addEventListener("keydown",e=>{
  const active=document.activeElement||{};
  const typing=["INPUT","TEXTAREA","SELECT"].includes(active.tagName)||active.isContentEditable;
  if(e.isComposing) return;   /* 変換中はどこでも触らない */
  const imeKey=e.keyCode===229;   /* 日本語入力に取られた最初のキー。入力・ダイアログの中では無効 */
  if(imeKey&&(typing||$("overlay"))) return;
  if(e.key==="Escape"&&!imeKey){
    if($("overlay")) closeModal();
    else if(query&&(!typing||active.id==="search")){ clearSearch(); if(active.id==="search") active.blur(); render(); }
    else if(typing) document.activeElement.blur();
    else if(tagFilter.length){ clearTagFilter(); render(); }
    return; }
  if(typing||e.metaKey||e.ctrlKey||e.altKey||$("overlay")) return;
  const i=visible.findIndex(x=>keyOf(x)===selected);
  /* ASCIIが届けばそれが正（配列変更を壊さない）。Process・かな等なら物理キーで補う。 */
  const ascii=e.key.length===1&&e.key>=" "&&e.key<="~";
  const ch=ascii ? (/^[a-z]$/i.test(e.key)?e.key.toLowerCase():"")
    : (/^Key[A-Z]$/.test(e.code||"")?e.code.slice(3).toLowerCase():"");
  /* SlashはJIS・USとも / のキー。Shift付き（?）は拾わない。 */
  const slash=e.key==="/"||(!ascii&&!e.shiftKey&&(e.code==="Slash"||e.code==="NumpadDivide"));
  if(imeKey&&!ch&&!slash) return;   /* IME経由でEsc・矢印・Enter・Spaceを横取りしない */
  const viewKey=!e.shiftKey&&ch ? VIEWS.find(v=>v[3]===ch) : null;
  if(viewKey){ e.preventDefault(); selectView(viewKey[0]); }
  else if(ch==="n"){ e.preventDefault(); openNew(); }
  else if(ch==="f"){ e.preventDefault(); openTagPicker(); }
  else if(ch==="k"){ e.preventDefault(); openTemplateCreate(); }   /* 型。Tは今日 */
  else if(ch==="s"){ const s=$("scope-select"); if(s){ e.preventDefault(); s.focus(); } }
  else if(slash){ e.preventDefault(); $("search").focus(); }
  else if(e.key==="ArrowDown"||e.key==="ArrowUp"){
    e.preventDefault();
    const n=visible[Math.max(0,Math.min(visible.length-1,i+(e.key==="ArrowDown"?1:-1)))];
    if(n){ selected=keyOf(n); render();
      const r=document.querySelector('.row[data-key="'+CSS.escape(selected)+'"]');
      if(r) r.scrollIntoView({block:"nearest"}); }
  }
  else if(e.key===" "&&active.tagName!=="BUTTON"){ const x=visible[i];
    if(x&&x.owner===ME){ e.preventDefault(); toggleDone(x.t); } }
  else if(ch==="e"||(e.key==="Enter"&&active.tagName!=="BUTTON")){
    const t=$("d-title")||$("a-next"); if(t){ e.preventDefault(); t.focus(); t.select&&t.select(); } }
});
/* 未接続の間だけ、フォルダのドラッグ＆ドロップでつなげる（正規のgetAsFileSystemHandle） */
window.addEventListener("dragover",e=>{
  if(connected || OWN_FILE===TEMPLATE_FILE) return;
  if(e.dataTransfer && [...e.dataTransfer.types].includes("Files")){
    e.preventDefault(); document.body.classList.add("dragging");
  }
});
window.addEventListener("dragleave",e=>{ if(!e.relatedTarget) document.body.classList.remove("dragging"); });
window.addEventListener("drop",async e=>{
  document.body.classList.remove("dragging");
  if(connected || OWN_FILE===TEMPLATE_FILE || !e.dataTransfer) return;
  const items=[...e.dataTransfer.items].filter(x=>x.kind==="file" && x.getAsFileSystemHandle);
  if(!items.length) return;
  e.preventDefault();
  const pending=items.map(x=>x.getAsFileSystemHandle()); /* dropの直後に呼ぶ必要がある */
  try{
    const handles=(await Promise.all(pending)).filter(Boolean);
    const folder=handles.find(h=>h.kind==="directory");
    if(!folder){
      bannerMsg="落としたのはファイルのようです。"+OWN_FILE+" ではなく、それが入っているフォルダを落としてください。";
      render(); return;
    }
    await connectWithHandle(folder);
  }catch(err){
    bannerMsg="フォルダを読めませんでした（"+(err&&err.message?err.message:err)+"）。"; render();
  }
});
window.addEventListener("focus",()=>{ if(connected) refreshAll(); });
document.addEventListener("visibilitychange",()=>{ if(!document.hidden&&connected) refreshAll(); });
setInterval(()=>{ if(connected&&!document.hidden) refreshAll(); },60000);   /* 控えめな間隔 */
window.addEventListener("beforeunload",e=>{ if(dirty){ e.preventDefault(); e.returnValue=""; } });
document.title="Task Folder - "+data.name;
idbGet().then(h=>{ storedDir=h; if(h&&!connected) render(); });
render();
