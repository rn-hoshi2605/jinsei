// 資格・試験のマスタ（UAT3 019）。判定は engine/quals.js。
// 金額は日本基準のゲーム用暫定値（万円、物価係数を掛ける）。確率・補正もゲーム用の値で、実際の合格率・統計ではない。
// 各資格は QUAL_DEFAULTS を既定値とし、必要な項目だけ上書きする。IDは保存データ（player.quals）から参照されるので変えない。
// 旧版のID：nurse（看護師）、bookkeeping（日商簿記2級。v1.0 の「簿記資格」）、care（介護福祉士。養成課程の修了で取得）。
//
// 項目:
//   cat 分類 / type 'pass'（合否）または 'score'（スコア制）/ diff 難易度 1〜5（QUAL_DIFFICULTY）
//   examFee 受験費用 / schoolFee 資格スクールの年間費用 / minAge 受験できる年齢
//   req 受験条件 { edu: 最低学歴, course: { school | major } 修了が必要な教育課程, quals: [前提資格], anyOf: [条件, ...] いずれか }
//   stat 関連能力 / majors 有利な学部・学科 / related 有利な保有資格
//   jobs 関連職業 { cats: 職業分類, titles: 職業名 } / required 資格がないと就けない職業名
//   offerBonus 関連職業の内定確率への加点 / salaryBonus 関連職業の年収の割増（0.05＝5％）
//   viaCourse: 教育課程の修了で受験する（卒業の年末に自動で受験。不合格なら、あとから受け直せる）
//   courseOnly: 教育課程の修了だけで取得（試験なし）
//   noSchool: スクール・独学の学習がない（受験のみ） / adj: 試験ごとの合格確率の補正
//   score: スコア制の設定 { min, max, step, pass（「取得」とみなすスコア）, mean, intW, studyW, sd }

export const QUAL_CATEGORIES = [
  { id: 'lang', label: '語学' },
  { id: 'acct', label: '会計・財務' },
  { id: 'law', label: '法律・不動産' },
  { id: 'it', label: 'IT' },
  { id: 'fin', label: '金融' },
  { id: 'med', label: '医療' },
  { id: 'care', label: '福祉' },
  { id: 'other', label: 'その他' },
];

/** 難易度ごとの合格確率の式：base + 知力×intW + min(studyCap, 学習の蓄積) + 補正。上限 max（難関資格が簡単に取れすぎないように） */
export const QUAL_DIFFICULTY = {
  1: { stars: '★☆☆☆☆', base: 40, intW: 0.45, studyCap: 25, max: 95 },
  2: { stars: '★★☆☆☆', base: 12, intW: 0.5, studyCap: 30, max: 88 },
  3: { stars: '★★★☆☆', base: -8, intW: 0.5, studyCap: 35, max: 72 },
  4: { stars: '★★★★☆', base: -30, intW: 0.5, studyCap: 40, max: 50 },
  5: { stars: '★★★★★', base: -50, intW: 0.5, studyCap: 45, max: 32 },
};

/** 学習・補正の共通値 */
export const QUAL_RULES = {
  /** 独学・スクールで1回に増える学習の蓄積 [最小, 最大]（知力が高いほど少し多い：+ (知力-50)/10） */
  studySelf: [5, 8],
  studySchool: [11, 15],
  /** 年末に学習の蓄積が減る割合（続けないと少しずつ忘れる） */
  studyDecay: 0.85,
  /** 有利な学部・学科を卒業 / 関連職業の経験 / 有利な保有資格（1つあたり）の加点 */
  majorBonus: 8,
  jobBonus: 8,
  relatedBonus: 5,
  relatedMax: 10,
  /** 教育課程の修了で受験する試験の加点（課程で学んだ分） */
  courseBonus: 30,
  /** 内定確率への加点の合計の上限 / 年収割増の上限 */
  maxOfferBonus: 20,
  maxSalaryBonus: 0.15,
  /** 独学の費用（教材費） */
  selfFee: 1,
};

export const QUAL_DEFAULTS = {
  type: 'pass', diff: 2, examFee: 1, schoolFee: 20, minAge: 16, stat: 'int',
  req: {}, majors: [], related: [], jobs: { cats: [], titles: [] }, required: [], offerBonus: 8, salaryBonus: 0.03,
};

