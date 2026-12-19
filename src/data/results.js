// 成功・失敗の判定がある挑戦の結果表示（見出し・確率の呼び方・結果の文・次に取れる行動の案内）。
// key は engine/game.js が結果に付ける resultKey。{label} は受験先などの名前に置き換わる。
export const RESULT_DEFS = {
  exam: {
    title: '{label}受験の結果', pctLabel: '合格確率',
    success: '合格しました。', failure: '残念ながら、不合格でした。',
    hints: { failure: ['ほかの進路を選ぶ'] },
  },
  enroll: {
    title: '{label}の入学試験の結果', pctLabel: '合格確率',
    success: '合格しました。', failure: '残念ながら、不合格でした。',
    hints: { failure: ['来年もう一度「学校に入り直す」で受験する', '「自分で勉強する」で知力を上げる'] },
  },
  qualExam: {
    title: '{label}の試験の結果', pctLabel: '合格確率',
    success: '合格しました。', failure: '残念ながら、不合格でした。',
    hints: { failure: ['「資格スクールに通う」で合格確率を上げる', '「自分で勉強する」で勉強を積み重ねる'] },
  },
  job: {
    title: '{label}の採用結果', pctLabel: '採用確率',
    success: '内定が出ました。', failure: '残念ながら、不採用でした。',
    hints: { success: ['内定を承諾するか辞退するかを選ぶ'], failure: ['別の求人に応募する（行動回数が残っていれば）', '来年の求人を待つ', '勉強や資格で条件を上げる'] },
  },
  promotion: {
    title: '昇進の結果', pctLabel: '成功確率',
    success: '昇進しました。', failure: '今回は昇進できませんでした。',
    hints: { failure: ['「仕事に打ち込む」で評価を上げてから再挑戦する'] },
  },
  confess: {
    title: '告白の結果', pctLabel: '成功確率',
    success: '告白を受け入れてもらえました。', failure: '残念ながら、断られました。',
    hints: { failure: ['「誰かと過ごす」で関係を深める', '「出会いを探す」で新しい人と知り合う'] },
  },
  propose: {
    title: 'プロポーズの結果', pctLabel: '成功確率',
    success: 'プロポーズを受け入れてもらえました。', failure: 'まだ結婚は考えられないと言われました。',
    hints: { failure: ['「誰かと過ごす」で信頼を深めてから再挑戦する'] },
  },
  treatment: {
    title: '治療の結果', pctLabel: '成功確率',
    success: '治療がうまくいきました。', failure: 'まだ回復していません。',
    hints: { failure: ['来年もう一度治療を受ける', '「休む」で健康を保つ'] },
  },
  event: {
    title: '{label}の結果', pctLabel: '成功確率',
    success: 'うまくいきました。', failure: 'うまくいきませんでした。',
    hints: {},
  },
};

/** 行動回数を使い切ったときの案内 */
export const ACTIONS_DONE_TEXT = '今年の行動は終了しました';
