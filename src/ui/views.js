// 画面の描画（HTML文字列を返す純粋な関数）
import { COUNTRY_META } from '../data/countries.js';
import { PERSONALITIES, INVOLVEMENT, GENDERS } from '../data/world.js';
import {policies} from "../engine/routine.js";
import { employment, EDU_LEVELS } from '../data/jobs.js';
import { yen, signed, STAT_LABELS } from '../engine/util.js';
import {
  region, occupationLabel, stage, STAGE_LABELS, partner, activePeople, qualLabels, jobTitle,
} from '../engine/state.js';
import { householdIncome, economyLabel, annualIncome, taxFor, livingCost, tuitionShare } from '../engine/finance.js';
import { getActions, jobListings, actionTargets } from '../engine/game.js';
import { autobiography, lifeSummary } from '../engine/autobio.js';
import { personalityLabel } from '../engine/romance.js';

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
  return `<section class="flow" aria-label="自動進行">
  <div class="flow-row" role="group" aria-label="再生と速度">${btn('play', ctx.running ? 'Ⅱ 一時停止' : '▶ 再生', { cls: 'primary', extra: `aria-pressed="${!!ctx.running}"` })}
  ${[1, 2, 5].map((n) => toggle('speed', `${n}倍`, ctx.speed === n, n)).join('')}</div>
  ${s.player.age < 4 ? '<div class="small">すくすく成長中。4歳から生活方針を選べます。</div>'
    : `<div class="flow-row plans" role="group" aria-label="生活方針">${Object.entries(policies).map(([id, name]) => toggle('policy', name, s.policy === id, id)).join('')}</div>`}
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
  else body = actionsTab(s);
  const left = s.year.actionsLeft;
  return `<section class="screen life">
    <header class="hud">
      <div class="hud-top"><span class="age">${p.age}<small>歳</small></span>
        <div><div class="name">${esc(p.name)}</div><div class="muted small">${esc(s.birthplace||s.country.nameJa)}・${esc(region(s).label)}</div></div>
        ${btn('menu', 'メニュー', { cls: 'small ghost' })}
      </div>
      <div class="hud-grid">
        <div><span class="muted small">学校・職業</span><br>${esc(occupationLabel(s))}${p.job ? `<br><span class="small">${esc(employment(p.job))}・${p.job.leave?"休職中（無給）":"年収"+yen(p.job.salary)}</span>` : ''}</div>
        <div><span class="muted small">貯金</span><br><strong>${yen(p.savings)}</strong>${p.ill ? '<br><span class="small">⚠ 病気療養中</span>' : ''}</div>
      </div>
      ${Object.entries(STAT_LABELS).map(([k, l]) => (k==='health'?'<div class="well"></div>':'')+statBar(l, p.stats[k])).join('')}
      <div class="actions-left">任意の行動　残り <strong>${left}</strong> / ${s.year.actionsMax} 回 <span class="muted small">（${esc(STAGE_LABELS[stage(s)])}）</span></div>
    </header>
    ${ctx.saveError ? `<div class="card warn" role="alert"><strong>保存に失敗しました</strong><p class="small">${esc(ctx.saveError)}</p><div class="row">${btn('retry-save', '再試行', { cls: 'small' })}${btn('export', '書き出す', { cls: 'small' })}</div></div>` : ''}
    ${controls(s,ctx)}
    <nav class="tabs"  role="tablist">${tabs.map(([id, l]) => `<button type="button" role="tab" aria-selected="${tab === id}" class="tab${tab === id ? ' on' : ''}" data-act="tab" data-arg="${id}">${l}</button>`).join('')}</nav>
    <div class="tab-body">${body}</div>
    <div class="next-bar">${btn('next-year', left > 0 ? `次の年へ（行動を${left}回残す）` : '次の年へ', { cls: 'primary wide' })}</div>
  </section>`;
}

function actionsTab(s) {
  const acts = getActions(s);
  const p=s.player;
  const statuses=p.age>=18&&!p.school&&!p.job&&!p.retired?['無職','求職中','定職なし',...(partner(s)?.status==='married'?['専業主婦・主夫']:[]),...(p.savings>0?['資産生活者']:[])]:[];
  if (!acts.length) return '<p class="muted">今できる行動はない。「次の年へ」で進む。</p>';
  return `${statuses.length?`<details class="card"><summary>生活状況を変更</summary><p class="small">プロフィールの表示だけを変更します。</p>${statuses.map(x=>btn('status',x,{arg:x,cls:'small'})).join(' ')}</details>`:''}<ul class="acts">${acts
    .map((a) => {
      const meta = [];
      if (a.cost) meta.push(`費用 ${yen(a.cost)}`);
      if (a.pct !== undefined) meta.push(`成功確率 ${a.pct}％`);
      if (a.kind === 'jobSearch') meta.push('見るだけなら回数を使わない');
      return `<li><button type="button" class="act" data-act="action" data-arg="${a.id}"${a.enabled ? '' : ' disabled aria-disabled="true"'}>
        <span class="act-l">${esc(a.label)}</span>
        <span class="act-d">${esc(a.desc || '')}${a.note ? `・${esc(a.note)}` : ''}</span>
        ${meta.length ? `<span class="act-m">${meta.join('・')}</span>` : ''}
        ${a.enabled ? '' : `<span class="act-x">選べない：${esc(a.reason)}</span>`}
      </button></li>`;
    })
    .join('')}</ul>`;
}

function wishLabel(v) {
  return v >= 67 ? '強い' : v >= 34 ? 'ふつう' : '弱い';
}

const STATUS_LABEL = { acquaintance: '知り合い', dating: '交際中', married: '結婚', ex: '元恋人', divorced: '元配偶者', widowed: '死別', drifted: '疎遠' };

function personCard(x) {
  return `<li class="card person">
    <div><strong>${esc(x.name)}</strong>　<span class="tag">${STATUS_LABEL[x.status]}</span></div>
    <div class="muted small">${x.age}歳・${esc(x.jobTitle)}・${x.income ? `年収${yen(x.income)}` : '収入なし'}・${esc(personalityLabel(x.personality))}・結婚願望${wishLabel(x.marriageWish)}</div>
    ${statBar('相手の好意', x.affection)}${statBar('相手の信頼', x.trust)}${statBar('自分の好意', x.feeling)}
  </li>`;
}

function peopleTab(s) {
  const fam = s.family.map((f) => `<li>${esc(f.label)}　${esc(f.name)}　${f.alive ? `${f.relation==='sibling'?gap(f.age,s.player.age):f.age+'歳'}・${esc(f.jobTitle)}${f.income ? `・年収${yen(f.income)}` : ''}` : `<span class="muted">${f.deathAge}歳で死去</span>`}</li>`).join('');
  const pt = partner(s);
  const act = activePeople(s);
  const past = s.people.filter((x) => !act.includes(x) && x.status !== 'drifted');
  return `<h3>家族</h3><div class="card"><ul class="plain">${fam}</ul>${s.player.age < 30 ? `<p class="small">世帯年収 ${yen(householdIncome(s))}・家計は${esc(economyLabel(s))}</p>` : ''}</div>
    <h3>パートナー</h3>${pt ? `<ul class="plain">${personCard(pt)}</ul>` : '<p class="muted">いない（交際や結婚をしない人生も選べる）</p>'}
    <h3>知り合い</h3>${act.filter((x) => x !== pt).length ? `<ul class="plain">${act.filter((x) => x !== pt).map(personCard).join('')}</ul>` : '<p class="muted">まだいない。18歳から「出会いを探す」で知り合える。</p>'}
    ${past.length ? `<details><summary>過去の関係（${past.length}人）</summary><ul class="plain">${past.map((x) => `<li>${esc(x.name)}　${STATUS_LABEL[x.status]}（${x.endAge}歳まで）</li>`).join('')}</ul></details>` : ''}`;
}

function moneyTab(s) {
  const p = s.player;
  const inc = annualIncome(s);
  const tax = inc.support ? 0 : taxFor(inc.amount);
  const living = livingCost(s);
  const tuition = tuitionShare(s);
  const extras = s.year.ledger.extras;
  const extraSum = extras.reduce((a, e) => a + e.amount, 0);
  const projected = s.year.ledger.start + inc.amount - tax - living.amount + extraSum - tuition;
  const hist = s.ledgerHistory.slice(-10).reverse();
  return `<h3>今年の見込み（${p.age}歳）</h3>
  <div class="card"><table class="ledger">
    <tr><th>年初貯金</th><td>${yen(s.year.ledger.start)}</td></tr>
    <tr><th>年間収入<br><span class="small muted">${esc(inc.label)}</span></th><td>＋${yen(inc.amount)}</td></tr>
    <tr><th>簡易税額</th><td>−${yen(tax)}</td></tr>
    <tr><th>生活費（本人負担）<br><span class="small muted">${esc(living.note)}</span></th><td>−${yen(living.amount)}</td></tr>
    ${extras.map((e) => `<tr><th>臨時：${esc(e.label)} <span class="small muted">支払い済み</span></th><td>${e.amount >= 0 ? '＋' : '−'}${yen(Math.abs(e.amount))}</td></tr>`).join('')}
    ${tuition ? `<tr><th>臨時：学費（本人負担）<span class="small muted">年末に計上</span></th><td>−${yen(tuition)}</td></tr>` : ''}
    <tr class="sum"><th>年末貯金（見込み）</th><td>${yen(projected)}</td></tr>
  </table>
  <p class="small muted">年末貯金 ＝ 年初貯金 ＋ 年間収入 − 税 − 生活費 ＋ 臨時収支。行動で支払った分は支払い時に貯金から引かれ、年末に重ねて引かれることはない。年収はその年の最終的な職業で計算する。</p></div>
  <h3>これまでの家計</h3>
  ${hist.length ? `<div class="scroll-x"><table class="hist"><tr><th>年齢</th><th>収入</th><th>税</th><th>生活費</th><th>臨時</th><th>年末</th></tr>${hist.map((h) => `<tr><td>${h.age}</td><td>${h.income}</td><td>${h.tax}</td><td>${h.living}</td><td>${h.extras.reduce((a, e) => a + e.amount, 0)}</td><td>${h.end}</td></tr>`).join('')}</table></div><p class="small muted">単位：万円</p>` : '<p class="muted">まだ記録がない。</p>'}`;
}

const DAILY_TYPES = new Set(['routine']);

function timelineTab(s, ctx) {
  const daily = s.timeline.filter((t) => DAILY_TYPES.has(t.type)).length;
  const list = ctx.showDaily ? s.timeline : s.timeline.filter((t) => !DAILY_TYPES.has(t.type));
  return `${daily ? `<div class="flow-row">${toggle('toggle-daily', `日々の過ごし方も表示（${daily}件）`, !!ctx.showDaily)}</div>` : ''}${timelineList(list)}`;
}

export function timelineList(tl) {
  return `<ol class="timeline">${tl.map((t) => `<li><span class="tl-age">${t.age}歳</span><span>${esc(t.text)}</span></li>`).join('')}</ol>`;
}

// ───────────────────────── シート（選択・結果）

export function sheetView(sheet, s, ctx) {
  if (!sheet) return '';
  let inner = '';
  switch (sheet.type) {
    case 'result': inner = resultSheet(s.lastResult, s); break;
    case 'pending': inner = pendingSheet(s.pending,ctx.expanded); break;
    case 'summary': inner = summarySheet(s); break;
    case 'jobs': inner = jobsSheet(s); break;
    case 'targets': inner = targetsSheet(s, sheet.actionId); break;
    case 'confirm-action': inner = confirmActionSheet(s, sheet.actionId); break;
    case 'dialog': inner = dialogSheet(sheet); break;
    case 'menu': inner = menuSheet(); break;
    default: inner = '';
  }
  return `<div class="sheet-backdrop"><div class="sheet" role="dialog" aria-modal="true">${inner}</div></div>`;
}

function changesBlock(r) {
  const ch = r.changed?.length ? `<h4>変わったこと</h4><ul class="changes">${r.changed.map((c) => `<li><strong>${esc(c.label)}</strong>　${esc(c.text)}${c.delta !== undefined ? `（${signed(c.delta)}）` : ''}</li>`).join('')}</ul>` : '<p class="muted">数値の変化はなかった。</p>';
  const kept = r.kept?.length ? `<h4>そのままのこと</h4><ul class="kept">${r.kept.map((c) => `<li>${esc(c.label)}：${esc(c.text)}</li>`).join('')}</ul>` : '';
  return ch + kept;
}

function resultSheet(r) {
  if (!r) return `<p>結果はありません。</p>${btn('close-sheet', '閉じる', { cls: 'primary wide' })}`;
  const badge = r.success === true ? '<span class="badge ok">✓ 成功</span>' : r.success === false ? '<span class="badge ng">✕ 失敗</span>' : '';
  const roll = r.pct !== null && r.pct !== undefined ? `<p class="small muted">成功確率${r.pct}％・抽選の出目 ${r.roll}（0〜99、${r.pct}未満で成功）</p>` : '';
  return `<h3>${esc(r.title)} ${badge}</h3>
    ${roll}
    ${r.text ? `<p>${esc(r.text)}</p>` : ''}
    ${(r.notes || []).map((n) => `<p>${esc(n)}</p>`).join('')}
    ${changesBlock(r)}
    ${btn('close-sheet', '閉じる', { cls: 'primary wide' })}`;
}

function pendingSheet(pd,expanded) {
  const more=pd.type==='scene'&&!expanded;
  const choices=more?[...pd.options.slice(0,4),pd.options.at(-1)]:pd.options;
  return `<h3>${esc(pd.title)}</h3><p>${esc(pd.text)}</p>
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

