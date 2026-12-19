// 開発版のテストプレイ用ビルドを作る（本番の GitHub Pages には使わない）。
// 実行: node tools/build_preview.mjs <出力フォルダ>
//
// 本番との違い（出力フォルダのコピーだけを書き換える。src/ は変更しない）:
//   - 保存先の IndexedDB 名を 'jinsei-nanshume-preview' にする（本番の保存データと別）
//   - IndexedDB が使えない環境（埋め込み表示の制限など）では、タブを閉じるまでのメモリ保存に切り替える
//   - 画面上部に「開発版テスト」の帯と、元にしたコミットを表示する
//   - Service Worker・PWA の登録はしない（manifest を外し、sw.js を含めない）
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2];
if (!out) throw new Error('出力フォルダを指定してください');

const git = (cmd) => execSync(`git ${cmd}`, { cwd: ROOT }).toString().trim();
const commit = git('rev-parse --short HEAD');
const branch = git('rev-parse --abbrev-ref HEAD');
const dirty = git('status --porcelain -- src index.html styles.css') !== '';

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ['styles.css', 'icons', 'src']) cpSync(join(ROOT, f), join(out, f), { recursive: true });

function patch(file, pairs) {
  const p = join(out, file);
  let s = readFileSync(p, 'utf8');
  for (const [from, to] of pairs) {
    if (!s.includes(from)) throw new Error(`${file}: 置換元が見つかりません: ${from}`);
    s = s.replace(from, to);
  }
  writeFileSync(p, s);
}

// 保存先を本番と分け、IndexedDB が使えないときはメモリに保存する
patch('src/ui/storage.js', [
  ["const DB_NAME = 'jinsei-nanshume';", "const DB_NAME = 'jinsei-nanshume-preview'; // テストプレイ用（本番とは別）"],
  ['export function readRaw() {', 'function idbReadRaw() {'],
  ['export async function writeState(state) {', 'async function idbWriteState(state) {'],
  ['export function clearSave() {', 'function idbClearSave() {'],
]);
writeFileSync(join(out, 'src/ui/storage.js'), readFileSync(join(out, 'src/ui/storage.js'), 'utf8') + `
// ── テストプレイ用: IndexedDB が使えないときはメモリ保存（タブを閉じると消える）
let memory = null;
export let storageMode = 'indexeddb';
async function tryIdb(fn, fallback) {
  if (storageMode === 'memory') return fallback();
  try {
    return await fn();
  } catch (e) {
    storageMode = 'memory';
    document.documentElement.dataset.storage = 'memory';
    return fallback();
  }
}
export function readRaw() {
  return tryIdb(idbReadRaw, () => memory);
}
export function writeState(state) {
  return tryIdb(() => idbWriteState(state), () => {
    memory = serialize(state);
    return memory.savedAt;
  });
}
export function clearSave() {
  return tryIdb(idbClearSave, () => { memory = null; });
}
`);

// Service Worker は登録しない
patch('src/ui/app.js', [["if ('serviceWorker' in navigator && location.protocol !== 'file:') {", 'if (false) { // テストプレイ版では登録しない']]);

const label = `開発版テスト ${branch} @ ${commit}${dirty ? '（未コミットの変更あり）' : ''}`;
writeFileSync(join(out, 'index.html'), `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>人生、何周目？ 開発版テスト</title>
<meta name="claude:search" content="人生シミュレーションゲーム「人生、何周目？」の開発版（v1.1）をテストプレイするページ。出生国と家庭が抽選され、日常は自動で進み、生活方針や大切な選択を自分で決めながら0歳から人生の終わりまで遊ぶ。スマートフォン向けの縦長の画面。">
<link rel="icon" href="icons/icon-192.png" type="image/png">
<link rel="stylesheet" href="styles.css">
<style>
.preview-bar{background:#8a3b12;color:#fff;font-size:13px;line-height:1.4;padding:6px 12px;padding-top:calc(6px + env(safe-area-inset-top,0px));text-align:center}
.preview-bar span{display:none}
html[data-storage=memory] .preview-bar span{display:inline}
</style>
</head>
<body>
<div class="preview-bar" role="note">${label}・保存は本番と別<span>・この表示環境では端末に保存できないため、タブを閉じるとデータは消えます</span></div>
<main id="app"><p class="loading">読み込み中…</p></main>
<noscript><p class="loading">このゲームを遊ぶにはJavaScriptを有効にしてください。</p></noscript>
<script type="module" src="src/ui/app.js"></script>
</body>
</html>
`);
console.log(`${out}: ${label}`);
