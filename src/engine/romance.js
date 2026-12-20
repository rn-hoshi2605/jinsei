// 人間関係・恋愛・結婚。結婚に最低年収・資産・就業・学歴の条件はない。
// 関係の段階（person.status）:
//   知人 acquaintance → 友人 friend → 親友 close → 交際 dating → 婚約 engaged → 結婚 married
//   終わった関係: 元恋人 ex / 元婚約者 exfiance / 元配偶者 divorced / 死別 widowed / 疎遠 drifted
// 「気になる人」は段階ではなく person.crush（本人が好意を持っている印）。
// 確率・しきい値は data/relationships.js の ROMANCE。
import { PERSONALITIES, PERSONALITY_BONUS, GENDERS } from '../data/world.js';
import { ROMANCE, ENCOUNTERS, MET_TEXT } from '../data/relationships.js';
import { clampPct } from './rng.js';
import { clamp, clampStat } from './util.js';
import { addTimeline, nextId, partner, activePeople, SINGLE_STATUSES } from './state.js';
import { namePoolFor, makeName, pickAdultJob, makeIncome } from './birth.js';
import { NAMES } from '../data/world.js';
import { checkWhen } from './conditions.js';

export const MAX_ACQUAINTANCES = 4;
/** 友人・親友として関わり続けられる人数 */
export const MAX_FRIENDS = 6;

export const encounterById = (id) => ENCOUNTERS.find((e) => e.id === id) || null;

/** 未成年の相手の職業 */
function minorRole(age) {
  if (age < 12) return '小学生';
  if (age < 15) return '中学生';
  return '高校生';
}

/**
 * 新しい人物を作る。encounterId は出会いのきっかけ（data/relationships.js の ENCOUNTERS）。
 * 本人が未成年なら同年代（成人は出さない）、成人なら成人だけを相手にする。
 */
export function createPerson(state, rng, { encounterId = null } = {}) {
  const p = state.player;
  const enc = encounterById(encounterId);
  const gap = enc ? enc.ageGap : 7;
  let age;
  if (p.age < 18) age = clamp(p.age + rng.int(-Math.min(gap, 1), Math.min(gap, 1)), Math.max(1, p.age - 1), Math.min(17, p.age + 1));
  else age = clamp(p.age + rng.int(-gap, gap), 18, 110);
  const gender = rng.pick(GENDERS).id;
  // 出会う相手は同じ国の人を中心に、ときどき別の文化圏の人
  const pool = rng.chance(0.85) ? namePoolFor(state.country) : rng.pick(Object.values(NAMES));
  let job;
  if (age < 18) job = { id: 'student', title: minorRole(age), salary: 0 };
  else if (enc && ['circle', 'school_mate'].includes(enc.id) && age <= 24) job = { id: 'student', title: enc.id === 'circle' ? '大学生' : '専門学校生', salary: 0 };
  else job = age >= 70 ? { id: 'retired', title: '引退', salary: 0 } : pickAdultJob(rng, age);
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
    metVia: encounterId,
    sinceAge: null,
    endAge: null,
    endReason: null,
    lastTogetherAge: null,
    alive: true,
    compat: rng.int(0, 100), // 相性（自然に仲良くなる速さに効く。旧データにはない → 50 とみなす）
  };
}

/** 同じ学校・職場など、出会った場がまだ続いているか（毎年顔を合わせる相手） */
export function sharesPlace(state, person) {
  const enc = encounterById(person.metVia);
  if (!enc || !ROMANCE.sharedPlaces.includes(enc.id)) return false;
  return checkWhen(state, enc.when);
}

/** 出会いのきっかけの表示（旧データで記録がないときは「記録なし」） */
export function metViaLabel(person) {
  if (!person.metVia) return null;
  return encounterById(person.metVia)?.label || null;
}

/** 知人として加える。知人・友人が多すぎるときは、古い知人から疎遠になる */
export function addAcquaintance(state, person, { status = 'acquaintance', record = true } = {}) {
  person.status = status;
  if (status === 'friend') person.friendAge = state.player.age;
  state.people.push(person);
  if (record) {
    const enc = encounterById(person.metVia);
    addTimeline(state, 'meet', enc ? MET_TEXT(enc.label, person.name, person.age) : `${person.name}（${person.age}歳・${person.jobTitle}）と知り合った。`, { personId: person.id });
    if (status === 'friend') addTimeline(state, 'friend', `${person.name}と友人になった。`, { personId: person.id });
  }
  const acq = state.people.filter((x) => x.status === 'acquaintance');
  while (acq.length > MAX_ACQUAINTANCES) drift(state, acq.shift(), false);
  const fr = state.people.filter((x) => x.status === 'friend');
  // 親友だけで上限に達しているときは、友人がいなくなった時点で止める（親友は疎遠にしない）
  const closeCount = state.people.filter((x) => x.status === 'close').length;
  while (fr.length && fr.length + closeCount > MAX_FRIENDS) drift(state, fr.shift(), true);
}