function summarySheet(s) {
  const sum = s.lastYearSummary;
  if (!sum) return btn('close-sheet', '閉じる', { cls: 'primary wide' });
  const l = sum.ledger;
  const extra = l.extras.reduce((a, e) => a + e.amount, 0);
  const ended = s.phase === 'ended';
  return `<h3>${sum.age}歳の1年が終わった</h3>
    ${sum.important?.length && !ended ? '<p class="card warn small" role="status">大切な出来事があったため、自動進行を一時停止しました。</p>' : ''}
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
    ${ended ? `<div class="card ended"><strong>${s.death.age}歳で生涯を閉じた。</strong><p>${esc(s.death.cause)}による。</p></div>${btn('to-review', '人生を振り返る', { cls: 'primary wide' })}` : `<p>${s.player.age}歳になった。</p>${btn('close-sheet', `${s.player.age}歳の1年へ`, { cls: 'primary wide' })}`}`;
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
  return `<h3>${titles[actionId]}</h3>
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
    ${btn('close-sheet', 'やめておく', { cls: 'wide' })}`;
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
  return `<h3>${esc(a.label)}</h3><p>${esc(text)}</p>
    ${a.cost ? `<p>費用 ${yen(a.cost)}</p>` : ''}
    <p>${pctBlock(a.pct ?? null, a.factors)}</p>
    <div class="stack">${btn('do-action', a.pct !== undefined ? `挑戦する（${a.pct}％）` : '決める', { arg: actionId, cls: 'primary' })}${btn('close-sheet', 'やめておく')}</div>`;
}

