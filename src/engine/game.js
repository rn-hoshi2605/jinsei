// ゲーム進行のAPI。UIはこのモジュールの関数だけで状態を変更する。
// すべての変更関数は (state, rev, ...) を受け取り、新しい state を返す（元の state は変更しない）。
// rev が現在の state.rev と一致しないときは拒否する（連打・二重送信で結果や費用を重複させない）。
import { routine, chooseScene, respond } from './routine.js';
import { SCENE_CHANCE } from '../data/routineRules.js';
import { ACTIONS, actionById } from '../data/actions.js';
import { SCHOOLS } from '../data/education.js';
import { jobById, RANKS } from '../data/jobs.js';
import { QUALIFICATIONS } from '../data/jobs.js';
import { rollSuccess } from './rng.js';
import { clone, clampStat, rangeRoll, yen } from './util.js';
import {
  snapshot, diffSnapshots, addTimeline, nextId, partner, activePeople, scaleCost, scaleIncome,
} from './state.js';
import { checkWhen } from './conditions.js';
import { applyExtra, settleYear, prepayOptions, payLoan } from './finance.js';
import {
  generateListings, listingView, acceptOffer, endCurrentJob, promotionCheck, promotionChance, applyRank, autoJobEligible, autoJobSearch,
} from './career.js';
import { AUTO_JOB_RULES } from '../data/jobCategories.js';
import {
  examChance, enrollSchool, graduate, adultCourseOptions, highSchoolOptions, afterHighOptions,
  enrollInfo, graduationInfo, afterGradOptions, pickSchoolLife, schoolYears, univOptions, univSelection, scholarChance, PLAN_LABELS,
} from './school.js';
import { qualDef, qualEligibility, studyQual, takeQualExam, qualView, decayQualStudy, qualCategories } from './quals.js';
import { QUAL_RULES } from '../data/qualifications.js';
import { UNIV_TIERS } from '../data/education.js';
import {
  createPerson, addAcquaintance, spendTime, confessCheck, confessChance, proposeCheck, proposeChance,
  startDating, engage, marry, endRelationship, yearlyRelationshipDrift, yearlyFriendship,
} from './romance.js';
import { pickRelationEvent, resolveRelation, relationshipLines, encounterCandidates, SEEK_ENCOUNTERS } from './relations.js';
import { offersKids, kidOffer, kidById, kidEffects, drawKidOffer } from './childhood.js';
import { addNotice } from './state.js';
import {
  applyEffects, pickRandomEvent, eventContext, fillText, eventOptions, resolveEventChoice, eventById,
} from './effects.js';
import { deathProbability, pickDeathCause, yearlyHealthDrift } from './mortality.js';
import { newYear } from './birth.js';
import { contractOptions, startContract, endContract, renewContracts, hasContract, hobbyEvent } from './contracts.js';
import { travelOptions, drawDestination, travelEpisode } from './travel.js';
import { RESULT_DEFS } from '../data/results.js';
import { JOBS } from '../data/jobs.js';
import { ROMANCE } from '../data/relationships.js';

export class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function setStatus(state,rev,value){
  const s=begin(state,rev),p=s.player;
  if(isBlocked(s)||p.job||p.school||p.retired||p.age<18||
     !['求職中','定職なし','無職','資産生活者','専業主婦・主夫'].includes(value)||
     (value==='専業主婦・主夫'&&partner(s)?.status!=='married')||
     (value==='資産生活者'&&p.savings<=0))throw new GameError('status','変更できません');
  p.lifeStatus=value;
  return commit(s);
}
export function setPolicy(state,rev,policy){
  const next=begin(state,rev);
  if(isBlocked(next)||!['balance','int','soc','art','sport'].includes(policy))throw new GameError('policy','方針を変更できません。');
  next.policy=policy;
  return commit(next);
}

function begin(state, rev) {
  if (state.rev !== rev) throw new GameError('stale', 'この操作はすでに処理されています。');
  const s = clone(state);
  return s;
}

function commit(s) {
  s.rev = (s.rev || 0) + 1;
  return s;
}

// ───────────────────────── 行動一覧

export function getActions(state) {
  if (state.phase !== 'actions') return [];
  const p = state.player;
  // 0〜2歳は自動で過ごす（任意の行動なし）
  if (p.age < INFANT_AUTO_AGE) return [];
  const out = [];
  const kidsMode = offersKids(state);
  if (kidsMode) {
    for (const id of kidOffer(state)) {
      const k = kidById(id);
      if (!k) continue;
      const enabled = state.year.actionsLeft > 0;
      out.push({ id, kind: 'kid', label: k.label, desc: k.category, note: null, confirm: null, cost: 0, effects: kidEffects(k), enabled, reason: enabled ? null : 'この年の行動回数を使い切った' });
    }
  }
  for (const def of ACTIONS) {
    if (kidsMode && def.childReplace) continue;
    if (!checkWhen(state, def.when)) continue;
    const item = { id: def.id, kind: def.kind || null, label: def.label, desc: def.desc, note: def.note || null, confirm: def.confirm || null, cost: def.cost ? scaleCost(state, def.cost) : 0, effects: def.effects || null, enabled: true, reason: null };
    if (def.kind === 'contract' || def.kind === 'travel' || def.kind === 'loanPrepay') {
      const opts = actionOptions(state, def.id);
      item.options = opts;
      item.minCost = Math.min(...opts.map((o) => o.cost ?? o.fee));
    }
    if (def.kind === 'qual') {
      item.options = qualActionOptions(state);
      item.minCost = item.options.length ? Math.min(...item.options.map((o) => o.cost)) : 0;
    }
    if (def.kind === 'jobSearch') {
      item.canApply = state.year.actionsLeft > 0;
      if (!item.canApply) item.note = '行動回数が残っていないため、応募は来年から';
    } else if (state.year.actionsLeft <= 0) {
      item.enabled = false;
      item.reason = 'この年の行動回数を使い切った';
    }
    if (item.enabled && item.cost && p.savings < item.cost) {
      item.enabled = false;
      item.reason = `貯金が足りない（${yen(item.cost)}必要）`;
    }
    if (item.enabled && item.options && !item.options.some((o) => !o.disabled)) {
      item.enabled = false;
      item.reason = item.options.every((o) => o.reason === '続けている') ? 'すべて続けている' : `貯金が足りない（${yen(item.minCost)}から）`;
    }
    if (item.enabled) {
      let chk = null;
      if (def.kind === 'promotion') chk = promotionCheck(state);
      if (def.kind === 'propose') chk = proposeCheck(state);
      if (def.kind === 'confess') {
        if (partner(state)) chk = { ok: false, reason: '交際・結婚中の相手がいる（初版は1人まで）' };
        else if (!activePeople(state).some((x) => x.status === 'acquaintance')) chk = { ok: false, reason: 'まだ知り合いがいない' };
      }
      if (chk && !chk.ok) {
        item.enabled = false;
        item.reason = chk.reason;
      }
    }
    if (item.enabled && def.kind === 'promotion') {
      const ch = promotionChance(state);
      item.pct = ch.pct;
      item.factors = ch.factors;
    }
    if (item.enabled && def.kind === 'treatment') {
      const ch = treatmentChance(state);
      item.pct = ch.pct;
      item.factors = ch.factors;
    }
    if (item.enabled && def.kind === 'propose') {
      const ch = proposeChance(state);
      item.pct = ch.pct;
      item.factors = ch.factors;
    }
    out.push(item);
  }
  return out;
}

