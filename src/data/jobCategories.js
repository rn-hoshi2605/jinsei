// 職業カテゴリ（jobsList.js のキー）ごとの採用・年収の既定値。
// 年収は日本基準のゲーム用の目安（万円）で、統計値ではない。国・地域の係数を掛けて使う。
// stat: 内定確率に効く能力 / base: 基本内定率(%) / req: 採用条件（data/jobs.js の req と同じ形式）
// 職業ごとの精緻化（資格・学歴・年収の個別設定）は未実施。個別の値は JOB_OVERRIDES に書く。

const GENERAL = { salary: 340, base: 60, req: { minAge: 18 } };
const OFFICE = { salary: 440, base: 60, req: { minAge: 18 } };
const PRO = { salary: 520, base: 38, req: { minAge: 22, edu: 'bachelor' } };

export const JOB_CATEGORY_PROFILES = {
  '農業・園芸': { stat: 'sport', ...GENERAL },
  '畜産・動物': { stat: 'sport', ...GENERAL },
  '林業・水産業': { stat: 'sport', ...GENERAL },
  '資源・エネルギー・環境': { stat: 'int', ...OFFICE },
  '建築・土木・設備': { stat: 'sport', ...GENERAL },
  '工業・製造・整備': { stat: 'int', ...OFFICE },
  '工芸・服飾': { stat: 'art', ...GENERAL },
  '食品製造・醸造': { stat: 'int', ...OFFICE },
  '飲食・調理': { stat: 'soc', ...GENERAL },
  '小売・販売': { stat: 'soc', ...GENERAL },
  '旅行・宿泊・観光': { stat: 'soc', ...GENERAL },
  '交通・運輸': { stat: 'int', ...OFFICE },
  '物流・貿易': { stat: 'int', ...OFFICE },
  '医療・保健': { stat: 'int', ...PRO },
  '福祉・介護・心理': { stat: 'soc', ...GENERAL },
  '教育・保育': { stat: 'int', ...PRO },
  '研究・学術・文化': { stat: 'int', ...PRO },
  'IT・データ・通信': { stat: 'int', ...PRO },
  '経営・企画・コンサルティング': { stat: 'int', ...OFFICE },
  '事務・人事・管理': { stat: 'int', ...OFFICE },
  '金融・保険・不動産': { stat: 'int', ...OFFICE },
  '法律・会計': { stat: 'int', ...PRO },
  '営業・広告・広報': { stat: 'soc', ...GENERAL },
  '行政・政治・国際協力': { stat: 'int', ...OFFICE },
  '治安・防災・国防': { stat: 'int', ...OFFICE },
  '美容・生活サービス': { stat: 'art', ...GENERAL },
  '報道・出版・言語': { stat: 'int', ...OFFICE },
  '美術・デザイン・ゲーム': { stat: 'art', ...GENERAL },
  '映像・音楽・芸能': { stat: 'art', ...GENERAL },
  'スポーツ・レジャー': { stat: 'sport', ...GENERAL },
  '宗教・信仰': { stat: 'soc', ...GENERAL },
};

/** v1.0 の職業ID → v1.1 の職業名（マスタの名称に合わせる。IDは保存データ互換のため変えない） */
export const LEGACY_JOB_TITLES = {
  part_time: '衣料品販売員',
  factory: '機械組立工',
  farm: '農作業員',
  retail: '家電販売員',
  delivery: '宅配便配達員',
  care_worker: '訪問介護員',
  cook: '料理人',
  medical_clerk: '医療事務員',
  office_clerk: '一般事務員',
  sales: '法人営業職',
  accountant: '経理担当者',
  care_leader: '介護福祉士',
  nurse: '看護師',
  designer: 'グラフィックデザイナー',
  engineer: 'システムエンジニア',
  teacher: '専門学校教員',
  civil_servant: '地方公務員',
  researcher: '医学研究者',
  consultant: 'SAPコンサルタント',
};

/** v1.0 の職業で能力を差し替えるもの（v1.0 の health は v1.1 では運動能力） */
export const LEGACY_STAT_OVERRIDES = { designer: 'art' };

/** 雇用形態の判定（職業名のキーワード） */
export const SELF_EMPLOYED_KEYWORDS = ['農家', '作家', '画家', '漫画家'];
export const FREELANCE_KEYWORDS = ['デザイナー', '写真家', 'イラストレーター'];
/** 求人のうち契約社員になる割合 */
export const CONTRACT_RATE = 0.2;

/**
 * 自動の就職活動（UAT3 023）。自動進行でも、働く意思のある無職の成人は年末に求人へ応募することがある。
 * 求人は通常の求人と同じ作り方（学歴・資格・能力・職歴で応募できるものが変わる）で、採用は通常の内定確率で決まる。
 * 内定が出たら、承諾するか辞退するかをプレイヤーが選ぶ（その年の選択の1回分を使う）。
 * willingStatuses: 働く意思があるとみなす生活の状態（null＝未設定）。「無職」「定職なし」「専業主婦・主夫」「資産生活者」を
 *   自分で選んだ場合は、働かないことを選んだとみなして応募しない。
 */
export const AUTO_JOB_RULES = {
  minAge: 18,
  maxAge: 64,
  /** 条件を満たす年に就職活動をする確率 */
  chance: 0.7,
  willingStatuses: [null, '求職中'],
};
