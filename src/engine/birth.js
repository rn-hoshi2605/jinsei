// B01 出生国の抽選 / B02 出生環境と本人
import { drawJapanBirthplace, drawWorldBirthplace } from './birthplace.js';
import { COUNTRIES } from '../data/countries.js';
import { REGIONS, PERSONALITIES, INVOLVEMENT, GENDERS, NAMES, NAME_POOL_BY_REGION } from '../data/world.js';
import { JOBS, PARENT_ONLY_JOBS } from '../data/jobs.js';
import { clampStat, clamp } from './util.js';
import { SCHEMA_VERSION, incomeCoef, addTimeline } from './state.js';
import { householdIncome, economyLabel } from './finance.js';

export const JAPAN_CODE = '392';
export const JAPAN_SHARE = 0.5;

const OVERSEAS = COUNTRIES.filter((c) => c.code !== JAPAN_CODE);
const OVERSEAS_TOTAL = OVERSEAS.reduce((s, c) => s + c.births, 0);

/** 国ごとの全体での出現確率（T01 の集計用） */
export function countryProbabilities() {
  const out = new Map();
  out.set(JAPAN_CODE, JAPAN_SHARE);
  for (const c of OVERSEAS) out.set(c.code, (1 - JAPAN_SHARE) * (c.births / OVERSEAS_TOTAL));
  return out;
}

export function drawCountry(rng) {
  if (rng.next() < JAPAN_SHARE) return COUNTRIES.find((c) => c.code === JAPAN_CODE);
  let r = rng.next() * OVERSEAS_TOTAL;
  for (const c of OVERSEAS) {
    r -= c.births;
    if (r < 0) return c;
  }
  return OVERSEAS[OVERSEAS.length - 1];
}

function tierKey(incomeGroup) {
  if (incomeGroup === 'high') return 'high';
  if (incomeGroup === 'lower_middle' || incomeGroup === 'low') return 'low';
  return 'mid';
}

export function namePoolFor(country) {
  if (country.code === JAPAN_CODE) return NAMES.jp;
  return NAMES[NAME_POOL_BY_REGION[country.region]] || NAMES.en;
}

export function makeName(pool, gender, family, rng) {
  const given = rng.pick(pool[gender]);
  return pool.order === 'family-first' ? `${family} ${given}` : `${given}・${family}`;
}

/** 親や相手の職業を年齢に合わせて選ぶ */
export function pickAdultJob(rng, age, { allowZero = true } = {}) {
  const candidates = [
    ...JOBS.filter((j) => j.id !== 'part_time' && (j.req.minAge || 0) <= age && (!j.req.maxAge || j.req.maxAge + 15 >= age)).map((j) => ({ job: j, w: j.id === 'researcher' || j.id === 'consultant' ? 1 : 3 })),
    { job: PARENT_ONLY_JOBS[0], w: 10 },
    { job: PARENT_ONLY_JOBS[1], w: 5 },
    ...(allowZero ? [{ job: PARENT_ONLY_JOBS[2], w: 5 }, { job: PARENT_ONLY_JOBS[3], w: 2 }] : []),
  ];
  return rng.weighted(candidates, (c) => c.w).job;
}

export function makeIncome(state, job, rng) {
  if (!job.salary) return 0;
  return Math.max(1, Math.round(job.salary * incomeCoef(state) * (0.8 + rng.next() * 0.4)));
}

/**
 * 新しい人生の下書きを作る。保存はしない（確定まで既存の人生を上書きしない）。
 */
