// 学校・教育課程。国別の制度ではなく、初版の共通モデル。学費は万円/年（日本基準、係数を掛ける）。

export const SCHOOLS = {
  elementary: { label: '小学校', years: 6, tuition: 0 },
  middle: { label: '中学校', years: 3, tuition: 0, grantsEdu: 'middle' },
  high: { label: '高校', years: 3, tuition: 20, grantsEdu: 'high' },
  high_easy: { label: '高校', years: 3, tuition: 25, grantsEdu: 'high' },
  // 'university' は v1.1（UAT2）までの大学。旧データの在学・卒業の記録のために残す（新しく受験する大学は下の区分）
  university: { label: '大学', kind: 'university', years: 4, tuition: 100, grantsEdu: 'bachelor', faculties: ['econ', 'law', 'lit', 'sci', 'edu', 'soc', 'intl', 'info', 'art', 'sport'] },
  // 大学の区分（UAT3 015）。学費は日本基準のゲーム用暫定値（万円/年、物価係数を掛ける）。実際の統計値ではない。
  // 日本以外の国でも、同じ区分を「ゲーム上の教育区分」として使う（国ごとの制度の違いは再現しない）。
  // faculties: 選べる学部（data/schoolLife.js の FACULTIES）。医学部・歯学部・薬学部は6年制（学部の years が優先）。
  // tierBonus: 卒業後の求人の内定確率への加点（難関大学）。海外大学は学校の区分で、移住・ビザの機能はない。
  univ_top_national: { label: '難関国立大学', kind: 'university', years: 4, tuition: 50, grantsEdu: 'bachelor', difficulty: '最高', tierBonus: 6, faculties: ['econ', 'law', 'lit', 'sci', 'edu', 'info', 'med', 'dent', 'pharm'] },
  univ_national: { label: '国公立大学', kind: 'university', years: 4, tuition: 50, grantsEdu: 'bachelor', difficulty: '高', tierBonus: 2, faculties: ['econ', 'law', 'lit', 'sci', 'edu', 'soc', 'info', 'med', 'dent', 'pharm'] },
  univ_top_private: { label: '難関私立大学', kind: 'university', years: 4, tuition: 150, grantsEdu: 'bachelor', difficulty: '高', tierBonus: 4, faculties: ['econ', 'law', 'lit', 'sci', 'soc', 'intl', 'info'] },
  univ_private: { label: '私立大学', kind: 'university', years: 4, tuition: 150, grantsEdu: 'bachelor', difficulty: '中', tierBonus: 0, faculties: ['econ', 'law', 'lit', 'edu', 'soc', 'intl', 'info', 'art', 'sport'] },
  univ_private_sci: { label: '私立理系大学', kind: 'university', years: 4, tuition: 180, grantsEdu: 'bachelor', difficulty: '中〜高', tierBonus: 1, faculties: ['sci', 'info', 'dent', 'pharm'] },
  univ_med: { label: '私立医学部', kind: 'university', years: 6, tuition: 500, grantsEdu: 'bachelor', difficulty: '最高', tierBonus: 0, faculties: ['med'] },
  univ_overseas: { label: '海外大学', kind: 'university', years: 4, tuition: 400, grantsEdu: 'bachelor', difficulty: '高', tierBonus: 5, faculties: ['econ', 'lit', 'sci', 'soc', 'intl', 'info', 'art'] },
  nursing: { label: '看護学校', years: 3, tuition: 80, grantsEdu: 'vocational' },
  vocational: { label: '専門学校', years: 2, tuition: 110, grantsEdu: 'vocational' },
  care_course: { label: '介護福祉の養成課程', years: 2, tuition: 70, grantsEdu: 'vocational', grantsQual: 'care' },
};

