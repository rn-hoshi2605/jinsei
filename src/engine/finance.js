// G06 家計。金額は万円の整数（円換算）。
import { SCHOOLS, UNIV_RULES } from '../data/education.js';
import { incomeCoef, costCoef, partner, scaleIncome, scaleCost, addTimeline } from './state.js';
import { clamp } from './util.js';

export const LIVING_ADULT = 200; // 単身成人の年間生活費（日本・郊外基準、万円）
export const LIVING_ADULT_STUDENT = 120; // 18歳以上の学生
export const MARRIED_HOUSEHOLD_FACTOR = 1.6; // 夫婦世帯の生活費は単身の1.6倍

/** 簡易税額: 500万円まで10％、超えた分は20％ */
export function taxFor(income) {
  if (income <= 0) return 0;
  const t = income <= 500 ? income * 0.1 : 50 + (income - 500) * 0.2;
  return Math.round(t);
}

/** 年末貯金 ＝ 年初貯金 ＋ 年間収入 − 簡易税額 − 本人負担生活費 ＋ 臨時収支 */
export function endOfYearSavings({ start, income, tax, living, extras }) {
  const extra = extras.reduce((s, e) => s + e.amount, 0);
  return start + income - tax - living + extra;
}

export function householdIncome(state) {
  return state.family
    .filter((f) => (f.relation === 'father' || f.relation === 'mother') && f.alive)
    .reduce((s, f) => s + f.income, 0);
}

export function economyLevel(state) {
  const parents = state.family.filter((f) => (f.relation === 'father' || f.relation === 'mother') && f.alive);
  if (!parents.length) return 'none';
  const ratio = householdIncome(state) / (450 * incomeCoef(state));
  if (ratio >= 1.3) return 'comfortable';
  if (ratio >= 0.7) return 'standard';
  return 'tight';
}

const ECONOMY_LABELS = { comfortable: 'ゆとりがある', standard: '標準的', tight: '苦しい', none: '親の支援なし' };
export const economyLabel = (state) => ECONOMY_LABELS[economyLevel(state)];

/** 実家が学費・生活費を負担する割合 */
export function familySupportRate(state) {
  if (state.player.age >= 30) return 0;
  return { comfortable: 1, standard: 0.6, tight: 0.2, none: 0 }[economyLevel(state)];
}

export function pension(state) {
  const years = Math.min(40, state.player.workYears);
  return scaleIncome(state, 60 + 4 * years);
}

/** その年の収入（暫定: 年末時点の職業の年収を当年分とする） */
export const PUBLIC_SUPPORT = 120; // 収入がなく貯金がマイナスの成人への生活保障（万円・所得係数を掛ける）

export function annualIncome(state) {
  const p = state.player;
  if(p.job?.leave)return {amount:0,label:'休職中（無給）'};
  if (p.job) return { amount: p.job.salary, label: `給与（${p.job.title}）` };
  if (p.age >= 65) return { amount: pension(state), label: '年金' };
  if (p.age >= 18 && !p.school && p.savings < 0) return { amount: scaleIncome(state, PUBLIC_SUPPORT), label: '公的な生活支援', support: true };
  return { amount: 0, label: '収入なし' };
}

/** 本人負担の生活費と内訳 */
export function livingCost(state) {
  const p = state.player;
  if (p.age < 18) return { amount: 0, note: '未成年のため家庭が負担' };
  const pt = partner(state);
  if (pt && pt.status === 'married') {
    const household = Math.round(LIVING_ADULT * MARRIED_HOUSEHOLD_FACTOR * costCoef(state));
    const mine = annualIncome(state).amount;
    const total = mine + pt.income;
    const share = total > 0 ? clamp(mine / total, 0.25, 0.75) : 0.5;
    const amount = Math.round(household * share);
    return { amount, household, share, note: `夫婦の生活費${household}万円のうち${Math.round(share * 100)}％を負担（${pt.name}の負担は${household - amount}万円）` };
  }
  if (p.school) {
    const full = Math.round(LIVING_ADULT_STUDENT * costCoef(state));
    const support = familySupportRate(state);
    const amount = Math.round(full * (1 - support));
    return { amount, note: support > 0 ? `学生の生活費${full}万円のうち実家が${Math.round(support * 100)}％を負担` : '学生の生活費（本人負担）' };
  }
  return { amount: Math.round(LIVING_ADULT * costCoef(state)), note: '単身の生活費' };
}

