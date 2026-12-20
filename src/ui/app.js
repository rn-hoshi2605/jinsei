// 画面遷移と操作の制御
import { createRng } from '../engine/rng.js';
import { generateBirth } from '../engine/birth.js';
import * as G from '../engine/game.js';
import { toJsonText, loadSave } from '../engine/save.js';
import * as store from './storage.js';
import * as V from './views.js';

// テスト用: URL に ?seed=数値 を付けると乱数を固定できる
const seedParam = new URLSearchParams(location.search).get('seed');
const rng = createRng(seedParam !== null && seedParam !== '' ? Number(seedParam) : undefined);

const ui = {
  // running は「自動進行したい」というユーザーの意思。ポップアップ表示中・他のタブ・画面非表示の間は
  // 進めないが、running 自体は変えない（閉じれば元の速度で再開する）。止めるのはユーザーの一時停止・死亡・保存エラーだけ。
  running: false, speed: 1, expanded: false, tlFilter: 'all', notice: null, doneHiddenAge: null, backTo: 'title',
  ticking: false, tickAt: 0,
  screen: 'title',
  tab: 'actions',
  current: null,
  savedAt: null,
  draft: null,
  sheets: [],
  busy: false,
  saveError: null,
  loadError: null,
  loadRaw: null,
  pendingImport: null,
};

const app = document.getElementById('app');

/** まだ確認していない、必ず見せる結果（state に保存されるので、再読み込みしても同じ結果を表示する） */
function unseenResult() {
  const r = ui.current?.lastResult;
  return ui.screen === 'life' && r && r.show && !r.seen ? r : null;
}

/** 表示中のシート。優先順：確認・メニュー等 → 未確認の結果 → 節目の通知（入学・卒業） → 年のまとめ → 未決の選択 */
function currentSheet() {
  const top = ui.sheets[0];
  if (top && top.type !== 'summary') return top;
  if (unseenResult()) return { type: 'result', fromState: true };
  if (ui.screen === 'life' && ui.current?.notices?.length) return { type: 'notice' };
  if (top) return top;
  if (ui.screen === 'life' && ui.current?.pending) return { type: 'pending' };
  return null;
}

// 自動進行のタイマー。1つだけ持ち、同じ rev・速度の間は作り直さない（年齢の二重加算・イベントの重複を防ぐ）
const TICK_MS = 5000;
let timer = null;
let timerKey = '';
function canTick() {
  const s = ui.current;
  return ui.running && ui.screen === 'life' && !!s && s.phase === 'actions' && !s.pending && !ui.saveError
    && !document.hidden && !ui.busy && !currentSheet() && ui.tab === 'actions';
}
function schedule() {
  if (ui.current?.phase === 'ended' || ui.saveError) ui.running = false;
  const key = canTick() ? `${ui.current.rev}:${ui.speed}` : '';
  ui.ticking = !!key;
  if (key && key === timerKey && timer) return;
  clearTimeout(timer);
  timer = null;
  timerKey = key;
  if (!key) return;
  ui.tickAt = Date.now();
  const rev = ui.current.rev;
  timer = setTimeout(() => {
    timer = null;
    timerKey = '';
    if (canTick() && ui.current.rev === rev) handlers['next-year']();
    else render();
  }, TICK_MS / ui.speed);
}
function render() {
  schedule();
  let html = '';
  const s = ui.current;
  switch (ui.screen) {
    case 'birth': html = V.birthView(ui.draft); break;
    case 'life': html = s ? V.lifeView(s, ui.tab, ui) : V.titleView(ui); break;
    case 'review': html = s ? V.reviewView(s) : V.titleView(ui); break;
    case 'settings': html = V.settingsView(ui); break;
    default: html = V.titleView(ui);
  }
  const sheet = currentSheet();
  const sheetState = sheet?.type === 'dialog' || sheet?.type === 'menu' ? s : s;
  app.innerHTML = html + (sheet ? V.sheetView(sheet, sheetState, ui) : '');
  document.body.classList.toggle('has-sheet', !!sheet);
  if (ui.busy) app.querySelectorAll('button').forEach((b) => (b.disabled = true));
  const sh = app.querySelector('.sheet');
  if (sh) sh.scrollTop = 0;
}

function setScreen(screen) {
  ui.expanded=false;ui.notice=null;ui.screen = screen;
  ui.sheets = [];
  render();
  window.scrollTo(0, 0);
}

function dialog(title, lines, opts = {}) {
  ui.sheets.unshift({ type: 'dialog', title, lines, ...opts });
  render();
}

