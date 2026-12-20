// 画面の描画（HTML文字列を返す純粋な関数）
import { COUNTRY_META } from '../data/countries.js';
import { PERSONALITIES, INVOLVEMENT, GENDERS } from '../data/world.js';
import {policies} from "../engine/routine.js";
import { employment, EDU_LEVELS } from '../data/jobs.js';
import { yen, signed, STAT_LABELS } from '../engine/util.js';
import {
  region, occupationLabel, stage, STAGE_LABELS, partner, activePeople, qualLabels, jobTitle, affiliation,
} from '../engine/state.js';
import { STATUS_LABEL, PEOPLE_GROUPS } from '../data/relationships.js';
import { householdIncome, economyLabel, annualIncome, taxFor, livingCost, tuitionShare, planShares, loanBalance, netWorth, loanRepayment, LOAN_MODE_LABELS } from '../engine/finance.js';
import { getActions, jobListings, actionTargets, actionOptions } from '../engine/game.js';
import { CONTRACTS, HOBBY_CATEGORIES } from '../data/contracts.js';
import { SCHOOLS, UNIV_RULES } from '../data/education.js';
import { qualCategories, heldQuals } from '../engine/quals.js';
import { hobbyList, hobbyCostPerYear } from '../engine/contracts.js';
import { PLAN_LABELS, isUniversity } from '../engine/school.js';
import { scaleCost, scaleIncome } from '../engine/state.js';
import { TIMELINE_GROUPS, TIMELINE_IMPORTANT, TIMELINE_FILTERS } from '../data/timelineTypes.js';
import { ACTIONS_DONE_TEXT } from '../data/results.js';
import { DEATH_GROUPS } from '../data/deathCauses.js';
import { autobiography, lifeSummary } from '../engine/autobio.js';
import { personalityLabel, relationLine, relationYears, metViaLabel } from '../engine/romance.js';

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const label = (list, id) => list.find((x) => x.id === id)?.label || '';
const btn = (act, text, { arg = '', cls = '', disabled = false, extra = '' } = {}) =>
  `<button type="button" class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}"${disabled ? ' disabled' : ''} ${extra}>${text}</button>`;

const level=n=>n===1?'日本と同程度':n<1?'日本より低め':'日本より高め';
const gap=(a,b)=>a===b?'同い年':Math.abs(a-b)+'歳'+(a>b?'上':'下');
const toggle = (act, text, on, arg) =>
  btn(act, `${on ? '✓ ' : ''}${text}`, { arg, cls: on ? 'selected' : '', extra: `aria-pressed="${on}"` });

function controls(s, ctx) {
  const d = s.routine;
  const today = ctx.notice || (d ? `${d.age}歳　${d.message}` : '日常は自動で進みます。大切な選択の前に一時停止します。');
  const dur = 5 / (ctx.speed || 1);
  const elapsed = Math.min(dur, Math.max(0, (Date.now() - (ctx.tickAt || Date.now())) / 1000));
  let status = '';
  if (ctx.ticking) status = `<div class="tick" role="status"><span class="small">自動進行中（${ctx.speed}倍）：まもなく次の年へ</span><span class="tick-bar" aria-hidden="true"><span style="animation-duration:${dur}s;animation-delay:-${elapsed.toFixed(2)}s"></span></span></div>`;
  else if (ctx.running && ctx.tab !== 'actions') status = '<div class="small tick">自動進行は「行動」タブに戻ると再開します。</div>';
  else if (ctx.running && s.phase === 'actions') status = '<div class="small tick">自動進行：画面の選択・結果を確認すると再開します。</div>';
  return `<section class="flow" aria-label="自動進行">
  <div class="flow-row" role="group" aria-label="再生と速度">${btn('play', ctx.running ? 'Ⅱ 一時停止' : '▶ 再生', { cls: 'primary', extra: `aria-pressed="${!!ctx.running}"` })}
  ${[1, 2, 5].map((n) => toggle('speed', `${n}倍`, ctx.speed === n, n)).join('')}</div>
  ${s.player.age < 4 ? '<div class="small">すくすく成長中。4歳から生活方針を選べます。</div>'
    : `<div class="flow-row plans" role="group" aria-label="生活方針">${Object.entries(policies).map(([id, name]) => toggle('policy', name, s.policy === id, id)).join('')}</div>`}
  ${status}
  <div class="today" aria-live="polite">${esc(today)}</div>
  </section>`;
}
function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function statBar(lbl, v) {
  return `<div class="stat"><span class="stat-l">${lbl}</span><span class="bar" role="img" aria-label="${lbl} ${v}"><span style="width:${v}%"></span></span><span class="stat-v">${v}</span></div>`;
}

const EFFECT_LABELS = { ...STAT_LABELS };
/** 期待効果（マスタの効果の範囲）を文にする */
export function effectsText(effects) {
  if (!effects) return [];
  const out = [];
  for (const [k, v] of Object.entries(effects)) {
    if (!EFFECT_LABELS[k] || !Array.isArray(v)) continue;
    const [a, b] = v;
    if (a === 0 && b === 0) continue;
    out.push(`${EFFECT_LABELS[k]} ${a === b ? signed(a) : `${signed(a)}〜${signed(b)}`}`);
  }
  if (effects.qualBonus) out.push(`資格試験の合格確率 ＋${effects.qualBonus}％（今年と来年）`);
  return out;
}

/** 支払いの前に見せる金額（費用・現在の貯金・実行後の貯金・期待効果） */
function moneyBlock(s, cost, effects, extra = '') {
  const now = s.player.savings;
  const short = now < cost;
  const eff = effectsText(effects);
  return `<div class="card money"><table class="ledger small">
    <tr><th>費用${extra ? `<br><span class="muted">${esc(extra)}</span>` : ''}</th><td>${yen(cost)}</td></tr>
    <tr><th>現在の貯金</th><td>${yen(now)}</td></tr>
    <tr class="sum"><th>実行後の貯金</th><td>${yen(now - cost)}</td></tr>
  </table>${eff.length ? `<p class="small">期待効果：${esc(eff.join('、'))}</p>` : ''}${short ? `<p class="act-x">貯金が足りないため実行できません（あと${yen(cost - now)}必要）</p>` : ''}</div>`;
}

function pctBlock(pct, factors) {
  if (pct === null || pct === undefined) return '<span class="tag">抽選なし</span>';
  const f = (factors || []).map((x) => `${esc(x.label)} ${signed(x.value)}`).join('／');
  return `<span class="pct">成功確率 <strong>${pct}％</strong></span>${f ? `<span class="factors">${f}</span>` : ''}`;
}

// ───────────────────────── タイトル

export function titleView(ctx) {
  const s = ctx.current;
  let cont = '';
  if (s) {
    const ended = s.phase === 'ended';
    cont = `<div class="card">
      <div class="muted">${ended ? '終わった人生' : '続きがあります'}</div>
      <div class="big">${esc(s.player.name)}　${ended ? `享年${s.death.age}` : `${s.player.age}歳`}</div>
      <div class="muted">${esc(s.birthplace||s.country.nameJa)}・最終保存 ${esc(fmtDate(ctx.savedAt))}</div>
    </div>`;
  } else if (ctx.loadError) {
    cont = `<div class="card warn" role="alert"><strong>保存データを読み込めません</strong><p>${esc(ctx.loadError)}</p><p>端末内のデータは消さずに残しています。</p>${ctx.loadRaw ? btn('export-raw', '元データを書き出す', { cls: 'small' }) : ''}</div>`;
  }
  return `<section class="screen title">
    <div class="small muted">v1.1　・　自動進行</div><h1 class="logo">人生、<br>何周目？</h1>
    <p class="lead">生まれる場所は選べない。<br>そこからの道は、あなたが選ぶ。</p>
    ${cont}
    <div class="stack">
      ${btn('new-life', 'はじめる', { cls: 'primary' })}
      ${s ? btn('continue', s.phase === 'ended' ? '振り返りを見る' : '続きから') : ''}
      ${btn('export', 'バックアップ（書き出し）', { disabled: !s })}
      ${btn('import', '復元（読み込み）')}
      ${btn('settings', '設定・データについて', { cls: 'ghost' })}
    </div>
    <input type="file" id="import-file" accept=".json,application/json" hidden>
  </section>`;
}

