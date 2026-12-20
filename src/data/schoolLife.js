// 学校生活のマスタ。学部・学科、入学・卒業の文、学年ごとの学校生活の出来事。
// 判定は engine/school.js（所属の表示・入学・卒業）と engine/schoolLife.js（学校生活の出来事）が行う。

/** 大学の学部。入学時に、本人の得意な能力（stat）に合う学部が選ばれやすい */
export const FACULTIES = [
  { id: 'econ', label: '経済学部', stat: 'int' },
  { id: 'law', label: '法学部', stat: 'int' },
  { id: 'lit', label: '文学部', stat: 'art' },
  { id: 'sci', label: '理工学部', stat: 'int' },
  { id: 'edu', label: '教育学部', stat: 'soc' },
  { id: 'soc', label: '社会学部', stat: 'soc' },
  { id: 'intl', label: '外国語学部', stat: 'soc' },
  { id: 'info', label: '情報学部', stat: 'int' },
  { id: 'art', label: '芸術学部', stat: 'art' },
  { id: 'sport', label: 'スポーツ科学部', stat: 'sport' },
  // UAT3 015：6年制。卒業の年に国家試験（exam：data/qualifications.js の資格ID）を受ける。歯学部は UAT3 024 で追加
  { id: 'med', label: '医学部', stat: 'int', years: 6, exam: 'doctor' },
  { id: 'pharm', label: '薬学部', stat: 'int', years: 6, exam: 'pharm' },
  { id: 'dent', label: '歯学部', stat: 'int', years: 6, exam: 'dentist' },
];

/** 学部と関連する職業分類（求人の内定確率に加点。受験画面の「関連する職業」に表示） */
export const FACULTY_JOBS = {
  econ: ['金融・保険・不動産', '経営・企画・コンサルティング', '事務・人事・管理'],
  law: ['法律・会計', '行政・政治・国際協力'],
  lit: ['報道・出版・言語', '教育・保育'],
  sci: ['工業・製造・整備', '研究・学術・文化', '建築・土木・設備', '資源・エネルギー・環境'],
  edu: ['教育・保育'],
  soc: ['行政・政治・国際協力', '営業・広告・広報', '福祉・介護・心理'],
  intl: ['旅行・宿泊・観光', '物流・貿易', '報道・出版・言語'],
  info: ['IT・データ・通信'],
  art: ['美術・デザイン・ゲーム', '映像・音楽・芸能', '工芸・服飾'],
  sport: ['スポーツ・レジャー', '教育・保育'],
  med: ['医療・保健'],
  pharm: ['医療・保健', '研究・学術・文化'],
  dent: ['医療・保健'],
};
/** 学部の関連職業の内定確率への加点 */
export const FACULTY_JOB_BONUS = 6;

/** 専門学校の学科 */
export const VOC_FIELDS = [
  { id: 'cook', label: '調理学科', stat: 'art' },
  { id: 'beauty', label: '美容学科', stat: 'art' },
  { id: 'it', label: '情報処理学科', stat: 'int' },
  { id: 'design', label: 'デザイン学科', stat: 'art' },
  { id: 'medical_office', label: '医療事務学科', stat: 'int' },
  { id: 'sport', label: 'スポーツ学科', stat: 'sport' },
];

/** 学校の種類 → 学部・学科の一覧（ないものは表示しない） */
export const MAJORS_BY_SCHOOL = { university: FACULTIES, vocational: VOC_FIELDS };

/** 卒業で得る学歴の表示 */
export const GRAD_EDU_LABEL = {
  elementary: '小学校卒業', middle: '中学校卒業', high: '高校卒業', high_easy: '高校卒業',
  university: '大学卒業', nursing: '看護学校卒業', vocational: '専門学校卒業', care_course: '介護福祉の養成課程修了',
};

