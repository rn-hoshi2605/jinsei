// G05 恋愛と結婚。結婚に最低年収・資産・就業・学歴の条件はない。
import { PERSONALITIES, PERSONALITY_BONUS, GENDERS } from '../data/world.js';
import { clampPct } from './rng.js';
import { clamp, clampStat } from './util.js';
import { addTimeline, nextId, partner, activePeople } from './state.js';
import { namePoolFor, makeName, pickAdultJob, makeIncome } from './birth.js';
import { NAMES } from '../data/world.js';

export const MAX_ACQUAINTANCES = 4;

export function createPerson(state, rng) {
  const p = state.player;
  const age = clamp(p.age + rng.int(-7, 7), 18, 110);
  const gender = rng.pick(GENDERS).id;
  // 出会う相手は同じ国の人を中心に、ときどき別の文化圏の人
  const pool = rng.chance(0.85) ? namePoolFor(state.country) : rng.pick(Object.values(NAMES));
  const job = age >= 70 ? { id: 'retired', title: '引退', salary: 0 } : pickAdultJob(rng, age);
  return {
    id: nextId(state, 'per'),
    name: makeName(pool, gender, rng.pick(pool.family), rng),
    gender,
    age,
    jobId: job.id,
    jobTitle: job.title,
    income: job.salary ? makeIncome(state, job, rng) : 0,
    personality: rng.pick(PERSONALITIES).id,
    marriageWish: clampStat(rng.normalish(55, 45)),
    affection: clampStat(rng.normalish(30, 18)), // 相手から本人への好意
    trust: clampStat(rng.normalish(25, 12)), // 相手からの信頼
    feeling: 30, // 本人から相手への好意（本人の行動で変わる）
    status: 'acquaintance',
    metAge: p.age,
    sinceAge: null,
    endAge: null,
    endReason: null,
    lastTogetherAge: null,
    alive: true,
  };
}

export function addAcquaintance(state, person) {
  state.people.push(person);
  const acq = state.people.filter((x) => x.status === 'acquaintance');
  while (acq.length > MAX_ACQUAINTANCES) {
    const oldest = acq.shift();
    oldest.status = 'drifted';
    oldest.endAge = state.player.age;
  }
}

export function personalityLabel(id) {
  return PERSONALITIES.find((x) => x.id === id)?.label || '';
}

export function spendTime(state, person, rng) {
  const p = state.player;
  const close = person.status === 'dating' || person.status === 'married';
  let aff = rng.int(5, 10) + (close ? 2 : 0) + (PERSONALITY_BONUS[p.personality]?.love || 0);
  if (person.personality === p.personality) aff += 3;
  aff += Math.round((p.stats.soc - 50) / 20);
  person.affection = clampStat(person.affection + aff);
  person.trust = clampStat(person.trust + rng.int(4, 8));
  person.feeling = clampStat(person.feeling + rng.int(6, 10));
  person.lastTogetherAge = p.age;
}

export function confessCheck(state, person) {
  if (!person || person.status !== 'acquaintance') return { ok: false, reason: '知り合いにだけ申し込める' };
  if (partner(state)) return { ok: false, reason: '交際・結婚中の相手がいる（初版は1人まで）' };
  return { ok: true };
}

export function confessChance(state, person) {
  const p = state.player;
  const factors = [
    { label: `相手からの好意（${person.affection}）`, value: Math.round(person.affection * 0.6) },
    { label: `相手からの信頼（${person.trust}）`, value: Math.round(person.trust * 0.3) },
    { label: `対人能力（${p.stats.soc}）`, value: Math.round(p.stats.soc * 0.1) },
    { label: '基本', value: -15 },
  ];
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(0, Math.min(95, raw))), factors };
}

export function proposeCheck(state) {
  const pt = partner(state);
  if (!pt || pt.status !== 'dating') return { ok: false, reason: '交際中の相手がいない' };
  if (pt.sinceAge === state.player.age) return { ok: false, reason: '交際1年以上で申し込める' };
  return { ok: true };
}

/** プロポーズの成功確率。好意・信頼・結婚願望だけで決まる（収入・資産・学歴は関係しない）。 */
export function proposeChance(state) {
  const pt = partner(state);
  const factors = [
    { label: `相手からの好意（${pt.affection}）`, value: Math.round(pt.affection * 0.5) },
    { label: `相手からの信頼（${pt.trust}）`, value: Math.round(pt.trust * 0.3) },
    { label: `相手の結婚願望（${pt.marriageWish}）`, value: Math.round(pt.marriageWish * 0.2) },
    { label: '基本', value: -5 },
  ];
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(0, Math.min(95, raw))), factors };
}

export function startDating(state, person) {
  person.status = 'dating';
  person.sinceAge = state.player.age;
  state.partnerId = person.id;
  addTimeline(state, 'dating', `${person.name}と交際を始めた。`, { personId: person.id });
}

export function marry(state, person) {
  person.status = 'married';
  person.marriedAge = state.player.age;
  state.partnerId = person.id;
  addTimeline(state, 'marriage', `${person.name}と結婚した。`, { personId: person.id });
}

export function endRelationship(state, reason) {
  const pt = partner(state);
  if (!pt) return null;
  const wasMarried = pt.status === 'married';
  pt.status = wasMarried ? 'divorced' : 'ex';
  pt.endAge = state.player.age;
  pt.endReason = reason;
  state.partnerId = null;
  const text = wasMarried ? `${pt.name}と離婚した。` : `${pt.name}と別れた。`;
  addTimeline(state, wasMarried ? 'divorce' : 'breakup', text, { personId: pt.id });
  return text;
}

export function peopleForUi(state) {
  return activePeople(state);
}

/** 年末: 一緒に過ごさなかった相手との関係は少し冷める */
export function yearlyRelationshipDrift(state) {
  const age = state.player.age;
  for (const person of activePeople(state)) {
    if (person.lastTogetherAge === age) continue;
    const loss = person.status === 'married' ? 2 : person.status === 'dating' ? 4 : 3;
    person.affection = clampStat(person.affection - loss);
    person.feeling = clampStat(person.feeling - 2);
  }
}