function drift(state, person, record) {
  person.status = 'drifted';
  person.endAge = state.player.age;
  person.crush = false;
  if (record) addTimeline(state, 'drift', `${person.name}とは疎遠になった。`, { personId: person.id });
}

export function personalityLabel(id) {
  return PERSONALITIES.find((x) => x.id === id)?.label || '';
}

/** 交際相手にできる人か（存命・知人／友人／親友・年齢が近い） */
export function canDate(state, person) {
  const p = state.player;
  if (!person || person.alive === false || !SINGLE_STATUSES.includes(person.status)) return false;
  if (p.age < ROMANCE.romanceMinAge || person.age < ROMANCE.romanceMinAge) return false;
  // 未成年と成人の交際はしない
  if ((p.age < 18) !== (person.age < 18)) return false;
  return true;
}

export function spendTime(state, person, rng) {
  const p = state.player;
  const close = ['dating', 'engaged', 'married'].includes(person.status);
  let aff = rng.int(5, 10) + (close ? 2 : 0) + (PERSONALITY_BONUS[p.personality]?.love || 0);
  if (person.personality === p.personality) aff += 3;
  aff += Math.round((p.stats.soc - 50) / 20);
  person.affection = clampStat(person.affection + aff);
  person.trust = clampStat(person.trust + rng.int(4, 8));
  person.feeling = clampStat(person.feeling + rng.int(6, 10));
  person.lastTogetherAge = p.age;
  if (!close && person.feeling >= 60 && canDate(state, person)) person.crush = true;
}

export function confessCheck(state, person) {
  if (!person || !SINGLE_STATUSES.includes(person.status)) return { ok: false, reason: '知人・友人にだけ申し込める' };
  if (partner(state)) return { ok: false, reason: '交際・結婚中の相手がいる（1人まで）' };
  if (!canDate(state, person)) return { ok: false, reason: '年齢が離れている、または交際できない相手' };
  return { ok: true };
}

export function confessChance(state, person) {
  const p = state.player;
  const c = ROMANCE.confess;
  const factors = [
    { label: `相手からの好意（${person.affection}）`, value: Math.round(person.affection * c.affectionW) },
    { label: `相手からの信頼（${person.trust}）`, value: Math.round(person.trust * c.trustW) },
    { label: `対人能力（${p.stats.soc}）`, value: Math.round(p.stats.soc * c.socW) },
    { label: '基本', value: c.base },
  ];
  if (person.status === 'close') factors.push({ label: '親友として築いた関係', value: 5 });
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { pct: clampPct(Math.max(0, Math.min(c.max, raw))), factors };
}

