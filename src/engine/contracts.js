// 年間契約（ジム・習い事）。ルールと金額は data/contracts.js。
import { CONTRACTS, LESSON_IDS } from '../data/contracts.js';
import { applyExtra } from './finance.js';
import { applyEffects } from './effects.js';
import { addTimeline, scaleCost } from './state.js';
import { yen } from './util.js';

export const contractsOf = (state) => state.player.contracts || [];
export const hasContract = (state, id) => contractsOf(state).some((c) => c.id === id);
export const contractFee = (state, id) => scaleCost(state, CONTRACTS[id].fee);

/** 行動の contracts 指定（配列か 'lessons'）→ 契約IDの一覧 */
export function contractIdsFor(def) {
  return def.contracts === 'lessons' ? LESSON_IDS : def.contracts || [];
}

/** 行動から選べる契約と、その可否 */
export function contractOptions(state, def) {
  const p = state.player;
  return contractIdsFor(def).map((id) => {
    const c = CONTRACTS[id];
    const fee = contractFee(state, id);
    let reason = null;
    if (hasContract(state, id)) reason = '契約中';
    else if (p.savings < fee) reason = `貯金が足りない（${yen(fee)}必要）`;
    return { id, label: c.label, desc: c.desc, fee, effects: c.effects, disabled: !!reason, reason };
  });
}

/** 契約する（1年分を支払い、効果を反映） */
export function startContract(state, id, rng) {
  const c = CONTRACTS[id];
  const fee = contractFee(state, id);
  applyExtra(state, `${c.label}（年間契約）`, -fee, 'contract');
  const p = state.player;
  p.contracts = [...contractsOf(state), { id, startAge: p.age, paidAge: p.age }];
  const notes = applyEffects(state, c.effects, rng, { label: c.label });
  addTimeline(state, 'contract', `${c.label}と年間契約した（年${yen(fee)}）。`);
  return { fee, notes };
}

/** 解約（支払い済みの分は戻らない） */
export function endContract(state, id, reason = '解約した') {
  const c = CONTRACTS[id];
  state.player.contracts = contractsOf(state).filter((x) => x.id !== id);
  addTimeline(state, 'contract_end', `${c.label}の年間契約を${reason}。`);
}

/** 年の初めの自動更新。戻り値は年のまとめに載せる文 */
export function renewContracts(state, rng) {
  const notes = [];
  for (const k of contractsOf(state)) {
    const c = CONTRACTS[k.id];
    if (!c) continue;
    const fee = contractFee(state, k.id);
    if (state.player.savings < fee) {
      endContract(state, k.id, '貯金が足りず更新できなかったため終了した');
      notes.push(`${c.label}の年間契約は、貯金が足りず更新できなかった。`);
      continue;
    }
    applyExtra(state, `${c.label}（年間契約の更新）`, -fee, 'contract');
    k.paidAge = state.player.age;
    applyEffects(state, c.effects, rng, { label: c.label });
    notes.push(`${c.label}の年間契約を更新した（${yen(fee)}）。`);
  }
  return notes;
}
