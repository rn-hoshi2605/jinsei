// v1.1 で直した不具合と、マスタデータ・ルール表の整合性
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/engine/game.js';
import { generateBirth } from '../src/engine/birth.js';
import { createRng } from '../src/engine/rng.js';
import { checkWhen } from '../src/engine/conditions.js';
import { drawJapanBirthplace, drawWorldBirthplace, JP_MUNICIPALITIES } from '../src/engine/birthplace.js';
import { availableScenes, choiceSkill, sceneMeta, routine } from '../src/engine/routine.js';
import { JP_BIRTH_WEIGHTS, JP_KIND_REGION } from '../src/data/birthplaceRules.js';
import { SCENE_RULES, KIDS_CATEGORY_SKILL } from '../src/data/routineRules.js';
import { JOB_CATEGORY_PROFILES } from '../src/data/jobCategories.js';
import { JOBS, jobById, employment } from '../src/data/jobs.js';
import { EVENTS } from '../src/data/events.js';
import { COUNTRIES } from '../src/data/countries.js';
import scenes from '../src/data/eventsList.js';
import kids from '../src/data/kidsList.js';
import master from '../src/data/jobsList.js';
import { timelineList, lifeView } from '../src/ui/views.js';
import { adultState, advance, advanceAll, act, NO_RANDOM } from './helpers.js';

const JP = COUNTRIES.find((c) => c.code === '392');

test('出生地: 日本は市区町村別出生数（人口動態統計）に比例し、出生環境は市区町村の種類から決まる', () => {
  assert.equal(JP_MUNICIPALITIES.length, 1892, '政令指定都市の「市」は区と重複するので除く');
  assert.ok(!JP_MUNICIPALITIES.some((m) => m.name === '札幌市'));
  assert.ok(JP_MUNICIPALITIES.every((m) => Number.isInteger(m.births) && m.births >= 0));
  const total = JP_MUNICIPALITIES.reduce((a, m) => a + m.births, 0);
  assert.equal(total, 671255, '令和7年の47都道府県計の合計と一致');
  assert.equal(Object.keys(JP_BIRTH_WEIGHTS).length, 1892);
  assert.equal(JP_BIRTH_WEIGHTS['北海道|札幌市中央区'], 1231);
  assert.equal(JP_BIRTH_WEIGHTS['富山県|富山市'], 2241);
  // 統計の比率と抽選結果がおおむね一致する（2万回）
  const rng = createRng(11);
  const N = 20000;
  const byPref = {};
  const byRegion = {};
  for (let i = 0; i < N; i++) {
    const bp = drawJapanBirthplace(rng);
    assert.equal(bp.basis, 'births');
    const m = JP_MUNICIPALITIES.find((x) => bp.text === `日本・${x.pref}${x.name}`);
    assert.ok(m, bp.text);
    assert.equal(bp.region, JP_KIND_REGION[m.kind]);
    byPref[m.pref] = (byPref[m.pref] || 0) + 1;
    byRegion[bp.region] = (byRegion[bp.region] || 0) + 1;
  }
  const share = (pref) => JP_MUNICIPALITIES.filter((m) => m.pref === pref).reduce((a, m) => a + m.births, 0) / total;
  for (const pref of ['東京都', '大阪府', '鳥取県']) {
    const expected = share(pref) * N;
    assert.ok(Math.abs(byPref[pref] - expected) < 4 * Math.sqrt(expected) + 5, `${pref}: ${byPref[pref]} / 期待 ${expected.toFixed(0)}`);
  }
  assert.ok(byRegion.urban > byRegion.rural * 3, JSON.stringify(byRegion));
});

test('出生地: 新しい人生はすべて具体的な地名か国名を持つ', () => {
  const rng = createRng(5);
  let jp = 0;
  for (let i = 0; i < 300; i++) {
    const s = generateBirth(rng);
    assert.ok(s.birthplace.startsWith(s.country.nameJa));
    assert.ok(['births', 'uniform', 'country'].includes(s.birthplaceBasis));
    if (s.country.code === '392') {
      jp++;
      assert.match(s.birthplace, /^日本・.+[都道府県].+[区市町村]$/);
      assert.equal(s.birthplaceBasis, 'births');
      const m = JP_MUNICIPALITIES.find((x) => s.birthplace === `日本・${x.pref}${x.name}`);
      assert.equal(s.region, JP_KIND_REGION[m.kind], '出生環境と出生地が矛盾しない');
      assert.match(s.timeline[0].text, new RegExp(`^${s.birthplace}で`));
    }
  }
  assert.ok(jp > 100 && jp < 200, `日本 ${jp}/300`);
  const noList = { code: 'x', nameJa: 'どこにもない国' };
  assert.deepEqual(drawWorldBirthplace(noList, createRng(1)), { text: 'どこにもない国', basis: 'country' });
});

