// UAT3（015 大学・学費 / 016 恋人・配偶者の出来事 / 019 資格 / 020 趣味）の確認
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRng, createScriptedRng } from '../src/engine/rng.js';
import * as G from '../src/engine/game.js';
import { SCHOOLS, UNIV_TIERS, UNIV_RULES } from '../src/data/education.js';
import { enrollSchool, examChance, univOptions, planOptions, schoolYears } from '../src/engine/school.js';
import { parentCapacity, planShares, netWorth } from '../src/engine/finance.js';
import { QUALS, QUAL_BY_ID, QUAL_RULES } from '../src/data/qualifications.js';
import { qualEligibility, qualChance, takeQualExam, qualOfferFactors, studyQual } from '../src/engine/quals.js';
import { offerChance, jobEligibility } from '../src/engine/career.js';
import { jobById, JOBS } from '../src/data/jobs.js';
import { CONTRACTS, HOBBY_RULES } from '../src/data/contracts.js';
import { hobbyEvent, hobbyCostPerYear } from '../src/engine/contracts.js';
import { travelOptions } from '../src/engine/travel.js';
import { PARTNER_EVENTS, ANNIV_OPTIONS } from '../src/data/partnerEvents.js';
import { pickPartnerEvent, resolvePartnerEvent, anniversaryOf, anniversaryLine } from '../src/engine/partnerEvents.js';
import { loadSave, toJsonText } from '../src/engine/save.js';
import { sheetView, lifeView } from '../src/ui/views.js';
import { adultState, act, advance, resolve, advanceAll, NO_RANDOM } from './helpers.js';

const v11 = (title) => JOBS.find((j) => j.title === title);
/** 確率の判定を必ず通す／必ず外す乱数（int は最小値、pick は先頭） */
const stubRng = (yes) => ({ next: () => (yes ? 0 : 0.999), chance: () => yes, int: (a) => a, pick: (xs) => xs[0], weighted: (xs) => xs[0] });
const ALWAYS = stubRng(true);
const NEVER = stubRng(false);

/** 高校3年の年末 → 大学の受験画面 */
function univExamState({ int = 60, income = 450 } = {}) {
  const s = adultState({ age: 17, savings: 0, edu: 'middle' });
  s.player.stats.int = int;
  for (const f of s.family) if (f.relation === 'father' || f.relation === 'mother') { f.alive = true; f.income = 0; }
  const parents = s.family.filter((f) => f.relation === 'father' || f.relation === 'mother');
  parents[0].income = income;
  s.family = s.family.filter((f) => f.relation !== 'sibling');
  enrollSchool(s, 'high');
  s.player.school.yearsDone = 2;
  const h = advance(s, createRng(1));
  return resolve(h, 'university', createRng(1));
}

/** 学校を最後まで通わせる（就職などの選択は job_hunt / free を選ぶ） */
function finishSchool(s, rng = createRng(5), maxYears = 8) {
  for (let i = 0; i < maxYears && s.player.school; i++) {
    s = advance(s, rng);
    while (s.notices?.length) s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
    while (s.pending) s = resolve(s, s.pending.options.find((o) => o.id === 'job_hunt' || o.id === 'free')?.id || s.pending.options.find((o) => !o.disabled).id, rng);
  }
  return s;
}

// ───────── 015 大学の区分と学費

test('015 区分ごとの学費・年数（医学部は6年）と難易度の順', () => {
  const tuition = Object.fromEntries(UNIV_TIERS.map((id) => [id, [SCHOOLS[id].tuition, SCHOOLS[id].years]]));
  assert.deepEqual(tuition, {
    univ_top_national: [50, 4], univ_national: [50, 4], univ_top_private: [150, 4], univ_private: [150, 4],
    univ_private_sci: [180, 4], univ_med: [500, 6], univ_overseas: [400, 4],
  });
  const s = univExamState({ int: 60 });
  const pct = (id, major) => examChance(s, id, { major }).pct;
  assert.ok(pct('univ_private') > pct('univ_national'), '一般の私立は国公立より入りやすい');
  assert.ok(pct('univ_national') > pct('univ_top_national'), '難関国立は国公立より難しい');
  assert.ok(pct('univ_top_private') > pct('univ_top_national'));
  assert.ok(pct('univ_med', 'med') <= Math.min(...UNIV_TIERS.filter((t) => t !== 'univ_med').map((t) => pct(t))), '私立医学部が最も難しい');
  assert.ok(pct('univ_national', 'med') < pct('univ_national', 'econ'), '国公立の医学部は他の学部より難しい');
  // 知力が高いほど合格しやすい
  const smart = univExamState({ int: 85 });
  for (const t of UNIV_TIERS) assert.ok(examChance(smart, t).pct > examChance(s, t).pct, t);
  // 医学部・薬学部は6年制
  const o = univOptions(s).find((x) => x.id === 'univ_national');
  assert.equal(o.majors.find((m) => m.id === 'med').years, 6);
  assert.equal(o.majors.find((m) => m.id === 'econ').years, 4);
  assert.equal(univOptions(s).find((x) => x.id === 'univ_med').majors[0].years, 6);
});

