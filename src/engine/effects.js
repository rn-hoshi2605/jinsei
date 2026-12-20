// 効果の適用とランダムイベント
import { EVENTS, eventById } from '../data/events.js';
import { REGIONS, PERSONALITY_BONUS, INVOLVEMENT } from '../data/world.js';
import { RANKS } from '../data/jobs.js';
import { clampStat, rangeRoll } from './util.js';
import { clampPct } from './rng.js';
import { addTimeline, partner, scaleCost, scaleIncome, nextId } from './state.js';
import { checkWhen, livingParents } from './conditions.js';
import { applyExtra } from './finance.js';
import { endCurrentJob, applyRank } from './career.js';
import { createPerson, addAcquaintance, endRelationship, engage } from './romance.js';

export const EVENT_CHANCE = 0.55; // 年末にランダムイベントが起きる確率（暫定）

const STATS = ['int', 'soc', 'art', 'sport', 'health', 'happy'];
const TAG_STAT = { study: 'int', social: 'soc', health: 'health', rest: 'happy', work: null, exam: null };

/** 高い能力ほど伸びにくい（70で約2/3、90で約1/3） */
export function diminish(current, d) {
  if (current >= 100) return 0;
  const f = Math.min(1, Math.max(0.25, (110 - current) / 60));
  return Math.max(1, Math.round(d * f));
}

/** タグに応じた性格・家庭の補正 */
function tagBonus(state, tag) {
  if (!tag) return 0;
  let b = PERSONALITY_BONUS[state.player.personality]?.[tag] || 0;
  if (state.player.age < 18) b += INVOLVEMENT.find((i) => i.id === state.involvement)?.bonus?.[tag] || 0;
  return b;
}

/**
 * effects を状態に反映する。ctx.label は臨時収支の名目。
 * 戻り値は結果画面に添える補足文。
 */
export function applyEffects(state, effects = {}, rng, ctx = {}) {
  const p = state.player;
  const notes = [];
  const bonusStat = TAG_STAT[ctx.tag];
  for (const k of STATS) {
    if (effects[k] === undefined) continue;
    let d = rangeRoll(effects[k], rng);
    if (k === bonusStat && d > 0) d += tagBonus(state, ctx.tag);
    if (d > 0) d = diminish(p.stats[k], d);
    p.stats[k] = clampStat(p.stats[k] + d);
  }
  if (effects.examPrep) p.examPrep += rangeRoll(effects.examPrep, rng);
  // 資格スクール: 今年と来年の資格試験の合格確率を上げる
  if (effects.qualBonus) p.qualBonus = { value: effects.qualBonus, untilAge: p.age + 1 };
  if (effects.performance) p.performance = Math.min(60, p.performance + rangeRoll(effects.performance, rng));
  if (effects.money) applyExtra(state, ctx.label || '支出', -scaleCost(state, Math.abs(effects.money)));
  if (effects.income) applyExtra(state, ctx.label || '臨時収入', scaleIncome(state, effects.income) || 1);

  if (effects.ill && !p.ill) {
    p.ill = true;
    addTimeline(state, 'illness', '病気が見つかった。');
  }
  if (effects.cure && p.ill) {
    p.ill = false;
    addTimeline(state, 'recovery', '病気が回復した。');
  }
  if (effects.moveRegion) {
    const others = REGIONS.filter((r) => r.id !== state.region);
    const to = rng.pick(others);
    state.region = to.id;
    addTimeline(state, 'move', `家族で${to.label}へ引っ越した。`);
    notes.push(`住む場所が${to.label}になった。`);
  }
  if (effects.bonus && p.job) {
    const amt = Math.max(1, Math.round(p.job.salary * effects.bonus));
    applyExtra(state, '臨時ボーナス', amt);
  }
  if (effects.layoff && p.job) {
    const sev = Math.max(1, Math.round(p.job.salary * 0.3));
    applyExtra(state, '退職金', sev);
    addTimeline(state, 'quit', `勤務先の希望退職に応じ、${p.job.title}を退職した。`);
    endCurrentJob(state, '希望退職');
  }
  if (effects.rankUp && p.job && p.job.rank < RANKS.length - 1) {
    applyRank(p.job, p.job.rank + 1);
    addTimeline(state, 'promotion', `${RANKS[p.job.rank].label}に昇進した。`);
  }
  if (effects.salaryMult && p.job) {
    p.job.baseSalary = Math.max(1, Math.round(p.job.baseSalary * effects.salaryMult));
    applyRank(p.job, p.job.rank);
  }
  const pt = partner(state);
  if (pt && effects.partnerAffection) pt.affection = clampStat(pt.affection + effects.partnerAffection);
  if (pt && effects.partnerTrust) pt.trust = clampStat(pt.trust + effects.partnerTrust);
  if (pt && effects.endPartner) endRelationship(state, '相手から');
  // 相手からのプロポーズを受けたときは婚約（結婚は翌年の年末）
  if (pt && effects.marry) engage(state, pt);
  if (effects.retire && p.job) {
    addTimeline(state, 'retire', `${p.job.title}を定年退職した。`);
    endCurrentJob(state, '定年退職');
    p.retired = true;
  }
  if (effects.addAcquaintance) {
    const person = createPerson(state, rng, { encounterId: state.player.age >= 16 ? 'friend_intro' : null });
    addAcquaintance(state, person);
    notes.push(`${person.name}（${person.age}歳・${person.jobTitle}）と知り合った。`);
  }
  if (effects.parentCare && ctx.parentId) {
    const par = state.family.find((f) => f.id === ctx.parentId);
    if (par) {
      par.caredAge = p.age;
      addTimeline(state, 'family', `入院した${par.label}の看病をした。`);
    }
  }
  return notes;
}

