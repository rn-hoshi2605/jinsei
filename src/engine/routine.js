import kids from '../data/kidsList.js';
import scenes from '../data/eventsList.js';
import {addTimeline,partner} from './state.js';
import {clampStat,STAT_LABELS} from './util.js';

export const policies={balance:'バランス',int:'学習',sport:'運動',soc:'交流',art:'芸術'};
const skills=['int','sport','soc','art'];
const daily={
  int:['興味のある分野の本を読んだ。','新しい言葉をノートに書き留めた。'],
  sport:['走るフォームを練習した。','ボールを投げる練習をした。'],
  soc:['顔なじみと近況を話した。','初対面の人と話が弾んだ。'],
  art:['お気に入りの曲を練習した。','街の風景をスケッチした。']
};
const categorySkills='int int art int art art art art int soc int int sport sport int soc soc int soc happy'.split(' ');
const children=Object.values(kids).flatMap((items,i)=>items.map(label=>({
  key:categorySkills[i],label,min:/小説|推理|バンド|TikTok|作曲|間取り|将棋/.test(label)?10:/漫画|地図|動画|料理|手紙|日記/.test(label)?7:4
})));
export function routine(s,rng){
  const p=s.player,a=p.age;
  if(a<4)return;
  const focus=s.policy||'balance';
  const key=focus==='balance'||rng.next()<.2?rng.pick(focus==='balance'&&a<=12?[...skills,'happy']:skills):focus;
  const last=s.routine?.text;
  const pool=a<=12?children.filter(c=>c.min<=a&&c.key===key&&c.label!==last&&
    (!/家族/.test(c.label)||s.family.some(f=>f.alive))):[];
  const text=pool.length?rng.pick(pool).label:rng.pick(daily[key].filter(x=>x!==last));
  const old=p.stats[key];
  p.stats[key]=clampStat(old+(old>=85?Number(rng.chance(.25)):old>=65?1:2));
  const message=(pool.length?'自由時間に「'+text+'」を選んだ。':text)+' '+STAT_LABELS[key]+' ＋'+(p.stats[key]-old);
  s.routine={age:a,key,text,message};
  addTimeline(s,'routine',message);
}

// 同居・養育など未記録の事実を前提とする場面は有効にしない。
export function chooseScene(s,rng){
  const p=s.player,a=p.age,pt=partner(s);
  const available=[
    a<=6&&102,a<=10&&s.family.some(f=>f.alive&&f.relation!=='sibling')&&103,
    ...(p.school&&a<19?[105,107,108,109,110,111,113]:[]),
    a>=18&&112,p.job&&119,p.job&&120,p.job&&p.stats.happy<50&&121,
    pt&&a>=18&&129,pt&&a>=18&&130,
    p.savings<0&&139,p.savings>250&&140,p.stats.health<60&&145,
    s.policy!=='sport'&&146,p.stats.happy<45&&147,149,s.policy==='art'&&150,
    s.policy==='sport'&&151,p.savings>80&&152,153,154,p.job&&157,p.retired&&158,159,160
  ];
  const candidates=scenes.filter(e=>available.includes(Number(e.id.slice(1)))&&
    a>=Number(e.condition.match(/\d+/)[0])&&!s.seenScenes?.includes(e.id));
  if(!candidates.length)return null;
  const e=rng.pick(candidates);
  const options=e.choices.map((label,i)=>({label,id:e.id+'-'+i}));
  for(let i=options.length-1;i>0;i--){const j=rng.int(0,i);[options[i],options[j]]=[options[j],options[i]]}
  options.push({id:'skip',label:'今回は見送る'});
  return {type:'scene',title:e.title,text:e.condition.split('　')[1]+'。どうする？',options,ctx:{scene:e.id}};
}
export function respond(s,pd,opt){
  const id=pd.ctx.scene;
  s.seenScenes=[...(s.seenScenes||[]),id];
  if(opt.id==='skip')return '今回は見送った。';
  const label=opt.label;
  const key=/ピアノ|歌|絵画|楽器|音楽|描|バイオリン|写真|バレエ|作品/.test(label)?'art':
    /サッカー|運動|泳|走|ダンス|自転車|空手|縄跳び|ボール|スポーツ/.test(label)?'sport':
    /話|友|家族|誘|聞|謝|伝|紹介/.test(label)?'soc':
    /読|学|調べ|研究|勉強|計算|英会話|そろばん/.test(label)?'int':'happy';
  const stat=s.player.stats;
  const gain=Math.min(2,100-stat[key]);stat[key]+=gain;
  const msg='「'+label+'」を選んだ。'+STAT_LABELS[key]+' ＋'+gain;
  addTimeline(s,'scene',pd.title+'：'+msg);return msg;
}
