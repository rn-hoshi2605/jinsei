// 年間契約（ジム・習い事）のマスタ。金額は日本・郊外基準のゲーム用の暫定値（万円/年）。物価係数を掛ける。
// 契約した年に1年分を支払い、効果が出る。翌年以降は年の初めに自動で更新して1年分を支払い、効果が出る。
// 貯金が足りないと更新できず、契約は終わる。解約はいつでもでき、行動回数を使わない（支払い済みの分は戻らない）。
// effects: 契約・更新のたびに反映する能力の増減幅 [最小, 最大]
export const CONTRACTS = {
  gym: { label: 'ジム', fee: 10, desc: '体を鍛えて健康を保つ', effects: { health: [3, 5], sport: [1, 2] } },
  lesson_lang: { label: '語学教室', fee: 15, desc: '外国語を学ぶ', effects: { int: [2, 3], soc: [0, 1] } },
  lesson_music: { label: '音楽教室', fee: 15, desc: '楽器や歌を習う', effects: { art: [2, 3], happy: [0, 1] } },
  lesson_art: { label: '絵画教室', fee: 15, desc: '絵やデザインを習う', effects: { art: [2, 3] } },
  lesson_sport: { label: 'スポーツ教室', fee: 15, desc: '水泳・ダンスなどを習う', effects: { sport: [2, 3], health: [1, 2] } },
  lesson_cooking: { label: '料理教室', fee: 15, desc: '料理を習う', effects: { happy: [1, 2], health: [1, 1], soc: [0, 1] } },
};

/** 行動「習い事を始める」で選べる契約 */
export const LESSON_IDS = ['lesson_lang', 'lesson_music', 'lesson_art', 'lesson_sport', 'lesson_cooking'];
