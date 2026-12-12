import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR=path.dirname(fileURLToPath(import.meta.url)), ROOT=path.join(DIR,'..'), OUT=path.join(ROOT,'demo');
const tpl=fs.readFileSync(path.join(ROOT,'ひな形.html'),'utf8');
const pad=n=>String(n).padStart(2,'0');
const dstr=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const rel=n=>{const d=new Date();d.setDate(d.getDate()+n);return dstr(d);};
const iso=n=>{const d=new Date();d.setDate(d.getDate()+n);d.setHours(10,0,0,0);return d.toISOString();};
/* 同じデモを何度でも作れるよう、種つきの乱数だけを使う */
let seed=20261212;
const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);
  t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const pick=a=>a[Math.floor(rnd()*a.length)];
const between=(a,b)=>a+Math.floor(rnd()*(b-a+1));
let seq=0;

/* 平均的な目安: 係員4人+係長1人=1係5人、4係+課長+課長補佐=1課22人、6課+部長=133人。
   alert は課ごとの要確認の割合。課によって滞り方に差をつける。 */
const DEPTS=[
 {name:'ぽかぽか',alert:.12,sections:[
   ['計画',['庁舎案内','年間日程','会議運営','事業計画','アンケート']],
   ['庶務',['備品台帳','委託契約','文書保存','郵便料金','会議室']],
   ['広報',['広報原稿','チラシ','ホームページ','写真整理','行事案内']],
   ['記録',['会議記録','照会台帳','保存目録','引継ぎ','統計表']]]},
 {name:'くるくる',alert:.18,sections:[
   ['相談',['相談記録','夜間窓口','相談会','関係機関連携','事例集']],
   ['窓口',['窓口案内','待ち時間','多言語案内','受付番号','混雑対策']],
   ['補助',['補助金審査','不足書類','実績報告','交付決定','要綱改正']],
   ['地域',['地域行事','集会所','協働事業','出前講座','団体名簿']]]},
 {name:'もぐもぐ',alert:.25,sections:[
   ['企画',['年間企画','ニーズ調査','協議会','情報誌','来年度事業']],
   ['手続',['申請選考','施設名簿','給付確認','巡回相談','通知文']],
   ['支援',['相談窓口','訪問支援','研修','講座','事例集']],
   ['支給',['現況確認','支給データ','通知文','窓口対応','審査表']]]},
 {name:'きらきら',alert:.10,sections:[
   ['行事',['行事日程','会場調整','参加者名簿','案内文','アンケート']],
   ['講座',['講座企画','講師調整','受講案内','結果集計','会場設営']],
   ['案内',['案内表示','パンフレット','見学対応','予約表','問い合わせ']],
   ['点検',['設備点検','安全巡回','修繕計画','在庫管理','鍵の台帳']]]},
 {name:'のんびり',alert:.30,sections:[
   ['計画',['整備計画','利用調査','優先順位','説明会','調整会議']],
   ['維持',['補修台帳','巡回点検','苦情対応','清掃日程','備品交換']],
   ['契約',['入札仕様','工程管理','検査','契約書','支払い']],
   ['安全',['安全点検','標識','事故対策','訓練','避難経路']]]},
 {name:'わくわく',alert:.15,sections:[
   ['企画',['振興計画','助成事業','協議会','広報','来年度事業']],
   ['施設',['ホール運営','貸館','設備点検','修繕','指定管理']],
   ['事業',['公演事業','展示','ワークショップ','チケット','アンケート']],
   ['図書',['図書館行事','蔵書点検','移動図書館','読み聞かせ','新刊選定']]]},
];
const DOCS=['資料','一覧','案','日程','集計','案内文','仕様','報告書','照会回答','積算','手順','名簿'];
const VERBS=['まとめる','確認する','直す','集める','点検する','準備する','比べる','洗い出す'];
const NEXTS=['前回資料を開く','関係先へ電話する','数字を一か所に集める','案に赤を入れる','係長と五分確認する',
  '未確定の所を三つに絞る','昨年度のファイルを開く','相手先の一覧を作る','見出しだけ先に書く','現地の写真を見る'];
const COMMON=['定例','照会','予算','議会','契約','広報','来年度','会議'];

