// UAT3 のバランス調整（021 健康・寿命 / 022 奨学金の返済 / 023 自動の就職活動 / 024 歯科医師）の確認
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/engine/rng.js';
import * as G from '../src/engine/game.js';
import { UNIV_RULES } from '../src/data/education.js';
import { FACULTIES } from '../src/data/schoolLife.js';
import { SCHOOLS } from '../src/data/education.js';
import { enrollSchool, schoolYears, univOptions } from '../src/engine/school.js';
import { loanRepayment, prepayOptions, netWorth } from '../src/engine/finance.js';
import { QUAL_BY_ID } from '../src/data/qualifications.js';
import { jobEligibility, autoJobEligible } from '../src/engine/career.js';
import { JOBS, jobById } from '../src/data/jobs.js';
import { AUTO_JOB_RULES } from '../src/data/jobCategories.js';
import { CONTRACTS, HOBBY_RULES } from '../src/data/contracts.js';
import { renewContracts } from '../src/engine/contracts.js';
import { lifeSummary, autobiography } from '../src/engine/autobio.js';
import { lifeView, sheetView } from '../src/ui/views.js';
import { eventById } from '../src/engine/effects.js';
import { adultState, act, advance, resolve } from './helpers.js';

const withJob = (s, salary) => {
  const j = jobById('office_clerk');
  s.player.job = { jobId: j.id, title: j.title, baseSalary: salary, salary, rank: 0, startAge: s.player.age, yearsInJob: 0 };
  return s;
};
/** 卒業後で奨学金の残高がある成人 */
function borrower({ balance = 600, borrowed = 600, savings = 0, age = 23 } = {}) {
  const s = adultState({ age, savings, edu: 'bachelor' });
  s.player.loan = { balance, borrowed, repay: Math.ceil(borrowed / UNIV_RULES.repayYears), repaid: borrowed - balance };
  return s;
}
const extrasOf = (s, type) => s.ledgerHistory.at(-1).extras.filter((e) => e.type === type);

// ───────── 021 健康・寿命

test('021 健康系の趣味（散歩・ランニング・ジム）は健康の効果が＋1。運動能力とは別の能力', () => {
  assert.deepEqual(CONTRACTS.walking.effects, { health: [2, 3] });
  assert.deepEqual(CONTRACTS.running.effects, { sport: [1, 2], health: [2, 3] });
  assert.deepEqual(CONTRACTS.gym.effects, { health: [3, 4], sport: [0, 1] });
  const health = Object.keys(CONTRACTS).filter((id) => CONTRACTS[id].healthHobby);
  assert.deepEqual(health.sort(), ['gym', 'running', 'walking']);
  // 運動系でも健康系でない趣味は健康を上げない（運動能力と健康は別）
  for (const id of ['tennis', 'surfing', 'ski', 'lesson_sport']) assert.equal(CONTRACTS[id].effects.health, undefined, id);
});

test('021 健康系の趣味をいくつ続けても、健康は1年に上限まで。健康の上限（100）は変わらない', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = adultState({ age: 30, savings: 10000 });
    s.player.stats.health = 50;
    s.player.contracts = ['walking', 'running', 'gym'].map((id) => ({ id, startAge: 29, paidAge: 29 }));
    renewContracts(s, createRng(seed));
    const gain = s.player.stats.health - 50;
    assert.ok(gain <= HOBBY_RULES.statCaps.health, `seed ${seed}: +${gain}`);
    assert.ok(gain >= 3, `ジムだけでも3以上上がる（+${gain}）`);
    assert.ok(s.player.stats.sport - 50 <= HOBBY_RULES.statCap, '運動能力は別に数える');
  }
  const top = adultState({ age: 30, savings: 10000 });
  top.player.stats.health = 99;
  top.player.contracts = ['walking', 'gym'].map((id) => ({ id, startAge: 29, paidAge: 29 }));
  renewContracts(top, createRng(1));
  assert.ok(top.player.stats.health <= 100);
});

