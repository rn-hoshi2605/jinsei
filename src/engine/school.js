// 学校・受験・大学の区分と学費の負担（UAT3 015）・国家試験
import { SCHOOLS, EXAMS, ADULT_COURSES, UNIV_TIERS, UNIV_RULES, schoolKind, isUniversity } from '../data/education.js';
import { PERSONALITY_BONUS } from '../data/world.js';
import { QUAL_BY_ID } from '../data/qualifications.js';
import { clampPct } from './rng.js';
import { addTimeline, addNotice, eduRank, scaleCost } from './state.js';
import { yen } from './util.js';
import { parentCapacity, planShares } from './finance.js';
import { takeQualExam, grantByCourse, bestScore, hasQual } from './quals.js';
import {
  FACULTIES, FACULTY_JOBS, FACULTY_JOB_BONUS, MAJORS_BY_SCHOOL, GRAD_EDU_LABEL, SCHOOL_LIFE_WORD, SCHOOL_LIFE,
} from '../data/schoolLife.js';

export { schoolKind, isUniversity };

/** 在学中の学校の修業年数（6年制の学部は学部の年数） */
export function schoolYears(sc) {
  if (!sc) return 0;
  return sc.years || SCHOOLS[sc.id]?.years || 0;
}

export const facultyById = (id) => FACULTIES.find((f) => f.id === id) || null;
export const facultyByLabel = (label) => FACULTIES.find((f) => f.label === label) || null;

/** 学校で選べる学部・学科 */
export function majorsFor(schoolId) {
  const def = SCHOOLS[schoolId];
  if (def?.faculties) return def.faculties.map(facultyById).filter(Boolean);
  return MAJORS_BY_SCHOOL[schoolKind(schoolId)] || null;
}

/** 学部の修業年数 */
export function majorYears(schoolId, majorId) {
  return facultyById(majorId)?.years || SCHOOLS[schoolId].years;
}

/** 語学の資格による加点（大学受験） */
function langBonus(state, examId) {
  const p = state.player;
  const ex = EXAMS[examId];
  let best = 0;
  for (const [id, v] of Object.entries(UNIV_RULES.langQuals)) {
    const q = QUAL_BY_ID[id];
    const ok = q?.type === 'score' ? (bestScore(p, id) ?? -1) >= q.score.pass : hasQual(p, id);
    if (ok) best = Math.max(best, v);
  }
  if (!best) return 0;
  return ex.lang ? Math.round((ex.lang * best) / 10) : Math.min(UNIV_RULES.langMaxDomestic, best);
}

/** 受験の成功確率。opts.major: 大学の学部ID。世帯年収は学力に含めない */
export function examChance(state, examId, opts = {}) {
  const p = state.player;
  const ex = EXAMS[examId];
  const factors = [{ label: '基本（学校の難易度）', value: ex.base }];
  factors.push({ label: `知力（${p.stats.int}）`, value: Math.round(p.stats.int * ex.intW) });
  const prep = Math.min(ex.prepMax, Math.round(p.examPrep));
  if (prep) factors.push({ label: '受験勉強・進路相談', value: prep });
  const pb = PERSONALITY_BONUS[p.personality]?.exam;
  if (pb) factors.push({ label: '負けず嫌いな性格', value: pb });
  if (isUniversity(examId) && examId !== 'university') {
    if ((state.policy || 'balance') === 'int') factors.push({ label: '生活方針（勉強中心）', value: UNIV_RULES.policyInt });
    const fa = opts.major && examId !== 'univ_med' ? UNIV_RULES.facultyAdj[opts.major] : 0;
    if (fa) factors.push({ label: `${facultyById(opts.major).label}の難しさ`, value: fa });
    const lb = langBonus(state, examId);
    if (lb) factors.push({ label: '語学の資格', value: lb });
  }
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(2, Math.min(ex.max ?? 97, raw))), factors };
}

/** 学部・学科を選ぶ（得意な能力に合うものが選ばれやすい）。rng がなければ最も得意な能力に合うもの */
export function pickMajor(state, schoolId, rng) {
  const list = majorsFor(schoolId);
  if (!list) return null;
  const st = state.player.stats;
  const w = (m) => 1 + Math.max(0, (st[m.stat] ?? 50) - 40) / 10;
  if (!rng) return [...list].sort((a, b) => w(b) - w(a))[0].label;
  return rng.weighted(list, w).label;
}

