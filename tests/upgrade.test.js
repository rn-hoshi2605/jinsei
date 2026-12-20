import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as G from '../src/engine/game.js';
import {generateBirth} from '../src/engine/birth.js';
import {createRng} from '../src/engine/rng.js';
import {loadSave,toJsonText} from '../src/engine/save.js';
import {JOBS} from '../src/data/jobs.js';
import {adultState,act} from './helpers.js';
import {lifeView,sheetView,birthView} from '../src/ui/views.js';
import kids from '../src/data/kidsList.js';
import scenes from '../src/data/eventsList.js';
import japan from '../src/data/jpList.js';
import world from '../src/data/worldList.js';
test('v1の実データ形式から移行',()=>{
 const old=JSON.parse(readFileSync(new URL('./fixtures/v1.json',import.meta.url)));
 const s=loadSave(old).state;
 assert.equal(s.schema,2);assert.deepEqual(s.timeline,old.life.timeline);
 assert.deepEqual(s.player.stats,{...old.life.player.stats,art:50,sport:50});
 assert.deepEqual(s,loadSave(toJsonText(s)).state);
});
test('分類と件数',()=>{
 assert.equal(new Set(JOBS.map(j=>j.title)).size,590);
 assert.equal(new Set(JOBS.map(j=>j.category)).size,31);
 assert.equal(Object.values(kids).flat().length,200);
 assert.equal(scenes.length,59);assert.ok(scenes.every(e=>e.choices.length===10));
 assert.equal(Object.values(japan).flat().length,1912);assert.equal(Object.values(world).flat().length,3793);
});
// UAT3 020 で変更：ジムは趣味「筋トレ（ジム）」（hobby の gym）に統合。効果は健康が中心（運動能力は0〜1）
test('健康・能力を分離、1回だけ決済',()=>{
 for(const id of ['hobby','checkup','sports','drawing']){
 const base=adultState({savings:150});base.year.actionsLeft=1;
 const params=id==='hobby'?{contractId:'gym'}:{};
 const result=act(base,id,params,createRng(3)),stats=result.player.stats;
 const keys=id==='hobby'?['health']:[id==='sports'?'sport':id==='drawing'?'art':'health'];
 for(const k of ['health','sport','art']){
  if(id==='hobby'&&k==='sport')assert.ok(stats.sport>=base.player.stats.sport);
  else assert.ok(keys.includes(k)?stats[k]>base.player.stats[k]:stats[k]===base.player.stats[k],id+k);
 }
 const a=G.getActions(base).find(a=>a.id===id);
 const fee=id==='hobby'?a.options.find(o=>o.id==='gym').cost:a.cost;
 assert.equal(result.player.savings,150-fee);
 assert.throws(()=>act(result,id,params,createRng(5)));
 }
});
test('年齢進行と選択中データの復元',()=>{
 const seen=new Set();
 for(let i=0;i<30;i++){
  const rng=createRng(i);let s=generateBirth(rng);
  assert.ok(!birthView(s).includes('所得係数'));
  s=G.setPolicy(s,s.rev,'art');
  for(let n=0;n<300&&s.phase!=='ended';n++){
    if(s.pending){
      const pd=s.pending;
      if(pd.type==='scene'){
        seen.add(pd.ctx.scene);
        s=loadSave(toJsonText(s)).state;
        assert.deepEqual(s.pending,pd);
        assert.match(sheetView({type:'pending'},s,{}),/すべての選択肢/);
      }
      s=G.resolvePending(s,s.rev,pd.id,pd.options.find(o=>!o.disabled).id,rng);
    }else{
      if(i===0)assert.match(lifeView(s,'actions',{speed:1}),/再生/);
      s=G.advanceYear(s,s.rev,rng,{routine:true});
    }
  }
  assert.equal(s.phase,'ended');assert.equal(s.policy,'art');
  assert.equal(s.ledgerHistory.length,s.death.age+1);
 }
 assert.ok(seen.size>=10);
});