test('015 世帯年収は合格確率に入らない。生活方針（勉強中心）と語学の資格は加点', () => {
  const poor = univExamState({ income: 100 });
  const rich = univExamState({ income: 2000 });
  for (const t of UNIV_TIERS) assert.equal(examChance(poor, t).pct, examChance(rich, t).pct, t);
  const st = univExamState();
  const base = examChance(st, 'univ_private').pct;
  st.policy = 'int';
  assert.equal(examChance(st, 'univ_private').pct, base + UNIV_RULES.policyInt);
  const lang = univExamState();
  const b2 = examChance(lang, 'univ_overseas').pct;
  lang.player.quals.push('eiken1');
  assert.ok(examChance(lang, 'univ_overseas').pct > b2, '海外大学は語学の資格で有利');
});

test('015 受験画面：区分・学部・合格確率・年間学費・年数・卒業までの学費・本人負担・関連職業を表示し、ほかの進路に戻れる', () => {
  const s = univExamState();
  assert.equal(s.pending.type, 'univ_exam');
  const html = sheetView({ type: 'pending' }, s, {});
  for (const w of ['私立医学部', '難関国立大学', '海外大学', '合格確率', '年間学費', '修業年数', '卒業までの学費', '本人の負担', '関連する職業', '受験する', 'ほかの進路を選ぶ']) assert.ok(html.includes(w), w);
  const back = resolve(s, 'back', createRng(1));
  assert.equal(back.pending.type, 'after_high');
});

test('015 親が出せる学費には上限があり、世帯年収・きょうだいで変わる。貧しい家庭でも奨学金で進学できる', () => {
  const rich = univExamState({ income: 1200 });
  const poor = univExamState({ income: 200 });
  assert.ok(parentCapacity(rich) > 0 && parentCapacity(rich) < 1200);
  assert.equal(parentCapacity(poor), 0);
  const withSib = univExamState({ income: 1200 });
  withSib.family.push({ relation: 'sibling', alive: true, age: 15, income: 0 });
  assert.ok(parentCapacity(withSib) < parentCapacity(rich), 'きょうだいがいると親の負担できる額が減る');
  const plans = planOptions(poor, 150, 4);
  assert.equal(plans.find((p) => p.id === 'parent').disabled, true);
  assert.ok(!plans.find((p) => p.id === 'loan').disabled, '奨学金はいつでも選べる');
  assert.ok(!plans.find((p) => p.id === 'scholar').disabled);
  // 30歳以上は親の支援なし
  const adult = adultState({ age: 35 });
  assert.equal(parentCapacity(adult), 0);
});

test('015 負担の内訳：親が全額・折半・本人・奨学金（親の負担は上限まで）', () => {
  const s = univExamState({ income: 900 });
  const cap = parentCapacity(s);
  assert.ok(cap >= 150);
  assert.deepEqual(planShares(s, 150, { id: 'parent' }), { parent: 150, own: 0, loan: 0, exempt: false, short: 0 });
  assert.deepEqual(planShares(s, 150, { id: 'half' }), { parent: 75, own: 75, loan: 0, exempt: false, short: 0 });
  assert.deepEqual(planShares(s, 150, { id: 'self' }), { parent: 0, own: 150, loan: 0, exempt: false, short: 0 });
  const l = planShares(s, 500, { id: 'loan' });
  assert.equal(l.parent, cap);
  assert.equal(l.own, 500 - cap);
  assert.equal(l.loan, 500 - cap, '親が出せない分を借りる');
  assert.equal(planShares(s, 500, { id: 'scholar', exempt: true }).own, 0);
});

