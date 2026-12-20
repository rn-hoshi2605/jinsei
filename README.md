# 人生、何周目？（v1.1 開発版）

生まれる場所や家庭は選べない。同じ境遇からでも、選んだ行動と偶然の出会いによって、違う人生を歩める。0歳から人生の終わりまで遊ぶ、スマートフォン向けのシミュレーションゲーム（日本語の静的Webアプリ）。

- 出生国は国連 WPP 2024 の年間出生数で抽選する（日本50％／海外50％、236の国・地域）
- v1.1: 日常は自動で進む（1倍・2倍・5倍・一時停止）。4歳から生活方針（学習・運動・交流・芸術・バランス）を選び、大切な選択や家族の死去などで自動的に止まる
- v1.1: 日本生まれの出生地は、市区町村別の出生数（厚生労働省「人口動態統計」令和7年）に比例して抽選する（[docs/V11_DEV.md](docs/V11_DEV.md)）
- 受験・採用・昇進・告白・プロポーズなどの挑戦では、成功確率を整数％で先に表示し、その値で1回だけ抽選する
- 年収・結婚・学歴を点数にしない。最後に、実際に起きた出来事だけから年表と自伝を作る
- 端末内（IndexedDB）に自動保存する。JSONでバックアップ・復元できる。初回読込後はオフラインでも遊べる
- アカウント、サーバー、外部API、外部画像は使わない

## 遊び方（ローカル）

```bash
npm run serve
```

ブラウザで http://localhost:8000/ を開く。ビルドの手順はない。

## 公開とアップデート（GitHub Pages）

`main` ブランチに push すると、GitHub Actions（`.github/workflows/deploy.yml`）が次の順に処理する。

1. `npm test` を実行する。失敗したら公開しない。
2. `tools/build_sw.mjs` で Service Worker のキャッシュ版（ファイル内容のハッシュ）を更新する。
3. アプリ本体（`index.html`、`styles.css`、`manifest.webmanifest`、`sw.js`、`icons/`、`src/`）だけを GitHub Pages に公開する。

初回だけ、リポジトリの Settings → Pages で Source を「GitHub Actions」にする。

利用者の端末では、次に開いたときに新しい Service Worker が入り、古いファイルのキャッシュだけを削除する。保存データ（IndexedDB）は削除しない。保存形式を変えるときは、`src/engine/save.js` の `SAVE_VERSION` を上げ、`MIGRATIONS` に旧版からの変換を追加すること。

## テスト

```bash
npm test           # 受け入れ条件 T01〜T10、規則、v1.1 の追加分の単体テスト
npm run test:e2e   # 画面の受け入れテスト（Playwright と Chromium が必要）
node tools/simulate.mjs 1000   # 1,000人生のバランス確認（平均寿命・進学率・結婚率など。docs/V11_UAT2.md 参照）
```

結果と未確認事項は [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md)（v1.0）と [docs/V11_DEV.md](docs/V11_DEV.md)（v1.1）にある。URL に `?seed=123` を付けると、乱数を固定して遊べる（テスト用）。

## 構成

| パス | 内容 |
|---|---|
| `index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `icons/` | アプリの外枠、PWA、オフライン対応 |
| `src/data/` | 国・職業・学校・行動・イベントの定義と、v1.1 のルール表（`routineRules.js`・`jobCategories.js`・`birthplaceRules.js`）。IDは保存データから参照されるので変更しない |
| `src/engine/` | 判定と進行（画面から独立。乱数は引数で受け取る） |
| `src/ui/` | 画面の描画、操作、IndexedDB への保存 |
| `tests/` | 自動テスト |
| `tools/` | 国データ・市区町村別出生数・アイコン・Service Worker の生成スクリプト |
| `data-raw/` | 国連データから抽出した元データとライセンス、e-Stat からダウンロードした人口動態統計のCSV |
| `docs/` | [データの出典と加工の記録](docs/DATA.md)、[国の一覧と確率](docs/COUNTRIES.md)、[テスト結果](docs/TEST_RESULTS.md)、[v1.1 開発記録](docs/V11_DEV.md) |

## 暫定仕様（要件「暫定」の実装値）

- 年に1回の任意行動と生活方針による自動進行。年末のランダムイベントは0〜1件で、同じイベントは2年続けて起きない
- 求人は一度に3件。見るだけなら回数を使わず、応募で1回使う。少なくとも1件は応募できる求人が出る
- 税は500万円まで10％、超えた分は20％。単身の生活費は200万円（日本・郊外が基準で、係数を掛ける）。夫婦の生活費は単身の1.6倍で、収入の比で分担する（25〜75％）
- 収入がなく貯金がマイナスの成人には、公的な生活支援（120万円×係数）が出る。65歳からは年金
- 交際・結婚は同時に1人まで。結婚しても相手の資産は移らない
- 保存形式の版は2。旧版からの変換は `src/engine/save.js` の `MIGRATIONS` に追加する

## データの出典

詳しくは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

United Nations, Department of Economic and Social Affairs, Population Division (2024). *World Population Prospects 2024*（CC BY 3.0 IGO）。日本の市区町村別出生数は、政府統計の総合窓口(e-Stat)、厚生労働省「人口動態統計」を加工して作成。詳しくは [docs/DATA.md](docs/DATA.md)。所得・物価の係数はゲーム用の近似値。職業・金額・確率はゲーム用の架空値。