// ───────────────────────── 出生

function personRow(f) {
  return `<li><strong>${esc(f.label)}</strong>　${esc(f.name)}（${f.age}歳）<br><span class="muted">${esc(f.jobTitle)}${f.income ? `・年収${yen(f.income)}` : f.relation === 'sibling' ? '' : '・収入なし'}</span></li>`;
}

export function birthView(d) {
  const p = d.player;
  const parents = d.family.filter((f) => f.relation !== 'sibling');
  const sibs = d.family.filter((f) => f.relation === 'sibling');
  return `<section class="screen">
    <div class="screen-bar">${btn('to-title', '← 戻る', { cls: 'small back' })}</div>
    <h2>あなたが生まれる場所</h2>
    <div class="card">
      <div class="big">${esc(d.birthplace||d.country.nameJa)}</div>
      <div class="muted">${esc(region(d).label)}・所得は${level(d.country.coef.income)}、物価は${level(d.country.coef.cost)}（国別の目安）</div>
    </div>
    <h3>家族</h3>
    <div class="card"><ul class="plain">${parents.map(personRow).join('')}</ul>
      <p>世帯年収 <strong>${yen(householdIncome(d))}</strong>（父母の収入の合計）・家計は<strong>${esc(economyLabel(d))}</strong></p>
      <p>家庭の関わり方：${esc(label(INVOLVEMENT, d.involvement))}</p>
      <p>きょうだい：${sibs.length ? sibs.map((s) => `${esc(s.label)}（${gap(s.age,0)}）`).join('、') : 'なし'}</p>
    </div>
    <h3>あなた</h3>
    <div class="card">
      <div class="big">${esc(p.name)}</div>
      <div class="muted">${esc(label(GENDERS, p.gender))}・${esc(label(PERSONALITIES, p.personality))}</div>
      ${Object.entries(STAT_LABELS).map(([k, l]) => (k==='health'?'<div class="well"></div>':'')+statBar(l, p.stats[k])).join('')}
      <p class="muted small">能力は生まれによって固定されず、これからの行動で変わる。</p>
    </div>
    <div class="stack">
      ${btn('confirm-birth', 'この人生を始める', { cls: 'primary' })}
      ${btn('reroll', '引き直す')}
      ${btn('to-title', 'タイトルへ戻る', { cls: 'ghost' })}
    </div>
  </section>`;
}

// ───────────────────────── 生活画面

export function lifeView(s, tab, ctx) {
  const p = s.player;
  const tabs = [
    ['actions', '行動'], ['people', '人物'], ['money', '家計'], ['timeline', '年表'],
  ];
  let body = '';
  if (tab === 'people') body = peopleTab(s);
  else if (tab === 'money') body = moneyTab(s);
  else if (tab === 'timeline') body = timelineTab(s, ctx);
  else body = actionsTab(s, ctx);
  const left = s.year.actionsLeft;
  return `<section class="screen life">
    <header class="hud">
      <div class="hud-top"><span class="age">${p.age}<small>歳</small></span>
        <div><div class="name">${esc(p.name)}</div><div class="muted small">${esc(s.birthplace||s.country.nameJa)}・${esc(region(s).label)}</div></div>
        ${btn('menu', 'メニュー', { cls: 'small ghost' })}
      </div>
      ${hudProfile(s)}
      ${Object.entries(STAT_LABELS).map(([k, l]) => (k==='health'?'<div class="well"></div>':'')+statBar(l, p.stats[k])).join('')}
      <div class="actions-left">任意の行動　残り <strong>${left}</strong> / ${s.year.actionsMax} 回 <span class="muted small">（${esc(stage(s) === 'unemployed' ? affiliation(s).status : STAGE_LABELS[stage(s)])}）</span></div>
    </header>
    ${ctx.saveError ? `<div class="card warn" role="alert"><strong>保存に失敗しました</strong><p class="small">${esc(ctx.saveError)}</p><div class="row">${btn('retry-save', '再試行', { cls: 'small' })}${btn('export', '書き出す', { cls: 'small' })}</div></div>` : ''}
    ${controls(s,ctx)}
    <nav class="tabs"  role="tablist">${tabs.map(([id, l]) => `<button type="button" role="tab" aria-selected="${tab === id}" class="tab${tab === id ? ' on' : ''}" data-act="tab" data-arg="${id}">${l}</button>`).join('')}</nav>
    <div class="tab-body">${body}</div>
    <div class="next-bar">${btn('next-year', left > 0 ? `次の年へ（行動を${left}回残す）` : '次の年へ', { cls: 'primary wide' })}</div>
  </section>`;
}

/** 所属（学校）と仕事・アルバイトを分けて表示する。在学中は「無職」にしない */
function hudProfile(s) {
  const p = s.player;
  const a = affiliation(s);
  const rows = [];
  if (a.school) rows.push(['所属', a.school]);
  if (a.major) rows.push([isUniversity(p.school?.id) ? '学部' : '学科', a.major]);
  if (a.work) rows.push([a.school ? 'アルバイト' : '仕事', `${a.work}${p.job ? `（${employment(p.job)}）` : ''}`]);
  if (!a.school && !a.work) rows.push(['所属', a.status]);
  if (p.job) rows.push(['年収', p.job.leave ? '休職中（無給）' : yen(p.job.salary)]);
  rows.push(['貯金', `<strong>${yen(p.savings)}</strong>`]);
  const rel = relationLine(s);
  if (rel) rows.push(['恋愛', esc(rel)]);
  const hb = hobbyList(s);
  if (hb.length) rows.push(['趣味', hb.map((h) => `${h.label}（${h.years}年目）`).join('・')]);
  if (p.quals.length) rows.push(['資格', heldQuals(s).filter((q) => !q.below).map((q) => (q.score ? `${q.label} ${q.score}` : q.label)).join('・')]);
  return `<dl class="hud-prof">${rows.map(([k, v], i) => `<div><dt>${k}</dt><dd>${k === '貯金' || k === '恋愛' ? v : esc(v)}</dd></div>`).join('')}</dl>${p.ill ? '<p class="small">⚠ 病気療養中</p>' : ''}`;
}

/** 家族・関係者の出来事か（年表の種類で分類。旧版のデータもそのまま分類できる） */
export const timelineGroup = (t) => TIMELINE_GROUPS[t.type] || 'self';
const tlClass = (t) => {
  const g = timelineGroup(t);
  return [g === 'family' ? 'tl-family' : g === 'daily' ? 'tl-daily' : '', TIMELINE_IMPORTANT.includes(t.type) ? 'tl-important' : ''].filter(Boolean).join(' ');
};

/** 生活画面の「最近の出来事」（去年と今年。日常の行動は除く） */
function recentFeed(s) {
  const age = s.player.age;
  const items = s.timeline.filter((t) => t.age >= age - 1 && timelineGroup(t) !== 'daily').slice(-6);
  if (!items.length) return '';
  return `<section class="card feed" aria-label="最近の出来事"><h4>最近の出来事</h4>${timelineList(items)}</section>`;
}

function doneCard(s, ctx) {
  if (ctx.doneHiddenAge === s.player.age) return `<p class="small muted done-mini">${ACTIONS_DONE_TEXT}。${btn('show-done', '案内を表示', { cls: 'small ghost' })}</p>`;
  return `<section class="card done" role="status"><strong>${ACTIONS_DONE_TEXT}</strong>
    <p class="small">次の年に進むと、行動回数が回復します。</p>
    <div class="stack tight">${ctx.running ? '<p class="small">自動進行中：まもなく次の年へ進みます。</p>' : btn('play', '▶ 自動進行を再開', { cls: 'primary' })}
    ${btn('next-year', '次の年へ')}${btn('done-back', '← 生活画面に戻る', { cls: 'ghost' })}</div></section>`;
}

