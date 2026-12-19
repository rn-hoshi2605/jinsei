// 状態の共通ヘルパー
import { REGIONS } from '../data/world.js';
import { SCHOOLS } from '../data/education.js';
import { EDU_LEVELS, QUALIFICATIONS, RANKS } from '../data/jobs.js';
import { STAT_LABELS, yen } from './util.js';

export const SCHEMA_VERSION = 2;

export function region(state) {
  return REGIONS.find((r) => r.id === state.region) || REGIONS[1];
}

/** 所得係数（国 × 地域） */
export function incomeCoef(state) {
  return state.country.coef.income * region(state).income;
}

/** 物価係数（国 × 地域） */
export function costCoef(state) {
  return state.country.coef.cost * region(state).cost;
}

export const scaleIncome = (state, man) => Math.round(man * incomeCoef(state));
export function scaleCost(state, man) {
  if (!man) return 0;
  const v = Math.round(man * costCoef(state));
  return v === 0 ? Math.sign(man) : v;
}

export function nextId(state, prefix) {
  state.seq = (state.seq || 0) + 1;
  return `${prefix}${state.seq}`;
}

export function addTimeline(state, type, text, extra = {}) {
  state.timeline.push({ age: state.player.age, type, text, ...extra });
}

export function eduRank(edu) {
  return EDU_LEVELS[edu]?.rank ?? 0;
}

export function partner(state) {
  if (!state.partnerId) return null;
  return state.people.find((p) => p.id === state.partnerId) || null;
}

export function relationshipStatus(state) {
  const p = partner(state);
  return p ? p.status : 'none'; // 'dating' | 'married' | 'none'
}

export function activePeople(state) {
  return state.people.filter((p) => p.status === 'acquaintance' || p.status === 'dating' || p.status === 'married');
}

/** 生活段階（年齢と状態で判定） */
export function stage(state) {
  const p = state.player;
  if (state.phase === 'ended') return 'ended';
  if (p.age <= 3) return 'infant';
  if (p.age <= 5) return 'child';
  if (p.school) return 'student';
  if (p.job) return 'worker';
  if (p.retired) return 'retired';
  return p.age < 15 ? 'child' : 'unemployed';
}

export const STAGE_LABELS = {
  infant: '乳幼児', child: '子ども', student: '学生', worker: '就業中', unemployed: '無職', retired: '引退', ended: '人生の終わり',
};

export function schoolLabel(school) {
  if (!school) return null;
  const def = SCHOOLS[school.id];
  return `${def.label} ${school.yearsDone + 1}年目`;
}

export function jobTitle(job) {
  if (!job) return null;
  const rank = RANKS[job.rank]?.label;
  return rank ? `${job.title}（${rank}）` : job.title;
}

export function occupationLabel(state) {
  const p = state.player;
  if (p.school) return schoolLabel(p.school);
  if (p.job) return jobTitle(p.job);
  if (p.retired) return '引退・年金生活者';
  if (p.age < 6) return p.age < 3 ? '家庭で育つ' : '保育・幼児期';
  if(p.lifeStatus==='専業主婦・主夫'&&partner(state)?.status!=='married')return '無職';
  if(p.lifeStatus==='資産生活者'&&p.savings<=0)return '無職';
  return p.lifeStatus||'無職';
}

export function qualLabels(p) {
  return p.quals.map((q) => QUALIFICATIONS[q]?.label || q);
}

/** 結果画面の「変化」「維持」に使うスナップショット */
export function snapshot(state) {
  const p = state.player;
  const pt = partner(state);
  return {
    int: p.stats.int,
    soc: p.stats.soc, sport:p.stats.sport, art:p.stats.art,
    health: p.stats.health,
    happy: p.stats.happy,
    savings: p.savings,
    occupation: occupationLabel(state),
    salary: p.job ? p.job.salary : 0,
    relation: pt ? `${pt.name}と${pt.status === 'married' ? '結婚' : '交際'}中` : 'パートナーなし',
    quals: qualLabels(p).join('、') || 'なし',
  };
}

export function diffSnapshots(before, after) {
  const changed = [];
  const kept = [];
  for (const k of ['int', 'soc', 'art', 'sport', 'health', 'happy']) {
    const d = after[k] - before[k];
    if (d !== 0) changed.push({ label: STAT_LABELS[k], text: `${before[k]} → ${after[k]}`, delta: d });
  }
  const d = after.savings - before.savings;
  if (d !== 0) changed.push({ label: '貯金', text: `${yen(before.savings)} → ${yen(after.savings)}`, delta: d });
  const pairs = [
    ['occupation', '学校・職業'],
    ['salary', '年収'],
    ['relation', '関係'],
    ['quals', '資格'],
  ];
  for (const [k, label] of pairs) {
    const fmt = (v) => (k === 'salary' ? (v ? yen(v) : 'なし') : v);
    if (before[k] !== after[k]) changed.push({ label, text: `${fmt(before[k])} → ${fmt(after[k])}` });
    else kept.push({ label, text: fmt(after[k]) });
  }
  return { changed, kept };
}

export function statsSummary(p) {
  return Object.entries(STAT_LABELS).map(([k, label]) => ({ key: k, label, value: p.stats[k] }));
}