test('021 趣味のない人生も、健康系の趣味がある人生も、寿命は年齢と健康で決まる（趣味だけで寿命が決まらない）', async () => {
  const { deathProbability } = await import('../src/engine/mortality.js');
  // 健康が4上がった場合の死亡確率の差は小さい（健康管理の効果は適度）
  const q60 = deathProbability(60, 60);
  const q64 = deathProbability(60, 64);
  assert.ok(q64 < q60 && q64 > q60 * 0.8, `${q60} → ${q64}`);
});

// ───────── 022 奨学金の返済

test('022 年収で通常返済・減額返済・猶予を分ける。残高以上は返さない', () => {
  const R = UNIV_RULES;
  const normal = advance(withJob(borrower(), 400), createRng(1));
  assert.equal(extrasOf(normal, 'loan_repay')[0].amount, -40);
  assert.equal(extrasOf(normal, 'loan_reduced').length, 0);
  // 年収が少ない年は減額返済（半額）。通常返済と記録を分ける
  const low = advance(withJob(borrower(), 250), createRng(1));
  assert.equal(extrasOf(low, 'loan_repay').length, 0);
  assert.equal(extrasOf(low, 'loan_reduced')[0].amount, -Math.ceil(40 * R.reducedRate));
  assert.equal(low.player.loan.reducedYears, 1);
  assert.ok(low.ledgerHistory.at(-1).notes.some((n) => n.includes('減額')));
  // さらに少ない年は猶予し、累計の年数を数える。猶予中も残高は家計の画面で見られる
  const s = withJob(borrower(), 100);
  const def = advance(s, createRng(1));
  assert.equal(def.player.loan.balance, 600);
  assert.equal(def.player.loan.deferYears, 1);
  const money = lifeView(def, 'money', {});
  assert.ok(money.includes('奨学金（貸与）の残高'));
  assert.ok(money.includes(`1年／${R.maxDeferYears}年`), '猶予の累計年数');
  assert.ok(money.includes('今年の返還の見込み'));
  // 残高より多くは返さない。返し終えたら知らせる
  const last = advance(withJob(borrower({ balance: 5 }), 400), createRng(1));
  assert.equal(extrasOf(last, 'loan_repay')[0].amount, -5);
  assert.equal(last.player.loan.balance, 0);
  assert.ok(last.timeline.some((t) => t.type === 'loan_done'));
  assert.ok(last.lastYearSummary.important.some((t) => t.includes('奨学金をすべて返し終えました')));
  const after = advance(last, createRng(2));
  assert.equal(extrasOf(after, 'loan_repay').length, 0, '完済後は返さない');
});

test('022 猶予は累計10年まで。使い切ったあとは減額返済、仕事の収入がなければさらに少ない額（無理に全額を集めない）', () => {
  let s = borrower({ savings: 5000 }); // 公的な生活支援にならないように
  for (let i = 0; i < UNIV_RULES.maxDeferYears; i++) s = advance(s, createRng(i));
  assert.equal(s.player.loan.deferYears, UNIV_RULES.maxDeferYears);
  assert.equal(s.player.loan.balance, 600);
  // 11年目：仕事の収入がない → 最少の減額返済
  const none = advance(s, createRng(99));
  assert.equal(extrasOf(none, 'loan_reduced')[0].amount, -Math.ceil(40 * UNIV_RULES.minimalRate));
  assert.equal(none.player.loan.deferYears, UNIV_RULES.maxDeferYears, '猶予の年数は増えない');
  // 11年目：低い収入がある → 減額返済（半額）
  const part = advance(withJob(s, 100), createRng(99));
  assert.equal(extrasOf(part, 'loan_reduced')[0].amount, -Math.ceil(40 * UNIV_RULES.reducedRate));
  // 公的な生活支援だけで暮らす年も、最少の額だけ
  const poor = borrower({ savings: -100 });
  poor.player.loan.deferYears = UNIV_RULES.maxDeferYears;
  assert.deepEqual([loanRepayment(poor).mode, loanRepayment(poor).amount], ['minimal', 10]);
});

