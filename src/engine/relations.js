// 自然な出会いと、相手からの働きかけ（誘い・デート・告白・復縁）、二人の日常。
// 年末の「その年の選択」（場面イベント・ランダムイベントと合わせて年に1回まで）として出す。
// 承諾していない交際・婚約・結婚は成立させない。数値は data/relationships.js の ROMANCE。
import { ROMANCE, ENCOUNTERS, SEEK_ENCOUNTERS, APPROACHES, COUPLE_LINES, FRIEND_LINES } from '../data/relationships.js';
import { checkWhen } from './conditions.js';
import { addTimeline, partner, activePeople } from './state.js';
import { clampStat } from './util.js';
import { createPerson, addAcquaintance, canDate, startDating, personalityLabel, encounterById, engage } from './romance.js';
import { pickPartnerEvent, resolvePartnerEvent, anniversaryLine } from './partnerEvents.js';

const fill = (t, vars) => t.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/** 今の状況で起こりうる出会いのきっかけ */
export function encounterCandidates(state, ids = null) {
  return ENCOUNTERS.filter((e) => (!ids || ids.includes(e.id)) && checkWhen(state, e.when));
}

/** [この年齢まで, 値] の表から年齢の値を引く */
export const ageCurve = (table, age) => (table.find(([max]) => age <= max) || table[table.length - 1])[1];

/** その年に自然な出会いがある確率 */
export function encounterChance(state) {
  const p = state.player;
  let q = ROMANCE.encounterBase + Math.max(0, p.stats.soc - 50) * ROMANCE.encounterSocW;
  if (state.policy === 'soc') q += ROMANCE.encounterPolicySoc;
  return Math.min(0.5, q * ageCurve(ROMANCE.encounterAgeCurve, p.age));
}

/** 出会いのきっかけを選び、相手を作る（まだ人物一覧には入れない） */
export function drawEncounter(state, rng, ids = null) {
  const c = encounterCandidates(state, ids);
  if (!c.length) return null;
  const enc = rng.weighted(c, (e) => e.weight);
  const person = createPerson(state, rng, { encounterId: enc.id });
  return { enc, person };
}

const cooled = (x, age, years) => x.lastApproachAge === undefined || x.lastApproachAge === null || age - x.lastApproachAge >= years;
const notDeclined = (x, age) => x.declinedAge === undefined || x.declinedAge === null || age - x.declinedAge >= ROMANCE.declineCooldown;

/** 相手からの働きかけの候補 [{ kind, person }] */
export function approachCandidates(state) {
  const p = state.player;
  const age = p.age;
  const hasPartner = !!partner(state);
  const out = [];
  for (const x of state.people) {
    if (x.alive === false) continue;
    if (!cooled(x, age, ROMANCE.approachCooldown)) continue;
    if (['acquaintance', 'friend', 'close'].includes(x.status)) {
      const romantic = !hasPartner && canDate(state, x) && notDeclined(x, age);
      if (romantic && x.affection >= ROMANCE.confessAffection && x.metAge !== age) out.push({ kind: 'confess', person: x, w: 3 });
      else if (romantic && x.affection >= ROMANCE.dateAffection) out.push({ kind: 'date', person: x, w: 2 });
      else if (x.status !== 'acquaintance' && x.affection >= ROMANCE.inviteAffection) out.push({ kind: 'invite', person: x, w: 1 });
    } else if (['ex', 'exfiance', 'divorced'].includes(x.status) && !hasPartner && x.endReason !== '死別' &&
      x.endAge !== null && age - x.endAge >= ROMANCE.reconcileMinYears && x.affection >= ROMANCE.reconcileAffection && notDeclined(x, age) && canDateAgain(state, x)) {
      out.push({ kind: 'reconcile', person: x, w: 1 });
    }
  }
  return out;
}

function canDateAgain(state, x) {
  return state.player.age >= 18 && x.age >= 18;
}

function personCard(x) {
  return `名前：${x.name}／年齢：${x.age}歳／職業：${x.jobTitle}／性格：${personalityLabel(x.personality)}`;
}

/**
 * その年の人間関係の出来事（選択つき）を1つ選ぶ。なければ null。
 * 戻り値は game.js の pending の材料。
 */
