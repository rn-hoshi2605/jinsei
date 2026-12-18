// sw.js の事前キャッシュ一覧と版（内容のハッシュ）を更新する: node tools/build_sw.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = ['./', 'index.html', 'styles.css', 'manifest.webmanifest'];
const walk = (d) => readdirSync(join(root, d)).flatMap((f) => {
  const p = join(d, f);
  return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
});
files.push(...walk('src').filter((f) => f.endsWith('.js')), ...walk('icons').filter((f) => f.endsWith('.png')));
const hash = createHash('sha256');
for (const f of files.slice(1)) hash.update(f).update(readFileSync(join(root, f)));
const version = hash.digest('hex').slice(0, 12);
const sw = readFileSync(join(root, 'sw.js'), 'utf8')
  .replace(/const VERSION = '.*?';/, `const VERSION = '${version}';`)
  .replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = ${JSON.stringify(files.map((f) => f.split('\\').join('/')), null, 2)};`);
writeFileSync(join(root, 'sw.js'), sw);
console.log(`sw.js: ${files.length} files, version ${version}`);
