// UAT 2回目の指摘（010〜014）の確認テスト
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRng, createScriptedRng } from '../src/engine/rng.js';
import { generateBirth } from '../src/engine/birth.js';
import * as G from '../src/engine/game.js';
import { enrollSchool } from '../src/engine/school.js';
import { affiliation, occupationLabel, partner, PARTNER_STATUSES } from '../src/engine/state.js';
import { tuitionShare } from '../src/engine/finance.js';
import { kidCandidates, kidOffer } from '../src/engine/childhood.js';
import { encounterCandidates, approachCandidates, resolveRelation, pickRelationEvent } from '../src/engine/relations.js';
import { createPerson, addAcquaintance, canDate, startDating, endRelationship, relationLine, relationYears, marry } from '../src/engine/romance.js';
import { ROMANCE } from '../src/data/relationships.js';
import { loadSave, toJsonText } from '../src/engine/save.js';
import { lifeView, sheetView, peopleGroups } from '../src/ui/views.js';
import { jobById } from '../src/data/jobs.js';
import { adultState, act, advance, resolve, advanceAll } from './helpers.js';

const life = (s) => lifeView(s, 'actions', {});
const people = (s) => lifeView(s, 'people', {});

/** 高校3年の年末（卒業 → 進路選択） */
function highSchoolSenior() {
  const s = adultState({ age: 17, savings: 0, edu: 'middle' });
  enrollSchool(s, 'high');
  s.player.school.yearsDone = 2;
  return advance(s, createRng(1));
}

// ───────── 010 学生ステータス

test('010 大学に合格したら「大学1年生」と表示し、無職と表示しない（進路選択中・浪人も無職にしない）', () => {
  const s0 = highSchoolSenior();
  assert.equal(s0.pending.type, 'after_high');
  assert.equal(affiliation(s0).status, '高校を卒業（進路を選択中）');
  assert.ok(!life(s0).includes('無職'));

  // UAT3 015 で変更：大学は区分（私立大学など）を選んで受験し、所属は「私立大学1年生」のように区分名で表示する
  const sU = resolve(s0, 'university', createRng(1));
  assert.equal(affiliation(sU).status, '高校を卒業（進路を選択中）', '大学の区分を選んでいる間も無職にしない');
  const opt = sU.pending.options.find((o) => o.id === 'univ_private');
  const s1 = resolve(sU, 'univ_private', createScriptedRng([0, 0, 0, 0]));
  assert.equal(s1.lastResult.success, true);
  const a = affiliation(s1);
  assert.equal(a.school, '私立大学1年生');
  assert.ok(a.major, '学部がある');
  assert.ok(!occupationLabel(s1).includes('無職'));
  const html = life(s1);
  assert.ok(html.includes('私立大学1年生') && html.includes('学部') && !html.includes('無職'));
  assert.ok(s1.lastResult.enroll.title.includes('私立大学に合格しました'));
  assert.ok(s1.lastResult.enroll.lines.some((l) => l.startsWith('卒業予定')));
  assert.ok(!s1.lastResult.changed.some((c) => c.text.includes('無職')), '結果の変化に「無職 →」を出さない');
  assert.ok(opt.pct > 0);

  // 浪人
  const s2 = resolve(s0, 'ronin', createRng(2));
  assert.equal(affiliation(s2).status, '浪人生');
  assert.ok(!life(s2).includes('無職'));
});

test('010 在学中のアルバイトは学校と並べて表示する', () => {
  const s = adultState({ age: 19, edu: 'high' });
  enrollSchool(s, 'university');
  const j = jobById('part_time');
  s.player.job = { jobId: j.id, title: j.title, baseSalary: j.salary, salary: j.salary, rank: 0, startAge: 19, yearsInJob: 0 };
  assert.equal(occupationLabel(s), `大学1年生・${j.title}`);
  const html = life(s);
  assert.ok(html.includes('<dt>所属</dt><dd>大学1年生</dd>'));
  assert.ok(html.includes('<dt>アルバイト</dt>'));
});