test('015 学費は在学した年数分だけ（最終学年を含む）、卒業後は請求しない。親の負担は本人の貯金から引かない', () => {
  for (const [planId, perYear] of [['self', 150], ['parent', 0]]) {
    let s = adultState({ age: 18, edu: 'high', savings: 3000 });
    for (const f of s.family) if (f.relation === 'father') { f.alive = true; f.income = 2000; }
    enrollSchool(s, 'univ_private', '入学した', { major: '経済学部', plan: { id: planId } });
    const charges = [];
    for (let i = 0; i < 6; i++) {
      s = advance(s, createRng(i));
      while (s.notices?.length) s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
      while (s.pending) s = resolve(s, 'free', createRng(1));
      charges.push(Math.abs(s.ledgerHistory.at(-1).extras.filter((e) => e.type === 'school').reduce((a, e) => a + e.amount, 0)));
    }
    assert.deepEqual(charges, [perYear, perYear, perYear, perYear, 0, 0], planId);
    assert.equal(s.player.edu, 'bachelor');
    if (planId === 'parent') assert.equal(s.player.parentPaid, 600, '親が払った分は記録だけ');
  }
});

test('015 医学部は6年間通い、6回払い、卒業の年に医師国家試験を受ける', () => {
  let s = adultState({ age: 18, edu: 'high', savings: 0 });
  s.player.stats.int = 90;
  enrollSchool(s, 'univ_med', '入学した', { major: '医学部', plan: { id: 'loan' } });
  assert.equal(schoolYears(s.player.school), 6);
  s = finishSchool(s, createRng(7), 8);
  const loans = s.ledgerHistory.flatMap((h) => h.extras).filter((e) => e.type === 'loan_in');
  const fees = s.ledgerHistory.flatMap((h) => h.extras).filter((e) => e.type === 'school');
  assert.equal(loans.length, 6);
  assert.equal(fees.length, 6);
  assert.ok(s.timeline.some((t) => t.qualId === 'doctor'), '医師国家試験の記録');
  assert.equal(s.player.loan.borrowed, 3000);
});

test('015 貸与型奨学金：借入と学費を分けて記録し、卒業の翌年から決まった額を返す。収入が少ない年は猶予', () => {
  let s = adultState({ age: 18, edu: 'high', savings: 0 });
  enrollSchool(s, 'univ_private', '入学した', { major: '経済学部', plan: { id: 'loan' } });
  s = finishSchool(s);
  assert.equal(s.player.loan.balance, 600);
  assert.equal(s.player.loan.repay, Math.ceil(600 / UNIV_RULES.repayYears));
  assert.equal(netWorth(s), s.player.savings - 600);
  // 無収入（公的な生活支援のみ）なら猶予
  const deferred = advance(s, createRng(1));
  assert.equal(deferred.player.loan.balance, 600);
  assert.ok(deferred.ledgerHistory.at(-1).notes.some((n) => n.includes('猶予')));
  // 就職すると返還が始まる
  const j = jobById('office_clerk');
  s.player.job = { jobId: j.id, title: j.title, baseSalary: 400, salary: 400, rank: 0, startAge: s.player.age, yearsInJob: 0 };
  const paid = advance(s, createRng(1));
  const rep = paid.ledgerHistory.at(-1).extras.filter((e) => e.type === 'loan_repay');
  assert.equal(rep.length, 1);
  assert.equal(rep[0].amount, -s.player.loan.repay);
  assert.equal(paid.player.loan.balance, 600 - s.player.loan.repay);
});

test('015 学費が払えなくても止まらない（貯金がマイナスで続く）。物価係数を掛ける', () => {
  let s = adultState({ age: 18, edu: 'high', savings: 0 });
  s.country.coef.cost = 0.5;
  enrollSchool(s, 'univ_overseas', '入学した', { major: '経済学部', plan: { id: 'self' } });
  s = advance(s, createRng(1));
  assert.equal(s.ledgerHistory.at(-1).extras.find((e) => e.type === 'school').amount, -200, '400万円×0.5');
  assert.ok(s.player.savings < 0);
  assert.equal(s.phase, 'actions');
});

