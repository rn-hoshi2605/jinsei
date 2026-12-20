// 趣味の出来事（UAT3 020）。年末に、続けている趣味から年に1回まで起きる（確率は data/contracts.js の HOBBY_RULES）。
// 選択を求めず、生活画面のお知らせと年表（hobby_event）に出す。ほかの出来事（人間関係・場面・ランダム）の枠は使わない。
// kind: 趣味マスタの events に書く種類 / text の {hobby} は趣味の名前、{name} は知り合った人
// effects: 能力の増減幅 / income: 臨時収入（万円・所得係数を掛ける） / meet: 人と知り合う（'friend' 友人、'romance' 恋愛の可能性あり）
// minStat: 起きる条件 / minYears: 続けた年数の条件 / once: その趣味で一度だけ
export const HOBBY_EVENTS = [
  { id: 'hobby_friend', kind: 'friend', text: '{hobby}を通じて{name}と仲良くなった。', meet: 'friend', effects: { soc: [1, 2] } },
  { id: 'hobby_romance', kind: 'romance', minAge: 18, text: '{hobby}の仲間の{name}と、よく話すようになった。', meet: 'romance', effects: { happy: [1, 2] } },
  { id: 'hobby_job', kind: 'job', text: '{hobby}で知り合った人から、仕事の話を紹介された。', job: true, effects: { soc: [1, 2] } },
  { id: 'hobby_prize', kind: 'prize', minStat: { art: 55 }, text: '{hobby}の作品がコンテストで入賞した。', income: 3, effects: { art: [1, 2], happy: [2, 3] } },
  { id: 'hobby_praise', kind: 'praise', text: '{hobby}の腕前を、家族や友人にほめられた。', effects: { happy: [2, 3], soc: [0, 1] } },
  { id: 'hobby_side', kind: 'side', minStat: { art: 60 }, minYears: 3, text: '{hobby}の作品が売れ、ちょっとした副収入になった。', income: 8, effects: { happy: [1, 2] } },
  { id: 'hobby_injury', kind: 'injury', text: '{hobby}の最中にけがをしてしまった。しばらく安静にした。', effects: { health: [-6, -3], happy: [-2, -1] } },
  { id: 'hobby_award', kind: 'award', minYears: 10, once: true, text: '{hobby}を{years}年続けたことが認められ、仲間から表彰された。', effects: { happy: [3, 4] } },
];