// 受験の成功確率の式。base + 知力×intW + 受験勉強の蓄積
export const EXAMS = {
  high: { label: '第一志望の高校', base: 10, intW: 0.75, prepMax: 15 },
  high_easy: { label: '入りやすい高校', base: 62, intW: 0.35, prepMax: 10 },
  university: { label: '大学', base: -20, intW: 0.95, prepMax: 20 },
  univ_top_national: { label: '難関国立大学', base: -75, intW: 1.3, prepMax: 25, max: 90 },
  univ_national: { label: '国公立大学', base: -45, intW: 1.15, prepMax: 25, max: 92 },
  univ_top_private: { label: '難関私立大学', base: -55, intW: 1.2, prepMax: 25, max: 92 },
  univ_private: { label: '私立大学', base: -10, intW: 0.9, prepMax: 20 },
  univ_private_sci: { label: '私立理系大学', base: -25, intW: 1.0, prepMax: 20 },
  univ_med: { label: '私立医学部', base: -85, intW: 1.35, prepMax: 25, max: 85 },
  univ_overseas: { label: '海外大学', base: -45, intW: 1.0, prepMax: 20, max: 90, lang: 20 },
  nursing: { label: '看護学校', base: 8, intW: 0.7, prepMax: 15 },
  vocational: { label: '専門学校', base: 66, intW: 0.3, prepMax: 8 },
  care_course: { label: '介護福祉の養成課程', base: 60, intW: 0.3, prepMax: 8 },
};

// 新しく受験できる大学の区分（表示順）
export const UNIV_TIERS = ['univ_top_national', 'univ_national', 'univ_top_private', 'univ_private', 'univ_private_sci', 'univ_med', 'univ_overseas'];

/** 大学の受験・学費の共通値（UAT3 015。ゲーム用の暫定値） */
export const UNIV_RULES = {
  /** 学びたい学部による難易度の補正（国公立の医学部・歯学部・薬学部は難しい） */
  facultyAdj: { med: -15, dent: -8, pharm: -5 },
  /** 生活方針「勉強中心」の加点 */
  policyInt: 5,
  /** 関連する資格の加点（英検・TOEIC・IELTS）。海外の大学は EXAMS の lang まで */
  langQuals: { eiken2: 3, eiken_p1: 6, eiken1: 10, toeic: 8, ielts: 10 },
  langMaxDomestic: 6,
  /** 親が出せる学費（年）＝ max(0, 世帯年収 − 生活に必要な額) × 割合 ÷ (1 + きょうだい補正 × 学齢のきょうだいの数) */
  parentBaseNeed: 300,
  parentShare: 0.5,
  siblingWeight: 0.5,
  parentMaxAge: 30,
  /** 特待生（学費免除）の審査：知力×w − base ＋ 受験勉強、上限 max */
  scholarBase: 70, scholarIntW: 1.2, scholarPrepMax: 15, scholarMax: 75,
  /** 貸与型奨学金の返還：卒業（在学終了）の翌年から、借りた額 ÷ 年数を毎年返す（通常返済） */
  repayYears: 15,
  // UAT3 022：ゲーム独自の簡略化した制度（実在の制度の金額・条件ではない）。年収は物価係数を掛けて比べる
  /** 年収がこれ未満の年は返還を猶予する（累計 maxDeferYears 年まで） */
  deferIncome: 200,
  /** 返還の猶予は累計この年数まで */
  maxDeferYears: 10,
  /** 年収がこれ未満（deferIncome 以上）の年は減額返済（通常の返還額 × reducedRate） */
  reducedIncome: 300,
  reducedRate: 0.5,
  /** 猶予を使い切ったあと、仕事の収入がない年の返還額（通常の返還額 × minimalRate）。無理に全額を集めない */
  minimalRate: 0.25,
  /** 繰上返済で選べる金額（万円。物価係数は掛けない。残高を超える分は返さない） */
  prepayAmounts: [10, 50, 100],
};

// 成人の学び直しで選べる課程（大学は区分を選ぶ）
export const ADULT_COURSES = [...UNIV_TIERS, 'nursing', 'vocational', 'care_course'];

/** 学校の種類（大学の区分は 'university'） */
export const schoolKind = (id) => SCHOOLS[id]?.kind || id;
export const isUniversity = (id) => schoolKind(id) === 'university';
