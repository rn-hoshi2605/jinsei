import { createRng } from '../src/engine/rng.js';
import { generateBirth } from '../src/engine/birth.js';
import * as G from '../src/engine/game.js';
import { COUNTRIES } from '../src/data/countries.js';

export const NO_RANDOM = { forceNoEvent: true, forceSurvive: true };

/** 日本・郊外（係数1.0）の成人を作る */
export function adultState({ seed = 1, age = 30, savings = 0, job = null, quals = [], edu = 'high' } = {}) {
  const s = generateBirth(createRng(seed));
  const jp = COUNTRIES.find((c) => c.code === '392');
  s.country = { code: jp.code, nameJa: jp.nameJa, nameEn: jp.nameEn, region: jp.region, incomeGroup: jp.incomeGroup, coef: { ...jp.coef } };
  s.region = 'suburb';
  const p = s.player;
  p.age = age;
  p.savings = savings;
  p.edu = edu;
  p.quals = [...quals];
  p.stats = { int: 55, sport:50, art:50, soc: 55, health: 80, happy: 60 };
  p.workYears = job ? 5 : 0;
  if (job) p.job = { jobId: job.id, title: job.title, baseSalary: job.salary, salary: job.salary, rank: 0, startAge: age - 5, yearsInJob: 5 };
  for (const f of s.family) f.age += age;
  s.timeline = s.timeline.slice(0, 1);
  s.year = { actionsMax: 2, actionsLeft: 2, ledger: { start: savings, extras: [] }, listings: null, actionLog: [] };
  return s;
}

/** 状態を進めるヘルパー（rev を自動で渡す） */
export const act = (s, id, params, rng) => G.performAction(s, s.rev, id, params, rng);
export const advance = (s, rng, opts = NO_RANDOM) => G.advanceYear(s, s.rev, rng, opts);
export const resolve = (s, optionId, rng, opts = NO_RANDOM) => G.resolvePending(s, s.rev, s.pending.id, optionId, rng, opts);

/** pending を決めながら1年進める（選択は chooser で決める） */
export function advanceAll(s, rng, chooser = (pd, r) => r.pick(pd.options.filter((o) => !o.disabled)).id, opts = NO_RANDOM) {
  s = advance(s, rng, opts);
  let guard = 0;
  while (s.pending && guard++ < 20) s = resolve(s, chooser(s.pending, rng), rng, opts);
  return s;
}