test('022 繰上返済：残高を超える金額は選べず、貯金が足りなければ選べない。1回だけ引き、完済を知らせる', () => {
  const s = borrower({ balance: 80, savings: 60 });
  const opts = prepayOptions(s);
  assert.deepEqual(opts.map((o) => o.id), ['10', '50', 'all']);
  assert.equal(opts.find((o) => o.id === 'all').cost, 80);
  assert.ok(opts.find((o) => o.id === 'all').disabled, '貯金60万円では全額（80万円）を返せない');
  const a = G.getActions(s).find((x) => x.id === 'loan_prepay');
  assert.ok(a && a.enabled);
  const y = act(s, 'loan_prepay', { optionId: '50' }, createRng(1));
  assert.equal(y.player.loan.balance, 30);
  assert.equal(y.player.savings, 10);
  assert.equal(y.year.ledger.extras.filter((e) => e.type === 'loan_prepay').length, 1);
  assert.equal(y.year.actionsLeft, s.year.actionsLeft - 1);
  // 年末の精算で重ねて引かない
  const z = advance(withJob(y, 400), createRng(1));
  assert.equal(z.ledgerHistory.at(-1).extras.filter((e) => e.type === 'loan_prepay').length, 1);
  assert.equal(z.ledgerHistory.at(-1).end, z.ledgerHistory.at(-1).start + z.ledgerHistory.at(-1).income - z.ledgerHistory.at(-1).tax - z.ledgerHistory.at(-1).living + z.ledgerHistory.at(-1).extras.reduce((t, e) => t + e.amount, 0));
  // 全額を返すと完済
  const rich = borrower({ balance: 80, savings: 500 });
  const done = act(rich, 'loan_prepay', { optionId: 'all' }, createRng(1));
  assert.equal(done.player.loan.balance, 0);
  assert.ok(done.timeline.some((t) => t.type === 'loan_done'));
  assert.ok(!G.getActions(done).some((x) => x.id === 'loan_prepay'), '完済後は繰上返済の行動が出ない');
  assert.ok(lifeView(done, 'money', {}).includes('完済'), '完済後も家計の画面に奨学金の欄（完済）を出す');
  // 在学中は選べない
  const st = borrower({ savings: 500 });
  enrollSchool(st, 'vocational');
  assert.ok(!G.getActions(st).some((x) => x.id === 'loan_prepay'));
});

test('022 死亡時の残高は最終的な純資産に入る（振り返り・自伝）', () => {
  const s = borrower({ balance: 300, savings: 1000 });
  s.phase = 'ended';
  s.death = { age: 70, cause: '老衰' };
  const sum = lifeSummary(s);
  assert.equal(sum.loanBalance, 300);
  assert.equal(sum.netWorth, 700);
  assert.equal(netWorth(s), 700);
  assert.ok(autobiography(s).some((l) => l.includes('奨学金の残高') && l.includes('純資産')));
});

// ───────── 023 自動の就職活動

