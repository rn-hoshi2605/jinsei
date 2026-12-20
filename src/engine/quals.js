// 資格の判定（UAT3 019）。マスタと数値は data/qualifications.js。
import { QUALS, QUAL_BY_ID, QUAL_CATEGORIES, QUAL_DIFFICULTY, QUAL_RULES } from '../data/qualifications.js';
import { EDU_LEVELS, jobById } from '../data/jobs.js';
import { SCHOOLS } from '../data/education.js';
import { clampPct, rollSuccess } from './rng.js';
import { addTimeline, eduRank, scaleCost } from './state.js';
import { applyExtra } from './finance.js';
import { yen } from './util.js';

export const qualDef = (id) => QUAL_BY_ID[id] || null;
export const qualLabel = (id) => QUAL_BY_ID[id]?.label || id;
export const hasQual = (p, id) => (p.quals || []).includes(id);
export const qualStudy = (p, id) => Math.round(p.qualStudy?.[id] || 0);
export const bestScore = (p, id) => p.scores?.[id]?.best ?? null;

/** 修了した教育課程（年表の卒業記録と、修了した学部・学科） */
function finishedCourses(state) {
  const p = state.player;
  return (p.eduHistory || []).concat(
    state.timeline.filter((t) => t.type === 'school_grad' && t.schoolId && !(p.eduHistory || []).some((h) => h.schoolId === t.schoolId)).map((t) => ({ schoolId: t.schoolId })),
  );
}

function courseDone(state, course) {
  return finishedCourses(state).some((h) => (!course.school || h.schoolId === course.school) && (!course.major || h.major === course.major));
}

function reqReasons(state, req) {
  const p = state.player;
  const r = [];
  if (req.edu && eduRank(p.edu) < eduRank(req.edu)) r.push(`${EDU_LEVELS[req.edu].label}以上が必要`);
  if (req.quals) for (const id of req.quals) if (!hasQual(p, id)) r.push(`${qualLabel(id)}が必要`);
  if (req.course && !courseDone(state, req.course)) {
    r.push(req.course.major ? `${req.course.major}の卒業が必要` : `${SCHOOLS[req.course.school]?.label || '課程'}の修了が必要`);
  }
  if (req.anyOf && !req.anyOf.some((alt) => reqReasons(state, alt).length === 0)) {
    r.push(req.anyOf.map((alt) => (alt.edu ? `${EDU_LEVELS[alt.edu].label}` : alt.quals ? alt.quals.map(qualLabel).join('・') : '')).join('または') + 'が必要');
  }
  return r;
}

/** 受験・学習できるか（理由つき） */
export function qualEligibility(state, q) {
  const p = state.player;
  const reasons = [];
  if (q.type === 'pass' && hasQual(p, q.id)) reasons.push('取得済み');
  if (q.courseOnly) reasons.push(`${SCHOOLS[q.req.course?.school]?.label || '養成課程'}の修了で取得する`);
  if (p.age < q.minAge) reasons.push(`${q.minAge}歳から受験できる`);
  if (!q.courseOnly) reasons.push(...reqReasons(state, q.req));
  return { ok: reasons.length === 0, reasons };
}

function relatedMajor(state, q) {
  if (!q.majors.length) return false;
  const p = state.player;
  return (p.eduHistory || []).some((h) => q.majors.includes(h.major)) || (p.school && q.majors.includes(p.school.major));
}

function relatedJobExp(state, q) {
  const p = state.player;
  const jobs = [p.job, ...(p.jobHistory || [])].filter(Boolean);
  return jobs.some((j) => qualAppliesTo(q, j.title, jobById(j.jobId)?.category));
}

/** 合格確率（％）と内訳。opts.course: 教育課程の修了で受ける国家試験（課程で学んだ分を加点） */
export function qualChance(state, q, opts = {}) {
  const p = state.player;
  const d = QUAL_DIFFICULTY[q.diff];
  const statV = p.stats[q.stat] ?? 50;
  const factors = [{ label: `難易度 ${d.stars}`, value: d.base }];
  factors.push({ label: `${q.stat === 'sport' ? '運動能力' : '知力'}（${statV}）`, value: Math.round(statV * d.intW) });
  const study = Math.min(d.studyCap, qualStudy(p, q.id));
  if (study) factors.push({ label: '学習の蓄積', value: study });
  if (opts.course || (q.viaCourse && q.req.course && courseDone(state, q.req.course))) factors.push({ label: '課程での学習', value: QUAL_RULES.courseBonus });
  if (relatedMajor(state, q)) factors.push({ label: '関連する学部', value: QUAL_RULES.majorBonus });
  if (relatedJobExp(state, q)) factors.push({ label: '関連する仕事の経験', value: QUAL_RULES.jobBonus });
  const rel = q.related.filter((id) => hasQual(p, id)).length;
  if (rel) factors.push({ label: '関連する資格', value: Math.min(QUAL_RULES.relatedMax, rel * QUAL_RULES.relatedBonus) });
  // v1.0 の「資格スクール」の効果（旧データ）
  if (p.qualBonus && p.age <= p.qualBonus.untilAge) factors.push({ label: '資格スクール（旧）', value: p.qualBonus.value });
  if (q.adj) factors.push({ label: '試験の特徴', value: q.adj });
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(2, Math.min(d.max, raw))), factors };
}

