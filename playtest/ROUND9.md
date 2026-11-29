# 実プレイ・ループ 9周目 評価レポート（ROUND 9：曲モード「シャイニングスター」開始地点と 64 打譜面）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 ブラウザ実表示相当（`devices['iPhone 13']`: 390×664 / touch 有効 / DPR 2）、390×844（アドレスバーなし相当）、320×568、320×480
- 関連ファイル：[run-round9.js](file:///home/sho/Workspace/snare-mimic/playtest/round9/run-round9.js)、[run-extra-checks.js](file:///home/sho/Workspace/snare-mimic/playtest/round9/run-extra-checks.js)、[round9.json](file:///home/sho/Workspace/snare-mimic/playtest/round9/round9.json)、[round9-extra.json](file:///home/sho/Workspace/snare-mimic/playtest/round9/round9-extra.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音（スネア音色、メトロノーム音、同梱の「シャイニングスター」ショート版の楽曲音声）を直接聞き取ることができない。また、魔王魂の規約に基づき曲モードの音源ファイルそのものは開かず・解析していない。そのため本レポートの評価は、`window.__snare.run` / `window.__snare.res` / `window.__snare.compiled` の実測値、タイミングトレース、人間プロファイルおよび境界入力による実プレイ結果、画面表示・スクリーンショットから観測できる範囲に基づいている。

---

## 1. プレイ記録

### 曲モード（`SONG · SHINING STAR`）の仕様実測値
- 小節数・長さ：`17 B`（`startBar: -1`, `leadInBars: 3`、曲長 `25,823 ms`、BPM `158`、合格点 `85+`）
- 打数：`64 units`（装飾音込み `66 hits`）
  - 内訳：アクセント `34`（うち先頭弱起 `1.4` が `1`、2・4 拍系中心）、ゴースト `20`（サビ各小節の4拍目前 `14`＋フィル内 `6`）、フラム `2`（`2.2` と `10.2`）、フィル（`9` 小節目と `17` 小節目の計 `18 units`）
- タイトル画面（`SONG` タブ）：`READY · SHORT 版（同梱）`、`SONG / 17 B / 158 BPM`、`ACCENT` `GHOST` `FLAM` タグ表示。iPhone 13 実表示高さ `390×664` でも Round 8 軽微指摘だった会場名 `大ホール アンコール` が表示されていた（[vp-iphone13_664-song-title.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/vp-iphone13_664-song-title.png)）。

### 試行記録（ふつうの人・うまい人・境界検証・ストーリー回帰）

1. **ふつうの人（`normal`：Round 1〜8 同一プロファイル、bias `+11 ms` / SD `±20 ms`、装飾音落ち `35%`、誤タップ率 `2%`）— 5 回試行（2 回目で合格）**

| 試行 | seed | スコア | 判定 | 内訳（E / O / M / X） | ゴースト（20打） | フラム（2打） | フィル（18打） | 1打目 `1.4` | 終了時 `heat` |
|---:|---:|---:|---|---|---|---|---|---|---:|
| 1 | 9001 | **80** | NEED 85+ | 43 / 19 / 2 / 3 | 13E / 5O / 2M | 2E / 0O（grace 2/2） | 13E / 5O / 0M | EXACT (`+21.5 ms`) | 0.515 |
| 2 | 9002 | **89** | **CLEARED** | 51 / 13 / 0 / 0 | 16E / 4O / 0M | 1E / 1O（grace 1/2） | 13E / 5O / 0M | EXACT (`+28.7 ms`) | 0.726 |
| 3 | 9003 | **88** | **CLEARED** | 49 / 15 / 0 / 0 | 15E / 5O / 0M | 0E / 2O（grace 0/2） | 13E / 5O / 0M | EXACT (`+28.7 ms`) | 0.726 |
| 4 | 9004 | **81** | NEED 85+ | 43 / 20 / 1 / 2 | 14E / 6O / 0M | 0E / 2O（grace 0/2） | 13E / 4O / 1M | OFF (`+51.9 ms`) | 0.564 |
| 5 | 9005 | **90** | **CLEARED** | 52 / 12 / 0 / 0 | 13E / 7O / 0M | 1E / 1O（grace 1/2） | 15E / 3O / 0M | EXACT (`+20.7 ms`) | 0.768 |

   - ※ Round 8 の `normal` 関数では `u.dur <= 80` を速い音符判定に使っていたが、本ゲームの `u.dur` は tick 単位（16分＝`120`）のため 158 BPM の 16分（`94.9 ms` 間隔）には速い音符のブレが乗らなかった。そこで、16分間隔（`<= 105 ms`）にも `normal` の速い音符設定（bias `+14 ms` / SD `±27 ms` / 抜け率 `12%`）を適用した厳しめ試算（`fast16thNormal`）も 3 回追加で実施した：
     - `seed 9301`：**83 (NEED 85+)**（`48 E / 12 O / 4 M / 1 X`、`heat=0.613`）
     - `seed 9302`：**72 (NEED 85+)**（`41 E / 15 O / 8 M / 5 X`、`heat=0.332`）
     - `seed 9303`：**69 (NEED 85+)**（`34 E / 21 O / 9 M / 0 X`、`heat=0.234`）

2. **うまい人（`skilled`：bias `+3 ms` / SD `±9 ms`、装飾音落ち `6%`）— 3 回＋ビューポート別 3 回**

| 試行 | 環境 / seed | スコア | 判定 | 内訳（E / O / M / X） | ゴースト（20打） | フラム（2打） | フィル（18打） | 終了時 `heat` |
|---:|---|---:|---|---|---|---|---|---:|
| 1 | 390×664 / 9101 | **97** | CLEARED | 61 / 3 / 0 / 0 | 20E / 0O / 0M | 2E / 0O | 16E / 2O / 0M | 0.937 |
| 2 | 390×664 / 9102 | **100** | CLEARED | 64 / 0 / 0 / 0 | 20E / 0O / 0M | 2E / 0O | 18E / 0O / 0M | 1.000 |
| 3 | 390×664 / 9103 | **98** | CLEARED | 62 / 2 / 0 / 0 | 19E / 1O / 0M | 1E / 1O | 17E / 1O / 0M | 0.979 |
| VP1 | 390×844 / 9201 | **98** | CLEARED | — | — | — | — | — |
| VP2 | 320×568 / 9201 | **99** | CLEARED | 63 / 1 / 0 / 0 | — | — | — | — |
| VP3 | 320×480 / 9201 | **98** | CLEARED | — | — | — | — | — |

3. **ゴースト・開始入力の境界検証**
   - `noGhosts`（ゴースト 20 打をすべて抜いて他を正確に叩く）：**68 (NEED 85+)**（`44 E / 0 O / 20 M / 0 X`、`heat=0.297`）
   - `skipAdded14GhostsAndGraces`（追加ゴースト 14 打＋フラム装飾音を抜き、元譜面＋フィルの本体を正確に叩く）：**76 (NEED 85+)**（`48 E / 2 O / 14 M / 0 X`、`heat=0.508`）
   - `earlyGhostMinus45`（追加ゴースト 14 打を `-45 ms` 早めに叩く）：**89 (CLEARED)**（`50 E / 14 O / 0 M / 0 X`、`heat=0.705`）
   - `lateGhostPlus58`（追加ゴースト 14 打を `+58 ms` 遅めに叩く）：**72 (NEED 85+)**（`50 E / 2 O / 12 M / 12 X`）
   - `tapsDuringLeadIn`（`LEAD IN`・`GET READY` 中の `-1500 / -800 / -400 ms` に誤タップ＋本編正確）：**100 (CLEARED)**（`64 E / 0 O / 0 M / 0 X`、`tapsCount=66`、フライングは `EXTRA` にならない）

4. **リプレイ（`YOU` / `MODEL`）**
   - `skilled #3`（98 点）のリザルト画面で確認。
   - `▶ YOU` タップ：`youOn=true`、`BAR 1 / 17`（`tick=250.2`）から再生が始まり、小節をまたぐと自動で `BAR 2 / 17`（`tick=3420`）へ切り替わる（[song-result-replay-you.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-result-replay-you.png)）。
   - 再生中に `▶ MODEL` へ切り替え：`youOn=false, modelOn=true` に切り替わり、`BAR 1 / 17` から再スタートして `BAR 2 / 17`（`tick=3801.6`）以降へ進行（[song-result-replay-model.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-result-replay-model.png)）。再度 `▶ MODEL` タップで停止（`replay=null`）。一覧行タップの選択強調（`.row.sel`）も正常動作。

5. **24 ステージ・ストーリーモード回帰確認**
   - `BEG 01 FIRST HIT`（`normal`）：**91 (CLEARED)**（`5 E / 1 O / 0 M / 0 X`、`heat=0.330`、台詞 `ドン。……ちゃんと鳴る。`）
   - `ADV 02 FLAM FILL`（`normal`）：**76 (CLEARED)**（`10 E / 3 O / 2 M / 0 X`、`heat=0.548`、台詞 `二本で、ぶ厚い一発。`）
   - コンソール／JS エラー：全テスト通して **0 件**。

---

## 2. 確かめること（1〜4）の評価

### 1. サビの頭から叩き始める感覚になっているか
- **総合評価：時間的な繋がりは良くなったが、カウント中のカーソルとパッド反応に小さな引っかかりがある**
- **カウントと最初の打の間（時間軸）**：
  - `T.ci2 = 3.968 s`（`T.go - 4*beat`）、`T.go = 5.487 s`（158 BPM、1 拍 `379.75 ms`）で、`GET READY 4 → 3 → 2 → 1` の直後（ちょうど 4 拍目、`-0〜+30 ms` の遅れなし）に最初の打 `1.4` が来る。迷う空白小節や半端な間はなくなっており、`normal` 5 回でも 1 打目は `EXACT 4 回・OFF 1 回・MISS 0 回` と安定して入れている。
- **レーンのカーソルと最初の打の見え方**：
  - `LEAD IN`（約 2.66 秒、[song-leadin.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-leadin.png)）では `B1` の 4 拍目に最初の打 `>` が見えている状態で待ち、`GET READY 4 → 3 → 2 → 1` へ入る。`GET READY 1` の時点（[song-ready-1-early.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-ready-1-early.png)）でカーソルはすでに `4` の手前を走り、右側に `B2`（サビ頭 2 拍目のフラム `FA4`）が先読みできる位置に流れ込んでくるため、弱起からサビ頭への接続が見やすい。
  - ただし実測トレース（`startTrace`）で 2 点気になる挙動があった：
    1. **`GET READY 4` の間だけカーソルが `1 B1` に止まっている**（[song-ready-4.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-ready-4.png)）：`T.play` が `B1` 頭のため、`GET READY 4` の 1 拍間（`vnRelPlayMs = -380〜0 ms`）は `curTick = Math.max(0, ...)` が `0` に貼り付き、`3` になった瞬間に動き出す（[song-ready-3.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-ready-3.png)）。
    2. **パッドが `TAP` に変わるのが最初の打の `90 ms` 前**（[song-ready-1-early.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-ready-1-early.png) → [song-your-turn-b1b4.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-your-turn-b1b4.png)）：`minMs = 1049.2 ms`（`go = 1139.2 ms` の `90 ms` 手前）まで `padLabel` が灰色の `READY` で入力も弾かれるため、`GET READY 1` の大部分（約 `290 ms`）は `READY` のまま見え、少し早め（`-100 ms` 前後）に構えて入る人の感覚に対して切り替えがギリギリになる。

### 2. 増えた打数が曲に合っているか
- **評価：良好（芯の読めやすさと装飾のメリハリが両立している）**
- **バックビートが芯として読めるか**：
  - レーン上では 2・4 拍のアクセントが大きい丸（半径 `4.5`）＋`>` 記号、3 拍目の最後の 16 分のゴーストが小さい丸（半径 `2.6`）で明確に描き分けられており（[song-b2-flam.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-b2-flam.png)、[song-result-bar2.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-result-bar2.png)）、17 小節のミニマップでも「基本 2 本線、9・17 小節目だけフィル塊」と一目で構造が読める。`320px` 幅でも 17 本の小節枠と数字 `1〜17` が重ならず収まっていた（[vp-w320_568-song-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/vp-w320_568-song-play.png)、[vp-w320_480-song-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/vp-w320_480-song-result.png)）。
- **ゴースト・フラム・フィルが叩ける密度か**：
  - ゴースト（`g16 → A4`、間隔 `94.9 ms`）は単発の「タ・タン」の 2 連で、158 BPM でも無理なく狙える密度。フラムも前半頭（`B2`）・後半頭（`B10`）の 2 箇所だけなのでアクセントのアクセント付けとして自然。
  - 8 小節目・16 小節目（`B9`・`B17`）のフィルは 16 分 8 連相当（`94.9 ms` 間隔、[song-b9-fill.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-b9-fill.png)、[song-b17-fill.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-b17-fill.png)）。`skilled` は `16〜18 / 18` を `EXACT` で叩き切り、`normal` でも `13〜15 / 18` `EXACT`（[song-result-bar9.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-result-bar9.png)、[song-result-bar17.png](file:///home/sho/Workspace/snare-mimic/playtest/round9/song-result-bar17.png)）と、アンコールの見せ場としてしっかり叩き応えがある。

### 3. 叩き心地・判定が崩れていないか
- **評価：全体として良好だが、ゴーストが遅れた場合の二重罰だけやや厳しい**
- **合格点 `85+` のバランス**：
  - `normal`（Round 1〜8 基準）では `80, 89, 88, 81, 90` と 2 回目で合格（5 回中 3 回合格）。`skilled` では `97, 100, 98`。
  - 一方、ゴーストをすべて抜くと `68`、追加 14 ゴーストとフラム装飾音を抜くと `76` になり、`85+` を取るにはバックビートだけでなくゴーストとフィルをきちんと叩く必要がある。アンコール曲の達成目標として甘すぎず機能している。
  - ただし 158 BPM の 16 分にも速い音符用のブレ（SD `27 ms`・抜け率 `12%`）を仮定した `fast16thNormal` では `83, 72, 69` と 3 回連続未達になり、実機のスマホ単指連打で 16 分や `g16` の精度が落ちる人には `85+` が少し辛口に傾く余地がある。
- **ゴーストの `EXTRA`・`MISS` の出方**：
  - `g16` の前（`285 ms` 前の 2 拍目）とは間が広いため早い側の許容幅 `early.loose` が `91.1 ms` あり、`-45 ms` 早めに叩いても `OFF` に拾われて **`89 点`（`0 MISS / 0 EXTRA`）** になる。
  - 逆に後ろの `A4` とは `94.9 ms` しか離れていないため遅い側の許容幅 `late.loose` は `55 ms` で頭打ちになる。実測で `+58 ms` 遅れた場合（`A4` の `37 ms` 前）、`A4` を別に叩いていると `g16` が **`MISS`（`-1.56 点`）かつその打鍵自体が `EXTRA`（`-0.625 点`）の二重罰**になり、`12 MISS / 12 EXTRA` で **`72 点`** まで落ちた。`normal` の失敗回（`80`, `81`）でも `EXTRA 2〜3`・`MISS 1〜2` が効いており、ゴーストが後ろへ寄ると点が削られやすい構造になっている。

### 4. 24 ステージ・ストーリーモードに影響が出ていないか
- **評価：問題なし**
- `BEG 01 FIRST HIT`（91 点・台詞正常）および `ADV 02 FLAM FILL`（76 点・装飾音判定と台詞正常）とも、`LISTEN IN → LISTEN. → GET READY → YOUR TURN.` の流れ・客席ヒート・リザルト遷移に崩れなし。`390×664 / 390×844 / 320×568 / 320×480` 全サイズで縦横溢れもゼロ（`scrollW === innerW`, `scrollH === innerH`）。

---

## 3. 面白さの判定と理由（前の曲モードとの比較）

**判定：面白い（前の 39 打・サビ頭 2 拍目開始より明確にゲームとしての手応えが上がった）**

### 理由・前の曲モードとの比較
1. **「歌の頭から曲に乗る」入り口が自然になった**：
   - 前の版（サビ頭 2 拍目スタート・39 打）は、歌い出しの勢いをやり過ごしてから 2 拍目で唐突に叩き始める感覚だったのに対し、今回は `LEAD IN` → `GET READY 4-3-2-1` で歌い出しの弱起 `1.4` を最初の 1 打目に据え、そのまま `B2` のフラム（サビ頭）へ雪崩れ込める。
2. **「叩かされる譜面」から「ノリを作ってフィルで決める譜面」へ変わった**：
   - 39 打のときは 16 小節のほとんどが 2・4 拍の裏打ちだけで間延びしやすかったが、64 打化により「4 拍目前の `g16` でタメて `A4` を打つ」反復と、前半・後半頭のフラム、8・16 小節目の 16 分フィルが加わり、バックビートの芯を保ったまま演奏の密度と山場が生まれている。
3. **`85+` と 17 小節リプレイの相性が良い**：
   - ゴーストを抜くと 68〜76 点に落ちるため、追加されたノリを拾うこと自体がクリア条件に直結している。リザルトも 17 小節のどこで崩れたかミニマップの黄／赤／青で即座に見返せ、`▶ YOU` / `▶ MODEL` で聴き比べられる（`320×480` でも破綻なし）。

---

## 4. 指摘（面白さに効く順）

- **必須**：なし（0 件）

### 1. [推奨] `GET READY 4` 中のカーソル停止と、1 打目直前 `90 ms` まで `TAP` にならない点
- **どこで何が問題か**：
  - [js/game.js](file:///home/sho/Workspace/snare-mimic/js/game.js#L325) と [js/game.js](file:///home/sho/Workspace/snare-mimic/js/game.js#L408-L416) で、`T.play` を `B1` 頭に置いたまま `T.ci2 = T.go - 4 * beat`（`T.play - 1 * beat`）から `GET READY 4` を始めるため、`GET READY 4` の 1 拍間は `nowMs < 0` となり `curTick = Math.max(0, ...)` が `0` に固定される（カーソルが `1 B1` に止まったまま、`3` で急に動き出す）。
  - さらに [js/game.js](file:///home/sho/Workspace/snare-mimic/js/game.js#L245-L246) で `minMs = lead - Math.max(60, Math.min(90, first.early.good))` としているため、`GET READY 1`（`380 ms`）の残り `90 ms` になるまでパッドが灰色の `READY` のままになり、158 BPM の歌い出しに少し早め（`-100〜-120 ms`）に入ろうとしたタップが弾かれやすい。
- **どう直すか**：
  - `GET READY 4` 開始時にカーソルが止まって見えないよう、曲モードの `countin-play` 中は `curTick` を `0` でクランプせず負の位置（レーン左端の手前側、あるいは `LEAD IN` 中はカーソル非表示のまま `GET READY 4` で左端から等速進入させる、もしくは `B1` 1 拍目にダミー前拍を見せる）にする。
  - 最初の打の前には他の音がないため、`ph.song` の `minMs` だけは `lead - Math.min(150, first.early.loose)`（`120〜150 ms` 手前）程度まで広げ、少なくとも `GET READY 1` の中盤にはパッドを `TAP` 表示にして構えやすくする。

### 2. [推奨] 158 BPM ゴースト（`g16 → A4`）の遅めズレに対する `MISS＋EXTRA` 二重罰と合格点の調整余地
- **どこで何が問題か**：
  - [js/phrases.js](file:///home/sho/Workspace/snare-mimic/js/phrases.js#L266) の `late.loose` 上限 `55 ms` により、4 拍目の `94.9 ms` 手前に置かれた 14 個の `g16` が `+58 ms` 遅れるだけで `g16` が `MISS` かつタップが `EXTRA` の二重罰（1 箇所あたり約 `-2.2 点`、検証では `72 点：12M / 12X`）になる一方、`-45 ms` 早い場合は `early.loose = 91.1 ms` に救われて `89 点（0M / 0X）` となる非対称性がある。16 分連打にスマホ打鍵のブレが乗った試算（`fast16thNormal`）でも `83 / 72 / 69` と `85+` を割りやすかった。
- **どう直すか**：
  - `85+` でゴースト・フィルの省略を許さない設計は活かしつつ、以下のどちらか（または両方）を検討する：
    1. ゴーストが `A4` 側へ遅れた際（`g16` と `A4` の間に入った打鍵）は、`g16` の `late.loose` を隣までの距離の `0.7` 程度（約 `66 ms`）まで認める、あるいは `OFF` として拾い `MISS＋EXTRA` の二重罰を防ぐ。
    2. 判定幅を変えない場合は、`SONG.pass` を `80` に下げる（`normal` の `80〜90` が 1〜2 回で通る一方、ゴースト全抜き `68`・追加ゴースト抜き `76` は引き続き不合格にできる）。

### 3. [軽微] タイトルの「16小節」表記と実表示 `17 B` のわずかなズレ
- **どこで何が問題か**：
  - [js/game.js](file:///home/sho/Workspace/snare-mimic/js/game.js#L139) の `.song-help` は「サビ16小節に合わせて叩く。」と説明している一方、弱起用の `B1` を足したことでタイトルの帯とミニマップは `17 B` / `BAR 1 / 17` と表示される。
- **どう直すか**：
  - プレイ自体は `B1` の 4 拍目から始まるため大きな混乱はないが、「サビ前の入りを含む全17小節」など一言補うと表示と説明が一致する。
