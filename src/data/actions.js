// 自由行動の定義。when は engine/conditions.js が解釈する宣言的な条件。
// effects: 能力等の増減幅 [最小, 最大]。money は万円（負は支出、日本基準。物価係数を掛ける）。
// income: 臨時収入（万円、所得係数を掛ける）。
// kind があるものは engine/actions.js の専用処理で扱う。
// confirm: 実行前に確認する（文字列ならその文を表示）。費用がある行動は、金額と実行後の貯金を必ず確認する。
// cost: 単発の費用（万円・日本基準のゲーム用暫定値。物価係数を掛ける）
// contracts: 年間契約の行動（data/contracts.js の ID）。travel の選択肢は data/travel.js。
// IDは保存データ（年表など）から参照されるので変更しない。
// childReplace: 3〜14歳は、年ごとに抽選する遊びの候補（engine/childhood.js）に置き換えて出さない。

export const ACTIONS = [
  // 0〜5歳
  { id: 'picture_books', childReplace: true, label: '絵本を読んでもらう', desc: '言葉や物語にふれる', when: { maxAge: 5 }, tag: 'study', effects: { int: [3, 5], happy: [1, 2] } },
  { id: 'play_outside', childReplace: true, label: '外で遊ぶ', desc: '体を動かして遊ぶ', when: { maxAge: 5 }, tag: 'sport', effects: { sport: [3, 5], happy: [1, 3] } },
  { id: 'family_play', childReplace: true, label: '家族と遊ぶ', desc: '家族とゆっくり過ごす', when: { maxAge: 5 }, tag: 'social', effects: { happy: [3, 5], soc: [1, 2] } },
  { id: 'park_friends', childReplace: true, label: '公園で友だちと遊ぶ', desc: '同じ年ごろの子と遊ぶ', when: { minAge: 3, maxAge: 5 }, tag: 'social', effects: { soc: [3, 5], happy: [1, 3] } },
  {id:'drawing', childReplace: true,label:'絵を描く',desc:'色や形の表現を学ぶ',when:{minAge:4},effects:{art:[3,5]}},

  // 学齢期以降
  { id: 'study', label: '勉強する', desc: '授業の復習や課題に取り組む', when: { minAge: 6, student: true }, tag: 'study', effects: { int: [3, 6], happy: [-2, 0] } },
  { id: 'reading', childReplace: true, label: '読書する', desc: '本を読んで知識を広げる', when: { minAge: 6 }, tag: 'study', effects: { int: [2, 3], happy: [1, 2] } },
  { id: 'play_friends', childReplace: true, label: '友人と遊ぶ', desc: '友だちと過ごす', when: { minAge: 6, maxAge: 17 }, tag: 'social', effects: { soc: [3, 5], happy: [2, 4] } },
  { id: 'sports', childReplace: true, label: '運動する', desc: '運動能力を磨く', when: { minAge: 6 }, tag: 'sport', effects: { sport: [3, 5], happy: [0, 2] } },
  { id: 'career_talk', label: '進路相談をする', desc: '先生や家族と将来について話す', when: { minAge: 12, maxAge: 17, student: true }, tag: 'exam', effects: { examPrep: [3, 4], int: [0, 1] }, note: '次の受験の成功確率が少し上がる' },
  { id: 'exam_prep', label: '受験勉強をする', desc: '入学試験に向けて集中して勉強する', when: { examYear: true }, tag: 'exam', effects: { examPrep: [5, 8], int: [1, 3], happy: [-3, -1] }, note: '次の受験の成功確率が上がる' },
  { id: 'teen_job', label: 'アルバイトをする', desc: '放課後や休日に働く', when: { minAge: 16, maxAge: 17, student: true }, tag: 'work', income: 30, effects: { soc: [1, 2], happy: [0, 1], int: [-1, 0] } },
  { id: 'rest', childReplace: true, label: '休む', desc: '無理をせず体と心を休める', when: { minAge: 6 }, tag: 'rest', effects: { health: [2, 4], happy: [1, 3] } },

  // 成人
  { id: 'job_search', kind: 'jobSearch', label: '求人を見る', desc: '見るだけなら行動回数は減らない。応募で1回使う', when: { minAge: 15, notStudentUnder: 18 } },
  { id: 'self_study', label: '自分で勉強する', desc: '仕事や将来に役立つ勉強をする', when: { minAge: 18, student: false }, tag: 'study', effects: { int: [2, 4], happy: [-1, 0], examPrep: [2, 4] } },
  { id: 'bookkeeping_exam', kind: 'qualExam', qual: 'bookkeeping', label: '簿記の試験を受ける', desc: '合格すると経理の求人に応募できる', when: { minAge: 16, lacksQual: 'bookkeeping' }, cost: 1 },
  { id: 'qual_school', label: '資格スクールに通う', desc: '講座で試験対策をする。今年と来年の資格試験の合格確率が上がる', when: { minAge: 16, lacksQual: 'bookkeeping' }, tag: 'study', cost: 30, effects: { int: [1, 2], happy: [-1, 0], qualBonus: 20 }, note: '資格試験の合格確率 ＋20％（今年と来年）' },
  { id: 'enroll', kind: 'enroll', label: '学校に入り直す', desc: '大学・看護学校・専門課程を受験する。入学すると今の仕事は辞める', when: { minAge: 18, maxAge: 60, student: false } },
  { id: 'work_hard', label: '仕事に打ち込む', desc: '成果を出して評価を上げる', when: { employed: true, onLeave: false }, tag: 'work', effects: { performance: [8, 12], health: [-3, -1], happy: [-2, 0] }, note: '昇進の成功確率が上がる' },
  { id: 'promotion', kind: 'promotion', label: '昇進に挑戦する', desc: '昇進の面談・試験を受ける', when: { employed: true, onLeave: false } },
  { id: 'quit_job', kind: 'quit', label: '仕事を辞める', desc: '今の勤務先を退職する', when: { employed: true } },
  { id: 'leave', label: '休職する', desc: '職場に籍を残す。復職するまで無給', when: { employed: true, onLeave: false }, confirm: '今年の給与は0円になります。' },
  { id: 'resume', label: '復職する', desc: '元の職場で仕事を再開する', when: { employed: true, onLeave: true } },
  { id: 'retire', kind: 'retire', label: '引退する', desc: '仕事から離れて年金で暮らす', when: { minAge: 60, retired: false, student: false } },
  { id: 'meet_people', kind: 'meet', label: '出会いを探す', desc: '新しい人と知り合う', when: { minAge: 18 }, cost: 2 },
  { id: 'spend_time', kind: 'spendTime', label: '誰かと過ごす', desc: '恋人とのデートや、知り合いとの食事', when: { minAge: 18, hasPeople: true }, cost: 2 },
  { id: 'confess', kind: 'confess', label: '告白する', desc: '交際を申し込む', when: { minAge: 18, hasPeople: true } },
  { id: 'propose', kind: 'propose', label: 'プロポーズする', desc: '結婚を申し込む', when: { relationship: 'dating' } },
  { id: 'breakup', kind: 'breakup', label: '関係を終わらせる', desc: '別れる・離婚する', when: { relationship: 'any' } },
  { id: 'hang_out', label: '友人と飲み会に行く', desc: '友人と食事や会話を楽しむ', when: { minAge: 18 }, tag: 'social', cost: 1, effects: { soc: [2, 4], happy: [2, 4] } },
  { id: 'fine_dining', label: '高級レストランで食事する', desc: '特別な日に、少し贅沢な食事をする', when: { minAge: 18 }, tag: 'rest', cost: 3, effects: { happy: [3, 5] } },
  { id: 'hobby', label: '趣味を楽しむ', desc: '好きなことに時間を使う', when: { minAge: 18 }, tag: 'rest', cost: 5, effects: { happy: [3, 5] } },
  { id: 'travel', kind: 'travel', label: '旅行に行く', desc: '国内旅行か海外旅行を選ぶ。行き先は抽選', when: { minAge: 18 } },
  { id: 'brand', label: 'ブランド品を買う', desc: '憧れの品を手に入れる。満足感は大きいが高価', when: { minAge: 18 }, tag: 'rest', cost: 30, effects: { happy: [4, 6], soc: [0, 1] } },
  { id: 'volunteer', label: '地域の活動に参加する', desc: '地域の人と関わる', when: { minAge: 18 }, tag: 'social', effects: { soc: [2, 3], happy: [1, 3] } },
  { id: 'gym', kind: 'contract', contracts: ['gym'], label: 'ジムを契約する（年間）', desc: '毎年更新。健康と運動能力が上がる。家計の画面でいつでも解約できる', when: { minAge: 18 } },
  { id: 'lesson', kind: 'contract', contracts: 'lessons', label: '習い事を始める（年間）', desc: '語学・音楽・絵画・スポーツ・料理から選ぶ。毎年更新、いつでも解約できる', when: { minAge: 18 } },
  { id: 'checkup', label: '健康診断に行く', desc: '体の調子を確認し、生活を見直す', when: { minAge: 18 }, tag: 'health', cost: 2, effects: { health: [3, 3] } },
  { id: 'treatment', kind: 'treatment', label: '治療を受ける', desc: '病院で治療を受ける', when: { ill: true }, cost: 10 },
];

export function actionById(id) {
  return ACTIONS.find((a) => a.id === id) || null;
}