/** 選択肢のある行動（年間契約・旅行）の選択肢。費用は国の物価係数を反映済み */
export function actionOptions(state, actionId) {
  const def = actionById(actionId);
  if (!def) return [];
  if (def.kind === 'contract') return contractOptions(state, def).map((o) => ({ ...o, cost: o.fee, annual: true }));
  if (def.kind === 'travel') return travelOptions(state);
  if (def.kind === 'loanPrepay') return prepayOptions(state);
  return [];
}

/** 資格に挑戦する：資格と方法（独学・スクール・受験）の組み合わせ。id は「資格ID:方法」 */
export function qualActionOptions(state) {
  const out = [];
  for (const c of qualCategories(state)) {
    for (const v of c.items) {
      if (!v.eligible) continue;
      const modes = [['self', '独学', v.selfFee], ['school', 'スクール', v.schoolFee], ['exam', '受験', v.examFee]];
      for (const [mode, label, cost] of modes) {
        if (cost === null || cost === undefined) continue;
        const reason = state.player.savings < cost ? `貯金が足りない（${yen(cost)}必要）` : null;
        out.push({ id: `${v.id}:${mode}`, qualId: v.id, mode, cat: c.id, label: `${v.label}：${label}`, cost, disabled: !!reason, reason });
      }
    }
  }
  return out;
}

/** 年間契約の解約（行動回数を使わない・返金なし） */
export function cancelContract(state, rev, contractId) {
  const s = begin(state, rev);
  if (s.phase !== 'actions') throw new GameError('phase', '今はやめられません。');
  if (!hasContract(s, contractId)) throw new GameError('unavailable', 'この趣味は続けていません。');
  endContract(s, contractId, 'やめた');
  return commit(s);
}

/** 結果を確認した（同じ結果を二度表示しない。再抽選はしない） */
export function acknowledgeResult(state, rev, resultId) {
  const s = begin(state, rev);
  if (!s.lastResult || s.lastResult.id !== resultId) throw new GameError('stale', 'この結果はすでに確認済みです。');
  s.lastResult.seen = true;
  return commit(s);
}

/** 0〜2歳は任意の行動なし（自動進行） */
export const INFANT_AUTO_AGE = 3;

/** 節目の通知を確認した */
export function acknowledgeNotice(state, rev, noticeId) {
  const s = begin(state, rev);
  const list = s.notices || [];
  if (!list.some((n) => n.id === noticeId)) throw new GameError('stale', 'この通知はすでに確認済みです。');
  s.notices = list.filter((n) => n.id !== noticeId);
  return commit(s);
}

export function treatmentChance(state) {
  const h = state.player.stats.health;
  const factors = [{ label: '基本', value: 45 }, { label: `健康（${h}）`, value: Math.round(h * 0.4) }];
  return { pct: Math.max(5, Math.min(95, factors.reduce((s, f) => s + f.value, 0))), factors };
}

/** 対象を選ぶ行動（告白・一緒に過ごす）の候補 */
export function actionTargets(state, actionId) {
  const people = activePeople(state);
  if (actionId === 'spend_time') return people.map((x) => ({ id: x.id, label: `${x.name}と過ごす`, person: x, pct: null }));
  if (actionId === 'confess') {
    return people.filter((x) => x.status === 'acquaintance').map((x) => {
      const chk = confessCheck(state, x);
      const ch = confessChance(state, x);
      return { id: x.id, label: `${x.name}に告白する`, person: x, pct: chk.ok ? ch.pct : null, factors: ch.factors, disabled: !chk.ok, reason: chk.reason };
    });
  }
  if (actionId === 'enroll') return adultCourseOptions(state);
  return [];
}

// ───────────────────────── 求人

/** 求人を見る（行動回数を消費しない）。同じ年の間は同じ求人を表示する。 */
export function viewJobs(state, rev, rng) {
  const s = begin(state, rev);
  if (s.phase !== 'actions' || s.pending) throw new GameError('busy', '先に選択を終えてください。');
  if (!s.year.listings || s.year.listings.age !== s.player.age) s.year.listings = generateListings(s, rng);
  return commit(s);
}

export function jobListings(state) {
  if (!state.year.listings) return [];
  return state.year.listings.items.map((l) => listingView(state, l));
}

// ───────────────────────── 行動の実行

