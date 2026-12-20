// 宣言的な発生条件（data/actions.js, data/events.js の when）を評価する
import { partner, relationshipStatus, activePeople } from './state.js';
import { SCHOOLS } from '../data/education.js';

export function isExamYear(state) {
  const p = state.player;
  if (p.flags.ronin) return true;
  const s = p.school;
  if (!s) return false;
  if (s.id === 'middle' && s.yearsDone === 2) return true;
  if ((s.id === 'high' || s.id === 'high_easy') && s.yearsDone === 2) return true;
  return false;
}

export function livingParents(state) {
  return state.family.filter((f) => (f.relation === 'father' || f.relation === 'mother') && f.alive);
}

export function checkWhen(state, when = {}) {
  const p = state.player;
  for (const [key, val] of Object.entries(when)) {
    switch (key) {
      case 'minAge': if (p.age < val) return false; break;
      case 'maxAge': if (p.age > val) return false; break;
      case 'student': if (!!p.school !== val) return false; break;
      case 'notStudentUnder': if (p.school && p.age < val) return false; break;
      case 'employed': if (!!p.job !== val) return false; break;
      case 'onLeave': if (!!p.job?.leave !== val) return false; break;
      // 実際に働いている（休職中は除く）
      case 'working': if ((!!p.job && !p.job.leave) !== val) return false; break;
      case 'joblessAdult': {
        const j = p.age >= 18 && p.age < 65 && !p.job && !p.school && !p.retired && !p.flags.ronin;
        if (j !== val) return false;
        break;
      }
      case 'minSavings': if (p.savings < val) return false; break;
      case 'maxSavings': if (p.savings > val) return false; break;
      case 'minStat': if (Object.entries(val).some(([k, v]) => (p.stats[k] ?? 0) < v)) return false; break;
      case 'maxStat': if (Object.entries(val).some(([k, v]) => (p.stats[k] ?? 0) > v)) return false; break;
      case 'policy': if ((state.policy || 'balance') !== val) return false; break;
      case 'notPolicy': if ((state.policy || 'balance') === val) return false; break;
      case 'livingParent': if ((livingParents(state).length > 0) !== val) return false; break;
      // 前年以降に家族・パートナーを亡くした
      case 'recentLoss': {
        const loss = state.timeline.some((t) => (t.type === 'family_death' || t.type === 'bereavement') && t.age >= p.age - 1);
        if (loss !== val) return false;
        break;
      }
      case 'retired': if (!!p.retired !== val) return false; break;
      case 'hasLoan': if ((p.loan?.balance > 0) !== val) return false; break;
      case 'ill': if (!!p.ill !== val) return false; break;
      case 'minInt': if (p.stats.int < val) return false; break;
      case 'examYear': if (isExamYear(state) !== val) return false; break;
      case 'lacksQual': if (p.quals.includes(val)) return false; break;
      case 'hasPeople': if ((activePeople(state).length > 0) !== val) return false; break;
      case 'minYearsInJob': if (!p.job || p.job.yearsInJob < val) return false; break;
      case 'maxRank': if (!p.job || p.job.rank > val) return false; break;
      case 'relationship': {
        const r = relationshipStatus(state);
        if (val === 'any' ? r === 'none' : r !== val) return false;
        break;
      }
      case 'partnerLowAffection': {
        const pt = partner(state);
        if (!pt || (pt.affection < 25) !== val) return false;
        break;
      }
      case 'partnerProposes': {
        const pt = partner(state);
        const ok = !!pt && pt.status === 'dating' && p.age - pt.sinceAge >= 2 && pt.affection >= 60 && pt.marriageWish >= 50;
        if (ok !== val) return false;
        break;
      }
      // 在学中の学校（ID または ID の配列）
      case 'school': {
        const ids = Array.isArray(val) ? val : [val];
        if (!p.school || !(ids.includes(p.school.id) || ids.includes(SCHOOLS[p.school.id]?.kind))) return false;
        break;
      }
      case 'partTime': if ((p.job?.jobId === 'part_time') !== val) return false; break;
      // 前年以降に旅行した
      case 'traveledRecently': {
        const t = state.timeline.some((x) => x.type === 'travel' && x.age >= p.age - 1);
        if (t !== val) return false;
        break;
      }
      case 'hasContract': if (((p.contracts || []).length > 0) !== val) return false; break;
      case 'parentAgeAtLeast':
        if (!livingParents(state).some((f) => f.age >= val)) return false;
        break;
      default:
        throw new Error(`未知の条件: ${key}`);
    }
  }
  return true;
}