/** 学費のうち本人負担分（年末に臨時収支として計上） */
/** 学費の本人負担（schoolId はその年に通った学校。省略時は在学中の学校） */
export function tuitionShare(state, schoolId = state.player.school?.id) {
  if (!schoolId || !SCHOOLS[schoolId]) return 0;
  const fee = scaleCost(state, SCHOOLS[schoolId].tuition);
  if (!fee) return 0;
  const support = state.player.age < 18 ? Math.max(0.8, familySupportRate(state)) : familySupportRate(state);
  return Math.round(fee * (1 - support));
}

/**
 * 親が出せる大学の学費（年・万円）。世帯年収と家族の状況（学齢のきょうだい）から決まり、上限がある。
 * 本人が30歳以上・親がいないときは 0。数値は data/education.js の UNIV_RULES。
 */
export function parentCapacity(state) {
  const R = UNIV_RULES;
  if (state.player.age >= R.parentMaxAge) return 0;
  const parents = state.family.filter((f) => (f.relation === 'father' || f.relation === 'mother') && f.alive);
  if (!parents.length) return 0;
  const sibs = state.family.filter((f) => f.relation === 'sibling' && f.alive && f.age <= 22).length;
  const spare = Math.max(0, householdIncome(state) - scaleIncome(state, R.parentBaseNeed));
  return Math.floor((spare * R.parentShare) / (1 + R.siblingWeight * sibs));
}

/**
 * 年間学費 fee の負担の内訳 { parent, own, loan, exempt }。own は本人の負担（loan は own のうち奨学金で借りる分）。
 * 親の負担は parentCapacity を超えない（足りない分は本人の負担になる）。
 */
export function planShares(state, fee, plan) {
  const cap = parentCapacity(state);
  if (!plan || !fee) return { parent: 0, own: fee || 0, loan: 0, exempt: false };
  if (plan.exempt) return { parent: 0, own: 0, loan: 0, exempt: true };
  const want = plan.id === 'parent' ? fee : plan.id === 'half' ? Math.ceil(fee / 2) : plan.id === 'self' ? 0 : fee;
  const parent = Math.min(cap, want);
  const own = fee - parent;
  const loan = plan.id === 'loan' || plan.id === 'scholar' ? own : 0;
  const short = plan.id === 'parent' || plan.id === 'half' ? Math.max(0, want - parent) : 0;
  return { parent, own, loan, exempt: false, short };
}

/** 奨学金（貸与）の残高 */
export const loanBalance = (state) => state.player.loan?.balance || 0;
/** 純資産＝貯金−奨学金の残高 */
export const netWorth = (state) => state.player.savings - loanBalance(state);

/** 通常の年間返還額（借りた額 ÷ 返還年数、切り上げ） */
export const loanRepayBase = (loan) => loan?.repay || Math.max(1, Math.ceil((loan?.borrowed || 0) / UNIV_RULES.repayYears));

export const LOAN_MODE_LABELS = { normal: '通常返済', reduced: '減額返済', minimal: '減額返済（収入なし）', defer: '返還猶予', done: '完済' };

/**
 * その年の奨学金の返還（UAT3 022）。在学していない年に呼ぶ。状態は変えない（settleYear と家計の画面で共通）。
 * 戻り値 { mode, amount, note }。mode: normal / reduced / minimal / defer / null（返すものがない）
 * - 年収 reducedIncome 以上：通常返済
 * - 年収 deferIncome 以上 reducedIncome 未満：減額返済（通常 × reducedRate）
 * - 年収 deferIncome 未満：猶予（累計 maxDeferYears 年まで）。使い切ったあとは減額返済。
 *   仕事の収入がない年（公的な生活支援・無収入）はさらに少ない額（通常 × minimalRate）にする
 * - どの場合も残高を超えては返さない
 */
