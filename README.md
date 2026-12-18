# 唐揚げ、山盛り！

箸で唐揚げを一つずつ大皿に置き、皿に残せた個数を競う3Dブラウザゲーム。ポップなアニメ調の見た目に、重力・摩擦・衝突で山が傾き崩れる物理を組み合わせている。

## 自宅PCで起動する

Git、Python 3（ローカル配信用）、Node.js（テスト用。Node 24で確認）が必要。遊ぶ・テストするだけなら npm install、ビルド、APIキーは不要（OGP 画像を作り直すときだけ `npm install` する）。

```sh
git clone https://github.com/chozo/karaage-yamamori.git
cd karaage-yamamori
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

ブラウザで <http://127.0.0.1:8080/> を開く。ESモジュールを使うので、`index.html` をファイルとして直接開かず、HTTP経由で起動する。Claude Codeなどで作業する場合は、このリポジトリを開いてまず本READMEと `tests/` を読む。

## 操作とルール

- **タイトル画面**：開くと、唐揚げをうず高く積んだ大皿が皿ごと回り、「人生の幸せとは山盛りの唐揚げだ」とタイトルが重なる。「はじめる」で開始、「遊び方」で説明、最高記録も表示する。大皿をスワイプすると回転が止まって見回せる。視差効果を減らす設定では回さない。
- **見る**：3D画面をスワイプ／ドラッグ。横方向は360°、縦方向は横寄りからほぼ真上まで見回せる。
- **狙う**：操作欄のミニ皿をタップ／ドラッグ。ミニ皿は視点と同じ向きで、照準の輪が接地点の目安。スマホ縦向きでは左に大きなミニ皿、右に操作ボタン。視点が変わっても箸は画面右から伸びる。
- **置く**：「唐揚げを回す」で45°ずつ向きを調整し、「置く」で手放す。揺れの判定中は次を置けない。PCでは矢印キーで置く位置、WASDで視点、Q/Eで回転、スペースで置く。
- **得点**：安定して盛り付け、皿に残っている個数。以前置いた唐揚げが後から落ちれば、その分も得点から引かれる。
- **ミス**：落ちた1個につき1ミス。同時に複数落ちても個数分を数える。2ミスまでは皿に残った山のまま続行。3ミスで終了。
- **結果**：「〇〇個を盛り付け達成！」と紙吹雪が出て、皿と山が反時計回りに回る。スワイプ中は自動回転が止まり、指を離すと再開。「もう一皿」でリセット、「タイトルへ戻る」でタイトル画面へ（ページは読み直さない）。視差効果を減らす設定では紙吹雪と自動回転を省略する。最高記録と消音はブラウザ内に保存。

## ファイルと調整ポイント

| ファイル | 役割 |
| --- | --- |
| `dist/index.html`、`dist/style.css` | スマホ縦横の操作欄、ミニ皿の大きさ、結果画面と紙吹雪 |
| `dist/game.mjs` | 入力、ゲーム進行、得点・ミスの表示、効果音、結果の回転速度 |
| `dist/rules.mjs` | ミス上限、落下の重複防止、配置高さ、揺れが収まったかの判定 |
| `dist/physics.mjs` | Rapierによる120Hz固定ステップの剛体処理。皿の半径、摩擦、落下判定、唐揚げごとの凸形状 |
| `dist/view.mjs` | WebGL描画とCanvas 2Dフォールバック（同じ3Dモデルを投影）。箸、視点、ポップ調の配色 |
| `dist/title-pile.mjs` | タイトル画面と OGP 画像の「うず高く積んだ唐揚げの山」のデータ（54個）。`npm run title-pile`（`tools/make-title-pile.mjs`）で作り直す |
| `tests/*.test.mjs` | 物理、配置と採点、タイトル画面からの開始、結果画面の操作と再挑戦・タイトルへの復帰の回帰テスト |
| `public/favicon.svg`、`public/ogp.png` | favicon と OGP 画像（1200×630）の原本。配信用に `dist/` へ同じファイルをコピーしている |
| `tools/promo/` | 告知動画の台本・見た目・曲・撮影（`npm run promo`） |
| `tools/build-dist.mjs`、`wrangler.jsonc` | 公開用ファイルの生成と Cloudflare Workers の設定 |
| `tools/ogp/make-ogp.mjs`、`tools/ogp/scene.html` | OGP 画像の生成（`npm run ogp`）と、その背景の山盛りの場面 |

`dist/` が配信用ルートであり、直接編集するソース。外部CDNへのアクセスは不要。Rapier 0.19.3のWASM同梱版とライセンス表記は `dist/vendor/` に収録。GitHubから自動配信は行わない。公開は下の「公開（Cloudflare Workers）」の手順で行う。

## 公開（Cloudflare Workers）

公開URLは <https://game.chozo.net/karaage-yamamori/>。Worker 名は `karaage-yamamori` で、`game.chozo.net/karaage-yamamori` と `game.chozo.net/karaage-yamamori/*` のルートだけを受け持つ（workers.dev は使わない）。設定は `wrangler.jsonc`。

```sh
npm install
npm run deploy
```

`npm run build`（`tools/build-dist.mjs`）が `build/` を空にしてから、`dist/` の中身と `public/` の favicon・OGP 画像を `build/karaage-yamamori/` にコピーし、それを `wrangler deploy` で公開する。`dist/` は消さない。`build/` は生成物なので Git に入れない。末尾のスラッシュが無い `/karaage-yamamori` は `/karaage-yamamori/` に転送される。2026-12-17 に初めて公開し、公開URLで本体・`favicon.svg`・`ogp.png` が取れること、1個置けることを確認した。

## favicon と OGP 画像

`public/` が原本で、配信用に `dist/favicon.svg`・`dist/ogp.png` へ同じファイルをコピーしている（このゲームにはビルドが無いため）。公開時は `https://game.chozo.net/karaage-yamamori/favicon.svg` と `.../ogp.png` で取れる想定で、`dist/index.html` の OGP メタタグもこの URL を指す。

- `public/favicon.svg`：こげ茶の角丸の地に、白い皿と唐揚げ一個。16px でも皿と唐揚げが見分けられることを確認済み。
- `public/ogp.png`（1200×630）：ピンクの大皿に唐揚げをうず高く積み、箸で次の一個を運んでいる場面を右に、キャッチコピー「人生の幸せとは山盛りの唐揚げだ」・タイトル・遊び方・公開 URL を左に重ねたもの。

OGP 画像を作り直すときは、リポジトリのルートで次を実行する（初回だけ `npm install`。インストール済みの Google Chrome を使う）。`public/ogp.png` を作り直し、favicon とあわせて `dist/` にコピーする。

```sh
npm install
npm run ogp
```

背景は `tools/ogp/scene.html` が、タイトル画面と同じ山のデータ（`dist/title-pile.mjs`）を `dist/view.mjs` で描く。山は `tools/make-title-pile.mjs` が作る。普通に遊ぶと唐揚げは転がり落ちてここまで高く積めないので、段ごとに唐揚げを落として物理で落ち着かせ、落ち着いた段を固定してから次の段を積む演出にしている（54個、山の高さ約2.9）。物理は時計に頼らず決まった回数だけ進めるので、毎回同じ山になる。低めの視点で撮るとテーブルの奥の暗い背景が山の後ろに見えるため、カードではその部分を透明にして淡いピンクを見せている（タイトル画面では `view.render` の `sky` で同じ色にしている）。段の構成は `make-title-pile.mjs` の `LAYERS`、カード上の場面の大きさと位置は `make-ogp.mjs` の `SCENE_SCALE`・`SCENE_X`・`SCENE_Y` で変えられる。山を作り直したら `npm run ogp` も実行する。`public/` の画像を手で差し替えた場合も、`dist/` に同じファイルを置く。

## 告知動画

縦型（1080×1920、30fps、約30秒）の告知動画を、実際のゲーム画面を1コマずつ撮って作る。ポップな曲（`tools/promo/make-bgm.mjs` が一から合成。外部の音源は使っていない）とゲームの効果音を重ね、音量は -14 LUFS にそろえる。

```sh
npm install
npm run promo                       # 撮影して ../video/ に書き出す（数分）
PROMO_EVERY=15 npm run promo        # 確認用: 15コマおきの一覧画像だけ作る
PROMO_ENCODE_ONLY=1 npm run promo   # 撮り直さずに音と書き出しだけやり直す
```

- 出力はアプリのフォルダの隣の `../video/`（`karaage-yamamori-promo.mp4`、表紙 `-promo-cover.jpg`、2秒おきの一覧 `-promo-sheet.jpg`、途中ファイル `work/`）。動画はリポジトリに入れない。
- 台本は `tools/promo/scenario.js`。うず高い山盛りと「人生の幸せとは山盛りの唐揚げだ」→ タイトル → ミニ皿をなぞって「置く」（指の印つき）→ 土台づくり（早送り）→ スワイプでお皿を回し、角度を変えてすき間を確かめてから置く → 高く積む → また回して眺める → 端に置いてこぼす → 3ミスで結果 → エンドカード、の順。指の操作は `window.__game` の `touchDown` / `touchMove` / `touchUp` を通し、本物のタッチと同じ処理で動かす。見た目は `tools/promo/promo.css`、曲は `make-bgm.mjs`（ヘ長調、BPM150）。
- 撮影は `dist/game.mjs` の `window.__game`（`manual` / `step` / `state` / `aim` / `drop` / `turn` / `view` / `drainEvents` / `audio` など）を通す。ボタンや操作と同じ関数を呼ぶだけで、遊び方・見た目は変えていない。物理は `step(dt)` の積み重ねだけで進むので、同じ台本なら毎回同じ展開になる。

## テストと最後の仕上げ

```sh
node --test tests/*.test.mjs
```

自動テスト14件合格（タイトル画面の追加後も）。Chromeではスマホ相当の縦390×760、縦320×568、横667×375でレイアウトを確認。スマホ実機での操作確認済み（2026-12-18）。

実機で確認するなら、まず以下の一周を試す。

1. ミニ皿だけをなぞって狙いが動くことと、大皿だけをスワイプして視点が変わることを確認する。縦横どちらでも「置く」に届くか見る。
2. 中心に1個置いてから端を狙ってこぼす。1・2ミスで操作が戻り、3ミスで終了すること、皿に残った数と結果が合うことを確認する。
3. 結果をスワイプし、画面端で指を離しても回転と紙吹雪が続くことを確認。「もう一皿」でミスと皿がリセットされ、最高記録は残ることを見る。

## ライセンス

[MIT License](./LICENSE)（Copyright (c) 2026 chozo）です。改変・再配布・商用利用ができます。利用するときは、著作権表示とライセンス文を残してください。

物理演算に [Rapier](https://rapier.rs/)（`@dimforge/rapier3d-compat` 0.19.3、Apache License 2.0）を使っています。ライセンス文は `dist/vendor/rapier.LICENSE.txt` と `dist/vendor/rapier.NOTICE.txt` にあります。グラフィックはコードで描画し、効果音と告知動画の BGM は一から合成しています。外部の画像・フォント・音源は使っていません。

「唐揚げ、山盛り！」「chozo」の名前やロゴを、作者が関わっているように見える形で使わないでください。
