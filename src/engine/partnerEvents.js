// 恋人・婚約者・配偶者との出来事（UAT3 016）。マスタは data/partnerEvents.js。
// 年末の「その年の選択」（人間関係の枠。年に1回まで）として出す。元恋人・亡くなった相手とは起きない。
import {
  ANNIV_MILESTONES, ANNIV_OPTIONS, PARTNER_TASTES, TASTE_RULES, PARTNER_EVENTS, ANNIV_LINES, MAKEUP_LINE,
} from '../data/partnerEvents.js';
import { addTimeline, partner, scaleCost } from './state.js';
import { applyExtra } from './finance.js';
import { clampStat, rangeRoll, yen } from './util.js';
import { personalityLabel } from './romance.js';

const fill = (t, vars) => t.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/** 今の相手（交際・婚約・結婚中で、生きている人） */
function activePartner(state) {
  const pt = partner(state);
  if (!pt || pt.alive === false || !['dating', 'engaged', 'married'].includes(pt.status)) return null;
  return pt;
}

/** 記念日の年数（結婚していれば結婚の年数を優先。婚約中は記念日なし） */
export function anniversaryOf(state, pt = activePartner(state)) {
  if (!pt) return null;
  const age = state.player.age;
  if (pt.status === 'married' && pt.marriedAge !== null && pt.marriedAge !== undefined) {
    return { kind: 'married', years: age - pt.marriedAge };
  }
  if (pt.status === 'dating' && pt.sinceAge !== null && pt.sinceAge !== undefined) return { kind: 'dating', years: age - pt.sinceAge };
  return null;
}

export const tasteOf = (pt) => PARTNER_TASTES[pt.personality] || { type: '', likes: [], dislikes: [] };

/** 選択肢の金額と、貯金で払えるか */
function priced(state, o) {
  const cost = o.cost ? scaleCost(state, o.cost) : 0;
  const reason = cost && state.player.savings < cost ? `貯金が足りない（${yen(cost)}必要）` : null;
  return { id: o.id, label: cost ? `${o.label}（${yen(cost)}）` : `${o.label}${o.tags?.includes('none') ? '' : '（無料）'}`, cost, pct: null, disabled: !!reason, reason };
}

/** その年の相手との出来事（選択つき）。なければ null。記念日（節目の年）を優先する */
export function pickPartnerEvent(state, rng) {
  const p = state.player;
  const pt = activePartner(state);
  if (!pt || p.age < 18) return null;
  const an = anniversaryOf(state, pt);
  const vars = { name: pt.name };
  if (an && an.years >= 1 && ANNIV_MILESTONES.includes(an.years) && pt.lastAnnivAge !== p.age) {
    const what = an.kind === 'married' ? `結婚${an.years}周年` : `交際${an.years}周年`;
    return {
      source: 'relation', type: 'relation', milestone: true,
      title: `今日は${what}の記念日！`,
      text: `${pt.name}との${what}の記念日。どう過ごす？（${pt.name}の性格：${personalityLabel(pt.personality)}）`,
      options: ANNIV_OPTIONS.map((o) => priced(state, o)),
      ctx: { kind: 'anniv', personId: pt.id, anniv: an },
    };
  }
  if (!rng.chance(TASTE_RULES.eventChance)) return null;
  const years = an ? an.years : 0;
  const seen = pt.partnerEvents || {};
  const cands = PARTNER_EVENTS.filter((e) => e.stages.includes(pt.status) &&
    (!e.minYears || years >= e.minYears) && (!e.minAge || p.age >= e.minAge) && (!e.maxAge || p.age <= e.maxAge) &&
    (e.once ? seen[e.id] === undefined : seen[e.id] === undefined || p.age - seen[e.id] >= (e.cooldown || 3)));
  if (!cands.length) return null;
  const e = rng.pick(cands);
  return {
    source: 'relation', type: 'relation', title: fill(e.title, vars), text: fill(e.text, vars),
    options: e.options.map((o) => priced(state, o)),
    ctx: { kind: 'partner_event', personId: pt.id, eventId: e.id },
  };
}