export function loanRepayment(state) {
  const p = state.player;
  const loan = p.loan;
  if (!loan || !(loan.balance > 0)) return { mode: null, amount: 0, note: '' };
  const R = UNIV_RULES;
  const base = loanRepayBase(loan);
  const inc = annualIncome(state);
  const income = inc.support ? 0 : inc.amount;
  const deferUsed = loan.deferYears || 0;
  const cap = (x) => Math.min(loan.balance, Math.max(1, Math.ceil(x)));
  if (income >= scaleIncome(state, R.reducedIncome)) return { mode: 'normal', amount: cap(base), note: '' };
  if (income >= scaleIncome(state, R.deferIncome)) return { mode: 'reduced', amount: cap(base * R.reducedRate), note: '年収が少ないため' };
  if (deferUsed < R.maxDeferYears) return { mode: 'defer', amount: 0, note: `猶予${deferUsed + 1}年目（累計${R.maxDeferYears}年まで）` };
  if (income > 0) return { mode: 'reduced', amount: cap(base * R.reducedRate), note: '猶予の期間を使い切ったため' };
  return { mode: 'minimal', amount: cap(base * R.minimalRate), note: '猶予の期間を使い切り、仕事の収入がないため' };
}

/** 奨学金の残高から返す（年末の返還・繰上返済で共通）。完済したら知らせる */
export function payLoan(state, amount, label, type) {
  const p = state.player;
  const amt = Math.min(p.loan?.balance || 0, amount);
  if (amt <= 0) return 0;
  applyExtra(state, label, -amt, type);
  p.loan.balance -= amt;
  p.loan.repaid = (p.loan.repaid || 0) + amt;
  if (!p.loan.balance) {
    p.loan.doneAge = p.age;
    addTimeline(state, 'loan_done', `奨学金（借りた額${p.loan.borrowed}万円）をすべて返し終えた。`);
    (state.yearImportant ||= []).push(`奨学金をすべて返し終えました（${p.age}歳）。`);
  }
  return amt;
}

/** 繰上返済で選べる金額（UAT3 022）。残高を超える額は出さず、最後に「残り全額」を置く */
export function prepayOptions(state) {
  const p = state.player;
  const bal = p.loan?.balance || 0;
  if (bal <= 0) return [];
  const amounts = UNIV_RULES.prepayAmounts.filter((a) => a < bal);
  return [...amounts.map((a) => ({ id: String(a), label: `${a}万円を返す`, cost: a })), { id: 'all', label: `残りの${bal}万円をすべて返す`, cost: bal }]
    .map((o) => ({ ...o, desc: o.id === 'all' ? '奨学金を完済する' : `返したあとの残高 ${bal - o.cost}万円`, disabled: p.savings < o.cost, reason: p.savings < o.cost ? `貯金が足りない（${o.cost}万円必要）` : null }));
}

/** 行動などで支払った（受け取った）金額をその場で反映し、臨時収支として記録する */
export function applyExtra(state, label, amount, type = 'once') {
  if (!amount) return;
  state.player.savings += amount;
  state.year.ledger.extras.push({ label, amount, type, age: state.player.age });
}

/**
 * 年末の精算。行動時に支払った臨時収支は既に貯金に反映済みなので再計上しない。
 * 返り値は家計の内訳（年表と家計画面で使う）。
 */
