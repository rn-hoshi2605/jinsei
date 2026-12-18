// 職業定義。年収は日本基準のゲーム用架空値（万円）。国・地域の係数を掛けて使う。
// IDは保存データから参照されるので変更しない。

export const EDU_LEVELS = {
  none: { rank: 0, label: '義務教育未修了' },
  middle: { rank: 1, label: '中学卒業' },
  high: { rank: 2, label: '高校卒業' },
  vocational: { rank: 3, label: '専門課程修了' },
  bachelor: { rank: 4, label: '大学卒業' },
};

export const QUALIFICATIONS = {
  nurse: { label: '看護師資格' },
  bookkeeping: { label: '簿記資格' },
  care: { label: '介護資格' },
};

// req: minAge / maxAge / edu（最低学歴） / qual（必要資格） / alt: { years }（学歴の代わりに通算職歴年数で可） / minInt
// stat: 内定確率に効く能力（int=知力, soc=対人能力）
// field: 関連分野（同分野の職歴は内定確率に加点）
export const JOBS = [
  { id: 'part_time', title: 'アルバイト（販売）', salary: 170, base: 88, stat: 'soc', field: 'retail', req: { minAge: 15 } },
  { id: 'factory', title: '工場スタッフ', salary: 290, base: 76, stat: 'health', field: 'factory', req: { minAge: 16 } },
  { id: 'farm', title: '農業スタッフ', salary: 250, base: 78, stat: 'health', field: 'farm', req: { minAge: 16 } },
  { id: 'retail', title: '販売員', salary: 280, base: 74, stat: 'soc', field: 'retail', req: { minAge: 18 } },
  { id: 'delivery', title: '配送ドライバー', salary: 330, base: 68, stat: 'health', field: 'logistics', req: { minAge: 18 } },
  { id: 'care_worker', title: '介護職員', salary: 310, base: 76, stat: 'soc', field: 'care', req: { minAge: 18 } },
  { id: 'cook', title: '調理師', salary: 300, base: 62, stat: 'health', field: 'food', req: { minAge: 18, edu: 'vocational', alt: { years: 3 } } },
  { id: 'medical_clerk', title: '医療事務', salary: 350, base: 68, stat: 'int', field: 'medical', req: { minAge: 18, edu: 'high' } },
  { id: 'office_clerk', title: '一般事務', salary: 340, base: 62, stat: 'int', field: 'office', req: { minAge: 18, edu: 'high' } },
  { id: 'sales', title: '営業職', salary: 420, base: 55, stat: 'soc', field: 'sales', req: { minAge: 18, edu: 'high' } },
  { id: 'accountant', title: '経理', salary: 430, base: 52, stat: 'int', field: 'office', req: { minAge: 18, qual: 'bookkeeping' } },
  { id: 'care_leader', title: '介護福祉士', salary: 380, base: 60, stat: 'soc', field: 'care', req: { minAge: 20, qual: 'care' } },
  { id: 'nurse', title: '看護師', salary: 500, base: 40, stat: 'int', field: 'medical', req: { minAge: 20, qual: 'nurse' } },
  { id: 'designer', title: 'デザイナー', salary: 380, base: 45, stat: 'int', field: 'creative', req: { minAge: 18, edu: 'vocational', alt: { years: 4 } } },
  { id: 'engineer', title: 'システムエンジニア', salary: 520, base: 42, stat: 'int', field: 'it', req: { minAge: 18, edu: 'bachelor', alt: { years: 5 } } },
  { id: 'teacher', title: '教員', salary: 480, base: 38, stat: 'int', field: 'education', req: { minAge: 22, edu: 'bachelor' } },
  { id: 'civil_servant', title: '公務員', salary: 450, base: 30, stat: 'int', field: 'public', req: { minAge: 18, maxAge: 35, edu: 'high' } },
  { id: 'researcher', title: '研究職', salary: 600, base: 28, stat: 'int', field: 'research', req: { minAge: 22, edu: 'bachelor', minInt: 70 } },
  { id: 'consultant', title: 'コンサルタント', salary: 700, base: 22, stat: 'int', field: 'business', req: { minAge: 22, edu: 'bachelor', alt: { years: 8 } } },
];

// 親の職業として使う追加定義（本人は応募できない）
export const PARENT_ONLY_JOBS = [
  { id: 'company_employee', title: '会社員', salary: 450 },
  { id: 'self_employed', title: '自営業', salary: 380 },
  { id: 'homemaker', title: '家事専業', salary: 0 },
  { id: 'job_seeking', title: '求職中', salary: 0 },
];

// 昇進段階（どの職でも共通）。年収倍率。
export const RANKS = [
  { label: '', mult: 1.0 },
  { label: '主任', mult: 1.15 },
  { label: 'リーダー', mult: 1.32 },
  { label: '管理職', mult: 1.55 },
];

export function jobById(id) {
  return JOBS.find((j) => j.id === id) || PARENT_ONLY_JOBS.find((j) => j.id === id) || null;
}