const DOCTOR_JOBS = ['内科医', '外科医', '小児科医', '産婦人科医', '精神科医', '眼科医', '皮膚科医', '麻酔科医', '救急医', '家庭医'];
const LANG_JOBS = { cats: ['旅行・宿泊・観光', '物流・貿易', '報道・出版・言語', '行政・政治・国際協力'], titles: ['海外営業職', '通訳者', '翻訳者', '外交官', '国際機関職員', '客室乗務員', '語学教師', '通訳案内士', '商社営業担当者'] };
const ACCT_JOBS = { cats: ['法律・会計'], titles: ['経理担当者', '財務担当者', '給与計算担当者', '記帳代行業者', '内部監査員', '財務コンサルタント'] };
const IT_JOBS = { cats: ['IT・データ・通信'], titles: ['ITコンサルタント', 'SAPコンサルタント'] };
const FIN_JOBS = { cats: ['金融・保険・不動産'], titles: ['ファイナンシャルプランナー', '保険営業員', '銀行窓口係', '銀行融資担当者', '証券営業員'] };
const DRIVE_JOBS = ['タクシー運転手', 'バス運転手', 'トラック運転手', 'ハイヤー運転手', '宅配便配達員'];

export const QUALS = [
  // 語学
  { id: 'toeic', label: 'TOEIC', cat: 'lang', type: 'score', diff: 2, examFee: 1, schoolFee: 15, minAge: 12, stat: 'int', majors: ['外国語学部'], jobs: LANG_JOBS, offerBonus: 10, salaryBonus: 0.03,
    score: { min: 10, max: 990, step: 5, pass: 600, mean: 230, intW: 4, studyW: 9, sd: 45, unit: '点' } },
  { id: 'eiken3', label: '英検3級', cat: 'lang', diff: 1, examFee: 1, schoolFee: 10, minAge: 10, majors: ['外国語学部'], jobs: LANG_JOBS, offerBonus: 1, salaryBonus: 0 },
  { id: 'eiken_p2', label: '英検準2級', cat: 'lang', diff: 1, examFee: 1, schoolFee: 10, minAge: 12, related: ['eiken3'], majors: ['外国語学部'], jobs: LANG_JOBS, offerBonus: 2, salaryBonus: 0 },
  { id: 'eiken2', label: '英検2級', cat: 'lang', diff: 2, examFee: 1, schoolFee: 15, minAge: 13, related: ['eiken_p2'], majors: ['外国語学部'], jobs: LANG_JOBS, offerBonus: 4, salaryBonus: 0.01 },
  { id: 'eiken_p1', label: '英検準1級', cat: 'lang', diff: 3, examFee: 1, schoolFee: 15, minAge: 15, related: ['eiken2'], majors: ['外国語学部'], jobs: LANG_JOBS, offerBonus: 8, salaryBonus: 0.03 },
  { id: 'eiken1', label: '英検1級', cat: 'lang', diff: 4, examFee: 1, schoolFee: 20, minAge: 16, related: ['eiken_p1'], majors: ['外国語学部'], jobs: LANG_JOBS, offerBonus: 12, salaryBonus: 0.05 },
  { id: 'ielts', label: 'IELTS', cat: 'lang', type: 'score', diff: 3, examFee: 3, schoolFee: 20, minAge: 16, majors: ['外国語学部'], jobs: LANG_JOBS, offerBonus: 10, salaryBonus: 0.03,
    score: { min: 1, max: 9, step: 0.5, pass: 6, mean: 2.2, intW: 0.035, studyW: 0.08, sd: 0.45, unit: '' } },

  // 会計・財務
  { id: 'boki3', label: '日商簿記3級', cat: 'acct', diff: 1, examFee: 1, schoolFee: 10, jobs: ACCT_JOBS, offerBonus: 4, salaryBonus: 0 },
  { id: 'bookkeeping', label: '日商簿記2級', cat: 'acct', diff: 2, examFee: 1, schoolFee: 20, related: ['boki3'], majors: ['経済学部'], jobs: ACCT_JOBS, offerBonus: 10, salaryBonus: 0.03 },
  { id: 'boki1', label: '日商簿記1級', cat: 'acct', diff: 4, examFee: 1, schoolFee: 30, related: ['bookkeeping'], majors: ['経済学部'], jobs: ACCT_JOBS, offerBonus: 12, salaryBonus: 0.05 },
  { id: 'cpa', label: '公認会計士', cat: 'acct', diff: 5, examFee: 2, schoolFee: 70, minAge: 18, related: ['boki1', 'bookkeeping'], majors: ['経済学部'],
    jobs: { cats: ['法律・会計', '経営・企画・コンサルティング'], titles: ACCT_JOBS.titles }, required: ['公認会計士', '会計監査人'], offerBonus: 15, salaryBonus: 0.12 },
  { id: 'uscpa', label: 'USCPA（米国公認会計士）', cat: 'acct', diff: 4, examFee: 20, schoolFee: 60, minAge: 20, req: { edu: 'bachelor' }, related: ['boki1', 'bookkeeping', 'toeic'], majors: ['経済学部'],
    jobs: { cats: ['法律・会計', '経営・企画・コンサルティング'], titles: [...ACCT_JOBS.titles, '会計監査人', '海外営業職'] }, offerBonus: 12, salaryBonus: 0.08 },
  { id: 'tax', label: '税理士', cat: 'acct', diff: 5, examFee: 2, schoolFee: 60, minAge: 20, req: { anyOf: [{ quals: ['boki1'] }, { edu: 'bachelor' }] }, related: ['boki1'], majors: ['経済学部', '法学部'],
    jobs: ACCT_JOBS, required: ['税理士'], offerBonus: 12, salaryBonus: 0.1 },

  // 法律・不動産
  // 司法試験：実際は法科大学院の修了か予備試験の合格が受験資格で、合格後に司法修習を経て弁護士になる。
  // ゲームでは「大学卒業＋学習の蓄積」を受験条件とし、合格で弁護士・裁判官・検察官に就けるように簡略化する。
  { id: 'bar', label: '司法試験', cat: 'law', diff: 5, examFee: 3, schoolFee: 80, minAge: 22, req: { edu: 'bachelor' }, majors: ['法学部'], related: ['gyosei'],
    jobs: { cats: ['法律・会計'], titles: ['法務担当者', 'パラリーガル'] }, required: ['弁護士', '裁判官', '検察官'], offerBonus: 15, salaryBonus: 0.12 },
  { id: 'gyosei', label: '行政書士', cat: 'law', diff: 3, examFee: 1, schoolFee: 25, majors: ['法学部'], jobs: { cats: ['法律・会計'], titles: ['法務担当者', '総務担当者'] }, required: ['行政書士'], offerBonus: 8, salaryBonus: 0.03 },
  { id: 'takken', label: '宅地建物取引士', cat: 'law', diff: 3, examFee: 1, schoolFee: 20, majors: ['法学部', '経済学部'],
    jobs: { cats: ['金融・保険・不動産'], titles: ['不動産仲介営業職', '住宅販売営業職', '不動産管理員'] }, offerBonus: 12, salaryBonus: 0.05 },

  // IT
  { id: 'itpass', label: 'ITパスポート', cat: 'it', diff: 1, examFee: 1, schoolFee: 10, majors: ['情報学部'], jobs: IT_JOBS, offerBonus: 3, salaryBonus: 0 },
  { id: 'fe', label: '基本情報技術者', cat: 'it', diff: 2, examFee: 1, schoolFee: 20, related: ['itpass'], majors: ['情報学部', '理工学部'], jobs: IT_JOBS, offerBonus: 8, salaryBonus: 0.02 },
  { id: 'ap', label: '応用情報技術者', cat: 'it', diff: 3, examFee: 1, schoolFee: 25, related: ['fe'], majors: ['情報学部', '理工学部'], jobs: IT_JOBS, offerBonus: 12, salaryBonus: 0.04 },
  { id: 'sap', label: 'SAP認定資格', cat: 'it', diff: 3, examFee: 25, schoolFee: 50, minAge: 18, related: ['bookkeeping', 'fe'], jobs: { cats: [], titles: ['SAPコンサルタント', 'ITコンサルタント', '業務改革コンサルタント'] }, offerBonus: 15, salaryBonus: 0.08 },
  { id: 'aws', label: 'AWS認定資格', cat: 'it', diff: 3, examFee: 2, schoolFee: 25, minAge: 16, related: ['fe', 'ap'], majors: ['情報学部'],
    jobs: { cats: [], titles: ['クラウドエンジニア', 'システムエンジニア', 'ネットワークエンジニア', 'Webエンジニア', 'データエンジニア', 'セキュリティエンジニア', 'ITコンサルタント'] }, offerBonus: 12, salaryBonus: 0.05 },

  // 金融
  { id: 'fp3', label: 'FP3級', cat: 'fin', diff: 1, examFee: 1, schoolFee: 10, jobs: FIN_JOBS, offerBonus: 3, salaryBonus: 0 },
  { id: 'fp2', label: 'FP2級', cat: 'fin', diff: 2, examFee: 1, schoolFee: 20, req: { quals: ['fp3'] }, majors: ['経済学部'], jobs: FIN_JOBS, offerBonus: 8, salaryBonus: 0.03 },
  { id: 'fp1', label: 'FP1級', cat: 'fin', diff: 4, examFee: 2, schoolFee: 30, req: { quals: ['fp2'] }, majors: ['経済学部'], jobs: FIN_JOBS, offerBonus: 12, salaryBonus: 0.05 },

  // 医療（国家試験は対応する教育課程の修了が受験条件。卒業の年末に自動で受験する）
  { id: 'nurse', label: '看護師資格', cat: 'med', diff: 2, examFee: 1, schoolFee: 20, minAge: 20, viaCourse: true, req: { course: { school: 'nursing' } },
    jobs: { cats: ['医療・保健'], titles: [] }, required: ['看護師', '助産師', '保健師'], offerBonus: 5, salaryBonus: 0.03, examLabel: '看護師国家試験' },
  { id: 'doctor', label: '医師免許', cat: 'med', diff: 3, examFee: 2, schoolFee: 30, minAge: 22, viaCourse: true, req: { course: { major: '医学部' } },
    jobs: { cats: ['医療・保健'], titles: ['医学研究者'] }, required: DOCTOR_JOBS, offerBonus: 10, salaryBonus: 0.1, examLabel: '医師国家試験' },
  { id: 'pharm', label: '薬剤師免許', cat: 'med', diff: 3, examFee: 2, schoolFee: 30, minAge: 22, viaCourse: true, req: { course: { major: '薬学部' } },
    jobs: { cats: ['医療・保健'], titles: ['薬学研究者'] }, required: ['薬剤師'], offerBonus: 8, salaryBonus: 0.05, examLabel: '薬剤師国家試験' },
  // UAT3 024：歯学部（6年制）の卒業の年に歯科医師国家試験を受ける
  { id: 'dentist', label: '歯科医師免許', cat: 'med', diff: 3, examFee: 2, schoolFee: 30, minAge: 22, viaCourse: true, req: { course: { major: '歯学部' } },
    jobs: { cats: ['医療・保健'], titles: ['医学研究者'] }, required: ['歯科医師'], offerBonus: 10, salaryBonus: 0.08, examLabel: '歯科医師国家試験' },

  // 福祉（v1.0 から。介護福祉の養成課程の修了で取得）
  { id: 'care', label: '介護資格', cat: 'care', diff: 2, courseOnly: true, req: { course: { school: 'care_course' } }, jobs: { cats: ['福祉・介護・心理'], titles: [] }, required: ['介護福祉士'], offerBonus: 5, salaryBonus: 0.03 },

  // その他
  { id: 'driver', label: '普通自動車運転免許', cat: 'other', diff: 1, examFee: 30, schoolFee: 0, minAge: 18, stat: 'sport', noSchool: true, adj: 40,
    jobs: { cats: ['交通・運輸', '物流・貿易'], titles: [] }, required: DRIVE_JOBS, offerBonus: 5, salaryBonus: 0, examLabel: '運転免許の試験（教習所の費用を含む）' },
].map((q) => ({ ...QUAL_DEFAULTS, ...q, req: { ...QUAL_DEFAULTS.req, ...(q.req || {}) }, jobs: { ...QUAL_DEFAULTS.jobs, ...(q.jobs || {}) } }));

export const QUAL_BY_ID = Object.fromEntries(QUALS.map((q) => [q.id, q]));
