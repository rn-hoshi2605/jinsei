// 人間関係・恋愛のマスタ。確率・しきい値・待ち年数と、出会いのきっかけ、相手からの働きかけの文。
// 判定は engine/romance.js（関係の変化）と engine/relations.js（出会い・相手からの働きかけ）が行う。
// 恋愛・結婚の成否に年収・資産・就業・学歴は使わない（好意・信頼・相性・交流の履歴だけで決める）。
// 数値はすべてゲーム用の暫定値。

export const ROMANCE = {
  /** 何もしなくても、その年に自然な出会いがある確率（基本） */
  encounterBase: 0.16,
  /** 対人能力50を超えた1点あたりの加算 */
  encounterSocW: 0.003,
  /** 生活方針が「交流」のときの加算 */
  encounterPolicySoc: 0.08,
  /** その年の選択枠を人間関係の出来事に使う確率（残りは場面イベント・ランダムイベントに回す。恋愛が他を圧迫しないように） */
  relationSlotChance: 0.5,
  /** 相手からの働きかけ（誘い・告白など）がある確率（relationSlotChance に当たった年のうち） */
  approachBase: 0.5,
  /** 交際相手からのプロポーズ：交際年数・好意・結婚願望の目安と、その年に起きる確率 */
  proposeMinYears: 2,
  proposeAffection: 60,
  proposeWish: 40,
  proposeChance: 0.45,
  /** 誘い（食事・遊び）が来る好意の目安（友人・親友から） */
  inviteAffection: 35,
  /** 交際中・結婚中の二人の出来事（通常イベント）がある確率 */
  coupleLineChance: 0.55,
  /** 人間関係の出来事（選択つき）を出す最低年齢 */
  relationMinAge: 3,
  /** 恋愛の出会いを扱う最低年齢（これ未満は友人だけ） */
  romanceMinAge: 13,
  /** 成人向けの出会い（合コン・マッチングアプリなど）の最低年齢 */
  adultMinAge: 20,
  /** 断った相手から再び働きかけがあるまでの年数 */
  declineCooldown: 3,
  /** 同じ人からの働きかけの間隔（年） */
  approachCooldown: 1,
  /** 友人になる信頼の目安 */
  friendTrust: 35,
  /** 親友になる信頼・好意の目安 */
  closeTrust: 65,
  closeAffection: 55,
  /** 相手から告白される好意の目安 */
  confessAffection: 62,
  /** 相手から食事・デートに誘われる好意の目安 */
  dateAffection: 45,
  /** 別れた相手から復縁を求められる好意の目安と、別れてからの最短年数 */
  reconcileAffection: 50,
  reconcileMinYears: 1,
  /** 婚約から結婚までの年数（婚約した翌年の年末に結婚） */
  engagementYears: 1,
  /** 一緒に過ごさなかった年に冷める量 */
  drift: { married: 1, dating: 2, engaged: 1, close: 1, friend: 2, acquaintance: 3 },
  /** 年齢による出会いやすさ（[この年齢まで, 倍率]）。自然な出会いの確率に掛ける */
  encounterAgeCurve: [[17, 1], [34, 1.3], [49, 1], [64, 0.7], [200, 0.5]],
  /** 年齢による恋愛の働きかけ（デート・告白）の起こりやすさ（[この年齢まで, 確率]）。若い世代ほど起きやすい */
  romanceAgeCurve: [[12, 0], [17, 0.6], [34, 1], [44, 0.7], [59, 0.4], [200, 0.2]],
  /** 毎年顔を合わせる場（同じ学校・職場など）で出会った相手は、冷めずに自然に仲良くなる */
  sharedPlaces: ['classmate', 'club', 'circle', 'school_mate', 'part_time', 'workplace', 'hobby', 'neighbor'],
  /** そのときの1年の変化：好意 +（base + 相性×compatW）、信頼 +trust */
  sharedGain: { base: 1, compatW: 0.05, trust: 4 },
  /** 二人の出来事があった年に上がる相手の好意 */
  coupleAffection: 3,
  /** 好意がこれを下回った知人・友人は疎遠になる */
  driftAwayAffection: 8,
  /** 告白の成功確率の式（相手の好意・信頼・本人の対人能力）*/
  confess: { affectionW: 0.6, trustW: 0.3, socW: 0.1, base: -15, max: 95 },
  /** 相手からの告白・プロポーズを承諾したときに上がる幸福度 */
  acceptHappy: { dating: [4, 6], engaged: [5, 8] },
};

