// 第7章 受け入れ条件 T01〜T10 の自動テスト（T11 と T02/T09 の画面部分は e2e.test.cjs）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, createScriptedRng, rollSuccess } from '../src/engine/rng.js';
import { generateBirth, drawCountry, countryProbabilities, JAPAN_CODE } from '../src/engine/birth.js';
import { COUNTRIES, COUNTRY_META } from '../src/data/countries.js';
import { JOBS } from '../src/data/jobs.js';
import * as G from '../src/engine/game.js';
import { householdIncome, endOfYearSavings } from '../src/engine/finance.js';
import { examChance } from '../src/engine/school.js';
import { proposeChance } from '../src/engine/romance.js';
import { loadSave, toJsonText, SaveError } from '../src/engine/save.js';
import { autobiography } from '../src/engine/autobio.js';
import { adultState, act, advance, resolve, advanceAll, NO_RANDOM } from './helpers.js';

const job = (id) => JOBS.find((j) => j.id === id);

test('T01 国データと抽選重み: 日本50％・海外50％、海外は出生数に比例、スイス・ケニアも抽選可能', () => {
  assert.ok(COUNTRIES.length >= 200, `収録数 ${COUNTRIES.length}`);
  const codes = new Set(COUNTRIES.map((c) => c.code));
  assert.equal(codes.size, COUNTRIES.length, 'コードの重複なし（二重計上なし）');
  for (const name of ['日本', 'スイス', 'ケニア']) assert.ok(COUNTRIES.some((c) => c.nameJa === name), name);
  assert.ok(COUNTRIES.every((c) => Number.isInteger(c.births) && c.births > 0), '出生数はすべて正の整数');
  assert.ok(COUNTRY_META.excluded.every((x) => x.reason), '除外理由を記録');

  const probs = countryProbabilities();
  assert.equal(probs.get(JAPAN_CODE), 0.5);
  let overseas = 0;
  const overseasBirths = COUNTRIES.filter((c) => c.code !== JAPAN_CODE).reduce((s, c) => s + c.births, 0);
  for (const c of COUNTRIES) {
    if (c.code === JAPAN_CODE) continue;
    const p = probs.get(c.code);
    overseas += p;
    assert.ok(Math.abs(p - 0.5 * (c.births / overseasBirths)) < 1e-15, c.nameJa);
  }
  assert.ok(Math.abs(overseas - 0.5) < 1e-12, `海外合計 ${overseas}`);
  const ch = COUNTRIES.find((c) => c.nameJa === 'スイス');
  const ke = COUNTRIES.find((c) => c.nameJa === 'ケニア');
  assert.ok(probs.get(ch.code) > 0 && probs.get(ke.code) > 0);
  // ケニアとスイスの比は出生数の比と一致
  assert.ok(Math.abs(probs.get(ke.code) / probs.get(ch.code) - ke.births / ch.births) < 1e-9);

  // 実際の抽選（20万回）
  const rng = createRng(20261218);
  const n = 200000;
  let jp = 0;
  const hit = new Map();
  for (let i = 0; i < n; i++) {
    const c = drawCountry(rng);
    if (c.code === JAPAN_CODE) jp++;
    hit.set(c.code, (hit.get(c.code) || 0) + 1);
  }
  assert.ok(Math.abs(jp / n - 0.5) < 0.005, `日本 ${(jp / n).toFixed(4)}`);
  assert.ok((hit.get(ke.code) || 0) > 0, 'ケニアが出る');
  assert.ok((hit.get(ch.code) || 0) > 0, 'スイスが出る');
  const india = COUNTRIES.find((c) => c.nameJa === 'インド');
  const expectedIndia = probs.get(india.code) * n;
  assert.ok(Math.abs(hit.get(india.code) - expectedIndia) < 5 * Math.sqrt(expectedIndia), 'インドの出現数が期待値に近い');
});

