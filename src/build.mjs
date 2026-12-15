import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(DIR, '..');
const css = fs.readFileSync(path.join(DIR,'style.css'),'utf8')
  + `\n.whoname{font-size:14.5px;font-weight:700;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.detail .field input#d-title{font-size:17px;font-weight:700}
`;
const js = fs.readFileSync(path.join(DIR,'app.js'),'utf8');
/* favicon。直下の favicon.svg を読み、単一HTMLで持ち運べるよう data URI で埋める。 */
const FAVICON = 'data:image/svg+xml,' + encodeURIComponent(fs.readFileSync(path.join(OUT,'favicon.svg'),'utf8').trim());
/* 全員同じひな形。人数分コピーし、初回接続で表示名・役職・直属の上司を決める。 */
const FILES_TO_BUILD = [
  {file:'ひな形.html', label:'ひな形',
   data:{schema:3, kind:'person', id:'', name:'担当者', title:'', unit:'', managerId:'',
         initialized:false, configured:false, revision:'initial-person-template', updatedAt:'',
         tasks:[], requests:[], accepted:[], templates:[]}},
];
function html(p){
  const data = p.data;
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Task Folder - ${p.label}</title>
<link rel="icon" href="${FAVICON}">
<script type="application/json" id="app-data">${JSON.stringify(data)}</script>
<style>${css}</style>
</head>
<body>
<div class="app">
  <aside class="side">
   <div class="sidescroll">
    <div class="logo"><div class="mark"><svg class="icn" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 6.5"/></svg></div><div><b>Task Folder</b><span>MAY THE FILE BE WITH YOU</span></div></div>
    <div class="peoplebox" id="who-box"></div>
    <div class="peoplebox" id="scope-box"></div>
    <div class="navlabel">表示</div>
    <nav id="nav"></nav>
    <div id="tag-section"></div>
    <div class="navlabel">道具</div>
    <div class="sideactions">
      <button id="template-btn" type="button">型から作る</button>
      <button id="import-btn" type="button">まとめて取り込む</button>
      <button id="csv-btn" type="button">CSVを書き出す</button>
      <button id="print-btn" type="button">印刷</button>
      <button id="theme-btn" type="button">外観：自動</button>
    </div>
   </div>
    <div class="foot" id="save-foot"></div>
  </aside>
  <main class="main">
    <div class="top">
      <div class="search"><svg class="icn" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg><input id="search" type="search" placeholder="タスクを検索" autocomplete="off"><kbd>/</kbd></div>
      <button class="btn" id="connect-btn" type="button">フォルダを選ぶ</button>
      <button class="btn" id="request-btn" type="button" style="display:none">直属へ依頼<kbd>R</kbd></button><button class="btn primary" id="new-btn" type="button">＋ 新しいタスク<kbd>N</kbd></button>
    </div>
    <div id="banner"></div>
    <div class="head"><h1 id="view-title"></h1><div class="date" id="today-label"></div><div class="summary" id="summary"></div></div>
    <div id="filter"></div>
    <div id="cards"></div>
    <div class="list" id="list"></div>
    <div class="keys">
      <span><kbd>N</kbd>新規</span><span><kbd>↑</kbd><kbd>↓</kbd>移動</span><span><kbd>Enter</kbd>開く</span>
      <span><kbd>Space</kbd>完了</span><span><kbd>/</kbd>検索</span>
    </div>
  </main>
  <aside class="detail" id="detail"></aside>
</div>
<div id="modal-root"></div>
<script id="app-main">
${js}</script>
</body>
</html>
`;
}
fs.mkdirSync(OUT,{recursive:true});
for(const p of FILES_TO_BUILD){
  const f = path.join(OUT,p.file);
  fs.writeFileSync(f, html(p));
  console.log(p.file, fs.statSync(f).size);
}
