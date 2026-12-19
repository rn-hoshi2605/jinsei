// 自動進行の日課（生活方針）と場面イベント。ルールは data/routineRules.js に置く。
import kids from '../data/kidsList.js';
import scenes from '../data/eventsList.js';
import {
  POLICIES, POLICY_SKILLS, KIDS_CATEGORY_SKILL, KIDS_MIN_AGE, KIDS_DEFAULT_MIN_AGE, KIDS_MAX_AGE,
  KIDS_NEEDS_FAMILY, DAILY, ROUTINE_MIN_AGE, ROUTINE_OFF_POLICY, SCENE_RULES, SCENE_CHOICE_SKILLS, SCENE_GAIN,
} from '../data/routineRules.js';
import { addTimeline } from './state.js';
import { clampStat, STAT_LABELS } from './util.js';
import { checkWhen } from './conditions.js';

export const policies = POLICIES;

const hasAny = (text, words) => words.some((w) => text.includes(w));

const children = Object.entries(kids).flatMap(([category, items]) => {
  const key = KIDS_CATEGORY_SKILL[category];
  if (!key) throw new Error(`kidsList のカテゴリに能力が割り当てられていません: ${category}`);
  return items.map((label) => ({
    key, label, min: KIDS_MIN_AGE.find((r) => hasAny(label, r.keywords))?.age ?? KIDS_DEFAULT_MIN_AGE,
  }));
});

/** 「目安 N歳〜　状況」から最低年齢と状況文を取り出す */
export function sceneMeta(e) {
  const m = e.condition.match(/(\d+)歳/);
  const parts = e.condition.split('　');
  return { minAge: m ? Number(m[1]) : 0, situation: parts[1] || parts[0] };
}

export function routine(s, rng) {
  const p = s.player, a = p.age;
  if (a < ROUTINE_MIN_AGE) return;
  const focus = POLICIES[s.policy] ? s.policy : 'balance';
  const key = focus === 'balance' || rng.next() < ROUTINE_OFF_POLICY
    ? rng.pick(focus === 'balance' && a <= KIDS_MAX_AGE ? [...POLICY_SKILLS, 'happy'] : POLICY_SKILLS)
    : focus;
  const last = s.routine?.text;
  const familyAlive = s.family.some((f) => f.alive);
  const pool = a <= KIDS_MAX_AGE
    ? children.filter((c) => c.min <= a && c.key === key && c.label !== last && (familyAlive || !hasAny(c.label, KIDS_NEEDS_FAMILY)))
    : [];
  const daily = DAILY[key] ? DAILY[key].filter((x) => x !== last) : [];
  if (!pool.length && !daily.length) return;
  const text = pool.length ? rng.pick(pool).label : rng.pick(daily);
  const old = p.stats[key];
  p.stats[key] = clampStat(old + (old >= 85 ? Number(rng.chance(0.25)) : old >= 65 ? 1 : 2));
  const message = (pool.length ? `自由時間に「${text}」を選んだ。` : text) + ` ${STAT_LABELS[key]} ＋${p.stats[key] - old}`;
  s.routine = { age: a, key, text, message };
  addTimeline(s, 'routine', message);
}

export function availableScenes(s) {
  const a = s.player.age;
  return scenes.filter((e) => SCENE_RULES[e.id] && !s.seenScenes?.includes(e.id) &&
    a >= sceneMeta(e).minAge && checkWhen(s, SCENE_RULES[e.id]));
}

export function chooseScene(s, rng) {
  const candidates = availableScenes(s);
  if (!candidates.length) return null;
  const e = rng.pick(candidates);
  const options = e.choices.map((label, i) => ({ label, id: `${e.id}-${i}` }));
  for (let i = options.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [options[i], options[j]] = [options[j], options[i]];
  }
  options.push({ id: 'skip', label: '今回は見送る' });
  return { type: 'scene', title: e.title, text: `${sceneMeta(e).situation}。どうする？`, options, ctx: { scene: e.id } };
}

export function choiceSkill(label) {
  return SCENE_CHOICE_SKILLS.find((r) => hasAny(label, r.keywords))?.key || 'happy';
}

export function respond(s, pd, opt) {
  const id = pd.ctx.scene;
  s.seenScenes = [...(s.seenScenes || []), id];
  if (opt.id === 'skip') return '今回は見送った。';
  const key = choiceSkill(opt.label);
  const stat = s.player.stats;
  const gain = Math.max(0, Math.min(SCENE_GAIN, 100 - stat[key]));
  stat[key] += gain;
  const msg = `「${opt.label}」を選んだ。${STAT_LABELS[key]} ＋${gain}`;
  addTimeline(s, 'scene', `${pd.title}：${msg}`);
  return msg;
}