test('T02 出生の引き直し: 世帯年収と各人の収入が整合し、年齢・家族構成に矛盾がない', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const s = generateBirth(createRng(seed));
    const father = s.family.find((f) => f.relation === 'father');
    const mother = s.family.find((f) => f.relation === 'mother');
    assert.equal(householdIncome(s), father.income + mother.income);
    assert.ok(householdIncome(s) > 0);
    assert.ok(mother.age >= 18 && mother.age <= 44 && father.age >= 18);
    for (const sib of s.family.filter((f) => f.relation === 'sibling')) {
      assert.ok(mother.age - sib.age >= 18, '母が18歳未満で産んだきょうだいはいない');
      assert.ok(sib.age >= 1);
    }
    for (const f of s.family) {
      if (f.jobTitle === '家事専業' || f.jobTitle === '求職中') assert.equal(f.income, 0);
    }
    assert.equal(s.player.savings, 0, '本人の貯金は世帯と別');
    assert.equal(s.player.age, 0);
  }
  // 引き直しは純粋な生成で、既存の人生（別オブジェクト）を変更しない
  const existing = generateBirth(createRng(1));
  const snapshot = JSON.stringify(existing);
  generateBirth(createRng(2));
  generateBirth(createRng(3));
  assert.equal(JSON.stringify(existing), snapshot);
});

test('T03 子どもの勉強の有無で能力と受験確率に差が出る。幼児には転職や結婚が表示されない', () => {
  const base = generateBirth(createRng(42));
  base.player.stats.int = 45;
  // 幼児の行動
  const infantIds = G.getActions(base).map((a) => a.id);
  for (const ng of ['job_search', 'quit_job', 'confess', 'propose', 'meet_people', 'breakup']) assert.ok(!infantIds.includes(ng), ng);
  assert.equal(base.year.actionsMax, 0, '0〜2歳は自動で過ごす（任意の行動なし）');
  assert.deepEqual(infantIds, []);

  const run = (policy) => {
    const rng = createRng(7);
    let s = base;
    while (s.player.age < 14) {
      while (s.year.actionsLeft > 0) {
        const ids = G.getActions(s).filter((a) => a.enabled).map((a) => a.id);
        const acts = G.getActions(s).filter((a) => a.enabled);
        // 3〜14歳は年ごとの遊びの候補から、知力（勉強する）か運動・対人の遊びを選ぶ
        const kidOf = (keys) => acts.find((a) => a.kind === 'kid' && keys.some((k) => a.effects[k]))?.id;
        const pick = policy === 'study'
          ? (ids.includes('study') ? 'study' : kidOf(['int']) || ids[0])
          : (kidOf(['sport', 'soc']) || ['play_friends', 'sports'].find((x) => ids.includes(x)) || acts.find((a) => !a.effects?.int)?.id || ids[0]);
        s = act(s, pick, {}, rng);
      }
      s = advanceAll(s, rng);
    }
    return s;
  };
  const studied = run('study');
  const played = run('play');
  assert.ok(studied.player.stats.int > played.player.stats.int + 15, `${studied.player.stats.int} vs ${played.player.stats.int}`);
  const a = examChance(studied, 'high').pct;
  const b = examChance(played, 'high').pct;
  assert.ok(a > b, `受験確率 ${a}％ vs ${b}％`);
  // 6歳以降は学校に通っている
  assert.equal(studied.player.school.id, 'middle');
});