function makeTasks({topics,dept,section,remaining,completed,alertRate,offset=0}){
  const tasks=[], alerts=Math.max(0,Math.round(remaining*alertRate));
  for(let i=0;i<remaining;i++){
    const topic=topics[(i+offset)%topics.length];
    const title=topic+'の'+DOCS[(i*3+offset)%DOCS.length]+'を'+VERBS[(i*5+offset)%VERBS.length];
    const tags=[topic];
    if(rnd()<.55) tags.push(pick(COMMON));
    if(section&&rnd()<.3) tags.push(dept+section+'係');
    let due=between(0,35), status=pick(['未着手','対応中','対応中','返事待ち']),
        next=pick(NEXTS), age=between(0,6), created=between(8,40), statusAge=Math.min(age,between(0,4));
    if(i<alerts){ /* 要確認は理由を一つずつ、全部が期限切れにはしない */
      const kind=i%6;
      if(kind===0){ due=-between(1,9); age=between(0,6); }
      else if(kind===1){ due=between(8,14); status='対応中'; age=between(8,18); statusAge=age; }
      else if(kind===2){ due=between(15,29); status='返事待ち'; statusAge=between(7,14); age=between(0,6); }
      else if(kind===3){ due=between(8,14); status='対応中'; next=''; }
      else if(kind===4){ due=null; status='対応中'; created=between(14,30); }
      else { due=between(0,7); status='未着手'; }
    } else if(status==='未着手'&&due<=7) due=between(8,35); /* 遠い仕事は静かに寝かせる */
    tasks.push({id:'demo-task-'+(++seq),title,due:due===null?'':rel(due),status,nextAction:next,
      tags:[...new Set(tags)],createdAt:iso(-created),updatedAt:iso(-age),statusChangedAt:iso(-statusAge)});
  }
  for(let i=0;i<completed;i++){
    const topic=topics[(i+offset+2)%topics.length];
    tasks.push({id:'demo-task-'+(++seq),
      title:topic+'の'+DOCS[(i*7+offset)%DOCS.length]+'を終えた',due:rel(-between(2,45)),
      status:'完了',nextAction:'',tags:[topic],createdAt:iso(-between(30,80)),
      updatedAt:iso(-between(1,30)),statusChangedAt:iso(-between(1,30))});
  }
  return tasks;
}
const req=(title,assignee,due,tag)=>({id:'demo-request-'+(++seq),title,
  assignee:'file:'+assignee+'.html',due:rel(due),tag,createdAt:iso(-1)});

const P=[]; /* [file/name, title, unit, manager, tasks, requests] */
P.push(['部長','部長','ぽかぽか部','',
  makeTasks({topics:['部内方針','議会答弁','来年度予算','組織改正'],dept:'',section:'',
    remaining:5,completed:4,alertRate:.2}),
  [req('課の要確認を週末までに棚卸しする','もぐもぐ課長',5,'来年度'),
   req('契約の遅れを一枚にまとめる','のんびり課長',4,'議会')]]);
for(const d of DEPTS){
  const chief=d.name+'課長', deputy=d.name+'課長補佐';
  const deptTopics=d.sections.map(s=>s[1][0]);
  P.push([chief,'課長',d.name+'課','部長',
    makeTasks({topics:deptTopics,dept:d.name,section:'',remaining:between(4,7),completed:5,alertRate:d.alert}),
    [req(d.name+'課の要確認を係ごとに確認する',deputy,5,'定例')]]);
  P.push([deputy,'課長補佐',d.name+'課',chief,
    makeTasks({topics:deptTopics,dept:d.name,section:'',remaining:between(6,9),completed:6,alertRate:d.alert,offset:1}),
    [req('係の滞っている照会を集める',d.name+d.sections[0][0]+'係長',4,'照会')]]);
  for(const [section,topics] of d.sections){
    const leader=d.name+section+'係長';
    P.push([leader,'係長',d.name+'課 '+section+'係',deputy,
      makeTasks({topics,dept:d.name,section,remaining:between(8,12),completed:8,alertRate:d.alert,offset:2}),
      rnd()<.7?[req(topics[0]+'の進み具合を表にする',d.name+section+'係員1',4,topics[0])]:[]]);
    for(let i=1;i<=4;i++)
      P.push([d.name+section+'係員'+i,'係員',d.name+'課 '+section+'係',leader,
        makeTasks({topics,dept:d.name,section,remaining:between(15,25),completed:between(8,15),
          alertRate:d.alert,offset:i}),[]]);
  }
}
if(P.length!==133) throw new Error('133人のはずが'+P.length+'人です');
fs.mkdirSync(OUT,{recursive:true});
for(const f of fs.readdirSync(OUT).filter(f=>f.endsWith('.html'))) fs.rmSync(path.join(OUT,f));
let remaining=0;
for(const [name,title,unit,mgr,tasks,requests] of P){
  remaining+=tasks.filter(t=>t.status!=='完了').length;
  const data={schema:3,kind:'person',id:'file:'+name+'.html',name,title,unit,
    managerId:mgr?'file:'+mgr+'.html':'',initialized:true,configured:true,
    revision:'demo-'+name,updatedAt:iso(0),tasks,requests,accepted:[],templates:[]};
  const json=JSON.stringify(data).replace(/</g,'\\u003c');
  const html=tpl.replace(/(<script[^>]*id="app-data"[^>]*>)[\s\S]*?(<\/script>)/i,(m,a,b)=>a+json+b)
                .replace('<title>Task Folder - ひな形</title>','<title>Task Folder - '+name+'</title>');
  fs.writeFileSync(path.join(OUT,name+'.html'),html);
}
console.log(P.length+'人の架空デモを demo/ に作りました（残り'+remaining+'件）');
