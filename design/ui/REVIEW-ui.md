# UI・演出トラック レビュー（`ui-track`）

- 対象ブランチ：`ui-track`（`~/Workspace/snare-mimic-ui`）
- 確認した資料・実装：`design/REQUEST-7-ui-track.md`、`design/ui/UI-TRACK.md`、12案画像（`design/ui/*.webp`）、画面の写し13枚（`design/ui/shots/*.png`）、`index.html`、`style.css`、`js/fx.js`、`js/game.js`、`playtest/ROUND1.md`
- 実機相当の動作確認：`python3 -m http.server` 配信下で Playwright（Chromium / `--autoplay-policy=no-user-gesture-required` / touch 有効）により `390×844`、`390×664`（`devices['iPhone 13']`）、`320×568`、`320×480`、`prefers-reduced-motion: reduce` を実タップ・自動演奏で検証。

---

## 全体所見

- **良い点**
  - 二色刷りライブポスター調のタイトル（[title.png](shots/title.png)）、`repeating-conic-gradient` のラグ表現を持つスネアパッド、斜めの朱帯で開演する最終ステージ導入（[final-intro.png](shots/final-intro.png)）、二重枠の合格スタンプ（[cleared.png](shots/cleared.png)）と8小節掃引（[all-clear.png](shots/all-clear.png)）まで世界観が一貫しており、無難な整頓に留まらない個性がある。
  - `countin-play` 中のパッド色を本番より落とした点（`style.css` L89）は、`ROUND1.md` 指摘3（フライング誘発）の視覚的緩和としても効いている。
  - タップ応答を遅らせない設計が徹底されている。`pointerdown` の実測処理時間は `0.10〜0.40 ms`（`reduced-motion` 時も `0.20〜0.40 ms`）で、4枚の固定 `.impact` レイヤーを `requestAnimationFrame`＋WAAPI（`opacity` / `transform`）のみで動かすため音声スケジュールや描画を阻害しない。
  - 複数案の比較（4場面×3案の計12枚）と `UI-TRACK.md` の選定理由は妥当。ただし「打撃 A（同心円）」は、比較スケッチ（[strike-a.webp](strike-a.webp)）の暗い赤茶打面を前提にしていたため、実装の明るい朱色打面（`--skin: #ff5938`）でコントラストが落ちている点にギャップが残っている。

---

## 指摘一覧

### 1. [必須] 通常打・ゴースト・装飾音（前打音）の打撃表現が弱く、強弱の見分けと叩いた快感が乏しい
- **どこで何が問題か**：`style.css` L97-102、`js/fx.js` L13-18、実写（[strike-normal.png](shots/strike-normal.png)・[strike-ghost.png](shots/strike-ghost.png)・[strike-grace.png](shots/strike-grace.png) および Stage 2 実タップ確認）。
  - **アクセント打（`.impact.accent`）** は面全体が明るく閃き外輪も出て気持ちいい一方、残る3種の差と手応えが弱い。
  - **通常打（`.impact.normal`）**：`.pad.live` の朱色（`#ff5938`）の上で `border: 3px solid #FF7D63`（`--bright`）＋内向き影だけのため、静止時との明度差が小さく、`strike-normal.png` でも実タッチ直後でも「輪が広がった」感がほとんど視認できない。
  - **ゴースト（`.impact.ghost`）**：`inset: 25%` の淡いグラデーション（`#ffd4b1a6`）が中央の `TAP` 文字の背後に隠れ、連打中にまず目に入らない。
  - **前打音（`.impact.grace`）**：上縁の `3px` の弧を `85 ms` しか出さないため、フラム／ドラッグ／ラフの連続時に「前打音が入った」反応として知覚しづらい。また `js/fx.js` L75 で非ライブ時の誤タップも `'grace'` レイヤー（強度 `0.38`）を流用しており、装飾音と意味が混ざる。