/** 年末のランダムイベントを0〜1件選ぶ。同じイベントは連年で起きない。 */
export function pickRandomEvent(state, rng) {
  if (!(rng.next() < EVENT_CHANCE)) return null;
  const candidates = EVENTS.filter(
    (e) => !state.lastEventIds.includes(e.id) && !(e.once && state.usedOnceEvents.includes(e.id)) && checkWhen(state, e.when),
  );
  if (!candidates.length) return null;
  const weightOf = (e) => (e.healthWeighted ? e.weight * Math.max(0.3, (100 - state.player.stats.health) / 50) * (state.player.age > 50 ? 1.4 : 1) : e.weight);
  return rng.weighted(candidates, weightOf);
}

export function eventContext(state, ev, rng) {
  const ctx = {};
  const pt = partner(state);
  if (pt) ctx.partner = pt.name;
  if (ev.when.parentAgeAtLeast) {
    const pars = livingParents(state).filter((f) => f.age >= ev.when.parentAgeAtLeast);
    const par = rng.pick(pars);
    ctx.parentId = par.id;
    ctx.parent = par.label;
  }
  return ctx;
}

export function fillText(text, ctx) {
  return text.replace('{partner}', ctx.partner || '相手').replace('{parent}', ctx.parent || '親').replace('{partner}', ctx.partner || '相手');
}

export function eventOptions(state, ev) {
  return ev.choices
    .filter((c) => !c.when || checkWhen(state, c.when))
    .map((c) => {
      const o = { id: c.id, label: c.label, pct: null, note: c.note };
      if (c.lottery === 'repair') {
        const pt = partner(state);
        const factors = [
          { label: `相手からの信頼（${pt.trust}）`, value: Math.round(pt.trust * 0.5) },
          { label: `相手からの好意（${pt.affection}）`, value: Math.round(pt.affection * 0.4) },
          { label: '基本', value: 5 },
        ];
        o.pct = clampPct(Math.min(90, factors.reduce((s, f) => s + f.value, 0)));
        o.factors = factors;
        o.note = '失敗すると関係は終わる';
      }
      return o;
    });
}

/** イベントの選択肢を確定する */
export function resolveEventChoice(state, ev, choiceId, ctx, rng, roll) {
  const c = ev.choices.find((x) => x.id === choiceId);
  if (c.lottery === 'repair') {
    const pt = partner(state);
    if (roll.success) {
      pt.affection = clampStat(pt.affection + 25);
      pt.trust = clampStat(pt.trust + 10);
      addTimeline(state, 'reconcile', `${pt.name}と話し合い、関係を続けることになった。`);
      return { text: `${pt.name}と話し合い、もう一度やり直すことになった。`, notes: [] };
    }
    const t = endRelationship(state, '相手から');
    state.player.stats.happy = clampStat(state.player.stats.happy - 5);
    return { text: `話し合ったが、気持ちは戻らなかった。${t}`, notes: [] };
  }
  const notes = applyEffects(state, c.effects, rng, { label: ev.title.replace(/\{.*?\}/g, ctx.partner || ctx.parent || ''), parentId: ctx.parentId });
  return { text: fillText(c.text, ctx), notes };
}

export { eventById, nextId };
