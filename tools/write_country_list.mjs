// docs/COUNTRIES.md（対象一覧と実数）を生成する: node tools/write_country_list.mjs
import { writeFileSync } from 'node:fs';
import { COUNTRIES, COUNTRY_META } from '../src/data/countries.js';
import { countryProbabilities } from '../src/engine/birth.js';

const probs = countryProbabilities();
const rows = [...COUNTRIES].sort((a, b) => b.births - a.births);
const pct = (p) => (p * 100).toFixed(p >= 0.001 ? 3 : 5);
let md = `# 出生国・地域の一覧と抽選確率\n\nこのファイルは tools/write_country_list.mjs で生成される。\n\n`;
md += `- 出典: ${COUNTRY_META.source} ${COUNTRY_META.sourceUrl}\n- 基準年: ${COUNTRY_META.baseYear}年（推計値）／変数: ${COUNTRY_META.variable}\n- 単位: ${COUNTRY_META.unit}\n- 収録: ${COUNTRY_META.countryCount}件（海外${COUNTRY_META.overseasCount}件、海外の出生数合計 ${COUNTRY_META.overseasBirthsTotal.toLocaleString('en-US')}人）\n`;
md += `- 除外: ${COUNTRY_META.excluded.map((x) => `${x.nameEn}（コード${x.code}）— ${x.reason}`).join('／')}\n\n`;
md += `| # | 国・地域 | 英語名（国連） | M49 | 年間出生数（人） | 出現確率（％） | 所得区分 |\n|---:|---|---|---:|---:|---:|---|\n`;
rows.forEach((c, i) => {
  md += `| ${i + 1} | ${c.nameJa} | ${c.nameEn} | ${c.code} | ${c.births.toLocaleString('en-US')} | ${pct(probs.get(c.code))} | ${c.incomeGroup} |\n`;
});
writeFileSync(new URL('../docs/COUNTRIES.md', import.meta.url), md);
console.log(`${rows.length} rows`);