function actionsTab(s, ctx = {}) {
  const acts = getActions(s);
  const p=s.player;
  const statuses=p.age>=18&&!p.school&&!p.job&&!p.retired&&!p.flags?.ronin?['無職','求職中','定職なし',...(partner(s)?.status==='married'?['専業主婦・主夫']:[]),...(p.savings>0?['資産生活者']:[])]:[];
  const feed = recentFeed(s);
  if (!acts.length) {
    const msg = p.age < 3 ? '0〜2歳は自動で過ごします。「次の年へ」か自動進行で進みます。' : '今できる行動はない。「次の年へ」で進む。';
    return `${feed}<p class="muted">${msg}</p>`;
  }
  const kidHead = acts.some((a) => a.kind === 'kid') ? `<h3 class="kid-head">【${p.age}歳のあなた】今年は何をして過ごす？</h3>` : '';
  const done = s.phase === 'actions' && !s.pending && s.year.actionsLeft <= 0;
  const item = (a) => {
      const meta = [];
      if (a.cost) meta.push(`費用 ${yen(a.cost)}`);
      if (a.options && a.kind === 'qual') meta.push('分類ごとに資格を選ぶ');
      else if (a.options) meta.push(a.kind === 'contract' ? `年${yen(a.minCost)}〜（毎年自動で続く）` : `費用 ${yen(a.minCost)}〜`);
      if (a.pct !== undefined) meta.push(`成功確率 ${a.pct}％`);
      if (a.kind === 'jobSearch') meta.push('見るだけなら回数を使わない');
      return `<li><button type="button" class="act" data-act="action" data-arg="${a.id}"${a.enabled ? '' : ' disabled aria-disabled="true"'}>
        <span class="act-l">${esc(a.label)}</span>
        <span class="act-d">${esc(a.desc || '')}${a.note ? `・${esc(a.note)}` : ''}</span>
        ${meta.length ? `<span class="act-m">${meta.join('・')}</span>` : ''}
        ${a.enabled ? '' : `<span class="act-x">選べない：${esc(a.reason)}</span>`}
      </button></li>`;
  };
  const ul = (xs) => `<ul class="acts">${xs.map(item).join('')}</ul>`;
  const status = statuses.length?`<details class="card"><summary>生活状況を変更</summary><p class="small">プロフィールの表示だけを変更します。</p>${statuses.map(x=>btn('status',x,{arg:x,cls:'small'})).join(' ')}</details>`:'';
  if (done) {
    // 求人を見るだけなら回数を使わないので、外に出しておく
    const open = acts.filter((a) => a.enabled);
    return `${doneCard(s, ctx)}${feed}${status}${open.length ? ul(open) : ''}<details class="card"><summary>行動の一覧（今年はもう選べません）</summary>${ul(acts.filter((a) => !a.enabled))}</details>`;
  }
  return `${feed}${status}${kidHead}${ul(acts)}`;
}

function wishLabel(v) {
  return v >= 67 ? '強い' : v >= 34 ? 'ふつう' : '弱い';
}

const nameBtn = (x, extra = '') => `<button type="button" class="link-row" data-act="person" data-arg="${esc(x.id)}"><strong>${esc(x.name)}</strong>　<span class="tag">${esc(STATUS_LABEL[x.status] || '')}</span>${extra}<span class="chev" aria-hidden="true">›</span></button>`;

function personCard(x) {
  return `<li class="card person">
    ${nameBtn(x, x.crush ? '　<span class="tag">気になる</span>' : '')}
    <div class="muted small">${x.age}歳・${esc(x.jobTitle)}・${x.income ? `年収${yen(x.income)}` : '収入なし'}・${esc(personalityLabel(x.personality))}・結婚願望${wishLabel(x.marriageWish)}</div>
    ${statBar('相手の好意', x.affection)}${statBar('相手の信頼', x.trust)}${statBar('自分の好意', x.feeling)}
  </li>`;
}

/** 人物の分類（data/relationships.js の PEOPLE_GROUPS）。家族は別枠 */
export function peopleGroups(s) {
  const pt = partner(s);
  const act = activePeople(s).filter((x) => x !== pt);
  const out = {
    partner: pt ? [pt] : [],
    crush: act.filter((x) => x.crush),
    close: act.filter((x) => !x.crush && x.status === 'close'),
    friend: act.filter((x) => !x.crush && x.status === 'friend'),
    acquaintance: act.filter((x) => !x.crush && x.status === 'acquaintance'),
    past: s.people.filter((x) => ['ex', 'exfiance', 'divorced', 'widowed'].includes(x.status)),
  };
  return out;
}

function peopleTab(s) {
  const fam = s.family.map((f) => `<li>${esc(f.label)}　${esc(f.name)}　${f.alive ? `${f.relation==='sibling'?gap(f.age,s.player.age):f.age+'歳'}・${esc(f.jobTitle)}${f.income ? `・年収${yen(f.income)}` : ''}` : `<span class="muted">${f.deathAge}歳で死去</span>`}</li>`).join('');
  const g = peopleGroups(s);
  const rel = relationLine(s);
  const sections = PEOPLE_GROUPS.map((d) => {
    const xs = g[d.id];
    if (!xs.length) return '';
    if (d.collapsed) return `<details class="card"><summary>${d.label}（${xs.length}人）</summary><ul class="plain">${xs.map((x) => `<li>${nameBtn(x, `<span class="small muted">（${x.endAge ?? '?'}歳まで）</span>`)}</li>`).join('')}</ul></details>`;
    return `<h3>${d.label}</h3><ul class="plain">${xs.map(personCard).join('')}</ul>`;
  }).join('');
  const none = Object.values(g).every((xs) => !xs.length);
  return `<h3>家族</h3><div class="card"><ul class="plain">${fam}</ul>${s.player.age < 30 ? `<p class="small">世帯年収 ${yen(householdIncome(s))}・家計は${esc(economyLabel(s))}</p>` : ''}</div>
    ${rel ? `<p class="rel-line">恋愛：<strong>${esc(rel)}</strong></p>` : ''}
    ${sections}
    ${none ? '<p class="muted">まだ家族以外の知り合いはいない。学校・職場・アルバイトなどで自然に出会うほか、「出会いを探す」でも知り合える。</p>' : ''}
    <p class="small muted">名前を押すと、出会った場所や付き合いの長さを確認できます。</p>`;
}

/** 人物の詳細。記録のない項目（旧版のデータ）は「記録なし」と表示し、推測で埋めない */
function personSheet(s, id) {
  const x = s.people.find((q) => q.id === id);
  if (!x) return '<p>この人物は見つかりません。</p>';
  const p = s.player;
  const y = relationYears(s, x);
  const none = '<span class="muted">記録なし</span>';
  const v = (val, fmt = (a) => esc(a)) => (val === undefined || val === null ? none : fmt(val));
  const rows = [
    ['年齢', x.alive === false ? `${x.age}歳（死去）` : `${x.age}歳`],
    ['年齢差', esc(gap(x.age, p.age))],
    ['職業', esc(x.jobTitle || '')],
    ['年収', x.income ? yen(x.income) : '収入なし'],
    ['性格', esc(personalityLabel(x.personality))],
    ['関係', esc(STATUS_LABEL[x.status] || '')],
    ['出会った場所・きっかけ', v(metViaLabel(x))],
    ['出会った年齢', v(x.metAge, (a) => `${a}歳`)],
    ['知り合ってからの年数', v(y.known, (a) => `${a}年`)],
  ];
  if (x.sinceAge !== undefined && x.sinceAge !== null) {
    rows.push(['交際を始めた年齢', `${x.sinceAge}歳`], ['交際期間', `${y.dating}年`]);
  }
  if (x.engagedAge !== undefined && x.engagedAge !== null) rows.push(['婚約した年齢', `${x.engagedAge}歳`]);
  if (x.marriedAge !== undefined && x.marriedAge !== null) rows.push(['結婚した年齢', `${x.marriedAge}歳`], ['結婚期間', `${y.married}年`]);
  if (x.endAge !== undefined && x.endAge !== null) rows.push(['関係が終わった年齢', `${x.endAge}歳`]);
  const hist = s.timeline.filter((t) => t.personId === x.id);
  return `<h3>${esc(x.name)}</h3>
    <table class="ledger small">${rows.map(([k, val]) => `<tr><th>${k}</th><td>${val}</td></tr>`).join('')}</table>
    ${statBar('相手の好意', x.affection)}${statBar('相手の信頼', x.trust)}
    ${hist.length ? `<h4>これまでの出来事</h4>${timelineList(hist)}` : ''}
    ${btn('close-sheet', '閉じる', { cls: 'wide' })}`;
}

