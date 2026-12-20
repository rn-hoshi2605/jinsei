// 年末のランダムイベント。年0〜1件。行動回数を消費しない。
// when: 発生条件（engine/conditions.js）。weight: 抽選の重み。once: 一生に一度だけ。
// effects: 自動で反映する変化。choices があれば進行を止めてプレイヤーが選ぶ。
// 特殊効果キー（engine/events.js が解釈）:
//   ill, cure, moveRegion, layoff, rankUp, salaryMult, bonus(年収に対する割合),
//   partnerAffection, partnerTrust, endPartner, retire, addAcquaintance, parentCare, marry
// 文中の {partner} は相手の名前、{parent} は該当する親の呼び名に置き換わる。

export const EVENTS = [
  // 子ども時代
  { id: 'family_move', title: '家族が引っ越した', text: '親の都合で、家族そろって別の町へ引っ越した。', when: { maxAge: 15 }, weight: 4, effects: { moveRegion: true, soc: [-3, -1], happy: [-2, 1] } },
  { id: 'best_friend', title: '親友ができた', text: '何でも話せる友だちができた。', when: { minAge: 6, maxAge: 17 }, weight: 6, once: true, effects: { soc: [3, 5], happy: [3, 5] } },
  { id: 'school_award', title: '学校で表彰された', text: '作文が学校で表彰された。', when: { minAge: 7, maxAge: 17, student: true, minInt: 55 }, weight: 4, effects: { happy: [3, 5], int: [1, 2] } },
  {
    id: 'school_trouble', title: '人間関係で悩んだ', text: 'クラスの人間関係がうまくいかず、学校に行くのがつらい日が続いた。', when: { minAge: 8, maxAge: 17, student: true }, weight: 4,
    choices: [
      { id: 'talk', label: '先生や家族に相談する', effects: { happy: [-1, 1], soc: [1, 2] }, text: '相談したことで、少し気持ちが楽になった。' },
      { id: 'alone', label: '一人で乗り切る', effects: { happy: [-5, -3], int: [0, 2] }, text: '一人で抱えこんだまま、しばらく元気が出なかった。' },
    ],
  },

  // 共通
  { id: 'cold', title: '体調を崩した', text: 'ひどい風邪をひいて、しばらく寝こんだ。', when: {}, weight: 5, effects: { health: [-4, -2] } },
  { id: 'injury', title: 'けがをした', text: '転んで足をけがした。', when: { minAge: 4 }, weight: 3, effects: { health: [-7, -4], happy: [-2, 0] } },
  { id: 'small_prize', title: '懸賞が当たった', text: '応募していた懸賞で商品券が当たった。', when: { minAge: 12 }, weight: 2, effects: { income: 5, happy: [2, 3] } },
  {
    id: 'illness', title: '病気が見つかった', text: '健康診断で病気が見つかった。', when: { minAge: 25, ill: false }, weight: 3, healthWeighted: true,
    effects: { ill: true, health: [-12, -8] },
    choices: [
      { id: 'rest', label: '治療と休養に専念する', effects: { health: [3, 5], happy: [-2, 0], money: -15 }, text: '仕事や予定を減らし、治療に専念した。', note: '治療費として15万円（物価係数込み）を払う' },
      { id: 'push', label: '様子を見ながら今の生活を続ける', effects: { health: [-4, -2] }, text: 'これまで通りの生活を続けた。' },
    ],
  },

  // 仕事
  { id: 'work_bonus', title: '臨時ボーナスが出た', text: '会社の業績がよく、臨時ボーナスが支給された。', when: { working: true }, weight: 4, effects: { bonus: 0.08, happy: [2, 3] } },
  {
    id: 'promotion_offer', title: '昇進の打診があった', text: '上司から、次の役職に就かないかと声をかけられた。', when: { working: true, minYearsInJob: 3, maxRank: 2 }, weight: 3,
    choices: [
      { id: 'accept', label: '引き受ける', effects: { rankUp: 1, happy: [1, 3] }, text: '役職が上がり、年収も上がった。' },
      { id: 'decline', label: '今の立場を続ける', effects: { happy: [0, 1] }, text: '打診を断り、今の立場で働き続けることにした。' },
    ],
  },
  {
    id: 'layoff', title: '退職を勧められた', text: '勤務先の業績が悪化し、希望退職者の募集が始まった。', when: { working: true, minAge: 25 }, weight: 2,
    choices: [
      { id: 'leave', label: '退職に応じる', effects: { layoff: true, happy: [-3, -1] }, text: '退職金を受け取って退職した。', note: '年収の3割ほどの退職金を受け取り、無職になる' },
      { id: 'stay', label: '会社に残る', effects: { salaryMult: 0.9, happy: [-2, 0] }, text: '会社に残ったが、年収は1割下がった。' },
    ],
  },
  {
    id: 'retire_age', title: '定年を迎えた', text: '勤務先の定年の年齢になった。', when: { employed: true, minAge: 65 }, weight: 30, once: true,
    choices: [
      { id: 'retire', label: '定年退職する', effects: { retire: true, happy: [1, 3] }, text: '長年の仕事に区切りをつけた。' },
      { id: 'continue', label: '働き続ける', effects: { salaryMult: 0.8 }, text: '条件を見直して働き続けることにした。年収は2割下がった。' },
    ],
  },

  // 人間関係
  { id: 'old_friend', title: '旧友と再会した', text: '昔の友人と偶然再会し、新しい知り合いを紹介された。', when: { minAge: 20 }, weight: 3, effects: { happy: [2, 4], addAcquaintance: true } },
  {
    id: 'partner_trouble', title: '{partner}とすれ違った', text: '忙しさから、{partner}との会話が減っていた。', when: { relationship: 'any' }, weight: 4,
    choices: [
      { id: 'talk', label: 'ゆっくり話し合う', effects: { partnerTrust: 8, partnerAffection: 3, happy: [0, 2] }, text: '話し合ううちに、お互いの考えがわかってきた。' },
      { id: 'distance', label: 'しばらく距離を置く', effects: { partnerAffection: -10, partnerTrust: -5 }, text: '少し距離を置いた。関係は冷えこんでいる。' },
    ],
  },
  {
    id: 'partner_leaves', title: '{partner}から別れを切り出された', text: '{partner}は、関係を終わりにしたいと言った。', when: { relationship: 'any', partnerLowAffection: true }, weight: 40,
    choices: [
      { id: 'accept', label: '受け入れる', effects: { endPartner: true, happy: [-6, -3] }, text: '話し合いのうえ、関係を終えた。' },
      { id: 'repair', label: 'もう一度話し合いたいと伝える', lottery: 'repair', effects: {}, text: '' },
    ],
  },

  {
    id: 'partner_proposes', title: '{partner}からプロポーズされた', text: '{partner}から「結婚してほしい」と言われた。', when: { relationship: 'dating', partnerProposes: true }, weight: 25,
    choices: [
      { id: 'yes', label: '受ける', effects: { marry: true, happy: [5, 8] }, text: '申し出を受け、婚約した。来年の年末に結婚する。' },
      { id: 'no', label: '断る', effects: { partnerAffection: -8, happy: [-2, 0] }, text: '今は結婚しないと伝えた。交際は続いている。' },
    ],
  },

  // 家族
  {
    id: 'parent_ill', title: '{parent}の体調が悪くなった', text: '{parent}が入院することになった。', when: { parentAgeAtLeast: 60 }, weight: 4,
    choices: [
      { id: 'care', label: '時間をつくって看病する', effects: { parentCare: true, happy: [-2, 0], soc: [0, 1], health: [-2, 0] }, text: '何度も病院に通い、そばで過ごした。' },
      { id: 'money', label: '費用を援助する', effects: { money: -20 }, text: '入院費の一部を援助した。', note: '20万円（物価係数込み）を払う', when: { minAge: 18 } },
      { id: 'leave', label: '家族に任せる', effects: { happy: [-1, 0] }, text: 'ほかの家族に任せることにした。' },
    ],
  },
];

export function eventById(id) {
  return EVENTS.find((e) => e.id === id) || null;
}