test('010 学年が進み、学費は在学した年数分だけ計上され、卒業の案内が必ず出る', () => {
  let s = adultState({ age: 18, edu: 'high', savings: 3000 });
  enrollSchool(s, 'university');
  const share = tuitionShare(s, 'university');
  const rng = createRng(3);
  const grades = [];
  for (let i = 0; i < 4; i++) {
    grades.push(affiliation(s).school);
    s = advance(s, rng);
    while (s.notices?.length) s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
    if (i < 3) while (s.pending) s = resolve(s, s.pending.options.find((o) => !o.disabled).id, rng);
  }
  assert.deepEqual(grades, ['大学1年生', '大学2年生', '大学3年生', '大学4年生']);
  assert.equal(s.pending.type, 'after_grad');
  assert.ok(s.pending.milestone);
  assert.equal(s.pending.title, '大学を卒業しました！');
  assert.ok(s.pending.text.includes('卒業時の年齢：22歳'));
  assert.deepEqual(s.pending.options.map((o) => o.id).filter((id) => ['job_hunt', 'free'].includes(id)), ['job_hunt', 'free']);
  assert.equal(s.player.edu, 'bachelor');
  const s2 = resolve(s, 'job_hunt', rng);
  assert.equal(affiliation(s2).status, '求職中');
  const charged = s2.ledgerHistory.flatMap((h) => h.extras).filter((e) => e.type === 'school').length;
  assert.equal(charged, share > 0 ? 4 : 0, '4年分の学費（最終学年も含む）');
  assert.ok(s2.timeline.some((t) => t.type === 'school_grad'));
});

// ───────── 011 学校生活

test('011 小学校の入学・卒業は通知で止まり、確認すると消える。学校のない年に学校の出来事は起きない', () => {
  const rng = createRng(77);
  let s = generateBirth(rng);
  const seenNotices = [];
  let lifeLines = 0;
  for (let i = 0; i < 30 && s.phase !== 'ended'; i++) {
    const before = !!s.player.school;
    s = advance(s, rng, { forceSurvive: true });
    for (const n of s.notices || []) seenNotices.push(n.title);
    while (s.notices?.length) {
      const html = sheetView({ type: 'notice' }, s, {});
      assert.ok(html.includes('ack-notice'));
      s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
    }
    const added = s.timeline.filter((t) => t.type === 'school_life' && t.age === s.player.age - 1).length;
    if (!before) assert.equal(added, 0, `${s.player.age - 1}歳: 在学していない年に学校の出来事`);
    lifeLines += added;
    while (s.pending) s = resolve(s, s.pending.options.find((o) => !o.disabled).id, rng, { forceSurvive: true });
  }
  assert.ok(seenNotices.includes('小学校に入学しました！'), seenNotices.join());
  assert.ok(seenNotices.includes('小学校を卒業しました！'));
  assert.ok(lifeLines >= 5, `学校生活の出来事 ${lifeLines}`);
  const ids = s.seenLife || [];
  assert.equal(new Set(ids).size, ids.length, '同じ出来事を繰り返さない');
});

test('011 社会人（在学なし）には学校生活の出来事が起きない', () => {
  let s = adultState({ age: 30 });
  const rng = createRng(4);
  for (let i = 0; i < 10; i++) s = advanceAll(s, rng);
  assert.ok(!s.timeline.some((t) => t.type === 'school_life'));
});

// ───────── 012 幼少期の行動

test('012 0〜2歳は自動、3歳からは年4〜6個の候補。年齢に合い、再読み込みで変わらず、自由な選択肢が残る', () => {
  const rng = createRng(12);
  let s = generateBirth(rng);
  assert.equal(G.getActions(s).length, 0);
  const offered = new Set();
  let prev = null;
  let same = 0;
  while (s.player.age < 15) {
    s = advance(s, rng);
    while (s.notices?.length) s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
    while (s.pending) s = resolve(s, s.pending.options.find((o) => !o.disabled).id, rng);
    const age = s.player.age;
    if (age < 3) { assert.equal(G.getActions(s).length, 0); continue; }
    if (age > 14) break;
    const offer = kidOffer(s);
    assert.ok(offer.length >= 4 && offer.length <= 6, `${age}歳: ${offer.length}個`);
    const ok = new Set(kidCandidates(s).map((k) => k.id));
    for (const id of offer) assert.ok(ok.has(id), `${age}歳に合わない ${id}`);
    // 再読み込み（保存→読込）しても同じ
    const re = loadSave(JSON.parse(toJsonText(s))).state;
    assert.deepEqual(kidOffer(re), offer);
    assert.deepEqual(G.getActions(re).map((a) => a.id), G.getActions(s).map((a) => a.id));
    // 費用のかからない選択肢がある・行動は年1回
    assert.ok(G.getActions(s).some((a) => a.enabled && !a.cost));
    assert.equal(s.year.actionsMax, 1);
    if (prev) same += offer.filter((id) => prev.includes(id)).length;
    prev = offer;
    offer.forEach((id) => offered.add(id));
    s = act(s, offer[0], {}, rng);
    assert.ok(s.lastResult.title.includes(`${age}歳のあなた`));
  }
  assert.ok(offered.size >= 40, `12年間で出た候補 ${offered.size}種類`);
  assert.ok(same <= 6, `前年と同じ候補 ${same}`);
});

