// 1,000人生のバランス確認シミュレーション（UAT2）。
// 使い方: node tools/simulate.mjs [人数=1000] [開始シード=1] [--json 出力先]
//
// 方針（自動進行で遊ぶプレイヤーを模す）
// - 出生は通常どおり抽選（generateBirth、国・地域・家庭もランダム）。生活方針は人生ごとに5種から無作為に選ぶ。
// - 毎年、任意行動が残っていれば 60％ の確率で、選べる行動から重みつきの無作為で1つ行う（求人は応募まで行う）。
//   重み：ふつうの行動 1。関係を終わらせる・仕事を辞める・休職・引退（65歳未満）・ブランド品・高級レストランは 0.05
//   （一様な無作為だと別れ・離職ばかり起き、実際の遊び方とかけ離れるため）。
//   18〜64歳で仕事も学校もないときは「求人を見る」を重み 6 にする（仕事を探す普通のプレイヤーを想定）。
//   残りの 40％ は何もせず、自動進行と同じく advanceYear(routine: true) で年を進める。
// - 必須の選択（受験・進路・告白・出会いなど）は、選べる選択肢から無作為に選ぶ。通知は確認して閉じる。
//   ただし中学卒業時の「進学せずに働く」だけは重み 0.1（ほとんどの人が高校に進む前提。一様だと3人に1人が働く）。
// - 乱数のイベント・死亡は本番と同じ（強制オプションなし）。
import { createRng } from '../src/engine/rng.js';
import { generateBirth } from '../src/engine/birth.js';
import * as G from '../src/engine/game.js';
import { SCHOOL_LIFE } from '../src/data/schoolLife.js';
import { KID_ACTIVITIES } from '../src/engine/childhood.js';
import { ENCOUNTERS } from '../src/data/relationships.js';
import { TIMELINE_GROUPS } from '../src/data/timelineTypes.js';
import fs from 'node:fs';

const args = process.argv.slice(2);
const jsonAt = args.indexOf('--json');
const jsonOut = jsonAt >= 0 ? args.splice(jsonAt, 2)[1] : null;
const N = Number(args[0] || 1000);
const SEED0 = Number(args[1] || 1);
const POLICIES = ['balance', 'int', 'soc', 'art', 'sport'];
const REQUIRED = new Set(['exam_high', 'after_high', 'after_grad', 'exam_retry', 'job_offer', 'school']);