/** 入学・卒業などの節目の通知。確認するまで自動進行を止める */
function noticeSheet(s) {
  const n = s.notices?.[0];
  if (!n) return btn('close-sheet', '閉じる', { cls: 'primary wide' });
  return `<div class="card milestone" role="status"><p class="v-title">【${esc(n.title)}】</p>
    <ul class="plain ms-lines">${(n.lines || []).map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
    ${btn('ack-notice', esc(n.button || '確認した'), { arg: n.id, cls: 'primary wide' })}`;
}

function moneyTab(s) {
  const p = s.player;
  const inc = annualIncome(s);
  const tax = inc.support ? 0 : taxFor(inc.amount);
  const living = livingCost(s);
  const sc = p.school;
  const scFee = sc ? scaleCost(s, SCHOOLS[sc.id]?.tuition || 0) : 0;
  const shares = sc?.plan ? planShares(s, scFee, sc.plan) : null;
  const tuition = shares ? shares.own - shares.loan : tuitionShare(s);
  const extras = s.year.ledger.extras;
  const extraSum = extras.reduce((a, e) => a + e.amount, 0);
  const rp = !sc ? loanRepayment(s) : { mode: null, amount: 0, note: '' };
  const repay = rp.amount;
  const projected = s.year.ledger.start + inc.amount - tax - living.amount + extraSum - tuition - repay;
  const hist = s.ledgerHistory.slice(-10).reverse();
  const contracts = p.contracts || [];
  const spend = [
    ...s.ledgerHistory.flatMap((h) => h.extras.map((e) => ({ ...e, age: e.age ?? h.age }))),
    ...extras.map((e) => ({ ...e, age: e.age ?? p.age })),
  ].filter((e) => e.amount < 0).slice(-30).reverse();
  const TYPE = { once: '1回', contract: '趣味', travel: '旅行', school: '学費', loan_repay: '奨学金の返還', loan_reduced: '奨学金の返還（減額）', loan_prepay: '奨学金の繰上返済', loan_in: '奨学金の借入' };
  const hobbyCost = hobbyCostPerYear(s);
  const contractHtml = `<h3>趣味・習い事（年間）</h3>${contracts.length ? `<p class="small">1年間の趣味の費用：<strong>${yen(hobbyCost)}</strong>（年の初めに自動で支払う）</p><ul class="plain">${contracts.map((c) => {
    const d = CONTRACTS[c.id];
    return `<li class="card contract"><div><strong>${esc(d?.label || c.id)}</strong>　<span class="tag">${p.age - c.startAge + 1}年目</span>　年${yen(d?.fee ? scaleCost(s, d.fee) : 0)}</div>
      <div class="small muted">${c.startAge}歳から・年の初めに自動で続く（貯金が足りないときは、やめてお知らせする）</div>
      ${btn('cancel-contract', 'やめる', { arg: c.id, cls: 'small' })}</li>`;
  }).join('')}</ul>` : '<p class="muted small">続けている趣味はない。「新しい趣味を始める」から始められる。</p>'}`;
  const loan = loanBalance(s);
  const schoolHtml = sc?.plan || loan || p.loan?.borrowed || p.parentPaid ? `<h3>学費・奨学金</h3><div class="card"><table class="ledger small">
    ${sc?.plan ? `<tr><th>今年の学費（${esc(SCHOOLS[sc.id].label)}）<br><span class="small muted">${esc(PLAN_LABELS[sc.plan.id])}</span></th><td>${yen(scFee)}</td></tr>
    <tr><th>親の負担<br><span class="small muted">本人の貯金からは引かない</span></th><td>${yen(shares.parent)}</td></tr>
    <tr><th>本人の負担</th><td>${yen(shares.own)}${shares.loan ? `<br><span class="small muted">うち奨学金で借りる ${yen(shares.loan)}</span>` : ''}</td></tr>` : ''}
    ${p.parentPaid ? `<tr><th>親が払った学費の合計</th><td>${yen(p.parentPaid)}</td></tr>` : ''}
    <tr><th>奨学金（貸与）の残高</th><td>${yen(loan)}</td></tr>
    ${p.loan?.repay ? `<tr><th>毎年の返還額（通常返済）</th><td>${yen(p.loan.repay)}</td></tr>` : ''}
    ${p.loan?.borrowed ? `<tr><th>借りた額／返した額</th><td>${yen(p.loan.borrowed)}／${yen(p.loan.repaid || 0)}${p.loan.prepaid ? `<br><span class="small muted">うち繰上返済 ${yen(p.loan.prepaid)}</span>` : ''}</td></tr>` : ''}
    ${!sc && loan ? `<tr><th>今年の返還の見込み</th><td>${esc(LOAN_MODE_LABELS[rp.mode] || '')}　${yen(rp.amount)}${rp.note ? `<br><span class="small muted">${esc(rp.note)}</span>` : ''}</td></tr>` : ''}
    ${p.loan?.borrowed ? `<tr><th>返還の猶予（累計）</th><td>${p.loan.deferYears || 0}年／${UNIV_RULES.maxDeferYears}年${p.loan.reducedYears ? `<br><span class="small muted">減額返済 ${p.loan.reducedYears}年</span>` : ''}</td></tr>` : ''}
    ${p.loan?.borrowed && !loan ? `<tr><th>状態</th><td>完済${p.loan.doneAge ? `（${p.loan.doneAge}歳）` : ''}</td></tr>` : ''}
    <tr class="sum"><th>純資産（貯金−奨学金の残高）</th><td>${yen(netWorth(s))}</td></tr>
  </table><p class="small muted">奨学金は卒業（在学の終了）の翌年から毎年返す（ゲーム独自の簡略化した制度）。年収${yen(scaleIncome(s, UNIV_RULES.reducedIncome))}未満の年は減額返済（半額）、${yen(scaleIncome(s, UNIV_RULES.deferIncome))}未満の年は返還を猶予する（累計${UNIV_RULES.maxDeferYears}年まで。使い切ったあとは減額返済）。行動「奨学金を繰上返済する」で前倒しで返せる。借りたお金は収入ではなく、借入と返還を分けて記録する。</p></div>` : '';
  const spendHtml = `<h3>支出の履歴</h3>${spend.length ? `<div class="scroll-x"><table class="hist"><tr><th>年齢</th><th>内容</th><th>種類</th><th>金額</th></tr>${spend.map((e) => `<tr><td>${e.age ?? ''}</td><td class="l">${esc(e.label)}</td><td class="l">${TYPE[e.type] || '1回'}</td><td>${e.amount}</td></tr>`).join('')}</table></div><p class="small muted">単位：万円・直近30件</p>` : '<p class="muted small">まだ支出はない。</p>'}`;
  return `<h3>今年の見込み（${p.age}歳）</h3>
  <div class="card"><table class="ledger">
    <tr><th>年初貯金</th><td>${yen(s.year.ledger.start)}</td></tr>
    <tr><th>年間収入<br><span class="small muted">${esc(inc.label)}</span></th><td>＋${yen(inc.amount)}</td></tr>
    <tr><th>簡易税額</th><td>−${yen(tax)}</td></tr>
    <tr><th>生活費（本人負担）<br><span class="small muted">${esc(living.note)}</span></th><td>−${yen(living.amount)}</td></tr>
    ${extras.map((e) => `<tr><th>臨時：${esc(e.label)} <span class="small muted">支払い済み</span></th><td>${e.amount >= 0 ? '＋' : '−'}${yen(Math.abs(e.amount))}</td></tr>`).join('')}
    ${tuition ? `<tr><th>臨時：学費（本人負担${shares?.loan ? '・奨学金を除く' : ''}）<span class="small muted">年末に計上</span></th><td>−${yen(tuition)}</td></tr>` : ''}
    ${!sc && p.loan?.balance ? `<tr><th>臨時：奨学金の返還 <span class="small muted">年末に計上${rp.mode === 'defer' ? '（今年は収入が少ないため猶予の見込み）' : rp.mode && rp.mode !== 'normal' ? `（${esc(LOAN_MODE_LABELS[rp.mode])}の見込み）` : ''}</span></th><td>−${yen(repay)}</td></tr>` : ''}
    <tr class="sum"><th>年末貯金（見込み）</th><td>${yen(projected)}</td></tr>
  </table>
  <p class="small muted">年末貯金 ＝ 年初貯金 ＋ 年間収入 − 税 − 生活費 ＋ 臨時収支。行動で支払った分は支払い時に貯金から引かれ、年末に重ねて引かれることはない。年収はその年の最終的な職業で計算する。</p></div>
  ${schoolHtml}${contractHtml}${spendHtml}
  <h3>年ごとの収支</h3>
  ${hist.length ? `<div class="scroll-x"><table class="hist"><tr><th>年齢</th><th>収入</th><th>税</th><th>生活費</th><th>臨時</th><th>年末</th></tr>${hist.map((h) => `<tr><td>${h.age}</td><td>${h.income}</td><td>${h.tax}</td><td>${h.living}</td><td>${h.extras.reduce((a, e) => a + e.amount, 0)}</td><td>${h.end}</td></tr>`).join('')}</table></div><p class="small muted">単位：万円</p>` : '<p class="muted">まだ記録がない。</p>'}`;
}

