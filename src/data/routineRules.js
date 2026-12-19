// 自動進行（生活方針）と場面イベントのルール表。
// 文言の一覧は kidsList.js / eventsList.js、ここには「どれをいつ出し、どの能力に効くか」だけを置く。
// 判定は engine/routine.js と engine/conditions.js が行う。

/** 生活方針（UI表示名） */
export const POLICIES = { balance: 'バランス', int: '学習', sport: '運動', soc: '交流', art: '芸術' };

/** 生活方針で伸ばせる4能力 */
export const POLICY_SKILLS = ['int', 'sport', 'soc', 'art'];

/** 子どもの自由時間（kidsList.js のカテゴリ名 → 伸びる能力。happy は幸福度） */
export const KIDS_CATEGORY_SKILL = {
  '本・漫画を読む': 'int',
  '図鑑・地図を眺める': 'int',
  'テレビ・映画を見る': 'art',
  'ネット動画を見る': 'int',
  '音楽を聴く': 'art',
  '歌う・演奏する': 'art',
  '絵・デザイン': 'art',
  '工作・手芸': 'art',
  '積み木・おもちゃ': 'int',
  '空想・ごっこ遊び': 'soc',
  'パズル・頭を使う遊び': 'int',
  'デジタルゲーム': 'int',
  '公園・外遊び': 'sport',
  'スポーツ': 'sport',
  '自然・生き物': 'int',
  '友達と遊ぶ': 'soc',
  '家族と遊ぶ': 'soc',
  '料理・暮らし': 'int',
  'お出かけ': 'soc',
  '休息・一人の時間': 'happy',
};

/** 子どもの自由時間の最低年齢（文言にキーワードを含むもの。上から順に判定、該当なしは KIDS_DEFAULT_MIN_AGE） */
export const KIDS_MIN_AGE = [
  { age: 10, keywords: ['小説', '推理', 'バンド', 'TikTok', '作曲', '間取り', '将棋'] },
  { age: 7, keywords: ['漫画', '地図', '動画', '料理', '手紙', '日記'] },
];
export const KIDS_DEFAULT_MIN_AGE = 4;
/** 自由時間の活動を選ぶ上限年齢（これを超えると DAILY の文言） */
export const KIDS_MAX_AGE = 12;
/** 家族が全員亡くなっているときは選ばない活動のキーワード */
export const KIDS_NEEDS_FAMILY = ['家族'];

/** 13歳以上の日課（能力ごと） */
export const DAILY = {
  int: ['興味のある分野の本を読んだ。', '新しい言葉をノートに書き留めた。'],
  sport: ['走るフォームを練習した。', 'ボールを投げる練習をした。'],
  soc: ['顔なじみと近況を話した。', '初対面の人と話が弾んだ。'],
  art: ['お気に入りの曲を練習した。', '街の風景をスケッチした。'],
};

/** 生活方針が反映される最低年齢 */
export const ROUTINE_MIN_AGE = 4;
/** 方針以外の能力が伸びる確率（バランス以外のとき） */
export const ROUTINE_OFF_POLICY = 0.2;
/** 年末に場面イベントが出る確率（通常のランダムイベントの代わり） */
export const SCENE_CHANCE = 0.29;
/** 場面イベントで選んだ行動による能力の上昇量 */
export const SCENE_GAIN = 2;

/**
 * 場面イベントの発生条件（engine/conditions.js の when）。
 * 最低年齢は eventsList.js の「目安 N歳〜」を使う。ここに無い場面は出さない。
 * 未記録の事実（同居、子どもの有無、留学先など）を前提とする場面は載せていない。
 */
export const SCENE_RULES = {
  E102: { maxAge: 6 },
  E103: { maxAge: 10, livingParent: true },
  E104: { maxAge: 12 },
  E105: { student: true, maxAge: 18 },
  E106: { student: true, maxAge: 18, maxStat: { int: 45 } },
  E107: { student: true, maxAge: 18 },
  E108: { student: true, maxAge: 18 },
  E109: { student: true, maxAge: 18 },
  E110: { student: true, maxAge: 18 },
  E111: { student: true, maxAge: 18 },
  E112: {},
  E113: { student: true, maxAge: 18 },
  E119: { working: true },
  E120: { working: true },
  E121: { working: true, maxStat: { happy: 49 } },
  E124: { joblessAdult: true },
  E125: { maxAge: 17, relationship: 'none' },
  E127: { partnerLowAffection: true },
  E129: { relationship: 'dating' },
  E130: { relationship: 'any' },
  E135: { minAge: 35, parentAgeAtLeast: 75 },
  E137: { maxAge: 17 },
  E138: { maxSavings: -1, minAge: 18 },
  E139: { minSavings: 100 },
  E140: { minSavings: 250 },
  E145: { maxStat: { health: 59 } },
  E146: { notPolicy: 'sport' },
  E147: { maxStat: { happy: 44 } },
  E148: { working: true },
  E149: {},
  E150: { policy: 'art' },
  E151: { policy: 'sport' },
  E152: { minSavings: 80 },
  E153: {},
  E154: {},
  E156: { recentLoss: true },
  E157: { working: true },
  E158: { retired: true },
  E159: {},
  E160: {},
};

/** 場面イベントの選択肢 → 伸びる能力（文言のキーワード。上から順に判定、該当なしは happy） */
export const SCENE_CHOICE_SKILLS = [
  { key: 'art', keywords: ['ピアノ', '歌', '絵画', '楽器', '音楽', '描', 'バイオリン', '写真', 'バレエ', '作品', 'ギター', '縫', '飾り', '演じ', '劇'] },
  { key: 'sport', keywords: ['サッカー', '運動', '泳', '走', 'ダンス', '自転車', '空手', '縄跳び', 'ボール', 'スポーツ', '歩', 'バスケ', '鬼ごっこ'] },
  { key: 'soc', keywords: ['話', '友', '家族', '誘', '聞', '謝', '伝', '紹介', '相談', '声をかけ', '挨拶'] },
  { key: 'int', keywords: ['読', '学', '調べ', '研究', '勉強', '計算', '英会話', 'そろばん', '解き直', '洗い出', '比べ', '一覧'] },
];