test('T04 成功率42％: 出目41は成功、42は失敗。0％は必ず失敗、100％は必ず成功', () => {
  const rng = createScriptedRng([41, 42]);
  assert.equal(rollSuccess(42, rng).success, true);
  assert.equal(rollSuccess(42, rng).success, false);
  for (let r = 0; r <= 99; r++) {
    assert.equal(rollSuccess(0, createScriptedRng([r])).success, false);
    assert.equal(rollSuccess(100, createScriptedRng([r])).success, true);
  }
  // 画面に表示した値（listingView の pct）がそのまま抽選に使われる
  let s = adultState({ job: job('medical_clerk'), quals: ['nurse'] });
  s.year.listings = { age: s.player.age, items: [{ id: 'L1', jobId: 'nurse', title: '看護師', salary: 500, applied: false }] };
  const pct = G.jobListings(s)[0].pct;
  const ok = act(s, 'job_search', { listingId: 'L1' }, createScriptedRng([pct - 1]));
  assert.equal(ok.lastResult.success, true);
  assert.equal(ok.lastResult.pct, pct);
  const ng = act(s, 'job_search', { listingId: 'L1' }, createScriptedRng([pct]));
  assert.equal(ng.lastResult.success, false);
});

test('T05 転職: 見送り・不採用・内定辞退では変化なし、承諾時だけ職業と年収が変わる。資格不足は応募不可', () => {
  const start = adultState({ job: job('medical_clerk'), quals: ['nurse'], savings: 100 });
  start.player.job.salary = 350;
  start.player.job.baseSalary = 350;
  const listings = { age: start.player.age, items: [
    { id: 'L1', jobId: 'nurse', title: '看護師', salary: 500, applied: false },
    { id: 'L2', jobId: 'medical_clerk', title: '医療事務員', salary: 400, applied: false },
  ] };
  start.year.listings = listings;
  const view = G.jobListings(start);
  assert.ok(view.every((l) => l.eligible && l.pct > 0 && l.pct < 100));
  assert.ok(view.find((l) => l.jobId === 'medical_clerk').pct > view.find((l) => l.jobId === 'nurse').pct, '同職種の方が内定しやすい');

  // 求人を見るだけでは行動回数を消費しない
  const viewed = G.viewJobs(adultState({ job: job('medical_clerk') }), 0, createRng(1));
  assert.equal(viewed.year.actionsLeft, 2);
  assert.ok(viewed.year.listings.items.length >= 2 && viewed.year.listings.items.length <= 3);
  assert.ok(G.jobListings(viewed).some((l) => l.eligible), '応募できる求人が少なくとも1件');

  // 見送り（何もしない）: 状態は不変
  assert.equal(start.player.job.title, '医療事務員');

  // 不採用
  const rejected = act(start, 'job_search', { listingId: 'L1' }, createScriptedRng([99]));
  assert.equal(rejected.lastResult.success, false);
  assert.equal(rejected.player.job.jobId, 'medical_clerk');
  assert.equal(rejected.player.job.salary, 350);
  assert.equal(rejected.year.actionsLeft, 1, '応募で1回消費');
  assert.ok(rejected.timeline.some((t) => t.type === 'job_reject'));
  assert.ok(rejected.lastResult.kept.some((k) => k.label === '年収'), '維持された項目を示す');

  // 内定 → 辞退
  const offered = act(start, 'job_search', { listingId: 'L1' }, createScriptedRng([0]));
  assert.equal(offered.pending.type, 'job_offer');
  assert.throws(() => advance(offered, createRng(1)), /先に選択/);
  const declined = resolve(offered, 'decline', createRng(1));
  assert.equal(declined.player.job.jobId, 'medical_clerk');
  assert.equal(declined.player.job.salary, 350);
  assert.equal(declined.pending, null);

  // 内定 → 承諾
  const accepted = resolve(offered, 'accept', createRng(1));
  assert.equal(accepted.player.job.jobId, 'nurse');
  assert.equal(accepted.player.job.salary, 500);
  assert.equal(accepted.player.jobHistory.at(-1).title, '医療事務員');
  assert.equal(accepted.player.jobHistory.at(-1).salary, 350, '過去の年収を当時の値で残す');

  // 資格不足
  const noQual = adultState({ job: job('medical_clerk') });
  noQual.year.listings = { age: noQual.player.age, items: [{ id: 'L1', jobId: 'nurse', title: '看護師', salary: 500, applied: false }] };
  const v = G.jobListings(noQual)[0];
  assert.equal(v.eligible, false);
  assert.ok(v.reasons.includes('看護師資格が必要'));
  assert.throws(() => act(noQual, 'job_search', { listingId: 'L1' }, createRng(1)), /看護師資格が必要/);

  // 教育課程の修了で資格が付く
  // UAT3 019 で変更：看護学校の卒業の年末に看護師国家試験を受け、合格すると資格が付く（不合格もありうる）
  let passed = 0;
  for (let seed = 1; seed <= 20; seed++) {
    let student = adultState({ age: 20 });
    student.player.school = { id: 'nursing', yearsDone: 2, startAge: 18 };
    student = advanceAll(student, createRng(seed));
    const tookExam = student.timeline.some((t) => t.qualId === 'nurse');
    assert.ok(tookExam, '卒業の年に国家試験を受ける');
    if (student.player.quals.includes('nurse')) passed++;
  }
  assert.ok(passed >= 10, `多くは合格する（${passed}/20）`);

  // 無職の人も応募でき、不採用でも次の選択肢が残る
  const jobless = adultState({ age: 23 });
  const jv = G.viewJobs(jobless, 0, createRng(5));
  const eligible = G.jobListings(jv).find((l) => l.eligible);
  const fail = act(jv, 'job_search', { listingId: eligible.id }, createScriptedRng([99]));
  const ids = G.getActions(fail).filter((a) => a.enabled).map((a) => a.id);
  assert.ok(ids.includes('self_study') && ids.includes('job_search'));
});