/** 学校生活の呼び方（「新しい大学生活が始まります」など） */
export const SCHOOL_LIFE_WORD = {
  elementary: '小学校生活', middle: '中学校生活', high: '高校生活', high_easy: '高校生活',
  university: '大学生活', nursing: '看護学校での生活', vocational: '専門学校での生活', care_course: '養成課程での学び',
};

/**
 * 学年ごとの学校生活の出来事（通常イベント：自動進行を止めず、生活画面と年表に出す）。
 * 在学中の年末に、まだ見ていない出来事を年に1つ選ぶ。同じ出来事は一生に1回だけ。
 * schools: 対象の学校ID / grades: 対象の学年（省略はすべての学年）/ effects: 能力の増減幅
 * 選択を求める場面は、既存の場面イベント（eventsList.js）を使う（data/routineRules.js の SCENE_RULES）。
 */
export const SCHOOL_LIFE = [
  // 小学校
  { id: 'el_friend', schools: ['elementary'], grades: [1], text: '入学してすぐ、隣の席の子と友達になった。', effects: { soc: [1, 2] } },
  { id: 'el_excursion', schools: ['elementary'], grades: [1, 2], text: '遠足で動物園に行き、お弁当を友達と食べた。', effects: { happy: [1, 2] } },
  { id: 'el_sportsday', schools: ['elementary'], grades: [2, 3], text: '運動会のリレーに出て、クラスのみんなで応援し合った。', effects: { sport: [1, 2] } },
  { id: 'el_classchange', schools: ['elementary'], grades: [3], text: 'クラス替えがあり、新しい友達ができた。', effects: { soc: [1, 2] } },
  { id: 'el_lesson', schools: ['elementary'], grades: [3, 4], text: '習い事を始め、週に一度通うようになった。', effects: { art: [0, 1], sport: [0, 1] } },
  { id: 'el_summer', schools: ['elementary'], grades: [4, 5], text: '夏休みに自由研究をまとめ、たくさんの思い出ができた。', effects: { int: [1, 2] } },
  { id: 'el_subject', schools: ['elementary'], grades: [5, 6], text: '授業を通して、得意な科目が見つかった。', effects: { int: [1, 2] } },
  // 中学校
  { id: 'mi_club', schools: ['middle'], grades: [1], text: '部活動に入部し、放課後は練習に励んだ。', effects: { sport: [1, 2], soc: [0, 1] } },
  { id: 'mi_test', schools: ['middle'], grades: [1, 2], text: '初めての定期テストで、勉強の計画の大切さを知った。', effects: { int: [1, 2] } },
  { id: 'mi_festival', schools: ['middle'], grades: [2], text: '文化祭でクラスの出し物を作り上げた。', effects: { art: [1, 2], soc: [0, 1] } },
  { id: 'mi_trip', schools: ['middle'], grades: [2, 3], text: '修学旅行に行き、班の仲間と夜遅くまで話した。', effects: { happy: [2, 3], soc: [0, 1] } },
  { id: 'mi_friends', schools: ['middle'], grades: [2, 3], text: '友人関係が少し変わり、新しい仲間と過ごすことが増えた。', effects: { soc: [1, 2] } },
  { id: 'mi_career', schools: ['middle'], grades: [3], text: '進路相談で、先生と高校のことを話し合った。', effects: { examPrep: [2, 3] } },
  // 高校
  { id: 'hi_club', schools: ['high', 'high_easy'], grades: [1], text: '高校の部活動で、新しい仲間と目標に向かった。', effects: { sport: [1, 2], soc: [0, 1] } },
  { id: 'hi_festival', schools: ['high', 'high_easy'], grades: [1, 2], text: '文化祭の準備で、遅くまで学校に残った。', effects: { art: [1, 2], happy: [1, 2] } },
  { id: 'hi_outing', schools: ['high', 'high_easy'], grades: [2], text: '休日に友人と街へ出かけ、カラオケで盛り上がった。', effects: { soc: [1, 2], happy: [1, 2] } },
  { id: 'hi_parttime', schools: ['high', 'high_easy'], grades: [2], text: '放課後のアルバイトを考えるようになった。', effects: { soc: [0, 1] } },
  { id: 'hi_exam', schools: ['high', 'high_easy'], grades: [3], text: '受験勉強が本格的になり、毎日机に向かった。', effects: { int: [1, 2], examPrep: [2, 3] } },
  { id: 'hi_path', schools: ['high', 'high_easy'], grades: [3], text: '卒業後の進路について、家族と何度も話し合った。', effects: { examPrep: [1, 2] } },
  // 大学
  { id: 'un_ceremony', schools: ['university'], grades: [1], text: '大学の入学式に出席し、新しい生活が始まった。', effects: { happy: [1, 2] } },
  { id: 'un_circle', schools: ['university'], grades: [1], text: '新歓に参加し、サークルに入った。', effects: { soc: [1, 3] } },
  { id: 'un_parttime', schools: ['university'], grades: [1], text: 'アルバイト探しを始めた（「求人を見る」から学生のままアルバイトに応募できる）。', effects: {} },
  { id: 'un_trip', schools: ['university'], grades: [2], text: '大学の友人と旅行に出かけた。', effects: { happy: [2, 3] } },
  { id: 'un_hobby', schools: ['university'], grades: [2], text: '時間に余裕ができ、趣味に打ち込んだ。', effects: { art: [1, 2], happy: [0, 1] } },
  { id: 'un_abroad', schools: ['university'], grades: [2], text: '留学説明会に参加し、海外への関心が高まった。', effects: { int: [0, 1] } },
  { id: 'un_seminar', schools: ['university'], grades: [3], text: 'ゼミを選び、専門分野の勉強が深まった。', effects: { int: [2, 3] } },
  { id: 'un_intern', schools: ['university'], grades: [3], text: 'インターンシップに参加し、働くことを具体的に考え始めた。', effects: { soc: [1, 2] } },
  { id: 'un_worry', schools: ['university'], grades: [3], text: '将来の進路について悩む日が増えた。', effects: { happy: [-1, 0] } },
  { id: 'un_jobhunt', schools: ['university'], grades: [4], text: '就職活動が始まった（「求人を見る」から応募できる。内定が出れば卒業後に働き始める）。', effects: {} },
  { id: 'un_thesis', schools: ['university'], grades: [4], text: '卒業論文を書き上げた。', effects: { int: [1, 3] } },
  { id: 'un_gradtrip', schools: ['university'], grades: [4], text: '卒業前に、友人と卒業旅行に出かけた。', effects: { happy: [2, 3] } },
  // 専門学校・看護学校・介護福祉の養成課程
  { id: 'vo_practice', schools: ['vocational'], grades: [1], text: '実習が始まり、現場で使う技術を学んだ。', effects: { int: [1, 2] } },
  { id: 'vo_contest', schools: ['vocational'], grades: [1, 2], text: '学内の作品展・技術コンテストに参加した。', effects: { art: [1, 2] } },
  { id: 'vo_jobhunt', schools: ['vocational'], grades: [2], text: '就職活動が始まった（「求人を見る」から応募できる）。', effects: {} },
  { id: 'nu_basic', schools: ['nursing'], grades: [1], text: '看護の基礎を学び、白衣に袖を通した。', effects: { int: [1, 2] } },
  { id: 'nu_practice', schools: ['nursing'], grades: [2], text: '病院での臨地実習が始まり、患者さんと向き合った。', effects: { soc: [1, 2], int: [1, 2] } },
  { id: 'nu_exam', schools: ['nursing'], grades: [3], text: '看護師国家試験に向けて、仲間と勉強を続けた。', effects: { int: [1, 2] } },
  { id: 'ca_practice', schools: ['care_course'], grades: [1, 2], text: '介護施設での実習で、利用者さんの話をじっくり聞いた。', effects: { soc: [1, 2] } },
];