export function generateBirth(rng, now = new Date()) {
  const country = drawCountry(rng);
  const tier = tierKey(country.incomeGroup);
  // 日本は出生数に比例して市区町村を選び、出生環境はその市区町村から決める
  const jpPlace = country.code === JAPAN_CODE ? drawJapanBirthplace(rng) : null;
  const reg = jpPlace ? REGIONS.find((r) => r.id === jpPlace.region) : rng.weighted(REGIONS, (r) => r.weight[tier]);
  const pool = namePoolFor(country);
  const family = rng.pick(pool.family);
  const gender = rng.pick(GENDERS).id;
  const involvement = rng.pick(INVOLVEMENT);

  const state = {
    schema: SCHEMA_VERSION, policy:'balance',
    id: `life-${now.getTime().toString(36)}-${rng.int(0, 1e6).toString(36)}`,
    createdAt: now.toISOString(),
    phase: 'actions',
    country: {
      code: country.code, nameJa: country.nameJa, nameEn: country.nameEn, region: country.region,
      incomeGroup: country.incomeGroup, coef: { ...country.coef },
    },
    region: reg.id,
    involvement: involvement.id,
    player: null,
    family: [],
    people: [],
    partnerId: null,
    year: null,
    endQueue: [],
    lastEventIds: [],
    usedOnceEvents: [],
    pending: null,
    lastResult: null,
    lastYearSummary: null,
    timeline: [],
    ledgerHistory: [],
    seq: 0,
    rev: 0,
    death: null,
  };

  const stat = (mean, spread) => clampStat(rng.normalish(mean, spread));
  state.player = {
    id: 'me',
    name: makeName(pool, gender, family, rng),
    gender,
    personality: rng.pick(PERSONALITIES).id,
    age: 0,
    stats: { sport:rng.int(30,70), art:rng.int(30,70),
      int: clampStat(stat(48, 18) + (involvement.start.int || 0)),
      soc: clampStat(stat(48, 18) + (involvement.start.soc || 0)),
      health: stat(75, 18),
      happy: clampStat(stat(60, 12) + (involvement.start.happy || 0)),
    },
    savings: 0,
    edu: 'none',
    quals: [],
    school: null,
    job: null,
    jobHistory: [],
    workYears: 0,
    retired: false,
    ill: false,
    examPrep: 0,
    performance: 0,
    flags: { ronin: false },
    applications: 0,
    rejections: 0,
  };

  // 両親（年齢・職業・収入が矛盾しないように生成）
  const motherAge = clamp(Math.round(rng.normalish(31, 9)), 18, 44);
  const fatherAge = clamp(Math.round(motherAge + rng.normalish(2, 7)), 18, 55);
  const parents = [
    { relation: 'father', label: '父', gender: 'm', age: fatherAge },
    { relation: 'mother', label: '母', gender: 'f', age: motherAge },
  ];
  for (const par of parents) {
    const job = pickAdultJob(rng, par.age);
    let parentName=makeName(pool,par.gender,family,rng);
    for(let n=0;n<20&&(parentName===state.player.name||state.family.some(x=>x.name===parentName));n++) parentName=makeName(pool,par.gender,family,rng);
    state.family.push({
      id: `fam-${par.relation}`, relation: par.relation, label: par.label, gender: par.gender,
      name: parentName, age: par.age,
      jobId: job.id, jobTitle: job.title, income: makeIncome(state, job, rng),
      alive: true, deathAge: null, retired: false,
    });
  }
  // 少なくとも一人は収入がある状態にする（世帯年収0の家庭は初版では生成しない）
  if (state.family.every((f) => f.income === 0)) {
    const f = state.family[0];
    const job = PARENT_ONLY_JOBS[0];
    Object.assign(f, { jobId: job.id, jobTitle: job.title, income: makeIncome(state, job, rng) });
  }

  // きょうだい（初版は年上のみ。母が18〜44歳で産んだ年齢に限る）
  const count = rng.weighted([0, 1, 2, 3], (n) => [36, 40, 17, 7][n]);
  const maxSibAge = motherAge - 18;
  const used = new Set();
  for (let i = 0; i < count && maxSibAge >= 1; i++) {
    const a = rng.int(1, Math.min(14, maxSibAge));
    if (used.has(a)) continue;
    used.add(a);
    const g = rng.pick(GENDERS).id;
    let sibName = makeName(pool, g, family, rng);
    for (let t = 0; t < 10 && state.family.concat(state.player).some((x) => x.name === sibName); t++) sibName = makeName(pool, g, family, rng);
    state.family.push({
      id: `fam-sib${i}`, relation: 'sibling', label: g === 'm' ? '兄' : '姉', gender: g,
      name: sibName, age: a,
      jobId: null, jobTitle: a < 6 ? '未就学' : '学生', income: 0, alive: true, deathAge: null, retired: false,
    });
  }

  state.year = newYear(state);
  const father = state.family[0];
  const mother = state.family[1];
  const sibs = state.family.filter((f) => f.relation === 'sibling');
  const bp = jpPlace || drawWorldBirthplace(country, rng);
  state.birthplace = bp.text;
  state.birthplaceBasis = bp.basis;
  addTimeline(
    state,
    'birth',
    `${state.birthplace}で、${father.jobTitle}の父（${father.age}歳）と${mother.jobTitle}の母（${mother.age}歳）のもとに生まれた。` +
      (sibs.length ? `${sibs.map((s) => `${s.label}（${s.age}歳上）`).join('、')}がいた。` : 'ひとりっ子として育った。'),
  );
  return state;
}

export function birthProfile(state) {
  const hh = householdIncome(state);
  return {
    householdIncome: hh,
    economy: economyLabel(state),
    involvement: INVOLVEMENT.find((i) => i.id === state.involvement)?.label,
    personality: PERSONALITIES.find((p) => p.id === state.player.personality)?.label,
  };
}

/** 年初の状態 */
export function newYear(state) {
  const age = state.player.age;
  // 0〜2歳は自動で過ごす（任意の行動なし）。3歳からは年1回
  const max = age < 3 ? 0 : 1;
  return {
    actionsMax: max,
    actionsLeft: max,
    ledger: { start: state.player.savings, extras: [] },
    listings: null,
    actionLog: [],
  };
}
