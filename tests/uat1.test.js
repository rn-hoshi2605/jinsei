// UAT 1回目の指摘（001〜009）の確認テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng, createScriptedRng } from '../src/engine/rng.js';
import * as G from '../src/engine/game.js';
import { enrollSchool } from '../src/engine/school.js';
import { pickDeathCause } from '../src/engine/mortality.js';
import { drawDestination, travelOptions } from '../src/engine/travel.js';
import { DEATH_CAUSES } from '../src/data/deathCauses.js';
import { CONTRACTS } from '../src/data/contracts.js';
import { TRAVEL_OPTIONS } from '../src/data/travel.js';
import { COUNTRIES } from '../src/data/countries.js';
import { ACTIONS } from '../src/data/actions.js';
import { loadSave, toJsonText } from '../src/engine/save.js';
import { lifeView, sheetView, filterTimeline, timelineGroup } from '../src/ui/views.js';
import { adultState, act, advance, resolve, NO_RANDOM } from './helpers.js';
import { jobById } from '../src/data/jobs.js';
import { qualDef, qualView } from '../src/engine/quals.js';
import fs from 'node:fs';

/** 高校3年の年末（卒業 → 進路選択） */
function highSchoolSenior() {
  const s = adultState({ age: 17, savings: 0, edu: 'middle' });
  enrollSchool(s, 'high');
  s.player.school.yearsDone = 2;
  return advance(s, createRng(1));
}

// UAT3 015 で変更：「大学を受験する」は区分・学部・学費の負担方法を選ぶ画面（univ_exam）に進み、そこで受験する。
// 合否の記録・確率の整合・不合格後の選び直しを確かめる内容は変えていない。
test('001 大学受験: 合格・不合格とも結果（確率・合否）を記録し、不合格なら進路を選び直す', () => {
  const sH = highSchoolSenior();
  assert.equal(sH.pending.type, 'after_high');
  const s0 = resolve(sH, 'university', createRng(1));
  assert.equal(s0.pending.type, 'univ_exam');
  const opt = s0.pending.options.find((o) => o.id === 'univ_private');
  assert.ok(opt.pct > 0 && opt.pct < 100);

  // 出目 = 確率−1 → 合格（抽選は「出目 < 確率」で成功）
  const pass = resolve(s0, 'univ_private', createScriptedRng([opt.pct - 1]));
  const r1 = pass.lastResult;
  assert.equal(r1.success, true);
  assert.equal(r1.pct, opt.pct, '事前に表示した確率で抽選する');
  assert.equal(r1.roll, opt.pct - 1);
  assert.equal(r1.title, '私立大学受験の結果');
  assert.equal(r1.headline, '合格しました。');
  assert.equal(r1.pctLabel, '合格確率');
  assert.equal(r1.mustShow, true);
  assert.equal(r1.show, true);
  assert.equal(r1.seen, false);
  assert.equal(pass.player.school.id, 'univ_private');

  // 出目 = 確率 → 不合格。残りの進路で選択をやり直す
  const fail = resolve(s0, 'univ_private', createScriptedRng([opt.pct]));
  const r2 = fail.lastResult;
  assert.equal(r2.success, false);
  assert.equal(r2.headline, '残念ながら、不合格でした。');
  assert.equal(r2.mustShow, true);
  assert.ok(fail.pending, '不合格後も進路の選択が続く');
  assert.ok(!fail.pending.options.some((o) => o.id === 'univ_private'), '受験済みの大学は選択肢から外れる');
  assert.ok(fail.pending.options.some((o) => o.id === 'back'), 'ほかの進路を選べる');

  // 結果シートには不合格・確率・次に取れる行動が出る
  const html = sheetView({ type: 'result', fromState: true }, fail, { running: true });
  assert.ok(html.includes('【私立大学受験の結果】'));
  assert.ok(html.includes('残念ながら、不合格でした。'));
  assert.ok(html.includes(`合格確率：<strong>${opt.pct}％</strong>`));
  assert.ok(html.includes('次に取れる行動'));
  assert.ok(html.includes('ほかの進路を選ぶ'));

  // 大学以外の進路に戻り、働く道へ
  const back = resolve(fail, 'back', createRng(2));
  assert.equal(back.pending.type, 'after_high');
  assert.ok(back.pending.options.some((o) => o.id === 'ronin'));
  const after = resolve(back, 'work', createRng(2));
  assert.equal(after.pending, null);
  assert.equal(after.player.flags.ronin, false);
});