export function performAction(state, rev, actionId, params = {}, rng) {
  const s = begin(state, rev);
  if (s.phase !== 'actions') throw new GameError('phase', '今は行動できません。');
  if (s.pending) throw new GameError('pending', '先に選択を終えてください。');
  if (actionId.startsWith('kid:')) return performKid(s, actionId, rng);
  const def = actionById(actionId);
  const item = getActions(s).find((a) => a.id === actionId);
  if (!def || !item) throw new GameError('unavailable', 'この行動は今は選べません。');
  if (!item.enabled) throw new GameError('disabled', item.reason);
  const p = s.player;
  const before = snapshot(s);
  let res = { title: def.label, text: '', success: null, pct: null, roll: null, notes: [] };

  const pay = () => {
    if (item.cost) applyExtra(s, def.label, -item.cost);
  };
  const roll = (pct) => {
    const r = rollSuccess(pct, rng);
    res.pct = r.pct;
    res.roll = r.roll;
    res.success = r.success;
    return r.success;
  };

  switch (def.kind) {
    case null:
    case undefined: {
      pay();
      if (def.income) applyExtra(s, 'アルバイト代', scaleIncome(s, def.income) || 1);
      res.notes = applyEffects(s, def.effects, rng, { tag: def.tag, label: def.label });
      if(def.id==='leave'||def.id==='resume')p.job.leave=def.id==='leave';
      res.text = flavorText(def.id);
      break;
    }
    case 'jobSearch': {
      if (s.year.actionsLeft <= 0) throw new GameError('disabled', '行動回数が残っていません。');
      const listing = s.year.listings?.items.find((l) => l.id === params.listingId);
      if (!listing || s.year.listings.age !== p.age) throw new GameError('unavailable', '求人が見つかりません。');
      if (listing.applied) throw new GameError('disabled', 'この求人には応募済みです。');
      const view = listingView(s, listing);
      if (!view.eligible) throw new GameError('disabled', view.reasons.join('、'));
      listing.applied = true;
      p.applications++;
      res.key = 'job';
      res.label = listing.title;
      if (roll(view.pct)) {
        addTimeline(s, 'job_offer', `${listing.title}に応募し、内定を得た。`, { jobId: listing.jobId });
        res.text = `${listing.title}（提示年収${yen(listing.salary)}）から内定が出た。承諾するか辞退するかを選ぶ。`;
        s.pending = {
          id: nextId(s, 'pd'), source: 'action', type: 'job_offer', title: '内定の返事', text: res.text,
          options: [
            { id: 'accept', label: '承諾する', pct: null, note: offerNote(s, listing) },
            { id: 'decline', label: '辞退する', pct: null, note: '今の状況を続ける' },
          ],
          ctx: { listing: { ...listing } },
        };
      } else {
        p.rejections++;
        addTimeline(s, 'job_reject', `${listing.title}に応募したが、不採用だった。`, { jobId: listing.jobId });
        res.text = `${listing.title}は不採用だった。${p.job ? '今の仕事と年収はそのまま。' : ''}別の求人への応募や、勉強して来年に備えることもできる。`;
      }
      break;
    }
    case 'contract': {
      const opt = actionOptions(s, actionId).find((o) => o.id === params.contractId);
      if (!opt) throw new GameError('unavailable', '契約が見つかりません。');
      if (opt.disabled) throw new GameError('disabled', opt.reason);
      const out = startContract(s, opt.id, rng);
      res.title = `${opt.label}を始めた`;
      res.notes = out.notes;
      res.text = `趣味として${opt.label}を始めた（1年分の費用${yen(out.fee)}）。来年からは年の初めに自動で続き、費用を払う（行動回数は使わない。家計の画面からいつでもやめられる）。`;
      break;
    }
    case 'travel': {
      const opt = travelOptions(s).find((o) => o.id === params.optionId);
      if (!opt) throw new GameError('unavailable', '旅行の種類が見つかりません。');
      if (opt.disabled) throw new GameError('disabled', opt.reason);
      const dest = drawDestination(s, opt.id, rng);
      applyExtra(s, `${opt.label}（${dest.text}）`, -opt.cost, 'travel');
      res.notes = applyEffects(s, opt.effects, rng, { label: opt.label });
      const ep = travelEpisode(opt.id, dest.place || dest.country, rng);
      addTimeline(s, 'travel', `${opt.label}で${dest.text}へ行った。${ep}`);
      res.title = `${opt.label}の思い出`;
      res.travel = { destination: dest.text, cost: opt.cost, episode: ep };
      res.text = `${dest.text}へ${opt.label}に出かけた（費用${yen(opt.cost)}）。${ep}`;
      break;
    }
    case 'loanPrepay': {
      // 奨学金の繰上返済（UAT3 022）：残高を超えては返さない
      const opt = prepayOptions(s).find((o) => o.id === params.optionId);
      if (!opt) throw new GameError('unavailable', '返す金額が見つかりません。');
      if (opt.disabled) throw new GameError('disabled', opt.reason);
      const amt = payLoan(s, opt.cost, '奨学金の繰上返済', 'loan_prepay');
      p.loan.prepaid = (p.loan.prepaid || 0) + amt;
      res.title = '奨学金の繰上返済';
      res.show = true;
      res.text = p.loan.balance ? `奨学金を${yen(amt)}繰上返済した。残高は${yen(p.loan.balance)}。` : `奨学金を${yen(amt)}繰上返済し、すべて返し終えた。`;
      break;
    }
    case 'qual': {
      // 資格に挑戦する（UAT3 019）：独学・スクールで学ぶか、受験する。どれも行動回数を1回使う
      const [qid, qmode] = params.qualId ? [params.qualId, params.mode] : String(params.optionId || '').split(':');
      const q = qualDef(qid);
      if (!q) throw new GameError('unavailable', '資格が見つかりません。');
      const el = qualEligibility(s, q);
      if (!el.ok) throw new GameError('disabled', el.reasons.join('、'));
      const mode = qmode;
      if (!['self', 'school', 'exam'].includes(mode) || (q.noSchool && mode !== 'exam')) throw new GameError('unavailable', '選べない方法です。');
      const fee = mode === 'exam' ? scaleCost(s, q.examFee) : mode === 'school' ? scaleCost(s, q.schoolFee) : scaleCost(s, QUAL_RULES.selfFee);
      if (p.savings < fee) throw new GameError('disabled', `貯金が足りない（${yen(fee)}必要）`);
      res.label = q.label;
      if (mode === 'exam') {
        const out = takeQualExam(s, q, rng);
        res.title = `${q.label}の試験の結果`;
        res.text = out.text;
        if (q.type === 'score') {
          res.score = { value: out.score, prev: out.prev, best: out.best, unit: q.score.unit };
        } else {
          res.key = 'qualExam';
          Object.assign(res, { pct: out.pct, roll: out.roll, success: out.pass, factors: out.factors });
        }
      } else {
        const out = studyQual(s, q, mode, rng);
        const v = qualView(s, q);
        res.title = `${q.label}の${mode === 'school' ? '資格スクールに通った' : '勉強をした'}`;
        res.text = `${mode === 'school' ? '資格スクールで' : '独学で'}${q.label}の勉強をした（費用${yen(out.fee)}）。学習の蓄積 ＋${out.gain}。${q.type === 'score' ? `今受けた場合のスコアの目安：${v.expected}${q.score.unit}` : `今の合格確率：${v.pct}％`}`;
        addTimeline(s, 'qual_study', `${q.label}の${mode === 'school' ? '資格スクールに通った' : '勉強をした'}。`, { qualId: q.id });
      }
      break;
    }
    case 'enroll': {
      const opt = adultCourseOptions(s).find((o) => o.id === params.courseId);
      if (!opt || opt.disabled) throw new GameError('disabled', opt ? opt.reason : '課程が見つかりません。');
      if (opt.plan && opt.plan.id === 'self' && p.savings < 0) throw new GameError('disabled', '貯金が足りません。');
      const label = SCHOOLS[opt.id].label;
      res.key = 'enroll';
      res.label = label;
      if (roll(opt.pct)) {
        if (p.job) {
          addTimeline(s, 'quit', `進学のため${p.job.title}を退職した。`);
          endCurrentJob(s, '進学のため退職');
        }
        enrollSchool(s, opt.id, '入学した', { rng, major: opt.major || undefined, plan: opt.plan || undefined });
        res.enroll = enrollInfo(s, { passed: true });
        res.text = `${label}に合格し、入学した。`;
      } else {
        addTimeline(s, 'exam_fail', `${label}を受験したが、不合格だった。`);
        res.text = `${label}は不合格だった。${p.job ? '今の仕事はそのまま続ける。' : ''}`;
      }
      break;
    }
    case 'promotion': {
      res.key = 'promotion';
      const ch = promotionChance(s);
      if (roll(ch.pct)) {
        applyRank(p.job, p.job.rank + 1);
        p.performance = 0;
        addTimeline(s, 'promotion', `${RANKS[p.job.rank].label}に昇進した。`);
        res.text = `${RANKS[p.job.rank].label}に昇進し、年収が${yen(p.job.salary)}になった。`;
      } else {
        p.performance = Math.floor(p.performance / 2);
        res.text = '今回は昇進できなかった。役職と年収はそのまま。';
      }
      break;
    }
    case 'quit': {
      const title = p.job.title;
      addTimeline(s, 'quit', `${title}を退職した。`);
      endCurrentJob(s, '自己都合退職');
      res.text = `${title}を退職した。`;
      break;
    }
    case 'retire': {
      if (p.job) endCurrentJob(s, '引退');
      p.retired = true;
      addTimeline(s, 'retire', `${p.age}歳で仕事から引退した。`);
      res.text = '仕事から引退した。これからは年金で暮らす（65歳未満は年金なし）。';
      break;
    }
    case 'meet': {
      pay();
      const encs = encounterCandidates(s, SEEK_ENCOUNTERS);
      const enc = encs.length ? rng.weighted(encs, (e) => e.weight) : null;
      const person = createPerson(s, rng, { encounterId: enc?.id || null });
      addAcquaintance(s, person);
      res.text = `${enc ? `${enc.label}で` : ''}${person.name}（${person.age}歳・${person.jobTitle}）と知り合った。`;
      p.stats.soc = clampStat(p.stats.soc + rangeRoll([0, 2], rng));
      break;
    }
    case 'spendTime': {
      const person = activePeople(s).find((x) => x.id === params.personId);
      if (!person) throw new GameError('unavailable', '相手が見つかりません。');
      pay();
      spendTime(s, person, rng);
      p.stats.happy = clampStat(p.stats.happy + rangeRoll([1, 3], rng));
      res.title = `${person.name}と過ごす`;
      res.text = `${person.name}と一緒に過ごした。相手からの好意 ${person.affection}、信頼 ${person.trust}。`;
      break;
    }
    case 'confess': {
      const person = activePeople(s).find((x) => x.id === params.personId);
      const chk = confessCheck(s, person);
      if (!chk.ok) throw new GameError('disabled', chk.reason);
      const ch = confessChance(s, person);
      res.key = 'confess';
      res.label = person.name;
      if (roll(ch.pct)) {
        startDating(s, person);
        p.stats.happy = clampStat(p.stats.happy + 6);
        res.text = `${person.name}は気持ちを受け入れてくれた。交際が始まった。`;
      } else {
        person.affection = clampStat(person.affection - 5);
        p.stats.happy = clampStat(p.stats.happy - 3);
        addTimeline(s, 'confess_fail', `${person.name}に告白したが、断られた。`, { personId: person.id });
        res.text = `${person.name}には断られた。知り合いとしての関係は続いている。`;
      }
      break;
    }
    case 'propose': {
      const pt = partner(s);
      const ch = proposeChance(s);
      res.key = 'propose';
      res.label = pt.name;
      if (roll(ch.pct)) {
        engage(s, pt);
        p.stats.happy = clampStat(p.stats.happy + 8);
        res.text = `${pt.name}はプロポーズを受け入れた。婚約し、来年の年末に結婚する。`;
      } else {
        pt.affection = clampStat(pt.affection - 8);
        pt.trust = clampStat(pt.trust - 5);
        addTimeline(s, 'propose_fail', `${pt.name}にプロポーズしたが、まだ結婚は考えられないと言われた。`, { personId: pt.id });
        res.text = `${pt.name}からは「まだ結婚は考えられない」と言われた。交際は続いている。`;
      }
      break;
    }
    case 'breakup': {
      const t = endRelationship(s, '自分から');
      p.stats.happy = clampStat(p.stats.happy - rangeRoll([3, 6], rng));
      res.text = t;
      break;
    }
    case 'treatment': {
      res.key = 'treatment';
      pay();
      const ch = treatmentChance(s);
      if (roll(ch.pct)) {
        p.ill = false;
        p.stats.health = clampStat(p.stats.health + 8);
        addTimeline(s, 'recovery', '治療を受け、病気が回復した。');
        res.text = '治療がうまくいき、病気が回復した。';
      } else {
        p.stats.health = clampStat(p.stats.health + 2);
        res.text = '治療を受けたが、まだ回復していない。';
      }
      break;
    }
    default:
      throw new GameError('unavailable', '未対応の行動です。');
  }

  s.year.actionsLeft -= 1;
  s.year.actionLog.push(actionId);
  res.show = true;
  finishResult(s, res, before);
  return commit(s);
}

