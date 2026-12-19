// 死因のマスタ。死亡するかどうかは engine/mortality.js の deathProbability で決め、
// 死亡が決まったあとで、ここの重みで死因を1つ選ぶ（死亡判定と死因抽選は別）。
// 重みはすべてゲーム用の暫定値で、統計データではない。
//
// weights: 年齢帯ごとの重み（child 0〜14歳 / young 15〜39歳 / middle 40〜64歳 / senior 65〜84歳 / old 85歳〜）。0 はその年齢帯では選ばない。
// mod: 状態による倍率
//   ill: 病気療養中 / history: 病歴あり（過去に病気が見つかった） / lowHealth: 健康40未満 / rural: 出生環境が農村
export const DEATH_GROUPS = {
  disease: '病気',
  accident: '不慮の事故',
  disaster: '自然災害',
  other: 'その他',
};

export const DEATH_CAUSES = [
  { id: 'cancer', label: 'がん', group: 'disease', weights: { child: 2, young: 6, middle: 30, senior: 28, old: 14 }, mod: { ill: 3, history: 1.5, lowHealth: 1.5 } },
  { id: 'heart_attack', label: '心筋梗塞', group: 'disease', weights: { child: 0, young: 2, middle: 10, senior: 10, old: 8 }, mod: { ill: 1.5, lowHealth: 2 } },
  { id: 'stroke', label: '脳卒中', group: 'disease', weights: { child: 0, young: 2, middle: 8, senior: 10, old: 9 }, mod: { ill: 1.5, lowHealth: 2 } },
  { id: 'pneumonia', label: '肺炎', group: 'disease', weights: { child: 4, young: 1, middle: 3, senior: 10, old: 14 }, mod: { ill: 2, lowHealth: 2 } },
  { id: 'infection', label: '感染症', group: 'disease', weights: { child: 10, young: 3, middle: 3, senior: 4, old: 4 }, mod: { ill: 2, lowHealth: 1.5 } },
  { id: 'heart_failure', label: '心不全', group: 'disease', weights: { child: 1, young: 1, middle: 5, senior: 10, old: 14 }, mod: { ill: 1.5, history: 1.5, lowHealth: 2 } },
  { id: 'other_disease', label: 'その他の病気', group: 'disease', weights: { child: 8, young: 6, middle: 12, senior: 12, old: 10 }, mod: { ill: 3, history: 1.5, lowHealth: 1.5 } },
  { id: 'traffic', label: '交通事故', group: 'accident', weights: { child: 14, young: 22, middle: 6, senior: 3, old: 1 }, mod: { rural: 1.5 } },
  { id: 'fall', label: '転落事故', group: 'accident', weights: { child: 5, young: 5, middle: 3, senior: 4, old: 4 } },
  { id: 'drowning', label: '水難事故', group: 'accident', weights: { child: 10, young: 6, middle: 2, senior: 2, old: 1 }, mod: { rural: 1.3 } },
  { id: 'fire', label: '火災', group: 'accident', weights: { child: 3, young: 2, middle: 1, senior: 2, old: 2 } },
  { id: 'other_accident', label: 'その他の事故', group: 'accident', weights: { child: 8, young: 8, middle: 3, senior: 2, old: 1 } },
  { id: 'earthquake', label: '地震', group: 'disaster', weights: { child: 1, young: 1, middle: 1, senior: 1, old: 1 } },
  { id: 'flood', label: '洪水', group: 'disaster', weights: { child: 1, young: 1, middle: 1, senior: 1, old: 1 }, mod: { rural: 1.5 } },
  { id: 'typhoon', label: '台風', group: 'disaster', weights: { child: 1, young: 1, middle: 1, senior: 1, old: 1 } },
  { id: 'landslide', label: '土砂災害', group: 'disaster', weights: { child: 1, young: 1, middle: 1, senior: 1, old: 1 }, mod: { rural: 2 } },
  { id: 'old_age', label: '老衰', group: 'other', minAge: 85, weights: { child: 0, young: 0, middle: 0, senior: 0, old: 40 } },
  { id: 'sudden', label: '突然死', group: 'other', weights: { child: 3, young: 3, middle: 3, senior: 2, old: 1 }, mod: { lowHealth: 1.5 } },
];

/** 年齢 → 年齢帯 */
export function ageBand(age) {
  if (age < 15) return 'child';
  if (age < 40) return 'young';
  if (age < 65) return 'middle';
  if (age < 85) return 'senior';
  return 'old';
}

/** 旧版（v1.0）の死因の表記 → 死因の分類（年表・振り返りの表示用） */
export const LEGACY_CAUSE_GROUPS = { 病気: 'disease', 急な病気: 'disease', 事故: 'accident', 老衰: 'other' };
