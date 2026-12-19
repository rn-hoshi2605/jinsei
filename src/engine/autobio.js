// 振り返り画面: 実際に起きた出来事（年表と最終状態）だけから短い自伝と要約を作る。外部AIは使わない。
import { SCHOOLS } from '../data/education.js';
import { EDU_LEVELS } from '../data/jobs.js';
import { yen } from './util.js';
import { qualLabels, jobTitle } from './state.js';

const TURNING_TYPES = new Set([
  'exam_pass', 'exam_fail', 'school_quit', 'path_work', 'ronin', 'job_start', 'quit', 'promotion', 'retire', 'reemploy',
  'dating', 'marriage', 'breakup', 'divorce', 'bereavement', 'illness', 'move', 'family_death', 'qual',
]);

export function turningPoints(state, max = 8) {
  const seen = new Set();
  const items = state.timeline.filter((t) => {
    if (!TURNING_TYPES.has(t.type)) return false;
    // 病気・引っ越し・不合格は最初の1回だけを転機として扱う
    if (['illness', 'move', 'exam_fail'].includes(t.type)) {
      if (seen.has(t.type)) return false;
      seen.add(t.type);
    }
    return true;
  });
  if (items.length <= max) return items;
  // 多すぎるときは人生全体からまんべんなく選ぶ
  const out = [];
  for (let i = 0; i < max; i++) out.push(items[Math.round((i * (items.length - 1)) / (max - 1))]);
  return [...new Set(out)];
}

export function lifeSummary(state) {
  const p = state.player;
  const tl = state.timeline;
  const count = (type) => tl.filter((t) => t.type === type).length;
  const jobs = tl.filter((t) => t.type === 'job_start');
  const loves = state.people.filter((x) => ['dating', 'married', 'ex', 'divorced', 'widowed'].includes(x.status));
  return {
    name: p.name,
    ageAtDeath: state.death ? state.death.age : p.age,
    cause: state.death?.cause || null,
    country: state.country.nameJa,
    edu: EDU_LEVELS[p.edu]?.label || '',
    quals: qualLabels(p),
    jobsCount: jobs.length,
    jobHistory: [...p.jobHistory, ...(p.job ? [{ title: jobTitle(p.job), salary: p.job.salary, startAge: p.job.startAge, endAge: null }] : [])],
    applications: p.applications,
    rejections: p.rejections,
    metCount: count('meet'),
    relationships: loves,
    marriages: count('marriage'),
    finalSavings: p.savings,
    family: state.family,
    turning: turningPoints(state),
  };
}

/** 自伝（数文）。各文は年表の該当する出来事があるときだけ作り、年齢順に並べる。 */
export function autobiography(state) {
  const p = state.player;
  const tl = state.timeline;
  const first = (type) => tl.find((t) => t.type === type);
  const all = (type) => tl.filter((t) => t.type === type);
  const body = []; // [年齢, 文]
  const add = (age, text) => body.push([age, text]);
  const strip = (t) => t.replace(/。$/, '');

  const moves = all('move');
  if (moves.length) add(moves[0].age, `${moves[0].age}歳のとき${strip(moves[0].text)}${moves.length > 1 ? `。その後も${moves.length - 1}回引っ越しを経験した` : ''}。`);

  const fails = all('exam_fail');
  const passes = all('exam_pass');
  for (const x of passes) add(x.age, `${x.age}歳で${strip(x.text)}。`);
  if (fails.length) add(fails[0].age, `受験では${fails.length}回、不合格を経験した。`);
  const ronin = first('ronin');
  if (ronin) add(ronin.age, `${ronin.age}歳のとき、翌年の再挑戦を選んだ。`);
  const grads = all('school_grad');
  if (grads.length) {
    const last = grads.at(-1);
    add(last.age, `${last.age}歳で${SCHOOLS[last.schoolId]?.label || '学校'}を卒業した${last.age >= 30 ? '（学び直し）' : ''}。`);
  }
  for (const x of all('school_quit')) add(x.age, `${x.age}歳のとき、${strip(x.text)}。`);
  const workPath = first('path_work');
  if (workPath) add(workPath.age, `${workPath.age}歳で、進学せずに働く道を選んだ。`);

  const jobs = all('job_start');
  if (jobs.length) {
    let t = `${jobs[0].age}歳で${strip(jobs[0].text)}`;
    if (jobs.length > 1) t += `。生涯で${jobs.length}つの仕事に就いた`;
    if (p.rejections) t += `。不採用は${p.rejections}回あった`;
    add(jobs[0].age, `${t}。`);
  } else if (p.age >= 20) {
    add(20, '勤め先に就くことはなかった。');
  }
  const quits = all('quit');
  if (quits.length) add(quits[0].age, `${quits[0].age}歳のとき、${strip(quits[0].text)}${quits.length > 1 ? `。その後も${quits.length - 1}回、仕事を離れた` : ''}。`);
  const promos = all('promotion');
  if (promos.length) add(promos.at(-1).age, `${promos.at(-1).age}歳までに${promos.length}回昇進した。`);
  for (const q of all('qual')) add(q.age, `${q.age}歳で${strip(q.text)}。`);

  const dating = all('dating');
  const marriage = all('marriage');
  for (const m of marriage) add(m.age, `${m.age}歳で${strip(m.text)}。`);
  if (!marriage.length && dating.length) add(dating[0].age, `${dating[0].age}歳で初めて交際した。生涯で${dating.length}人と交際し、結婚はしなかった。`);
  for (const e of tl.filter((t) => ['breakup', 'divorce', 'bereavement'].includes(t.type))) add(e.age, `${e.age}歳のとき、${strip(e.text)}。`);
  const recon = first('reconcile');
  if (recon) add(recon.age, `${recon.age}歳のとき、すれ違いを話し合いで乗り越えた。`);

  const ill = all('illness');
  if (ill.length) add(ill[0].age, `${ill[0].age}歳で病気が見つかった${ill.length > 1 ? `。その後も${ill.length - 1}回病気を経験した` : ''}。`);
  const retire = first('retire');
  if (retire) add(retire.age, `${retire.age}歳で仕事から引退した。`);
  for (const f of all('family_death').slice(0, 2)) add(f.age, `${f.age}歳のとき、${strip(f.text)}。`);

  body.sort((a, b) => a[0] - b[0]);
  const lines = [];
  const birth = first('birth');
  if (birth) lines.push(`${p.name}は、${strip(birth.text)}。`);
  lines.push(...body.map((b) => b[1]));
  if (!dating.length && p.age >= 25) lines.push('誰かと交際することはなく、自分のペースで日々を過ごした。');
  if (state.death) lines.push(`${state.death.age}歳で生涯を閉じた${state.death.cause ? `（死因：${state.death.cause}）` : ''}。最後の貯金は${yen(p.savings)}だった。`);
  return lines;
}
