// 1,000人生のバランス確認シミュレーション（UAT2 で作成、UAT3 で行動パターン別に拡張）。
// 使い方: node tools/simulate.mjs [人数=1000] [開始シード=1] [--pattern all|balance|study|romance|social|auto]
//                                [--csv 出力先.csv] [--json 出力先.json]
//
// 共通の方針（自動進行で遊ぶプレイヤーを模す。改修前後で同じ行動モデル・同じシードを使う）
// - 出生は通常どおり抽選（generateBirth。国・地域・家庭もランダム）。シードは 開始シード〜開始シード+人数-1。
//   5つのパターンは同じシードの人生を、それぞれの行動方針で遊ぶ。
// - 毎年、任意行動が残っていれば 60％ の確率で、選べる行動から重みつきの無作為で1つ行う（求人は応募まで行う）。
//   残りの 40％ は何もせず、自動進行と同じく advanceYear(routine: true) で年を進める。
//   重み：ふつうの行動 1。関係を終わらせる・仕事を辞める・休職・引退（65歳未満）・ブランド品・高級レストランは 0.05。
//   18〜64歳で仕事も学校もないときは「求人を見る」を重み 6。ここまでは UAT2 と同じ。
//   パターンごとの重みを掛ける（下の PATTERNS）。選択肢のある行動（契約・旅行・資格など）は選べるものから無作為。
// - 必須の選択（受験・進路・告白・出会い・学費の負担など）は、選べる選択肢から無作為（パターンの重みを掛ける）。
//   中学卒業時の「進学せずに働く」は重み 0.1（UAT2 と同じ）。通知・結果は確認して閉じる。
// - 乱数のイベント・死亡は本番と同じ（強制オプションなし）。
import { createRng } from '../src/engine/rng.js';
import { generateBirth } from '../src/engine/birth.js';
import * as G from '../src/engine/game.js';
import { SCHOOLS } from '../src/data/education.js';
import { TIMELINE_GROUPS } from '../src/data/timelineTypes.js';
import fs from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const patternArg = opt('--pattern', 'all');
const csvOut = opt('--csv', null);
const jsonOut = opt('--json', null);
const N = Number(args[0] || 1000);
const SEED0 = Number(args[1] || 1);

const REQUIRED = new Set(['exam_high', 'after_high', 'after_grad', 'exam_retry', 'job_offer', 'school', 'univ_exam', 'tuition_plan']);
const ROMANCE_IDS = new Set(['meet_people', 'spend_time', 'confess', 'propose']);
const STUDY_IDS = new Set(['study', 'self_study', 'exam_prep', 'career_talk', 'work_hard', 'qual_school', 'bookkeeping_exam']);
const STUDY_KINDS = new Set(['qualExam', 'qual', 'enroll', 'promotion']);
const SOCIAL_IDS = new Set(['hang_out', 'volunteer', 'hobby']);
const SOCIAL_KINDS = new Set(['contract', 'travel']);
const ACCEPT_IDS = new Set(['accept', 'go', 'invite', 'contact', 'yes']);

const category = (a) => {
  if (ROMANCE_IDS.has(a.id)) return 'romance';
  if (STUDY_IDS.has(a.id) || STUDY_KINDS.has(a.kind)) return 'study';
  if (SOCIAL_IDS.has(a.id) || SOCIAL_KINDS.has(a.kind)) return 'social';
  return 'other';
};
const isSchoolOption = (o) => !!SCHOOLS[o.id] || /^univ/.test(o.id);

/** 行動パターン。act: 行動カテゴリの重み / pick: 必須選択の選択肢の重み / acts: 任意行動をするか */
export const PATTERNS = {
  balance: { label: '① バランス重視', policy: 'balance', acts: true, act: {}, pick: () => 1 },
  study: { label: '② 学習・仕事重視', policy: 'int', acts: true, act: { study: 4, romance: 0.3 }, pick: (pd, o) => (isSchoolOption(o) ? 3 : 1) },
  romance: { label: '③ 恋愛重視', policy: 'soc', acts: true, act: { romance: 4 }, pick: (pd, o) => (ACCEPT_IDS.has(o.id) ? 4 : 1) },
  social: { label: '④ 交流・趣味重視', policy: 'soc', acts: true, act: { social: 4 }, pick: () => 1 },
  auto: { label: '⑤ 完全おまかせ', policy: 'balance', acts: false, act: {}, pick: () => 1 },
};