/** スコア制の試験の期待スコア（表示用。実際はばらつきがある） */
export function expectedScore(state, q) {
  const sc = q.score;
  const p = state.player;
  const raw = sc.mean + (p.stats.int ?? 50) * sc.intW + Math.min(QUAL_DIFFICULTY[q.diff].studyCap, qualStudy(p, q.id)) * sc.studyW;
  return roundScore(sc, raw);
}

function roundScore(sc, v) {
  const r = Math.round(v / sc.step) * sc.step;
  return Math.max(sc.min, Math.min(sc.max, Number(r.toFixed(1))));
}

export const scoreText = (q, v) => (v === null || v === undefined ? '未受験' : `${v}${q.score.unit}`);

/** 職業名・職業分類に関係する資格か */
export function qualAppliesTo(q, title, category) {
  return q.jobs.titles.includes(title) || q.required.includes(title) || (!!category && q.jobs.cats.includes(category));
}

/** その職業に就くのに必要な資格のID */
export function requiredQualsFor(title) {
  return QUALS.filter((q) => q.required.includes(title)).map((q) => q.id);
}

/** 資格の効き具合（合否は1、スコア制は合格ライン以上で0.6〜1） */
function strength(p, q) {
  if (q.type === 'score') {
    const best = bestScore(p, q.id);
    if (best === null || best < q.score.pass) return 0;
    return Math.min(1, 0.6 + 0.4 * (best - q.score.pass) / (q.score.max - q.score.pass) * 2);
  }
  return hasQual(p, q.id) ? 1 : 0;
}

/** 関連する保有資格による内定確率の加点（関係のない職業には加点しない。合計に上限あり） */
export function qualOfferFactors(state, job) {
  const p = state.player;
  const out = [];
  for (const q of QUALS) {
    const st = strength(p, q);
    if (!st || !qualAppliesTo(q, job.title, job.category)) continue;
    out.push({ label: q.type === 'score' ? `${q.label}（${scoreText(q, bestScore(p, q.id))}）` : q.label, value: Math.round(q.offerBonus * st) });
  }
  out.sort((a, b) => b.value - a.value);
  let total = 0;
  return out.map((f) => {
    const v = Math.max(0, Math.min(f.value, QUAL_RULES.maxOfferBonus - total));
    total += v;
    return { ...f, value: v };
  }).filter((f) => f.value > 0);
}

/** 関連する保有資格による年収の割増（最も大きいもの1つ。上限あり） */
export function qualSalaryBonus(state, job) {
  const p = state.player;
  let best = 0;
  for (const q of QUALS) {
    const st = strength(p, q);
    if (st && qualAppliesTo(q, job.title, job.category)) best = Math.max(best, q.salaryBonus * st);
  }
  return Math.min(QUAL_RULES.maxSalaryBonus, best);
}

/** 資格の画面の1件分 */
export function qualView(state, q) {
  const p = state.player;
  const el = qualEligibility(state, q);
  const ch = qualChance(state, q);
  const v = {
    id: q.id, label: q.label, cat: q.cat, type: q.type, stars: QUAL_DIFFICULTY[q.diff].stars, diff: q.diff,
    examFee: scaleCost(state, q.examFee), schoolFee: q.noSchool ? null : scaleCost(state, q.schoolFee), selfFee: q.noSchool ? null : scaleCost(state, QUAL_RULES.selfFee),
    study: qualStudy(p, q.id), held: hasQual(p, q.id), heldAge: p.qualAges?.[q.id] ?? null,
    jobs: [...q.required.map((t) => `${t}（必須）`), ...q.jobs.titles.slice(0, 4), ...q.jobs.cats.map((c) => `${c}の仕事`)].slice(0, 6),
    eligible: el.ok, reasons: el.reasons, viaCourse: !!q.viaCourse, examLabel: q.examLabel || `${q.label}の試験`,
  };
  if (q.type === 'score') {
    v.best = bestScore(p, q.id);
    v.last = p.scores?.[q.id]?.last ?? null;
    v.expected = expectedScore(state, q);
    v.scoreText = scoreText(q, v.best);
    v.passLine = q.score.pass;
    v.unit = q.score.unit;
  } else {
    v.pct = el.ok ? ch.pct : null;
    v.factors = ch.factors;
  }
  return v;
}

/** 分類ごとの資格一覧（画面は分類を1つずつ表示する） */
export function qualCategories(state) {
  return QUAL_CATEGORIES.map((c) => ({ ...c, items: QUALS.filter((q) => q.cat === c.id).map((q) => qualView(state, q)) }));
}