/** 子どもの遊びを選ぶ（3〜14歳） */
function performKid(s, actionId, rng) {
  const item = getActions(s).find((a) => a.id === actionId);
  if (!item) throw new GameError('unavailable', 'この遊びは今年の候補にありません。');
  if (!item.enabled) throw new GameError('disabled', item.reason);
  const p = s.player;
  const before = snapshot(s);
  s.year.kidOffer = kidOffer(s);
  const k = kidById(actionId);
  const notes = applyEffects(s, kidEffects(k), rng, { label: k.label });
  p.kidHistory = [...(p.kidHistory || []), { age: p.age, id: actionId }].slice(-8);
  addTimeline(s, 'play', `「${k.label}」をして過ごした。`);
  s.year.actionsLeft -= 1;
  s.year.actionLog.push(actionId);
  finishResult(s, { title: `${p.age}歳のあなた`, text: `今年は「${k.label}」をして過ごした。`, success: null, pct: null, roll: null, notes, show: true }, before);
  return commit(s);
}

function offerNote(state, listing) {
  const p = state.player;
  const parts = [`年収${yen(listing.salary)}`];
  if (p.job) parts.push(`今の${p.job.title}（${yen(p.job.salary)}）は退職`);
  if (p.school) {
    const def = SCHOOLS[p.school.id];
    parts.push(p.school.yearsDone + 1 >= schoolYears(p.school) ? `${def.label}は年末に卒業` : `${def.label}は中退`);
  }
  return parts.join('・');
}