// 保存が終わらないまま操作できなくなるのを防ぐ（10秒で失敗として扱い、エラーを表示する）
const SAVE_TIMEOUT_MS = 10000;
function withTimeout(promise) {
  let t;
  const limit = new Promise((_, reject) => {
    t = setTimeout(() => reject(new Error('保存が10秒以内に終わりませんでした')), SAVE_TIMEOUT_MS);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(t));
}

async function persist(state) {
  try {
    ui.savedAt = await withTimeout(store.writeState(state));
    ui.saveError = null;
    return true;
  } catch (e) {
    ui.saveError = `${e.message || e}。「再試行」するか、「書き出す」でバックアップしてください。`;
    return false;
  }
}

/** 状態を変える操作。保存が終わるまで他の操作を受け付けない（連打・二重送信の防止）。 */
async function mutate(fn, after) {
  if (ui.busy) return;
  ui.busy = true;
  render();
  try {
    const before = ui.current;
    const next = fn(before);
    await persist(next);
    ui.current = next;
    if (after) after(before, next);
  } catch (e) {
    if (e instanceof G.GameError) {
      ui.busy = false;
      dialog('操作できません', [e.message], { cancelLabel: '閉じる' });
      return;
    }
    console.error(e);
    ui.busy = false;
    dialog('エラー', [String(e.message || e)], { cancelLabel: '閉じる' });
    return;
  } finally {
    ui.busy = false;
  }
  render();
}

function importantYear(state) {
  return state.phase === 'ended' || !!state.lastYearSummary?.important?.length;
}

/**
 * 年末のまとめ。自動進行中は、家族の死亡など大切な出来事があった年だけ表示する。
 * 表示中は進まず、閉じると自動進行を再開する（running は変えない）。本人の死亡で自動進行は終わる。
 */
function showSummary(next) {
  if (next.phase === 'ended') ui.running = false;
  else if (ui.running && !importantYear(next)) return;
  ui.sheets.push({ type: 'summary' });
}

function yearFinished(before, next) {
  return next.phase === 'ended' || next.player.age > before.player.age;
}

function download(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function startDraft() {
  if (ui.busy) return;
  ui.busy = true;
  const draft = ui.draft;
  const ok = await persist(draft);
  ui.busy = false;
  if (!ok) {
    dialog('保存に失敗しました', [ui.saveError, '人生は開始されていません。既存の保存データはそのままです。'], { cancelLabel: '閉じる' });
    ui.saveError = null;
    return;
  }
  ui.current = draft;
  ui.running = true;
  ui.draft = null;
  ui.tab = 'actions';
  setScreen('life');
}

async function finishImport(state) {
  if (ui.busy) return;
  ui.busy = true;
  const ok = await persist(state);
  ui.busy = false;
  if (!ok) {
    dialog('復元に失敗しました', [ui.saveError, '現在のデータは変更していません。'], { cancelLabel: '閉じる' });
    ui.saveError = null;
    return;
  }
  ui.current = state;
  ui.loadError = null;
  ui.loadRaw = null;
  ui.pendingImport = null;
  setScreen(state.phase === 'ended' ? 'review' : 'life');
}

function existingDesc() {
  const s = ui.current;
  return s.phase === 'ended' ? `終わった人生（${s.player.name}・享年${s.death.age}）` : `進行中の人生（${s.player.name}・${s.player.age}歳）`;
}

const PREVIEW_KINDS = new Set(['promotion', 'treatment', 'propose', 'quit', 'retire', 'breakup']);
const OPTION_KINDS = new Set(['contract', 'travel', 'loanPrepay']);
const TARGET_KINDS = new Set(['spendTime', 'confess', 'enroll']);

const handlers = {
  play(){ui.running=!ui.running;ui.tab='actions';render()},
  speed(n){ui.speed=Number(n);render()},
  status(id){mutate(s=>G.setStatus(s,s.rev,id))},
  policy(id){mutate(s=>G.setPolicy(s,s.rev,id))},
  expand(){ui.expanded=true;render()},
  'tl-filter'(id) { ui.tlFilter = id; render(); },
  back() { setScreen(ui.backTo || 'title'); },
  'done-back'() { ui.doneHiddenAge = ui.current?.player.age ?? null; render(); window.scrollTo(0, 0); },
  'show-done'() { ui.doneHiddenAge = null; render(); },
  async 'ack-result'(mode) {
    const top = currentSheet();
    if (top?.fromState) {
      await mutate((s) => G.acknowledgeResult(s, s.rev, s.lastResult.id));
    } else {
      ui.sheets.shift();
    }
    if (mode === 'play') ui.running = true;
    if (mode === 'back') { ui.doneHiddenAge = ui.current?.player.age ?? null; window.scrollTo(0, 0); }
    if (mode === 'next' && !currentSheet() && !ui.busy) { handlers['next-year'](); return; }
    render();
  },
  'ack-notice'(id) { mutate((s) => G.acknowledgeNotice(s, s.rev, id)); },
  person(id) { ui.sheets.unshift({ type: 'person', id }); render(); },
  'cancel-contract'(id) {
    dialog('趣味をやめる', ['やめても、支払い済みの今年の分は戻りません。来年からの支払いがなくなります。行動回数は使いません。'], { okAct: 'cancel-contract-ok', okLabel: 'やめる', danger: true, contractId: id });
  },
  'cancel-contract-ok'() {
    const id = ui.sheets.shift().contractId;
    mutate((s) => G.cancelContract(s, s.rev, id));
  },
  'opt-cat'(id) { if (ui.sheets[0]) ui.sheets[0].cat = id; render(); },
  'qual-cat'(id) { if (ui.sheets[0]) ui.sheets[0].cat = id; render(); },
  'do-qual'(arg) {
    ui.sheets.shift();
    doAction('qual', { optionId: arg });
  },
  'resolve-univ'(tier) {
    const pd = ui.current?.pending;
    const opt = pd?.options.find((o) => o.id === tier);
    if (!opt) return;
    const sel = (ui.univSel && ui.univSel.pid === pd.id && ui.univSel[tier]) || {};
    const plan = opt.plans.find((x) => x.id === sel.plan && !x.disabled)?.id || opt.defaultPlan;
    handlers.resolve(`${tier}:${sel.major || opt.defaultMajor}:${plan}`);
  },
  'do-option'(optionId) {
    const top = ui.sheets.shift();
    doAction(top.actionId, { contractId: optionId, optionId });
  },
  'new-life'() {
    ui.draft = generateBirth(rng);
    setScreen('birth');
  },
  reroll() {
    ui.draft = generateBirth(rng);
    render();
    window.scrollTo(0, 0);
  },
  'confirm-birth'() {
    if (ui.current || ui.loadError) {
      const lines = ui.current
        ? [`${existingDesc()}は上書きされ、元に戻せません。`, '残したい場合は、キャンセルして先にバックアップしてください。']
        : ['読み込めなかった保存データは上書きされます。'];
      dialog('上書きの確認', lines, { okAct: 'confirm-birth-ok', okLabel: '上書きして始める', danger: true });
    } else startDraft();
  },
  'confirm-birth-ok'() {
    ui.sheets.shift();
    startDraft();
  },
  continue() {
    setScreen(ui.current.phase === 'ended' ? 'review' : 'life');
  },
  export() {
    if (!ui.current) return;
    download(`jinsei-${stamp()}.json`, toJsonText(ui.current));
  },
  'export-raw'() {
    download(`jinsei-raw-${stamp()}.json`, JSON.stringify(ui.loadRaw, null, 1));
  },
  import() {
    const input = document.getElementById('import-file');
    if (input) {
      input.value = '';
      input.click();
    }
  },
  'import-ok'() {
    ui.sheets.shift();
    finishImport(ui.pendingImport);
  },
  settings() {
    if (ui.screen !== 'settings') ui.backTo = ui.screen === 'life' && ui.current ? 'life' : 'title';
    setScreen('settings');
  },
  'to-title'() {
    setScreen('title');
  },
  'to-review'() {
    setScreen('review');
  },
  menu() {
    ui.sheets.unshift({ type: 'menu' });
    render();
  },
  tab(arg) {
    ui.tab = arg;
    render();
  },
  'close-sheet'() {
    ui.sheets.shift();
    render();
  },
  action(id) {
    const a = G.getActions(ui.current).find((x) => x.id === id);
    if (!a || !a.enabled) return;
    if (a.kind === 'jobSearch') {
      mutate((s) => G.viewJobs(s, s.rev, rng), () => ui.sheets.unshift({ type: 'jobs' }));
    } else if (a.kind === 'qual') {
      ui.sheets.unshift({ type: 'quals' });
      render();
    } else if (OPTION_KINDS.has(a.kind)) {
      ui.sheets.unshift({ type: 'options', actionId: id });
      render();
    } else if (TARGET_KINDS.has(a.kind)) {
      ui.sheets.unshift({ type: 'targets', actionId: id });
      render();
    } else if (PREVIEW_KINDS.has(a.kind) || a.cost > 0) {
      ui.sheets.unshift({ type: 'confirm-action', actionId: id });
      render();
    } else {
      doAction(id, {});
    }
  },
  'confirm-care'(){doAction(ui.sheets.shift().actionId,{})},
  'do-action'(id) {
    ui.sheets.shift();
    doAction(id, {});
  },
  'do-target'(targetId) {
    const top = ui.sheets.shift();
    doAction(top.actionId, { personId: targetId, courseId: targetId });
  },
  apply(listingId) {
    ui.sheets.shift();
    doAction('job_search', { listingId });
  },
  resolve(optionId) {
    ui.expanded = false;
    mutate(
      (s) => G.resolvePending(s, s.rev, s.pending.id, optionId, rng),
      (before, next) => {
        const done = yearFinished(before, next);
        const r = next.lastResult;
        // 成功・失敗のある結果は state から必ず表示する（unseenResult）。それ以外は、自動進行中は一言だけ表示
        // 画面の切り替えだけの選択（大学の受験画面へ進む・戻る）は結果を出さない
        if (r && !r.show && !r.nav) {
          if (ui.running && next.phase !== 'ended') ui.notice = r.text;
          else ui.sheets.push({ type: 'result' });
        }
        if (done) showSummary(next);
      },
    );
  },
  'next-year'() {
    ui.notice = null;
    mutate(
      (s) => G.advanceYear(s, s.rev, rng, { routine: true }),
      (before, next) => {
        if (yearFinished(before, next)) showSummary(next);
        ui.tab = 'actions';
      },
    );
  },
  async 'retry-save'() {
    if (ui.busy || !ui.current) return;
    ui.busy = true;
    render();
    await persist(ui.current);
    ui.busy = false;
    render();
  },
  'delete-save'() {
    dialog('保存データの削除', [`${existingDesc()}を端末から削除します。元に戻せません。`], { okAct: 'delete-save-ok', okLabel: '削除する', danger: true });
  },
  async 'delete-save-ok'() {
    ui.sheets.shift();
    try {
      await store.clearSave();
      ui.current = null;
      ui.savedAt = null;
      setScreen('title');
    } catch (e) {
      dialog('削除できませんでした', [String(e.message || e)], { cancelLabel: '閉じる' });
    }
  },
};

// 行動の結果は state.lastResult（show: true）として保存され、確認するまで表示される
function doAction(id, params) {
  mutate((s) => G.performAction(s, s.rev, id, params, rng));
}

app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled || ui.busy) return;
  if (el.dataset.act === 'action') {
    const a = G.getActions(ui.current).find((x) => x.id === el.dataset.arg);
    if (a?.enabled && typeof a.confirm === 'string') {
      const line = a.confirm;
      dialog(a.label, [a.desc, line], { okAct: 'confirm-care', okLabel: '実行する', actionId: a.id });
      return;
    }
  }
  const fn = handlers[el.dataset.act];
  if (fn) fn(el.dataset.arg);
});

