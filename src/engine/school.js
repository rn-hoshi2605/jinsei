// 学校・受験・資格
import { SCHOOLS, EXAMS, ADULT_COURSES } from '../data/education.js';
import { PERSONALITY_BONUS } from '../data/world.js';
import { QUALIFICATIONS } from '../data/jobs.js';
import { clampPct } from './rng.js';
import { addTimeline, addNotice, eduRank, scaleCost } from './state.js';
import { yen } from './util.js';
import { MAJORS_BY_SCHOOL, GRAD_EDU_LABEL, SCHOOL_LIFE_WORD, SCHOOL_LIFE } from '../data/schoolLife.js';

export function examChance(state, examId) {
  const p = state.player;
  const ex = EXAMS[examId];
  const factors = [{ label: '基本', value: ex.base }];
  factors.push({ label: `知力（${p.stats.int}）`, value: Math.round(p.stats.int * ex.intW) });
  const prep = Math.min(ex.prepMax, Math.round(p.examPrep));
  if (prep) factors.push({ label: '受験勉強・進路相談', value: prep });
  const pb = PERSONALITY_BONUS[p.personality]?.exam;
  if (pb) factors.push({ label: '負けず嫌いな性格', value: pb });
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(2, Math.min(97, raw))), factors };
}

/** 学部・学科を選ぶ（得意な能力に合うものが選ばれやすい）。rng がなければ最も得意な能力に合うもの */
export function pickMajor(state, schoolId, rng) {
  const list = MAJORS_BY_SCHOOL[schoolId];
  if (!list) return null;
  const st = state.player.stats;
  const w = (m) => 1 + Math.max(0, (st[m.stat] ?? 50) - 40) / 10;
  if (!rng) return [...list].sort((a, b) => w(b) - w(a))[0].label;
  return rng.weighted(list, w).label;
}

/**
 * 入学する。年末に入学した場合は翌年から通う（入学年齢は翌年の年齢）。
 * opts.note: 「通信制」など / opts.notice: 入学の通知を出す（合格の結果画面で入学を伝えるときは出さない）
 */
export function enrollSchool(state, schoolId, verb = '入学した', opts = {}) {
  const p = state.player;
  const startAge = state.phase === 'yearEnd' ? p.age + 1 : p.age;
  const major = pickMajor(state, schoolId, opts.rng);
  p.school = { id: schoolId, yearsDone: 0, startAge, ...(major ? { major } : {}), ...(opts.note ? { note: opts.note } : {}) };
  p.examPrep = 0;
  p.flags.ronin = false;
  const name = `${SCHOOLS[schoolId].label}${opts.note ? `（${opts.note}）` : ''}${major ? `の${major}` : ''}`;
  addTimeline(state, 'school_enter', `${name}に${verb}。`, { schoolId });
  if (opts.notice) addNotice(state, { kind: 'enter', ...enrollInfo(state) });
}

/** 入学の案内（合格の結果画面・入学の通知で使う） */
export function enrollInfo(state, { passed = false } = {}) {
  const sc = state.player.school;
  const def = SCHOOLS[sc.id];
  const word = SCHOOL_LIFE_WORD[sc.id] || '学校生活';
  const fee = scaleCost(state, def.tuition);
  const lines = [`新しい${word}が始まります。`, `入学年齢：${sc.startAge}歳`];
  if (sc.major) lines.push(`${sc.id === 'university' ? '学部' : '学科'}：${sc.major}`);
  lines.push(`修業年数：${def.years}年間`);
  if (fee) lines.push(`年間学費：${yen(fee)}（家庭の支援がない分は本人負担）`);
  lines.push(`卒業予定：${sc.startAge + def.years}歳`);
  return {
    title: passed ? `${def.label}に合格しました！` : `${def.label}${sc.note ? `（${sc.note}）` : ''}に入学しました！`,
    lines, button: `${word}を始める`,
  };
}

/** 卒業の案内。gradAge は卒業時の年齢 */
export function graduationInfo(state, schoolId, startAge, extra = []) {
  const def = SCHOOLS[schoolId];
  const p = state.player;
  const gradAge = state.phase === 'yearEnd' ? p.age + 1 : p.age;
  const years = def.years;
  return {
    title: `${def.label}を卒業しました！`,
    lines: [`${years}年間の${SCHOOL_LIFE_WORD[schoolId] || '学校生活'}を終えました。`, `卒業時の年齢：${gradAge}歳`, `取得した学歴：${GRAD_EDU_LABEL[schoolId] || def.label}`, ...extra],
  };
}

