import { CONTRACT_RATE, AUTO_JOB_RULES } from '../data/jobCategories.js';
// G04 就職・転職、昇進
import { JOBS, RANKS, EDU_LEVELS, QUALIFICATIONS, jobById } from '../data/jobs.js';
import { SCHOOLS } from '../data/education.js';
import { clampPct } from './rng.js';
import { qualOfferFactors, qualSalaryBonus } from './quals.js';
import { facultyBonus, schoolYears } from './school.js';
import { eduRank, incomeCoef, addTimeline, jobTitle, nextId } from './state.js';
import { STAT_LABELS, yen } from './util.js';

export const LISTING_COUNT = [3, 3];

export function jobEligibility(state, job) {
  const p = state.player;
  const r = job.req;
  const reasons = [];
  if (r.minAge && p.age < r.minAge) reasons.push(`${r.minAge}歳以上が対象`);
  if (r.maxAge && p.age > r.maxAge) reasons.push(`${r.maxAge}歳以下が対象`);
  if (r.qual && !p.quals.includes(r.qual)) reasons.push(`${QUALIFICATIONS[r.qual].label}が必要`);
  for (const q of r.quals || []) if (!p.quals.includes(q)) reasons.push(`${QUALIFICATIONS[q].label}が必要`);
  if (r.edu && eduRank(p.edu) < eduRank(r.edu)) {
    if (!(r.alt && p.workYears >= r.alt.years)) {
      reasons.push(r.alt ? `${EDU_LEVELS[r.edu].label}以上、または職歴${r.alt.years}年以上が必要` : `${EDU_LEVELS[r.edu].label}以上が必要`);
    }
  }
  if (r.minInt && p.stats.int < r.minInt) reasons.push(`知力${r.minInt}以上が必要`);
  return { ok: reasons.length === 0, reasons };
}

function hasFieldExperience(state, field) {
  const p = state.player;
  if (p.job && jobById(p.job.jobId)?.field === field) return true;
  return p.jobHistory.some((h) => jobById(h.jobId)?.field === field);
}

/** 内定確率（整数％）と内訳。状態だけから決まる（表示値＝抽選値）。 */
export function offerChance(state, job) {
  const p = state.player;
  const factors = [{ label: '求人の倍率', value: job.base }];
  const statVal = p.stats[job.stat];
  const statAdj = Math.round((statVal - 50) * 0.4);
  if (statAdj) factors.push({ label: `${STAT_LABELS[job.stat]}（${statVal}）`, value: statAdj });
  const exp = Math.min(10, p.workYears);
  if (exp) factors.push({ label: `職歴${p.workYears}年`, value: exp });
  if (hasFieldExperience(state, job.field)) factors.push({ label: '同じ分野の経験', value: 12 });
  if (p.age > 45) factors.push({ label: `年齢（${p.age}歳）`, value: -Math.round((p.age - 45) * 1.5) });
  if (eduRank(p.edu) >= 4 && job.base < 60) factors.push({ label: '大学卒業', value: 5 });
  factors.push(...qualOfferFactors(state, job));
  factors.push(...facultyBonus(state, job));
  const raw = factors.reduce((s, f) => s + f.value, 0);
  const pct = clampPct(Math.max(3, Math.min(95, raw)));
  return { pct, factors };
}

function offerSalary(state, job, rng) {
  const p = state.player;
  const expBonus = 1 + Math.min(15, p.workYears) * 0.01;
  const qualBonus = 1 + qualSalaryBonus(state, job);
  return Math.max(1, Math.round(job.salary * incomeCoef(state) * expBonus * qualBonus * (0.92 + rng.next() * 0.2)));
}

/** 求人を2〜3件生成（同じ年の間は同じ求人を表示する） */
export function generateListings(state, rng) {
  const p = state.player;
  const pool = JOBS.filter((j) => !(p.job && p.job.jobId === j.id) && (!j.req.maxAge || p.age <= j.req.maxAge + 5));
  const count = rng.int(LISTING_COUNT[0], LISTING_COUNT[1]);
  const weighted = pool.map((j) => ({ j, w: jobEligibility(state, j).ok ? 3 : 1 }));
  const picked = [];
  while (picked.length < count && weighted.length) {
    const it = rng.weighted(weighted, (x) => x.w);
    picked.push(it.j);
    weighted.splice(weighted.indexOf(it), 1);
  }
  // 必ず1件は応募できる求人を含める（不採用で進路がなくならないように）
  if (!picked.some((j) => jobEligibility(state, j).ok)) {
    const eligible = pool.filter((j) => jobEligibility(state, j).ok && !picked.includes(j));
    if (eligible.length) picked[picked.length - 1] = rng.pick(eligible);
  }
  return {
    age: p.age,
    items: picked.map((j) => ({ id: nextId(state, 'job'), jobId: j.id, contract: rng.chance(CONTRACT_RATE) ? '契約社員' : '正社員', title: j.title, salary: offerSalary(state, j, rng), applied: false })),
  };
}

