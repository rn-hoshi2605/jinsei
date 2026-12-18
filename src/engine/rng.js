// 乱数。ゲームは乱数オブジェクトを引数で受け取り、テストでは固定列を差し込める。
// 共通インターフェース: next() -> [0,1) の実数, int(min,max) -> min..max の整数（両端含む）

export function createRng(seed) {
  let a = (seed === undefined ? randomSeed() : seed) >>> 0;
  const next = () => {
    // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return withHelpers(next);
}

function randomSeed() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  }
  return Math.floor(Math.random() * 2 ** 32);
}

/**
 * テスト用。int() 呼び出しで values を先頭から順に返す（範囲内に収める）。
 * next() は fallback の乱数を使う。values を使い切った後の int() も fallback。
 */
export function createScriptedRng(values, fallbackSeed = 1) {
  const queue = [...values];
  const fb = createRng(fallbackSeed);
  const rng = withHelpers(() => fb.next());
  rng.int = (min, max) => {
    if (queue.length) {
      const v = queue.shift();
      return Math.min(max, Math.max(min, v));
    }
    return fb.int(min, max);
  };
  rng.remaining = () => queue.length;
  return rng;
}

function withHelpers(next) {
  const rng = {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    chance(p) {
      return next() < p;
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    weighted(items, weightOf) {
      let total = 0;
      for (const it of items) total += weightOf(it);
      let r = next() * total;
      for (const it of items) {
        r -= weightOf(it);
        if (r < 0) return it;
      }
      return items[items.length - 1];
    },
    shuffle(arr) {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    normalish(mean, spread) {
      // 3つの一様乱数の平均で山型の分布
      const u = (next() + next() + next()) / 3;
      return mean + (u - 0.5) * 2 * spread;
    },
  };
  return rng;
}

/**
 * 成功判定（G03）。表示した整数％ p をそのまま使い、0〜99 の整数を1回だけ引く。
 * roll < p なら成功。p=0 は必ず失敗、p=100 は必ず成功。
 */
export function rollSuccess(p, rng) {
  const pct = clampPct(p);
  const roll = rng.int(0, 99);
  return { success: roll < pct, roll, pct };
}

export function clampPct(p) {
  return Math.max(0, Math.min(100, Math.round(p)));
}