/** 大学・専門学校などを卒業したあとの進路（年末の必須選択） */
export function afterGradOptions(state, tried = [], gradId = null) {
  const opts = [{ id: 'job_hunt', label: '就職活動をする', pct: null, note: '求職中になる。「求人を見る」から応募できる' }];
  for (const o of adultCourseOptions(state)) {
    if (o.disabled || o.id === gradId || tried.includes(o.id)) continue;
    opts.push({ ...o, label: `進学する：${o.label}` });
  }
  opts.push({ id: 'free', label: 'しばらく自由に過ごす', pct: null, note: '定職なしで過ごす。あとから求人に応募できる' });
  return opts;
}

/** 学校生活の出来事（年末に、まだ見ていないものを1つ）。在学していなければ null */
export function pickSchoolLife(state, rng) {
  const sc = state.player.school;
  if (!sc) return null;
  const grade = sc.yearsDone + 1;
  const seen = state.seenLife || [];
  const c = SCHOOL_LIFE.filter((e) => e.schools.includes(sc.id) && (!e.grades || e.grades.includes(grade)) && !seen.includes(e.id));
  return c.length ? rng.pick(c) : null;
}

export function graduate(state) {
  const p = state.player;
  const def = SCHOOLS[p.school.id];
  if (def.grantsEdu && eduRank(def.grantsEdu) > eduRank(p.edu)) p.edu = def.grantsEdu;
  let text = `${def.label}を卒業した。`;
  if (def.grantsQual && !p.quals.includes(def.grantsQual)) {
    p.quals.push(def.grantsQual);
    text += `${QUALIFICATIONS[def.grantsQual].label}を取得した。`;
  }
  addTimeline(state, 'school_grad', p.school.major ? text.replace(`${def.label}を`, `${def.label}（${p.school.major}）を`) : text, { schoolId: p.school.id });
  const id = p.school.id;
  const startAge = p.school.startAge;
  p.school = null;
  return { id, text, startAge };
}

/** 成人の学び直しで受験できる課程と条件 */
export function adultCourseOptions(state) {
  const p = state.player;
  return ADULT_COURSES.map((id) => {
    const def = SCHOOLS[id];
    const reasons = [];
    const needHigh = id === 'university' || id === 'nursing';
    if (needHigh && eduRank(p.edu) < eduRank('high')) reasons.push('高校卒業が必要');
    if (!needHigh && eduRank(p.edu) < eduRank('middle')) reasons.push('中学卒業が必要');
    if (def.grantsQual && p.quals.includes(def.grantsQual)) reasons.push('資格を取得済み');
    const ch = examChance(state, id);
    return {
      id, label: `${def.label}を受験する`, pct: reasons.length ? null : ch.pct, factors: ch.factors,
      disabled: reasons.length > 0, reason: reasons.join('、'),
      note: `${def.years}年制・学費 年${yen(scaleCost(state, def.tuition))}（実家の支援がなければ本人負担）`,
    };
  });
}

/** 高校受験・高校卒業後の進路（年末の必須選択） */
export function highSchoolOptions(state, tried = []) {
  const opts = [];
  if (!tried.includes('high')) opts.push(examOption(state, 'high', '第一志望の高校を受験する'));
  if (!tried.includes('high_easy')) opts.push(examOption(state, 'high_easy', '入りやすい高校を受験する'));
  if (tried.includes('high_easy')) opts.push({ id: 'correspondence', label: '通信制の高校に入学する', pct: null, note: '試験なしで入学できる' });
  opts.push({ id: 'work', label: '進学せずに働く', pct: null, note: '求人を探して働く。あとから学び直すこともできる' });
  return opts;
}

export function afterHighOptions(state, tried = []) {
  const opts = [];
  for (const id of ['university', 'nursing', 'vocational']) {
    if (!tried.includes(id)) opts.push(examOption(state, id, `${SCHOOLS[id].label}を受験する`, `${SCHOOLS[id].years}年制・学費 年${yen(scaleCost(state, SCHOOLS[id].tuition))}`));
  }
  opts.push({ id: 'ronin', label: '来年もう一度受験する', pct: null, note: '1年間受験勉強をして、来年の年末に再挑戦する' });
  opts.push({ id: 'work', label: '進学せずに働く', pct: null, note: '求人を探して働く' });
  return opts;
}

function examOption(state, examId, label, note) {
  const ch = examChance(state, examId);
  return { id: examId, label, pct: ch.pct, factors: ch.factors, note };
}

export function qualExamChance(state) {
  const p = state.player;
  const factors = [{ label: '基本', value: 8 }, { label: `知力（${p.stats.int}）`, value: Math.round(p.stats.int * 0.6) }];
  const prep = Math.min(15, Math.round(p.examPrep));
  if (prep) factors.push({ label: '勉強の蓄積', value: prep });
  if (p.qualBonus && p.age <= p.qualBonus.untilAge) factors.push({ label: '資格スクール', value: p.qualBonus.value });
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(3, Math.min(95, raw))), factors };
}
