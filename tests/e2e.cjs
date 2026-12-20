// ブラウザでの受け入れテスト（T02/T08/T09/T11 の画面部分と v1.1 の自動進行・旧データ移行）。
// 実行: node tests/e2e.cjs   （Playwright と Chromium が必要）
// GitHub Pages と同じく /jinsei/ のサブパスで配信し、幅375pxで操作する。
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const BASE = '/jinsei/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

function serve() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (!url.pathname.startsWith(BASE)) {
      res.writeHead(404).end();
      return;
    }
    let rel = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push(['ok', name]);
    console.log(`ok - ${name}`);
  } catch (e) {
    results.push(['NG', name, e.message]);
    console.log(`not ok - ${name}\n   ${e.message.split('\n').join('\n   ')}`);
  }
}

async function settle(page) {
  // 保存処理（busy）が終わるまで待つ
  await page.waitForFunction(() => !document.querySelector('#app button[data-act]:disabled') || document.querySelector('.act:disabled, .opt:disabled, .btn.small:disabled'), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(120);
}

async function clickAct(page, act, arg) {
  const sel = arg !== undefined ? `[data-act="${act}"][data-arg="${arg}"]` : `[data-act="${act}"]`;
  await page.locator(sel).first().click();
  await settle(page);
}

/** 結果シートを確認する（終了案内のときは「生活画面に戻る」） */
async function ackResult(page) {
  const n = page.locator('.sheet [data-act="ack-notice"]');
  if (await n.count()) {
    await n.first().click();
    await settle(page);
    return true;
  }
  const a = page.locator('.sheet [data-act="ack-result"][data-arg=""], .sheet [data-act="ack-result"][data-arg="back"]');
  if (await a.count()) {
    await a.first().click();
    await settle(page);
    return true;
  }
  return false;
}

async function closeSheets(page) {
  for (let i = 0; i < 8; i++) {
    if (await ackResult(page)) continue;
    const c = page.locator('.sheet [data-act="close-sheet"]');
    if (await c.count()) {
      await c.first().click();
      await settle(page);
    } else break;
  }
}

/** 再生・一時停止。出会いなどの選択が出ていれば先に答えてから押す（選択中は再生ボタンが覆われる） */
async function pressPlay(page) {
  for (let i = 0; i < 5; i++) {
    while (await answerPending(page));
    try {
      await page.locator('[data-act="play"]').first().click({ timeout: 2000 });
      await settle(page);
      return;
    } catch { /* 押す直前に選択が出た */ }
  }
  throw new Error('再生ボタンを押せない');
}

/** シートの下にあるボタンも押す（自動進行の一時停止など） */
async function forceAct(page, act, arg) {
  await page.evaluate(([a, g]) => {
    const sel = g !== undefined ? `[data-act="${a}"][data-arg="${g}"]` : `[data-act="${a}"]`;
    document.querySelector(sel).click();
  }, [act, arg === undefined ? undefined : String(arg)]);
  await settle(page);
}

async function hudSavings(page) {
  const t = await page.locator('.hud-prof').innerText();
  return t.match(/貯金\s*([\-0-9,億万円]+)/)[1];
}

async function actionsLeft(page) {
  return Number((await page.locator('.actions-left strong').innerText()).trim());
}

/** 次に年齢が変わるまでの時間（ms）。選択・結果は答えながら待つ */
async function nextAgeChange(page, limit) {
  const a = await age(page);
  const t = Date.now();
  while ((await age(page)) === a && Date.now() - t < limit) {
    await answerPending(page);
    await page.waitForTimeout(50);
  }
  return (await age(page)) === a ? null : Date.now() - t;
}

async function noHorizontalScroll(page, label) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(w <= 375, `${label}: 横スクロールが発生（scrollWidth=${w}）`);
}

async function age(page) {
  return Number((await page.locator('.age').innerText()).replace(/\D/g, ''));
}

async function playLabel(page) {
  return (await page.locator('[data-act="play"]').innerText()).trim();
}

/** 自動進行中に出た選択（場面・イベント）は先頭の選択肢で答える */
async function answerPending(page) {
  if (await ackResult(page)) return true;
  const r = page.locator('.sheet [data-act="resolve"]:not([disabled])');
  if (await r.count()) {
    await r.first().click();
    await settle(page);
    return true;
  }
  return false;
}

function idbGet(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open('jinsei-nanshume', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('saves');
    req.onsuccess = () => {
      const g = req.result.transaction('saves').objectStore('saves').get('current');
      g.onsuccess = () => { req.result.close(); resolve(g.result || null); };
      g.onerror = () => reject(g.error);
    };
    req.onerror = () => reject(req.error);
  }));
}

