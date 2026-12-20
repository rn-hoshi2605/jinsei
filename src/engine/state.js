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
  return p ? p.status : 'none'; // 'dating' | 'engaged' | 'married' | 'none'
}

/** 今も関わりのある人（知人・友人・親友・交際・婚約・結婚） */
export const ACTIVE_STATUSES = ['acquaintance', 'friend', 'close', 'dating', 'engaged', 'married'];
/** 交際相手になりうる段階（知人・友人・親友） */
export const SINGLE_STATUSES = ['acquaintance', 'friend', 'close'];
export const PARTNER_STATUSES = ['dating', 'engaged', 'married'];

export function activePeople(state) {
  return state.people.filter((p) => p.alive !== false && ACTIVE_STATUSES.includes(p.status));
}

/** 生活段階（年齢と状態で判定） */
export function stage(state) {
  const p = state.player;
  if (state.phase === 'ended') return 'ended';
  if (p.age <= 2) return 'infant';
  if (p.age <= 5) return 'child';
  if (p.school) return 'student';
  if (p.job) return 'worker';
  if (p.retired) return 'retired';
  if (p.flags?.ronin) return 'ronin';
  return p.age < 15 ? 'child' : 'unemployed';
}

export const STAGE_LABELS = {
  infant: '乳幼児', child: '子ども', student: '学生', worker: '就業中', unemployed: '無職', retired: '引退', ronin: '浪人生', ended: '人生の終わり',
};

/** 学校と学年（例：大学2年生、高校（通信制）1年生） */
export function schoolLabel(school) {
  if (!school) return null;
  const def = SCHOOLS[school.id];
  if (!def) return null;
  return `${def.label}${school.note ? `（${school.note}）` : ''}${school.yearsDone + 1}年生`;
}

/** 卒業後の進路を選んでいる最中か（卒業の通知と進路の選択） */
const PATH_PENDING = ['exam_high', 'after_high', 'after_grad', 'univ_exam'];

/** 最後に卒業した学校のID（年表から） */
export function lastGraduated(state) {
  const t = [...state.timeline].reverse().find((x) => x.type === 'school_grad' && x.schoolId);
  return t ? t.schoolId : null;
}

/**
 * 所属と就業を分けた表示。年齢ではなく、入学・卒業・浪人などの記録から判定する。
 * { school: '大学2年生' | null, major, work: 職業 | 'アルバイト（…）' | null, status: 浪人生・求職中など }
 */
export function affiliation(state) {
  const p = state.player;
  const out = { school: null, major: null, work: null, status: null };
  if (p.school) {
    out.school = schoolLabel(p.school);
    out.major = p.school.major || null;
  }
  if (p.job) out.work = jobTitle(p.job);
  if (out.school || out.work) return out;
  if (p.flags?.ronin) out.status = '浪人生';
  else if (state.pending && PATH_PENDING.includes(state.pending.type) && lastGraduated(state)) {
    out.status = `${SCHOOLS[lastGraduated(state)]?.label || '学校'}を卒業（進路を選択中）`;
  } else if (p.retired) out.status = '引退・年金生活';
  else if (p.age < 3) out.status = '乳幼児';
  else if (p.age < 6) out.status = '幼稚園・保育園';
  else if (p.age < 15) out.status = '子ども';
  else if (p.lifeStatus === '専業主婦・主夫' && partner(state)?.status !== 'married') out.status = '無職';
  else if (p.lifeStatus === '資産生活者' && p.savings <= 0) out.status = '無職';
  else out.status = p.lifeStatus || '無職';
  return out;
}

export function jobTitle(job) {
  if (!job) return null;
  const rank = RANKS[job.rank]?.label;
  return rank ? `${job.title}（${rank}）` : job.title;
}

/** 1行の所属・職業（在学中は学校と学年。アルバイト中の学生は両方） */
export function occupationLabel(state) {
  const a = affiliation(state);
  if (a.school) return a.work ? `${a.school}・${a.work}` : a.school;
  return a.work || a.status;
}

/** 通知（入学・卒業などの節目）。確認するまで表示し、自動進行を止める */
export function addNotice(state, notice) {
  state.notices = [...(state.notices || []), { id: nextId(state, 'n'), ...notice }];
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
    relation: pt ? `${pt.name}と${pt.status === 'married' ? '結婚' : pt.status === 'engaged' ? '婚約' : '交際'}中` : 'パートナーなし',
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