/** 選んだことへの相手の反応（性格による） */
function reaction(state, pt, o) {
  const t = tasteOf(pt);
  const add = { affection: 0, trust: 0 };
  const why = [];
  const tags = o.tags || [];
  if (tags.some((x) => t.likes.includes(x))) {
    add.affection += TASTE_RULES.like.affection;
    add.trust += TASTE_RULES.like.trust;
    why.push(`${pt.name}はとても喜んだ`);
  }
  if (tags.some((x) => t.dislikes.includes(x))) {
    add.affection += TASTE_RULES.dislike.affection;
    why.push(`${pt.name}はあまりうれしそうではなかった`);
  }
  if (t.frugal && tags.includes('luxury') && state.player.savings < scaleCost(state, TASTE_RULES.frugalSavings)) {
    add.affection += TASTE_RULES.frugal.affection;
    add.trust += TASTE_RULES.frugal.trust;
    why.push(`貯金が少ないのに大きな出費をしたことを、${pt.name}は心配した`);
  }
  if (t.noneOk && tags.includes('none')) {
    add.affection += TASTE_RULES.noneOk.affection;
    add.trust += TASTE_RULES.noneOk.trust;
    why.push(`${pt.name}は特に気にしていないようだ`);
  }
  return { add, text: why.length ? `${why.join('。')}（${t.type}な性格）。` : '' };
}

/** 相手との出来事の選択を反映し、結果の文を返す（費用は本人の家計から払う） */
export function resolvePartnerEvent(state, pd, optionId, rng) {
  const p = state.player;
  const pt = state.people.find((y) => y.id === pd.ctx.personId);
  if (!pt || pt.alive === false || !['dating', 'engaged', 'married'].includes(pt.status)) return '相手と過ごすことはできなかった。';
  const def = pd.ctx.kind === 'anniv' ? { options: ANNIV_OPTIONS } : PARTNER_EVENTS.find((e) => e.id === pd.ctx.eventId);
  const o = def.options.find((x) => x.id === optionId);
  const opt = pd.options.find((x) => x.id === optionId);
  if (opt.cost) {
    if (p.savings < opt.cost) return '貯金が足りなかった。';
    applyExtra(state, `${pd.title}：${o.label}`, -opt.cost);
  }
  const ef = o.effects || {};
  const r = reaction(state, pt, o);
  const dA = rangeRoll(ef.affection || [0, 0], rng) + r.add.affection;
  const dT = rangeRoll(ef.trust || [0, 0], rng) + r.add.trust;
  pt.affection = clampStat(pt.affection + dA);
  pt.trust = clampStat(pt.trust + dT);
  if (ef.wish && pt.marriageWish !== undefined) pt.marriageWish = clampStat(pt.marriageWish + rangeRoll(ef.wish, rng));
  for (const k of ['happy', 'soc']) if (ef[k]) p.stats[k] = clampStat(p.stats[k] + rangeRoll(ef[k], rng));
  const delta = `（好意 ${dA >= 0 ? '+' : ''}${dA}・信頼 ${dT >= 0 ? '+' : ''}${dT}）`;
  if (pd.ctx.kind === 'anniv') {
    pt.lastAnnivAge = p.age;
    const an = pd.ctx.anniv;
    const what = an.kind === 'married' ? `結婚${an.years}周年` : `交際${an.years}周年`;
    addTimeline(state, 'anniversary', `${pt.name}と${what}を祝った（${o.label}）。`, { personId: pt.id });
    return `${what}の記念日を「${o.label}」で過ごした。${r.text}${delta}`;
  }
  pt.partnerEvents = { ...(pt.partnerEvents || {}), [pd.ctx.eventId]: p.age };
  addTimeline(state, 'partner_event', `${pd.title}：${o.label}。`, { personId: pt.id });
  let text = `${o.label}。${r.text}${delta}`;
  if (def.makeup && !(o.tags || []).includes('none')) {
    const m = fill(MAKEUP_LINE, { name: pt.name });
    addTimeline(state, 'couple', m, { personId: pt.id });
    text += m;
  }
  return text;
}

/** 記念日の節目でない年の短い文（選択なし。同じ年に二度出さない） */
export function anniversaryLine(state, rng) {
  const pt = activePartner(state);
  if (!pt) return null;
  const an = anniversaryOf(state, pt);
  if (!an || an.years < 1 || ANNIV_MILESTONES.includes(an.years) || pt.lastAnnivAge === state.player.age) return null;
  if (!rng.chance(TASTE_RULES.annivLineChance)) return null;
  pt.lastAnnivAge = state.player.age;
  const t = fill(ANNIV_LINES[an.kind], { name: pt.name, years: an.years });
  pt.affection = clampStat(pt.affection + 1);
  addTimeline(state, 'couple', t, { personId: pt.id });
  return t;
}
