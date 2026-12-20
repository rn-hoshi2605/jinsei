// データ定義とルールの単体テスト
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/engine/rng.js';
import { generateBirth } from '../src/engine/birth.js';
import { ACTIONS } from '../src/data/actions.js';
import { EVENTS } from '../src/data/events.js';
import { JOBS } from '../src/data/jobs.js';
import { checkWhen } from '../src/engine/conditions.js';
import { pickRandomEvent } from '../src/engine/effects.js';
import { deathProbability } from '../src/engine/mortality.js';
import * as G from '../src/engine/game.js';
import { adultState } from './helpers.js';

test('行動・イベントの条件はすべて解釈できる（未知のキーがない）', () => {
  const states = [generateBirth(createRng(1)), adultState(), adultState({ job: JOBS[5] })];
  for (const s of states) {
    for (const a of ACTIONS) assert.doesNotThrow(() => checkWhen(s, a.when), a.id);
    for (const e of EVENTS) {
      assert.doesNotThrow(() => checkWhen(s, e.when), e.id);
      for (const c of e.choices || []) if (c.when) assert.doesNotThrow(() => checkWhen(s, c.when));
    }
  }
});

test('IDに重複がない', () => {
  for (const list of [ACTIONS, EVENTS, JOBS]) {
    const ids = list.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('矛盾するイベントは起きない（無職での昇進打診・恋人なしでの破局）', () => {
  const s = adultState();
  const rng = createRng(9);
  for (let i = 0; i < 2000; i++) {
    const ev = pickRandomEvent(s, rng);
    if (!ev) continue;
    assert.ok(!['promotion_offer', 'layoff', 'work_bonus', 'retire_age'].includes(ev.id), ev.id);
    assert.ok(!['partner_trouble', 'partner_leaves', 'partner_proposes'].includes(ev.id), ev.id);
  }
});

test('同じランダムイベントは連年で起きない', () => {
  const s = adultState();
  s.lastEventIds = ['cold'];
  const rng = createRng(3);
  for (let i = 0; i < 3000; i++) assert.notEqual(pickRandomEvent(s, rng)?.id, 'cold');
});

test('寿命判定: 健康が高いほど・若いほど死亡確率が低く、どの年齢でも確率は1未満', () => {
  assert.ok(deathProbability(70, 90) < deathProbability(70, 40));
  assert.ok(deathProbability(30, 70) < deathProbability(80, 70));
  for (let a = 0; a <= 120; a++) assert.ok(deathProbability(a, 0, true) < 1);
});

test('見送り・休息・辞退など本人が決める行為は抽選しない', () => {
  const s = adultState({ job: JOBS[5] });
  const r = G.performAction(s, s.rev, 'rest', {}, createRng(1));
  assert.equal(r.lastResult.pct, null);
  const q = G.performAction(s, s.rev, 'quit_job', {}, createRng(1));
  assert.equal(q.lastResult.pct, null);
  assert.equal(q.player.job, null);
});

test('行動回数: 任意行動は年1回。行動を残して年を終えられる', () => {
  let s = generateBirth(createRng(2));
  assert.equal(s.year.actionsMax, 0, '0〜2歳は自動で過ごす');
  for (let i = 0; i < 4; i++) s = G.advanceYear(s, s.rev, createRng(i), { forceSurvive: true });
  assert.equal(s.player.age, 4);
  assert.equal(s.year.actionsMax, 1);
});

test('きょうだいの名前が本人と重ならない', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const s = generateBirth(createRng(seed));
    const names = [s.player.name, ...s.family.map((f) => f.name)];
    const sibs = s.family.filter((f) => f.relation === 'sibling').map((f) => f.name);
    for (const n of sibs) assert.equal(names.filter((x) => x === n).length, 1, `seed ${seed}: ${n}`);
  }
});
