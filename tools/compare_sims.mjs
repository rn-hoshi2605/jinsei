// シミュレーション結果（tools/simulate.mjs の --csv）を並べて比較表を作る（UAT3 バランス調整で作成）。
// 使い方: node tools/compare_sims.mjs 出力.csv 出力.md 名前1=結果1.csv 名前2=結果2.csv ...
import fs from 'node:fs';

const [csvOut, mdOut, ...inputs] = process.argv.slice(2);
const parseCsv = (text) => text.replace(/^\ufeff/, '').trim().split('\n').map((line) => {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
});
const versions = inputs.map((arg) => {
  const [name, file] = arg.split('=');
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  const head = rows[0];
  return { name, patterns: head.slice(2, -1), rows: Object.fromEntries(rows.slice(1).map((r) => [r[0], r])) };
});
const patterns = versions.at(-1).patterns;
const keys = [];
for (const v of versions) for (const k of Object.keys(v.rows)) if (!keys.includes(k)) keys.push(k);
const label = (k) => versions.map((v) => v.rows[k]?.[1]).find(Boolean);
const denom = (k) => versions.map((v) => v.rows[k]?.at(-1)).find(Boolean);
const PCT = /^(high|univ|tier_|univ_grad|loan_rate|loan_paid|dated|married|divorce|negative|death_|live_|health_hobby_rate|employment)/;
const fmt = (k, v) => {
  if (v === undefined || v === '') return '—';
  const n = Number(v);
  if (PCT.test(k) && !/^(loan_max|loan_end)/.test(k)) return `${(n * 100).toFixed(1)}％`;
  if (/^(lifespan|first_marriage|met|quals|hobbies|prompts|idle_years)/.test(k)) return n.toFixed(2);
  return Math.round(n).toLocaleString('ja-JP');
};
const esc = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const lines = [['key', 'metric', 'pattern', ...versions.map((v) => v.name), 'denominator'].map(esc).join(',')];
for (const k of keys) patterns.forEach((p, i) => lines.push([k, label(k), p, ...versions.map((v) => v.rows[k]?.[2 + i] ?? ''), denom(k)].map(esc).join(',')));
fs.writeFileSync(csvOut, `\ufeff${lines.join('\n')}\n`);
let md = '';
for (const k of keys) {
  md += `| ${label(k)} | ${patterns.map((p, i) => versions.map((v) => fmt(k, v.rows[k]?.[2 + i])).join(' → ')).join(' | ')} |\n`;
}
fs.writeFileSync(mdOut, `| 指標（${versions.map((v) => v.name).join(' → ')}） | ${patterns.join(' | ')} |\n|---|${patterns.map(() => '---').join('|')}|\n${md}`);
console.log(`${keys.length} 指標`);
