// 出生地の抽選。ルールと出典は data/birthplaceRules.js を参照。
import jp from '../data/jpList.js';
import world from '../data/worldList.js';
import { JP_BIRTH_WEIGHTS, METRO_PREFECTURES, JP_KIND_REGION, WORLD_NAME_ALIASES } from '../data/birthplaceRules.js';

const JAPAN_CODE = '392'; // countries.js の日本（birth.js と同じ値）

/** 市区町村名の種類。区を持つ政令指定都市の「市」自体は区と重複するので除く（null） */
function kindOf(pref, name, names) {
  if (/区$/.test(name)) return 'ward';
  if (/市$/.test(name)) {
    if ([...names].some((n) => n !== name && n.startsWith(name) && /区$/.test(n))) return null;
    return METRO_PREFECTURES.includes(pref) ? 'metroCity' : 'city';
  }
  if (/町$/.test(name)) return 'town';
  if (/村$/.test(name)) return 'village';
  return 'city';
}

/** 日本の市区町村一覧（政令指定都市の重複を除く）。births は出生数 */
export const JP_MUNICIPALITIES = Object.entries(jp).flatMap(([pref, list]) => {
  const names = new Set(list);
  return list
    .map((name) => ({ pref, name, kind: kindOf(pref, name, names), births: JP_BIRTH_WEIGHTS?.[`${pref}|${name}`] || 0 }))
    .filter((m) => m.kind);
});
const JP_WEIGHTED = JP_MUNICIPALITIES.some((m) => m.births > 0);

/**
 * 日本の出生地。戻り値: { text, basis, region }
 *   basis: 'births'（出生数比例） / 'uniform'（出生数データがない場合の等確率）
 *   region: 出生環境（市区町村の種類から決める）
 */
export function drawJapanBirthplace(rng) {
  const m = JP_WEIGHTED ? rng.weighted(JP_MUNICIPALITIES, (x) => x.births) : rng.pick(JP_MUNICIPALITIES);
  return { text: `日本・${m.pref}${m.name}`, basis: JP_WEIGHTED ? 'births' : 'uniform', region: JP_KIND_REGION[m.kind] };
}

/** 国内の地域の一覧（地名マスタにない国は空） */
export function worldPlaces(country) {
  return world[WORLD_NAME_ALIASES[country.nameJa] || country.nameJa] || [];
}

/** 海外の出生地。戻り値: { text, basis }（basis: 'uniform' / 'country'＝地域の一覧なし） */
export function drawWorldBirthplace(country, rng) {
  const places = worldPlaces(country);
  if (!places.length) return { text: country.nameJa, basis: 'country' };
  return { text: `${country.nameJa}・${rng.pick(places)}`, basis: 'uniform' };
}