function dialogSheet(d) {
  return `<h3>${esc(d.title)}</h3>${(d.lines || []).map((l) => `<p>${esc(l)}</p>`).join('')}
    <div class="stack">${d.okAct ? btn(d.okAct, esc(d.okLabel || 'OK'), { cls: d.danger ? 'danger' : 'primary' }) : ''}${btn('close-sheet', esc(d.cancelLabel || 'キャンセル'))}</div>`;
}

function menuSheet() {
  return `<h3>メニュー</h3><div class="stack">
    ${btn('export', 'バックアップ（書き出し）')}
    ${btn('to-title', 'タイトルへ')}
    ${btn('settings', '設定・データについて')}
    ${btn('close-sheet', '閉じる', { cls: 'ghost' })}</div>`;
}

// ───────────────────────── 振り返り

export function reviewView(s) {
  const sum = lifeSummary(s);
  const bio = autobiography(s);
  const fam = s.family.map((f) => `<li>${esc(f.label)}　${esc(f.name)}${f.alive ? '' : `（${f.deathAge}歳で死去）`}</li>`).join('');
  const rel = sum.relationships.map((x) => `<li>${esc(x.name)}　${STATUS_LABEL[x.status]}${x.sinceAge !== null ? `（${x.sinceAge}歳〜${x.endAge ?? ''}）` : ''}</li>`).join('');
  return `<section class="screen review">
    <h2>${esc(sum.name)}の人生</h2>
    <div class="card"><div class="big">享年 ${sum.ageAtDeath}</div><div class="muted">${esc(sum.country)}生まれ・${esc(sum.cause || '')}</div>
      <p>最終資産 <strong>${yen(sum.finalSavings)}</strong>・最終学歴 ${esc(sum.edu)}${sum.quals.length ? `・資格 ${esc(sum.quals.join('、'))}` : ''}</p>
      <p class="small muted">年収・結婚・学歴は点数にしない。どんな人生だったかを振り返ろう。</p></div>
    <h3>自伝</h3><div class="card bio">${bio.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
    <h3>転機</h3>${sum.turning.length ? timelineList(sum.turning) : '<p class="muted">大きな転機はなかった。</p>'}
    <h3>仕事</h3>${sum.jobHistory.length ? `<ul class="plain">${sum.jobHistory.map((j) => `<li>${esc(j.title)}　${j.startAge}〜${j.endAge ?? ''}歳・当時の年収${yen(j.salary)}</li>`).join('')}</ul>` : '<p class="muted">勤め先には就かなかった。</p>'}
    <p class="small muted">応募 ${sum.applications}回・不採用 ${sum.rejections}回</p>
    <h3>家族</h3><ul class="plain">${fam}</ul>
    <h3>出会い</h3><p>知り合った人 ${sum.metCount}人</p>${rel ? `<ul class="plain">${rel}</ul>` : ''}
    <h3>人生の年表</h3>${timelineList(s.timeline.filter((t) => !DAILY_TYPES.has(t.type)))}
    <h3>次の人生へ</h3>
    <p class="small">どの選択があとの人生に効いた？　次はどんな生き方を試してみる？</p>
    <div class="stack">${btn('export', 'データを書き出す')}${btn('new-life', '新しい人生を始める', { cls: 'primary' })}${btn('to-title', 'タイトルへ', { cls: 'ghost' })}</div>
  </section>`;
}

// ───────────────────────── 設定

export function settingsView(ctx) {
  const m = COUNTRY_META;
  return `<section class="screen">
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
    ${btn('to-title', 'タイトルへ戻る', { cls: 'wide' })}
  </section>`;
}