/** 年表の絞り込み（data/timelineTypes.js の TIMELINE_FILTERS）。既定の「すべて」は日常の行動を含まない */
export function filterTimeline(tl, filterId = 'all') {
  const f = TIMELINE_FILTERS.find((x) => x.id === filterId) || TIMELINE_FILTERS[0];
  return tl.filter((t) => f.groups.includes(timelineGroup(t)));
}

function timelineTab(s, ctx) {
  const cur = ctx.tlFilter || 'all';
  const count = (f) => filterTimeline(s.timeline, f.id).length;
  const list = filterTimeline(s.timeline, cur);
  return `<div class="chips" role="group" aria-label="年表の絞り込み">${TIMELINE_FILTERS.map((f) => toggle('tl-filter', `${f.label}（${count(f)}）`, cur === f.id, f.id)).join('')}</div>
    <p class="small muted">家族・関係者の出来事は灰色、大切な出来事は太字で表示します。</p>
    ${list.length ? timelineList(list) : '<p class="muted">該当する出来事はまだない。</p>'}`;
}

export function timelineList(tl) {
  return `<ol class="timeline">${tl.map((t) => `<li class="${tlClass(t)}"><span class="tl-age">${t.age}歳</span><span>${timelineGroup(t) === 'family' ? '<span class="tl-who">家族</span>' : ''}${esc(t.text)}</span></li>`).join('')}</ol>`;
}

// ───────────────────────── シート（選択・結果）

export function sheetView(sheet, s, ctx) {
  if (!sheet) return '';
  let inner = '';
  switch (sheet.type) {
    case 'result': inner = resultSheet(s.lastResult, s, ctx); break;
    case 'pending': inner = s.pending?.type === 'univ_exam' ? univSheet(s.pending, ctx) : pendingSheet(s.pending, ctx.expanded); break;
    case 'options': inner = optionsSheet(s, sheet.actionId, sheet); break;
    case 'quals': inner = qualsSheet(s, sheet); break;
    case 'summary': inner = summarySheet(s, ctx); break;
    case 'jobs': inner = jobsSheet(s); break;
    case 'targets': inner = targetsSheet(s, sheet.actionId); break;
    case 'confirm-action': inner = confirmActionSheet(s, sheet.actionId); break;
    case 'dialog': inner = dialogSheet(sheet); break;
    case 'menu': inner = menuSheet(); break;
    case 'notice': inner = noticeSheet(s); break;
    case 'person': inner = personSheet(s, sheet.id); break;
    default: inner = '';
  }
  return `<div class="sheet-backdrop"><div class="sheet" role="dialog" aria-modal="true">${sheetBar(sheet, s)}${inner}</div></div>`;
}

/** シート上部の「× 閉じる」。必須の選択・結果の確認・人生の終わりには出さない（スクロールしなくても押せる位置に固定） */
function sheetBar(sheet, s) {
  if (sheet.type === 'pending') return '<div class="sheet-bar"><span class="small muted">必須の選択</span></div>';
  if (sheet.type === 'result' || sheet.type === 'notice') return '';
  if (sheet.type === 'summary' && s.phase === 'ended') return '';
  return `<div class="sheet-bar">${btn('close-sheet', '× 閉じる', { cls: 'small close' })}</div>`;
}

function changesBlock(r) {
  const ch = r.changed?.length ? `<h4>変わったこと</h4><ul class="changes">${r.changed.map((c) => `<li><strong>${esc(c.label)}</strong>　${esc(c.text)}${c.delta !== undefined ? `（${signed(c.delta)}）` : ''}</li>`).join('')}</ul>` : '<p class="muted">数値の変化はなかった。</p>';
  const kept = r.kept?.length ? `<h4>そのままのこと</h4><ul class="kept">${r.kept.map((c) => `<li>${esc(c.label)}：${esc(c.text)}</li>`).join('')}</ul>` : '';
  return ch + kept;
}