test('001 結果は一度だけ抽選し、確認済みの記録は保存・復元しても変わらない', () => {
  const s0 = resolve(highSchoolSenior(), 'university', createRng(1));
  const fail = resolve(s0, 'univ_private', createScriptedRng([99]));
  const restored = loadSave(toJsonText(fail)).state;
  assert.deepEqual(restored.lastResult, fail.lastResult, '再読み込みで抽選し直さない');
  const acked = G.acknowledgeResult(restored, restored.rev, restored.lastResult.id);
  assert.equal(acked.lastResult.seen, true);
  assert.equal(acked.lastResult.roll, fail.lastResult.roll);
  assert.throws(() => G.acknowledgeResult(acked, acked.rev, 'other'), (e) => e.code === 'stale');
  assert.throws(() => G.acknowledgeResult(restored, restored.rev - 1, restored.lastResult.id), (e) => e.code === 'stale');
});

test('001 確率と抽選の整合: 表示した確率どおりに成否が分かれる（昇進・資格・告白・プロポーズ・応募）', () => {
  const base = adultState({ age: 30, savings: 200, job: jobById('office_clerk') });
  base.player.performance = 100;
  base.player.job.yearsInJob = 5;
  const item = G.getActions(base).find((a) => a.id === 'promotion');
  if (item?.enabled) {
    const ok = act(base, 'promotion', {}, createScriptedRng([item.pct - 1]));
    const ng = act(base, 'promotion', {}, createScriptedRng([item.pct]));
    assert.equal(ok.lastResult.success, true);
    assert.equal(ng.lastResult.success, false);
    assert.equal(ok.lastResult.title, '昇進の結果');
    assert.equal(ng.lastResult.pct, item.pct);
  }
  // UAT3 019 で変更：「簿記の試験を受ける」は「資格に挑戦する」（日商簿記2級を受験）に統合した
  const q = qualView(base, qualDef('bookkeeping'));
  const qr = act(base, 'qual', { qualId: 'bookkeeping', mode: 'exam' }, createScriptedRng([q.pct]));
  assert.equal(qr.lastResult.success, false);
  assert.equal(qr.lastResult.pct, q.pct, '表示した確率で抽選する');
  assert.equal(qr.lastResult.title, '日商簿記2級の試験の結果');
  assert.equal(act(base, 'qual', { qualId: 'bookkeeping', mode: 'exam' }, createScriptedRng([q.pct - 1])).lastResult.success, true);
  assert.ok(qr.lastResult.hints.length > 0);
  // 1万回の抽選で、成功率が確率に近い
  let wins = 0;
  const rng = createRng(9);
  for (let i = 0; i < 10000; i++) if (rng.int(0, 99) < 37) wins++;
  assert.ok(Math.abs(wins / 10000 - 0.37) < 0.02);
});

