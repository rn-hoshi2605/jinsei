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

export function deathCause(age, ill, rng) {
  if (ill) return '病気';
  if (age < 50) return rng.chance(0.5) ? '事故' : '急な病気';
  if (age >= 85) return '老衰';
  return rng.chance(0.7) ? '病気' : '事故';
}

/** 加齢による健康の自然な変化（年末） */
export function yearlyHealthDrift(age) {
  if (age < 30) return 0;
  if (age < 50) return -0.3;
  if (age < 65) return -0.8;
  if (age < 80) return -1.5;
  return -2.5;
}