test('015 特待生：学力で審査し、通れば学費免除、通らなければ貸与型奨学金', () => {
  const s = univExamState({ int: 90 });
  const opt = s.pending.options.find((o) => o.id === 'univ_private');
  const ok = resolve(s, `univ_private:econ:scholar`, createScriptedRng([0, 0]));
  assert.equal(ok.player.school.plan.exempt, true);
  const ng = resolve(s, `univ_private:econ:scholar`, createScriptedRng([0, 99]));
  assert.equal(ng.player.school.plan.id, 'loan');
  assert.ok(opt.plans.find((p) => p.id === 'scholar').pct > 0);
  const y = advance(ok, createRng(2));
  assert.equal(y.ledgerHistory.at(-1).extras.filter((e) => e.type === 'school').length, 0, '免除なら学費の支払いなし');
});

test('015 旧データの「大学」は今までどおり学費を払って卒業できる', () => {
  let s = adultState({ age: 18, edu: 'high', savings: 1000 });
  enrollSchool(s, 'university');
  delete s.player.school.plan;
  s = finishSchool(s);
  assert.equal(s.player.edu, 'bachelor');
  assert.equal(s.ledgerHistory.flatMap((h) => h.extras).filter((e) => e.type === 'school').length, 4);
});

test('015 卒業後の進路：学歴が上がる・資格が取れる課程だけを出す（同じ課程の繰り返しをしない）', () => {
  let s = adultState({ age: 18, edu: 'high', savings: 1000 });
  enrollSchool(s, 'univ_private', '入学した', { major: '経済学部', plan: { id: 'self' } });
  s.player.school.yearsDone = 3;
  s = advance(s, createRng(1));
  while (s.notices?.length) s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
  assert.equal(s.pending.type, 'after_grad');
  const ids = s.pending.options.map((o) => o.id);
  assert.ok(!ids.includes('university') && !ids.includes('vocational'), ids.join());
  assert.ok(ids.includes('nursing') && ids.includes('care_course'));
});

// ───────── 016 恋人・配偶者の出来事

function couple(status, { years = 3, personality = 'kind', savings = 300 } = {}) {
  const s = adultState({ age: 30, savings });
  s.people.push({
    id: 'per1', name: '相手', gender: 'f', age: 30, jobId: 'office_clerk', jobTitle: '一般事務員', income: 300, personality,
    marriageWish: 50, affection: 50, trust: 50, feeling: 60, status, metAge: 30 - years - 1, sinceAge: 30 - years,
    marriedAge: status === 'married' ? 30 - years : null, engagedAge: status === 'engaged' ? 30 : null, endAge: null, endReason: null, alive: true,
  });
  s.partnerId = 'per1';
  return s;
}

test('016 記念日：交際1年未満は出ない。節目の年に選択。結婚後は結婚の年数を優先', () => {
  assert.equal(pickPartnerEvent(couple('dating', { years: 0 }), NEVER), null);
  const d3 = pickPartnerEvent(couple('dating', { years: 3 }), createRng(1));
  assert.equal(d3.ctx.kind, 'anniv');
  assert.match(d3.title, /交際3周年/);
  const m = couple('married', { years: 5 });
  m.people[0].sinceAge = 20; // 交際は10年
  assert.deepEqual(anniversaryOf(m), { kind: 'married', years: 5 });
  assert.match(pickPartnerEvent(m, createRng(1)).title, /結婚5周年/);
  assert.equal(anniversaryOf(couple('engaged', { years: 2 })), null, '婚約中は記念日なし');
  // 選択肢：無料・何もしないを含む。0.5万円は1万円（0円に丸めない）
  const ids = d3.options.map((o) => o.id);
  assert.deepEqual(ids, ['dinner', 'onsen', 'gift', 'homemade', 'letter', 'none']);
  assert.equal(d3.options.find((o) => o.id === 'homemade').cost, 1);
  assert.equal(d3.options.find((o) => o.id === 'letter').cost, 0);
});