/**
 * 出会いのきっかけ。when は engine/conditions.js の条件。
 * ageGap: 相手の年齢の幅（本人の年齢 ± ）/ minPartnerAge: 相手の最低年齢 / romance: 恋愛に発展しうるか
 * text の {name} は相手の名前。
 */
export const ENCOUNTERS = [
  { id: 'classmate', label: '学校の同級生', when: { student: true, maxAge: 18 }, ageGap: 0, weight: 5, romance: true, text: '同じクラスの{name}と話すようになった。' },
  { id: 'club', label: '部活動', when: { student: true, minAge: 12, maxAge: 18 }, ageGap: 1, weight: 3, romance: true, text: '部活動で{name}と一緒に練習するようになった。' },
  { id: 'circle', label: '大学のサークル', when: { school: 'university' }, ageGap: 2, weight: 5, romance: true, text: 'サークルの集まりで{name}と知り合った。' },
  { id: 'school_mate', label: '学校の仲間', when: { school: ['vocational', 'nursing', 'care_course'] }, ageGap: 3, weight: 4, romance: true, text: '同じ学校の{name}と実習で組むことになった。' },
  { id: 'part_time', label: 'アルバイト先', when: { partTime: true }, ageGap: 4, weight: 4, romance: true, text: 'アルバイト先で{name}と同じシフトになった。' },
  { id: 'workplace', label: '職場', when: { working: true, partTime: false }, ageGap: 8, weight: 5, romance: true, text: '職場で{name}と一緒に仕事をすることになった。' },
  { id: 'friend_intro', label: '友人の紹介', when: { minAge: 16 }, ageGap: 5, weight: 3, romance: true, text: '友人に誘われた集まりで、{name}を紹介された。' },
  { id: 'goukon', label: '合コン', when: { minAge: 20, maxAge: 45 }, ageGap: 5, weight: 2, romance: true, adult: true, text: '友人に誘われた飲み会で、{name}と知り合った。' },
  { id: 'app', label: 'マッチングアプリ', when: { minAge: 20, maxAge: 60 }, ageGap: 7, weight: 2, romance: true, adult: true, text: 'マッチングアプリで{name}とやり取りが始まった。' },
  { id: 'travel', label: '旅行先', when: { minAge: 18, traveledRecently: true }, ageGap: 8, weight: 4, romance: true, text: '旅行先で、{name}と偶然話が弾んだ。' },
  { id: 'hobby', label: '趣味・習い事', when: { minAge: 16, hasContract: true }, ageGap: 10, weight: 4, romance: true, text: '習い事の教室で{name}と顔なじみになった。' },
  { id: 'chance', label: '偶然の出会い', when: { minAge: 13 }, ageGap: 8, weight: 2, romance: true, text: '思いがけない場所で、{name}と知り合った。' },
  { id: 'neighbor', label: '近所', when: { maxAge: 12 }, ageGap: 1, weight: 3, romance: false, text: '近所に住む{name}と遊ぶようになった。' },
];

/** 「出会いを探す」行動で選ばれるきっかけ（成人） */
export const SEEK_ENCOUNTERS = ['friend_intro', 'goukon', 'app', 'chance'];

/** 出会いの年表・自伝の文 */
export const MET_TEXT = (label, name, age) => `${label}で${name}（${age}歳）と出会った。`;

/** 関係の段階の表示名（person.status） */
export const STATUS_LABEL = {
  acquaintance: '知人', friend: '友人', close: '親友', dating: '交際中', engaged: '婚約中', married: '配偶者',
  ex: '元恋人', divorced: '元配偶者', widowed: '死別', drifted: '疎遠', exfiance: '元婚約者',
};