function idbPut(page, rec) {
  return page.evaluate((rec) => new Promise((resolve, reject) => {
    const req = indexedDB.open('jinsei-nanshume', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('saves');
    req.onsuccess = () => {
      const t = req.result.transaction('saves', 'readwrite');
      t.objectStore('saves').put(rec, 'current');
      t.oncomplete = () => { req.result.close(); resolve(); };
      t.onerror = () => reject(t.error);
    };
    req.onerror = () => reject(req.error);
  }), rec);
}

(async () => {
  const { createRng, createScriptedRng } = await import('../src/engine/rng.js');
  const { generateBirth } = await import('../src/engine/birth.js');
  const G = await import('../src/engine/game.js');
  const { toJsonText } = await import('../src/engine/save.js');
  const { JOBS } = await import('../src/data/jobs.js');

  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}${BASE}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 375, height: 740 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jinsei-e2e-'));
  const shots = process.env.SHOTS_DIR;

  await page.goto(`${url}?seed=11`);
  await page.waitForSelector('.title');

  let firstName = '';
  await step('T02 出生画面 → 人生を開始（サブパス・幅375px）', async () => {
    await clickAct(page, 'new-life');
    await page.waitForSelector('[data-act="confirm-birth"]');
    await noHorizontalScroll(page, '出生画面');
    const texts = await page.locator('.screen').innerText();
    assert.match(texts, /世帯年収/);
    if (shots) await page.screenshot({ path: path.join(shots, 'birth.png'), fullPage: true });
    await clickAct(page, 'reroll');
    await clickAct(page, 'confirm-birth');
    await page.waitForSelector('.life');
    firstName = await page.locator('.hud .name').innerText();
    await noHorizontalScroll(page, '生活画面');
  });

  await step('T08 「次の年へ」の連打で年齢が二重に進まない', async () => {
    const age0 = Number((await page.locator('.age').innerText()).replace(/\D/g, ''));
    const btn = page.locator('[data-act="next-year"]');
    await btn.evaluate((el) => {
      el.click();
      el.click();
      el.click();
    });
    await settle(page);
    await closeSheets(page);
    const age1 = Number((await page.locator('.age').innerText()).replace(/\D/g, ''));
    assert.equal(age1, age0 + 1);
  });

  await step('T02 新しい出生で上書きをキャンセルすると元の人生を再開できる', async () => {
    await clickAct(page, 'menu');
    await clickAct(page, 'to-title');
    await clickAct(page, 'new-life');
    await clickAct(page, 'confirm-birth');
    await page.waitForSelector('.sheet [data-act="confirm-birth-ok"]');
    await clickAct(page, 'close-sheet'); // キャンセル
    await clickAct(page, 'to-title');
    await page.reload();
    await page.waitForSelector('.title');
    assert.match(await page.locator('.title .card').innerText(), new RegExp(firstName));
    await clickAct(page, 'continue');
    assert.equal(await page.locator('.hud .name').innerText(), firstName);
  });

  // 内定の返答待ちの保存データを作る（27歳・医療事務・看護師資格あり）
  let s = generateBirth(createRng(5));
  Object.assign(s.player, { age: 27, edu: 'vocational', quals: ['nurse'], workYears: 5, savings: 120 });
  const mc = JOBS.find((j) => j.id === 'medical_clerk');
  s.player.job = { jobId: mc.id, title: mc.title, baseSalary: 350, salary: 350, rank: 0, startAge: 22, yearsInJob: 5 };
  for (const f of s.family) f.age += 27;
  s.year = { actionsMax: 2, actionsLeft: 2, ledger: { start: 120, extras: [] }, listings: { age: 27, items: [{ id: 'L1', jobId: 'nurse', title: '看護師', salary: 500, applied: false }] }, actionLog: [] };
  s = G.performAction(s, s.rev, 'job_search', { listingId: 'L1' }, createScriptedRng([0]));
  const pendingFile = path.join(tmp, 'pending.json');
  fs.writeFileSync(pendingFile, toJsonText(s));
  const brokenFile = path.join(tmp, 'broken.json');
  fs.writeFileSync(brokenFile, toJsonText(s).slice(0, 300));

  await step('T09 JSON復元（上書き確認あり）→ 返答待ちのまま閉じて再開 → 承諾', async () => {
    await clickAct(page, 'menu');
    await clickAct(page, 'to-title');
    await page.setInputFiles('#import-file', pendingFile);
    await page.waitForSelector('.sheet [data-act="import-ok"]');
    await clickAct(page, 'import-ok');
    // 応募の結果（採用・採用確率）を先に表示し、確認すると内定の返事に進む
    await page.waitForSelector('.sheet .verdict');
    assert.match(await page.locator('.sheet').innerText(), /【看護師の採用結果】[\s\S]*内定が出ました[\s\S]*採用確率/);
    await clickAct(page, 'ack-result');
    await page.waitForSelector('.sheet [data-act="resolve"]');
    assert.match(await page.locator('.sheet').innerText(), /内定の返事/);
    if (shots) await page.screenshot({ path: path.join(shots, 'offer.png') });
    await page.reload();
    await page.waitForSelector('.title');
    await clickAct(page, 'continue');
    await page.waitForSelector('.sheet [data-act="resolve"]');
    assert.match(await page.locator('.sheet').innerText(), /看護師/);
    await clickAct(page, 'resolve', 'accept');
    await page.waitForSelector('.sheet .badge, .sheet h3');
    if (shots) await page.screenshot({ path: path.join(shots, 'result.png') });
    await closeSheets(page);
    assert.match(await page.locator('.hud').innerText(), /看護師/);
    assert.match(await page.locator('.hud').innerText(), /年収\s*500万円/);
  });

  await step('T09 破損ファイルを読み込んでも現在のデータは変わらない', async () => {
    await clickAct(page, 'menu');
    await clickAct(page, 'to-title');
    await page.setInputFiles('#import-file', brokenFile);
    await page.waitForSelector('.sheet');
    assert.match(await page.locator('.sheet').innerText(), /復元できません/);
    await closeSheets(page);
    await page.reload();
    await page.waitForSelector('.title');
    await clickAct(page, 'continue');
    assert.match(await page.locator('.hud').innerText(), /看護師/);
  });

  await step('求人・家計・人物・年表の各画面が375pxで横スクロールなし', async () => {
    await clickAct(page, 'action', 'job_search');
    await page.waitForSelector('.sheet [data-act="apply"]');
    await noHorizontalScroll(page, '求人');
    if (shots) await page.screenshot({ path: path.join(shots, 'jobs.png') });
    await closeSheets(page);
    for (const t of ['people', 'money', 'timeline', 'actions']) {
      await clickAct(page, 'tab', t);
      await noHorizontalScroll(page, t);
      if (shots) await page.screenshot({ path: path.join(shots, `tab-${t}.png`) });
    }
  });

  await step('T11 初回読込後、オフラインで再起動して遊べる（保存・再開・年表）', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // SW の制御下に入る
    await page.waitForSelector('.title');
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('.title');
    await clickAct(page, 'continue');
    const age0 = Number((await page.locator('.age').innerText()).replace(/\D/g, ''));
    await clickAct(page, 'action', 'rest');
    await closeSheets(page);
    await clickAct(page, 'next-year');
    for (let i = 0; i < 5 && (await page.locator('.sheet [data-act="resolve"]').count()); i++) {
      await page.locator('.sheet [data-act="resolve"]').first().click();
      await settle(page);
      await closeSheets(page);
    }
    await closeSheets(page);
    await clickAct(page, 'tab', 'timeline');
    assert.ok((await page.locator('.timeline li').count()) > 1);
    await page.reload();
    await page.waitForSelector('.title');
    await clickAct(page, 'continue');
    const age1 = Number((await page.locator('.age').innerText()).replace(/\D/g, ''));
    assert.equal(age1, age0 + 1);
    await context.setOffline(false);
  });

  await step('最後まで遊ぶと振り返り画面が表示される', async () => {
    let guard = 0;
    // 上限は無限ループを防ぐための安全装置（UAT3 023 で無職の年に内定の返事が加わり、1年あたりの操作が増えたため 150 → 300）
    while (!(await page.locator('.review').count()) && guard++ < 300) {
      if (await page.locator('.sheet [data-act="to-review"]').count()) {
        await clickAct(page, 'to-review');
        break;
      }
      if (await page.locator('.sheet [data-act="resolve"]:not([disabled])').count()) {
        await page.locator('.sheet [data-act="resolve"]:not([disabled])').first().click();
        await settle(page);
        continue;
      }
      if (await ackResult(page)) continue;
      if (await page.locator('.sheet [data-act="close-sheet"]').count()) {
        await page.locator('.sheet [data-act="close-sheet"]').first().click();
        await settle(page);
        continue;
      }
      await clickAct(page, 'next-year');
    }
    await page.waitForSelector('.review');
    const text = await page.locator('.review').innerText();
    assert.match(text, /享年/);
    assert.match(text, /自伝/);
    await noHorizontalScroll(page, '振り返り');
    if (shots) await page.screenshot({ path: path.join(shots, 'review.png'), fullPage: true });
  });


  await step('v1.1 自動進行: 再生・5倍速・一時停止・タブ切替中は進まず、戻ると再開（375px）', async () => {
    await clickAct(page, 'new-life');
    await clickAct(page, 'confirm-birth');
    if (await page.locator('.sheet [data-act="confirm-birth-ok"]').count()) await clickAct(page, 'confirm-birth-ok');
    await page.waitForSelector('.life');
    assert.equal(await playLabel(page), 'Ⅱ 一時停止', '新しい人生は自動で進み始める');
    await clickAct(page, 'speed', 5);
    assert.equal(await page.locator('[data-act="speed"][data-arg="5"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[data-act="speed"][data-arg="1"]').getAttribute('aria-pressed'), 'false');
    const a0 = await age(page);
    const t0 = Date.now();
    while ((await age(page)) < a0 + 3 && Date.now() - t0 < 9000) {
      await answerPending(page);
      await page.waitForTimeout(200);
    }
    assert.ok((await age(page)) >= a0 + 3, `操作なしで年齢が進む（${a0}→${await age(page)}）`);
    await noHorizontalScroll(page, '自動進行');
    await forceAct(page, 'play'); // 出会いなどの選択が出ていても一時停止できる
    while (await answerPending(page));
    assert.equal(await playLabel(page), '▶ 再生');
    const a1 = await age(page);
    await page.waitForTimeout(2500);
    assert.equal(await age(page), a1, '一時停止中は進まない');
    while ((await age(page)) < 5) {
      await clickAct(page, 'next-year');
      while (await answerPending(page));
      await closeSheets(page);
    }
    assert.ok(await page.locator('[data-act="policy"][data-arg="art"]').count(), '4歳から生活方針を選べる');
    await clickAct(page, 'policy', 'art');
    assert.equal(await page.locator('[data-act="policy"][data-arg="art"]').getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('[data-act="policy"][data-arg="art"]').innerText(), /✓/);
    if (shots) await page.screenshot({ path: path.join(shots, 'life-auto.png'), fullPage: true });
    await pressPlay(page);
    await clickAct(page, 'tab', 'people');
    const ap = await age(page);
    await page.waitForTimeout(1600);
    assert.equal(await age(page), ap, '他のタブを見ている間は進まない');
    await clickAct(page, 'tab', 'actions');
    assert.equal(await playLabel(page), 'Ⅱ 一時停止', 'タブを戻ると自動進行の状態を保っている');
    const t1 = Date.now();
    while ((await age(page)) === ap && Date.now() - t1 < 6000) { await answerPending(page); await page.waitForTimeout(150); }
    assert.ok((await age(page)) > ap, 'タブを戻ると再開する');
    await pressPlay(page);
    assert.equal(await playLabel(page), '▶ 再生');
    await clickAct(page, 'tab', 'timeline');
    await noHorizontalScroll(page, '年表');
    if (shots) await page.screenshot({ path: path.join(shots, 'timeline.png') });
    await clickAct(page, 'tab', 'actions');
  });

  await step('v1.1 画面を隠すと進まず保存し、戻ると元の状態で再開する', async () => {
    await pressPlay(page);
    const before = (await idbGet(page)).savedAt;
    await page.waitForTimeout(20);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(400);
    const after = (await idbGet(page)).savedAt;
    assert.notEqual(after, before, '隠したときに保存される');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await settle(page);
    assert.equal(await playLabel(page), 'Ⅱ 一時停止', '隠す前の再生状態を保つ');
    await closeSheets(page);
    await pressPlay(page);
    assert.equal(await playLabel(page), '▶ 再生');
  });

  await step('v1.1 家族が亡くなった年はお知らせで止まり、確認すると自動進行を再開する', async () => {
    let d = generateBirth(createRng(21));
    Object.assign(d.player, { age: 40, edu: 'high', savings: 300 });
    d.player.stats.health = 90;
    for (const f of d.family) f.age = 115;
    d.year = { actionsMax: 1, actionsLeft: 1, ledger: { start: 300, extras: [] }, listings: null, actionLog: [] };
    const f = path.join(tmp, 'elder.json');
    fs.writeFileSync(f, toJsonText(d));
    await clickAct(page, 'menu');
    await clickAct(page, 'to-title');
    await page.setInputFiles('#import-file', f);
    await clickAct(page, 'import-ok');
    await page.waitForSelector('.life');
    await clickAct(page, 'speed', 5);
    await pressPlay(page);
    const t0 = Date.now();
    const trace = [];
    while (!(await page.locator('.sheet:has-text("大切なお知らせ")').count()) && Date.now() - t0 < 15000) {
      trace.push(`${await age(page)}:${await page.locator('.sheet').count()}:${await playLabel(page)}`);
      await answerPending(page);
      await page.waitForTimeout(200);
    }
    assert.ok(await page.locator('.sheet:has-text("大切なお知らせ")').count(), 'お知らせが出る: ' + trace.slice(0, 30).join(' '));
    const txt = await page.locator('.sheet').innerText();
    assert.match(txt, /亡くなった/);
    assert.match(txt, /死因：/);
    assert.match(txt, /閉じると自動進行を再開します/);
    if (shots) await page.screenshot({ path: path.join(shots, 'important-stop.png') });
    const a0 = await age(page);
    await page.waitForTimeout(1500);
    assert.equal(await age(page), a0, 'お知らせを表示している間は進まない');
    await clickAct(page, 'close-sheet');
    assert.equal(await playLabel(page), 'Ⅱ 一時停止', '確認後も自動進行の状態を保つ');
    const t1 = Date.now();
    while ((await age(page)) === a0 && Date.now() - t1 < 6000) { await answerPending(page); await page.waitForTimeout(150); }
    assert.ok((await age(page)) > a0, '確認後に自動進行を再開する');
    await forceAct(page, 'play');
    assert.equal(await playLabel(page), '▶ 再生', '一時停止を維持');
    while (await answerPending(page));
    await closeSheets(page);
    await clickAct(page, 'tab', 'timeline');
    await clickAct(page, 'tl-filter', 'family');
    assert.ok(await page.locator('.timeline li.tl-family').count(), '家族の出来事を年表に保存（灰色）');
    if (shots) await page.screenshot({ path: path.join(shots, 'timeline-family.png') });
    await clickAct(page, 'tab', 'actions');
  });

  const H = await import('./helpers.js');
  const { enrollSchool } = await import('../src/engine/school.js');
  async function importState(state, name) {
    const f = path.join(tmp, name);
    fs.writeFileSync(f, toJsonText(state));
    await forceAct(page, 'menu');
    await clickAct(page, 'to-title');
    await page.setInputFiles('#import-file', f);
    await clickAct(page, 'import-ok');
    await page.waitForSelector('.life');
  }

  await step('001 自動進行中の大学受験: 結果（合否・合格確率）を必ず表示し、再読み込みしても抽選し直さない', async () => {
    let e = H.adultState({ age: 17, savings: 0, edu: 'middle' });
    enrollSchool(e, 'high');
    e.player.school.yearsDone = 2;
    e = G.advanceYear(e, e.rev, createRng(1), H.NO_RANDOM);
    assert.equal(e.pending.type, 'after_high');
    await importState(e, 'exam.json');
    await forceAct(page, 'play');
    assert.equal(await playLabel(page), 'Ⅱ 一時停止');
    await page.waitForSelector('.sheet [data-act="resolve"]');
    // UAT3 015：区分・学部・学費の負担方法を選ぶ画面を経て受験する
    await clickAct(page, 'resolve', 'university');
    await page.waitForSelector('.sheet [data-act="resolve-univ"]');
    const tu = await page.locator('.sheet').innerText();
    for (const w of ['難関国立大学', '私立医学部', '海外大学', '合格確率', '年間学費', '卒業までの学費', '本人の負担', '関連する職業', 'ほかの進路を選ぶ']) assert.ok(tu.includes(w), w);
    await noHorizontalScroll(page, '大学の受験画面');
    await page.selectOption('.sheet select[data-univ="univ_private"][data-field="major"]', 'law');
    await page.waitForFunction(() => document.querySelector('.sheet select[data-univ="univ_private"][data-field="major"]')?.value === 'law');
    await page.selectOption('.sheet select[data-univ="univ_private"][data-field="plan"]', 'loan');
    await page.waitForFunction(() => document.querySelector('.sheet select[data-univ="univ_private"][data-field="plan"]')?.value === 'loan');
    if (shots) await page.screenshot({ path: path.join(shots, 'univ-exam.png') });
    await clickAct(page, 'resolve-univ', 'univ_private');
    await page.waitForSelector('.sheet .verdict');
    const t1 = await page.locator('.sheet').innerText();
    assert.match(t1, /【私立大学受験の結果】/);
    assert.match(t1, /合格しました|残念ながら、不合格でした/);
    assert.match(t1, /合格確率：\d+％/);
    assert.match(t1, /次に取れる行動/);
    await noHorizontalScroll(page, '結果');
    if (shots) await page.screenshot({ path: path.join(shots, 'exam-result.png') });
    const a0 = await age(page);
    await page.waitForTimeout(1500);
    assert.equal(await age(page), a0, '結果を確認するまで進まない');
    await page.reload();
    await page.waitForSelector('.title');
    await clickAct(page, 'continue');
    await page.waitForSelector('.sheet .verdict');
    assert.equal(await page.locator('.sheet .verdict').innerText(), await page.locator('.sheet .verdict').innerText());
    const t2 = await page.locator('.sheet').innerText();
    assert.equal(t2.match(/抽選の出目 \d+/)[0], t1.match(/抽選の出目 \d+/)[0], '同じ結果を表示（再抽選なし）');
    const failed = /不合格/.test(t1);
    await clickAct(page, 'ack-result');
    if (failed) {
      await page.waitForSelector('.sheet [data-act="resolve-univ"]');
      assert.ok(!(await page.locator('.sheet [data-act="resolve-univ"][data-arg="univ_private"]').count()), '不合格の大学は選び直しの候補にない');
      await clickAct(page, 'resolve', 'back');
      await page.waitForSelector('.sheet [data-arg="work"]');
      assert.match(await page.locator('.sheet').innerText(), /高校卒業後の進路/);
      await clickAct(page, 'resolve', 'work');
    }
    assert.equal(await page.locator('.sheet .verdict').count(), 0);
  });

  await step('010/011 大学生の表示（所属・学部・アルバイト、無職と出さない）と、卒業の通知で自動進行が止まり確認で再開', async () => {
    const { jobById } = await import('../src/data/jobs.js');
    let e = H.adultState({ age: 19, savings: 300, edu: 'high' });
    enrollSchool(e, 'university', '入学した', { rng: createRng(3) });
    const j = jobById('part_time');
    e.player.job = { jobId: j.id, title: j.title, baseSalary: j.salary, salary: j.salary, rank: 0, startAge: 19, yearsInJob: 0 };
    await importState(e, 'univ.json');
    const hud = await page.locator('.hud-prof').innerText();
    assert.match(hud, /所属\s*大学1年生/);
    assert.match(hud, /学部\s*\S+学部/);
    assert.match(hud, /アルバイト\s*\S+/);
    assert.ok(!hud.includes('無職'), hud);
    await noHorizontalScroll(page, '大学生のHUD');
    if (shots) await page.screenshot({ path: path.join(shots, 'uat2-student.png') });

    // 小学6年の年末 → 卒業の通知（中学校生活を始める）
    let k = generateBirth(createRng(21));
    const r = createRng(22);
    while (k.player.age < 11) {
      k = G.advanceYear(k, k.rev, r, H.NO_RANDOM);
      while (k.notices?.length) k = G.acknowledgeNotice(k, k.rev, k.notices[0].id);
      while (k.pending) k = G.resolvePending(k, k.rev, k.pending.id, k.pending.options.find((o) => !o.disabled).id, r, H.NO_RANDOM);
    }
    assert.equal(k.player.school.id, 'elementary');
    k.player.school.yearsDone = 5;
    await importState(k, 'elem.json');
    await forceAct(page, 'speed', 5);
    await forceAct(page, 'play');
    await page.waitForSelector('.sheet [data-act="ack-notice"]', { timeout: 15000 });
    const nt = await page.locator('.sheet').innerText();
    assert.match(nt, /【小学校を卒業しました！】/);
    assert.match(nt, /中学校生活を始める/);
    const a0 = await age(page);
    await page.waitForTimeout(1500);
    assert.equal(await age(page), a0, '通知を確認するまで進まない');
    if (shots) await page.screenshot({ path: path.join(shots, 'uat2-grad-notice.png') });
    await clickAct(page, 'ack-notice');
    await closeSheets(page);
    assert.match(await page.locator('.hud-prof').innerText(), /中学校1年生/);
    assert.ok(await nextAgeChange(page, 8000), '確認後に自動進行を再開する');
    await forceAct(page, 'play');
    await forceAct(page, 'speed', 1);
    while (await answerPending(page));
    await closeSheets(page);
  });

  await step('012 幼少期の候補（【N歳のあなた】）は再読み込みしても変わらない', async () => {
    let k = generateBirth(createRng(31));
    const r = createRng(32);
    while (k.player.age < 8) {
      k = G.advanceYear(k, k.rev, r, H.NO_RANDOM);
      while (k.notices?.length) k = G.acknowledgeNotice(k, k.rev, k.notices[0].id);
      while (k.pending) k = G.resolvePending(k, k.rev, k.pending.id, k.pending.options.find((o) => !o.disabled).id, r, H.NO_RANDOM);
    }
    await importState(k, 'kid.json');
    assert.match(await page.locator('.kid-head').innerText(), /【8歳のあなた】今年は何をして過ごす？/);
    const ids = () => page.$$eval('.acts [data-act="action"]', (xs) => xs.map((x) => x.dataset.arg).filter((a) => a.startsWith('kid:')));
    const before = await ids();
    assert.ok(before.length >= 4 && before.length <= 6, `候補 ${before.length}個`);
    await page.reload();
    await page.waitForSelector('.title');
    await clickAct(page, 'continue');
    await page.waitForSelector('.life');
    assert.deepEqual(await ids(), before, '再読み込みで抽選し直さない');
    await noHorizontalScroll(page, '幼少期の行動');
    if (shots) await page.screenshot({ path: path.join(shots, 'uat2-kid.png') });
  });

  await step('013 恋愛の状況表示・人物の分類と詳細（出会いの記録なしは「記録なし」）', async () => {
    const { createPerson, addAcquaintance, startDating } = await import('../src/engine/romance.js');
    const e = H.adultState({ age: 28, savings: 300 });
    const rr = createRng(41);
    const a = createPerson(e, rr, { encounterId: 'workplace' });
    addAcquaintance(e, a);
    startDating(e, a);
    e.player.age = 30;
    const b = createPerson(e, rr);
    delete b.metVia; delete b.metAge;
    e.people.push({ ...b, status: 'friend' });
    await importState(e, 'people.json');
    assert.match(await page.locator('.hud-prof').innerText(), /交際中（交際3年目）/);
    await clickAct(page, 'tab', 'people');
    const t = await page.locator('.tab-body').innerText();
    assert.match(t, /配偶者・恋人/);
    assert.match(t, /友人/);
    assert.ok(!/気になる人\n/.test(t), '空の分類は出さない');
    await clickAct(page, 'person', a.id);
    const d1 = await page.locator('.sheet').innerText();
    assert.match(d1, /職場/);
    assert.match(d1, /交際期間\s*2年/);
    await noHorizontalScroll(page, '人物の詳細');
    if (shots) await page.screenshot({ path: path.join(shots, 'uat2-person.png') });
    await clickAct(page, 'close-sheet');
    await clickAct(page, 'person', b.id);
    assert.match(await page.locator('.sheet').innerText(), /記録なし/);
    await clickAct(page, 'close-sheet');
    await clickAct(page, 'tab', 'actions');
  });

  await step('002/003/005/006 旅行: 費用を確認→キャンセルで変化なし→国内旅行→行動0回の案内→自動再開', async () => {
    const e = H.adultState({ age: 30, savings: 100, job: JOBS.find((j) => j.id === 'office_clerk') });
    e.year.actionsLeft = 1;
    e.year.actionsMax = 2;
    await importState(e, 'travel.json');
    const sav0 = await hudSavings(page);
    // 確認画面（費用・現在の貯金・実行後の貯金・期待効果）→ キャンセル
    await clickAct(page, 'action', 'brand');
    const tb = await page.locator('.sheet').innerText();
    for (const w of ['費用', '現在の貯金', '実行後の貯金', '期待効果']) assert.ok(tb.includes(w), w);
    await clickAct(page, 'close-sheet');
    await clickAct(page, 'action', 'travel');
    const close = page.locator('.sheet [data-act="close-sheet"]').first();
    const box = await close.boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 740 && box.height >= 44, `× 閉じるがスクロールなしで押せる（${JSON.stringify(box)}）`);
    assert.match(await page.locator('.sheet').innerText(), /国内旅行（10万円）[\s\S]*海外旅行（50万円）[\s\S]*旅行をやめる/);
    await noHorizontalScroll(page, '旅行の選択');
    if (shots) await page.screenshot({ path: path.join(shots, 'travel-options.png') });
    await clickAct(page, 'close-sheet');
    assert.equal(await hudSavings(page), sav0, 'キャンセルでは支払わない');
    assert.equal(await actionsLeft(page), 1, 'キャンセルでは行動回数を使わない');
    // 国内旅行
    await clickAct(page, 'action', 'travel');
    await clickAct(page, 'do-option', 'domestic');
    await page.waitForSelector('.sheet [data-act="ack-result"]');
    const tr = await page.locator('.sheet').innerText();
    assert.match(tr, /行き先/);
    assert.match(tr, /今年の行動は終了しました/);
    for (const l of ['▶ 自動進行を再開', '次の年へ', '← 生活画面に戻る']) assert.ok(tr.includes(l), l);
    if (shots) await page.screenshot({ path: path.join(shots, 'travel-result.png') });
    await clickAct(page, 'ack-result', 'back');
    assert.equal(await actionsLeft(page), 0);
    assert.equal(await hudSavings(page), '90万円');
    await clickAct(page, 'show-done');
    assert.match(await page.locator('.tab-body').innerText(), /今年の行動は終了しました/);
    if (shots) await page.screenshot({ path: path.join(shots, 'actions-done.png'), fullPage: true });
    await clickAct(page, 'tab', 'money');
    assert.match(await page.locator('.tab-body').innerText(), /支出の履歴[\s\S]*国内旅行（/);
    if (shots) await page.screenshot({ path: path.join(shots, 'money.png'), fullPage: true });
    await clickAct(page, 'tab', 'timeline');
    assert.match(await page.locator('.timeline').innerText(), /国内旅行で/);
    await clickAct(page, 'tab', 'actions');
    // 行動0回でも「自動進行を再開」で進む
    const a0 = await age(page);
    await pressPlay(page);
    const dt = await nextAgeChange(page, 7000);
    assert.ok(dt !== null && (await age(page)) > a0, '行動0回から自動進行で次の年へ');
  });

  await step('004 速度 1倍/2倍/5倍 の間隔と、タイマーの重複がないこと', async () => {
    // 再生中に速度を何度も切り替えてもタイマーは1つ
    for (const n of [1, 5, 2, 1, 2]) await forceAct(page, 'speed', n);
    await nextAgeChange(page, 7000);
    const g2 = await nextAgeChange(page, 7000);
    assert.ok(g2 !== null && g2 >= 2200, `2倍速の間隔（約2.5秒）: ${g2}ms`);
    await forceAct(page, 'speed', 1);
    await nextAgeChange(page, 9000);
    const g1 = await nextAgeChange(page, 9000);
    assert.ok(g1 !== null && g1 >= 4600, `1倍速の間隔（約5秒）: ${g1}ms`);
    await forceAct(page, 'speed', 5);
    await nextAgeChange(page, 5000);
    const g5 = await nextAgeChange(page, 5000);
    assert.ok(g5 !== null && g5 >= 750 && g5 < 4000, `5倍速の間隔（約1秒）: ${g5}ms`);
    await forceAct(page, 'play');
    while (await answerPending(page));
    await closeSheets(page);
    const a = await age(page);
    await page.waitForTimeout(2000);
    assert.equal(await age(page), a, '一時停止後は進まない');
  });

  await step('v1.1 v1.0の保存データ（IndexedDB）を読み込み、版2で保存し直す', async () => {
    const v1 = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'v1.json'), 'utf8'));
    await idbPut(page, v1);
    await page.reload();
    await page.waitForSelector('.title');
    assert.match(await page.locator('.title .card').innerText(), new RegExp(v1.life.player.name));
    await clickAct(page, 'continue');
    await page.waitForSelector('.life');
    assert.equal(await page.locator('.hud .name').innerText(), v1.life.player.name);
    assert.equal(await age(page), v1.life.player.age);
    assert.equal(await playLabel(page), '▶ 再生', '再開直後は勝手に進まない');
    const raw0 = await idbGet(page);
    assert.equal(raw0.version, 1, '読み込んだだけでは上書きしない');
    await clickAct(page, 'next-year');
    while (await answerPending(page));
    await closeSheets(page);
    const raw = await idbGet(page);
    assert.equal(raw.life.schema, 2);
    assert.equal(raw.life.policy, 'balance');
    assert.equal(raw.life.player.stats.art, 50);
    assert.equal(raw.life.player.age, v1.life.player.age + 1);
    assert.deepEqual(raw.life.timeline.slice(0, v1.life.timeline.length), v1.life.timeline, '年表は消えない');
    await noHorizontalScroll(page, 'v1データ');
  });

  await step('UAT3 019/020 資格（分類ごと・受験）と趣味（分類ごと・始める・やめる）、家計の趣味費用', async () => {
    const e = H.adultState({ age: 30, savings: 200, job: JOBS.find((j) => j.id === 'office_clerk') });
    e.year.actionsLeft = 2;
    e.year.actionsMax = 2;
    await importState(e, 'uat3.json');
    await clickAct(page, 'action', 'qual');
    await page.waitForSelector('.sheet [data-act="qual-cat"]');
    let t = await page.locator('.sheet').innerText();
    assert.ok(t.includes('TOEIC') && !t.includes('日商簿記1級'), '最初は語学だけを表示');
    await clickAct(page, 'qual-cat', 'acct');
    await page.waitForSelector('.sheet [data-arg="boki3:exam"]');
    t = await page.locator('.sheet').innerText();
    for (const w of ['日商簿記1級', '公認会計士', '★', '受験料', '関連する仕事', '見送る']) assert.ok(t.includes(w), w);
    await noHorizontalScroll(page, '資格の画面');
    if (shots) await page.screenshot({ path: path.join(shots, 'quals.png') });
    await clickAct(page, 'do-qual', 'boki3:exam');
    await page.waitForSelector('.sheet [data-act="ack-result"]');
    assert.match(await page.locator('.sheet').innerText(), /日商簿記3級の試験の結果/);
    await clickAct(page, 'ack-result');
    await clickAct(page, 'action', 'hobby');
    await page.waitForSelector('.sheet [data-act="opt-cat"]');
    await clickAct(page, 'opt-cat', 'sport');
    await page.waitForSelector('.sheet [data-arg="running"]');
    t = await page.locator('.sheet').innerText();
    for (const w of ['新しい趣味を始める', 'ランニング', 'ゴルフ', '効果', '実行後の貯金', 'キャンセル']) assert.ok(t.includes(w), w);
    await noHorizontalScroll(page, '趣味の画面');
    if (shots) await page.screenshot({ path: path.join(shots, 'hobby.png') });
    await clickAct(page, 'do-option', 'running');
    await page.waitForSelector('.sheet [data-act="ack-result"]');
    await clickAct(page, 'ack-result', 'back');
    assert.match(await page.locator('.hud-prof').innerText(), /ランニング（1年目）/);
    await clickAct(page, 'tab', 'money');
    t = await page.locator('.tab-body').innerText();
    assert.match(t, /1年間の趣味の費用/);
    await noHorizontalScroll(page, '家計の画面');
    if (shots) await page.screenshot({ path: path.join(shots, 'money-hobby.png'), fullPage: true });
    await clickAct(page, 'cancel-contract', 'running');
    await clickAct(page, 'cancel-contract-ok');
    await page.waitForFunction(() => !document.querySelector('[data-act="cancel-contract"]'));
    await clickAct(page, 'tab', 'actions');
  });

  await step('UAT3 022/023 奨学金の繰上返済・返還の見込み（猶予の累計）と、自動の就職活動の内定の返事（375px）', async () => {
    const e = H.adultState({ age: 24, savings: 300, edu: 'bachelor' });
    e.player.loan = { balance: 80, borrowed: 600, repay: 40, repaid: 520, deferYears: 3 };
    e.year.actionsLeft = 2;
    e.year.actionsMax = 2;
    await importState(e, 'uat3-loan.json');
    await clickAct(page, 'tab', 'money');
    let t = await page.locator('.tab-body').innerText();
    for (const w of ['奨学金（貸与）の残高', '今年の返還の見込み', '返還猶予', '3年／10年', '純資産']) assert.ok(t.includes(w), w);
    await noHorizontalScroll(page, '家計の画面（奨学金）');
    if (shots) await page.screenshot({ path: path.join(shots, 'money-loan.png'), fullPage: true });
    await clickAct(page, 'tab', 'actions');
    await clickAct(page, 'action', 'loan_prepay');
    await page.waitForSelector('.sheet [data-act="do-option"]');
    t = await page.locator('.sheet').innerText();
    for (const w of ['奨学金を繰上返済する', '10万円を返す', '50万円を返す', '残りの80万円をすべて返す', '実行後の貯金']) assert.ok(t.includes(w), w);
    assert.ok(!t.includes('100万円を返す'), '残高（80万円）を超える金額は出さない');
    await noHorizontalScroll(page, '繰上返済の画面');
    if (shots) await page.screenshot({ path: path.join(shots, 'loan-prepay.png') });
    await clickAct(page, 'do-option', 'all');
    await page.waitForSelector('.sheet [data-act="ack-result"]');
    assert.match(await page.locator('.sheet').innerText(), /すべて返し終えた/);
    await clickAct(page, 'ack-result');
    await clickAct(page, 'tab', 'money');
    assert.match(await page.locator('.tab-body').innerText(), /完済/);
    await clickAct(page, 'tab', 'actions');
    // 自動の就職活動で内定が出た年（エンジンで作った状態を読み込む）
    let offer = null;
    for (let seed = 1; seed <= 50 && !offer; seed++) {
      const a = H.adultState({ age: 25, savings: 300 });
      const y = G.advanceYear(a, a.rev, createRng(seed), { routine: true, forceSurvive: true });
      if (y.pending?.type === 'job_offer' && y.pending.ctx.auto) offer = y;
    }
    assert.ok(offer, '自動の就職活動で内定が出る状態');
    await importState(offer, 'uat3-autojob.json');
    await page.waitForSelector('.sheet [data-act="resolve"][data-arg="accept"]');
    t = await page.locator('.sheet').innerText();
    for (const w of ['内定の返事', '仕事を探して', '内定確率', '承諾する', '辞退する']) assert.ok(t.includes(w), w);
    await noHorizontalScroll(page, '内定の返事');
    if (shots) await page.screenshot({ path: path.join(shots, 'auto-job-offer.png') });
    await clickAct(page, 'resolve', 'accept');
    await page.waitForFunction(() => !document.querySelector('.sheet [data-act="resolve"]'));
  });

  await step('ページエラーがない', async () => {
    assert.deepEqual(errors, []);
  });

  await browser.close();
  server.close();
  const ng = results.filter((r) => r[0] === 'NG');
  console.log(`\n${results.length - ng.length}/${results.length} passed`);
  process.exit(ng.length ? 1 : 0);
})();