test('T06 無収入でも好意・信頼が高ければ結婚できる。本人が断れば成立しない', () => {
  const base = adultState({ age: 28 });
  assert.equal(base.player.job, null);
  base.people.push({
    id: 'per1', name: '相手', gender: 'f', age: 29, jobId: 'job_seeking', jobTitle: '求職中', income: 0, personality: 'kind',
    marriageWish: 90, affection: 90, trust: 90, feeling: 90, status: 'dating', metAge: 25, sinceAge: 26, endAge: null, endReason: null, lastTogetherAge: null, alive: true,
  });
  base.partnerId = 'per1';
  const pct = proposeChance(base).pct;
  assert.ok(pct > 0, `成功確率 ${pct}`);
  assert.equal(G.getActions(base).find((a) => a.id === 'propose').enabled, true);
  const engaged = act(base, 'propose', {}, createScriptedRng([0]));
  assert.equal(engaged.people[0].status, 'engaged', 'プロポーズが成功すると婚約');
  assert.ok(engaged.timeline.some((t) => t.type === 'engaged'));
  const year1 = advance(engaged, createRng(1));
  assert.equal(year1.people[0].status, 'engaged', '婚約した年は婚約中');
  const married = advance(year1, createRng(1));
  assert.equal(married.people[0].status, 'married', '婚約した翌年の年末に結婚');
  assert.ok(married.timeline.some((t) => t.type === 'marriage'));
  assert.ok(married.lastYearSummary.important.some((t) => t.includes('結婚しました')));

  // 年収が高くても断られることがある
  const rich = adultState({ age: 28, job: job('consultant') });
  rich.people.push({ ...base.people[0], affection: 20, trust: 20, marriageWish: 10 });
  rich.partnerId = 'per1';
  const richPct = proposeChance(rich).pct;
  assert.ok(richPct < 30);
  assert.equal(act(rich, 'propose', {}, createScriptedRng([richPct])).people[0].status, 'dating');

  // 相手からのプロポーズを本人が断れば成立しない
  let found = false;
  for (let seed = 1; seed < 400 && !found; seed++) {
    const s = structuredClone(base);
    s.people[0].sinceAge = 25;
    // UAT3 016：交際3周年は記念日の選択が人間関係の枠を使うので、記念日を祝った後の状態で確かめる
    s.people[0].lastAnnivAge = s.player.age;
    const after = advance(s, createRng(seed), { forceSurvive: true });
    if (after.pending?.eventId === 'partner_proposes') {
      found = true;
      const no = resolve(after, 'no', createRng(1), { forceSurvive: true });
      assert.equal(no.people[0].status, 'dating');
      assert.ok(!no.timeline.some((t) => t.type === 'marriage'));
      const yes = resolve(after, 'yes', createRng(1), { forceSurvive: true });
      assert.equal(yes.people[0].status, 'engaged');
    }
  }
  assert.ok(found, '相手からのプロポーズが発生する');
});