export function playLife(seed, pat) {
  const rng = createRng(seed);
  let s = generateBirth(rng);
  s = G.setPolicy(s, s.rev, pat.policy);
  const st = { prompts: 0, required: 0, optional: 0, kinds: {}, notices: 0, hobbyYears: 0, hobbyCount: 0, hobbyCost: 0, maxLoan: 0,
    healthHobby: false, anyHobby: false, workYears: 0, adultYears: 0, idleYears: 0 };
  let lastAge = s.player.age;
  let guard = 0;
  const yearEnd = () => {
    // 年が進んだら、その年の趣味の保有数と年間費用を記録する（18歳以上）
    const p = s.player;
    if (p.age !== lastAge) {
      const h = s.ledgerHistory.at(-1);
      if (h && h.age >= 18) {
        st.hobbyYears++;
        st.hobbyCount += (p.contracts || []).length;
        st.hobbyCost -= h.extras.filter((e) => e.type === 'contract').reduce((a, e) => a + e.amount, 0);
      }
      st.maxLoan = Math.max(st.maxLoan, p.loan?.balance || 0);
      // UAT3 021〜023 の追加指標（旧版のコードでも同じ定義で数えられるように、状態だけを見る）
      const cs = (p.contracts || []).map((c) => c.id);
      if (cs.length) st.anyHobby = true;
      if (cs.some((id) => HEALTH_HOBBIES.includes(id))) st.healthHobby = true;
      if (s.phase !== 'ended' && p.age >= 22 && p.age <= 64) {
        st.adultYears++;
        if (p.job) st.workYears++;
      }
      if (s.phase !== 'ended' && p.age >= 18 && p.age <= 64 && !p.job && !p.school && !p.retired && !p.flags?.ronin &&
          !['専業主婦・主夫', '資産生活者'].includes(p.lifeStatus)) st.idleYears++;
      lastAge = p.age;
    }
  };
  while (s.phase !== 'ended' && guard++ < 6000) {
    while (s.notices?.length) { st.notices++; s = G.acknowledgeNotice(s, s.rev, s.notices[0].id); }
    if (s.lastResult?.show && !s.lastResult.seen) s = G.acknowledgeResult(s, s.rev, s.lastResult.id);
    if (s.pending) {
      const pd = s.pending;
      st.prompts++;
      const key = pd.type === 'relation' ? `relation:${pd.ctx.kind}` : pd.type;
      st.kinds[key] = (st.kinds[key] || 0) + 1;
      if (REQUIRED.has(pd.type)) st.required++; else st.optional++;
      const opts = pd.options.filter((o) => !o.disabled);
      const pick = rng.weighted(opts, (o) => (pd.type === 'exam_high' && o.id === 'work' ? 0.1 : pat.pick(pd, o)));
      s = G.resolvePending(s, s.rev, pd.id, pick.id, rng);
      yearEnd();
      continue;
    }
    const acts = G.getActions(s);
    const en = acts.filter((a) => a.enabled);
    if (pat.acts && s.phase === 'actions' && s.year.actionsLeft > 0 && en.length && rng.chance(0.6)) {
      const p = s.player;
      const idle = p.age >= 18 && p.age < 65 && !p.job && !p.school && !p.retired;
      const rare = new Set(['breakup', 'quit_job', 'leave', 'brand', 'fine_dining', ...(p.age < 65 ? ['retire'] : [])]);
      const a = rng.weighted(en, (x) => (rare.has(x.id) ? 0.05 : idle && x.kind === 'jobSearch' ? 6 : 1) * (pat.act[category(x)] ?? 1));
      try {
        if (a.kind === 'jobSearch') {
          s = G.viewJobs(s, s.rev, rng);
          const ls = G.jobListings(s).filter((l) => l.eligible && !l.applied);
          if (ls.length && a.canApply) s = G.performAction(s, s.rev, 'job_search', { listingId: rng.pick(ls).id }, rng);
          else s = G.advanceYear(s, s.rev, rng, { routine: true });
          yearEnd();
          continue;
        }
        if (a.targets || ['spend_time', 'confess', 'enroll'].includes(a.id)) {
          const t = G.actionTargets(s, a.id).filter((x) => !x.disabled);
          if (t.length) { const tg = rng.pick(t); s = G.performAction(s, s.rev, a.id, { personId: tg.id, courseId: tg.id, targetId: tg.id }, rng); }
          else s = G.advanceYear(s, s.rev, rng, { routine: true });
          yearEnd();
          continue;
        }
        if (a.options) {
          const o = rng.pick(a.options.filter((x) => !x.disabled));
          s = G.performAction(s, s.rev, a.id, { contractId: o.id, optionId: o.id }, rng);
          continue;
        }
        s = G.performAction(s, s.rev, a.id, {}, rng);
      } catch (e) {
        if (e.code === 'stale') throw e;
        s = G.advanceYear(s, s.rev, rng, { routine: true });
        yearEnd();
      }
      continue;
    }
    s = G.advanceYear(s, s.rev, rng, { routine: true });
    yearEnd();
  }
  return { s, st };
}

