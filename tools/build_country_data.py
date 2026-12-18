#!/usr/bin/env python3
"""国データ（src/data/countries.js）を生成する。

入力:
  data-raw/wpp2024_births_2023.csv  … 国連 WPP 2024 から抽出した国・地域レベルの年間出生数（千人）
  data-raw/names_ja.json            … 国連 M49 コード → 日本語表示名

使い方:
  python3 tools/build_country_data.py

抽出元（wpp2024 R パッケージの data/misc1dt.rda と data/UNlocations.txt）からの
抽出手順は docs/DATA.md に記載。
"""
import csv
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data-raw", "wpp2024_births_2023.csv")
NAMES = os.path.join(ROOT, "data-raw", "names_ja.json")
OUT = os.path.join(ROOT, "src", "data", "countries.js")

JAPAN = "392"

# 所得区分ごとのゲーム用簡易係数（日本 = 1.0）。実際の統計値ではない。
TIER_COEF = {
    "high": {"income": 1.0, "cost": 1.0},
    "upper_middle": {"income": 0.38, "cost": 0.48},
    "lower_middle": {"income": 0.18, "cost": 0.28},
    "low": {"income": 0.08, "cost": 0.16},
    # 国連データに所得区分が付いていない地域。中位の係数を仮置きし、一覧に明記する。
    "none": {"income": 0.38, "cost": 0.48},
}


def main():
    names = json.load(open(NAMES, encoding="utf-8"))
    included, excluded = [], []
    with open(SRC, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            code = row["country_code"]
            if row["births"] in ("", "NA", "nan"):
                excluded.append({"code": code, "nameEn": row["name"], "reason": "WPP 2024 に2023年の出生数推計がないため除外（ゼロや均等配分で補完しない）"})
                continue
            if code not in names:
                sys.exit(f"日本語名がありません: {code} {row['name']}")
            births = round(float(row["births"]) * 1000)
            if births <= 0:
                sys.exit(f"出生数が正ではありません: {code}")
            included.append({
                "code": code,
                "nameJa": names[code],
                "nameEn": row["name"],
                "area": row["area_name"],
                "region": row["reg_name"],
                "incomeGroup": row["income_group"],
                "births": births,
                "coef": TIER_COEF[row["income_group"]],
            })
    included.sort(key=lambda c: (c["code"] != JAPAN, c["nameJa"]))
    overseas = [c for c in included if c["code"] != JAPAN]
    meta = {
        "source": "United Nations, Department of Economic and Social Affairs, Population Division (2024). World Population Prospects 2024.",
        "sourceUrl": "https://population.un.org/wpp/",
        "distribution": "wpp2024 R package (https://github.com/PPgp/wpp2024) data/misc1dt.rda, data/UNlocations.txt",
        "license": "CC BY 3.0 IGO",
        "variable": "births (annual number of live births)",
        "baseYear": 2023,
        "unit": "人（元データは千人単位。1000倍して整数に丸めた）",
        "selection": "UNlocations の location_type = 4（国・地域レベル）のみ。地域合計は含めない。",
        "excluded": excluded,
        "countryCount": len(included),
        "overseasCount": len(overseas),
        "overseasBirthsTotal": sum(c["births"] for c in overseas),
        "coefNote": "所得・物価係数は国連の所得区分に基づくゲーム用の近似値（日本=1.0）。実際の統計値ではない。",
        "tierCoef": TIER_COEF,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("// このファイルは tools/build_country_data.py で生成される。直接編集しない。\n")
        f.write("export const COUNTRY_META = ")
        json.dump(meta, f, ensure_ascii=False, indent=1)
        f.write(";\n\nexport const COUNTRIES = [\n")
        for c in included:
            f.write(" " + json.dumps(c, ensure_ascii=False, separators=(",", ":")) + ",\n")
        f.write("];\n")
    print(f"{len(included)} 件（海外 {len(overseas)} 件）、除外 {len(excluded)} 件 → {OUT}")


if __name__ == "__main__":
    main()
