// 恋人・婚約者・配偶者との出来事（UAT3 016）。判定は engine/partnerEvents.js。
// 金額は日本基準のゲーム用暫定値（万円、物価係数を掛ける）。好意・信頼・幸福度の増減もゲーム用の値。
// 金額は万円の整数で管理しているため（家計の整合性の確認も万円単位）、「手料理 0.5万円」は 1万円とした（0円に丸めない）。
//
// 選択肢の tags（相手の好み PARTNER_TASTES と照らし合わせる）:
//   luxury 高い出費 / trip 旅行 / gift 贈り物 / home 家で過ごす・手料理 / letter 手紙・言葉 / surprise サプライズ / talk 話し合う / none 何もしない
// effects: affection 好意 / trust 信頼 / happy 本人の幸福度 / wish 結婚への気持ち（交際中）

// どの出来事にも無料の選択肢を1つ以上入れる（収入が少なくても関係を続けられる。tests/uat3.test.js で確認）

/** 選択で祝う記念日（交際・結婚の年数）。それ以外の年は短い文で知らせる */
export const ANNIV_MILESTONES = [1, 3, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

export const ANNIV_OPTIONS = [
  { id: 'dinner', label: '高級ディナー', cost: 3, tags: ['luxury'], effects: { affection: [3, 5], happy: [2, 3] } },
  { id: 'onsen', label: '温泉旅行', cost: 8, tags: ['trip', 'luxury'], effects: { affection: [4, 6], trust: [1, 2], happy: [3, 4] } },
  { id: 'gift', label: 'プレゼント', cost: 5, tags: ['gift'], effects: { affection: [3, 5], happy: [1, 2] } },
  { id: 'homemade', label: '手料理でお祝い', cost: 1, tags: ['home'], effects: { affection: [3, 5], trust: [1, 2], happy: [1, 2] } },
  { id: 'letter', label: '手紙を書く', cost: 0, tags: ['letter'], effects: { affection: [2, 4], trust: [2, 3], happy: [1, 1] } },
  { id: 'none', label: '特に何もしない', cost: 0, tags: ['none'], effects: { affection: [-3, -1], trust: [-1, 0] } },
];

/**
 * 相手の性格（data/world.js の PERSONALITIES）ごとの好み。同じ選択でも、性格で反応が変わる。
 * type: 画面に出す好みの呼び方 / likes: 喜ぶ tags / dislikes: 好まない tags
 * frugal: 貯金が少ないときの高い出費（luxury）を好まない（堅実） / noneOk: 何もしなくても気にしない
 */
export const PARTNER_TASTES = {
  kind: { type: '家庭的', likes: ['home', 'letter'], dislikes: [] },
  calm: { type: '家庭的', likes: ['home', 'talk'], dislikes: ['luxury'] },
  careful: { type: '堅実', likes: ['home', 'talk'], dislikes: [], frugal: true },
  diligent: { type: '堅実', likes: ['letter', 'talk'], dislikes: [], frugal: true },
  cheerful: { type: 'ロマンチスト', likes: ['letter', 'surprise', 'trip'], dislikes: ['none'] },
  friendly: { type: 'ロマンチスト', likes: ['trip', 'surprise', 'gift'], dislikes: ['none'] },
  curious: { type: '冒険好き', likes: ['trip', 'surprise'], dislikes: [] },
  competitive: { type: '特別感が好き', likes: ['luxury', 'gift'], dislikes: [] },
  cool: { type: 'さっぱり', likes: ['gift', 'talk'], dislikes: ['letter'], noneOk: true },
  easygoing: { type: 'マイペース', likes: ['home'], dislikes: [], noneOk: true },
};

export const TASTE_RULES = {
  like: { affection: 4, trust: 1 },
  dislike: { affection: -3 },
  /** 堅実な相手：貯金がこの額（万円・物価係数を掛ける）より少ないときの高い出費は逆効果 */
  frugalSavings: 100,
  frugal: { affection: -5, trust: -1 },
  /** 何もしなくても気にしない相手 */
  noneOk: { affection: 2, trust: 1 },
  /** 記念日以外の出来事が起きる確率（相手がいる年。年に1回まで、人間関係の枠を使う） */
  eventChance: 0.2,
  /** 記念日以外の年に、記念日を短い文で知らせる確率 */
  annivLineChance: 0.6,
};

const OK = { id: 'ok', label: 'そうしよう', tags: ['talk'], effects: { affection: [2, 3], trust: [1, 2], happy: [1, 2] } };

/**
 * 記念日以外の出来事。stages: 関係の段階 / minYears: 交際（結婚）からの年数 / once: 一度だけ / cooldown: 次に起きるまでの年数
 * minAge / maxAge: 本人の年齢 / options の cost は万円（物価係数を掛ける）
 * 住まい・転勤などは会話の出来事で、新しい仕組み（引っ越し・同居の管理）は作らない。
 */
export const PARTNER_EVENTS = [
  // 交際中
  { id: 'pe_birthday', stages: ['dating', 'married'], cooldown: 3, title: '{name}の誕生日', text: 'もうすぐ{name}の誕生日だ。どう祝う？', options: [
    { id: 'gift', label: 'プレゼントを贈る', cost: 3, tags: ['gift'], effects: { affection: [3, 5] } },
    { id: 'surprise', label: 'サプライズで祝う', cost: 2, tags: ['surprise'], effects: { affection: [3, 5], happy: [1, 2] } },
    { id: 'letter', label: 'メッセージカードを書く', cost: 0, tags: ['letter'], effects: { affection: [2, 3], trust: [1, 2] } },
  ] },
  { id: 'pe_christmas', stages: ['dating'], cooldown: 3, title: 'クリスマスの過ごし方', text: '{name}とクリスマスをどう過ごす？', options: [
    { id: 'dinner', label: 'レストランで食事', cost: 3, tags: ['luxury'], effects: { affection: [3, 4], happy: [2, 3] } },
    { id: 'home', label: '家でゆっくり過ごす', cost: 1, tags: ['home'], effects: { affection: [2, 4], trust: [1, 2], happy: [1, 2] } },
    { id: 'illumination', label: 'イルミネーションを見に行く', cost: 0, tags: ['surprise'], effects: { affection: [2, 3], happy: [1, 2] } },
  ] },
  { id: 'pe_first_trip', stages: ['dating'], once: true, title: '初めての二人旅', text: '{name}から「どこか旅行に行かない？」と誘われた。', options: [
    { id: 'trip', label: '一泊旅行に行く', cost: 5, tags: ['trip'], effects: { affection: [4, 6], trust: [2, 3], happy: [3, 4] } },
    { id: 'day', label: '日帰りで出かける', cost: 1, tags: ['home'], effects: { affection: [2, 4], happy: [1, 2] } },
    { id: 'later', label: '今回は見送る', cost: 0, tags: ['none'], effects: { affection: [-2, 0] } },
  ] },
  { id: 'pe_surprise', stages: ['dating', 'married'], cooldown: 4, title: 'ちょっとしたサプライズ', text: '{name}を喜ばせたい。何をする？', options: [
    { id: 'flowers', label: '花を贈る', cost: 1, tags: ['surprise', 'gift'], effects: { affection: [2, 4] } },
    { id: 'letter', label: '感謝の手紙を書く', cost: 0, tags: ['letter'], effects: { affection: [2, 3], trust: [2, 3] } },
    { id: 'none', label: '照れくさいのでやめておく', cost: 0, tags: ['none'], effects: {} },
  ] },
  { id: 'pe_meet_parents', stages: ['dating'], once: true, minYears: 2, title: '家族へのあいさつ', text: '{name}から「家族に会ってほしい」と言われた。', options: [
    { id: 'go', label: 'あいさつに行く', cost: 1, tags: ['talk'], effects: { affection: [3, 5], trust: [3, 5], wish: [8, 12] } },
    { id: 'later', label: 'もう少し先にしたい', cost: 0, tags: ['none'], effects: { trust: [-2, 0] } },
  ] },
  { id: 'pe_cohabit', stages: ['dating'], once: true, minYears: 2, minAge: 20, title: '一緒に暮らす話', text: '{name}と「一緒に住まない？」という話になった。（会話の出来事です。住まいの仕組みは変わりません）', options: [
    { ...OK, label: '前向きに考える', effects: { affection: [3, 4], trust: [2, 3], wish: [5, 8] } },
    { id: 'later', label: '今はまだ早い', tags: ['talk'], effects: { trust: [0, 1] } },
  ] },
  { id: 'pe_values', stages: ['dating', 'married'], cooldown: 5, title: '価値観の違い', text: '休日の過ごし方やお金の使い方で、{name}との考え方の違いに気づいた。', options: [
    { id: 'talk', label: 'じっくり話し合う', tags: ['talk'], effects: { trust: [2, 4], affection: [0, 2] } },
    { id: 'accept', label: '相手に合わせる', tags: ['home'], effects: { affection: [1, 3], happy: [-2, -1] } },
    { id: 'ignore', label: '気にしないことにする', tags: ['none'], effects: { trust: [-3, -1] } },
  ] },
  { id: 'pe_long_distance', stages: ['dating'], once: true, minYears: 1, title: '遠距離の相談', text: '{name}の仕事の都合で、しばらく離れて暮らすかもしれないと相談された。', options: [
    { id: 'support', label: '応援して、連絡を欠かさない', tags: ['letter', 'talk'], effects: { trust: [3, 5], affection: [1, 3] } },
    { id: 'visit', label: '会いに行く約束をする', cost: 3, tags: ['trip'], effects: { affection: [3, 5], trust: [2, 3] } },
    { id: 'worry', label: '不安だと伝える', tags: ['talk'], effects: { trust: [0, 2], affection: [-1, 1] } },
  ] },
  { id: 'pe_quarrel', stages: ['dating', 'married'], cooldown: 3, title: '{name}とけんか', text: 'ささいなことから、{name}とけんかになった。', makeup: true, options: [
    { id: 'apologize', label: '自分から謝る', tags: ['talk'], effects: { trust: [2, 4], affection: [1, 3] } },
    { id: 'treat', label: '好きなものをごちそうして仲直り', cost: 1, tags: ['gift'], effects: { affection: [2, 3] } },
    { id: 'wait', label: '少し時間をおく', tags: ['none'], effects: { affection: [-3, -1], trust: [-2, 0] } },
  ] },
  { id: 'pe_marriage_talk', stages: ['dating'], once: true, minYears: 2, minAge: 22, title: '結婚の話', text: '{name}と、将来の結婚について話す機会があった。', options: [
    { ...OK, label: '真剣に話し合う', effects: { trust: [3, 4], wish: [10, 15] } },
    { id: 'later', label: 'まだ考えられないと伝える', tags: ['talk'], effects: { wish: [-8, -4], trust: [0, 1] } },
  ] },
  // 婚約中
  { id: 'pe_ring', stages: ['engaged'], once: true, title: '婚約指輪', text: '{name}と婚約指輪を見に行った。', options: [
    { id: 'ring', label: '指輪を贈る', cost: 30, tags: ['luxury', 'gift'], effects: { affection: [4, 6], happy: [2, 3] } },
    { id: 'simple', label: 'シンプルな指輪にする', cost: 10, tags: ['gift'], effects: { affection: [3, 4], happy: [1, 2] } },
    { id: 'small', label: '指輪の代わりに記念の品を選ぶ', cost: 2, tags: ['home'], effects: { affection: [2, 3], trust: [1, 2] } },
    { id: 'letter', label: '指輪はあとにして、手紙で気持ちを伝える', cost: 0, tags: ['letter'], effects: { affection: [1, 3], trust: [1, 2] } },
  ] },
  { id: 'pe_wedding', stages: ['engaged'], once: true, title: '結婚式の相談', text: '{name}と結婚式をどうするか話し合った。', options: [
    { id: 'big', label: '友人も招いて式を挙げる', cost: 150, tags: ['luxury'], effects: { affection: [3, 5], happy: [3, 4], soc: [1, 2] } },
    { id: 'family', label: '家族だけで小さく挙げる', cost: 40, tags: ['home'], effects: { affection: [3, 4], happy: [2, 3] } },
    { id: 'photo', label: '写真だけ撮る', cost: 10, tags: ['home'], effects: { affection: [2, 3], happy: [1, 2] } },
    { id: 'none', label: '式は挙げない', cost: 0, tags: ['none'], effects: {} },
  ] },
  { id: 'pe_families', stages: ['engaged'], once: true, title: '両家の顔合わせ', text: 'お互いの家族が初めて顔を合わせることになった。', options: [
    { id: 'dinner', label: '料亭で食事会をする', cost: 5, tags: ['luxury'], effects: { trust: [3, 4], affection: [1, 2] } },
    { id: 'home', label: '実家に集まる', cost: 1, tags: ['home'], effects: { trust: [3, 4], affection: [1, 2] } },
    { id: 'call', label: 'まずはオンラインであいさつする', cost: 0, tags: ['talk'], effects: { trust: [1, 3] } },
  ] },
  { id: 'pe_honeymoon', stages: ['engaged'], once: true, title: '新婚旅行の相談', text: '新婚旅行の行き先を{name}と相談した。', options: [
    { id: 'abroad', label: '海外へ行く', cost: 60, tags: ['trip', 'luxury'], effects: { affection: [4, 6], happy: [3, 4] } },
    { id: 'domestic', label: '国内の温泉へ行く', cost: 15, tags: ['trip'], effects: { affection: [3, 5], happy: [2, 3] } },
    { id: 'later', label: '落ち着いてから考える', cost: 0, tags: ['none'], effects: {} },
  ] },
  // 結婚
  { id: 'pe_couple_trip', stages: ['married'], cooldown: 4, title: '夫婦旅行', text: '{name}と久しぶりに旅行の計画を立てた。', options: [
    { id: 'trip', label: '旅行に行く', cost: 10, tags: ['trip'], effects: { affection: [3, 5], happy: [3, 4] } },
    { id: 'near', label: '近場で一日過ごす', cost: 1, tags: ['home'], effects: { affection: [2, 3], happy: [1, 2] } },
    { id: 'skip', label: '今年は見送る', cost: 0, tags: ['none'], effects: {} },
  ] },
  { id: 'pe_chores', stages: ['married'], cooldown: 6, title: '家事の分担', text: '家事の分担について、{name}と話し合うことになった。', options: [
    { id: 'share', label: '半分ずつ分担する', tags: ['talk'], effects: { trust: [3, 4], affection: [1, 2] } },
    { id: 'more', label: '自分が多めに引き受ける', tags: ['home'], effects: { affection: [3, 4], happy: [-2, -1] } },
    { id: 'leave', label: '今のままでいいと言う', tags: ['none'], effects: { trust: [-3, -1] } },
  ] },
  { id: 'pe_dual_income', stages: ['married'], once: true, title: '共働きの相談', text: '{name}と、これからの働き方について話し合った。', options: [
    { id: 'both', label: '二人とも働き続ける', tags: ['talk'], effects: { trust: [2, 3] } },
    { id: 'support', label: '相手のやりたいことを応援する', tags: ['talk'], effects: { affection: [2, 4], trust: [2, 3] } },
  ] },
  { id: 'pe_money', stages: ['married'], cooldown: 6, title: 'お金の使い方', text: '大きな買い物をめぐって、{name}と意見が分かれた。', options: [
    { id: 'save', label: '貯金を優先する', tags: ['talk'], effects: { trust: [1, 3] } },
    { id: 'buy', label: '思い切って買う', cost: 20, tags: ['luxury'], effects: { happy: [2, 3], affection: [0, 2] } },
    { id: 'talk', label: '家計を一緒に見直す', tags: ['talk'], effects: { trust: [2, 4] } },
  ] },
  { id: 'pe_transfer', stages: ['married'], once: true, minAge: 25, maxAge: 60, title: '転勤の話', text: '{name}の職場で転勤の話が出ている。（会話の出来事です。住む地域は変わりません）', options: [
    { id: 'together', label: 'ついて行くつもりだと伝える', tags: ['talk'], effects: { affection: [3, 5], trust: [2, 3] } },
    { id: 'single', label: '単身赴任を勧める', tags: ['talk'], effects: { trust: [0, 2], affection: [-2, 0] } },
  ] },
  { id: 'pe_rut', stages: ['married'], once: true, minYears: 7, title: '倦怠期', text: '最近、{name}との会話が減っている気がする。', options: [
    { id: 'date', label: '久しぶりにデートに誘う', cost: 2, tags: ['surprise'], effects: { affection: [4, 6], happy: [1, 2] } },
    { id: 'talk', label: '素直に気持ちを話す', tags: ['talk'], effects: { trust: [3, 5], affection: [1, 3] } },
    { id: 'none', label: 'そのうち元に戻ると思う', tags: ['none'], effects: { affection: [-4, -2] } },
  ] },
  { id: 'pe_shared_hobby', stages: ['married', 'dating'], once: true, minYears: 2, title: '二人の新しい趣味', text: '{name}と一緒にできる趣味を探してみることにした。', options: [
    { id: 'try', label: '一緒に始めてみる', cost: 2, tags: ['home', 'trip'], effects: { affection: [3, 5], happy: [2, 3] } },
    { id: 'own', label: 'それぞれの趣味を大切にする', tags: ['talk'], effects: { trust: [1, 2] } },
  ] },
  { id: 'pe_retire_talk', stages: ['married'], once: true, minAge: 55, title: '老後の話', text: '{name}と、仕事を引退したあとの暮らしについて話した。', options: [
    { ...OK, label: 'ゆっくり計画を立てる', effects: { trust: [3, 4], happy: [1, 2] } },
    { id: 'travel', label: '二人で旅行する夢を語る', tags: ['trip'], effects: { affection: [2, 4], happy: [2, 3] } },
  ] },
];

/** 記念日以外の年に出す短い文（選択なし） */
export const ANNIV_LINES = {
  dating: '{name}と交際{years}周年を迎えた。',
  married: '{name}との結婚{years}周年を迎えた。',
};
/** けんかのあとの仲直り（短い文） */
export const MAKEUP_LINE = '{name}と仲直りした。';