test('職業: 工場スタッフは機械組立工、試作版IDも読める、カテゴリ既定値がそろう', () => {
  assert.equal(jobById('factory').title, '機械組立工');
  assert.equal(jobById('v11_機械組立工').id, 'factory');
  assert.ok(jobById('v11_機械設計技術者'));
  assert.equal(JOBS.length, 590);
  for (const c of Object.keys(master)) assert.ok(JOB_CATEGORY_PROFILES[c], c);
  assert.equal(new Set(JOBS.map((j) => j.id)).size, JOBS.length);
  assert.equal(employment({ jobId: 'part_time', title: 'x' }), 'アルバイト');
  assert.equal(employment({ jobId: 'v11_稲作農家', title: '稲作農家' }), '自営業');
  assert.equal(employment({ jobId: 'office_clerk', title: '一般事務員', contract: '契約社員' }), '契約社員');
});

test('アルバイト中に高校を卒業しても進路選択が出る', () => {
  const s = adultState({ age: 17, edu: 'middle', job: jobById('part_time') });
  s.player.school = { id: 'high', yearsDone: 2, startAge: 15 };
  const next = advance(s, createRng(2));
  assert.equal(next.pending?.type, 'after_high');
  const mid = adultState({ age: 14, edu: 'none', job: jobById('part_time') });
  mid.player.school = { id: 'middle', yearsDone: 2, startAge: 12 };
  assert.equal(advance(mid, createRng(2)).pending?.type, 'exam_high');
});

test('休職中は仕事のイベント・行動が出ず、復職できる', () => {
  let s = adultState({ age: 35, savings: 100, job: jobById('office_clerk') });
  s.year.actionsLeft = 1;
  s = act(s, 'leave', {}, createRng(1));
  assert.equal(s.player.job.leave, true);
  for (const id of ['work_bonus', 'promotion_offer', 'layoff']) {
    assert.equal(checkWhen(s, EVENTS.find((e) => e.id === id).when), false, id);
  }
  s = advance(s, createRng(1));
  const ids = G.getActions(s).map((a) => a.id);
  assert.ok(ids.includes('resume'));
  for (const id of ['work_hard', 'promotion', 'leave']) assert.ok(!ids.includes(id), id);
  s = act(s, 'resume', {}, createRng(1));
  assert.equal(s.player.job.leave, false);
  assert.ok(checkWhen(s, EVENTS.find((e) => e.id === 'work_bonus').when));
  // UAT3 020 で変更：ジムは趣味（hobby の gym）に統合
  assert.equal(G.getActions(adultState({ savings: 50 })).find((a) => a.id === 'hobby').options.find((o) => o.id === 'gym').cost, 10);
});

test('場面イベント: ルール表とマスタの整合', () => {
  const ids = new Set(scenes.map((e) => e.id));
  for (const id of Object.keys(SCENE_RULES)) assert.ok(ids.has(id), id);
  for (const c of Object.keys(kids)) assert.ok(KIDS_CATEGORY_SKILL[c], c);
  for (const e of scenes) assert.ok(sceneMeta(e).minAge >= 4 && sceneMeta(e).situation, e.id);
  const s = adultState({ age: 30, savings: -50 });
  const seen = availableScenes(s).map((e) => e.id);
  assert.ok(seen.includes('E138'), '赤字なら生活費の場面');
  assert.ok(!seen.includes('E139'), '赤字のときに「生活費を確保できた」は出さない');
  assert.ok(!seen.includes('E119'), '働いていなければ仕事の場面は出さない');
  assert.ok(seen.includes('E124'));
  const rich = adultState({ age: 30, savings: 300, job: jobById('office_clerk') });
  const r = availableScenes(rich).map((e) => e.id);
  assert.ok(r.includes('E139') && r.includes('E140') && r.includes('E119') && !r.includes('E124'));
  rich.player.job.leave = true;
  assert.ok(!availableScenes(rich).some((e) => e.id === 'E119'));
  rich.seenScenes = ['E140'];
  assert.ok(!availableScenes(rich).some((e) => e.id === 'E140'), '一度見た場面は出さない');
  const kid = adultState({ age: 5 });
  kid.player.school = null;
  assert.ok(availableScenes(kid).every((e) => sceneMeta(e).minAge <= 5));
  assert.equal(choiceSkill('ピアノで好きな曲を弾く'), 'art');
  assert.equal(choiceSkill('朝に近所を一周歩く'), 'sport');
  assert.equal(choiceSkill('言い過ぎたことを謝る'), 'soc');
  assert.equal(choiceSkill('間違えた問題を解き直す'), 'int');
  assert.equal(choiceSkill('目覚ましをかけずに寝る'), 'happy');
});