test('002 行動0回: 行動は選べないが「次の年へ」で進める。終了の案内を表示する', () => {
  let s = adultState({ age: 30, savings: 100 });
  s.year.actionsLeft = 1;
  s = act(s, 'rest', {}, createRng(1));
  assert.equal(s.year.actionsLeft, 0);
  assert.ok(G.getActions(s).filter((a) => a.kind !== 'jobSearch').every((a) => !a.enabled));
  assert.throws(() => act(s, 'rest', {}, createRng(1)), (e) => e.code === 'disabled');
  // 結果シートに終了の案内と3つのボタン
  const html = sheetView({ type: 'result', fromState: true }, s, { running: true });
  assert.ok(html.includes('今年の行動は終了しました'));
  assert.ok(html.includes('data-act="ack-result" data-arg="play"'));
  assert.ok(html.includes('data-act="ack-result" data-arg="next"'));
  assert.ok(html.includes('data-act="ack-result" data-arg="back"'));
  // 確認後の生活画面にも案内（止まって見えない）
  s = G.acknowledgeResult(s, s.rev, s.lastResult.id);
  const life = lifeView(s, 'actions', { running: false, speed: 1 });
  assert.ok(life.includes('今年の行動は終了しました'));
  assert.ok(life.includes('▶ 自動進行を再開'));
  assert.ok(life.includes('data-act="next-year"'));
  // 次の年へ進める
  const next = advance(s, createRng(2));
  assert.equal(next.player.age, 31);
  assert.ok(next.year.actionsLeft > 0);
});

test('003 キャンセルは状態を変えない（費用・行動回数）。必須の選択には閉じるボタンがない', () => {
  const s = adultState({ age: 30, savings: 100 });
  // 選択肢シート・確認シートを開くだけでは state は変わらない（UI は state を変更しない）
  const snap = JSON.stringify(s);
  const opt = sheetView({ type: 'options', actionId: 'travel' }, s, {});
  assert.ok(opt.includes('× 閉じる'));
  assert.ok(opt.includes('旅行をやめる'));
  const conf = sheetView({ type: 'confirm-action', actionId: 'brand' }, s, {});
  assert.ok(conf.includes('× 閉じる') && conf.includes('キャンセル'));
  assert.equal(JSON.stringify(s), snap);
  // 必須の選択（未決の選択）は閉じられない
  const pd = highSchoolSenior();
  const p = sheetView({ type: 'pending' }, pd, {});
  assert.ok(!p.includes('close-sheet'));
  assert.ok(p.includes('必須の選択'));
});

test('005 支出: 金額の事前表示・残高の整合・所持金不足・二重支払いの防止', () => {
  const s = adultState({ age: 30, savings: 40 });
  const brand = G.getActions(s).find((a) => a.id === 'brand');
  assert.equal(brand.cost, 30);
  const html = sheetView({ type: 'confirm-action', actionId: 'brand' }, s, {});
  for (const t of ['費用', '現在の貯金', '実行後の貯金', '期待効果', '40万円', '10万円', '実行する（30万円）']) assert.ok(html.includes(t), t);
  const after = act(s, 'brand', {}, createRng(1));
  assert.equal(after.player.savings, 10);
  assert.deepEqual(after.year.ledger.extras.at(-1), { label: 'ブランド品を買う', amount: -30, type: 'once', age: 30 });
  assert.throws(() => act(after, 'brand', {}, createRng(1)), (e) => e.code === 'disabled', '残高10万円では買えない');
  assert.throws(() => G.performAction(after, s.rev, 'brand', {}, createRng(1)), (e) => e.code === 'stale', '同じ操作の二重送信');
  // 所持金不足
  const poor = adultState({ age: 30, savings: 5 });
  const b2 = G.getActions(poor).find((a) => a.id === 'brand');
  assert.equal(b2.enabled, false);
  assert.match(b2.reason, /貯金が足りない/);
  assert.ok(sheetView({ type: 'confirm-action', actionId: 'brand' }, poor, {}).includes('貯金が足りないため実行できません'));
  // 年末の精算で重ねて引かれない
  const y = advance(after, createRng(3));
  const led = y.ledgerHistory.at(-1);
  assert.equal(led.end, led.start + led.income - led.tax - led.living + led.extras.reduce((a, e) => a + e.amount, 0));
  // 家計の画面に支出の履歴
  assert.ok(lifeView(y, 'money', {}).includes('ブランド品を買う'));
});