/**
 * 入学する。年末に入学した場合は翌年から通う（入学年齢は翌年の年齢）。
 * opts.note: 「通信制」など / opts.notice: 入学の通知を出す / opts.major: 学部の名前 / opts.plan: 学費の負担方法
 */
export function enrollSchool(state, schoolId, verb = '入学した', opts = {}) {
  const p = state.player;
  const startAge = state.phase === 'yearEnd' ? p.age + 1 : p.age;
  const major = opts.major || pickMajor(state, schoolId, opts.rng);
  const fac = facultyByLabel(major);
  const years = isUniversity(schoolId) && fac?.years ? fac.years : null;
  p.school = {
    id: schoolId, yearsDone: 0, startAge, ...(major ? { major } : {}), ...(opts.note ? { note: opts.note } : {}),
    ...(years && years !== SCHOOLS[schoolId].years ? { years } : {}), ...(opts.plan ? { plan: opts.plan } : {}),
  };
  p.examPrep = 0;
  p.flags.ronin = false;
  const name = `${SCHOOLS[schoolId].label}${opts.note ? `（${opts.note}）` : ''}${major ? `の${major}` : ''}`;
  addTimeline(state, 'school_enter', `${name}に${verb}。${opts.plan ? `学費は${PLAN_LABELS[opts.plan.id]}。` : ''}`, { schoolId });
  if (opts.notice) addNotice(state, { kind: 'enter', ...enrollInfo(state) });
}

/** 学費の負担方法の名前 */
export const PLAN_LABELS = {
  parent: '親が全額負担', half: '親と本人で折半', self: '本人が全額負担', loan: '貸与型奨学金を利用', scholar: '特待生（学費免除）',
};

/** 入学の案内（合格の結果画面・入学の通知で使う） */
export function enrollInfo(state, { passed = false } = {}) {
  const sc = state.player.school;
  const def = SCHOOLS[sc.id];
  const word = SCHOOL_LIFE_WORD[schoolKind(sc.id)] || '学校生活';
  const fee = scaleCost(state, def.tuition);
  const years = schoolYears(sc);
  const lines = [`新しい${word}が始まります。`, `入学年齢：${sc.startAge}歳`];
  if (sc.major) lines.push(`${isUniversity(sc.id) ? '学部' : '学科'}：${sc.major}`);
  lines.push(`修業年数：${years}年間`);
  if (fee && sc.plan) {
    const sh = planShares(state, fee, sc.plan);
    lines.push(`年間学費：${yen(fee)}（${PLAN_LABELS[sc.plan.id]}）`);
    lines.push(`　親の負担 ${yen(sh.parent)}／本人の負担 ${yen(sh.own)}${sh.loan ? `（うち奨学金で借りる ${yen(sh.loan)}）` : ''}${sh.exempt ? '／免除' : ''}`);
    lines.push(`卒業までの学費の合計：${yen(fee * years)}（本人の負担 約${yen(sh.own * years)}）`);
  } else if (fee) lines.push(`年間学費：${yen(fee)}（家庭の支援がない分は本人負担）`);
  lines.push(`卒業予定：${sc.startAge + years}歳`);
  return {
    title: passed ? `${def.label}に合格しました！` : `${def.label}${sc.note ? `（${sc.note}）` : ''}に入学しました！`,
    lines, button: `${word}を始める`,
  };
}

/** 卒業の案内。gradAge は卒業時の年齢。g は graduate() の戻り値（国家試験の結果を添える） */
export function graduationInfo(state, schoolId, startAge, extra = [], g = null) {
  const def = SCHOOLS[schoolId];
  const p = state.player;
  const gradAge = state.phase === 'yearEnd' ? p.age + 1 : p.age;
  const years = g?.years || def.years;
  const key = schoolKind(schoolId);
  return {
    title: `${def.label}を卒業しました！`,
    lines: [`${years}年間の${SCHOOL_LIFE_WORD[key] || '学校生活'}を終えました。`, `卒業時の年齢：${gradAge}歳`, `取得した学歴：${GRAD_EDU_LABEL[key] || def.label}`, ...(g?.lines || []), ...extra],
  };
}

