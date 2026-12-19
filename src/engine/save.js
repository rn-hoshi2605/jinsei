// 保存形式・検証・旧版からの変換。端末への読み書きは ui/storage.js が担当する。
import { SCHEMA_VERSION } from './state.js';
import { COUNTRIES } from '../data/countries.js';

export const SAVE_FORMAT = 'jinsei-nanshume-save';
export const SAVE_VERSION = SCHEMA_VERSION;

/**
 * 旧版 → 新版の変換。キーは変換元の版番号。
 * 例: 1: (life) => { life.newField = ...; life.schema = 2; return life; }
 */
export const MIGRATIONS = {1(life){
  life.schema=2;
  life.policy='balance';
  Object.assign(life.player.stats,{art:50,sport:50});
  return life;
}};

export class SaveError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function serialize(state, now = new Date()) {
  return { format: SAVE_FORMAT, version: SAVE_VERSION, savedAt: now.toISOString(), life: state };
}

export function toJsonText(state, now) {
  return JSON.stringify(serialize(state, now), null, 1);
}

/** JSON文字列またはオブジェクトを読み込み、変換・検証済みの state を返す。失敗時は SaveError。 */
export function loadSave(input) {
  let obj = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch {
      throw new SaveError('parse', 'ファイルが壊れているか、JSON形式ではありません。');
    }
  }
  if (!obj || typeof obj !== 'object' || obj.format !== SAVE_FORMAT) {
    throw new SaveError('format', 'このゲームの保存データではありません。');
  }
  if (!Number.isInteger(obj.version) || obj.version < 1) throw new SaveError('version', '保存データの版番号が不正です。');
  if (obj.version > SAVE_VERSION) throw new SaveError('version', `新しい版（${obj.version}）の保存データには対応していません。アプリを更新してください。`);
  let life;
  try {
    life = JSON.parse(JSON.stringify(obj.life));
    for (let v = obj.version; v < SAVE_VERSION; v++) {
      const m = MIGRATIONS[v];
      if (!m) throw new Error(`版${v}からの変換がありません`);
      life = m(life);
    }
  } catch (e) {
    throw new SaveError('migrate', `保存データの変換に失敗しました（${e.message}）。`);
  }
  const errors = validateLife(life);
  if (errors.length) throw new SaveError('invalid', `保存データの内容が不正です：${errors.slice(0, 3).join('／')}`);
  return { state: life, savedAt: obj.savedAt || null };
}

const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isStr = (v) => typeof v === 'string';
const MONEY = 1e9;

export function validateLife(s) {
  const e = [];
  const req = (cond, msg) => {
    if (!cond) e.push(msg);
  };
  if (!s || typeof s !== 'object') return ['人生データがありません'];
  req(s.schema === SCHEMA_VERSION, 'schema');
  req(['actions', 'yearEnd', 'ended'].includes(s.phase), 'phase');
  req(isInt(s.rev ?? 0, 0, 1e9), 'rev');
  req(s.country && isStr(s.country.code) && COUNTRIES.some((c) => c.code === s.country.code), '国');
  req(s.country && s.country.coef && typeof s.country.coef.income === 'number' && typeof s.country.coef.cost === 'number', '国の係数');
  req(['balance','art','sport','soc','int'].includes(s.policy),'生活方針');
  req(!s.seenScenes||Array.isArray(s.seenScenes),'場面');
  req(isStr(s.region), '地域');
  const p = s.player;
  if (!p || typeof p !== 'object') return [...e, '本人'];
  req(isStr(p.name) && p.name.length > 0, '名前');
  req(isInt(p.age, 0, 130), '年齢');
  req(p.stats && ['int', 'soc', 'art', 'sport', 'health', 'happy'].every((k) => isInt(p.stats[k], 0, 100)), '能力値');
  req(Number.isInteger(p.savings) && Math.abs(p.savings) < MONEY, '貯金');
  req(Array.isArray(p.quals) && p.quals.every(isStr), '資格');
  req(Array.isArray(p.jobHistory), '職歴');
  req(p.job === null || (p.job && isStr(p.job.jobId) && Number.isInteger(p.job.salary)), '職業');
  req(p.school === null || (p.school && isStr(p.school.id) && isInt(p.school.yearsDone, 0, 10)), '学校');
  req(p.flags && typeof p.flags === 'object', 'フラグ');
  req(Array.isArray(s.family) && s.family.every((f) => isStr(f.name) && isInt(f.age, 0, 150)), '家族');
  req(Array.isArray(s.people) && s.people.every((x) => isStr(x.id) && isStr(x.name) && isInt(x.affection, 0, 100) && isInt(x.trust, 0, 100)), '人物');
  req(s.partnerId === null || s.people.some((x) => x.id === s.partnerId), '相手');
  req(Array.isArray(s.timeline) && s.timeline.every((t) => isInt(t.age, 0, 130) && isStr(t.text) && isStr(t.type)), '年表');
  req(Array.isArray(s.ledgerHistory), '家計の履歴');
  req(Array.isArray(s.endQueue), '年末処理');
  if (s.phase !== 'ended') {
    const y = s.year;
    req(y && isInt(y.actionsLeft, 0, 5) && isInt(y.actionsMax, 0, 5) && y.ledger && Number.isInteger(y.ledger.start) && Array.isArray(y.ledger.extras), '年の状態');
  } else {
    req(s.death && isInt(s.death.age, 0, 130), '死亡情報');
  }
  if (s.pending !== null) {
    req(s.pending && isStr(s.pending.id) && Array.isArray(s.pending.options) && s.pending.options.length > 0, '未決の選択');
  }
  if (s.phase === 'yearEnd') req(s.pending !== null || s.endQueue.length > 0, '年末処理の状態');
  return e;
}
