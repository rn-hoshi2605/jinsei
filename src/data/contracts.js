// 趣味・習い事（年間契約）のマスタ。UAT3 020 で、ジム・習い事と趣味を1つにまとめた。
// 金額は日本・郊外基準のゲーム用の暫定値（万円/年）。物価係数を掛ける。効果もゲーム用の値。
// 始めた年に1年分を支払い、効果が出る（行動回数を1回使う）。翌年以降は年の初めに自動で続き、1年分を支払い、効果が出る（行動回数は使わない）。
// 貯金が足りないと続けられず、やめる（お知らせに出す）。やめるのはいつでもでき、行動回数を使わない（支払い済みの分は戻らない）。
// IDは保存データ（player.contracts）から参照されるので変えない（gym / lesson_* は v1.1 の旧ID）。
// cat: 分類（画面では分類ごとに表示） / effects: 1年ごとの能力の増減幅 [最小, 最大]（高い能力ほど伸びにくい。趣味全体で1つの能力は年 HOBBY_RULES.statCap まで）
// note: そのほかの説明 / events: 趣味の出来事の種類（data/hobbyEvents.js）
// healthHobby: 健康系の趣味（UAT3 021 で健康の効果を＋1。運動能力 sport とは別の能力 health を上げる）
// travelAbroad: 毎年の海外旅行を含む（その年は単発の海外旅行と二重に払わない）
export const HOBBY_CATEGORIES = [
  { id: 'learn', label: '学び・語学' },
  { id: 'sport', label: '運動・健康' },
  { id: 'art', label: '芸術・ものづくり' },
  { id: 'life', label: '楽しみ・交流' },
  { id: 'outdoor', label: 'アウトドア・旅' },
];

export const CONTRACTS = {
  reading: { label: '読書', cat: 'learn', fee: 1, desc: '本を読む時間をつくる', effects: { int: [1, 2] }, events: ['praise'] },
  lesson_lang: { label: '語学教室', cat: 'learn', fee: 15, desc: '外国語を学ぶ', effects: { int: [1, 2], soc: [0, 1] }, note: 'TOEIC・英検の学習の蓄積が少し増える', events: ['friend'], langStudy: 3 },
  walking: { label: '散歩', cat: 'sport', fee: 0, desc: '近所をのんびり歩く', effects: { health: [2, 3] }, healthHobby: true, note: '費用はかからない', events: ['friend'] },
  running: { label: 'ランニング', cat: 'sport', fee: 2, desc: '走って体力をつける', effects: { sport: [1, 2], health: [2, 3] }, healthHobby: true, events: ['injury', 'award', 'friend'] },
  gym: { label: '筋トレ（ジム）', cat: 'sport', fee: 10, desc: 'ジムで体を鍛える', effects: { health: [3, 4], sport: [0, 1] }, healthHobby: true, events: ['injury', 'friend'] },
  lesson_sport: { label: 'ダンス', cat: 'sport', fee: 12, desc: 'スクールでダンスを習う', effects: { sport: [1, 2], art: [0, 1] }, events: ['injury', 'award', 'friend', 'romance'] },
  tennis: { label: 'テニス', cat: 'sport', fee: 15, desc: 'スクールやサークルでテニスをする', effects: { sport: [1, 2], soc: [0, 1] }, events: ['injury', 'friend', 'romance'] },
  golf: { label: 'ゴルフ', cat: 'sport', fee: 50, desc: '練習場やコースを回る', effects: { sport: [0, 1], soc: [1, 2] }, note: '仕事の人脈が広がることがある', events: ['job', 'friend'] },
  horse: { label: '乗馬', cat: 'sport', fee: 80, desc: '乗馬クラブで馬に乗る', effects: { sport: [1, 2], happy: [0, 1] }, events: ['injury', 'award'] },
  lesson_cooking: { label: '料理', cat: 'art', fee: 5, desc: '料理を作って楽しむ', effects: { happy: [1, 2], health: [0, 1] }, events: ['praise', 'side'] },
  flower: { label: 'フラワーアレンジメント', cat: 'art', fee: 6, desc: '花を生ける', effects: { art: [1, 2] }, events: ['praise', 'side'] },
  lesson_art: { label: '絵画', cat: 'art', fee: 5, desc: '絵を描く', effects: { art: [1, 2] }, events: ['prize', 'side'] },
  calligraphy: { label: '書道', cat: 'art', fee: 6, desc: '筆で字を書く', effects: { art: [1, 2] }, events: ['prize', 'award'] },
  camera: { label: 'カメラ', cat: 'art', fee: 15, desc: '写真を撮りに出かける', effects: { art: [1, 2] }, events: ['prize', 'side', 'friend'] },
  lesson_music: { label: 'ピアノ', cat: 'art', fee: 15, desc: 'ピアノ教室に通う', effects: { art: [1, 2], happy: [0, 1] }, events: ['award', 'side'] },
  sauna: { label: 'サウナ', cat: 'life', fee: 8, desc: 'サウナで心と体を整える', effects: { happy: [1, 2] }, events: ['friend'] },
  oshi: { label: '推し活', cat: 'life', fee: 30, desc: '好きな人や作品を応援する', effects: { happy: [2, 3] }, events: ['friend'] },
  live: { label: 'ライブ・フェス', cat: 'life', fee: 15, desc: 'ライブやフェスに行く', effects: { happy: [1, 2], soc: [0, 1] }, events: ['friend', 'romance'] },
  camp: { label: 'キャンプ', cat: 'outdoor', fee: 15, desc: '自然の中で過ごす', effects: { happy: [1, 2] }, events: ['friend'] },
  surfing: { label: 'サーフィン', cat: 'outdoor', fee: 20, desc: '海で波に乗る', effects: { sport: [1, 2] }, events: ['injury', 'friend', 'romance'] },
  ski: { label: 'スキー・スノーボード', cat: 'outdoor', fee: 25, desc: '冬に雪山へ出かける', effects: { sport: [1, 2] }, events: ['injury', 'friend'] },
  travel_abroad: { label: '海外旅行', cat: 'outdoor', fee: 100, desc: '毎年1回、海外へ旅行する', effects: { happy: [2, 3], soc: [0, 1] }, note: '毎年の海外旅行の費用を含む（単発の海外旅行と二重に払わない）', travelAbroad: true, events: ['friend'] },
};

/** 行動「新しい趣味を始める」で選べる趣味（分類順） */
export const HOBBY_IDS = HOBBY_CATEGORIES.flatMap((c) => Object.keys(CONTRACTS).filter((id) => CONTRACTS[id].cat === c.id));
/** v1.1 の「習い事を始める」で選べた契約（旧データの説明用） */
export const LESSON_IDS = ['lesson_lang', 'lesson_music', 'lesson_art', 'lesson_sport', 'lesson_cooking'];

export const HOBBY_RULES = {
  /** 趣味全体で、1つの能力が1年に上がる上限（たくさん始めても簡単に最大にならない） */
  statCap: 4,
  /** 能力ごとの上限（statCap より優先）。健康は健康系の趣味をいくつ続けても年4まで（UAT3 021：重ねがけで上がりすぎない） */
  statCaps: { health: 4 },
  /** 趣味の出来事が起きる確率（年に1回まで。選択を求めず、文で知らせる） */
  eventChance: 0.1,
  /** 長く続けたときの表彰（年数） */
  awardYears: 10,
};