/** ランダムに遊ぶドライバー。romance=false なら恋愛の行動をしない */
function playToEnd(seed, { romance = true, log = [] } = {}) {
  const rng = createRng(seed);
  let s = generateBirth(rng);
  const romanceIds = new Set(['meet_people', 'spend_time', 'confess', 'propose', 'breakup']);
  let guard = 0;
  while (s.phase !== 'ended') {
    assert.ok(guard++ < 3000, '停止せずに終わる');
    if (s.pending) {
      const opts = s.pending.options.filter((o) => !o.disabled && (romance || !['yes', 'repair', 'accept', 'invite'].includes(o.id)));
      assert.ok(opts.length > 0, '選べる選択肢がある');
      const pd = s.pending;
      const pick = rng.pick(opts).id;
      s = G.resolvePending(s, s.rev, pd.id, pick, rng);
      if (pd.type === 'relation' && pd.ctx.kind === 'confess' && pick === 'accept') log.push({ id: 'confessed_accept' });
      continue;
    }
    const acts = G.getActions(s).filter((a) => a.enabled && (romance || !romanceIds.has(a.id)));
    if (s.year.actionsLeft > 0) assert.ok(acts.length > 0, `${s.player.age}歳: 無料の選択肢が残る（貯金${s.player.savings}）`);
    if (s.year.actionsLeft > 0 && acts.length && rng.chance(0.85)) {
      const a = rng.pick(acts);
      if (a.kind === 'jobSearch') {
        s = G.viewJobs(s, s.rev, rng);
        const ls = G.jobListings(s).filter((l) => l.eligible && !l.applied);
        if (ls.length && a.canApply) s = G.performAction(s, s.rev, 'job_search', { listingId: rng.pick(ls).id }, rng);
        continue;
      }
      if (['spend_time', 'confess', 'enroll'].includes(a.id)) {
        const t = G.actionTargets(s, a.id).filter((x) => !x.disabled);
        if (!t.length) {
          s = G.advanceYear(s, s.rev, rng);
          continue;
        }
        const tg = rng.pick(t);
        s = G.performAction(s, s.rev, a.id, { personId: tg.id, courseId: tg.id }, rng);
        log.push({ age: s.player.age, id: a.id, success: s.lastResult.success });
        continue;
      }
      if (a.options) {
        const o = rng.pick(a.options.filter((x) => !x.disabled));
        s = G.performAction(s, s.rev, a.id, { contractId: o.id, optionId: o.id }, rng);
        continue;
      }
      s = G.performAction(s, s.rev, a.id, {}, rng);
      log.push({ age: s.player.age, id: a.id, success: s.lastResult.success });
    } else {
      s = G.advanceYear(s, s.rev, rng);
    }
  }
  return s;
}