const FLAVOR = {
  leave:'仕事を休むことにした。',resume:'職場に戻った。',
  checkup:'健康診断を受けた。結果を見て、生活を見直すきっかけになった。',drawing:'絵を描いた。',
  fine_dining:'高級レストランで、ゆっくりと食事を楽しんだ。',brand:'前から欲しかったブランド品を買った。',
  picture_books: '家族に絵本を読んでもらった。', play_outside: '外で思いきり遊んだ。', family_play: '家族とゆっくり遊んだ。',
  park_friends: '公園で友だちと遊んだ。', study: '机に向かって勉強した。', reading: '本を読んで過ごした。',
  play_friends: '友だちと遊んだ。', sports: '体を動かした。', career_talk: '先生や家族に進路を相談した。',
  exam_prep: '受験に向けて勉強した。', teen_job: 'アルバイトをした。', rest: 'ゆっくり休んだ。', self_study: '仕事や将来に向けて勉強した。',
  work_hard: '仕事に打ち込んだ。', hang_out: '友人と飲みに行き、近況を語り合った。', hobby: '趣味を楽しんだ。', travel: '旅行に出かけた。', volunteer: '地域の活動に参加した。',
};
const flavorText = (id) => FLAVOR[id] || '';

/**
 * 結果を state.lastResult に記録する。抽選は結果を作る前に1回だけ行い、ここでは記録だけをする
 * （再表示やアプリの再起動で抽選し直すことはない）。
 * 成功・失敗のある挑戦（success が null でない）は mustShow: 自動進行中でも必ず結果を表示し、確認するまで次へ進めない。
 */
function finishResult(s, res, before) {
  const diff = diffSnapshots(before, snapshot(s));
  const judged = res.success !== null && res.success !== undefined;
  const def = judged ? RESULT_DEFS[res.key || 'event'] : null;
  const meta = {};
  if (def) {
    const fill = (t) => t.replace('{label}', res.label || res.title);
    meta.title = res.key ? fill(def.title) : res.title;
    meta.headline = res.success ? def.success : def.failure;
    meta.pctLabel = def.pctLabel;
    meta.hints = def.hints[res.success ? 'success' : 'failure'] || [];
  }
  s.lastResult = {
    ...res, ...meta, ...diff,
    id: nextId(s, 'r'), mustShow: judged, show: !!res.show || judged, seen: false,
    age: s.player.age, actionsLeft: s.year?.actionsLeft ?? 0,
  };
}

// ───────────────────────── 年の進行

/** 「次の年へ」。未決の選択があるとき・年末処理中は進めない。 */
export function advanceYear(state, rev, rng, opts = {}) {
  const s = begin(state, rev);
  if (s.phase !== 'actions') throw new GameError('phase', '年末の処理中です。');
  if (s.pending) throw new GameError('pending', '先に選択を終えてください。');
  if(opts.routine)routine(s,rng);
  s.phase = 'yearEnd';
  s.yearNotes = [];
  s.yearImportant = [];
  s.yearEventIds = [];
  s.endQueue = [];
  // その年に通った学校（学費の計算用。年末に卒業しても最終学年の分を払う）
  s.yearSchoolId = s.player.school?.id ?? null;
  s.yearSchoolPlan = s.player.school?.plan ?? null;
  // 学校生活の出来事（通常イベント：止めずに表示・記録）
  if (!opts.forceNoEvent) {
    const life = pickSchoolLife(s, rng);
    if (life) {
      s.seenLife = [...(s.seenLife || []), life.id];
      applyEffects(s, life.effects, rng, { label: '学校生活' });
      addTimeline(s, 'school_life', life.text);
    }
  }
  if (s.player.school || s.player.age === 5 || s.player.flags.ronin) s.endQueue.push({ type: 'school' });
  // その年の選択（年に1回まで）：人間関係の出来事 → 場面イベント → ランダムイベントの順に1つ
  if (!opts.forceNoEvent) {
    const rel = pickRelationEvent(s, rng);
    if (rel) s.endQueue.push({ type: 'relation', data: rel });
    // 自動の就職活動（UAT3 023）：働く意思のある無職の成人。内定が出たらその年の選択として返事をする
    const autoJob = !rel && autoJobEligible(s) && rng.chance(AUTO_JOB_RULES.chance);
    if (autoJob) s.endQueue.push({ type: 'autojob' });
    const scene=!rel&&!autoJob&&opts.routine&&rng.chance(SCENE_CHANCE)?chooseScene(s,rng):null;
    if(scene)s.endQueue.push({type:'scene',scene});
    // ランダムイベントは就職活動の年も起きる（病気など選択のない出来事を減らさない）。選択のある出来事だけ、内定の返事と重ねない
    const ev = !rel&&!scene&&pickRandomEvent(s, rng);
    if (ev && !(autoJob && eventById(ev.id)?.choices)) s.endQueue.push({ type: 'event', id: ev.id });
  }
  s.endQueue.push({ type: 'settle' });
  s.lastResult = null;
  processQueue(s, rng, opts);
  return commit(s);
}

function processQueue(s, rng, opts) {
  while (!s.pending && s.phase === 'yearEnd' && s.endQueue.length) {
    const item = s.endQueue.shift();
    if (item.type === 'school') handleSchool(s, rng);
    else if(item.type==='scene') makePending(s,item.scene);
    else if (item.type === 'relation') makePending(s, item.data);
    else if (item.type === 'autojob') handleAutoJob(s, rng);
    else if (item.type === 'event') handleEvent(s, item, rng);
    else if (item.type === 'settle') settle(s, rng, opts);
  }
}

function makePending(s, data) {
  s.pending = { id: nextId(s, 'pd'), ...data };
}

// アルバイトは在学と両立できるので、卒業時の進路選択を止めない
function fullTimeJob(p) {
  return !!p.job && p.job.jobId !== 'part_time';
}

// 卒業して進路を選ぶ（卒業の案内と進路の選択を1つの画面にまとめる）
function gradPending(s, type, g, pathLabel, options) {
  const info = graduationInfo(s, g.id, g.startAge, [], g);
  makePending(s, {
    source: 'mandatory', type, title: info.title, milestone: true,
    text: `${info.lines.join('\n')}\n${pathLabel}を選択してください。`,
    options, ctx: { tried: [], gradId: g.id },
  });
}

