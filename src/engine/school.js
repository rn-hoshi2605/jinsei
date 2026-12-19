// 学校・受験・資格
import { SCHOOLS, EXAMS, ADULT_COURSES } from '../data/education.js';
import { PERSONALITY_BONUS } from '../data/world.js';
import { QUALIFICATIONS } from '../data/jobs.js';
import { clampPct } from './rng.js';
import { addTimeline, eduRank, scaleCost } from './state.js';
import { yen } from './util.js';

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

export function enrollSchool(state, schoolId, verb = '入学した') {
  const p = state.player;
  p.school = { id: schoolId, yearsDone: 0, startAge: p.age };
  p.examPrep = 0;
  p.flags.ronin = false;
  addTimeline(state, 'school_enter', `${SCHOOLS[schoolId].label}に${verb}。`, { schoolId });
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
  addTimeline(state, 'school_grad', text, { schoolId: p.school.id });
  const id = p.school.id;
  p.school = null;
  return { id, text };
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