test('016 性格で反応が変わる（家庭的は手料理、堅実は貯金が少ない時の高い出費を嫌う）。無料の選択でも関係が良くなる', () => {
  const run = (personality, optionId, savings = 300) => {
    const s = couple('dating', { years: 3, personality, savings });
    s.pending = pickPartnerEvent(s, createRng(1));
    s.pending.id = 'pd1';
    const before = s.people[0].affection;
    resolvePartnerEvent(s, s.pending, optionId, createScriptedRng([0, 0, 0, 0]));
    return { d: s.people[0].affection - before, s };
  };
  assert.ok(run('kind', 'homemade').d > run('cool', 'homemade').d, '家庭的な相手は手料理を喜ぶ');
  assert.ok(run('careful', 'dinner', 10).d < run('careful', 'dinner', 500).d, '堅実な相手は、貯金が少ない時の高い出費を心配する');
  assert.ok(run('cheerful', 'letter').d > 0, '手紙（無料）でも好意が上がる');
  const { s } = run('kind', 'onsen');
  assert.equal(s.year.ledger.extras.at(-1).amount, -8, '費用は本人の家計から払う');
  assert.ok(s.timeline.some((t) => t.type === 'anniversary'));
  // 高いほど必ず好意が上がるわけではない
  assert.ok(run('calm', 'homemade').d > run('calm', 'dinner').d);
});

test('016 別れた・亡くなった相手とは出来事が起きない。同じ年に記念日を重ねない', () => {
  const ex = couple('dating', { years: 3 });
  ex.people[0].status = 'ex';
  ex.partnerId = null;
  assert.equal(pickPartnerEvent(ex, createRng(1)), null);
  const dead = couple('married', { years: 3 });
  dead.people[0].alive = false;
  assert.equal(pickPartnerEvent(dead, createRng(1)), null);
  const s = couple('dating', { years: 3 });
  s.pending = { ...pickPartnerEvent(s, createRng(1)), id: 'pd1' };
  resolvePartnerEvent(s, s.pending, 'letter', createRng(1));
  assert.equal(pickPartnerEvent(s, NEVER), null, '同じ年に二度祝わない');
  assert.equal(anniversaryLine(s, ALWAYS), null);
  const y4 = couple('dating', { years: 4 });
  assert.ok(anniversaryLine(y4, ALWAYS).includes('交際4周年'), '節目でない年は短い文');
  assert.equal(anniversaryLine(y4, ALWAYS), null, '同じ年に二度出さない');
});

test('016 出来事のマスタ：どれにも無料の選択肢がある。段階に合う出来事だけが起きる', () => {
  for (const e of PARTNER_EVENTS) assert.ok(e.options.some((o) => !o.cost), e.id);
  assert.ok(ANNIV_OPTIONS.some((o) => !o.cost));
  const seen = new Set();
  for (let seed = 0; seed < 300; seed++) {
    const s = couple('engaged', { years: 2 });
    const e = pickPartnerEvent(s, createRng(seed));
    if (e) seen.add(e.ctx.eventId);
  }
  for (const id of seen) assert.ok(PARTNER_EVENTS.find((e) => e.id === id).stages.includes('engaged'), id);
  assert.ok(seen.has('pe_ring') && seen.has('pe_wedding'));
});

// ───────── 019 資格

test('019 マスタ：必要な項目を持ち、関連職業は職業マスタに存在する', () => {
  const titles = new Set(JOBS.map((j) => j.title));
  const cats = new Set(JOBS.map((j) => j.category));
  for (const id of ['toeic', 'eiken3', 'eiken_p2', 'eiken2', 'eiken_p1', 'eiken1', 'ielts', 'boki3', 'bookkeeping', 'boki1', 'cpa', 'uscpa', 'tax', 'bar', 'gyosei', 'takken', 'itpass', 'fe', 'ap', 'sap', 'aws', 'fp3', 'fp2', 'fp1', 'nurse', 'doctor', 'pharm', 'driver']) {
    const q = QUAL_BY_ID[id];
    assert.ok(q, id);
    for (const k of ['label', 'cat', 'type', 'diff', 'examFee', 'schoolFee', 'req', 'stat', 'jobs', 'required', 'offerBonus', 'salaryBonus']) assert.ok(q[k] !== undefined, `${id}.${k}`);
    for (const t of [...q.jobs.titles, ...q.required]) assert.ok(titles.has(t), `${id}: ${t}`);
    for (const c of q.jobs.cats) assert.ok(cats.has(c), `${id}: ${c}`);
  }
});