function handleSchool(s, rng) {
  const p = s.player;
  if (!p.school && p.age === 5) {
    enrollSchool(s, 'elementary', '入学した', { notice: true });
    s.yearNotes.push('来年から小学校に通う。');
    return;
  }
  if (p.school) {
    p.school.yearsDone += 1;
    if (p.school.yearsDone < schoolYears(p.school)) return;
    const thenWork = p.school.graduateThenWork;
    const g = graduate(s, rng);
    s.yearNotes.push(g.text);
    if (g.id === 'elementary') {
      const info = graduationInfo(s, g.id, g.startAge, ['来年から中学校に通います（中学校1年生）。']);
      enrollSchool(s, 'middle');
      addNotice(s, { kind: 'grad', title: info.title, lines: info.lines, button: '中学校生活を始める' });
      s.yearNotes.push('来年から中学校に通う。');
    } else if (fullTimeJob(p)) {
      const info = graduationInfo(s, g.id, g.startAge, [`来年から内定先（${p.job.title}）で働きます。`], g);
      addNotice(s, { kind: 'grad', title: info.title, lines: info.lines, button: '社会人生活を始める' });
      if (thenWork) addTimeline(s, 'path_job', `卒業後、${p.job.title}として働くことになった。`);
    } else if (g.id === 'middle') {
      gradPending(s, 'exam_high', g, '中学卒業後の進路', highSchoolOptions(s, []));
    } else if (g.id === 'high' || g.id === 'high_easy') {
      gradPending(s, 'after_high', g, '高校卒業後の進路', afterHighOptions(s, []));
    } else {
      gradPending(s, 'after_grad', g, '今後の進路', afterGradOptions(s, [], g.id));
    }
    return;
  }
  if (p.flags.ronin) {
    makePending(s, { source: 'mandatory', type: 'exam_retry', title: '再受験', text: '1年間の準備を経て、再び受験の時期が来た。', options: afterHighOptions(s, []), ctx: { tried: [] } });
  }
}

/** 自動の就職活動（UAT3 023）。採用は通常の内定確率で判定し、内定が出たら承諾・辞退を選ぶ */
function handleAutoJob(s, rng) {
  const p = s.player;
  const found = autoJobSearch(s, rng);
  if (!found) {
    s.yearNotes.push('仕事を探したが、応募できる求人が見つからなかった。');
    return;
  }
  const { listing, view } = found;
  p.applications++;
  const r = rollSuccess(view.pct, rng);
  if (!r.success) {
    p.rejections++;
    addTimeline(s, 'job_reject', `仕事を探して${listing.title}に応募したが、不採用だった。`, { jobId: listing.jobId, auto: true });
    s.yearNotes.push(`仕事を探して${listing.title}に応募したが、不採用だった（内定確率${view.pct}％）。`);
    return;
  }
  addTimeline(s, 'job_offer', `仕事を探して${listing.title}に応募し、内定を得た。`, { jobId: listing.jobId, auto: true });
  const text = `仕事を探して${listing.title}（${listing.contract}・提示年収${yen(listing.salary)}）に応募し、内定が出た（内定確率${view.pct}％）。承諾するか辞退するかを選ぶ。`;
  makePending(s, {
    source: 'auto', type: 'job_offer', title: '内定の返事', text,
    options: [
      { id: 'accept', label: '承諾する', pct: null, note: offerNote(s, listing) },
      { id: 'decline', label: '辞退する', pct: null, note: '今の状況を続ける（自分で求人を探すこともできる）' },
    ],
    ctx: { listing: { ...listing }, auto: true },
  });
}

function handleEvent(s, item, rng) {
  const ev = eventById(item.id);
  if (!ev) return;
  s.yearEventIds.push(ev.id);
  if (ev.once) s.usedOnceEvents.push(ev.id);
  const ctx = eventContext(s, ev, rng);
  const title = fillText(ev.title, ctx);
  const text = fillText(ev.text, ctx);
  if (ev.effects) {
    const notes = applyEffects(s, ev.effects, rng, { label: title });
    s.yearNotes.push(`${title}：${text}${notes.join('')}`);
  }
  if (ev.choices) {
    makePending(s, { source: 'event', type: 'event', eventId: ev.id, title, text, options: eventOptions(s, ev), ctx });
  }
}

function settle(s, rng, opts) {
  const p = s.player;
  const ledger = settleYear(s);
  s.ledgerHistory.push(ledger);
  for (const n of ledger.notes || []) s.yearNotes.push(n);
  decayQualStudy(s);
  if (p.job&&!p.job.leave) {
    p.job.yearsInJob += 1;
    p.workYears += 1;
    p.job.baseSalary = Math.round(p.job.baseSalary * 1.015);
    applyRank(p.job, p.job.rank);
  }
  p.performance = Math.floor(p.performance * 0.7);
  p.examPrep = Math.floor(p.examPrep * 0.7);

  // 健康・幸福度
  let dh = yearlyHealthDrift(p.age) + rng.int(-1, 1) - (p.ill ? 2 : 0);
  if (p.age < 18 && p.stats.health < 60) dh += 1;
  p.stats.health = clampStat(p.stats.health + dh);
  const pt = partner(s);
  const unemployedAdult = p.age >= 18 && p.age < 65 && !p.job && !p.school && !p.retired && !p.flags.ronin;
  let dj = Math.round((55 - p.stats.happy) * 0.1);
  if (p.savings < 0 && p.age >= 18) dj -= 3;
  if (pt && pt.status === 'married') dj += 2;
  if (unemployedAdult) dj -= 2;
  if (p.ill) dj -= 2;
  p.stats.happy = clampStat(p.stats.happy + dj);
  if (p.ill && rng.chance(0.35)) {
    p.ill = false;
    addTimeline(s, 'recovery', '病気が自然に回復した。');
  }

  yearlyRelationshipDrift(s);
  for (const n of yearlyFriendship(s)) s.yearNotes.push(n);
  if (!opts.forceNoEvent) for (const n of relationshipLines(s, rng)) s.yearNotes.push(n);
  // 趣味の出来事（年に1回まで・選択なし）。UAT3 020
  if (!opts.forceNoEvent) {
    const h = hobbyEvent(s, rng);
    if (h) s.yearNotes.push(h);
  }
  // 婚約した翌年の年末に結婚する（重要なお知らせ）
  const fiance = partner(s);
  if (fiance && fiance.status === 'engaged' && p.age - fiance.engagedAge >= ROMANCE.engagementYears && fiance.alive !== false) {
    marry(s, fiance);
    p.stats.happy = clampStat(p.stats.happy + 5);
    s.yearNotes.push(`${fiance.name}と結婚した。`);
    (s.yearImportant ||= []).push(`${fiance.name}と結婚しました（${p.age}歳）。`);
  }
  updateFamily(s, rng, opts);
  updatePeople(s, rng, opts);

  const q = deathProbability(p.age, p.stats.health, p.ill);
  const summary = { age: p.age, notes: s.yearNotes, ledger, important: s.yearImportant || [] };
  if (!opts.forceSurvive && rng.next() < q) {
    const c = pickDeathCause(rng, { age: p.age, ill: p.ill, history: s.timeline.some((t) => t.type === 'illness'), health: p.stats.health, region: s.region });
    s.phase = 'ended';
    s.death = { age: p.age, cause: c.label, causeId: c.id, causeGroup: c.group };
    addTimeline(s, 'death', `${p.age}歳で生涯を閉じた（死因：${c.label}）。`, { causeId: c.id });
    s.pending = null;
    s.endQueue = [];
    s.lastYearSummary = summary;
    return;
  }
  // 生存: 本人と家族等を1歳加齢
  p.age += 1;
  for (const f of s.family) if (f.alive) f.age += 1;
  for (const x of s.people) if (x.alive) x.age += 1;
  s.lastEventIds = s.yearEventIds;
  s.yearEventIds = [];
  s.lastYearSummary = summary;
  s.yearNotes = [];
  s.yearImportant = [];
  p.lastKidOffer = s.year?.kidOffer || null;
  s.year = newYear(s);
  const offer = drawKidOffer(s, rng);
  if (offer) s.year.kidOffer = offer;
  const renew = renewContracts(s, rng);
  if (renew.length) summary.notes = [...summary.notes, ...renew];
  s.phase = 'actions';
}