- **どう直すか**：
  - `.pad.live` の朱色に対して同系色の `#FF7D63` に頼らず、生成り寄り（`#FFF3DC`〜`#FFD4B1`）の高コントラスト色を使う（または通常時 `.pad.live` の `--skin` をわずかに深め、打撃側の輝度差を確保する）。
  - `normal` は外周へ抜ける輪（`border`＋外向きグロー、または外縁の短いフラッシュ）と打面の軽い反応をはっきりさせ、`ghost` は `TAP` 文字に埋もれない位置（文字を囲む細輪や中央からの明瞭な小波紋）へ調整する。
  - `grace` は持続時間を `120〜140 ms` 程度に延ばし、上縁の弧を太く（`4〜5px`＋発光）して視認性を上げる。非ライブ時タップは減光リングなど別表現（例：`normal` を低不透明度・別色相で出す等）に分離する。

### 2. [必須] お手本中（`LISTEN.`）に拍の脈動がなく、モデル打撃の光も暗すぎて身体感が出ない
- **どこで何が問題か**：`js/fx.js` L67-72、`style.css` L66-71・L103-105、実写（[listen.png](shots/listen.png) および Stage 2 のお手本発音時確認）。
  - `REQUEST-7-ui-track.md` と `ROUND1.md` 指摘1で求められていた「拍・アクセントに合わせた脈動」が、`fx.beat({ index, barHead, mode })` で見出し右の極小ランプ（`10〜15px × 5px` の `.beat-lamps`）の点灯切り替えだけに留まっており、`barHead` や `mode` も使われていない。大面積を占めるパッド側は完全に静止したままになる。
  - お手本の発音を示す `fx.modelHit()` も、`#game[data-phase="listen"] .impact` で色を `#d99377` に落とし、`accent` も極薄（`#ff8a661f`＋暗い影 `#402c26`）に抑えているため、暗い灰色の `WAIT` パッド上で通常打・ゴースト・アクセントの違いがほぼ見分けられない。
- **どう直すか**：
  - `fx.beat({ index, barHead, mode })` を使い、`listen` 中（特に `barHead === true` の1拍目）にパッドの外周リムや背景ハロー（`.pad-area` / `.pad` の影や縁）を拍に合わせて軽く脈動させる（`prefers-reduced-motion: reduce` 時は明度差のみ）。
  - `#game[data-phase="listen"] .impact` の輝度を上げ、暗い `WAIT` 打面の上でもアクセント（二重輪＋明るい面）／通常（明瞭な輪）／ゴースト（小さな淡光）／前打音（上縁の弧）を聴覚と同期して追える明るさに調整する。

### 3. [必須] カウントイン見出し（`LISTEN IN` / `GET READY`）が標準的なスマホ高さ（`390×664` 等）で上下に見切れる
- **どこで何が問題か**：`style.css` L60-64・L162-164（`ROUND1.md` 指摘5の未解消箇所）。
  - Playwright で確認したところ、`390×664`（`devices['iPhone 13']` の表示高さ）、`320×568`、`320×480` のすべてで、`GET READY` の文字が下半分（実測 `height: 10.4px` に対し `scrollHeight: 18px`）水平に切断され、`LISTEN IN` も `height: 16px` に対し `scrollHeight: 18px` で下端が 2px 切れていた。
  - 原因は2点ある。① `.h-small` が `font-size: 14px`（実測行高 `18px`）に対し `height: 16px; overflow: hidden;` で固定されていること。② `@media (max-height: 700px)` で `.heading` を `height: 56px`・`.h-big` を `40px` に縮めているが、カウントイン時は詳細度の高い `.heading.count .h-big { font-size: 48px; }`（高さ約 `47.7px`）が勝つうえ、`.h-small` に `flex-shrink: 0` がないため、`56px` に収めるよう `.h-small` が `10.4px` まで圧縮されていること。
- **どう直すか**：
  - `.h-small` に `line-height: 1.1; flex-shrink: 0;` を指定し、`.heading.count .h-small` は `height: auto;`（非表示時は `display: none` または `visibility: hidden; height: 0`）にして文字を切らない。
  - `@media (max-height: 700px)` 内に `.heading.count .h-big { font-size: 38px; }` を追加（または `.heading` を `62px` 程度に確保）し、小見出しと数字が `heading` 内に余裕をもって収まるようにする。