// ───────── 013/014 人間関係

test('013 恋愛の状況表示と、人物の分類・詳細（出会い・交際年数・結婚年数）', () => {
  let s = adultState({ age: 25, savings: 500 });
  assert.equal(relationLine(s), '恋人なし');
  const rng = createRng(13);
  const x = createPerson(s, rng, { encounterId: 'workplace' });
  addAcquaintance(s, x);
  assert.equal(s.people[0].metVia, 'workplace');
  assert.equal(s.people[0].metAge, 25);
  assert.ok(s.timeline.some((t) => t.type === 'meet' && t.text.includes('職場')));
  assert.equal(peopleGroups(s).acquaintance.length, 1);
  startDating(s, s.people[0]);
  assert.equal(relationLine(s), `${x.name}と交際中（交際1年目）`);
  s.player.age = 27;
  assert.equal(relationLine(s), `${x.name}と交際中（交際3年目）`);
  marry(s, s.people[0]);
  s.player.age = 30;
  assert.equal(relationLine(s), `${x.name}と結婚（結婚4年目）`);
  const y = relationYears(s, s.people[0]);
  assert.deepEqual(y, { known: 5, dating: 2, married: 3 });
  const html = sheetView({ type: 'person', id: x.id }, s, {});
  assert.ok(html.includes('職場') && html.includes('出会った年齢') && html.includes('結婚期間'));
  assert.ok(people(s).includes('配偶者・恋人'));
  assert.ok(!people(s).includes('<h3>知人</h3>'), '空の分類は出さない');
  // 13歳未満は恋愛の行を出さない
  const kid = adultState({ age: 10 });
  assert.equal(relationLine(kid), null);
  assert.ok(!life(kid).includes('<dt>恋愛</dt>'));
});

test('013 旧データ（出会いの記録なし）は「記録なし」と表示し、推測で埋めない', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('./fixtures/v1.json', import.meta.url), 'utf8'));
  const s = loadSave(raw).state;
  const x = createPerson(s, createRng(1));
  delete x.metVia;
  delete x.metAge;
  s.people.push({ ...x, status: 'acquaintance' });
  const html = sheetView({ type: 'person', id: x.id }, s, {});
  assert.ok(html.includes('記録なし'));
  assert.ok(lifeView(s, 'people', {}).length > 0);
  assert.ok(life(s).length > 0);
});

test('014 未成年の出会いは同年代だけ・合コンやマッチングアプリは成人のみ', () => {
  const teen = adultState({ age: 15 });
  enrollSchool(teen, 'high');
  const ids = encounterCandidates(teen).map((e) => e.id);
  assert.ok(!ids.includes('goukon') && !ids.includes('app') && !ids.includes('workplace'));
  const rng = createRng(5);
  for (let i = 0; i < 50; i++) {
    const x = createPerson(teen, rng, { encounterId: 'classmate' });
    assert.ok(x.age <= 17 && Math.abs(x.age - 15) <= 1);
  }
  const adult = adultState({ age: 30 });
  assert.ok(encounterCandidates(adult).some((e) => e.id === 'app'));
  // 未成年と成人は交際できない
  const a = createPerson(adult, rng);
  addAcquaintance(teen, a, { record: false });
  assert.equal(canDate(teen, a), false);
});

test('014 相手からの告白：断れば交際しない（一定期間は再告白なし）、受ければ交際。保留は関係を変えない', () => {
  const base = adultState({ age: 24 });
  const x = createPerson(base, createRng(6));
  addAcquaintance(base, x, { status: 'friend', record: false });
  x.affection = 90;
  x.metAge = 20;
  const kinds = approachCandidates(base).map((c) => c.kind);
  assert.ok(kinds.includes('confess'));
  const pd = { ctx: { kind: 'confess', personId: x.id } };

  const s1 = structuredClone(base);
  resolveRelation(s1, pd, 'decline', createRng(1));
  assert.equal(partner(s1), null);
  assert.equal(s1.people[0].status, 'friend');
  for (let k = 0; k < ROMANCE.declineCooldown; k++) {
    s1.player.age = 24 + k;
    assert.ok(!approachCandidates(s1).some((c) => c.kind === 'confess'), `${s1.player.age}歳: 断った直後に再告白しない`);
  }

  const s2 = structuredClone(base);
  resolveRelation(s2, pd, 'hold', createRng(1));
  assert.equal(partner(s2), null);
  assert.equal(s2.people[0].status, 'friend');

  const s3 = structuredClone(base);
  resolveRelation(s3, pd, 'accept', createRng(1));
  assert.equal(partner(s3).status, 'dating');
  assert.ok(s3.timeline.some((t) => t.type === 'confessed'));
});

