// 旅行の行き先の抽選。選択肢・金額・出来事は data/travel.js。
import { TRAVEL_OPTIONS, TRAVEL_EPISODES } from '../data/travel.js';
import { COUNTRIES } from '../data/countries.js';
import { JP_MUNICIPALITIES, worldPlaces } from './birthplace.js';
import { scaleCost } from './state.js';
import { yen } from './util.js';

const JAPAN_CODE = '392';

/** 現在の居住国（居住国は未管理のため出生国） */
export const residenceCountry = (state) => state.residence || state.country;

export function travelOptions(state) {
  return TRAVEL_OPTIONS.map((o) => {
    const cost = scaleCost(state, o.cost);
    // 趣味「海外旅行」（年間）を続けている間は、単発の海外旅行と二重に払わない
    const hobby = o.id === 'overseas' && (state.player.contracts || []).some((c) => c.id === 'travel_abroad');
    const reason = hobby ? '趣味「海外旅行」で毎年出かけている' : state.player.savings < cost ? `貯金が足りない（${yen(cost)}必要）` : null;
    return { ...o, cost, disabled: !!reason, reason };
  });
}

function placeIn(country, rng) {
  if (country.code === JAPAN_CODE) {
    const m = rng.pick(JP_MUNICIPALITIES);
    return `${m.pref}${m.name}`;
  }
  const places = worldPlaces(country);
  return places.length ? rng.pick(places) : null;
}

/** 行き先 { country, place, text } */
export function drawDestination(state, optionId, rng) {
  const home = residenceCountry(state);
  if (optionId === 'domestic') {
    const place = placeIn(home, rng);
    return { country: home.nameJa, place, text: place || `${home.nameJa}国内の町` };
  }
  const others = COUNTRIES.filter((c) => c.code !== home.code);
  const c = rng.pick(others);
  const place = placeIn(c, rng);
  return { country: c.nameJa, place, text: place ? `${c.nameJa}・${place}` : c.nameJa };
}

export function travelEpisode(optionId, place, rng) {
  return rng.pick(TRAVEL_EPISODES[optionId]).replace('{place}', place);
}