test('日課: 生活方針の能力が伸び、年表の既定表示からは外れる', () => {
  const s = adultState({ age: 20 });
  s.policy = 'art';
  const before = s.player.stats.art;
  routine(s, createRng(1, 0.9));
  assert.ok(s.player.stats.art > before || s.routine.key !== 'art');
  assert.equal(s.timeline.at(-1).type, 'routine');
  const html = lifeView(s, 'timeline', { running: false, speed: 1 });
  assert.ok(html.includes('日常の行動（1）'));
  assert.ok(!html.slice(html.indexOf('<ol class="timeline">')).includes(s.routine.text));
  const daily = lifeView(s, 'timeline', { tlFilter: 'daily' });
  assert.ok(daily.includes('aria-pressed="true" >✓ 日常の行動') || daily.includes('✓ 日常の行動'));
  assert.ok(daily.slice(daily.indexOf('<ol class="timeline">')).includes(s.routine.text));
  assert.ok(timelineList(s.timeline).includes(s.routine.text));
});

test('速度・方針ボタンは aria-pressed と ✓ で選択状態を示す', () => {
  const s = adultState({ age: 20 });
  s.policy = 'soc';
  const html = lifeView(s, 'actions', { running: true, speed: 2 });
  assert.match(html, /aria-pressed="true"[^>]*>✓ 2倍</);
  assert.match(html, /aria-pressed="false"[^>]*>1倍</);
  assert.match(html, /aria-pressed="true"[^>]*>✓ 交流</);
  assert.match(html, /data-act="play"[^>]*aria-pressed="true"/);
});

test('家族が亡くなった年は重要な出来事として記録する', () => {
  let found = null;
  for (let seed = 1; seed < 200 && !found; seed++) {
    let s = adultState({ age: 70, seed });
    for (const f of s.family) f.age = 99;
    s = advanceAll(s, createRng(seed), undefined, { forceNoEvent: true });
    if (s.phase !== 'ended' && s.family.some((f) => !f.alive)) found = s;
  }
  assert.ok(found, '99歳の家族が200回中1回も亡くならない');
  assert.ok(found.lastYearSummary.important.length > 0);
  assert.ok(found.timeline.some((t) => t.type === 'family_death'));
  assert.ok(availableScenes(found).some((e) => e.id === 'E156') || found.seenScenes?.includes('E156'));
  const quiet = advanceAll(adultState({ age: 30 }), createRng(1));
  assert.deepEqual(quiet.lastYearSummary.important, []);
});

test('自動進行で100年分すすめても例外が出ず、保存形式を満たす', async () => {
  const { loadSave, toJsonText } = await import('../src/engine/save.js');
  for (let seed = 1; seed <= 20; seed++) {
    const rng = createRng(seed);
    let s = generateBirth(rng);
    s.policy = ['balance', 'int', 'sport', 'soc', 'art'][seed % 5];
    for (let y = 0; y < 110 && s.phase !== 'ended'; y++) {
      s = G.advanceYear(s, s.rev, rng, { routine: true });
      let guard = 0;
      while (s.pending && guard++ < 20) {
        const opts = s.pending.options.filter((o) => !o.disabled);
        s = G.resolvePending(s, s.rev, s.pending.id, rng.pick(opts).id, rng);
      }
    }
    assert.deepEqual(loadSave(toJsonText(s)).state, s);
    assert.equal(new Set(s.seenScenes || []).size, (s.seenScenes || []).length, '同じ場面は二度出ない');
  }
});

void NO_RANDOM;