test('019 受験条件と理由の表示', () => {
  const s = adultState({ age: 25 });
  const why = (id) => qualEligibility(s, QUAL_BY_ID[id]).reasons.join('、');
  assert.match(why('bar'), /大学卒業以上が必要/);
  assert.match(why('fp2'), /FP3級が必要/);
  assert.match(why('doctor'), /医学部の卒業が必要/);
  assert.match(why('tax'), /日商簿記1級または大学卒業/);
  assert.equal(qualEligibility(s, QUAL_BY_ID.toeic).ok, true);
  s.player.quals.push('fp3');
  assert.equal(qualEligibility(s, QUAL_BY_ID.fp2).ok, true);
});

test('019 学習を続けると合格確率が上がる。難関資格は上限があり簡単に取れない', () => {
  const s = adultState({ age: 25, savings: 1000, edu: 'bachelor' });
  const q = QUAL_BY_ID.fe;
  const p0 = qualChance(s, q).pct;
  studyQual(s, q, 'school', createRng(1));
  const p1 = qualChance(s, q).pct;
  assert.ok(p1 > p0);
  s.player.stats.int = 100;
  s.player.qualStudy = { bar: 999, cpa: 999 };
  assert.ok(qualChance(s, QUAL_BY_ID.bar).pct <= 32 && qualChance(s, QUAL_BY_ID.cpa).pct <= 32);
});

test('019 TOEIC は10〜990点、IELTS は1〜9（0.5刻み）。毎回結果を出し、自己ベストを残す', () => {
  const s = adultState({ age: 25, savings: 1000 });
  let best = -1;
  const rng = createRng(4);
  for (let i = 0; i < 30; i++) {
    const r = takeQualExam(s, QUAL_BY_ID.toeic, rng);
    assert.ok(r.score >= 10 && r.score <= 990 && r.score % 5 === 0, String(r.score));
    best = Math.max(best, r.score);
    assert.equal(s.player.scores.toeic.best, best);
    assert.equal(s.player.scores.toeic.last, r.score);
    s.player.qualStudy = { toeic: 20 * i };
  }
  for (let i = 0; i < 20; i++) {
    const r = takeQualExam(s, QUAL_BY_ID.ielts, rng);
    assert.ok(r.score >= 1 && r.score <= 9 && (r.score * 2) % 1 === 0, String(r.score));
  }
  // 結果画面にスコアと前回からの変化
  const st = adultState({ age: 25, savings: 100 });
  const a = act(st, 'qual', { qualId: 'toeic', mode: 'exam' }, createRng(1));
  assert.ok(a.lastResult.score.value >= 10);
  assert.match(a.lastResult.text, /TOEICのスコアは/);
});

test('019 必要な資格（医師・看護師など）と有利な資格を分ける。関係のない職業には加点しない。加点には上限', () => {
  const s = adultState({ age: 30, edu: 'bachelor' });
  const doc = v11('内科医');
  assert.ok(!jobEligibility(s, doc).ok);
  assert.ok(jobEligibility(s, doc).reasons.includes('医師免許が必要'));
  s.player.quals.push('doctor');
  assert.ok(jobEligibility(s, doc).ok);
  assert.ok(!jobEligibility(s, v11('弁護士')).ok, '弁護士は司法試験の合格が必要');
  // 経理は簿記が有利（必須ではない）
  const acc = jobById('accountant');
  assert.ok(jobEligibility(adultState({ age: 30 }), acc).ok);
  const withBoki = adultState({ age: 30 });
  withBoki.player.quals.push('bookkeeping', 'boki1', 'fp1', 'cpa', 'tax');
  const f = qualOfferFactors(withBoki, acc);
  assert.ok(f.length > 0);
  assert.ok(f.reduce((a, x) => a + x.value, 0) <= QUAL_RULES.maxOfferBonus, '加点の合計に上限');
  assert.equal(qualOfferFactors(withBoki, v11('パン職人') || jobById('cook')).length, 0, '関係のない職業には加点しない');
  assert.ok(offerChance(withBoki, acc).pct > offerChance(adultState({ age: 30 }), acc).pct);
});

