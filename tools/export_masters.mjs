// UAT3 のマスタを CSV に書き出す（docs/uat3/*.csv）。node tools/export_masters.mjs
import fs from 'node:fs';
import { SCHOOLS, UNIV_TIERS, EXAMS } from '../src/data/education.js';
import { FACULTIES, FACULTY_JOBS } from '../src/data/schoolLife.js';
import { QUALS, QUAL_CATEGORIES, QUAL_DIFFICULTY } from '../src/data/qualifications.js';
import { CONTRACTS, HOBBY_CATEGORIES } from '../src/data/contracts.js';
import { PARTNER_EVENTS, ANNIV_OPTIONS, ANNIV_MILESTONES } from '../src/data/partnerEvents.js';
import { STAT_LABELS } from '../src/engine/util.js';

const dir = new URL('../docs/uat3/', import.meta.url);
const cell = (v) => {
  const t = String(v ?? '');
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const write = (name, head, rows) => {
  fs.writeFileSync(new URL(name, dir), '\ufeff' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n');
  console.log(name, rows.length);
};
const fac = (id) => FACULTIES.find((f) => f.id === id);
const eff = (e) => Object.entries(e || {}).map(([k, [a, b]]) => `${STAT_LABELS[k] || k} ${a}〜${b}`).join(' / ');

write('master_universities.csv', ['ID', '区分', '年間学費（万円）', '年数', '難易度', '受験の基本値', '知力の係数', '受験勉強の上限', '上限確率', '学部', '内定の加点'],
  UNIV_TIERS.map((id) => { const s = SCHOOLS[id], e = EXAMS[id]; return [id, s.label, s.tuition, s.years, s.difficulty, e.base, e.intW, e.prepMax, e.max ?? 97, s.faculties.map((f) => `${fac(f).label}${fac(f).years ? `（${fac(f).years}年）` : ''}`).join('・'), s.tierBonus]; }));
write('master_faculties.csv', ['ID', '学部', '得意な能力', '年数', '関連する職業分類'],
  FACULTIES.map((f) => [f.id, f.label, STAT_LABELS[f.stat], f.years || 4, (FACULTY_JOBS[f.id] || []).join('・')]));
write('master_qualifications.csv', ['ID', '名称', '分類', '方式', '難易度', '受験料（万円）', 'スクール（万円/回）', '受験できる年齢', '受験条件', '関連能力', '有利な学部', '有利な保有資格', '関連する職業分類', '関連する職業', '必須となる職業', '内定の加点', '年収の割増', '取得方法'],
  QUALS.map((q) => [q.id, q.label, QUAL_CATEGORIES.find((c) => c.id === q.cat).label, q.type === 'score' ? `スコア（${q.score.min}〜${q.score.max}、目安${q.score.pass}）` : '合否', QUAL_DIFFICULTY[q.diff].stars, q.examFee, q.noSchool ? '—' : q.schoolFee, q.minAge,
    [q.req.edu ? `学歴:${q.req.edu}` : '', q.req.quals ? `資格:${q.req.quals.join('・')}` : '', q.req.course ? `課程:${q.req.course.major || q.req.course.school}` : '', q.req.anyOf ? `いずれか:${q.req.anyOf.map((a) => a.edu || (a.quals || []).join('・')).join('/')}` : ''].filter(Boolean).join(' '),
    STAT_LABELS[q.stat], q.majors.join('・'), q.related.join('・'), q.jobs.cats.join('・'), q.jobs.titles.join('・'), q.required.join('・'), q.offerBonus, `${Math.round(q.salaryBonus * 100)}%`,
    q.courseOnly ? '課程の修了で取得' : q.viaCourse ? '課程の卒業の年に自動で受験（受け直し可）' : '独学・スクール・受験']));
write('master_hobbies.csv', ['ID', '趣味', '分類', '年間費用（万円）', '効果（1年）', '説明', '補足', '出来事の種類'],
  Object.entries(CONTRACTS).map(([id, c]) => [id, c.label, HOBBY_CATEGORIES.find((x) => x.id === c.cat).label, c.fee, eff(c.effects), c.desc, c.note || '', (c.events || []).join('・')]));
const tags = (o) => (o.tags || []).join('・');
const oeff = (e) => Object.entries(e || {}).map(([k, [a, b]]) => `${{ affection: '好意', trust: '信頼', happy: '幸福度', wish: '結婚への気持ち', soc: '対人能力' }[k]} ${a}〜${b}`).join(' / ');
write('master_partner_events.csv', ['ID', '段階', 'タイトル', '条件', '選択肢', '費用（万円）', '好みのタグ', '効果'],
  [...ANNIV_OPTIONS.map((o) => ['anniversary', '交際・結婚', '記念日（節目の年）', `交際・結婚の${ANNIV_MILESTONES.join('/')}年目`, o.label, o.cost, tags(o), oeff(o.effects)]),
    ...PARTNER_EVENTS.flatMap((e) => e.options.map((o) => [e.id, e.stages.join('・'), e.title, [e.once ? '一度だけ' : `間隔${e.cooldown || 3}年`, e.minYears ? `${e.minYears}年以上` : '', e.minAge ? `${e.minAge}歳以上` : '', e.maxAge ? `${e.maxAge}歳以下` : ''].filter(Boolean).join(' '), o.label, o.cost || 0, tags(o), oeff(o.effects)]))]);
