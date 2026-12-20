// 職業定義。年収は日本基準のゲーム用架空値（万円）。国・地域の係数を掛けて使う。
// IDは保存データから参照されるので変更しない。

export const EDU_LEVELS = {
  none: { rank: 0, label: '義務教育未修了' },
  middle: { rank: 1, label: '中学卒業' },
  high: { rank: 2, label: '高校卒業' },
  vocational: { rank: 3, label: '専門課程修了' },
  bachelor: { rank: 4, label: '大学卒業' },
};

// 資格の名称は data/qualifications.js のマスタから作る（旧ID nurse / bookkeeping / care を含む）
import { QUALS } from './qualifications.js';
export const QUALIFICATIONS = Object.fromEntries(QUALS.map((q) => [q.id, { label: q.label }]));

// req: minAge / maxAge / edu（最低学歴） / qual（必要資格・旧） / quals（必要資格。資格マスタの required から自動で設定） / alt: { years }（学歴の代わりに通算職歴年数で可） / minInt
// stat: 内定確率に効く能力（int=知力, soc=対人能力）
// field: 関連分野（同分野の職歴は内定確率に加点）
import master from './jobsList.js';
import {
  JOB_CATEGORY_PROFILES, LEGACY_JOB_TITLES, LEGACY_STAT_OVERRIDES, SELF_EMPLOYED_KEYWORDS, FREELANCE_KEYWORDS,
} from './jobCategories.js';
const legacy = [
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
  { id: 'accountant', title: '経理', salary: 430, base: 52, stat: 'int', field: 'office', req: { minAge: 18, edu: 'high' } },
  { id: 'care_leader', title: '介護福祉士', salary: 380, base: 60, stat: 'soc', field: 'care', req: { minAge: 20, qual: 'care' } },
  { id: 'nurse', title: '看護師', salary: 500, base: 40, stat: 'int', field: 'medical', req: { minAge: 20, qual: 'nurse' } },
  { id: 'designer', title: 'デザイナー', salary: 380, base: 45, stat: 'int', field: 'creative', req: { minAge: 18, edu: 'vocational', alt: { years: 4 } } },
  { id: 'engineer', title: 'システムエンジニア', salary: 520, base: 42, stat: 'int', field: 'it', req: { minAge: 18, edu: 'bachelor', alt: { years: 5 } } },
  { id: 'teacher', title: '教員', salary: 480, base: 38, stat: 'int', field: 'education', req: { minAge: 22, edu: 'bachelor' } },
  { id: 'civil_servant', title: '公務員', salary: 450, base: 30, stat: 'int', field: 'public', req: { minAge: 18, maxAge: 35, edu: 'high' } },
  { id: 'researcher', title: '研究職', salary: 600, base: 28, stat: 'int', field: 'research', req: { minAge: 22, edu: 'bachelor', minInt: 70 } },
  { id: 'consultant', title: 'コンサルタント', salary: 700, base: 22, stat: 'int', field: 'business', req: { minAge: 22, edu: 'bachelor', alt: { years: 8 } } },
];

const categories = new Map(Object.entries(master).flatMap(([k, items]) => items.map((t) => [t, k])));
export const JOBS = legacy.map((j) => {
  const title = LEGACY_JOB_TITLES[j.id];
  const stat = LEGACY_STAT_OVERRIDES[j.id] || (j.stat === 'health' ? 'sport' : j.stat);
  return { ...j, title, category: categories.get(title), stat };
});
const legacyTitles = new Set(Object.values(LEGACY_JOB_TITLES));
for (const [title, category] of categories) {
  if (legacyTitles.has(title)) continue;
  const prof = JOB_CATEGORY_PROFILES[category];
  if (!prof) throw new Error(`職業カテゴリの既定値がありません: ${category}`);
  // 'v11_'+職業名 は v1.1 の保存データで使われるIDなので変えない
  JOBS.push({ id: `v11_${title}`, title, category, field: category, stat: prof.stat, salary: prof.salary, base: prof.base, req: { ...prof.req } });
}
// 資格がないと就けない職業（医師・薬剤師・弁護士・公認会計士・運転手など）。UAT3 019
for (const j of JOBS) {
  const need = QUALS.filter((q) => q.required.includes(j.title)).map((q) => q.id).filter((id) => id !== j.req.qual);
  if (need.length) j.req = { ...j.req, quals: need };
}

/** 雇用形態（職業と分けて表示する） */
export function employment(job) {
  if (!job) return '';
  if (job.jobId === 'part_time') return 'アルバイト';
  if (job.jobId === 'self_employed' || SELF_EMPLOYED_KEYWORDS.some((w) => job.title.includes(w))) return '自営業';
  if (FREELANCE_KEYWORDS.some((w) => job.title.includes(w))) return 'フリーランス';
  return job.contract || '正社員';
}

// 親の職業として使う追加定義（本人は応募できない）
export const PARENT_ONLY_JOBS = [
  { id: 'company_employee', title: '一般事務員', salary: 450 },
  { id: 'self_employed', title: '料理人', salary: 380 },
  { id: 'homemaker', title: '専業主婦・主夫', salary: 0 },
  { id: 'job_seeking', title: '求職中', salary: 0 },
];

// 昇進段階（どの職でも共通）。年収倍率。
export const RANKS = [
  { label: '', mult: 1.0 },
  { label: '主任', mult: 1.15 },
  { label: 'リーダー', mult: 1.32 },
  { label: '管理職', mult: 1.55 },
];

// 試作版で使われたIDの読み替え（機械組立工は v1.0 の factory に統合した）
const JOB_ID_ALIASES = { v11_機械組立工: 'factory' };

export function jobById(id) {
  id = JOB_ID_ALIASES[id] || id;
  return JOBS.find((j) => j.id === id) || PARENT_ONLY_JOBS.find((j) => j.id === id) || null;
}