export function listingView(state, listing) {
  const job = jobById(listing.jobId);
  const el = jobEligibility(state, job);
  const ch = offerChance(state, job);
  return { ...listing, eligible: el.ok, reasons: el.reasons, pct: el.ok ? ch.pct : null, factors: ch.factors };
}

/**
 * 自動の就職活動の対象か（UAT3 023）。成人・学校に所属していない・仕事をしていない・働く意思がある・引退していない。
 * 浪人生・休職中（仕事がある）・引退・専業主婦（主夫）・資産生活者・自分で働かないと決めた人は対象外。
 * その年に自分で応募した・退職した年も対象外（プレイヤーの選択を優先する）。
 */
export function autoJobEligible(state) {
  const p = state.player;
  const R = AUTO_JOB_RULES;
  if (p.age < R.minAge || p.age > R.maxAge) return false;
  if (p.school || p.job || p.retired || p.flags?.ronin) return false;
  if (!R.willingStatuses.includes(p.lifeStatus ?? null)) return false;
  if (state.year?.listings?.items?.some((l) => l.applied)) return false;
  if (state.timeline.some((t) => t.age === p.age && (t.type === 'quit' || t.type === 'retire'))) return false;
  return true;
}

/**
 * 自動の就職活動：通常どおり求人を作り、応募できる求人のうち内定確率がいちばん高いものに応募する。
 * 戻り値 { listing, view } か、応募できる求人がなければ null。採用の判定は呼び出し側（通常の内定確率）。
 */
export function autoJobSearch(state, rng) {
  const listings = generateListings(state, rng);
  const views = listings.items.map((l) => listingView(state, l)).filter((v) => v.eligible);
  if (!views.length) return null;
  const best = views.reduce((a, b) => (b.pct > a.pct ? b : a));
  const listing = listings.items.find((l) => l.id === best.id);
  return { listing, view: best };
}

/** 内定を承諾する。承諾したときだけ勤務先・収入・職歴を更新する。 */
export function acceptOffer(state, listing) {
  const p = state.player;
  const notes = [];
  if (p.job) {
    endCurrentJob(state, '転職');
    notes.push('前の勤務先を退職した。');
  }
  if (p.school && listing.jobId!=='part_time') {
    const def = SCHOOLS[p.school.id];
    if (p.school.yearsDone + 1 >= schoolYears(p.school)) {
      p.school.graduateThenWork = true;
      notes.push(`${def.label}は年末に卒業する予定。`);
    } else {
      addTimeline(state, 'school_quit', `就職のため${def.label}を中退した。`);
      p.school = null;
      notes.push(`${def.label}を中退した。`);
    }
  }
  if (p.retired) {
    p.retired = false;
    addTimeline(state, 'reemploy', `${p.age}歳で再就職した。`);
  }
  p.flags.ronin = false;
  p.lifeStatus=null;
  p.job = { contract:listing.contract||'正社員', jobId: listing.jobId, title: listing.title, baseSalary: listing.salary, salary: listing.salary, rank: 0, startAge: p.age, yearsInJob: 0 };
  p.performance = 0;
  addTimeline(state, 'job_start', `${listing.title}として働き始めた（年収${yen(listing.salary)}）。`, { jobId: listing.jobId, salary: listing.salary });
  return notes;
}

export function endCurrentJob(state, reason) {
  const p = state.player;
  if (!p.job) return;
  p.jobHistory.push({ jobId: p.job.jobId, title: jobTitle(p.job), salary: p.job.salary, startAge: p.job.startAge, endAge: p.age, reason });
  p.job = null;
}

export function promotionCheck(state) {
  const job = state.player.job;
  if (!job) return { ok: false, reason: '働いていない' };
  if (job.rank >= RANKS.length - 1) return { ok: false, reason: '最高の役職に就いている' };
  if (job.yearsInJob < 2) return { ok: false, reason: '勤続2年以上で挑戦できる' };
  return { ok: true };
}

export function promotionChance(state) {
  const p = state.player;
  const job = p.job;
  const factors = [{ label: '基本', value: 18 }];
  const perf = Math.round(p.performance * 0.6);
  if (perf) factors.push({ label: '仕事の評価', value: perf });
  factors.push({ label: `勤続${job.yearsInJob}年`, value: Math.min(15, job.yearsInJob * 3) });
  const stat = jobById(job.jobId)?.stat || 'int';
  const adj = Math.round((p.stats[stat] - 50) * 0.3);
  if (adj) factors.push({ label: `${STAT_LABELS[stat]}（${p.stats[stat]}）`, value: adj });
  if (job.rank) factors.push({ label: '役職が上がるほど難しい', value: -job.rank * 8 });
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(3, Math.min(90, raw))), factors };
}

export function applyRank(job, rank) {
  job.rank = rank;
  job.salary = Math.round(job.baseSalary * RANKS[rank].mult);
}
