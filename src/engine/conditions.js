// 宣言的な発生条件（data/actions.js, data/events.js の when）を評価する
import { partner, relationshipStatus, activePeople } from './state.js';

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
      case 'retired': if (!!p.retired !== val) return false; break;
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
      case 'parentAgeAtLeast':
        if (!livingParents(state).some((f) => f.age >= val)) return false;
        break;
      default:
        throw new Error(`未知の条件: ${key}`);
    }
  }
  return true;
}