test('T07 恋愛しない人生と、離婚後に再び交際する人生の両方が最後まで遊べ、年表が選択と一致する', () => {
  // 恋愛しない人生
  const single = playToEnd(11, { romance: false });
  assert.equal(single.phase, 'ended');
  assert.ok(!single.timeline.some((t) => ['dating', 'marriage'].includes(t.type)));
  if (single.death.age >= 25) assert.ok(autobiography(single).some((l) => l.includes('交際することはなく')));

  // 結婚 → 離婚 → 再び交際（成否は固定乱数で決める）
  let s = adultState({ age: 25, savings: 2000 });
  const rng = createRng(5);
  s = act(s, 'meet_people', {}, rng);
  const first = s.people[0];
  s = act(s, 'confess', { personId: first.id }, createScriptedRng([0]));
  s = advanceAll(s, rng);
  s = act(s, 'propose', {}, createScriptedRng([0]));
  assert.equal(s.people[0].status, 'engaged');
  s = advanceAll(s, rng);
  s = advanceAll(s, rng);
  assert.equal(s.people[0].status, 'married');
  s = act(s, 'breakup', {}, rng);
  assert.equal(s.people[0].status, 'divorced');
  s = advanceAll(s, rng);
  s = act(s, 'meet_people', {}, rng);
  const second = s.people.find((x) => x.status === 'acquaintance');
  s = advanceAll(s, rng);
  s = act(s, 'confess', { personId: second.id }, createScriptedRng([0]));
  assert.equal(s.partnerId, second.id);
  const types = s.timeline.filter((t) => ['meet', 'dating', 'marriage', 'divorce'].includes(t.type)).map((t) => t.type);
  assert.deepEqual(types, ['meet', 'dating', 'marriage', 'divorce', 'meet', 'dating']);
  // 最後まで進める
  let guard = 0;
  while (s.phase !== 'ended' && guard++ < 200) s = advanceAll(s, rng, undefined, {});
  assert.equal(s.phase, 'ended');
  assert.equal(s.timeline.at(-1).type, 'death');

  // ランダムな人生でも、成功した告白・プロポーズの数と年表が一致する
  for (const seed of [21, 22, 23, 24, 25]) {
    const log = [];
    const life = playToEnd(seed, { log });
    const confessOk = log.filter((l) => l.id === 'confess' && l.success).length;
    const proposeOk = log.filter((l) => l.id === 'propose' && l.success).length;
    const proposeNg = log.filter((l) => l.id === 'propose' && l.success === false).length;
    const acceptedOk = log.filter((l) => l.id === 'confessed_accept').length;
    assert.equal(life.timeline.filter((t) => t.type === 'dating').length, confessOk + acceptedOk, '交際の開始は、成功した告白と承諾した告白の数と一致');
    assert.equal(life.timeline.filter((t) => t.type === 'propose_fail').length, proposeNg);
    assert.ok(life.timeline.filter((t) => t.type === 'marriage').length >= proposeOk);
    const ages = life.timeline.map((t) => t.age);
    assert.deepEqual(ages, [...ages].sort((a, b) => a - b), '年表は年齢順');
  }
});

test('T08 年初100万・収入400万・税40万・生活費200万・臨時支出10万 → 年末250万。連打・再読込で重複しない', () => {
  assert.equal(endOfYearSavings({ start: 100, income: 400, tax: 40, living: 200, extras: [{ label: 'x', amount: -10 }] }), 250);

  const officeJob = { ...job('office_clerk'), salary: 400 };
  let s = adultState({ savings: 100, job: officeJob });
  const rng = createRng(1);
  // UAT3 020 で変更：「趣味を楽しむ」（5万・単発）は趣味の年間契約（毎年自動で続く）になったため、
  // 単発の支出として国内旅行（10万）と無料の行動で、同じ臨時支出10万を作る
  s = act(s, 'travel', { optionId: 'domestic' }, rng); // 10万
  s = act(s, 'volunteer', {}, rng); // 無料
  assert.equal(s.player.savings, 90, '支払いはその場で反映');
  const beforeRev = s.rev;
  const afterYear = advance(s, rng);
  const l = afterYear.ledgerHistory.at(-1);
  assert.deepEqual([l.start, l.income, l.tax, l.living, l.extras.reduce((a, e) => a + e.amount, 0), l.end], [100, 400, 40, 200, -10, 250]);
  assert.equal(afterYear.player.savings, 250);
  assert.equal(afterYear.player.age, 31);

  // 連打（同じ rev での二重送信）は拒否される
  assert.throws(() => G.advanceYear(afterYear, beforeRev, rng, NO_RANDOM), /すでに処理/);
  assert.throws(() => G.performAction(afterYear, beforeRev, 'hobby', {}, rng), /すでに処理/);
  // 再読込（保存→読込）しても年齢と収支は変わらない
  const reloaded = loadSave(toJsonText(afterYear)).state;
  assert.equal(reloaded.player.age, 31);
  assert.equal(reloaded.player.savings, 250);
  assert.equal(reloaded.ledgerHistory.length, afterYear.ledgerHistory.length);
  // 元の state は変更されていない（不変）
  assert.equal(s.player.age, 30);
  assert.equal(s.player.savings, 90);
});