test('005 国の物価係数を金額に反映する', () => {
  const s = adultState({ age: 30, savings: 500 });
  s.country.coef.cost = 0.5;
  assert.equal(G.getActions(s).find((a) => a.id === 'brand').cost, 15);
  assert.equal(travelOptions(s).find((o) => o.id === 'overseas').cost, 25);
  // UAT3 020 で変更：ジムは趣味（筋トレ）に統合した
  assert.equal(G.actionOptions(s, 'hobby').find((o) => o.id === 'gym').cost, 5);
});

// UAT3 020 で変更：ジム・習い事は「新しい趣味を始める」（hobby）に統合した。契約・自動継続・やめる・所持金不足の確認は同じ
test('005 年間契約: 契約・自動更新・解約・所持金不足での終了', () => {
  let s = adultState({ age: 30, savings: 40 });
  s.year.actionsLeft = 2;
  const before = s.player.stats.health;
  s = act(s, 'hobby', { contractId: 'gym' }, createRng(1));
  assert.equal(s.player.savings, 30);
  assert.equal(s.year.actionsLeft, 1);
  assert.ok(s.player.stats.health > before);
  assert.deepEqual(s.player.contracts.map((c) => c.id), ['gym']);
  assert.equal(s.year.ledger.extras.at(-1).type, 'contract');
  // 契約中は同じ契約を選べない
  assert.equal(G.actionOptions(s, 'hobby').find((o) => o.id === 'gym').disabled, true);
  assert.throws(() => act(s, 'hobby', { contractId: 'gym' }, createRng(1)));
  // 翌年の初めに自動更新（1回だけ）
  s.player.savings = 500;
  s.year.ledger.start = 500;
  s.year.ledger.extras = [];
  const y = advance(s, createRng(2));
  assert.equal(y.year.ledger.extras.filter((e) => e.type === 'contract').length, 1);
  assert.equal(y.year.ledger.extras[0].amount, -10);
  assert.ok(y.lastYearSummary.notes.some((n) => n.includes('筋トレ（ジム）を続けた')));
  // 解約（行動回数を使わない）
  const left = y.year.actionsLeft;
  const c = G.cancelContract(y, y.rev, 'gym');
  assert.equal(c.player.contracts.length, 0);
  assert.equal(c.year.actionsLeft, left);
  assert.equal(c.player.savings, y.player.savings, '返金・追加の支払いなし');
  assert.ok(c.timeline.some((t) => t.type === 'contract_end'));
  const y2 = advance(c, createRng(3));
  assert.equal(y2.year.ledger.extras.filter((e) => e.type === 'contract').length, 0, '解約後は更新しない');
  // 所持金不足で更新できなければ終了
  let p = adultState({ age: 30, savings: 15 });
  p = act(p, 'hobby', { contractId: 'lesson_lang' }, createRng(1));
  assert.equal(p.player.savings, 0);
  p.year.ledger.start = 0;
  p.year.ledger.extras = [];
  const y3 = advance(p, createRng(4));
  if (y3.player.savings < 15) {
    assert.equal((y3.player.contracts || []).length, 0);
    assert.ok(y3.lastYearSummary.notes.some((n) => n.includes('続けられなかった')));
  }
});

