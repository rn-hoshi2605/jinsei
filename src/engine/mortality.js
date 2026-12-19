import { DEATH_CAUSES, ageBand } from '../data/deathCauses.js';
// 寿命判定。全地域共通。健康・年齢・偶然で決まり、特定の年齢で全員が終了することはない。

/** その年に亡くなる確率（0〜1） */
export function deathProbability(age, health, ill = false) {
  let q = 0.00002 * Math.exp(0.093 * age); // 年齢による基礎（ゴンペルツ型の近似）
  if (age === 0) q += 0.001;
  q += 0.0002; // 事故などの偶然
  q *= Math.pow(2, (60 - health) / 20); // 健康60で1倍、100で約0.25倍、20で4倍
  if (ill) q *= 1.8;
  return Math.min(0.95, q);
}

/**
 * 死因の抽選（死亡が決まったあとに呼ぶ。死亡確率には影響しない）。重みは data/deathCauses.js のゲーム用暫定値。
 * ctx: { age, ill, history, health, region }
 * 戻り値: { id, label, group }
 */
export function pickDeathCause(rng, ctx) {
  const band = ageBand(ctx.age);
  const weightOf = (c) => {
    if (c.minAge && ctx.age < c.minAge) return 0;
    let w = c.weights[band] || 0;
    const m = c.mod || {};
    if (ctx.ill && m.ill) w *= m.ill;
    if (ctx.history && m.history) w *= m.history;
    if (ctx.health < 40 && m.lowHealth) w *= m.lowHealth;
    if (ctx.region === 'rural' && m.rural) w *= m.rural;
    return w;
  };
  const c = rng.weighted(DEATH_CAUSES, weightOf);
  return { id: c.id, label: c.label, group: c.group };
}

/** 加齢による健康の自然な変化（年末） */
export function yearlyHealthDrift(age) {
  if (age < 30) return 0;
  if (age < 50) return -0.3;
  if (age < 65) return -0.8;
  if (age < 80) return -1.5;
  return -2.5;
}