/** 交際相手からのプロポーズの条件（承諾しない限り婚約しない） */
export function proposalReady(state) {
  const p = state.player;
  const pt = partner(state);
  if (!pt || pt.status !== 'dating' || p.age < 18 || pt.age < 18) return null;
  if (p.age - (pt.sinceAge ?? p.age) < ROMANCE.proposeMinYears) return null;
  if (pt.affection < ROMANCE.proposeAffection || pt.marriageWish < ROMANCE.proposeWish) return null;
  if (!notDeclined(pt, p.age) || !cooled(pt, p.age, ROMANCE.approachCooldown)) return null;
  return pt;
}

export function pickRelationEvent(state, rng) {
  const p = state.player;
  if (p.age < ROMANCE.relationMinAge) return null; // 0〜2歳は自動で過ごす（選択を出さない）
  const ready = proposalReady(state);
  if (ready && rng.chance(ROMANCE.proposeChance)) {
    const def = APPROACHES.propose;
    const vars = { name: ready.name };
    return {
      source: 'relation', type: 'relation', title: fill(def.title, vars), text: fill(def.text, vars),
      options: def.options.map((o) => ({ ...o, pct: null })), ctx: { kind: 'propose', personId: ready.id },
    };
  }
  // 恋人・配偶者との出来事（記念日の節目を優先）。UAT3 016
  const pe = pickPartnerEvent(state, rng);
  if (pe) return pe;
  if (!rng.chance(ROMANCE.relationSlotChance)) return null;
  // 恋愛の働きかけ（デート・告白）は年齢で起こりやすさが変わる
  const romantic = rng.chance(ageCurve(ROMANCE.romanceAgeCurve, p.age));
  const approaches = approachCandidates(state).filter((c) => romantic || !['date', 'confess'].includes(c.kind));
  if (approaches.length && rng.chance(ROMANCE.approachBase)) {
    const a = rng.weighted(approaches, (c) => c.w);
    const def = APPROACHES[a.kind];
    const vars = { name: a.person.name };
    return {
      source: 'relation', type: 'relation', title: fill(def.title, vars),
      text: `${fill(def.text, vars)}（${personCard(a.person)}）`,
      options: def.options.map((o) => ({ ...o, pct: null })),
      ctx: { kind: a.kind, personId: a.person.id },
    };
  }
  if (!rng.chance(encounterChance(state))) return null;
  const e = drawEncounter(state, rng);
  if (!e) return null;
  const def = APPROACHES.encounter;
  const romance = e.enc.romance && p.age >= ROMANCE.romanceMinAge && !partner(state) && canDateNew(state, e.person);
  return {
    source: 'relation', type: 'relation', title: def.title,
    text: `${fill(e.enc.text, { name: e.person.name })}（${personCard(e.person)}）どうする？`,
    options: def.options.filter((o) => !o.romance || romance).map((o) => ({ ...o, pct: null })),
    ctx: { kind: 'encounter', person: e.person },
  };
}

function canDateNew(state, x) {
  const p = state.player;
  return (p.age < 18) === (x.age < 18) && x.age >= ROMANCE.romanceMinAge;
}