/** 人物タブのカテゴリ（上から順に表示。該当者がいなければ出さない） */
export const PEOPLE_GROUPS = [
  { id: 'partner', label: '配偶者・恋人' },
  { id: 'crush', label: '気になる人' },
  { id: 'close', label: '親友' },
  { id: 'friend', label: '友人' },
  { id: 'acquaintance', label: '知人' },
  { id: 'past', label: '過去の恋人・配偶者', collapsed: true },
];

/**
 * 相手からの働きかけ。年末の選択（年に1回まで）として出す。
 * 承諾していない交際・婚約・結婚は成立させない。
 */
export const APPROACHES = {
  invite: {
    title: '{name}から誘われた', text: '{name}から「今度一緒にごはんに行かない？」と連絡が来た。',
    options: [
      { id: 'go', label: '一緒に出かける', note: '関係が深まる' },
      { id: 'decline', label: '今回は断る', note: '関係はそのまま' },
    ],
  },
  date: {
    title: '{name}からデートに誘われた', text: '{name}から、二人で出かけないかと誘われた。',
    options: [
      { id: 'go', label: 'デートに行く', note: '好意と信頼が深まる' },
      { id: 'friend', label: '友人として遊びに行く', note: '友人として仲良くなる' },
      { id: 'decline', label: '断る', note: 'しばらく誘いはなくなる' },
    ],
  },
  confess: {
    title: '{name}から告白された', text: '{name}から「付き合ってください」と気持ちを伝えられた。',
    options: [
      { id: 'accept', label: '付き合う', note: '交際が始まる' },
      { id: 'hold', label: '少し考えさせてほしいと伝える', note: '保留。関係はそのまま' },
      { id: 'decline', label: '断る', note: '友人として関係は続く（しばらく告白はない）' },
    ],
  },
  propose: {
    title: '{name}からプロポーズされた', text: '{name}から「結婚してほしい」と言われた。',
    options: [
      { id: 'accept', label: '受ける', note: '婚約し、翌年の年末に結婚する' },
      { id: 'hold', label: '少し考えたいと伝える', note: '保留。交際は続く' },
      { id: 'decline', label: '断る', note: '交際は続く（しばらくプロポーズはない）' },
    ],
  },
  reconcile: {
    title: '{name}から復縁を求められた', text: '以前付き合っていた{name}から「もう一度やり直したい」と連絡が来た。',
    options: [
      { id: 'accept', label: 'もう一度付き合う', note: '交際を再開する' },
      { id: 'decline', label: '断る', note: 'しばらく連絡はなくなる' },
    ],
  },
  encounter: {
    title: '新しい出会い', text: '{context}',
    options: [
      { id: 'contact', label: '連絡先を交換する', note: '知人になる' },
      { id: 'invite', label: '積極的に食事に誘う', note: '好意が上がり、気になる人になる', romance: true },
      { id: 'friend', label: '友人として仲良くなる', note: '友人になる' },
      { id: 'none', label: '特に何もしない', note: 'この出会いはここまで' },
    ],
  },
};

/** 交際中・結婚中の二人の出来事（通常イベント。選択なし）。{name} は相手 */
export const COUPLE_LINES = {
  dating: [
    '{name}と夜遅くまで電話をした。', '{name}と映画を観に行った。', '{name}の誕生日を一緒に祝った。',
    '{name}と初めて二人で遠出した。', '{name}とささいなことで言い合いになり、すぐに仲直りした。', '{name}の友人たちに紹介された。',
  ],
  engaged: ['{name}と結婚式の準備を進めた。', '{name}と新居の候補を見に行った。'],
  married: [
    '{name}と家事の分担を見直した。', '結婚記念日に{name}と食事に出かけた。', '{name}と休日に近所を散歩した。',
    '{name}と将来の暮らしについて話し合った。', '{name}と久しぶりに旅行の計画を立てた。', '{name}の体調を気づかい、早めに休ませた。',
  ],
};

/** 友人・親友との出来事（通常イベント）。{name} は相手 */
export const FRIEND_LINES = ['{name}から近況の連絡が来た。', '{name}と久しぶりに食事をした。', '{name}の悩みを聞いた。', '{name}と休日に出かけた。'];
