// 趣味・習い事（年間契約）。ルールと金額は data/contracts.js、趣味の出来事は data/hobbyEvents.js。
import { CONTRACTS, HOBBY_IDS, LESSON_IDS, HOBBY_CATEGORIES, HOBBY_RULES } from '../data/contracts.js';
import { HOBBY_EVENTS } from '../data/hobbyEvents.js';
import { applyExtra } from './finance.js';
import { diminish } from './effects.js';
import { addTimeline, scaleCost, scaleIncome } from './state.js';
import { clampStat, rangeRoll, yen, STAT_LABELS } from './util.js';
import { createPerson, addAcquaintance } from './romance.js';

export const contractsOf = (state) => state.player.contracts || [];
export const hasContract = (state, id) => contractsOf(state).some((c) => c.id === id);
export const contractFee = (state, id) => (CONTRACTS[id].fee ? scaleCost(state, CONTRACTS[id].fee) : 0);
/** 続けた年数（始めた年を1年目とする） */
export const contractYears = (state, k) => state.player.age - k.startAge + 1;

/** 行動の contracts 指定（配列か 'hobbies' / 'lessons'）→ 契約IDの一覧 */
export function contractIdsFor(def) {
  if (def.contracts === 'hobbies') return HOBBY_IDS;
  return def.contracts === 'lessons' ? LESSON_IDS : def.contracts || [];
}

/** 行動から選べる趣味と、その可否 */
export function contractOptions(state, def) {
  const p = state.player;
  return contractIdsFor(def).map((id) => {
    const c = CONTRACTS[id];
    const fee = contractFee(state, id);
    let reason = null;
    if (hasContract(state, id)) reason = '続けている';
    else if (p.savings < fee) reason = `貯金が足りない（${yen(fee)}必要）`;
    return {
      id, label: c.label, desc: c.desc, fee, effects: c.effects, cat: c.cat, catLabel: HOBBY_CATEGORIES.find((x) => x.id === c.cat)?.label,
      note: c.note || null, effectText: effectText(c.effects), disabled: !!reason, reason,
    };
  });
}

export function effectText(effects) {
  return Object.keys(effects).filter((k) => effects[k][1] > 0).map((k) => `${STAT_LABELS[k]}↑`).join('・');
}

/**
 * 趣味の効果を反映する。高い能力ほど伸びにくく（diminish）、趣味全体で1つの能力は1年に HOBBY_RULES.statCap まで。
 */
function applyHobbyEffects(state, effects, rng) {
  const p = state.player;
  const y = state.year;
  const gained = y ? (y.hobbyGain ||= {}) : {};
  const notes = [];
  for (const [k, range] of Object.entries(effects)) {
    let d = rangeRoll(range, rng);
    if (d > 0) {
      d = diminish(p.stats[k], d);
      d = Math.max(0, Math.min(d, (HOBBY_RULES.statCaps?.[k] ?? HOBBY_RULES.statCap) - (gained[k] || 0)));
      gained[k] = (gained[k] || 0) + d;
    }
    if (!d) continue;
    p.stats[k] = clampStat(p.stats[k] + d);
  }
  return notes;
}

/** 始める（1年分を支払い、効果を反映） */
export function startContract(state, id, rng) {
  const c = CONTRACTS[id];
  const fee = contractFee(state, id);
  if (fee) applyExtra(state, `${c.label}（趣味・年間）`, -fee, 'contract');
  const p = state.player;
  p.contracts = [...contractsOf(state), { id, startAge: p.age, paidAge: p.age }];
  const notes = applyHobbyEffects(state, c.effects, rng);
  addTimeline(state, 'contract', `趣味として${c.label}を始めた（年${yen(fee)}）。`, { contractId: id });
  return { fee, notes };
}

/** やめる（支払い済みの分は戻らない） */
export function endContract(state, id, reason = 'やめた') {
  const c = CONTRACTS[id];
  const k = contractsOf(state).find((x) => x.id === id);
  state.player.contracts = contractsOf(state).filter((x) => x.id !== id);
  const yrs = k ? contractYears(state, k) : 0;
  addTimeline(state, 'contract_end', `${c?.label || id}を${reason}${yrs > 1 ? `（${yrs}年続けた）` : ''}。`, { contractId: id });
}

