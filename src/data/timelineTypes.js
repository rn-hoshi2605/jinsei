// 年表の項目の種類（type）ごとの表示ルール。type は保存データの年表に入っている。
// group: self（本人の出来事） / family（家族・関係者の出来事） / daily（日常の行動）。ここにない type は self。
// important: 強調表示する出来事。
export const TIMELINE_GROUPS = {
  routine: 'daily',
  family: 'family', // 家族の看病（本人の行動だが家族の出来事として扱う）
  family_death: 'family',
  family_job: 'family',
  family_retire: 'family',
  family_school: 'family',
  bereavement: 'family',
  partner_retire: 'family',
};

export const TIMELINE_IMPORTANT = [
  'death', 'family_death', 'bereavement', 'marriage', 'divorce', 'dating', 'job_start', 'exam_pass', 'school_grad',
  'qual', 'promotion', 'retire', 'illness',
];

/** 年表の絞り込み（UIの表示順）。all は日常の行動を除く */
export const TIMELINE_FILTERS = [
  { id: 'all', label: 'すべて', groups: ['self', 'family'] },
  { id: 'self', label: '本人', groups: ['self'] },
  { id: 'family', label: '家族・関係者', groups: ['family'] },
  { id: 'daily', label: '日常の行動', groups: ['daily'] },
];
