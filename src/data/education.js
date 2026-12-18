// 学校・教育課程。国別の制度ではなく、初版の共通モデル。学費は万円/年（日本基準、係数を掛ける）。

export const SCHOOLS = {
  elementary: { label: '小学校', years: 6, tuition: 0 },
  middle: { label: '中学校', years: 3, tuition: 0, grantsEdu: 'middle' },
  high: { label: '高校', years: 3, tuition: 20, grantsEdu: 'high' },
  high_easy: { label: '高校', years: 3, tuition: 25, grantsEdu: 'high' },
  university: { label: '大学', years: 4, tuition: 100, grantsEdu: 'bachelor' },
  nursing: { label: '看護学校', years: 3, tuition: 80, grantsEdu: 'vocational', grantsQual: 'nurse' },
  vocational: { label: '専門学校', years: 2, tuition: 110, grantsEdu: 'vocational' },
  care_course: { label: '介護福祉の養成課程', years: 2, tuition: 70, grantsEdu: 'vocational', grantsQual: 'care' },
};

// 受験の成功確率の式。base + 知力×intW + 受験勉強の蓄積
export const EXAMS = {
  high: { label: '第一志望の高校', base: 10, intW: 0.75, prepMax: 15 },
  high_easy: { label: '入りやすい高校', base: 62, intW: 0.35, prepMax: 10 },
  university: { label: '大学', base: -20, intW: 0.95, prepMax: 20 },
  nursing: { label: '看護学校', base: 8, intW: 0.7, prepMax: 15 },
  vocational: { label: '専門学校', base: 66, intW: 0.3, prepMax: 8 },
  care_course: { label: '介護福祉の養成課程', base: 60, intW: 0.3, prepMax: 8 },
};

// 成人の学び直しで選べる課程
export const ADULT_COURSES = ['university', 'nursing', 'vocational', 'care_course'];