### 4. [推奨] プレイ中の即時判定（`EXACT` / `OFF` / `EXTRA`）をパッドに返すための `HOOKS-NEEDED.md` が未作成
- **どこで何が問題か**：`design/REQUEST-7-ui-track.md`、`js/fx.js` L1-4、`playtest/ROUND1.md` 指摘1。
  - `ROUND1.md` 指摘1では「叩いた瞬間に `EXACT` だったか `OFF` だったか視覚的に分からず、上のレーンに目線を移すとテンポが崩れる」点が挙げられていたが、現行の `fx.tap()` には `{ vel, accent, ghost, grace, live, pad }` しか渡らず、判定の良否や `EXTRA` かどうかが受け取れない。
  - 依頼書では「新しいフックや情報が要るなら、実装せずに `design/ui/HOOKS-NEEDED.md` に書く（コア側で足す）」とされているが、同ファイルが用意されていない。
- **どう直すか**：
  - コアファイル（`js/game.js` 等）は引き続き触らず、`design/ui/HOOKS-NEEDED.md` を作成して、`fx.tap`（または新規フック）へ即時判定結果（`exact` / `off` / `extra` や `deltaMs`）を渡す要望を明記し、後続でパッド外周や小ドットに瞬間的な色フィードバックを出せるようにする。

### 5. [推奨] 狭幅・低画面のタイトル帯（`.band-1`）の不自然な改行と、極小結果画面のスタンプ余白の逼迫
- **どこで何が問題か**：`style.css` L40-43・L170。
  - タイトル画面の `.band-1` に `overflow-wrap: anywhere;` を入れたことで、Stage 02（`320px` 幅）では `BPM` と `100` の間で行が折れて `100` だけ2行目に落ち、Stage 07＋`BEST 100` では `390px` 幅でも `｜` の直後で `BEST 100` だけが2行目に落ちて余白を押し広げている（`320×480` では下のスネア原画がかなり窮屈になる）。
  - また `320×480`（`max-height: 550px`）の結果画面で `100 / 100` と `ALL CLEAR` が並んだ場合、`.pill` が `position: absolute; right: 4px;` のため、スコア右端とスタンプ左端の隙間が実測 `3.35 px` まで詰まる。
- **どう直すか**：
  - `.band-1` の `overflow-wrap: anywhere` を `overflow-wrap: normal; word-break: keep-all;`（または狭幅時 `@media (max-width: 380px)` で `font-size: 11px`）にし、`BPM 100` の数値途中での分断を防ぐ（`BARS` 短縮や `BEST` の配置変更が必要なら `HOOKS-NEEDED.md` に併記する）。
  - `@media (max-height: 550px)` かつ狭幅時は `.res-head` に `padding-right` を持たせるか、`.res-score b` を `34px` 程度・`.pill` を少し小さめにして `100 / 100`＋`ALL CLEAR` でも確実に干渉しない余白を確保する。

### 6. [軽微] `prefers-reduced-motion: reduce` 時の発光視認性と未使用 CSS 定義・8小節固定前提
- **どこで何が問題か**：`js/fx.js` L28-35、`style.css` L3・L41・L153-155。
  - `prefers-reduced-motion: reduce` 時にアニメーション停止・`scale` 無効化自体は正しく効いているが、`opacity` の上限も `strength * .65` に落とすため（`js/fx.js` L29）、元々薄い `normal` / `ghost` / `grace` がさらに見えづらくなる。
  - `style.css` L3 の `IBM Plex Mono` weight `500` はページ内で一度も使われておらず（実測 `unloaded`）、L41 の `.band { transition: opacity .12s; }` も対象プロパティの変更処理がない。
  - `style.css` L153-155 の `#result[data-outcome="final"] .result-map::after` は `width: 12.5%; transform: translateX(800%);` と **8小節固定** になっている（現行 Stage 7 は8小節なので問題ないが、仕様変更時は連動が外れる）。
- **どう直すか**：
  - `reduced` 時は動きを抑える代わりに `opacity` は `strength * .85` 程度を保って視認性を残す。
  - 未使用の `@font-face`（500）と `.band` の `transition` を整理し、`.result-map::after` の8小節前提はコメントで明記しておく（または小節数変数で受けられる形にする）。

---

## マージ可否

直してから
