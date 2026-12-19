# 第三者データの出典とライセンス

## World Population Prospects 2024（出生国の抽選に使う年間出生数）

- 出典: United Nations, Department of Economic and Social Affairs, Population Division (2024). *World Population Prospects 2024*. https://population.un.org/wpp/
- 入手経路: R パッケージ wpp2024（https://github.com/PPgp/wpp2024）
- ライセンス: Creative Commons Attribution 3.0 IGO（CC BY 3.0 IGO）。全文は `data-raw/WPP2024_LICENSE.txt`
- 加工: 2023年の国・地域別の出生数を抽出し、千人単位を人単位の整数に変換した。手順は `docs/DATA.md`。国連はこのゲームを承認・推奨していない。
- 所得区分は、同じパッケージの `UNlocations.txt` の集計コードを使った。

## i18n-iso-countries（国名の日本語表記）

- `data-raw/names_ja.json` と `src/data/countries.js` の日本語国名は、npm パッケージ i18n-iso-countries（https://github.com/michaelwittig/node-i18n-iso-countries）の日本語データをもとに作り、一部を通称に変えた。
- ライセンス: MIT License

```
The MIT License (MIT)

Copyright (c) 2016 widdix GmbH

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

```

## 地名・職業・遊び・場面の一覧（v1.1 開発版から取り込み・出典確認中）

- `src/data/jpList.js`（都道府県・市区町村名）、`src/data/worldList.js`（国内の地域名）、`src/data/jobsList.js`、`src/data/kidsList.js`、`src/data/eventsList.js` は、v1.1 開発版（ChatGPT で作成）から取り込んだ。
- 地名一覧の出典とライセンスは未確認。公開前に確認し、ここに記載すること。
- 市区町村別の出生数は使っていない（統計データ未取得）。出生地の抽選方法は `src/data/birthplaceRules.js` を参照。