/** 大学を受験する画面へ進む選択肢（まだ受けていない区分があるとき） */
function univNavOption(state, tried) {
  if (UNIV_TIERS.every((t) => tried.includes(t))) return null;
  return { id: 'university', label: '大学を受験する', pct: null, nav: true, note: '区分（国公立・私立・医学部・海外など）と学部・学費の負担方法を選んで受験する' };
}

/** 大学・専門学校などを卒業したあとの進路（年末の必須選択）。学歴が上がるか、新しい資格が取れる課程だけを出す */
export function afterGradOptions(state, tried = [], gradId = null) {
  const p = state.player;
  const opts = [{ id: 'job_hunt', label: '就職活動をする', pct: null, note: '求職中になる。「求人を見る」から応募できる' }];
  if (eduRank(p.edu) < eduRank('bachelor')) {
    const u = univNavOption(state, tried);
    if (u) opts.push({ ...u, label: '進学する：大学を受験する' });
  }
  for (const o of adultCourseOptions(state)) {
    if (isUniversity(o.id) || o.disabled || o.id === gradId || tried.includes(o.id)) continue;
    const def = SCHOOLS[o.id];
    const raises = def.grantsEdu && eduRank(def.grantsEdu) > eduRank(p.edu);
    const qual = (o.id === 'nursing' && !hasQual(p, 'nurse')) || (def.grantsQual && !hasQual(p, def.grantsQual));
    if (!raises && !qual) continue;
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
  const key = schoolKind(sc.id);
  const c = SCHOOL_LIFE.filter((e) => (e.schools.includes(sc.id) || e.schools.includes(key)) && (!e.grades || e.grades.includes(grade)) && !seen.includes(e.id));
  return c.length ? rng.pick(c) : null;
}

/** 卒業の年末に自動で受ける国家試験（看護学校 → 看護師、医学部 → 医師、歯学部 → 歯科医師、薬学部 → 薬剤師。学部は FACULTIES の exam） */
function courseExams(schoolId, major) {
  const out = [];
  if (schoolId === 'nursing') out.push('nurse');
  const fac = facultyByLabel(major);
  if (isUniversity(schoolId) && fac?.exam) out.push(fac.exam);
  return out;
}

export function graduate(state, rng) {
  const p = state.player;
  const sc = p.school;
  const def = SCHOOLS[sc.id];
  const years = schoolYears(sc);
  if (def.grantsEdu && eduRank(def.grantsEdu) > eduRank(p.edu)) p.edu = def.grantsEdu;
  p.eduHistory = [...(p.eduHistory || []), { schoolId: sc.id, major: sc.major || null, startAge: sc.startAge, endAge: p.age + 1, plan: sc.plan?.id || null }];
  let text = `${def.label}を卒業した。`;
  addTimeline(state, 'school_grad', sc.major ? text.replace(`${def.label}を`, `${def.label}（${sc.major}）を`) : text, { schoolId: sc.id });
  const lines = [];
  if (def.grantsQual && !hasQual(p, def.grantsQual)) {
    grantByCourse(state, QUAL_BY_ID[def.grantsQual]);
    text += `${QUAL_BY_ID[def.grantsQual].label}を取得した。`;
    lines.push(`取得した資格：${QUAL_BY_ID[def.grantsQual].label}`);
  }
  for (const qid of courseExams(sc.id, sc.major)) {
    const q = QUAL_BY_ID[qid];
    if (hasQual(p, qid) || !rng) continue;
    const r = takeQualExam(state, q, rng);
    text += r.pass ? `${q.examLabel}に合格した。` : `${q.examLabel}は不合格だった。`;
    lines.push(r.pass ? `${q.examLabel}：合格（${q.label}を取得）` : `${q.examLabel}：不合格（「資格に挑戦する」から受け直せる）`);
  }
  // 貸与型奨学金：卒業の翌年から返還する
  if (sc.plan && (sc.plan.id === 'loan' || p.loan?.balance > 0)) {
    lines.push('貸与型奨学金：卒業の翌年から毎年返す（残高と返還額は家計の画面で確認できる）');
  }
  const id = sc.id;
  const startAge = sc.startAge;
  p.school = null;
  return { id, text, startAge, years, lines };
}

/** 学費の負担方法の選択肢（受験の画面で選ぶ）。fee は物価係数を掛けた年間学費 */
export function planOptions(state, fee, years) {
  const cap = parentCapacity(state);
  const p = state.player;
  const sch = scholarChance(state);
  const mk = (id, extra = {}) => {
    const plan = { id };
    const sh = planShares(state, fee, plan);
    return { id, label: PLAN_LABELS[id], own: sh.own, parent: sh.parent, loan: sh.loan, total: sh.own * years, ...extra };
  };
  const capText = cap > 0 ? `親が出せる学費は年${yen(cap)}まで` : '親の支援は受けられない';
  return [
    mk('parent', cap >= fee ? { note: `本人の負担なし（${capText}）` } : { disabled: true, reason: capText }),
    mk('half', cap >= Math.ceil(fee / 2) ? { note: `本人は年${yen(fee - Math.ceil(fee / 2))}を負担` } : { disabled: true, reason: capText }),
    mk('self', { note: `毎年${yen(fee)}を貯金から払う（今の貯金 ${yen(p.savings)}）` }),
    mk('loan', { note: `親が出せる分を除いた残りを借りる。卒業の翌年から${UNIV_RULES.repayYears}年ほどで返還` }),
    mk('scholar', { pct: sch.pct, factors: sch.factors, note: `合格後に学力で審査（審査に通る確率 ${sch.pct}％）。通らなければ貸与型奨学金になる` }),
  ];
}

/** 特待生（学費免除）の審査に通る確率（学力で判定） */
export function scholarChance(state) {
  const p = state.player;
  const R = UNIV_RULES;
  const factors = [{ label: '基本', value: -R.scholarBase }, { label: `知力（${p.stats.int}）`, value: Math.round(p.stats.int * R.scholarIntW) }];
  const prep = Math.min(R.scholarPrepMax, Math.round(p.examPrep));
  if (prep) factors.push({ label: '受験勉強', value: prep });
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(1, Math.min(R.scholarMax, raw))), factors };
}