test('006 旅行: 国内は居住国（出生国）、海外は居住国以外。年表・家計に記録し、行動を1回使う', () => {
  const jp = adultState({ age: 30, savings: 100 });
  const rng = createRng(5);
  for (let i = 0; i < 200; i++) {
    const d = drawDestination(jp, 'domestic', rng);
    assert.equal(d.country, '日本');
    const o = drawDestination(jp, 'overseas', rng);
    assert.notEqual(o.country, '日本');
  }
  const fr = adultState({ age: 30, savings: 100 });
  const c = COUNTRIES.find((x) => x.code === '250');
  fr.country = { ...fr.country, code: c.code, nameJa: c.nameJa };
  for (let i = 0; i < 100; i++) {
    assert.equal(drawDestination(fr, 'domestic', rng).country, c.nameJa);
    assert.notEqual(drawDestination(fr, 'overseas', rng).country, c.nameJa);
  }
  let s = adultState({ age: 30, savings: 100 });
  const left = s.year.actionsLeft;
  s = act(s, 'travel', { optionId: 'domestic' }, createRng(6));
  assert.equal(s.player.savings, 90);
  assert.equal(s.year.actionsLeft, left - 1);
  assert.equal(s.timeline.at(-1).type, 'travel');
  assert.match(s.year.ledger.extras.at(-1).label, /^国内旅行（/);
  assert.equal(s.lastResult.travel.cost, 10);
  assert.ok(s.lastResult.travel.destination && s.lastResult.travel.episode);
  const html = sheetView({ type: 'result', fromState: true }, s, {});
  assert.ok(html.includes('行き先') && html.includes('費用'));
  // 海外旅行は50万円。足りなければ選べない
  const op = G.actionOptions(s, 'travel').find((o) => o.id === 'overseas');
  assert.equal(op.cost, 50);
  assert.equal(op.disabled, false);
  const poor = adultState({ age: 30, savings: 20 });
  assert.equal(G.actionOptions(poor, 'travel').find((o) => o.id === 'overseas').disabled, true);
  assert.throws(() => act(poor, 'travel', { optionId: 'overseas' }, createRng(1)), (e) => e.code === 'disabled');
});

test('007 死因: 年齢と整合し（若年に老衰なし）、死亡判定とは別に抽選する', () => {
  const rng = createRng(11);
  const seen = new Set();
  for (let i = 0; i < 3000; i++) {
    const age = rng.int(0, 110);
    const c = pickDeathCause(rng, { age, ill: rng.chance(0.2), history: rng.chance(0.3), health: rng.int(10, 100), region: rng.pick(['urban', 'rural']) });
    seen.add(c.id);
    if (age < 85) assert.notEqual(c.id, 'old_age', `${age}歳で老衰`);
    if (age < 15) assert.ok(!['heart_attack', 'stroke'].includes(c.id), `${age}歳で${c.label}`);
    assert.ok(DEATH_CAUSES.some((d) => d.id === c.id));
  }
  for (const g of ['disease', 'accident', 'disaster', 'other']) assert.ok(DEATH_CAUSES.some((d) => d.group === g && seen.has(d.id)), g);
  // 高齢では老衰が多い
  let old = 0;
  for (let i = 0; i < 1000; i++) if (pickDeathCause(rng, { age: 95, health: 50 }).id === 'old_age') old++;
  assert.ok(old > 200);
  // 終了画面・自伝・年表に死因
  const s = adultState({ age: 90, savings: 10 });
  s.player.stats.health = 1;
  let e = s;
  for (let i = 0; i < 40 && e.phase !== 'ended'; i++) {
    e = G.advanceYear(e, e.rev, createRng(i), { forceNoEvent: true });
    while (e.pending) e = resolve(e, e.pending.options[0].id, createRng(i));
  }
  assert.equal(e.phase, 'ended');
  assert.ok(e.death.causeId && e.death.causeGroup);
  assert.ok(e.timeline.at(-1).text.includes(`死因：${e.death.cause}`));
  assert.ok(sheetView({ type: 'summary' }, e, {}).includes(`死因：${e.death.cause}`));
});