/** 健康系の趣味（旧版の「ジム」も含む） */
const HEALTH_HOBBIES = ['gym', 'walking', 'running'];
const median = (xs) => {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const avg = (xs) => (xs.length ? sum(xs) / xs.length : 0);
const avgOrNull = (xs) => (xs.length ? avg(xs) : null);
const ratio = (a, b) => (b ? a / b : null);
const isUniv = (id) => id === 'university' || SCHOOLS[id]?.kind === 'university';
const TERTIARY = (id) => isUniv(id) || ['nursing', 'vocational', 'care_course'].includes(id);

/** 指標を計算する。値は数値（割合は0〜1）、母数は文章 */
function metrics(lives) {
  const reached = (age) => lives.filter(({ s }) => s.death.age >= age);
  const tl = (s, type, pred = () => true) => s.timeline.filter((t) => t.type === type && pred(t));
  const entered = (s, pred) => tl(s, 'school_enter', (t) => pred(t.schoolId)).length > 0;
  const gradU = (s) => tl(s, 'school_grad', (t) => isUniv(t.schoolId)).length > 0;
  const r16 = reached(16), r19 = reached(19), r23 = reached(23), r18 = reached(18), r22 = reached(22), r50 = reached(50);
  const dated = (s) => s.people.some((x) => x.sinceAge !== null && x.sinceAge !== undefined);
  const marriedAges = (s) => s.people.filter((x) => x.marriedAge !== null && x.marriedAge !== undefined).map((x) => x.marriedAge);
  const marriages = sum(lives.map(({ s }) => marriedAges(s).length));
  const divorces = sum(lives.map(({ s }) => tl(s, 'divorce').length));
  const firstMarriage = lives.map(({ s }) => marriedAges(s)).filter((a) => a.length).map((a) => Math.min(...a));
  const incomes = lives.flatMap(({ s }) => s.ledgerHistory.filter((h) => h.age >= 22 && h.age <= 64 && h.income > 0).map((h) => h.income));
  const univEntrants = r19.filter(({ s }) => entered(s, isUniv));
  const tertiary = lives.filter(({ s }) => entered(s, TERTIARY));
  const borrowers = lives.filter(({ s }) => (s.player.loan?.borrowed || 0) > 0);
  const loanDebt = (s) => s.player.loan?.balance || 0;
  const net = (s) => s.player.savings - loanDebt(s);
  const hy = sum(lives.map(({ st }) => st.hobbyYears));
  const out = [
    ['lifespan', '平均寿命（歳）', avg(lives.map(({ s }) => s.death.age)), '全人生'],
    ['lifespan_median', '寿命の中央値（歳）', median(lives.map(({ s }) => s.death.age)), '全人生'],
    ['lifespan_min', '最低寿命（歳）', Math.min(...lives.map(({ s }) => s.death.age)), '全人生'],
    ['lifespan_max', '最高寿命（歳）', Math.max(...lives.map(({ s }) => s.death.age)), '全人生'],
    ['death_u40', '40歳未満の死亡割合', ratio(lives.filter(({ s }) => s.death.age < 40).length, lives.length), '全人生'],
    ['death_u65', '65歳未満の死亡割合', ratio(lives.filter(({ s }) => s.death.age < 65).length, lives.length), '全人生'],
    ['live_90', '90歳以上まで生存した割合', ratio(lives.filter(({ s }) => s.death.age >= 90).length, lives.length), '全人生'],
    ['live_100', '100歳以上まで生存した割合', ratio(lives.filter(({ s }) => s.death.age >= 100).length, lives.length), '全人生'],
    ['health_hobby_rate', '健康系の趣味を持った割合', ratio(r18.filter(({ st }) => st.healthHobby).length, r18.length), '18歳まで生きた人生'],
    ['lifespan_health_hobby', '平均寿命：健康系の趣味あり（歳）', avgOrNull(r18.filter(({ st }) => st.healthHobby).map(({ s }) => s.death.age)), '18歳まで生き、健康系の趣味（散歩・ランニング・ジム）を続けたことがある人生'],
    ['lifespan_no_health_hobby', '平均寿命：健康系の趣味なし（歳）', avgOrNull(r18.filter(({ st }) => !st.healthHobby).map(({ s }) => s.death.age)), '18歳まで生き、健康系の趣味を持たなかった人生'],
    ['lifespan_no_hobby', '平均寿命：趣味なし（歳）', avgOrNull(r18.filter(({ st }) => !st.anyHobby).map(({ s }) => s.death.age)), '18歳まで生き、趣味（年間契約）を1つも持たなかった人生'],
    ['high', '高校進学率', ratio(r16.filter(({ s }) => entered(s, (id) => ['high', 'high_easy'].includes(id))).length, r16.length), '16歳まで生きた人生'],
    ['univ', '大学進学率', ratio(univEntrants.length, r19.length), '19歳まで生きた人生（成人後の入学も含む）'],
  ];
  // 大学区分別の進学割合（大学に入学した人生のうち、最初に入った大学の区分）
  const tiers = {};
  for (const { s } of univEntrants) {
    const first = tl(s, 'school_enter', (t) => isUniv(t.schoolId))[0];
    tiers[first.schoolId] = (tiers[first.schoolId] || 0) + 1;
  }
  for (const [id, n] of Object.entries(tiers).sort((a, b) => b[1] - a[1])) {
    out.push([`tier_${id}`, `大学区分：${SCHOOLS[id]?.label || id}`, ratio(n, univEntrants.length), '大学に入学した人生']);
  }
  out.push(
    ['univ_grad', '大学卒業率', ratio(r23.filter(({ s }) => gradU(s)).length, r23.length), '23歳まで生きた人生'],
    ['univ_grad_of_entrants', '大学卒業率（入学者中）', ratio(r23.filter(({ s }) => gradU(s)).length, r23.filter(({ s }) => entered(s, isUniv)).length), '23歳まで生き、大学に入学した人生'],
    ['loan_rate', '奨学金利用率', ratio(borrowers.length, tertiary.length), '大学・専門学校・看護学校・介護福祉の課程に入学した人生'],
    ['loan_max', '平均奨学金残高（最大時・万円）', avg(borrowers.map(({ st }) => st.maxLoan)), '奨学金を借りた人生'],
    ['loan_paid', '奨学金完済率', borrowers.length ? ratio(borrowers.filter(({ s }) => loanDebt(s) <= 0).length, borrowers.length) : null, '奨学金を借りた人生（死亡時に残高0）'],
    ['loan_paid_60', '奨学金完済率（60歳まで生きた人生）', borrowers.length ? ratio(borrowers.filter(({ s }) => s.death.age >= 60 && loanDebt(s) <= 0).length, borrowers.filter(({ s }) => s.death.age >= 60).length) : null, '奨学金を借り、60歳まで生きた人生'],
    ['loan_end', '死亡時の平均奨学金残高（万円）', avg(borrowers.map(({ s }) => loanDebt(s))), '奨学金を借りた人生'],
    ['quals', '平均資格取得数', avg(r22.map(({ s }) => s.player.quals.length)), '22歳まで生きた人生'],
    ['hobbies', '平均趣味保有数（年間契約）', hy ? sum(lives.map(({ st }) => st.hobbyCount)) / hy : 0, '18歳以上の人年（年末時点の契約数）'],
    ['hobby_cost', '年間平均趣味費用（万円）', hy ? sum(lives.map(({ st }) => st.hobbyCost)) / hy : 0, '18歳以上の人年（年間契約の支払い）'],
    ['met', '平均出会い人数', avg(lives.map(({ s }) => s.people.length)), '全人生（人物一覧に加わった人）'],
    ['dated', '交際経験率', ratio(r18.filter(({ s }) => dated(s)).length, r18.length), '18歳まで生きた人生'],
    ['married', '結婚経験率', ratio(r50.filter(({ s }) => marriedAges(s).length).length, r50.length), '50歳まで生きた人生'],
    ['first_marriage', '平均初婚年齢（歳）', avg(firstMarriage), '結婚した人生'],
    ['divorce', '離婚率', ratio(divorces, marriages), '結婚の件数（再婚を含む）'],
    ['employment', '就業率', ratio(sum(lives.map(({ st }) => st.workYears)), sum(lives.map(({ st }) => st.adultYears))), '22〜64歳の人年（アルバイト・休職中を含む）'],
    ['idle_years', '無職期間の平均年数', avg(r18.map(({ st }) => st.idleYears)), '18歳まで生きた人生（18〜64歳で仕事・学校・浪人・引退・専業主婦（主夫）・資産生活者のどれでもない年）'],
    ['income', '平均年収（万円）', avg(incomes), '22〜64歳で収入のあった人年'],
    ['savings', '死亡時の平均貯金額（万円）', avg(lives.map(({ s }) => s.player.savings)), '全人生'],
    ['networth', '死亡時の平均純資産額（万円）', avg(lives.map(({ s }) => net(s))), '全人生（貯金−奨学金残高）'],
    ['negative', '死亡時に貯金がマイナスの割合', ratio(lives.filter(({ s }) => s.player.savings < 0).length, lives.length), '全人生'],
    ['prompts', '1人生あたりの平均選択回数', avg(lives.map(({ st }) => st.prompts)), '全人生（選択画面の表示回数）'],
    ['prompts_required', '　うち必須（受験・進路・学費・内定）', avg(lives.map(({ st }) => st.required)), '全人生'],
    ['prompts_per_year', '1年あたりの選択回数', sum(lives.map(({ st }) => st.prompts)) / sum(lives.map(({ s }) => s.death.age + 1)), '全人年'],
  );
  // 資格別取得率（22歳まで生きた人生）
  const qualCount = {};
  for (const { s } of r22) for (const q of s.player.quals) qualCount[q] = (qualCount[q] || 0) + 1;
  const qualRates = Object.fromEntries(Object.entries(qualCount).sort((a, b) => b[1] - a[1]).map(([q, n]) => [q, n / r22.length]));
  return { rows: out, qualRates, r22: r22.length };
}

const fmt = (key, v) => {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (/^(high|univ|tier_|univ_grad|loan_rate|loan_paid|loan_paid_60|dated|married|divorce|negative|death_|live_|health_hobby_rate|employment)/.test(key) && !/^(loan_max|loan_end)/.test(key)) return `${(v * 100).toFixed(1)}％`;
  if (/^(lifespan|first_marriage|met|quals|hobbies|prompts|idle_years)/.test(key)) return v.toFixed(2);
  return Math.round(v).toLocaleString('ja-JP');
};

// 直接実行したときだけ集計する（調査用に playLife を import できるように）
if (process.argv[1]?.endsWith('simulate.mjs')) {
const names = patternArg === 'all' ? Object.keys(PATTERNS) : patternArg.split(',');
const results = {};
const t0 = Date.now();
for (const name of names) {
  const pat = PATTERNS[name];
  if (!pat) throw new Error(`パターンがありません: ${name}`);
  const lives = [];
  const kinds = {};
  for (let i = 0; i < N; i++) {
    const r = playLife(SEED0 + i, pat);
    for (const [k, v] of Object.entries(r.st.kinds)) kinds[k] = (kinds[k] || 0) + v;
    lives.push(r);
  }
  const m = metrics(lives);
  const types = {};
  for (const { s } of lives) for (const t of s.timeline) types[t.type] = (types[t.type] || 0) + 1;
  results[name] = { label: pat.label, ...m, prompts: kinds, timelineTypes: types, events: avg(lives.map(({ s }) => s.timeline.filter((t) => TIMELINE_GROUPS[t.type] !== 'daily').length)) };
}
const ms = Date.now() - t0;

// 表（行＝指標、列＝パターン）
const keys = [];
for (const n of names) for (const r of results[n].rows) if (!keys.some((k) => k[0] === r[0])) keys.push([r[0], r[1], r[3]]);
const cell = (n, key) => results[n].rows.find((r) => r[0] === key)?.[2];
console.log(`# ${N}人生 × ${names.length}パターン（シード ${SEED0}〜${SEED0 + N - 1}、${(ms / 1000).toFixed(1)}秒）\n`);
console.log(`| 指標 | ${names.map((n) => results[n].label).join(' | ')} | 母数 |`);
console.log(`|---|${names.map(() => '---').join('|')}|---|`);
for (const [k, label, denom] of keys) console.log(`| ${label} | ${names.map((n) => fmt(k, cell(n, k))).join(' | ')} | ${denom} |`);
console.log('\n## 資格別取得率（22歳まで生きた人生）');
for (const n of names) console.log(`${results[n].label}: ${Object.entries(results[n].qualRates).map(([q, v]) => `${q} ${(v * 100).toFixed(1)}％`).join('、') || 'なし'}`);
console.log('\n## 選択の内訳（合計）');
for (const n of names) console.log(`${results[n].label}: ${JSON.stringify(results[n].prompts)}`);

if (csvOut) {
  const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const lines = [['key', 'metric', ...names.map((n) => results[n].label), 'denominator'].map(esc).join(',')];
  for (const [k, label, denom] of keys) {
    lines.push([k, label, ...names.map((n) => { const v = cell(n, k); return v === null || v === undefined ? '' : Number(v.toFixed(4)); }), denom].map(esc).join(','));
  }
  fs.writeFileSync(csvOut, `${lines.join('\n')}\n`);
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ lives: N, seeds: [SEED0, SEED0 + N - 1], ms, results }, null, 1));
}