/** 学費の負担方法を決める（親の支援を優先し、足りなければ貸与型奨学金）。成人の学び直しで使う */
export function autoPlan(state, fee, years) {
  const cap = parentCapacity(state);
  if (cap >= fee) return { id: 'parent' };
  if (cap >= Math.ceil(fee / 2)) return { id: 'half' };
  if (state.player.savings >= fee * years) return { id: 'self' };
  return { id: 'loan' };
}

/** 大学の区分の選択肢（受験の画面）。tried: 受験済みの区分 */
export function univOptions(state, tried = []) {
  const opts = [];
  const fit = pickMajor(state, 'univ_private');
  for (const id of UNIV_TIERS) {
    if (tried.includes(id)) continue;
    const def = SCHOOLS[id];
    const fee = scaleCost(state, def.tuition);
    const majors = def.faculties.map((fid) => {
      const f = facultyById(fid);
      const years = majorYears(id, fid);
      const ch = examChance(state, id, { major: fid });
      return { id: fid, label: f.label, years, pct: ch.pct, factors: ch.factors, jobs: FACULTY_JOBS[fid] || [], total: fee * years };
    });
    const defMajor = majors.find((m) => m.label === fit) || majors.find((m) => !UNIV_RULES.facultyAdj[m.id]) || majors[0];
    const plans = planOptions(state, fee, defMajor.years);
    const defPlan = (plans.find((x) => x.id === 'parent' && !x.disabled) || plans.find((x) => x.id === 'half' && !x.disabled) || plans.find((x) => x.id === 'loan')).id;
    opts.push({
      id, label: `${def.label}を受験する`, tier: def.label, difficulty: def.difficulty, pct: defMajor.pct, factors: defMajor.factors,
      fee, years: def.years, majors, defaultMajor: defMajor.id, plans, defaultPlan: defPlan,
      note: `難易度 ${def.difficulty}・年間学費 ${yen(fee)}・${def.years}年制${def.faculties.some((f) => facultyById(f).years) ? `（${def.faculties.filter((f) => facultyById(f).years).map((f) => facultyById(f).label).join('・')}は6年制）` : ''}`,
    });
  }
  opts.push({ id: 'back', label: 'ほかの進路を選ぶ', pct: null, note: '大学以外の進路の選択に戻る' });
  return opts;
}