test('023 対象：成人・学校なし・仕事なし・働く意思あり・引退していない', () => {
  const base = () => adultState({ age: 30 });
  assert.equal(autoJobEligible(base()), true);
  const cases = {
    未成年: (s) => { s.player.age = 17; },
    '65歳': (s) => { s.player.age = AUTO_JOB_RULES.maxAge + 1; },
    在学中: (s) => enrollSchool(s, 'vocational'),
    就業中: (s) => withJob(s, 300),
    休職中: (s) => { withJob(s, 300); s.player.job.leave = true; },
    浪人生: (s) => { s.player.flags.ronin = true; },
    引退: (s) => { s.player.retired = true; },
    専業主婦主夫: (s) => { s.player.lifeStatus = '専業主婦・主夫'; },
    資産生活者: (s) => { s.player.lifeStatus = '資産生活者'; },
    定職なし: (s) => { s.player.lifeStatus = '定職なし'; },
    自分で無職を選んだ: (s) => { s.player.lifeStatus = '無職'; },
    退職した年: (s) => { s.timeline.push({ age: s.player.age, type: 'quit', text: '退職した。' }); },
    自分で応募した年: (s) => { s.year.listings = { age: s.player.age, items: [{ id: 'job1', applied: true }] }; },
  };
  for (const [name, f] of Object.entries(cases)) {
    const s = base();
    f(s);
    assert.equal(autoJobEligible(s), false, name);
  }
  const seeking = base();
  seeking.player.lifeStatus = '求職中';
  assert.equal(autoJobEligible(seeking), true);
});

/** 自動進行で何年か進める（死亡なし）。job_offer 以外の選択は先頭を選ぶ */
function autoYears(s, years, seed, onOffer = 'accept') {
  const offers = [];
  for (let i = 0; i < years && !s.player.job; i++) {
    const rng = createRng(seed * 100 + i);
    s = G.advanceYear(s, s.rev, rng, { routine: true, forceSurvive: true });
    let guard = 0;
    while (s.pending && guard++ < 10) {
      const pd = s.pending;
      if (pd.type === 'job_offer') offers.push(pd);
      const id = pd.type === 'job_offer' ? onOffer : pd.options.find((o) => !o.disabled).id;
      s = G.resolvePending(s, s.rev, pd.id, id, rng, { forceSurvive: true });
    }
    while (s.notices?.length) s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
  }
  return { s, offers };
}

test('023 自動進行でも、働く意思のある無職の成人は求人に応募する。内定は承諾・辞退を選べる', () => {
  let found = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { s, offers } = autoYears(adultState({ age: 25, savings: 300 }), 6, seed);
    if (!offers.length) continue;
    found++;
    const pd = offers[0];
    assert.equal(pd.ctx.auto, true);
    assert.deepEqual(pd.options.map((o) => o.id), ['accept', 'decline']);
    assert.ok(s.player.job, '承諾すると就職する');
    assert.ok(s.timeline.some((t) => t.type === 'job_start' || t.type === 'job_offer'));
  }
  assert.ok(found >= 7, `6年のうちに内定が出た人生 ${found}/10`);
  // 辞退すれば仕事に就かない（プレイヤーが選べる）
  const { s: declined, offers } = autoYears(adultState({ age: 25, savings: 300 }), 3, 1, 'decline');
  assert.ok(offers.length >= 1);
  assert.equal(declined.player.job, null);
});

test('023 必ず就職できるわけではない（通常の内定確率で判定し、不採用もある）', () => {
  let rejects = 0;
  let offers = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s0 = adultState({ age: 50, savings: 300, edu: 'middle' });
    s0.player.stats = { ...s0.player.stats, int: 20, soc: 20, sport: 20, art: 20 };
    const { s, offers: o } = autoYears(s0, 2, seed);
    offers += o.length;
    rejects += s.timeline.filter((t) => t.type === 'job_reject' && t.auto).length;
  }
  assert.ok(rejects > 0, '不採用がある');
  assert.ok(offers > 0, '内定が出ることもある');
});