/** 学習する（独学・スクール）。費用を払い、学習の蓄積を増やす */
export function studyQual(state, q, mode, rng) {
  const p = state.player;
  const fee = mode === 'school' ? scaleCost(state, q.schoolFee) : scaleCost(state, QUAL_RULES.selfFee);
  applyExtra(state, `${q.label}の${mode === 'school' ? '資格スクール' : '独学の教材'}`, -fee);
  const [a, b] = mode === 'school' ? QUAL_RULES.studySchool : QUAL_RULES.studySelf;
  const gain = rng.int(a, b) + Math.max(0, Math.round(((p.stats.int ?? 50) - 50) / 10));
  p.qualStudy = { ...(p.qualStudy || {}), [q.id]: qualStudy(p, q.id) + gain };
  return { fee, gain };
}

/** 資格を取得したことにする（重複しない） */
function grant(state, q, text) {
  const p = state.player;
  if (hasQual(p, q.id)) return false;
  p.quals = [...p.quals, q.id];
  p.qualAges = { ...(p.qualAges || {}), [q.id]: p.age };
  addTimeline(state, 'qual', text || `${q.label}を取得した。`, { qualId: q.id });
  return true;
}

/**
 * 受験する。受験料を1回だけ払う。合否は rng で1回だけ抽選する。
 * 戻り値 { pass, pct, roll, score, prev, best, text }
 */
export function takeQualExam(state, q, rng, opts = {}) {
  const p = state.player;
  const fee = opts.free ? 0 : scaleCost(state, q.examFee);
  if (fee) applyExtra(state, q.examLabel || `${q.label}の受験料`, -fee);
  if (q.type === 'score') {
    const sc = q.score;
    const exp = expectedScore(state, q);
    const score = roundScore(sc, exp + (rng.next() + rng.next() + rng.next() - 1.5) * sc.sd * 2);
    const rec = p.scores?.[q.id] || { best: null, last: null, history: [] };
    const prev = rec.best;
    const best = prev === null ? score : Math.max(prev, score);
    p.scores = { ...(p.scores || {}), [q.id]: { best, last: score, history: [...rec.history, { age: p.age, score }].slice(-10) } };
    const diff = prev === null ? '' : `（自己ベスト${scoreText(q, prev)}から${score > prev ? `${Number((score - prev).toFixed(1))}${sc.unit}アップ` : score < prev ? '下がった' : '変わらず'}）`;
    addTimeline(state, 'qual_score', `${q.label}を受験し、${scoreText(q, score)}だった${diff}。`, { qualId: q.id, score });
    if (best >= sc.pass && !hasQual(p, q.id)) {
      p.quals = [...p.quals, q.id];
      p.qualAges = { ...(p.qualAges || {}), [q.id]: p.age };
    }
    p.qualStudy = { ...(p.qualStudy || {}), [q.id]: Math.round(qualStudy(p, q.id) * 0.8) };
    return { score, prev, best, fee, success: null, text: `${q.label}のスコアは${scoreText(q, score)}${diff}。自己ベストは${scoreText(q, best)}。` };
  }
  const ch = qualChance(state, q, opts);
  const { roll, success: pass } = rollSuccess(ch.pct, rng);
  if (pass) {
    grant(state, q, opts.course ? `${q.examLabel || q.label}に合格し、${q.label}を取得した。` : null);
    const s = { ...(p.qualStudy || {}) };
    delete s[q.id];
    p.qualStudy = s;
  } else {
    addTimeline(state, 'qual_fail', `${q.examLabel || `${q.label}の試験`}を受けたが、不合格だった。`, { qualId: q.id });
  }
  return { pass, success: pass, pct: ch.pct, roll, fee, factors: ch.factors, text: pass ? `${q.examLabel || '試験'}に合格し、${q.label}を取得した。` : `${q.examLabel || q.label}は不合格だった。学習を続ければ合格の可能性が上がる。` };
}

/** 教育課程の修了だけで取得する資格（介護資格など） */
export function grantByCourse(state, q) {
  return grant(state, q, `${q.label}を取得した。`);
}

/** 年末：学習の蓄積は少しずつ減る */
export function decayQualStudy(state) {
  const p = state.player;
  if (!p.qualStudy) return;
  const out = {};
  for (const [k, v] of Object.entries(p.qualStudy)) {
    const n = Math.floor(v * QUAL_RULES.studyDecay);
    if (n > 0) out[k] = n;
  }
  p.qualStudy = out;
}

/** 保有資格の一覧（取得年齢・スコアつき） */
export function heldQuals(state) {
  const p = state.player;
  const list = p.quals.map((id) => {
    const q = qualDef(id);
    return { id, label: q?.label || id, age: p.qualAges?.[id] ?? null, score: q?.type === 'score' ? scoreText(q, bestScore(p, id)) : null };
  });
  // スコアが合格ライン未満のスコア制試験も、受験記録として表示する
  for (const [id, rec] of Object.entries(p.scores || {})) {
    if (list.some((x) => x.id === id)) continue;
    const q = qualDef(id);
    list.push({ id, label: q?.label || id, age: null, score: scoreText(q, rec.best), below: true });
  }
  return list;
}

export function feeText(v) {
  return `受験料 ${yen(v.examFee)}${v.schoolFee !== null ? `・スクール ${yen(v.schoolFee)}` : ''}`;
}
