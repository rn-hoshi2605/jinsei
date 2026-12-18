# データの出典と加工の記録

## 出生国（要件 B01）

| 項目 | 内容 |
|---|---|
| 出典 | United Nations, Department of Economic and Social Affairs, Population Division (2024). *World Population Prospects 2024*. https://population.un.org/wpp/ |
| 入手経路 | 国連人口部が公開している R パッケージ `wpp2024`（https://github.com/PPgp/wpp2024、版 1.1-3）の `data/misc1dt.rda`（列 `births`）と `data/UNlocations.txt` |
| 配布条件 | Creative Commons Attribution 3.0 IGO（CC BY 3.0 IGO）。全文は `data-raw/WPP2024_LICENSE.txt`。アプリの「設定・データについて」に出典を表示 |
| 変数 | 年間出生数（annual number of live births）。人口・出生率・合計特殊出生率では代用していない |
| 基準年 | 2023年（WPP 2024 の推計値として最新の年。2024年以降は将来推計なので使わない） |
| 単位 | 元データは千人。1000倍して整数（人）に丸めて同梱 |
| 対象 | `UNlocations.txt` の `location_type = 4`（国・地域レベル）の237件。世界・大陸・所得区分などの地域合計は含めないので、二重計上はない |
| 除外 | Holy See（バチカン、M49 336）: 2023年の出生数の値がないため除外。ゼロや均等配分では補完していない |
| 収録数 | 236件（日本＋海外235件） |
| 一覧 | 全件の出生数と出現確率は [COUNTRIES.md](COUNTRIES.md) |

### 抽選方法

1. 日本 50％、海外 50％で抽選する。
2. 海外の場合は、日本を除く235件の出生数に比例して抽選する。国 i の全体での出現確率は `0.5 × 出生数_i ÷ 海外出生数の合計`。

### 再生成の手順

```bash
# 1. wpp2024 パッケージから抽出（Python + pyreadr）
git clone --depth 1 https://github.com/PPgp/wpp2024.git
python3 -c "
import pyreadr, pandas as pd
m = list(pyreadr.read_r('wpp2024/data/misc1dt.rda').values())[0]
loc = pd.read_csv('wpp2024/data/UNlocations.txt', sep='\t', dtype=str, keep_default_na=False)
cc = loc[loc.location_type == '4'].copy()
def tier(r):
    for code, t in [('1503','high'),('1502','upper_middle'),('1501','lower_middle'),('1500','low')]:
        if r['agcode_%s000' % code] != '-1': return t
    return 'none'
cc['income_group'] = cc.apply(tier, axis=1)
d = m[m.year == 2023].copy(); d['country_code'] = d.country_code.astype(int).astype(str)
cc[['country_code','name','area_name','reg_name','income_group']].merge(d[['country_code','births']], on='country_code', how='left').to_csv('data-raw/wpp2024_births_2023.csv', index=False)
"
# 2. アプリ用データと一覧を生成
python3 tools/build_country_data.py
node tools/write_country_list.mjs
node tools/build_sw.mjs
```

日本語の国名（`data-raw/names_ja.json`）は、npm パッケージ `i18n-iso-countries` の日本語名を M49 コードで対応づけて作った。そのうえで、長い正式名を通称に直した（中国、ロシア、イランなど）。また、ISO コードのないコソボは手で追加した。

## 所得・物価の係数（要件 B02）

国ごとの差は、国連の所得区分（`UNlocations.txt` の集計コード 1500〜1503）に基づく **ゲーム用の近似係数** で表す。実際の統計値ではない。

| 所得区分 | 所得係数 | 物価係数 |
|---|---:|---:|
| 高所得（日本・スイスなど） | 1.00 | 1.00 |
| 上位中所得 | 0.38 | 0.48 |
| 下位中所得（ケニアなど） | 0.18 | 0.28 |
| 低所得 | 0.08 | 0.16 |
| 区分なし（13地域） | 0.38 | 0.48（中位を仮置き） |

国内の地域（都市部・郊外・地方都市・農村）ごとの補正は `src/data/world.js` にある。同じ職種でも、給与と生活費が係数に連動して変わる。

## 架空の値

職業・年収・学費・確率・イベントは、すべてゲーム用の架空値（`src/data/*.js`）。寿命判定は全地域共通の式で、国別の補正は行っていない（`src/engine/mortality.js`）。
