export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const clampStat = (v) => clamp(Math.round(v), 0, 100);
export const clone = (o) => JSON.parse(JSON.stringify(o));

export function rangeRoll(range, rng) {
  if (Array.isArray(range)) return rng.int(range[0], range[1]);
  return range;
}

/** 万円の整数を表示用に整形（例: 1234 → "1,234万円"、-30 → "-30万円"） */
export function yen(man) {
  const n = Math.round(man);
  return `${n < 0 ? '-' : ''}${Math.abs(n).toLocaleString('ja-JP')}万円`;
}

export function signed(n, unit = '') {
  const v = Math.round(n);
  return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toLocaleString('ja-JP')}${unit}`;
}

export const STAT_LABELS = { int: '知力', soc: '対人能力', sport:'運動能力', art:'芸術の才能', health: '健康', happy: '幸福度' };
