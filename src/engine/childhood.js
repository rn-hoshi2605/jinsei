// 3〜14歳の「今年は何をして過ごす？」。kidsList.js（200件）と KIDS_TEEN_EXTRA から、年ごとに候補を抽選する。
// 候補は年の初めに state.year.kidOffer に保存し、同じ年の間（画面遷移・再読み込み）は変えない。
// ルール（数・重み）は data/routineRules.js の KIDS_OFFER。
import kids from '../data/kidsList.js';
import {
  KIDS_CATEGORY_SKILL, KIDS_MIN_AGE, KIDS_DEFAULT_MIN_AGE, KIDS_MAX_AGE_RULES, KIDS_NEEDS_FAMILY, KIDS_OFFER, KIDS_TEEN_EXTRA,
} from '../data/routineRules.js';
import { createRng } from './rng.js';

const hasAny = (text, words) => words.some((w) => text.includes(w));
const pad = (n) => String(n).padStart(2, '0');

/** 子どもの遊びの一覧（安定したID：kid:c<カテゴリ番号>i<番号>、kid:t<番号>） */
export const KID_ACTIVITIES = [
  ...Object.entries(kids).flatMap(([category, items], ci) => items.map((label, ii) => ({
    id: `kid:c${pad(ci)}i${pad(ii)}`, label, category, key: KIDS_CATEGORY_SKILL[category],
    min: KIDS_MIN_AGE.find((r) => hasAny(label, r.keywords))?.age ?? KIDS_DEFAULT_MIN_AGE,
    max: KIDS_MAX_AGE_RULES.find((r) => hasAny(label, r.keywords))?.age ?? KIDS_OFFER.maxAge,
  }))),
  ...KIDS_TEEN_EXTRA.map((t) => ({ id: `kid:${t.id}`, label: t.label, category: '中学生の過ごし方', key: t.key, min: 12, max: KIDS_OFFER.maxAge })),
];
export const kidById = (id) => KID_ACTIVITIES.find((k) => k.id === id) || null;

/** その年齢で候補になる遊び */
export function kidCandidates(state, age = state.player.age) {
  const familyAlive = state.family.some((f) => f.alive);
  return KID_ACTIVITIES.filter((k) => k.min <= age && age <= k.max && (familyAlive || !hasAny(k.label, KIDS_NEEDS_FAMILY)));
}

export const offersKids = (state) => state.player.age >= KIDS_OFFER.minAge && state.player.age <= KIDS_OFFER.maxAge;

/**
 * 候補を抽選する。直近2年に選んだ遊び・去年の候補は出にくく、生活方針の能力の遊びは出やすい。
 * 同じ能力は KIDS_OFFER.maxPerSkill 件まで（4能力に偏りすぎない）。
 */
export function drawKidOffer(state, rng) {
  const p = state.player;
  if (!offersKids(state)) return null;
  const cfg = KIDS_OFFER;
  const recent = new Set((p.kidHistory || []).filter((h) => h.age >= p.age - 2).map((h) => h.id));
  const lastOffer = new Set(p.lastKidOffer || []);
  const focus = state.policy && state.policy !== 'balance' ? state.policy : null;
  const pool = kidCandidates(state).map((k) => {
    let w = 1;
    if (focus && k.key === focus) w *= cfg.policyWeight;
    if (recent.has(k.id)) w *= cfg.recentWeight;
    if (lastOffer.has(k.id)) w *= cfg.lastOfferWeight;
    return { k, w };
  });
  const n = rng.int(cfg.count[0], cfg.count[1]);
  const picked = [];
  const perSkill = {};
  while (picked.length < n && pool.length) {
    const avail = pool.filter((x) => (perSkill[x.k.key] || 0) < cfg.maxPerSkill);
    if (!avail.length) break;
    const x = rng.weighted(avail, (y) => y.w);
    pool.splice(pool.indexOf(x), 1);
    perSkill[x.k.key] = (perSkill[x.k.key] || 0) + 1;
    picked.push(x.k.id);
  }
  return picked;
}

function hash(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h;
}

/** 今年の候補。保存されていなければ（旧データ）、人物と年齢から決まる乱数で作る（再読み込みしても変わらない） */
export function kidOffer(state) {
  if (!offersKids(state)) return [];
  if (state.year?.kidOffer) return state.year.kidOffer;
  return drawKidOffer(state, createRng(hash(`${state.player.name}:${state.player.age}`))) || [];
}

/** 遊びを選んだときの効果 */
export function kidEffects(k) {
  const e = KIDS_OFFER.effects;
  if (k.key === 'happy') return { ...e.rest };
  return { [k.key]: [...e.skill], happy: [...e.happy] };
}