function otherHealth(age) {
  return Math.max(20, Math.min(80, 80 - Math.max(0, age - 45) * 0.9));
}

function updateFamily(s, rng, opts) {
  const p = s.player;
  for (const f of s.family) {
    if (!f.alive) continue;
    if (!opts.forceSurvive && rng.next() < deathProbability(f.age, otherHealth(f.age) + (f.caredAge === p.age ? 5 : 0))) {
      f.alive = false;
      f.deathAge = f.age;
      const c = pickDeathCause(rng, { age: f.age, health: otherHealth(f.age), region: s.region });
      f.deathCause = c.label;
      addTimeline(s, 'family_death', `${f.label}（${f.name}）が${f.age}歳で亡くなった（死因：${c.label}）。`, { who: f.relation });
      s.yearNotes.push(`${f.label}が亡くなった（${c.label}）。`);
      (s.yearImportant ||= []).push(`${f.label}（${f.name}）が${f.age}歳で亡くなった（死因：${c.label}）。`);
      p.stats.happy = clampStat(p.stats.happy - 8);
      continue;
    }
    if (f.relation === 'sibling') {
      if (f.age === 6 && !f.jobId) f.jobTitle = '学生';
      if (f.age === 20 && !f.jobId) {
        const job = siblingJob(rng);
        f.jobId = job.id;
        f.jobTitle = job.title;
        addTimeline(s, 'family_job', `${f.label}（${f.name}）が${job.title}として働き始めた。`, { who: f.relation });
        s.yearNotes.push(`${f.label}が${job.title}として働き始めた。`);
      }
      continue;
    }
    if (f.income > 0 && f.age >= 65 && !f.retired) {
      f.retired = true;
      f.income = Math.max(1, Math.round(f.income * 0.45));
      f.jobTitle = '年金生活';
      addTimeline(s, 'family_retire', `${f.label}（${f.name}）が${f.age}歳で仕事を引退した。`, { who: f.relation });
      s.yearNotes.push(`${f.label}が仕事を引退した。`);
    } else if (f.income > 0 && !f.retired) {
      f.income = Math.max(1, Math.round(f.income * (0.97 + rng.next() * 0.09)));
    } else if (f.jobId === 'job_seeking' && rng.chance(0.3)) {
      f.jobId = 'company_employee';
      f.jobTitle = '一般事務員';
      f.income = Math.max(1, scaleIncome(s, 380));
      addTimeline(s, 'family_job', `${f.label}（${f.name}）が新しい仕事に就いた。`, { who: f.relation });
      s.yearNotes.push(`${f.label}が新しい仕事に就いた。`);
    }
  }
}

// きょうだいが働き始めるときの職業（職業マスタのうち、学歴や資格の条件がないもの）
function siblingJob(rng) {
  const pool = JOBS.filter((j) => j.req && !j.req.edu && !j.req.qual && !j.req.quals && j.id !== 'part_time' && (j.req.minAge || 0) <= 20);
  const j = pool.length ? rng.pick(pool) : null;
  return j ? { id: j.id, title: j.title } : { id: 'company_employee', title: '一般事務員' };
}

function updatePeople(s, rng, opts) {
  for (const x of s.people) {
    if (!x.alive) continue;
    if (x.age >= 65 && x.income > 0 && x.jobTitle !== '引退') {
      x.income = Math.round(x.income * 0.45);
      x.jobTitle = '引退';
      if (['dating', 'engaged', 'married'].includes(x.status)) {
        addTimeline(s, 'partner_retire', `${x.name}が仕事を引退した。`, { personId: x.id });
        s.yearNotes.push(`${x.name}が仕事を引退した。`);
      }
    }
    const active = ['dating', 'engaged', 'married'].includes(x.status);
    if (active && !opts.forceSurvive && rng.next() < deathProbability(x.age, otherHealth(x.age))) {
      x.alive = false;
      x.status = 'widowed';
      x.endAge = s.player.age;
      x.endReason = '死別';
      s.partnerId = null;
      const c = pickDeathCause(rng, { age: x.age, health: otherHealth(x.age), region: s.region });
      x.deathCause = c.label;
      addTimeline(s, 'bereavement', `${x.name}が${x.age}歳で亡くなった（死因：${c.label}）。`, { personId: x.id });
      s.yearNotes.push(`${x.name}が亡くなった（${c.label}）。`);
      (s.yearImportant ||= []).push(`${x.name}が${x.age}歳で亡くなった（死因：${c.label}）。`);
      s.player.stats.happy = clampStat(s.player.stats.happy - 12);
    }
  }
}

// ───────────────────────── 選択の確定