/** 受験の画面で選んだ区分・学部・負担方法を確かめる。optionId は「区分:学部:負担方法」 */
export function univSelection(opt, majorId, planId) {
  const major = opt.majors.find((m) => m.id === (majorId || opt.defaultMajor));
  const plan = opt.plans.find((x) => x.id === (planId || opt.defaultPlan));
  if (!major || !plan || plan.disabled) return null;
  return { major, plan };
}

/** 成人の学び直しで受験できる課程と条件 */
export function adultCourseOptions(state) {
  const p = state.player;
  return ADULT_COURSES.map((id) => {
    const def = SCHOOLS[id];
    const reasons = [];
    const univ = isUniversity(id);
    const needHigh = univ || id === 'nursing';
    if (needHigh && eduRank(p.edu) < eduRank('high')) reasons.push('高校卒業が必要');
    if (!needHigh && eduRank(p.edu) < eduRank('middle')) reasons.push('中学卒業が必要');
    if (def.grantsQual && p.quals.includes(def.grantsQual)) reasons.push('資格を取得済み');
    if (id === 'nursing' && hasQual(p, 'nurse')) reasons.push('資格を取得済み');
    const fee = scaleCost(state, def.tuition);
    let major = null;
    let years = def.years;
    if (univ) {
      const label = pickMajor(state, id);
      const fac = facultyByLabel(label);
      major = label;
      years = fac?.years || def.years;
    }
    const ch = examChance(state, id, { major: facultyByLabel(major)?.id });
    const plan = univ ? autoPlan(state, fee, years) : null;
    const sh = plan ? planShares(state, fee, plan) : null;
    return {
      id, label: `${def.label}を受験する`, pct: reasons.length ? null : ch.pct, factors: ch.factors,
      disabled: reasons.length > 0, reason: reasons.join('、'), major, plan,
      note: univ
        ? `${major}・${years}年制・学費 年${yen(fee)}（${PLAN_LABELS[plan.id]}：本人の負担 年${yen(sh.own)}${sh.loan ? '、奨学金で借りる' : ''}）・難易度 ${def.difficulty}`
        : `${def.years}年制・学費 年${yen(fee)}（実家の支援がなければ本人負担）`,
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
  const u = univNavOption(state, tried);
  if (u) opts.push(u);
  for (const id of ['nursing', 'vocational']) {
    if (!tried.includes(id)) opts.push(examOption(state, id, `${SCHOOLS[id].label}を受験する`, `${SCHOOLS[id].years}年制・学費 年${yen(scaleCost(state, SCHOOLS[id].tuition))}${id === 'nursing' ? '・卒業の年に看護師国家試験' : ''}`));
  }
  opts.push({ id: 'ronin', label: '来年もう一度受験する', pct: null, note: '1年間受験勉強をして、来年の年末に再挑戦する' });
  opts.push({ id: 'work', label: '進学せずに働く', pct: null, note: '求人を探して働く' });
  return opts;
}

function examOption(state, examId, label, note) {
  const ch = examChance(state, examId);
  return { id: examId, label, pct: ch.pct, factors: ch.factors, note };
}

/** 卒業した大学・学部による求人の加点（関連する学部、難関大学） */
export function facultyBonus(state, job) {
  const hist = (state.player.eduHistory || []).filter((h) => isUniversity(h.schoolId));
  const out = [];
  const rel = hist.find((h) => (FACULTY_JOBS[facultyByLabel(h.major)?.id] || []).includes(job.category));
  if (rel) out.push({ label: `関連する学部（${rel.major}）`, value: FACULTY_JOB_BONUS });
  const tier = Math.max(0, ...hist.map((h) => SCHOOLS[h.schoolId]?.tierBonus || 0));
  if (tier && job.base < 60) out.push({ label: '大学の区分', value: tier });
  return out;
}