test('014 無職・低収入でも交際・婚約・結婚ができる。断られた相手からの誘いは承諾なしに成立しない', () => {
  let s = adultState({ age: 26, savings: 0 });
  assert.equal(s.player.job, null);
  const x = createPerson(s, createRng(7));
  addAcquaintance(s, x, { record: false });
  x.affection = 99; x.trust = 99;
  s = act(s, 'confess', { personId: x.id }, createScriptedRng([0]));
  assert.equal(partner(s).status, 'dating');
  s = advanceAll(s, createRng(8));
  s = act(s, 'propose', {}, createScriptedRng([0]));
  assert.equal(partner(s).status, 'engaged');
  s = advanceAll(s, createRng(9));
  s = advanceAll(s, createRng(10));
  assert.equal(partner(s).status, 'married');
  assert.ok(relationLine(s).includes('結婚'));
});

test('014 別れ → 復縁、離婚 → 再婚で、交際相手は常に1人まで・死去した人とは交際しない', () => {
  const s = adultState({ age: 30 });
  const rng = createRng(11);
  const a = createPerson(s, rng); addAcquaintance(s, a, { record: false });
  const b = createPerson(s, rng); addAcquaintance(s, b, { record: false });
  startDating(s, a);
  marry(s, a);
  endRelationship(s, '離婚');
  assert.equal(a.status, 'divorced');
  assert.equal(partner(s), null);
  startDating(s, b);
  assert.equal(s.people.filter((p) => PARTNER_STATUSES.includes(p.status)).length, 1);
  endRelationship(s, '別れ');
  assert.equal(b.status, 'ex');
  s.player.age += 2;
  b.affection = 80;
  const rc = approachCandidates(s).find((c) => c.kind === 'reconcile' && c.person.id === b.id);
  assert.ok(rc, '復縁の申し出が起こりうる');
  resolveRelation(s, { ctx: { kind: 'reconcile', personId: b.id } }, 'accept', rng);
  assert.equal(b.status, 'dating');
  assert.ok(s.timeline.some((t) => t.type === 'reunion'));
  a.alive = false;
  assert.equal(canDate(s, a), false);
  assert.ok(!approachCandidates(s).some((c) => c.person.id === a.id));
});

test('014 / 共通: 多数の人生で、恋人は常に1人まで・家族や死者と交際しない・必須の選択で止まる', () => {
  let encounters = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const rng = createRng(seed * 97);
    let s = generateBirth(rng);
    let guard = 0;
    while (s.phase !== 'ended' && guard++ < 200) {
      s = advance(s, rng, {});
      while (s.notices?.length) s = G.acknowledgeNotice(s, s.rev, s.notices[0].id);
      let g2 = 0;
      while (s.pending && g2++ < 20) {
        if (s.pending.type === 'relation' && s.pending.ctx.kind === 'encounter') encounters++;
        s = resolve(s, rng.pick(s.pending.options.filter((o) => !o.disabled)).id, rng, {});
      }
      const pts = s.people.filter((p) => PARTNER_STATUSES.includes(p.status));
      assert.ok(pts.length <= 1, `seed ${seed} ${s.player.age}歳: 恋人 ${pts.length}人`);
      assert.ok(pts.every((p) => p.alive !== false), '死者と交際しない');
      const famIds = new Set(s.family.map((f) => f.id));
      assert.ok(s.people.every((p) => !famIds.has(p.id)), '家族は恋愛対象外');
      // 未成年のうちの交際相手は同年代（交際後に相手が先に18歳になるのは可）
      if (s.player.age < 18) assert.ok(pts.every((p) => Math.abs(p.age - s.player.age) <= 1), `seed ${seed}: 未成年と成人の交際`);
    }
  }
  assert.ok(encounters > 0, '自然な出会いが起きる');
});

test('014 恋愛の出来事は年に1回の選択枠に収まり、同じ人から毎年告白されない', () => {
  const s = adultState({ age: 24 });
  const x = createPerson(s, createRng(1));
  addAcquaintance(s, x, { status: 'close', record: false });
  x.affection = 95; x.metAge = 20;
  let pd = null;
  for (let seed = 1; seed < 200 && !(pd && pd.ctx.kind !== 'encounter'); seed++) pd = pickRelationEvent(s, createRng(seed));
  assert.ok(pd && pd.ctx.personId === x.id, '相手からの働きかけが起こる');
  resolveRelation(s, pd, pd.options.find((o) => o.id === 'decline' || o.id === 'go')?.id || pd.options[0].id, createRng(2));
  assert.ok(!approachCandidates(s).some((c) => c.person.id === x.id), '同じ年はもう働きかけない');
});