app.addEventListener('change', async (ev) => {
  // 大学の受験画面：学部・学費の負担方法を選ぶと、確率と金額の表示を更新する
  const u = ev.target.dataset?.univ;
  if (u && ui.current?.pending) {
    const pid = ui.current.pending.id;
    if (!ui.univSel || ui.univSel.pid !== pid) ui.univSel = { pid };
    ui.univSel[u] = { ...(ui.univSel[u] || {}), [ev.target.dataset.field]: ev.target.value };
    render();
    return;
  }
  if (ev.target.id !== 'import-file') return;
  const file = ev.target.files?.[0];
  if (!file) return;
  let text;
  try {
    text = await file.text();
  } catch {
    dialog('読み込めません', ['ファイルを開けませんでした。現在のデータは変更していません。'], { cancelLabel: '閉じる' });
    return;
  }
  let state;
  try {
    state = loadSave(text).state;
  } catch (e) {
    dialog('復元できません', [e.message, '現在のデータは変更していません。'], { cancelLabel: '閉じる' });
    return;
  }
  ui.pendingImport = state;
  if (ui.current || ui.loadError) {
    dialog('上書きの確認', [`${ui.current ? existingDesc() : '読み込めなかった保存データ'}は、ファイルの人生（${state.player.name}・${state.phase === 'ended' ? `享年${state.death.age}` : `${state.player.age}歳`}）で上書きされます。`], { okAct: 'import-ok', okLabel: '上書きして復元', danger: true });
  } else finishImport(state);
});

// 終了時（画面を離れるとき）にも保存する
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // 非表示の間は進めない（running はそのまま。戻ると元の速度で再開）
    clearTimeout(timer);
    timer = null;
    timerKey = '';
    if (ui.current && !ui.busy) store.writeState(ui.current).then((at) => { ui.savedAt = at; }).catch(() => {});
  } else render();
});

async function boot() {
  const res = await store.loadCurrent();
  if (res.state) {
    ui.current = res.state;
    ui.savedAt = res.savedAt;
  } else if (res.error) {
    ui.loadError = res.error.message || String(res.error);
    ui.loadRaw = res.raw || null;
  }
  render();
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

boot();