test('023 専業主婦（主夫）・資産生活者・引退した人は自動で応募しない。1年に選択は1回まで', () => {
  for (const status of ['専業主婦・主夫', '資産生活者', '定職なし']) {
    const s0 = adultState({ age: 30, savings: 3000 });
    s0.player.lifeStatus = status;
    const { s, offers } = autoYears(s0, 6, 3);
    assert.equal(offers.length, 0, status);
    assert.ok(!s.timeline.some((t) => t.auto), status);
  }
  const r = adultState({ age: 62, savings: 3000 });
  r.player.retired = true;
  assert.equal(autoYears(r, 3, 3).offers.length, 0);
  // 内定の返事をした年は、ほかの選択（場面・ランダムイベント）を重ねない
  for (let seed = 1; seed <= 10; seed++) {
    const s = adultState({ age: 25, savings: 300 });
    const y = G.advanceYear(s, s.rev, createRng(seed), { routine: true, forceSurvive: true });
    if (y.pending?.type !== 'job_offer') continue;
    // 選択のない出来事（病気など）は起きてよいが、選択のある出来事・場面・人間関係は重ねない
    assert.ok(!y.endQueue.some((q) => q.type === 'scene' || q.type === 'relation' || (q.type === 'event' && eventById(q.id)?.choices)));
    const z = G.resolvePending(y, y.rev, y.pending.id, 'accept', createRng(seed), { forceSurvive: true });
    assert.equal(z.pending, null);
    assert.equal(z.phase, 'actions');
  }
});

test('023 自分で求人を選ぶこともできる（その年は自動で応募しない）', () => {
  let s = adultState({ age: 25, savings: 300 });
  s = G.viewJobs(s, s.rev, createRng(1));
  const l = G.jobListings(s).find((x) => x.eligible);
  s = act(s, 'job_search', { listingId: l.id }, createRng(1));
  if (s.pending) s = resolve(s, 'decline', createRng(1));
  assert.equal(autoJobEligible(s), false);
});

// ───────── 024 歯科医師

test('024 歯学部（6年制）・歯科医師国家試験・歯科医師免許。歯科医師には免許が必要', () => {
  const dent = FACULTIES.find((f) => f.id === 'dent');
  assert.deepEqual([dent.label, dent.years, dent.exam], ['歯学部', 6, 'dentist']);
  for (const t of ['univ_top_national', 'univ_national', 'univ_private_sci']) assert.ok(SCHOOLS[t].faculties.includes('dent'), t);
  const q = QUAL_BY_ID.dentist;
  assert.deepEqual([q.label, q.examLabel, q.required], ['歯科医師免許', '歯科医師国家試験', ['歯科医師']]);
  const job = JOBS.find((j) => j.title === '歯科医師');
  const s = adultState({ age: 25, edu: 'bachelor' });
  const el = jobEligibility(s, job);
  assert.equal(el.ok, false);
  assert.ok(el.reasons.some((r) => r.includes('歯科医師免許')));
  s.player.quals = ['dentist'];
  assert.equal(jobEligibility(s, job).ok, true);
  // 受験画面に6年制として出る
  const ex = adultState({ age: 17, edu: 'middle' });
  const o = univOptions(ex).find((x) => x.id === 'univ_national');
  assert.equal(o.majors.find((m) => m.id === 'dent').years, 6);
  assert.ok(o.note.includes('歯学部'));
});

test('024 歯学部を6年で卒業し、卒業の年に歯科医師国家試験を受ける', () => {
  let s = adultState({ age: 18, edu: 'high', savings: 0 });
  s.player.stats.int = 95;
  enrollSchool(s, 'univ_national', '入学した', { major: '歯学部', plan: { id: 'loan' } });
  assert.equal(schoolYears(s.player.school), 6);
  for (let i = 0; i < 8 && s.player.school; i++) {
    s = advance(s, createRng(10 + i));
    while (s.notices?.length) s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
    while (s.pending) s = resolve(s, s.pending.options.find((o) => o.id === 'job_hunt' || o.id === 'free')?.id || s.pending.options.find((o) => !o.disabled).id, createRng(1));
  }
  assert.equal(s.player.age, 24);
  assert.ok(s.timeline.some((t) => t.qualId === 'dentist'), '歯科医師国家試験の記録');
  assert.equal(s.ledgerHistory.flatMap((h) => h.extras).filter((e) => e.type === 'loan_in').length, 6);
});