function resultSheet(r, s, ctx = {}) {
  if (!r) return `<p>結果はありません。</p>${btn('ack-result', '閉じる', { cls: 'primary wide' })}`;
  const judged = r.success === true || r.success === false;
  const badge = r.success === true ? '<span class="badge ok">✓ 成功</span>' : r.success === false ? '<span class="badge ng">✕ 失敗</span>' : '';
  const head = judged
    ? `<div class="card verdict ${r.success ? 'ok' : 'ng'}" role="status"><p class="v-title">【${esc(r.title)}】</p><p class="v-main">${esc(r.headline || '')}</p>
       <p>${esc(r.pctLabel || '成功確率')}：<strong>${r.pct}％</strong></p>
       <p class="small muted">抽選の出目 ${r.roll}（0〜99、${r.pct}未満で${r.success ? '成功' : '成功。今回は届かなかった'}）。抽選は1回だけで、やり直しはありません。</p></div>`
    : '';
  const trip = r.travel ? `<div class="card"><table class="ledger small"><tr><th>行き先</th><td>${esc(r.travel.destination)}</td></tr><tr><th>費用</th><td>${yen(r.travel.cost)}</td></tr></table><p>${esc(r.travel.episode)}</p></div>` : '';
  const pd = s.pending;
  let next = '';
  if (pd) next = `<h4>次に取れる行動</h4><p class="small">${esc(pd.title)}：</p><ul class="changes">${pd.options.filter((o) => !o.disabled).map((o) => `<li>${esc(o.label)}${o.pct !== null && o.pct !== undefined ? `（${o.pct}％）` : ''}</li>`).join('')}</ul>`;
  else if (r.hints?.length) next = `<h4>次に取れる行動</h4><ul class="changes">${r.hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`;
  const done = !pd && s.phase === 'actions' && s.year.actionsLeft <= 0 && r.age === s.player.age;
  let buttons;
  if (done) {
    buttons = `<div class="card done"><strong>${ACTIONS_DONE_TEXT}</strong></div><div class="stack tight">
      ${btn('ack-result', '▶ 自動進行を再開', { arg: 'play', cls: 'primary' })}${btn('ack-result', '次の年へ', { arg: 'next' })}${btn('ack-result', '← 生活画面に戻る', { arg: 'back', cls: 'ghost' })}</div>`;
  } else {
    const label = r.enroll && !pd ? r.enroll.button : pd ? '確認して、次の選択へ' : ctx.running && s.phase === 'actions' ? '確認して自動進行を続ける' : '確認した';
    buttons = btn('ack-result', label, { cls: 'primary wide' });
  }
  return `<h3>${judged ? '' : esc(r.title)} ${judged ? '' : badge}</h3>
    ${head}
    ${r.text ? `<p>${esc(r.text)}</p>` : ''}
    ${trip}
    ${r.enroll ? `<div class="card milestone"><p class="v-title">【${esc(r.enroll.title)}】</p><ul class="plain ms-lines">${r.enroll.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>` : ''}
    ${(r.notes || []).map((n) => `<p>${esc(n)}</p>`).join('')}
    ${changesBlock(r)}
    ${next}
    ${buttons}`;
}

/** 分類の切り替え（画面には分類を1つずつ出す） */
function catChips(cats, current, act) {
  return `<div class="chips" role="tablist">${cats.map((c) => `<button type="button" role="tab" class="btn${c.id === current ? ' selected' : ''}" aria-selected="${c.id === current}" data-act="${act}" data-arg="${esc(c.id)}">${esc(c.label)}</button>`).join('')}</div>`;
}

/** 選択肢のある行動（趣味・旅行）。金額・実行後の貯金・期待効果を見てから選ぶ */
function optionsSheet(s, actionId, sheet = {}) {
  const a = getActions(s).find((x) => x.id === actionId);
  if (!a) return '<p>この行動は今は選べません。</p>';
  const opts = actionOptions(s, actionId);
  const travel = a.kind === 'travel';
  if (travel) {
    return `<h3>旅行に行く</h3>
    <p class="small">行き先は旅行の種類ごとに抽選で決まる。行動回数を1回使う。</p>
    <ul class="opts">${opts.map((o) => `<li class="opt-card">
      <div class="act-l">${esc(o.label)}（${yen(o.cost)}）</div>
      ${o.desc ? `<div class="act-d">${esc(o.desc)}</div>` : ''}
      ${moneyBlock(s, o.cost, o.effects)}
      ${o.disabled && o.reason && !o.reason.startsWith('貯金') ? `<span class="act-x">選べない：${esc(o.reason)}</span>` : ''}
      ${btn('do-option', `${esc(o.label)}に行く`, { arg: o.id, cls: 'primary', disabled: !!o.disabled })}
    </li>`).join('')}</ul>
    ${btn('close-sheet', '旅行をやめる', { cls: 'wide' })}`;
  }
  if (a.kind === 'loanPrepay') {
    // 奨学金の繰上返済（UAT3 022）
    return `<h3>奨学金を繰上返済する</h3>
    <p class="small">貯金から奨学金の残高を前倒しで返す。行動回数を1回使う。今の残高：<strong>${yen(loanBalance(s))}</strong></p>
    <ul class="opts">${opts.map((o) => `<li class="opt-card">
      <div class="act-l">${esc(o.label)}</div>
      ${o.desc ? `<div class="act-d">${esc(o.desc)}</div>` : ''}
      ${moneyBlock(s, o.cost, null)}
      ${btn('do-option', '返す', { arg: o.id, cls: 'primary', disabled: !!o.disabled })}
    </li>`).join('')}</ul>
    ${btn('close-sheet', 'キャンセル', { cls: 'wide' })}`;
  }
  // 新しい趣味を始める（UAT3 020）：分類ごとに表示する
  const cats = HOBBY_CATEGORIES.filter((c) => opts.some((o) => o.cat === c.id));
  const cur = sheet.cat && cats.some((c) => c.id === sheet.cat) ? sheet.cat : cats[0]?.id;
  const list = opts.filter((o) => o.cat === cur);
  return `<h3>【新しい趣味を始める】</h3>
    <p class="small">始めるときに1年分を払い、行動回数を1回使う。来年からは年の初めに自動で続き、費用を払う（行動回数は使わない）。やめるのは家計の画面からいつでもでき、行動回数は使わない。いくつでも続けられる。</p>
    ${catChips(cats, cur, 'opt-cat')}
    <ul class="opts">${list.map((o) => `<li class="opt-card">
      <div class="act-l">${esc(o.label)}　<span class="tag">年${yen(o.cost)}</span>${o.reason === '続けている' ? ' <span class="tag">続けている</span>' : ''}</div>
      ${o.desc ? `<div class="act-d">${esc(o.desc)}</div>` : ''}
      <div class="small">効果：${esc(o.effectText || 'なし')}${o.note ? `／${esc(o.note)}` : ''}</div>
      ${moneyBlock(s, o.cost, o.effects, '年間・毎年自動で続く')}
      ${btn('do-option', `${esc(o.label)}を始める`, { arg: o.id, cls: 'primary', disabled: !!o.disabled })}
    </li>`).join('')}</ul>
    <p class="small muted">ほかの趣味は、上の分類を切り替えて見られます。</p>
    ${btn('close-sheet', 'キャンセル', { cls: 'wide' })}`;
}

/** 資格に挑戦する（UAT3 019）：分類ごとに表示し、独学・スクール・受験・見送るを選ぶ */
function qualsSheet(s, sheet = {}) {
  const cats = qualCategories(s);
  const cur = sheet.cat && cats.some((c) => c.id === sheet.cat) ? sheet.cat : cats[0].id;
  const c = cats.find((x) => x.id === cur);
  const held = heldQuals(s);
  const left = s.year.actionsLeft > 0;
  const card = (v) => {
    const status = v.type === 'score'
      ? `自己ベスト：<strong>${esc(v.scoreText)}</strong>${v.last !== null ? `（前回 ${esc(v.last)}${esc(v.unit)}）` : ''}　今受けた場合の目安：${esc(v.expected)}${esc(v.unit)}（取得の目安 ${esc(v.passLine)}${esc(v.unit)}）`
      : v.held ? `<span class="tag">取得済み（${v.heldAge ?? '?'}歳）</span>` : '';
    const modes = [['self', '独学', v.selfFee], ['school', 'スクール', v.schoolFee], ['exam', v.viaCourse ? '国家試験を受ける' : '受験する', v.examFee]]
      .filter(([, , fee]) => fee !== null && fee !== undefined);
    return `<li class="opt-card">
      <div class="act-l">${esc(v.label)}　<span class="tag">${v.stars}</span></div>
      <div class="small">${status}</div>
      ${v.type !== 'score' && v.pct !== null && !v.held ? `<div class="act-m">${pctBlock(v.pct, v.factors).replace('成功確率', '合格確率')}</div>` : ''}
      <div class="small muted">受験料 ${yen(v.examFee)}${v.schoolFee !== null ? `・スクール 年${yen(v.schoolFee)}` : ''}${v.study ? `・学習の蓄積 ${v.study}` : ''}</div>
      ${v.jobs.length ? `<div class="small">関連する仕事：${esc(v.jobs.join('、'))}</div>` : ''}
      ${v.eligible ? `<div class="row">${modes.map(([m, l, fee]) => btn('do-qual', `${l}（${yen(fee)}）`, { arg: `${v.id}:${m}`, cls: m === 'exam' ? 'small primary' : 'small', disabled: !left || s.player.savings < fee })).join(' ')}</div>`
        : `<span class="act-x">${esc(v.reasons.join('、'))}</span>`}
    </li>`;
  };
  return `<h3>【資格に挑戦する】</h3>
    <p class="small">独学・スクールで学ぶと「学習の蓄積」が増え、合格確率（スコア）が上がる。どれも行動回数を1回使う。今の貯金：${yen(s.player.savings)}${left ? '' : '（今年の行動回数は残っていない）'}</p>
    <details class="card"><summary>保有している資格（${held.length}）</summary>${held.length ? `<ul class="plain">${held.map((q) => `<li>${esc(q.label)}${q.score ? `　${esc(q.score)}` : ''}${q.age !== null ? `（${q.age}歳で取得）` : ''}${q.below ? '　<span class="small muted">受験記録</span>' : ''}</li>`).join('')}</ul>` : '<p class="small muted">まだない。</p>'}</details>
    ${catChips(cats, cur, 'qual-cat')}
    <ul class="opts">${c.items.map(card).join('')}</ul>
    ${btn('close-sheet', '見送る', { cls: 'wide' })}`;
}

/** 大学を受験する（UAT3 015）：区分・学部・学費の負担方法を選び、学費の合計と本人の負担を見てから受験する */
function univSheet(pd, ctx = {}) {
  const sel = ctx.univSel && ctx.univSel.pid === pd.id ? ctx.univSel : {};
  const tiers = pd.options.filter((o) => o.majors);
  const back = pd.options.find((o) => o.id === 'back');
  const card = (o) => {
    const cur = sel[o.id] || {};
    const m = o.majors.find((x) => x.id === cur.major) || o.majors.find((x) => x.id === o.defaultMajor);
    const plan = o.plans.find((x) => x.id === cur.plan && !x.disabled) || o.plans.find((x) => x.id === o.defaultPlan);
    const own = plan.own;
    return `<li class="opt-card univ">
      <div class="act-l">${esc(o.tier)}　<span class="tag">難易度 ${esc(o.difficulty)}</span></div>
      <label class="small">学部：<select data-univ="${esc(o.id)}" data-field="major">${o.majors.map((x) => `<option value="${esc(x.id)}"${x.id === m.id ? ' selected' : ''}>${esc(x.label)}（${x.pct}％）</option>`).join('')}</select></label>
      <label class="small">学費：<select data-univ="${esc(o.id)}" data-field="plan">${o.plans.map((x) => `<option value="${esc(x.id)}"${x.id === plan.id ? ' selected' : ''}${x.disabled ? ' disabled' : ''}>${esc(x.label)}${x.disabled ? '（選べない）' : ''}</option>`).join('')}</select></label>
      <p class="small">合格確率 <strong>${m.pct}％</strong>・年間学費 ${yen(o.fee)}・修業年数 ${m.years}年・卒業までの学費 ${yen(o.fee * m.years)}</p>
      <p class="small">本人の負担：年${yen(own)}（卒業まで ${yen(own * m.years)}）${plan.loan ? '・奨学金で借りる' : ''}</p>
      <p class="small muted">${esc(plan.note || '')}${o.plans.some((x) => x.disabled) ? `／${esc(o.plans.find((x) => x.disabled).reason)}` : ''}</p>
      <p class="small">関連する職業：${esc(m.jobs.join('、') || '—')}</p>
      <details class="small"><summary>合格確率の内訳</summary>${(m.factors || []).map((f) => `${esc(f.label)} ${signed(f.value)}`).join('／')}</details>
      ${btn('resolve-univ', `受験する（${m.pct}％）`, { arg: o.id, cls: 'primary' })}
    </li>`;
  };
  return `<h3>【${esc(pd.title)}】</h3><p class="pre">${esc(pd.text)}</p>
    <p class="small muted">金額はゲーム用の目安です（実際の学費の統計ではありません）。親の負担は本人の貯金から引かれません。</p>
    <ul class="opts">${tiers.map(card).join('')}</ul>
    ${back ? btn('resolve', 'ほかの進路を選ぶ', { arg: 'back', cls: 'wide' }) : ''}`;
}

function pendingSheet(pd,expanded) {
  const more=pd.type==='scene'&&!expanded;
  const choices=more?[...pd.options.slice(0,4),pd.options.at(-1)]:pd.options;
  return `<h3>${pd.milestone ? `【${esc(pd.title)}】` : esc(pd.title)}</h3><p class="pre">${esc(pd.text)}</p>
    <p class="small muted">選ぶまで先に進めません。アプリを閉じても、この選択から再開できます。</p>
     ${more?btn('expand','すべての選択肢を見る',{cls:'small'}):''}
    <ul class="opts">${choices
      .map(
        (o) => `<li><button type="button" class="opt" data-act="resolve" data-arg="${esc(o.id)}"${o.disabled ? ' disabled' : ''}>
        <span class="act-l">${esc(o.label)}</span>
        <span class="act-m">${pctBlock(o.pct, o.factors)}</span>
        ${o.note ? `<span class="act-d">${esc(o.note)}</span>` : ''}
        ${o.disabled ? `<span class="act-x">選べない：${esc(o.reason)}</span>` : ''}
      </button></li>`,
      )
      .join('')}</ul>`;
}

function summarySheet(s, ctx = {}) {
  const sum = s.lastYearSummary;
  if (!sum) return btn('close-sheet', '閉じる', { cls: 'primary wide' });
  const l = sum.ledger;
  const extra = l.extras.reduce((a, e) => a + e.amount, 0);
  const ended = s.phase === 'ended';
  return `<h3>${sum.age}歳の1年が終わった</h3>
    ${sum.important?.length && !ended ? `<div class="card warn important" role="status"><strong>大切なお知らせ</strong><ul class="changes">${sum.important.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>${ctx.running ? '<p class="small">確認のため一時停止しています。閉じると自動進行を再開します。</p>' : ''}</div>` : ''}
    ${sum.notes.length ? `<ul class="changes">${sum.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '<p class="muted">大きな出来事はなかった。</p>'}
    <h4>家計の精算</h4>
    <table class="ledger small">
      <tr><th>年初貯金</th><td>${yen(l.start)}</td></tr>
      <tr><th>収入（${esc(l.incomeLabel)}）</th><td>＋${yen(l.income)}</td></tr>
      <tr><th>簡易税額</th><td>−${yen(l.tax)}</td></tr>
      <tr><th>生活費</th><td>−${yen(l.living)}</td></tr>
      <tr><th>臨時収支</th><td>${extra >= 0 ? '＋' : '−'}${yen(Math.abs(extra))}</td></tr>
      <tr class="sum"><th>年末貯金</th><td>${yen(l.end)}</td></tr>
    </table>
    ${ended ? `<div class="card ended"><strong>${s.death.age}歳で生涯を閉じた。</strong><p>死因：${esc(s.death.cause)}${s.death.causeGroup ? `（${esc(DEATH_GROUPS[s.death.causeGroup])}）` : ''}</p></div>${btn('to-review', '人生を振り返る', { cls: 'primary wide' })}` : `<p>${s.player.age}歳になった。</p>${btn('close-sheet', ctx.running ? `${s.player.age}歳の1年へ（自動進行を再開）` : `${s.player.age}歳の1年へ`, { cls: 'primary wide' })}`}`;
}

function jobsSheet(s) {
  const p = s.player;
  const ls = jobListings(s);
  const canApply = s.year.actionsLeft > 0;
  return `<h3>求人</h3>
    <p class="small">${p.job ? `現職：${esc(jobTitle(p.job))}・${esc(employment(p.job))}・${p.job.leave?"休職中（無給）":"年収"+yen(p.job.salary)}` : p.school ? `在学中：${esc(occupationLabel(s))}` : '現在：働いていない'}　／　学歴：${esc(EDU_LEVELS[p.edu].label)}　／　資格：${esc(qualLabels(p).join('、') || 'なし')}</p>
    <p class="small muted">応募すると行動回数を1回使う。${canApply ? '' : '今年の行動回数は残っていないため、応募は来年から。'}求人は年が変わると入れ替わる。</p>
    <ul class="opts">${ls
      .map(
        (l) => `<li class="opt-card">
        <div class="act-l">${esc(l.title)}・${esc(employment(l))}</div>
        <div>提示年収 <strong>${yen(l.salary)}</strong></div>
        <div class="act-m">${l.eligible ? pctBlock(l.pct, l.factors) : `<span class="act-x">応募できない：${esc(l.reasons.join('、'))}</span>`}</div>
        ${btn('apply', l.applied ? '応募済み' : '応募する', { arg: l.id, cls: 'small', disabled: !l.eligible || l.applied || !canApply })}
      </li>`,
      )
      .join('')}
      <li class="opt-card"><div class="act-l">${p.job ? '転職しない' : '今は応募しない'}</div><div class="act-m"><span class="tag">現状維持・抽選なし</span></div>${btn('close-sheet', p.job ? '転職しない' : '閉じる', { cls: 'small' })}</li>
    </ul>`;
}

function targetsSheet(s, actionId) {
  const ts = actionTargets(s, actionId);
  const titles = { spend_time: '誰と過ごす？', confess: '誰に告白する？', enroll: 'どの課程を受験する？' };
  const a = getActions(s).find((x) => x.id === actionId);
  return `<h3>${titles[actionId]}</h3>
    ${a?.cost ? moneyBlock(s, a.cost, null) : ''}
    ${actionId === 'enroll' && s.player.job ? `<p class="small">合格して入学すると、今の${esc(s.player.job.title)}は退職する。不合格なら今の仕事を続ける。</p>` : ''}
    <ul class="opts">${ts
      .map(
        (t) => `<li><button type="button" class="opt" data-act="do-target" data-arg="${esc(t.id)}"${t.disabled ? ' disabled' : ''}>
        <span class="act-l">${esc(t.label)}</span>
        ${t.person ? `<span class="act-d">${t.person.age}歳・${esc(t.person.jobTitle)}・相手の好意${t.person.affection}・信頼${t.person.trust}</span>` : ''}
        ${actionId !== 'spend_time' ? `<span class="act-m">${pctBlock(t.pct, t.factors)}</span>` : ''}
        ${t.note ? `<span class="act-d">${esc(t.note)}</span>` : ''}
        ${t.disabled ? `<span class="act-x">選べない：${esc(t.reason)}</span>` : ''}
      </button></li>`,
      )
      .join('')}</ul>
    ${btn('close-sheet', 'キャンセル', { cls: 'wide' })}`;
}

const CONFIRM_TEXT = {
  quit_job: '今の勤務先を退職する。収入はなくなるが、あとから求人に応募できる。',
  retire: '仕事から引退する。65歳からは年金を受け取れる。あとから再就職もできる。',
  breakup: '今の関係を終わらせる。年表には残り、新しい出会いを探すこともできる。',
};

function confirmActionSheet(s, actionId) {
  const a = getActions(s).find((x) => x.id === actionId);
  if (!a) return btn('close-sheet', '閉じる', { cls: 'wide' });
  const pt = partner(s);
  let text = a.desc;
  if (actionId === 'breakup' && pt) text = `${pt.name}と${pt.status === 'married' ? '離婚する' : '別れる'}。${CONFIRM_TEXT.breakup}`;
  else if (CONFIRM_TEXT[actionId]) text = CONFIRM_TEXT[actionId];
  if (actionId === 'propose' && pt) text = `${pt.name}に結婚を申し込む。収入や資産は判定に関係しない。`;
  const judged = a.pct !== undefined;
  return `<h3>${esc(a.label)}</h3><p>${esc(text)}</p>
    ${a.note ? `<p class="small">${esc(a.note)}</p>` : ''}
    ${a.cost ? moneyBlock(s, a.cost, a.effects) : ''}
    ${judged ? `<p>${pctBlock(a.pct, a.factors)}</p>` : ''}
    <p class="small muted">${judged ? '挑戦すると行動回数を1回使い、結果は1回の抽選で決まる。' : '実行すると行動回数を1回使う。'}キャンセルなら費用・行動回数はかからない。</p>
    <div class="stack">${btn('do-action', judged ? `挑戦する（${a.pct}％）` : a.cost ? `実行する（${yen(a.cost)}）` : '決める', { arg: actionId, cls: 'primary', disabled: a.cost > s.player.savings })}${btn('close-sheet', 'キャンセル')}</div>`;
}

function dialogSheet(d) {
  return `<h3>${esc(d.title)}</h3>${(d.lines || []).map((l) => `<p>${esc(l)}</p>`).join('')}
    <div class="stack">${d.okAct ? btn(d.okAct, esc(d.okLabel || 'OK'), { cls: d.danger ? 'danger' : 'primary' }) : ''}${btn('close-sheet', esc(d.cancelLabel || 'キャンセル'))}</div>`;
}

function menuSheet() {
  return `<h3>メニュー</h3><div class="stack">
    ${btn('export', 'バックアップ（書き出し）')}
    ${btn('to-title', 'タイトルへ')}
    ${btn('settings', '設定・データについて')}</div>`;
}

// ───────────────────────── 振り返り

export function reviewView(s) {
  const sum = lifeSummary(s);
  const bio = autobiography(s);
  const fam = s.family.map((f) => `<li>${esc(f.label)}　${esc(f.name)}${f.alive ? '' : `（${f.deathAge}歳で死去）`}</li>`).join('');
  const rel = sum.relationships.map((x) => `<li>${esc(x.name)}　${STATUS_LABEL[x.status]}${x.sinceAge !== null ? `（${x.sinceAge}歳〜${x.endAge ?? ''}）` : ''}</li>`).join('');
  return `<section class="screen review">
    <div class="screen-bar">${btn('to-title', '← 戻る', { cls: 'small back' })}</div>
    <h2>${esc(sum.name)}の人生</h2>
    <div class="card"><div class="big">享年 ${sum.ageAtDeath}</div><div class="muted">${esc(sum.country)}生まれ・${esc(sum.cause || '')}</div>
      <p>最終資産 <strong>${yen(sum.finalSavings)}</strong>${sum.loanBalance ? `（奨学金の残高${yen(sum.loanBalance)}・純資産${yen(sum.netWorth)}）` : ''}・最終学歴 ${esc(sum.edu)}${sum.quals.length ? `・資格 ${esc(sum.quals.join('、'))}` : ''}</p>
      <p class="small muted">年収・結婚・学歴は点数にしない。どんな人生だったかを振り返ろう。</p></div>
    <h3>自伝</h3><div class="card bio">${bio.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
    <h3>転機</h3>${sum.turning.length ? timelineList(sum.turning) : '<p class="muted">大きな転機はなかった。</p>'}
    <h3>仕事</h3>${sum.jobHistory.length ? `<ul class="plain">${sum.jobHistory.map((j) => `<li>${esc(j.title)}　${j.startAge}〜${j.endAge ?? ''}歳・当時の年収${yen(j.salary)}</li>`).join('')}</ul>` : '<p class="muted">勤め先には就かなかった。</p>'}
    <p class="small muted">応募 ${sum.applications}回・不採用 ${sum.rejections}回</p>
    <h3>家族</h3><ul class="plain">${fam}</ul>
    <h3>出会い</h3><p>知り合った人 ${sum.metCount}人</p>${rel ? `<ul class="plain">${rel}</ul>` : ''}
    <h3>人生の年表</h3>${timelineList(filterTimeline(s.timeline, 'all'))}
    <h3>次の人生へ</h3>
    <p class="small">どの選択があとの人生に効いた？　次はどんな生き方を試してみる？</p>
    <div class="stack">${btn('export', 'データを書き出す')}${btn('new-life', '新しい人生を始める', { cls: 'primary' })}${btn('to-title', 'タイトルへ', { cls: 'ghost' })}</div>
  </section>`;
}

// ───────────────────────── 設定

export function settingsView(ctx) {
  const m = COUNTRY_META;
  return `<section class="screen">
    <div class="screen-bar">${btn('back', '← 戻る', { cls: 'small back' })}</div>
    <h2>設定・データについて</h2>
    <h3>保存について</h3>
    <div class="card"><ul>
      <li>進行中の人生は、この端末・このブラウザの中（IndexedDB）に1件だけ保存される。選択の確定時と年の処理後に自動で保存する。</li>
      <li><strong>サイトデータの削除、ブラウザの変更、機種変更などで保存データが失われることがある。</strong>自動のクラウド同期は行わない。</li>
      <li>大切な人生は「バックアップ（書き出し）」でJSONファイルとして保存し、「復元（読み込み）」で戻せる。</li>
      <li>iPhoneでホーム画面に追加した場合、Safariとは別の保存領域になることがある。</li>
    </ul>${ctx.current ? btn('delete-save', '端末内の保存データを削除する', { cls: 'danger small' }) : ''}</div>
    <h3>出生国のデータ</h3>
    <div class="card small">
      <p>出典：${esc(m.source)}（<a href="${esc(m.sourceUrl)}" target="_blank" rel="noopener">${esc(m.sourceUrl)}</a>）</p>
      <p>利用データ：${esc(m.baseYear)}年の年間出生数推計（${esc(m.unit)}）。ライセンス ${esc(m.license)}。</p>
      <p>${m.countryCount}の国・地域を収録。最初に日本50％・海外50％で抽選し、海外は日本を除く出生数に比例して抽選する。</p>
      <p>除外：${m.excluded.map((x) => `${esc(x.nameEn)}（${esc(x.reason)}）`).join('、') || 'なし'}</p>
      <p>${esc(m.coefNote)}</p>
    </div>
    <h3>出生地のデータ</h3>
    <div class="card small">
      <p>日本生まれは、市区町村別の出生数に比例して市区町村を抽選する（政令指定都市は区ごと）。出典：政府統計の総合窓口（<a href="https://www.e-stat.go.jp/" target="_blank" rel="noopener">e-Stat</a>）、厚生労働省「人口動態統計」令和7年（2025年）中巻 総覧 第2表を加工して作成（市区町村の行の出生数を抜き出し、地名に対応づけた）。</p>
      <p>出生環境は市区町村の種類で決める：政令指定都市の区・東京23区は都市部、三大都市圏（埼玉・千葉・東京・神奈川・愛知・京都・大阪・兵庫）の市は郊外、その他の市は地方都市、町村は農村（ゲーム上の区分）。</p>
      <p>海外は国内の地域（州・県など）から等確率で選ぶ。地域の一覧がない国・地域は国名だけを表示する。</p>
    </div>
    <h3>このゲームについて</h3>
    <div class="card small"><p>職業・金額・確率はゲーム用の架空値。西暦や実在の出来事は扱わない。年収・結婚・学歴を勝敗や点数にしない。</p><p>版：v1.1（保存形式 版2）</p></div>
    ${btn('back', '← 戻る', { cls: 'wide' })}
  </section>`;
}
