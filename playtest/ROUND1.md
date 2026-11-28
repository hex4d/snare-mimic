# 実プレイ・ループ 1周目 評価レポート（ROUND 1）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 縦持ち相当（390×844 / touch 有効 / DPR 2）および小型画面確認として iPhone SE 相当（375×667）
- 関連ファイル：[playtest.js](file:///home/sho/Workspace/snare-mimic/playtest/round1/playtest.js)、[edge-and-fixes.js](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-and-fixes.js)、[playtest-summary.json](file:///home/sho/Workspace/snare-mimic/playtest/round1/playtest-summary.json)、[edge-and-fixes.json](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-and-fixes.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音を聞き取ることができない。そのため、スネアの音色・ダイナミクス差（アクセントとゴーストの抜け）・カウントインとのグルーヴの乗りやすさ・`▶ YOU` / `▶ MODEL` リプレイの聴感上の聴き比べは未確認。その代わり、Web Audio の状態、`window.__snare.run` / `window.__snare.res` の時刻・記録された `vel` / `accent`・`res.replay` の進行状態・画面表示とスクリーンショットから観測できる範囲で評価した。

---

## 1. プレイ記録

### 叩き方の設定（人間モデルのプロファイル）
実際のプレイヤーに近いばらつきと物理的限界を再現するため、以下のプロファイルを用意し、加えて Playwright 実タッチ（`touchscreen.tap`）・無入力・カウントイン中誤タップ・別リズム入力も試した。

| プロファイル | 遅れ癖（bias） | ばらつき（SD） | 32分・速いパッセージ | 装飾音（FLAM / DRAG / RUFF） | 誤タップ（EXTRA）率 |
|---|---:|---:|---|---|---:|
| **初めての人（beginner）** | +24 ms | ±38 ms（速い箇所 ±45 ms） | 35% で抜け | 78% で前打音落ち、最短間隔 68 ms | 6% |
| **ふつうの人（normal）** | +11 ms | ±20 ms（速い箇所 ±27 ms） | 12% で抜け | 35% で前打音落ち（RUFF/DRAG 途中落ち含む）、最短間隔 52 ms | 2% |
| **うまい人（skilled）** | +3 ms | ±9 ms（速い箇所 ±15 ms） | 抜けなし | 6% で前打音落ち、両手交互相当で最短間隔 36 ms | 0% |

### 全 7 ステージ実プレイ結果（通算 19 プレイ＋エッジケース 7 プレイ）

| Stage | タイトル（小節 / BPM） | 叩き方 | 挑んだ回数 | スコア | 判定 | 内訳（EXACT / OFF / MISS / EXTRA） | 備考・観察 |
|---|---|---|---:|---:|---|---|---|
| 01 | BACKBEAT CALL（1B / 96） | beginner | 1 | **88** | CLEARED | 5 / 2 / 0 / 0 | 8分裏のコールが素直に入り、初見でもクリアできる |
| 01 | BACKBEAT CALL（1B / 96） | normal | 1 | **77** | CLEARED | 4 / 3 / 0 / 1 | 末尾付近に誤タップ 1 で 77 点（[s1-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s1-normal-result.png)） |
| 01 | BACKBEAT CALL（1B / 96） | skilled | 1 | **100** | CLEARED | 7 / 0 / 0 / 0 | 完璧 |
| 01 | BACKBEAT CALL（1B / 96） | 実タッチ（`touchscreen.tap`） | 1 | **100** | CLEARED | 7 / 0 / 0 / 0 | ブラウザの実タッチ入力でも遅延補正が機能し +18〜-12 ms で完走（[edge-s1-realtouch-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-s1-realtouch-result.png)） |
| 02 | GHOST FUNK（2B / 100） | beginner | 1 | **69** | NEED 70+ | 11 / 8 / 2 / 3 | 16分ゴースト連続で崩れ、あと1点で惜敗 |
| 02 | GHOST FUNK（2B / 100） | normal | 1 | **94** | CLEARED | 18 / 3 / 0 / 0 | 2小節のコールを気持ちよく追える（[s2-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s2-normal-result.png)） |
| 02 | GHOST FUNK（2B / 100） | skilled | 1 | **100** | CLEARED | 21 / 0 / 0 / 0 | 完璧 |
| 03 | TRIPLET ROLL（1B / 104） | normal | 1 | **84** | CLEARED | 11 / 2 / 1 / 1 | 2拍目の6連16分3連末尾（`1.2·6`）で1つ落ち＋EXTRA（[s3-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s3-normal-result.png)） |
| 03 | TRIPLET ROLL（1B / 104） | skilled | 1 | **100** | CLEARED | 14 / 0 / 0 / 0 | 完璧 |
| 04 | FLAM FILL（1B / 108） | normal | 1 | **82** | CLEARED | 11 / 3 / 1 / 1 | `1.1·1`/`1.2·1` の FLAM が `GRACE 0/1` で OFF、4拍目32分先頭 `1.4·1` が MISS+EXTRA（[s4-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s4-normal-result.png)） |
| 04 | FLAM FILL（1B / 108） | skilled | 1 | **97** | CLEARED | 14 / 1 / 0 / 0 | `1.2·1` の FLAM のみ前打音落ち |
| 05 | STREET CADENCE（4B / 116） | normal | 1 | **82** | CLEARED | 35 / 7 / 4 / 3 | DRAG (`2.4`)・RUFF (`4.1·1`) が `GRACE 0/2`, `0/3` になるが総合でクリア（[s5-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s5-normal-result.png)） |
| 05 | STREET CADENCE（4B / 116） | skilled | 1 | **100** | CLEARED | 46 / 0 / 0 / 0 | 完璧 |
| 06 | LINEAR BREAK（2B / 126） | normal | 1 | **68** | NEED 70+ | 15 / 6 / 5 / 2 | 32分（`1.2·3`, `1.4·2`）と6連3連（`2.3·3`, `2.3·4`）で崩れ2点差で足踏み（[s6-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s6-normal-result.png)） |
| 06 | LINEAR BREAK（2B / 126） | skilled | 1 | **96** | CLEARED | 24 / 2 / 0 / 0 | 完璧に近い |
| 07 | THE GAUNTLET（8B / 144） | beginner（1回目） | 1 | **50** | NEED 70+ | 50 / 24 / 38 / 20 | 32分・3連・装飾音が連続し手が出ず敗退 |
| 07 | THE GAUNTLET（8B / 144） | normal（2回目） | 2 | **68** | NEED 70+ | 65 / 26 / 21 / 11 | 116単位中65EXACT・26OFF。あと2点でクリアに届かず（[s7-try2-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-try2-normal-result.png)） |
| 07 | THE GAUNTLET（8B / 144） | skilled（3回目） | 3 | **90** | ALL CLEAR | 95 / 13 / 4 / 3 | 32分等の微ズレが `MISS + EXTRA` に化けて4ミスするもクリア（[s7-try3-skilled-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-try3-skilled-result.png)） |
| 07 | THE GAUNTLET（8B / 144） | skilled（4回目・RETRY） | 4 | **94** | ALL CLEAR | 99 / 12 / 1 / 0 | 結果画面 `RETRY` から再挑戦しスコア更新（[s7-try4-retry-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-try4-retry-result.png)） |

### エッジケース・操作確認の結果
- **全く叩かない（Stage 01）**：`0 / 100`（`NEED 70+`、`MISS 7`）、`RETRY` がプライマリ、`NEXT` は disabled（[edge-s1-zero-taps.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-s1-zero-taps.png)）。
- **わざと違うリズム（Stage 02 に4分音符等間隔打ち）**：`24 / 100`（`NEED 70+`、`EXACT 6 / MISS 15 / EXTRA 2`）（[edge-s2-wrong-rhythm.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-s2-wrong-rhythm.png)）。
- **GET READY 中のタップ（Stage 01 / Stage 04）**：3拍目までは無視されるが、4拍目直前（Stage 01 で `-61 ms`、Stage 04 で `-100 ms`）のタップが記録されて `+ EXTRA (-40点)` になり、さらに 1拍目の音が先に消費された（[edge-s1-getready-tap.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-s1-getready-tap.png)、[edge-s4-getready-tap.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-s4-getready-tap.png)）。
- **結果画面の操作・リプレイ（Stage 02 / Stage 07）**：`<` / `>` ボタン、8小節ミニマップ直接タップ、明細行タップによる白枠＋丸リング選択（[s7-result-bar1-row-sel.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-result-bar1-row-sel.png)）がすべて動作。Stage 02 で `▶ YOU` 再生時は 1→2 小節の自動ページ送りと終了後自動停止（[edge-s2-replay-you.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-s2-replay-you.png)）、`▶ MODEL` は途中再押下で停止を確認。`taps` には `ACCENT (1.0)`・`NOTE (0.72)`・`GHOST (0.3)` の強弱が `pickResponse` で正しく記録されていた。

---

## 2. 面白さの判定

**判定：まだ面白くない（ただしコアの骨格・フレーズ・結果の納得感はかなり良く、手触りの演出と理不尽な減点の2点を直せば一気に面白くなる段階）**

### 良い点（すでに効いているところ）
- **フレーズがかっこよく、コール＆レスポンスの芯がある**：[phrases.js](file:///home/sho/Workspace/snare-mimic/js/phrases.js) の譜面が「練習用の記号の羅列」ではなく、ドラマーが叩くファンク（Stage 2）、3連フィル（Stage 3）、マーチング・ケイデンス（Stage 5）、リニアブレイク（Stage 6）として成立している。
- **難易度の階段が絶妙**：Stage 1 は初心者でも 88 点で通れ、Stage 5 までは「ふつうの人」でも 80 点台でクリアでき、Stage 6（normal 68点）・Stage 7（normal 68点、skilled 90→94点）で急に歯ごたえが出る。「あと 2 点で 70 点だったのに！」と自然にリトライしたくなる。
- **結果画面の可視化がリトライ欲を生む**：上下2レーンの対応線（緑・黄・赤・青`+`）と小節別ミニマップ・`±ms` 明細があり、「どこで遅れたか」「どの装飾音を落としたか」が一目でわかる。

### まだ「面白い！」と言い切れない理由
1. **プレイ中の画面が静かすぎて「叩いて気持ちいい／グルーヴに乗れる」感覚が弱い**（[fx.js](file:///home/sho/Workspace/snare-mimic/js/fx.js) の `phase` / `beat` / `modelHit` が空のまま）。お手本中は巨大なパッドが動かず、プレイ中も上部の小さなレーンを凝視しないと合っているか分からない。
2. **32分音符や `GET READY` 直前のタップで「1回の微ズレが MISS + EXTRA の二重罰」になり、体感より点が厳しく理不尽に見える箇所がある**。

---

## 3. 指摘（面白さに効く順）

### 1. [必須] お手本中・プレイ中の視覚フィードバックが乏しく、グルーヴ感・叩いた快感が弱い
- **どこで何を感じたか**：`LISTEN.` 中（[s1-normal-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s1-normal-listen.png)、[s7-try1-beginner-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-try1-beginner-listen.png)）と `YOUR TURN.` 中（[s4-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s4-normal-play.png)）。
  - お手本が鳴っている間、画面下の大部分を占めるパッドが灰色 `WAIT` のまま微動だにせず、上の小さな dot（半径 6.5px の発光）と 7px の `beatDot` しか動かない。
  - プレイ中も、叩いた瞬間にパッドは色と 1 種類の波紋が出るだけで、`EXACT` だったか `OFF` だったか、ゴースト打かアクセント打かの視覚的な違いがほぼ分からない（目線を上の細いレーンに移すとテンポが崩れやすい）。
- **どう直すとよいか**：
  - [fx.js](file:///home/sho/Workspace/snare-mimic/js/fx.js) の `beat()` / `modelHit()` を使い、`LISTEN.` 中も拍の脈動やモデル打撃（アクセント時は大きく、ゴースト時は小さく）をパッドの輪郭やリングに返して「今このビートを聴いている」身体感を作る。
  - `tap()` でも `vel` / `ghost` / `grace` に応じて波紋のサイズ・太さ・明るさを変える（強弱が視覚でも手触りになる）。

### 2. [必須] 32分音符の許容幅が狭く、少し遅れただけで `MISS`＋`EXTRA (-40)` の二重罰になる
- **どこで何を感じたか**：Stage 4（`1.4·1` 32ND）、Stage 6（`1.2·3` 32ND）、Stage 7（`2.1·1` / `5.4·1` / `7.1·3`）。
  - BPM 144 の 32分音符は音符間隔 52.1 ms のため、`u.exact = 16.7 ms`・`u.good = 26.0 ms`。
  - `skilled` プレイ（SD 9〜15ms）でも、たとえば Stage 7 の `5.4·1` を `+40 ms` 遅れて叩いただけで `good`（26ms）から外れ、**`× MISS`（0点）と `+ EXTRA`（-40点）の二重減点**を受けた（実質 -140 点相当）。結果図上も `×` のすぐ横に青い `+` が並び（[s4-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s4-normal-result.png)、[s6-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s6-normal-result.png)）、「確かに叩いたのにミス＋余計な打撃扱い」で理不尽に見える。
- **どう直すとよいか**：
  - あるタップが `MISS` になった近傍単位の「少し外側（例：`u.good` 超〜`±55〜60ms` 以内）」にある場合は、さらに `+ EXTRA (-40)` まで重ねない（あるいは `EXTRA` にならず近傍単位へ紐づいた外れ扱い・`MISS` のみに留める）ようにすると、速いパッセージの納得感が大きく上がる。

### 3. [必須] `GET READY` カウントイン 4拍目で `TAP` が点灯し、直前のタップが `-40` 点＋1拍目音色消費になる
- **どこで何を感じたか**：`GET READY` 画面（[s1-normal-ready.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s1-normal-ready.png)）および意図的早期タップ検証（[edge-s1-getready-tap.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-s1-getready-tap.png)、[edge-s4-getready-tap.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/edge-s4-getready-tap.png)）。
  - `GET READY` の 1拍目からパッドがオレンジ色になり、4拍目（開始 417〜625ms 前）で文字も `TAP` に変わる。このタイミングで軽く拍を取ったりフライングすると、`minMs`（`-90 ms`、Stage 4 先頭フラムでは `-124 ms`）以降は `+ EXTRA`（-40点）になり、さらに `pickResponse` が 1拍目の `ACCENT`（`vel=1.0`）を先に消費して、本番 1拍目の正しいタップが `vel=0.62` に落ちてしまう。
- **どう直すとよいか**：
  - `GET READY` 中はパッドの `TAP` 表記とオレンジ点灯を抑え（`YOUR TURN.` 突入時に初めて `TAP` にする）、先頭に装飾音がない場合の記録下限も `-60〜-70 ms` 程度に縮めるか、`0 ms` より前の明らかなフライングは 1拍目候補があればそちらへ吸わせて `+ EXTRA` の二重罰を防ぐ。

### 4. [推奨] 装飾音つき単位が、直後の単位の早押しをまだ奪うケースが残っている
- **どこで何を感じたか**：前回レビュー #1a の再現テスト（Stage 4 `1.3·1` `FA16` → `1.3·2` `n16`、[fix1a-s4-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/fix1a-s4-result.png)）。
  - `1.3·1`（`1111.1 ms`）を `-25 ms`・`+2 ms` で正確に叩き、次の `1.3·2`（`1250.0 ms`）を早め（実測 `1153.6 ms`＝`1.3·1` から `+42.5 ms`、`1.3·2` から `-96.4 ms`）に叩いたところ、`closerToNext` が false のため `judge.js` の前方探索が `1153.6 ms` を `1.3·1` の本体に上書きし、**本来の本体（`+2 ms`）が装飾音扱い、本来の装飾音（`-25 ms`）が `+ EXTRA`、`1.3·2` が `× MISS`** になった。
- **どう直すとよいか**：
  - 既に `u.ms` 付近（たとえば `|taps[best].ms - u.ms| <= u.exact`）に候補がある状態で、そこから大きく遅れる方向（`taps[j].ms - u.ms > Math.min(u.good, 35)` 等）へ `best` を進めないガードを追加する。

### 5. [推奨] `GET READY` / `LISTEN IN` の上部見出しが上下に見切れる
- **どこで何を感じたか**：iPhone 13 の `GET READY`（[s1-normal-ready.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s1-normal-ready.png)）で `GET READY` の文字下端が水平に欠けており、iPhone SE（375×667）の `LISTEN IN`（[se-s7-game.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/se-s7-game.png)）では `LISTEN IN` の上半分が完全に切れている。
- **どう直すとよいか**：
  - `.h-small` の `height: 16px; overflow: hidden;`（`font-size: 14px` に対して行高が足りない）と、`@media (max-height: 700px)` の `.heading { height: 56px; }`（`16px + 48px*0.95 > 56px`）を見直し、`line-height: 1.1` と十分な高さを確保する。

### 6. [推奨] スマホ 1 パッドの `RUFF`（3前打音＋本体）は片手プレイとの難易度差が大きい
- **どこで何を感じたか**：Stage 5（`4.1·1`）、Stage 6（`2.2·1`）、Stage 7（`4.4·1`, `8.1·1`, `8.2·1`）。
  - 16分直後の配置が解消されたことで `sp = 36.5〜40 ms`（4打で `109〜120 ms`）まで改善したが、片手親指 1 本のタップ速度では物理的に厳しく、両手交互タップが前提になる。プレイ中に「両手で叩いてよい」案内もないため、片手で遊んだプレイヤーは Stage 5 以降の `RUFF` で毎回 `GRACE 0/3` の `△ OFF` になり戸惑いやすい。
- **どう直すとよいか**：
  - タイトルや `RUFF` 初登場時に「2本指タップ推奨」の短いヒントを出す、または `RUFF` の `EXACT` 要件を「前打音 2 打以上（`>= 2/3`）」に少し緩めるとスマホの実用感に合う。

### 7. [推奨] 譜面レーン上の細かな視認性（スクロール左端の拍数字・6連3連の括弧と `>` の干渉）
- **どこで何を感じたか**：
  - 複数小節のスクロール中（[s2-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s2-normal-play.png)、[s6-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s6-normal-play.png)、[s7-try2-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-try2-normal-play.png)）、左端クリップ境界で前の拍数字 `4` や小節名 `B5` が一部欠けたり隣と詰まって読めなくなる瞬間がある。
  - Stage 3 拍2や Stage 7（[s7-result-bar4.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-result-bar4.png)）の 16分3連×2（6音連続）で、`3` の括弧が拍全体を 1 本で括っており、4音目のアクセント記号 `>` が括弧の線と接触して見づらい。また休符始まり3連（Stage 3 拍3：[s3-normal-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s3-normal-listen.png)）は実音 2 打だけに `3` が付く。
- **どう直すとよいか**：
  - 拍数字は左端マージン内で不自然に欠ける前にフェード／除外し、3連括弧は 3 音（半拍）単位に分割するか `Y.bracket` と `Y.accent` の間隔を数 px 広げる。

### 8. [軽微] 小型画面（375×667）のタイトル帯で `BEST` が省略記号になる
- **どこで何を感じたか**：[se-title.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/se-title.png) で Stage 01 クリア後に Stage 02 を選ぶと、`STAGE 02 · GHOST FUNK ｜ 2 BARS ｜ BPM 100 ｜ BE...` と末尾が切れる。
- **どう直すとよいか**：`BARS` を `2B` のように短くするか、`BEST` を右寄せ・別行（またはタグ横）へ逃がす。

---

## 4. 前回の必須 4 件の確認結果（[REVIEW-impl.md](file:///home/sho/Workspace/snare-mimic/design/REVIEW-impl.md)）

| # | 指摘内容 | 確認結果 | 詳細 |
|---:|---|---|---|
| 1 | 装飾音つき単位の本体探索と貪欲マッチ | **一部未解消（要追補）** | **1b（前単位が次単位の装飾音を奪う問題）は解消**：Stage 5 で `1.3·2` を抜いて `1.4·1 (DRAG)` を叩いたテストで、`1.3·2` は `MISS` のまま維持され奪われなかった（[fix1b-s5-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/fix1b-s5-result.png)）。<br>**1a（装飾音つき単位が次単位の早押しを奪う問題）は未解消**：Stage 4 `1.3·1 (FA16)` で実測再現し、指摘 #4 のとおり `1.3·1` が `+42.5 ms` の次打に上書きされた（[fix1a-s4-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/fix1a-s4-result.png)）。 |
| 2 | 16分音符直後の `DRAG` / `RUFF` 物理的密度 | **解消済み** | ライブ版の全 7 ステージ全装飾音を `window.__snare.compiled` で検査したところ、問題視されていた Stage 5 `4.1·1`・Stage 6 `2.2·1`・Stage 7 `3.3·1` / `4.4·1` / `8.1·1` / `8.2·1` はすべて直前が 8 分音符（`prevDur = 240`）に調整され、装飾音間隔 `spMs` は `36.5〜40.0 ms` に改善されていた（最小は Stage 6 `2.4·1` の `FLAM` で 3 連直後 `27.8 ms`）。 |
| 3 | 複数小節結果図（`resLane`）のはみ出し描画 | **解消済み** | Stage 2 / Stage 5 / Stage 6 / Stage 7（Bar 1, 2, 4, 8）のスクリーンショット（[s5-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s5-normal-result.png)、[s6-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s6-normal-result.png)、[s7-result-bar2.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-result-bar2.png)、[s7-result-bar8.png](file:///home/sho/Workspace/snare-mimic/playtest/round1/s7-result-bar8.png)）で、隣小節の括弧・対応線・`YOU` 打点の漏れ出しがないことを確認。 |
| 4 | モバイルでのズーム抑止と音声復帰 | **CSS/実装条件は解消（iOS 実機音声復帰は環境上未検証）** | ライブサイトで `getComputedStyle` を確認し、`html`/`body` が `touch-action: manipulation`、`.pad-area`/`.pad` が `touch-action: none`、`.list` が `touch-action: pan-y` になっていることを確認。またソース上で `gesturestart` 抑止、`unlock()` の無音 1 サンプル再生、`pointerdown` での `resume()` も確認（※実機 iOS Safari での割り込み後音声復帰は本環境では検証不可）。 |
