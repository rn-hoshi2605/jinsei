// 年表の項目の種類（type）ごとの表示ルール。type は保存データの年表に入っている。
// group: self（本人の出来事） / family（家族・関係者の出来事） / daily（日常の行動）。ここにない type は self。
// important: 強調表示する出来事。
export const TIMELINE_GROUPS = {
  routine: 'daily',
  play: 'daily', // 幼少期の過ごし方
  family: 'family', // 家族の看病（本人の行動だが家族の出来事として扱う）
  family_death: 'family',
  family_job: 'family',
  family_retire: 'family',
  family_school: 'family',
  bereavement: 'family',
  partner_retire: 'family',
  qual_study: 'daily', // 資格の勉強（UAT3 019）
};

export const TIMELINE_IMPORTANT = [
  'death', 'family_death', 'bereavement', 'marriage', 'divorce', 'dating', 'job_start', 'exam_pass', 'school_grad',
  'qual', 'promotion', 'retire', 'illness',
  'school_enter', 'engaged', 'engagement_end', 'reunion', 'confessed', 'proposed',
];

/**
 * 出来事の3段階（UAT2）。
 * important: 自動進行を止めて確認・選択（入学・卒業・受験結果・就職・告白・プロポーズ・結婚・離婚・家族の死亡）。
 *   画面上は通知・選択・結果シートで扱う。ここでは年表上の強調対象として TIMELINE_IMPORTANT を使う。
 * normal: 自動進行のまま「最近の出来事」に表示。
 * daily: 短文＋年表のみ（日常の行動グループ）。
 */
export const EVENT_TIER = {
  important: TIMELINE_IMPORTANT,
  daily: ['routine', 'play'],
};

/** 年表の絞り込み（UIの表示順）。all は日常の行動を除く */
export const TIMELINE_FILTERS = [
  { id: 'all', label: 'すべて', groups: ['self', 'family'] },
  { id: 'self', label: '本人', groups: ['self'] },
  { id: 'family', label: '家族・関係者', groups: ['family'] },
  { id: 'daily', label: '日常の行動', groups: ['daily'] },
];