test('019 同じ資格を重ねて取らない。受験料は1回の受験で1回だけ払う', () => {
  let s = adultState({ age: 25, savings: 100 });
  s = act(s, 'qual', { qualId: 'boki3', mode: 'exam' }, createScriptedRng([0]));
  assert.equal(s.lastResult.success, true);
  assert.equal(s.year.ledger.extras.length, 1);
  assert.equal(s.year.ledger.extras[0].amount, -1);
  assert.deepEqual(s.player.quals, ['boki3']);
  assert.equal(s.player.qualAges.boki3, 25);
  assert.throws(() => act(s, 'qual', { qualId: 'boki3', mode: 'exam' }, createScriptedRng([0])), /取得済み/);
  assert.ok(s.timeline.some((t) => t.type === 'qual' && t.qualId === 'boki3'));
});

test('019 資格の画面は分類ごとに表示し、保有資格と取得年齢を出す', () => {
  const s = adultState({ age: 25, savings: 100 });
  s.player.quals.push('fp3');
  s.player.qualAges = { fp3: 22 };
  const lang = sheetView({ type: 'quals' }, s, {});
  assert.ok(lang.includes('TOEIC') && !lang.includes('日商簿記1級'), '最初は語学だけ');
  assert.ok(lang.includes('FP3級（22歳で取得）'));
  const acct = sheetView({ type: 'quals', cat: 'acct' }, s, {});
  assert.ok(acct.includes('日商簿記1級') && acct.includes('見送る'));
});

// ───────── 020 趣味

test('020 趣味：始める（行動1回）・自動で続ける（行動なし）・やめる・費用の表示', () => {
  let s = adultState({ age: 30, savings: 1000 });
  s = act(s, 'hobby', { contractId: 'running' }, createRng(1));
  s = act(s, 'hobby', { contractId: 'reading' }, createRng(1));
  assert.equal(s.year.actionsLeft, 0);
  assert.equal(s.player.savings, 997);
  assert.equal(hobbyCostPerYear(s), 3);
  const y = advance(s, createRng(2));
  assert.equal(y.year.actionsLeft, y.year.actionsMax, '続けるのに行動回数を使わない');
  assert.equal(y.year.ledger.extras.filter((e) => e.type === 'contract').length, 2);
  assert.ok(lifeView(y, 'actions', {}).includes('ランニング（2年目）'), 'プロフィールに続けた年数');
  assert.ok(lifeView(y, 'money', {}).includes('1年間の趣味の費用'));
  const c = G.cancelContract(y, y.rev, 'running');
  assert.equal(c.year.actionsLeft, y.year.actionsMax);
  assert.deepEqual(c.player.contracts.map((k) => k.id), ['reading']);
  // 無料の趣味（散歩）
  const w = act(adultState({ age: 30, savings: 0 }), 'hobby', { contractId: 'walking' }, createRng(1));
  assert.equal(w.player.savings, 0);
});

test('020 貯金が足りないと続けられず、お知らせする。ジム・習い事と二重に契約しない', () => {
  let s = adultState({ age: 30, savings: 50 });
  s = act(s, 'hobby', { contractId: 'golf' }, createRng(1));
  s.player.savings = 10;
  s.year.ledger.start = 10;
  s.year.ledger.extras = [];
  const y = advance(s, createRng(2));
  if (y.player.savings < 50) {
    assert.equal(y.player.contracts.length, 0);
    assert.ok(y.lastYearSummary.notes.some((n) => n.includes('ゴルフは、貯金が足りず続けられなかった')));
  }
  const g = act(adultState({ age: 30, savings: 100 }), 'hobby', { contractId: 'gym' }, createRng(1));
  assert.equal(G.actionOptions(g, 'hobby').find((o) => o.id === 'gym').disabled, true);
  assert.ok(!G.getActions(g).some((a) => a.id === 'gym' || a.id === 'lesson'), 'ジム・習い事は趣味に統合');
});

test('020 趣味「海外旅行」の年は単発の海外旅行と二重に払わない', () => {
  const s = act(adultState({ age: 30, savings: 500 }), 'hobby', { contractId: 'travel_abroad' }, createRng(1));
  assert.equal(travelOptions(s).find((o) => o.id === 'overseas').disabled, true);
  assert.equal(travelOptions(s).find((o) => o.id === 'domestic').disabled, false);
});

