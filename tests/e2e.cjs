// ブラウザでの受け入れテスト（T02/T08/T09/T11 の画面部分）。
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

async function closeSheets(page) {
  for (let i = 0; i < 8; i++) {
    const c = page.locator('.sheet [data-act="close-sheet"]');
    if (await c.count()) {
      await c.first().click();
      await settle(page);
    } else break;
  }
}

async function noHorizontalScroll(page, label) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(w <= 375, `${label}: 横スクロールが発生（scrollWidth=${w}）`);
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
    assert.match(await page.locator('.hud').innerText(), /年収500万円/);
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
    while (!(await page.locator('.review').count()) && guard++ < 150) {
      if (await page.locator('.sheet [data-act="to-review"]').count()) {
        await clickAct(page, 'to-review');
        break;
      }
      if (await page.locator('.sheet [data-act="resolve"]:not([disabled])').count()) {
        await page.locator('.sheet [data-act="resolve"]:not([disabled])').first().click();
        await settle(page);
        continue;
      }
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

  await step('ページエラーがない', async () => {
    assert.deepEqual(errors, []);
  });

  await browser.close();
  server.close();
  const ng = results.filter((r) => r[0] === 'NG');
  console.log(`\n${results.length - ng.length}/${results.length} passed`);
  process.exit(ng.length ? 1 : 0);
})();