/** 人間関係の選択の結果を反映し、結果の文を返す */
export function resolveRelation(state, pd, optionId, rng) {
  const age = state.player.age;
  const kind = pd.ctx.kind;
  if (kind === 'encounter') {
    const x = pd.ctx.person;
    if (optionId === 'none') {
      addTimeline(state, 'meet_pass', `${encounterById(x.metVia)?.label || ''}で${x.name}と知り合ったが、それきりになった。`);
      return `${x.name}とは、それきりになった。`;
    }
    if (optionId === 'friend') {
      x.trust = clampStat(x.trust + 10);
      addAcquaintance(state, x, { status: 'friend' });
      return `${x.name}と友人として仲良くなった。`;
    }
    addAcquaintance(state, x);
    if (optionId === 'invite') {
      x.affection = clampStat(x.affection + 10);
      x.feeling = clampStat(x.feeling + 25);
      x.lastTogetherAge = age;
      x.crush = true;
      return `${x.name}を食事に誘った。${x.name}のことが気になり始めた。`;
    }
    return `${x.name}と連絡先を交換した。`;
  }
  if (kind === 'anniv' || kind === 'partner_event') return resolvePartnerEvent(state, pd, optionId, rng);
  const x = state.people.find((y) => y.id === pd.ctx.personId);
  if (!x || x.alive === false) return '相手と連絡が取れなかった。';
  x.lastApproachAge = age;
  switch (kind) {
    case 'invite':
      if (optionId === 'go') {
        x.affection = clampStat(x.affection + rng.int(4, 8));
        x.trust = clampStat(x.trust + rng.int(5, 9));
        x.lastTogetherAge = age;
        addTimeline(state, 'outing', `${x.name}に誘われて出かけた。`, { personId: x.id });
        return `${x.name}と出かけ、楽しい時間を過ごした。`;
      }
      return `${x.name}の誘いを断った。`;
    case 'date':
      if (optionId === 'go') {
        x.affection = clampStat(x.affection + rng.int(6, 10));
        x.trust = clampStat(x.trust + rng.int(4, 8));
        x.feeling = clampStat(x.feeling + 15);
        x.crush = true;
        x.lastTogetherAge = age;
        addTimeline(state, 'outing', `${x.name}とデートをした。`, { personId: x.id });
        return `${x.name}とデートをした。距離が縮まった。`;
      }
      if (optionId === 'friend') {
        x.trust = clampStat(x.trust + 8);
        x.lastTogetherAge = age;
        if (x.status === 'acquaintance') {
          x.status = 'friend';
          x.friendAge = age;
          addTimeline(state, 'friend', `${x.name}と友人になった。`, { personId: x.id });
        }
        return `${x.name}とは友人として遊びに行った。`;
      }
      x.declinedAge = age;
      x.affection = clampStat(x.affection - 5);
      return `${x.name}の誘いを断った。`;
    case 'confess':
      addTimeline(state, 'confessed', `${x.name}から告白された。`, { personId: x.id });
      if (optionId === 'accept') {
        if (partner(state)) return '交際中の相手がいるため、付き合えなかった。';
        startDating(state, x);
        return `${x.name}と付き合うことになった。`;
      }
      if (optionId === 'hold') return `少し考えさせてほしいと伝えた。${x.name}は待ってくれるようだ。`;
      x.declinedAge = age;
      x.affection = clampStat(x.affection - 10);
      x.crush = false;
      return `${x.name}の告白を断った。関係はそのまま続いている。`;
    case 'propose':
      addTimeline(state, 'proposed', `${x.name}からプロポーズされた。`, { personId: x.id });
      if (optionId === 'accept') {
        if (partner(state) !== x || x.status !== 'dating') return 'プロポーズを受けられなかった。';
        engage(state, x);
        return `${x.name}のプロポーズを受け、婚約した。来年の年末に結婚する。`;
      }
      if (optionId === 'hold') return `少し考えたいと伝えた。${x.name}との交際は続いている。`;
      x.declinedAge = age;
      x.affection = clampStat(x.affection - 8);
      return `今は結婚しないと伝えた。${x.name}との交際は続いている。`;
    case 'reconcile':
      if (optionId === 'accept') {
        if (partner(state)) return '交際中の相手がいるため、復縁できなかった。';
        startDating(state, x);
        return `${x.name}とよりを戻した。`;
      }
      x.declinedAge = age;
      return `${x.name}の申し出を断った。`;
    default:
      return '';
  }
}

/** 年末: 交際中・結婚中の二人の出来事、友人との出来事（通常イベント・選択なし） */
export function relationshipLines(state, rng) {
  const notes = [];
  const pt = partner(state);
  const al = anniversaryLine(state, rng);
  if (al) notes.push(al);
  if (pt && rng.chance(ROMANCE.coupleLineChance)) {
    const t = fill(rng.pick(COUPLE_LINES[pt.status] || COUPLE_LINES.dating), { name: pt.name });
    pt.affection = clampStat(pt.affection + ROMANCE.coupleAffection);
    addTimeline(state, 'couple', t, { personId: pt.id });
    notes.push(t);
  }
  const friends = activePeople(state).filter((x) => x.status === 'friend' || x.status === 'close');
  if (friends.length && rng.chance(0.3)) {
    const f = rng.pick(friends);
    const t = fill(rng.pick(FRIEND_LINES), { name: f.name });
    f.trust = clampStat(f.trust + 3);
    f.lastTogetherAge = state.player.age;
    addTimeline(state, 'friend_life', t, { personId: f.id });
    notes.push(t);
  }
  return notes;
}

export { SEEK_ENCOUNTERS };