export function proposeCheck(state) {
  const pt = partner(state);
  if (!pt || pt.status !== 'dating') return { ok: false, reason: '交際中の相手がいない' };
  if (pt.sinceAge === state.player.age) return { ok: false, reason: '交際1年以上で申し込める' };
  if (state.player.age < 18 || pt.age < 18) return { ok: false, reason: '18歳から申し込める' };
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

/** 交際を始める（別れた相手なら復縁） */
export function startDating(state, person) {
  const again = ['ex', 'exfiance', 'divorced'].includes(person.status);
  person.status = 'dating';
  person.sinceAge = state.player.age;
  person.endAge = null;
  person.endReason = null;
  person.crush = false;
  state.partnerId = person.id;
  if (again) addTimeline(state, 'reunion', `${person.name}と復縁し、もう一度付き合い始めた。`, { personId: person.id });
  else addTimeline(state, 'dating', `${person.name}と交際を始めた。`, { personId: person.id });
}

/** 婚約（プロポーズの成功・承諾）。結婚は翌年の年末 */
export function engage(state, person) {
  person.status = 'engaged';
  person.engagedAge = state.player.age;
  state.partnerId = person.id;
  addTimeline(state, 'engaged', `${person.name}と婚約した。`, { personId: person.id });
}

export function marry(state, person) {
  if (!person.sinceAge && person.sinceAge !== 0) person.sinceAge = state.player.age;
  person.status = 'married';
  person.marriedAge = state.player.age;
  state.partnerId = person.id;
  addTimeline(state, 'marriage', `${person.name}と結婚した。`, { personId: person.id });
}

/** 関係を終える（交際 → 別れ、婚約 → 婚約解消、結婚 → 離婚） */
export function endRelationship(state, reason) {
  const pt = partner(state);
  if (!pt) return null;
  const was = pt.status;
  pt.status = was === 'married' ? 'divorced' : was === 'engaged' ? 'exfiance' : 'ex';
  pt.endAge = state.player.age;
  pt.endReason = reason;
  state.partnerId = null;
  const text = was === 'married' ? `${pt.name}と離婚した。` : was === 'engaged' ? `${pt.name}との婚約を解消した。` : `${pt.name}と別れた。`;
  addTimeline(state, was === 'married' ? 'divorce' : was === 'engaged' ? 'engagement_end' : 'breakup', text, { personId: pt.id });
  return text;
}

export function peopleForUi(state) {
  return activePeople(state);
}

/** 年末: 一緒に過ごさなかった相手との関係は少し冷める。好意が下がりきった知人・友人とは疎遠になる */
export function yearlyRelationshipDrift(state) {
  const age = state.player.age;
  for (const person of activePeople(state)) {
    if (person.lastTogetherAge === age) continue;
    if (sharesPlace(state, person)) {
      // 毎年顔を合わせる相手とは、相性に応じて自然に仲良くなる
      const g = ROMANCE.sharedGain;
      person.affection = clampStat(person.affection + Math.round(g.base + (person.compat ?? 50) * g.compatW));
      person.trust = clampStat(person.trust + g.trust);
      continue;
    }
    const loss = ROMANCE.drift[person.status] ?? 3;
    person.affection = clampStat(person.affection - loss);
    person.feeling = clampStat(person.feeling - 2);
    if (['acquaintance', 'friend'].includes(person.status) && person.affection < ROMANCE.driftAwayAffection) drift(state, person, person.status === 'friend');
  }
}

/** 年末: 信頼が深まった知人は友人に、友人は親友になる */
export function yearlyFriendship(state) {
  const notes = [];
  for (const x of activePeople(state)) {
    if (x.status === 'acquaintance' && x.trust >= ROMANCE.friendTrust) {
      x.status = 'friend';
      x.friendAge = state.player.age;
      addTimeline(state, 'friend', `${x.name}と友人になった。`, { personId: x.id });
      notes.push(`${x.name}と友人になった。`);
    } else if (x.status === 'friend' && x.trust >= ROMANCE.closeTrust && x.affection >= ROMANCE.closeAffection) {
      x.status = 'close';
      x.closeAge = state.player.age;
      addTimeline(state, 'close_friend', `${x.name}が親友になった。`, { personId: x.id });
      notes.push(`${x.name}が親友になった。`);
    }
  }
  return notes;
}

/** 生活画面に出す恋愛・婚姻の状況（恋愛の対象年齢未満は null） */
export function relationLine(state) {
  const p = state.player;
  if (p.age < ROMANCE.romanceMinAge) return null;
  const pt = partner(state);
  if (pt) {
    if (pt.status === 'married') return `${pt.name}と結婚（結婚${p.age - (pt.marriedAge ?? p.age) + 1}年目）`;
    if (pt.status === 'engaged') return `${pt.name}と婚約中`;
    return `${pt.name}と交際中（交際${p.age - (pt.sinceAge ?? p.age) + 1}年目）`;
  }
  const crush = activePeople(state).find((x) => x.crush);
  if (crush) return `気になる人がいる（${crush.name}）`;
  const last = state.people.filter((x) => ['divorced', 'widowed'].includes(x.status) && x.endAge !== null).sort((a, b) => b.endAge - a.endAge)[0];
  const lastAny = state.people.filter((x) => ['ex', 'exfiance', 'divorced', 'widowed'].includes(x.status)).sort((a, b) => (b.endAge ?? 0) - (a.endAge ?? 0))[0];
  if (last && lastAny === last) return last.status === 'divorced' ? '恋人なし（離婚）' : '恋人なし（死別）';
  return '恋人なし';
}

/** 人物の関係の年数（交際期間・結婚期間など）。終わった関係は終わった年齢まで */
export function relationYears(state, x) {
  const now = state.player.age;
  const end = x.endAge ?? now;
  const out = {};
  if (x.metAge !== undefined && x.metAge !== null) out.known = now - x.metAge;
  if (x.sinceAge !== null && x.sinceAge !== undefined) out.dating = (x.marriedAge ?? end) - x.sinceAge;
  if (x.marriedAge !== null && x.marriedAge !== undefined) out.married = end - x.marriedAge;
  return out;
}
