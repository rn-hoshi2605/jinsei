"""市区町村別出生数（人口動態統計）から src/data/jpBirths.js を作る。

入力: data-raw/jp_births_2025/NN_<統計表ID>.csv（e-Stat からダウンロードしたCSV、Shift_JIS）
  厚生労働省「人口動態統計」令和7年 中巻 総覧 第2表
  「人口動態総覧（件数），都道府県・市部－郡部－保健所－市区町村別」
出力: src/data/jpBirths.js  { '都道府県|市区町村': 出生数 }
  地名は src/data/jpList.js の表記に合わせる。対応しない行・地名は標準出力に一覧を出す（推定で補わない）。

実行: python3 tools/build_jp_births.py
"""
import csv
import glob
import io
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data-raw', 'jp_births_2025')
OUT = os.path.join(ROOT, 'src', 'data', 'jpBirths.js')


# 統計と jpList.js で字体が異なる地名（全国地方公共団体コードで同一と確認）
CODE_ALIASES = {
    '04302': '七ケ宿町',  # 統計: 七ヶ宿町
    '39405': '梼原町',  # 統計: 檮原町
}


def load_jp_list():
    text = open(os.path.join(ROOT, 'src', 'data', 'jpList.js'), encoding='utf-8').read()
    return json.loads(text[text.index('{'):text.rindex('}') + 1])


def read_rows(path):
    data = open(path, 'rb').read().decode('cp932')
    rows = list(csv.reader(io.StringIO(data)))
    m = re.search(r'[（(](\d\d)([^）)]+?)[）)]', rows[1][0])
    return m.group(2), rows


def births(v):
    v = v.strip()
    return 0 if v in ('-', '') else int(v)


def main():
    jp = load_jp_list()
    weights, unmatched_rows, total_by_pref = {}, [], {}
    for path in sorted(glob.glob(os.path.join(RAW, '*.csv'))):
        pref, rows = read_rows(path)
        names = set(jp.get(pref, []))
        for r in rows:
            head = r[0].replace('\u3000', ' ').strip()
            if re.match(rf'^\d\d {pref}$', head):
                total_by_pref[pref] = births(r[1])
            m = re.match(r'^(\d{5})(.+)$', head)  # 5桁 = 全国地方公共団体コード（検査数字なし）
            if not m:
                continue  # 都道府県計・市部・郡部・保健所（4桁）の行
            code, name = m.group(1), m.group(2).strip()
            name = CODE_ALIASES.get(code, name)
            if name in names:
                weights[f'{pref}|{name}'] = births(r[1])
            else:
                unmatched_rows.append(f'{pref} {code} {name} {births(r[1])}')
    missing = [f'{p}|{n}' for p, ns in jp.items() for n in ns if f'{p}|{n}' not in weights]
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// 市区町村別の出生数（人）。自動生成: tools/build_jp_births.py\n')
        f.write('// 出典: 政府統計の総合窓口(e-Stat)（https://www.e-stat.go.jp/）、厚生労働省「人口動態統計」令和7年（2025年） 中巻 総覧 第2表を加工して作成。\n')
        f.write('// 加工: 47都道府県の表から市区町村（5桁コードの行）の出生数を抜き出し、jpList.js の地名に対応づけた。\n')
        f.write('export default ' + json.dumps(weights, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'対応した市区町村: {len(weights)} / jpList {sum(len(v) for v in jp.values())}')
    print(f'出生数合計（対応分）: {sum(weights.values())}  都道府県計の合計: {sum(total_by_pref.values())}')
    print(f'統計にあるが jpList にない行: {len(unmatched_rows)}')
    for x in unmatched_rows:
        print('  ', x)
    print(f'jpList にあるが統計にない地名: {len(missing)}')
    for x in missing:
        print('  ', x)


if __name__ == '__main__':
    main()
