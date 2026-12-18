// 出生環境・人物生成に使う定義。数値はゲーム用の暫定値。

export const REGIONS = [
  { id: 'urban', label: '都市部', income: 1.12, cost: 1.15, weight: { high: 45, mid: 35, low: 20 } },
  { id: 'suburb', label: '郊外', income: 1.0, cost: 1.0, weight: { high: 25, mid: 20, low: 15 } },
  { id: 'town', label: '地方都市', income: 0.92, cost: 0.9, weight: { high: 18, mid: 20, low: 20 } },
  { id: 'rural', label: '農村', income: 0.8, cost: 0.78, weight: { high: 12, mid: 25, low: 45 } },
];

export const PERSONALITIES = [
  { id: 'calm', label: 'おだやか' },
  { id: 'curious', label: '好奇心旺盛' },
  { id: 'careful', label: '慎重' },
  { id: 'cheerful', label: '明るい' },
  { id: 'diligent', label: 'まじめ' },
  { id: 'easygoing', label: 'マイペース' },
  { id: 'competitive', label: '負けず嫌い' },
  { id: 'kind', label: 'やさしい' },
  { id: 'friendly', label: 'ひとなつっこい' },
  { id: 'cool', label: 'クール' },
];

// 性格による行動効果のわずかな補正（タグ → 補正値）
export const PERSONALITY_BONUS = {
  curious: { study: 1 },
  diligent: { study: 1, work: 1 },
  cheerful: { social: 1 },
  friendly: { social: 1 },
  competitive: { exam: 3 },
  careful: { health: 1 },
  calm: { rest: 1 },
  kind: { love: 2 },
  easygoing: { rest: 1 },
  cool: {},
};

export const INVOLVEMENT = [
  { id: 'warm', label: '温かく見守る', start: { happy: 8, soc: 3 }, bonus: { social: 1 } },
  { id: 'education', label: '教育熱心', start: { int: 6, happy: -2 }, bonus: { study: 1 } },
  { id: 'free', label: '放任気味', start: { soc: 2, happy: 0 }, bonus: {} },
  { id: 'busy', label: '忙しくてすれ違いがち', start: { happy: -5, int: 0 }, bonus: {} },
];

export const GENDERS = [
  { id: 'm', label: '男性' },
  { id: 'f', label: '女性' },
];

// 名前の文化圏。国連の地域区分（reg_name）から選ぶ。名前はすべて架空の組み合わせ。
export const NAME_POOL_BY_REGION = {
  'Eastern Asia': 'ea',
  'South-Eastern Asia': 'sea',
  'Southern Asia': 'sa',
  'Central Asia': 'ca',
  'Western Asia': 'mena',
  'Northern Africa': 'mena',
  'Eastern Africa': 'af',
  'Middle Africa': 'af',
  'Southern Africa': 'af',
  'Western Africa': 'af',
  'Eastern Europe': 'eu',
  'Northern Europe': 'eu',
  'Southern Europe': 'eu',
  'Western Europe': 'eu',
  Caribbean: 'la',
  'Central America': 'la',
  'South America': 'la',
  'Northern America': 'en',
  'Australia/New Zealand': 'en',
  Melanesia: 'pac',
  Micronesia: 'pac',
  Polynesia: 'pac',
};