export function settleYear(state) {
  const p = state.player;
  // 学費は「その年に通った学校」の分を払う（年末に卒業した学校の最終学年も含む。年末に入学した学校は翌年から）。
  // yearSchoolId は game.js の advanceYear が年末の処理の前に記録する。旧データ（記録なし）は在学中の学校。
  const schoolId = state.yearSchoolId !== undefined ? state.yearSchoolId : p.school?.id;
  const plan = state.yearSchoolId !== undefined ? state.yearSchoolPlan : p.school?.plan;
  const notes = [];
  let parentPaid = 0;
  if (schoolId && plan && SCHOOLS[schoolId]) {
    // 大学（UAT3 015）：選んだ負担方法で払う。親の負担は貯金から引かない。奨学金は借入と学費の支払いを分けて記録する
    const fee = scaleCost(state, SCHOOLS[schoolId].tuition);
    const sh = planShares(state, fee, plan);
    const label = SCHOOLS[schoolId].label;
    parentPaid = sh.parent;
    if (sh.exempt) notes.push(`学費（${label}）は特待生のため免除された。`);
    if (sh.loan) {
      applyExtra(state, `奨学金（貸与）の借入`, sh.loan, 'loan_in');
      p.loan = { balance: (p.loan?.balance || 0) + sh.loan, borrowed: (p.loan?.borrowed || 0) + sh.loan, repay: 0, repaid: p.loan?.repaid || 0 };
    }
    // 卒業（在学の終了）した年：返還額を決めて知らせる
    if (!p.school && p.loan?.balance > 0 && !p.loan.repay) {
      p.loan.repay = Math.max(1, Math.ceil(p.loan.borrowed / UNIV_RULES.repayYears));
      notes.push(`奨学金の残高は${p.loan.balance}万円。来年から毎年${p.loan.repay}万円ずつ返す（収入が少ない年は猶予）。`);
    }
    if (sh.own) applyExtra(state, `学費（${label}・本人負担）`, -sh.own, 'school');
    if (sh.short) notes.push(`親が出せる学費が減ったため、${label}の学費のうち${sh.short}万円を本人が負担した。`);
    p.parentPaid = (p.parentPaid || 0) + sh.parent;
  } else {
    const tuition = tuitionShare(state, schoolId);
    if (tuition) applyExtra(state, `学費（${SCHOOLS[schoolId].label}・本人負担）`, -tuition, 'school');
  }
  // 奨学金の返還（UAT3 022）：在学していない年に、年収に応じて通常返済・減額返済・猶予を決める
  if (!schoolId && p.loan?.balance > 0) {
    if (!p.loan.repay) p.loan.repay = loanRepayBase(p.loan);
    const r = loanRepayment(state);
    p.loan.lastMode = r.mode;
    if (r.mode === 'defer') {
      p.loan.deferYears = (p.loan.deferYears || 0) + 1;
      notes.push(`収入が少ないため、奨学金の返還を猶予した（${r.note}・残高${p.loan.balance}万円）。`);
    } else {
      const reduced = r.mode !== 'normal';
      const amt = payLoan(state, r.amount, reduced ? '奨学金の返還（減額返済）' : '奨学金の返還', reduced ? 'loan_reduced' : 'loan_repay');
      if (reduced) {
        p.loan.reducedYears = (p.loan.reducedYears || 0) + 1;
        notes.push(`${r.note}、奨学金を減額して${amt}万円返した（通常は${p.loan.repay}万円・残高${p.loan.balance}万円）。`);
      }
      if (!p.loan.balance) notes.push('奨学金をすべて返し終えた。');
    }
  }
  const inc = annualIncome(state);
  const tax = inc.support ? 0 : taxFor(inc.amount);
  const living = livingCost(state);
  const ledger = {
    age: p.age,
    start: state.year.ledger.start,
    income: inc.amount,
    incomeLabel: inc.label,
    tax,
    living: living.amount,
    livingNote: living.note,
    extras: state.year.ledger.extras.map((e) => ({ ...e })),
    ...(parentPaid ? { parentPaid } : {}),
    ...(p.loan?.balance ? { loanBalance: p.loan.balance } : {}),
    ...(notes.length ? { notes } : {}),
  };
  p.savings += inc.amount - tax - living.amount;
  ledger.end = p.savings;
  const expected = endOfYearSavings(ledger);
  if (expected !== ledger.end) throw new Error(`家計の整合性エラー: ${expected} != ${ledger.end}`);
  return ledger;
}