/** 年の初めの自動継続。戻り値は年のまとめに載せる文 */
export function renewContracts(state, rng) {
  const notes = [];
  for (const k of contractsOf(state)) {
    const c = CONTRACTS[k.id];
    if (!c) continue;
    const fee = contractFee(state, k.id);
    if (state.player.savings < fee) {
      endContract(state, k.id, '貯金が足りず続けられなかったため、やめた');
      notes.push(`${c.label}は、貯金が足りず続けられなかった（${yen(fee)}必要）。`);
      continue;
    }
    if (fee) applyExtra(state, `${c.label}（趣味・年間）`, -fee, 'contract');
    k.paidAge = state.player.age;
    applyHobbyEffects(state, c.effects, rng);
    if (c.langStudy) {
      const p = state.player;
      p.qualStudy = { ...(p.qualStudy || {}), toeic: (p.qualStudy?.toeic || 0) + c.langStudy, eiken2: (p.qualStudy?.eiken2 || 0) + c.langStudy };
    }
    notes.push(`${c.label}を続けた（${contractYears(state, k)}年目・${yen(fee)}）。`);
  }
  return notes;
}

/** 1年間の趣味の費用の合計（家計の画面） */
export function hobbyCostPerYear(state) {
  return contractsOf(state).reduce((s, k) => s + (CONTRACTS[k.id] ? contractFee(state, k.id) : 0), 0);
}

/** 続けている趣味の一覧（プロフィール・家計の画面） */
export function hobbyList(state) {
  return contractsOf(state).filter((k) => CONTRACTS[k.id]).map((k) => ({
    id: k.id, label: CONTRACTS[k.id].label, years: contractYears(state, k), startAge: k.startAge, fee: contractFee(state, k.id),
  }));
}

/**
 * 趣味の出来事（年末に年に1回まで。選択なし）。起きたら文を返す。
 * 人間関係・場面・ランダムイベントの枠は使わないので、ほかの出来事を押しのけない。
 */
export function hobbyEvent(state, rng) {
  const p = state.player;
  const list = contractsOf(state).filter((k) => CONTRACTS[k.id]);
  if (!list.length || !rng.chance(HOBBY_RULES.eventChance)) return null;
  const k = rng.pick(list);
  const c = CONTRACTS[k.id];
  const years = contractYears(state, k);
  const done = p.hobbyEvents || [];
  const kinds = [...(c.events || []), 'award'];
  const cands = HOBBY_EVENTS.filter((e) => kinds.includes(e.kind) &&
    (!e.minYears || years >= e.minYears) && (!e.minAge || p.age >= e.minAge) &&
    (!e.minStat || Object.entries(e.minStat).every(([s, v]) => p.stats[s] >= v)) &&
    (!e.once || !done.includes(`${e.id}:${k.id}`)) &&
    (e.kind !== 'job' || p.job) && (e.meet !== 'romance' || !state.partnerId));
  if (!cands.length) return null;
  const e = rng.pick(cands);
  const vars = { hobby: c.label, years };
  if (e.meet) {
    const person = createPerson(state, rng, { encounterId: 'hobby' });
    addAcquaintance(state, person, e.meet === 'friend' ? { status: 'friend' } : {});
    if (e.meet === 'romance') person.affection = clampStat(person.affection + 8);
    vars.name = person.name;
  }
  for (const [s, r] of Object.entries(e.effects || {})) {
    let d = rangeRoll(r, rng);
    if (d > 0) d = diminish(p.stats[s], d);
    p.stats[s] = clampStat(p.stats[s] + d);
  }
  if (e.income) applyExtra(state, `${c.label}の副収入・賞金`, scaleIncome(state, e.income) || 1);
  if (e.job && p.job) p.performance = Math.min(60, (p.performance || 0) + 10);
  if (e.once) p.hobbyEvents = [...done, `${e.id}:${k.id}`];
  const text = e.text.replace(/\{(\w+)\}/g, (_, x) => vars[x] ?? '');
  addTimeline(state, 'hobby_event', text, { contractId: k.id });
  return text;
}