export const NAMES = {
  jp: {
    order: 'family-first',
    m: ['蒼', '湊', '陽翔', '蓮', '悠真', '大和', '健太', '翔', '隆之', '誠'],
    f: ['陽葵', '凛', '結衣', '芽依', '咲良', '美月', '彩花', '真由', '里奈', '千尋'],
    family: ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田'],
  },
  ea: {
    m: ['ウェイ', 'ハオ', 'ジュンホ', 'ミンジュン', 'ジエ', 'ソンミン', 'バト', 'チェン'],
    f: ['リン', 'メイ', 'ジウ', 'ソヨン', 'シャオユー', 'ハナ', 'ユナ', 'サラントヤ'],
    family: ['ワン', 'リー', 'チャン', 'キム', 'パク', 'チェ', 'リウ', 'ホアン'],
  },
  sea: {
    m: ['アリフ', 'ミン', 'ソムチャイ', 'ラファエル', 'ブディ', 'トゥアン', 'ハン', 'ジョセフ'],
    f: ['シティ', 'リン', 'ニッチャ', 'マリア', 'デウィ', 'マイ', 'アユ', 'グレース'],
    family: ['グエン', 'サントス', 'タン', 'ウォン', 'レイエス', 'スリヤ', 'ラーマン', 'ファム'],
  },
  sa: {
    m: ['アルジュン', 'ラフル', 'イムラン', 'ラージ', 'カビール', 'サンジャイ', 'ファイサル', 'アミット'],
    f: ['プリヤ', 'アーシャ', 'ファティマ', 'ディヤ', 'アニカ', 'ミーラ', 'サナ', 'カヴィヤ'],
    family: ['シャルマ', 'カーン', 'パテル', 'シン', 'ラオ', 'ホセイン', 'グプタ', 'ペレラ'],
  },
  ca: {
    m: ['アザマト', 'ティムール', 'ダニヤル', 'ルスタム', 'アリシェル', 'エルラン'],
    f: ['アイゲリム', 'ディナラ', 'マディナ', 'ザリナ', 'カミラ', 'アセル'],
    family: ['ヌルラノフ', 'カリモフ', 'ラヒモフ', 'アフメドフ', 'イスマイロフ', 'セリコフ'],
  },
  mena: {
    m: ['オマル', 'ユースフ', 'カリーム', 'エミル', 'ハサン', 'ダヴィド', 'サミール', 'アリ'],
    f: ['ライラ', 'ヌール', 'ゼイネプ', 'ヤスミン', 'マリアム', 'サラ', 'アミーラ', 'ハディージャ'],
    family: ['ハッダード', 'ユルマズ', 'マンスール', 'ナセル', 'カヤ', 'アッバース', 'サイード', 'ベン・アリ'],
  },
  af: {
    m: ['キマニ', 'チディ', 'タボ', 'クワメ', 'イブラヒム', 'ジョセフ', 'ムサ', 'テウォドロス'],
    f: ['アマニ', 'ンゴジ', 'ザネレ', 'アマ', 'ファトゥ', 'グレース', 'アイシャ', 'ヘレン'],
    family: ['オティエノ', 'オコンクォ', 'ンドロヴ', 'メンサー', 'ディアロ', 'ムワンギ', 'ケベデ', 'トラオレ'],
  },
  eu: {
    m: ['ルカ', 'ヤン', 'マッテオ', 'ルーカス', 'ミハイル', 'ノア', 'パブロ', 'エリアス'],
    f: ['エマ', 'アンナ', 'ソフィア', 'クララ', 'マルタ', 'リナ', 'ルシア', 'エレナ'],
    family: ['ミュラー', 'ロッシ', 'マルタン', 'ノヴァク', 'ガルシア', 'ヤンセン', 'イワノフ', 'ハンセン'],
  },
  la: {
    m: ['マテオ', 'サンティアゴ', 'ガブリエル', 'ディエゴ', 'ホセ', 'ルイス', 'カミロ', 'ミゲル'],
    f: ['ヴァレンティナ', 'イザベラ', 'カミラ', 'ルシア', 'マリアナ', 'ダニエラ', 'アナ', 'ガブリエラ'],
    family: ['シルバ', 'ゴンサレス', 'ロドリゲス', 'ペレイラ', 'ロペス', 'エルナンデス', 'ソウザ', 'トーレス'],
  },
  en: {
    m: ['リアム', 'イーサン', 'オリバー', 'ジェームズ', 'ノア', 'ルーカス', 'ジャック', 'ダニエル'],
    f: ['オリビア', 'エマ', 'アメリア', 'シャーロット', 'ミア', 'ハーパー', 'グレース', 'ゾーイ'],
    family: ['スミス', 'ジョンソン', 'ブラウン', 'ウィリアムズ', 'テイラー', 'ウィルソン', 'マーティン', 'リー'],
  },
  pac: {
    m: ['セミシ', 'イオアネ', 'ツイ', 'マヌ', 'ヴィリアミ', 'ケアヌ'],
    f: ['レイラニ', 'シナ', 'マラエア', 'アナ', 'ルセ', 'モアナ'],
    family: ['タウファ', 'ファレオロ', 'ナイカ', 'ヴァカ', 'トゥイラギ', 'ラトゥ'],
  },
};
