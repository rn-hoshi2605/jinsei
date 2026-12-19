// 出生地の抽選。ルールと重みの扱いは data/birthplaceRules.js を参照。
import jp from '../data/jpList.js';
import world from '../data/worldList.js';
import { JP_BIRTH_WEIGHTS, JP_REGION_KINDS, WORLD_NAME_ALIASES } from '../data/birthplaceRules.js';

/** 市区町村名の種類。区を持つ政令指定都市の「市」自体は区と重複するので除く（null） */
function kindOf(name, names) {
  if (/区$/.test(name)) return 'ward';
  if (/市$/.test(name)) return names.has(name) && [...names].some((n) => n !== name && n.startsWith(name) && /区$/.test(n)) ? null : 'city';
  if (/町$/.test(name)) return 'town';
  if (/村$/.test(name)) return 'village';
  return 'city';
}

/** 日本の市区町村一覧（政令指定都市の重複を除く） */
export const JP_MUNICIPALITIES = Object.entries(jp).flatMap(([pref, list]) => {
  const names = new Set(list);
  return list.map((name) => ({ pref, name, kind: kindOf(name, names) })).filter((m) => m.kind);
});

export function hasWorldPlaces(country) {
  return !!world[WORLD_NAME_ALIASES[country.nameJa] || country.nameJa]?.length;
}

/**
 * 出生地を決める。戻り値: { text, basis }
 *   basis: 'births'（出生数比例） / 'uniform'（等確率の暫定） / 'country'（地名データなし）
 */
export function drawBirthplace(country, regionId, rng) {
  if (country.code === '392') {
    const kinds = JP_REGION_KINDS[regionId] || ['city'];
    const pool = JP_MUNICIPALITIES.filter((m) => kinds.includes(m.kind));
    const weightOf = (m) => JP_BIRTH_WEIGHTS?.[`${m.pref}|${m.name}`] || 0;
    const weighted = JP_BIRTH_WEIGHTS && pool.some((m) => weightOf(m) > 0);
    const m = weighted ? rng.weighted(pool, weightOf) : rng.pick(pool);
    return { text: `日本・${m.pref}${m.name}`, basis: weighted ? 'births' : 'uniform' };
  }
  const places = world[WORLD_NAME_ALIASES[country.nameJa] || country.nameJa];
  if (!places?.length) return { text: country.nameJa, basis: 'country' };
  return { text: `${country.nameJa}・${rng.pick(places)}`, basis: 'uniform' };
}