test('008/009 家族の出来事を年表に保存し、灰色で表示・絞り込みできる', () => {
  let s = adultState({ age: 40, savings: 100 });
  s.player.stats.health = 100;
  for (const f of s.family) f.age = 118;
  s = G.advanceYear(s, s.rev, createRng(3), { forceNoEvent: true, forceSurvive: false });
  while (s.pending) s = resolve(s, s.pending.options[0].id, createRng(3));
  const fam = s.timeline.filter((t) => t.type === 'family_death');
  if (s.phase !== 'ended') {
    assert.ok(fam.length > 0);
    assert.ok(fam[0].text.includes('死因：'));
    assert.equal(timelineGroup(fam[0]), 'family');
    assert.ok(s.lastYearSummary.important.length > 0, '家族の死亡は重要なお知らせ');
    const html = lifeView(s, 'timeline', { tlFilter: 'family' });
    assert.ok(html.includes('tl-family'));
    assert.ok(html.includes('tl-important'));
    assert.ok(filterTimeline(s.timeline, 'self').every((t) => timelineGroup(t) === 'self'));
    assert.ok(filterTimeline(s.timeline, 'all').every((t) => timelineGroup(t) !== 'daily'), '既定では日常の行動を表示しない');
    assert.ok(lifeView(s, 'actions', {}).includes('最近の出来事'));
  }
  // きょうだいの就職・親の引退も年表へ
  let k = adultState({ age: 10, savings: 0 });
  k.family = [
    { id: 'f1', relation: 'father', label: '父', name: '父', age: 65, alive: true, income: 400, jobTitle: '会社員', jobId: 'office_clerk' },
    { id: 'f2', relation: 'sibling', label: '兄', name: '兄', age: 20, alive: true, income: 0, jobTitle: '学生' },
  ];
  k = G.advanceYear(k, k.rev, createRng(1), NO_RANDOM);
  assert.ok(k.timeline.some((t) => t.type === 'family_retire'), '親の引退');
  assert.ok(k.timeline.some((t) => t.type === 'family_job'), 'きょうだいの就職');
});

test('既存セーブの互換: v1.0 の保存データを読み込み、新機能で遊べる', () => {
  const raw = fs.readFileSync(new URL('./fixtures/v1.json', import.meta.url), 'utf8');
  let s = loadSave(raw).state;
  assert.equal(s.schema, 2);
  // 旧データ: contracts なし・死因は文字列・年表の種類で分類できる
  // UAT3 020 で変更：家計の画面の「年間契約」は「趣味・習い事（年間）」になった
  assert.ok(lifeView(s, 'money', {}).includes('趣味・習い事（年間）'));
  assert.ok(lifeView(s, 'timeline', {}).includes('すべて'));
  if (s.phase === 'actions' && !s.pending) {
    s.player.savings = 500;
    const a = G.getActions(s).find((x) => x.id === 'travel');
    if (a?.enabled) {
      s = G.performAction(s, s.rev, 'travel', { optionId: 'domestic' }, createRng(1));
      assert.equal(s.timeline.at(-1).type, 'travel');
    }
  }
  const back = loadSave(toJsonText(s)).state;
  assert.equal(back.player.name, s.player.name);
});

test('マスタ: 金額・効果は data/ にあり、行動から参照できる', () => {
  // UAT3 020：趣味のマスタに統合（散歩は無料）
  for (const id of ['gym', 'lesson_lang', 'lesson_music', 'lesson_art', 'lesson_sport', 'lesson_cooking']) {
    assert.ok(CONTRACTS[id].fee > 0 && CONTRACTS[id].effects, id);
  }
  assert.equal(CONTRACTS.walking.fee, 0);
  assert.deepEqual(TRAVEL_OPTIONS.map((o) => [o.id, o.cost]), [['domestic', 10], ['overseas', 50]]);
  const cost = Object.fromEntries(ACTIONS.filter((a) => a.cost).map((a) => [a.id, a.cost]));
  assert.equal(cost.fine_dining, 3);
  assert.equal(cost.hang_out, 1);
  assert.equal(cost.spend_time, 2);
  assert.equal(cost.checkup, 2);
  // UAT3 019：資格スクールの費用は資格マスタ（data/qualifications.js）の schoolFee に移した
  assert.equal(qualDef('bookkeeping').schoolFee, 20);
  assert.equal(cost.brand, 30);
  assert.equal(CONTRACTS.gym.fee, 10);
  assert.equal(CONTRACTS.lesson_lang.fee, 15);
  // 無料の行動も残っている
  const free = G.getActions(adultState({ age: 30, savings: 0 })).filter((a) => a.enabled && !a.cost && !a.options && !a.kind);
  assert.ok(free.length >= 3, free.map((a) => a.id).join());
});