export function resolvePending(state, rev, pendingId, optionId, rng, opts = {}) {
  const s = begin(state, rev);
  const pd = s.pending;
  if (!pd || pd.id !== pendingId) throw new GameError('stale', 'この選択はすでに確定しています。');
  // 大学の受験は「区分:学部:学費の負担方法」で選ぶ
  const [baseId, subA, subB] = String(optionId).split(':');
  const opt = pd.options.find((o) => o.id === baseId);
  if (!opt || opt.disabled) throw new GameError('disabled', opt?.reason || '選べない選択肢です。');
  const sel = pd.type === 'univ_exam' && opt.majors ? univSelection(opt, subA, subB) : null;
  if (pd.type === 'univ_exam' && opt.majors && !sel) throw new GameError('disabled', '学部・学費の負担方法を選び直してください。');
  const rollPct = sel ? sel.major.pct : opt.pct;
  const before = snapshot(s);
  s.pending = null;
  const res = { title: pd.title, text: '', success: null, pct: null, roll: null, notes: [] };
  let r = null;
  if (rollPct !== null && rollPct !== undefined) {
    r = rollSuccess(rollPct, rng);
    Object.assign(res, { pct: r.pct, roll: r.roll, success: r.success });
  }
  const p = s.player;

  switch (pd.type) {
    case 'job_offer': {
      const l = pd.ctx.listing;
      if (optionId === 'accept') {
        res.notes = acceptOffer(s, l);
        res.text = `${l.title}の内定を承諾した。`;
      } else {
        addTimeline(s, 'job_decline', `${l.title}の内定を辞退した。`, { jobId: l.jobId });
        res.text = `${l.title}の内定を辞退した。${p.job ? '今の仕事と年収はそのまま。' : ''}`;
      }
      break;
    }
    case 'relation': res.text = resolveRelation(s, pd, optionId, rng); break;
    case 'univ_exam': {
      const tried = [...pd.ctx.tried];
      const parent = pd.ctx.parent;
      if (baseId === 'back') {
        res.text = '大学以外の進路を選ぶ。';
        res.nav = true;
        reopenPath(s, parent, tried);
        break;
      }
      const def = SCHOOLS[baseId];
      res.key = 'exam';
      res.label = def.label;
      if (r.success) {
        let plan = { id: sel.plan.id };
        if (plan.id === 'scholar') {
          const sr = rollSuccess(scholarChance(s).pct, rng);
          plan = sr.success ? { id: 'scholar', exempt: true } : { id: 'loan', scholarFailed: true };
          res.notes.push(sr.success ? '特待生に選ばれ、学費が免除になった。' : '特待生の審査には通らなかったため、貸与型奨学金を利用する。');
        }
        addTimeline(s, 'exam_pass', `${def.label}の${sel.major.label}に合格した。`);
        enrollSchool(s, baseId, '入学した', { major: sel.major.label, plan });
        res.enroll = enrollInfo(s, { passed: true });
        res.text = `${def.label}の${sel.major.label}に合格した。学費は${PLAN_LABELS[plan.id]}。`;
      } else {
        tried.push(baseId);
        addTimeline(s, 'exam_fail', `${def.label}の${sel.major.label}を受験したが、不合格だった。`);
        res.text = `${def.label}は不合格だった。ほかの大学や進路を選ぶ。`;
        if (UNIV_TIERS.every((t) => tried.includes(t))) reopenPath(s, parent, tried);
        else {
          makePending(s, { ...pd, id: undefined, options: univOptions(s, tried), ctx: { ...pd.ctx, tried } });
          s.pending.id = nextId(s, 'pd');
        }
      }
      break;
    }
    case 'exam_high':
    case 'after_high':
    case 'after_grad':
    case 'exam_retry': {
      const tried = [...pd.ctx.tried];
      if (optionId === 'university') {
        res.text = '大学の区分と学部を選んで受験する。';
        res.nav = true;
        makePending(s, {
          source: 'mandatory', type: 'univ_exam', title: '大学を受験する',
          text: '受験する大学の区分・学部と、学費の負担方法を選んでください。合格確率は知力・受験勉強・生活方針などで決まり、家の収入は関係しません。',
          options: univOptions(s, tried.filter((t) => UNIV_TIERS.includes(t))),
          ctx: { tried: tried.filter((t) => UNIV_TIERS.includes(t)), parent: { type: pd.type, title: pd.title, text: pd.text, milestone: pd.milestone, tried, gradId: pd.ctx.gradId } },
        });
      } else if (SCHOOLS[optionId] && r) {
        const label = SCHOOLS[optionId].label;
        res.key = 'exam';
        res.label = optionId === 'high' ? '第一志望の高校' : label;
        if (r.success) {
          addTimeline(s, 'exam_pass', `${optionId === 'high' ? '第一志望の高校' : label}に合格した。`);
          enrollSchool(s, optionId, '入学した', { rng });
          res.enroll = enrollInfo(s, { passed: true });
          res.text = `${optionId === 'high' ? '第一志望の高校' : label}に合格した。`;
        } else {
          tried.push(optionId);
          addTimeline(s, 'exam_fail', `${optionId === 'high' ? '第一志望の高校' : label}は不合格だった。`);
          res.text = `${optionId === 'high' ? '第一志望の高校' : label}は不合格だった。ほかの進路を選ぶ。`;
          const options = pd.type === 'exam_high' ? highSchoolOptions(s, tried) : pd.type === 'after_grad' ? afterGradOptions(s, tried, pd.ctx.gradId) : afterHighOptions(s, tried);
          makePending(s, { ...pd, id: undefined, options, ctx: { ...pd.ctx, tried } });
          s.pending.id = nextId(s, 'pd');
        }
      } else if (optionId === 'correspondence') {
        enrollSchool(s, 'high_easy', '入学した', { note: '通信制', notice: true });
        res.text = '通信制の高校に入学した。';
      } else if (optionId === 'job_hunt') {
        p.lifeStatus = '求職中';
        addTimeline(s, 'path_work', '卒業後は就職活動をすることにした。');
        res.text = '就職活動をすることにした。「求人を見る」から応募できる。';
      } else if (optionId === 'free') {
        p.lifeStatus = '定職なし';
        addTimeline(s, 'path_free', '卒業後は、しばらく自由に過ごすことにした。');
        res.text = 'しばらく自由に過ごすことにした。あとから求人に応募することもできる。';
      } else if (optionId === 'ronin') {
        p.flags.ronin = true;
        addTimeline(s, 'ronin', '進学をあきらめず、翌年もう一度受験することにした。');
        res.text = '来年もう一度受験する。受験勉強をすると成功確率が上がる。';
      } else if (optionId === 'work') {
        p.flags.ronin = false;
        addTimeline(s, 'path_work', '進学せず、働く道を選んだ。');
        res.text = '進学せずに働く道を選んだ。「求人を見る」から応募できる。';
      }
      break;
    }
    case 'scene': res.text=respond(s,pd,opt);break;
    case 'event': {
      const ev = eventById(pd.eventId);
      if (r) res.label = pd.title;
      const out = resolveEventChoice(s, ev, optionId, pd.ctx, rng, r);
      res.text = out.text;
      res.notes = out.notes;
      s.yearNotes.push(`${pd.title}：${out.text}`);
      break;
    }
    default:
      throw new GameError('unavailable', '未対応の選択です。');
  }
  finishResult(s, res, before);
  if (s.phase === 'yearEnd' && !s.pending) processQueue(s, rng, opts);
  return commit(s);
}

/** 大学の受験画面から、もとの進路の選択に戻る（受験した区分は tried に残す） */
function reopenPath(s, parent, univTried) {
  const tried = [...new Set([...(parent.tried || []), ...univTried])];
  const options = parent.type === 'after_grad' ? afterGradOptions(s, tried, parent.gradId) : parent.type === 'exam_high' ? highSchoolOptions(s, tried) : afterHighOptions(s, tried);
  makePending(s, { source: 'mandatory', type: parent.type, title: parent.title, text: parent.text, milestone: parent.milestone, options, ctx: { tried, gradId: parent.gradId } });
}

export function isBlocked(state) {
  return !!state.pending || state.phase !== 'actions';
}

export { examChance, jobById };