test('T09 内定の返答待ちを保存・復元できる。破損・未対応・不正なデータは読み込まない', () => {
  let s = adultState({ job: job('medical_clerk'), quals: ['nurse'] });
  s.year.listings = { age: s.player.age, items: [{ id: 'L1', jobId: 'nurse', title: '看護師', salary: 500, applied: false }] };
  s = act(s, 'job_search', { listingId: 'L1' }, createScriptedRng([0]));
  const text = toJsonText(s);
  const restored = loadSave(text).state;
  assert.equal(restored.pending.type, 'job_offer');
  assert.deepEqual(restored, s);
  const accepted = resolve(restored, 'accept', createRng(1));
  assert.equal(accepted.player.job.jobId, 'nurse');

  // 年末の選択待ち（イベント・進路）も復元できる
  let teen = generateBirth(createRng(3));
  teen.player.age = 14;
  teen.player.school = { id: 'middle', yearsDone: 2, startAge: 12 };
  teen.year = { actionsMax: 2, actionsLeft: 2, ledger: { start: 0, extras: [] }, listings: null, actionLog: [] };
  teen = advance(teen, createRng(1));
  assert.equal(teen.phase, 'yearEnd');
  assert.equal(teen.pending.type, 'exam_high');
  const t2 = loadSave(toJsonText(teen)).state;
  assert.equal(t2.pending.type, 'exam_high');
  assert.ok(t2.endQueue.some((q) => q.type === 'settle'));
  const done = resolve(t2, 'work', createRng(1));
  assert.equal(done.phase, 'actions');
  assert.equal(done.player.age, 15);

  // 破損・未対応
  assert.throws(() => loadSave('{"format": "jinsei'), (e) => e instanceof SaveError && e.code === 'parse');
  assert.throws(() => loadSave('{"hello":1}'), (e) => e.code === 'format');
  const future = JSON.parse(text);
  future.version = 99;
  assert.throws(() => loadSave(JSON.stringify(future)), (e) => e.code === 'version');
  const bad = JSON.parse(text);
  bad.life.player.stats.int = 500;
  assert.throws(() => loadSave(JSON.stringify(bad)), (e) => e.code === 'invalid');
  const bad2 = JSON.parse(text);
  bad2.life.player.savings = 'many';
  assert.throws(() => loadSave(JSON.stringify(bad2)), (e) => e.code === 'invalid');
});

test('T10 異なる出生環境で0歳から終了まで進めても停止せず、転機と寿命が異なる', () => {
  const ages = new Set();
  const countries = new Set();
  const firstJobs = new Set();
  const N = 120;
  for (let i = 0; i < N; i++) {
    const s = playToEnd(1000 + i);
    assert.equal(s.phase, 'ended');
    assert.ok(s.death.age >= 0 && s.death.age < 130);
    ages.add(s.death.age);
    countries.add(s.country.code);
    const fj = s.timeline.find((t) => t.type === 'job_start');
    if (fj) firstJobs.add(`${fj.age}:${fj.text}`);
    assert.doesNotThrow(() => loadSave(toJsonText(s)));
  }
  assert.ok(ages.size >= 25, `寿命の種類 ${ages.size}`);
  assert.ok(countries.size >= 15, `国の種類 ${countries.size}`);
  assert.ok(firstJobs.size >= 40, `最初の就職の種類 ${firstJobs.size}`);
});