test('020 趣味の出来事は年に1回まで・選択なしで、年表に残る', () => {
  let found = 0;
  for (let seed = 0; seed < 300; seed++) {
    const s = adultState({ age: 30, savings: 500 });
    s.player.contracts = [{ id: 'golf', startAge: 20, paidAge: 30 }, { id: 'camera', startAge: 20, paidAge: 30 }];
    s.player.stats.art = 70;
    const j = jobById('office_clerk');
    s.player.job = { jobId: j.id, title: j.title, baseSalary: 300, salary: 300, rank: 0, startAge: 25, yearsInJob: 5 };
    const t = hobbyEvent(s, createRng(seed));
    if (t) {
      found++;
      assert.equal(s.timeline.filter((x) => x.type === 'hobby_event').length, 1);
    }
  }
  assert.ok(found > 10 && found < 90, `${found}/300`);
});

test('020 たくさんの趣味を続けても能力は簡単に最大にならない（1年に1つの能力は上限まで）', () => {
  let s = adultState({ age: 30, savings: 100000 });
  s.player.contracts = Object.keys(CONTRACTS).map((id) => ({ id, startAge: 30, paidAge: 30 }));
  const start = { ...s.player.stats };
  for (let i = 0; i < 5; i++) s = advance(s, createRng(i));
  for (const k of ['int', 'art', 'sport', 'soc']) {
    assert.ok(s.player.stats[k] - start[k] <= HOBBY_RULES.statCap * 5, `${k}: ${start[k]} → ${s.player.stats[k]}`);
    assert.ok(s.player.stats[k] < 100, k);
  }
});

// ───────── 共通

test('共通：旧データ（v1.0）を読み込み、資格・趣味・大学の新しい項目なしで遊べる', () => {
  const raw = fs.readFileSync(new URL('./fixtures/v1.json', import.meta.url), 'utf8');
  let s = loadSave(raw).state;
  for (let i = 0; i < 5 && s.phase !== 'ended'; i++) s = advanceAll(s, createRng(i));
  assert.ok(G.getActions(s).length >= 0);
  assert.ok(lifeView(s, 'money', {}).includes('趣味'));
  // v1.1 の旧ID（ジム・習い事・大学・簿記資格）を持つデータ
  const old = adultState({ age: 20, savings: 300 });
  old.player.contracts = [{ id: 'gym', startAge: 19, paidAge: 20 }, { id: 'lesson_music', startAge: 19, paidAge: 20 }];
  old.player.quals = ['bookkeeping'];
  enrollSchool(old, 'university');
  const back = loadSave(toJsonText(old)).state;
  const y = advance(back, createRng(1));
  assert.equal(y.player.contracts.length, 2);
  assert.ok(lifeView(y, 'actions', {}).includes('日商簿記2級'));
});

test('共通：保存して再開しても大学の受験画面・学費の負担方法・奨学金の残高が変わらない', () => {
  const s = univExamState();
  const back = loadSave(toJsonText(s)).state;
  assert.deepEqual(back.pending, s.pending);
  let t = adultState({ age: 18, edu: 'high' });
  enrollSchool(t, 'univ_private', '入学した', { major: '経済学部', plan: { id: 'loan' } });
  t = advance(t, createRng(1));
  const r = loadSave(toJsonText(t)).state;
  assert.deepEqual(r.player.loan, t.player.loan);
  assert.deepEqual(r.player.school.plan, { id: 'loan' });
});

test('不具合修正：親友だけで上限に達していても、友人を加えたときに止まらない', async () => {
  const { addAcquaintance, createPerson } = await import('../src/engine/romance.js');
  const s = adultState({ age: 30 });
  for (let i = 0; i < 30; i++) {
    const x = createPerson(s, createRng(i));
    x.status = 'close';
    s.people.push(x);
  }
  const f = createPerson(s, createRng(99));
  assert.doesNotThrow(() => addAcquaintance(s, f, { status: 'friend' }));
  assert.ok(s.people.filter((x) => x.status === 'close').length === 30, '親友は疎遠にしない');
});