function playLife(seed) {
  const rng = createRng(seed);
  let s = generateBirth(rng);
  s = G.setPolicy(s, s.rev, POLICIES[seed % POLICIES.length]);
  const st = { prompts: 0, required: 0, optional: 0, kinds: {}, kidOffered: new Set(), kidChosen: new Set(), notices: 0 };
  let guard = 0;
  while (s.phase !== 'ended' && guard++ < 5000) {
    while (s.notices?.length) { st.notices++; s = G.acknowledgeNotice(s, s.rev, s.notices[0].id); }
    if (s.lastResult?.show && !s.lastResult.seen) s = G.acknowledgeResult(s, s.rev, s.lastResult.id);
    if (s.pending) {
      const pd = s.pending;
      st.prompts++;
      const key = pd.type === 'relation' ? `relation:${pd.ctx.kind}` : pd.type;
      st.kinds[key] = (st.kinds[key] || 0) + 1;
      if (REQUIRED.has(pd.type)) st.required++; else st.optional++;
      const opts = pd.options.filter((o) => !o.disabled);
      const pick = rng.weighted(opts, (o) => (pd.type === 'exam_high' && o.id === 'work' ? 0.1 : 1));
      s = G.resolvePending(s, s.rev, pd.id, pick.id, rng);
      continue;
    }
    const acts = G.getActions(s);
    for (const a of acts) if (a.kind === 'kid') st.kidOffered.add(a.id);
    const en = acts.filter((a) => a.enabled);
    if (s.phase === 'actions' && s.year.actionsLeft > 0 && en.length && rng.chance(0.6)) {
      const p = s.player;
      const idle = p.age >= 18 && p.age < 65 && !p.job && !p.school && !p.retired;
      const rare = new Set(['breakup', 'quit_job', 'leave', 'brand', 'fine_dining', ...(p.age < 65 ? ['retire'] : [])]);
      const a = rng.weighted(en, (x) => (rare.has(x.id) ? 0.05 : idle && x.kind === 'jobSearch' ? 6 : 1));
      try {
        if (a.kind === 'kid') st.kidChosen.add(a.id);
        if (a.kind === 'jobSearch') {
          s = G.viewJobs(s, s.rev, rng);
          const ls = G.jobListings(s).filter((l) => l.eligible && !l.applied);
          if (ls.length && a.canApply) s = G.performAction(s, s.rev, 'job_search', { listingId: rng.pick(ls).id }, rng);
          else s = G.advanceYear(s, s.rev, rng, { routine: true });
          continue;
        }
        if (['spend_time', 'confess', 'enroll'].includes(a.id)) {
          const t = G.actionTargets(s, a.id).filter((x) => !x.disabled);
          if (t.length) { const tg = rng.pick(t); s = G.performAction(s, s.rev, a.id, { personId: tg.id, courseId: tg.id }, rng); }
          else s = G.advanceYear(s, s.rev, rng, { routine: true });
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
      }
      continue;
    }
    s = G.advanceYear(s, s.rev, rng, { routine: true });
  }
  return { s, st };
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const avg = (xs) => (xs.length ? sum(xs) / xs.length : 0);
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}％（${a}/${b}）` : '—');
const f1 = (v) => v.toFixed(1);

const lives = [];
const kidOffered = new Set();
const kidChosen = new Set();
const kinds = {};
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const { s, st } = playLife(SEED0 + i);
  st.kidOffered.forEach((x) => kidOffered.add(x));
  st.kidChosen.forEach((x) => kidChosen.add(x));
  for (const [k, v] of Object.entries(st.kinds)) kinds[k] = (kinds[k] || 0) + v;
  lives.push({ s, st });
}
const ms = Date.now() - t0;

const reached = (age) => lives.filter(({ s }) => s.death.age >= age);
const tl = (s, type, pred = () => true) => s.timeline.filter((t) => t.type === type && pred(t));
const enter = (s, id) => tl(s, 'school_enter', (t) => (id === 'high' ? ['high', 'high_easy'].includes(t.schoolId) : t.schoolId === id)).length > 0;
const grad = (s, id) => tl(s, 'school_grad', (t) => t.schoolId === id).length > 0;
const r16 = reached(16), r19 = reached(19), r23 = reached(23), r18 = reached(18), r50 = reached(50);
const dated = (s) => s.people.some((x) => x.sinceAge !== null && x.sinceAge !== undefined);
const marriedAges = (s) => s.people.filter((x) => x.marriedAge !== null && x.marriedAge !== undefined).map((x) => x.marriedAge);
const marriages = sum(lives.map(({ s }) => marriedAges(s).length));
const divorces = sum(lives.map(({ s }) => tl(s, 'divorce').length));
const firstMarriage = lives.map(({ s }) => marriedAges(s)).filter((a) => a.length).map((a) => Math.min(...a));
const incomes = lives.flatMap(({ s }) => s.ledgerHistory.filter((h) => h.age >= 22 && h.age <= 64 && h.income > 0).map((h) => h.income));
const lifeAvgIncome = lives.map(({ s }) => {
  const xs = s.ledgerHistory.filter((h) => h.age >= 22 && h.age <= 64);
  return xs.length ? avg(xs.map((h) => h.income)) : null;
}).filter((v) => v !== null);
const events = lives.map(({ s }) => s.timeline.filter((t) => TIMELINE_GROUPS[t.type] !== 'daily').length);
const seenLife = new Set(lives.flatMap(({ s }) => s.seenLife || []));
const encounterBy = {};
for (const { s } of lives) for (const x of s.people) if (x.metVia) encounterBy[x.metVia] = (encounterBy[x.metVia] || 0) + 1;
for (const { s } of lives) for (const t of tl(s, 'meet_pass')) encounterBy._passed = (encounterBy._passed || 0) + 1;
const typeCount = {};
for (const { s } of lives) for (const t of s.timeline) typeCount[t.type] = (typeCount[t.type] || 0) + 1;

const out = {
  policy: '自動進行＋無作為な選択（tools/simulate.mjs 冒頭参照）', lives: N, seeds: `${SEED0}〜${SEED0 + N - 1}`, ms,
  metrics: [
    ['平均寿命', `${f1(avg(lives.map(({ s }) => s.death.age)))}歳`, '全人生'],
    ['高校進学率', pct(r16.filter(({ s }) => enter(s, 'high')).length, r16.length), '16歳まで生きた人生'],
    ['大学進学率', pct(r19.filter(({ s }) => enter(s, 'university')).length, r19.length), '19歳まで生きた人生'],
    ['大学卒業率', pct(r23.filter(({ s }) => grad(s, 'university')).length, r23.length), '23歳まで生きた人生'],
    ['大学卒業率（入学者中）', pct(r23.filter(({ s }) => grad(s, 'university')).length, r23.filter(({ s }) => enter(s, 'university')).length), '23歳まで生き、大学に入学した人生'],
    ['平均出会い人数', `${f1(avg(lives.map(({ s }) => s.people.length)))}人`, '全人生（人物一覧に加わった人。知り合ってそれきりの人を除く）'],
    ['交際経験率', pct(r18.filter(({ s }) => dated(s)).length, r18.length), '18歳まで生きた人生'],
    ['結婚経験率', pct(r50.filter(({ s }) => marriedAges(s).length).length, r50.length), '50歳まで生きた人生'],
    ['平均初婚年齢', `${f1(avg(firstMarriage))}歳`, '結婚した人生'],
    ['離婚率', pct(divorces, marriages), '結婚の件数（再婚を含む）'],
    ['生涯未婚率', pct(r50.filter(({ s }) => !marriedAges(s).length).length, r50.length), '50歳まで生きた人生'],
    ['平均年収（22〜64歳・収入のあった年）', `${Math.round(avg(incomes))}万円`, `${incomes.length}人年`],
    ['平均年収（22〜64歳・人生ごとの平均の平均、無収入年を含む）', `${Math.round(avg(lifeAvgIncome))}万円`, '22歳まで生きた人生'],
    ['死亡時の平均貯金', `${Math.round(avg(lives.map(({ s }) => s.player.savings)))}万円`, '全人生'],
    ['1人生あたりの平均イベント数', `${f1(avg(events))}件`, '全人生（年表の項目のうち日常の行動を除く）'],
    ['1人生あたりの平均選択回数', `${f1(avg(lives.map(({ st }) => st.prompts)))}回（必須 ${f1(avg(lives.map(({ st }) => st.required)))}・任意 ${f1(avg(lives.map(({ st }) => st.optional)))}）`, '全人生（必須の選択画面の表示回数）'],
    ['1人生あたりの節目の通知', `${f1(avg(lives.map(({ st }) => st.notices)))}回`, '全人生'],
  ],
  coverage: {
    kidOffered: `${kidOffered.size}/${KID_ACTIVITIES.length}`,
    kidChosen: `${kidChosen.size}/${KID_ACTIVITIES.length}`,
    kidNeverOffered: KID_ACTIVITIES.filter((k) => !kidOffered.has(k.id)).map((k) => `${k.id} ${k.label}`),
    schoolLife: `${seenLife.size}/${SCHOOL_LIFE.length}`,
    schoolLifeNever: SCHOOL_LIFE.filter((e) => !seenLife.has(e.id)).map((e) => e.id),
    encounters: encounterBy,
    encounterNever: ENCOUNTERS.filter((e) => !encounterBy[e.id]).map((e) => e.id),
    prompts: kinds,
    timelineTypes: typeCount,
  },
};

console.log(`# ${N}人生シミュレーション（シード ${out.seeds}、${(ms / 1000).toFixed(1)}秒）\n`);
console.log('| 指標 | 値 | 母数 |\n|---|---|---|');
for (const [k, v, d] of out.metrics) console.log(`| ${k} | ${v} | ${d} |`);
console.log('\n## 発生状況');
console.log(JSON.stringify(out.coverage, null, 1));
if (process.env.SIM_DEBUG) {
  const hist = (xs, w = 5) => { const h = {}; for (const x of xs) { const k = Math.floor(x / w) * w; h[k] = (h[k] || 0) + 1; } return h; };
  const ps = lives.flatMap(({ s }) => s.people);
  console.log('交際開始年齢', hist(ps.filter((x) => x.sinceAge != null).map((x) => x.sinceAge)));
  console.log('結婚年齢', hist(ps.filter((x) => x.marriedAge != null).map((x) => x.marriedAge)));
  const ends = {}; for (const x of ps) if (x.endReason) ends[x.status + ':' + x.endReason] = (ends[x.status + ':' + x.endReason] || 0) + 1;
  console.log('関係の終わり', ends);
  const ts = {}; for (const { s } of lives) for (const t of s.timeline) if (['proposed','engaged','confessed','dating','breakup','propose_fail','marriage'].includes(t.type)) ts[t.type] = (ts[t.type] || 0) + 1;
  console.log(ts);
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
