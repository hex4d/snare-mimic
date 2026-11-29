# 実プレイ・ループ 8周目 評価レポート（ROUND 8：ストーリーモード・リツ版の2周目）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 ブラウザ実表示相当（`devices['iPhone 13']`: 390×664 / touch 有効 / DPR 2）、390×844（アドレスバーなし相当）、320×568、320×480
- 関連ファイル：[run-playthrough.js](file:///home/sho/Workspace/snare-mimic/playtest/round8/run-playthrough.js)、[run-checks.js](file:///home/sho/Workspace/snare-mimic/playtest/round8/run-checks.js)、[playthrough-normal.json](file:///home/sho/Workspace/snare-mimic/playtest/round8/playthrough-normal.json)、[checks.json](file:///home/sho/Workspace/snare-mimic/playtest/round8/checks.json)、[checks-short-cool.json](file:///home/sho/Workspace/snare-mimic/playtest/round8/checks-short-cool.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音（スネア音色、メトロノーム音、同梱の「シャイニングスター」ショート版の楽曲音声）を直接聞き取ることができない。また、魔王魂の規約に基づき曲モードの音源ファイルそのものは開かず・解析していない。そのため本レポートの評価は、`window.__snare.run` / `window.__snare.res` / `window.__snare.compiled` の実測値、`MutationObserver` 等による DOM 変化・タイミング計測、実タップおよび人間プロファイルによる入力結果、画面表示・スクリーンショットから観測できる範囲に基づいている。

---

## 1. 通しのプレイ記録

### プレイ方針と条件
- **まっさらな初回起動（保存データなし・`localStorage` 空）**で開き、導入画面（`#intro`）の「叩きに行く」から直接 `BEG 01` を開始。
- **ふつうの人（`normal`）**：Round 1〜7 と同一プロファイル（bias `+11 ms` / SD `±20 ms`、速い音符 bias `+14 ms` / SD `±27 ms`、32分・高密度抜け率 `12%`、装飾音落ち `35%`、最短打鍵間隔 `52 ms`、揺れ幅 `9 ms`、誤タップ率 `2%`）で、合格するまで `#retryBtn` でリトライ（上限 5 回）しながら `#nextBtn` で `BEG 01` → … → `EXT 06` → `NEXT: SONG` → `SONG` まで 1 本で完走した。
- **うまい人（`skilled`）**：bias `+3 ms` / SD `±9 ms`（速い音符 bias `+5 ms` / SD `±15 ms`、装飾音落ち `6%`、最短打鍵間隔 `36 ms`）で、導入の「スキップ」経由で `EXT 01` → … → `EXT 06` → `NEXT: SONG` → `SONG` を連続完走し、`EXT 06` の 2 回目クリア表示も確認した。

### 導入画面の記録（初回・保存データなし）
- `goto` → `networkidle`：`1491 ms`
- 表示テキスト：`「閉店後の試奏は、直した楽器だけ」` / `今日、リツが直したのはスネア一台。`
- ボタン：`叩きに行く`（`#introGo`）・`スキップ`（`#introSkip`）
- 導入絵（`assets/story/intro.webp`）：`744×992` 正常読込（`scrollH = 664 = innerH` で縦横とも溢れなし、[intro-iphone13.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/intro-iphone13.png)）
- `叩きに行く` タップ → `BEG 01` プレイ画面起動：`112 ms`

### 全 25 ステージ通し記録（`normal`・初回起動・`BEG 01` 〜 `SONG`）

| ステージ | タイトル（小節 / BPM / 音数 / 合格点） | リトライ回数（試行数） | 最終スコア | 判定 | 内訳（E / O / M / X） | 出た台詞・次会場案内（`#resStory` / `#resNextNote`） | 演奏中の客席の様子（85%時点 `midHeat` → 終了直前 `endHeat`・結果イベント） |
|---|---|---:|---:|---|---|---|---:|
| BEG 01 | FIRST HIT（1B / 80 / 6u / 70+） | 0（1） | **83** | CLEARED | 4 / 2 / 0 / 0 | `ドン。……ちゃんと鳴る。` | 修理工房（客席 1 人出現）：`0.200 → 0.260`（`clear` / 窓外に 1 人） |
| BEG 02 | ROCK FILL（1B / 84 / 9u / 70+） | 0（1） | **100** | CLEARED | 9 / 0 / 0 / 0 | `タカタカ、ドン。ねじ箱が跳ねた。` | `0.400 → 0.400`（上限到達、`clear`） |
| BEG 03 | MARCH STEP（1B / 88 / 9u / 70+） | 0（1） | **88** | CLEARED | 7 / 2 / 0 / 0 | `窓の外、ひとり聴いてる。`（節目） | `0.300 → 0.300`（`clear`） |
| BEG 04 | COUNT OFF（2B / 92 / 20u / 70+） | 0（1） | **97** | CLEARED | 19 / 1 / 0 / 0 | `いち、に。今度は二小節ぶん。` | `0.337 → 0.373`（`clear`） |
| BEG 05 | BACKBEAT CALL（1B / 96 / 7u / 70+） | 0（1） | **92** | CLEARED | 6 / 1 / 0 / 0 | `隙間を空けたら、窓をトン、トン。` | `0.287 → 0.339`（`clear`） |
| BEG 06 | SIXTEEN RUN（2B / 96 / 27u / 70+） | 0（1） | **83** | CLEARED | 18 / 9 / 0 / 0 | `「今夜、うちの地下で叩かない？」`（締め）<br>次：`地下の小箱　五人。全員と目が合う。` | `0.193 → 0.220`（`clear`） |
| INT 01 | OFFBEAT（1B / 100 / 5u / 70+） | 0（1） | **100** | CLEARED | 5 / 0 / 0 / 0 | `足が床を離れたとこで、一発。` | 地下の小箱（5 人）：`0.650 → 0.650`（`front: cheer` → `clear` `both`） |
| INT 02 | GHOST FUNK（2B / 100 / 21u / 70+） | 0（1） | **90** | CLEARED | 18 / 3 / 0 / 1 | `小さく刻むと、五人が耳を寄せる。` | `0.385 → 0.497`（`front: sway` → `clear` `both`） |
| INT 03 | DISPLACED THREES（2B / 104 / 29u / 70+） | 0（1） | **90** | CLEARED | 24 / 5 / 0 / 1 | `あ、店長まで揺れてる。`（節目） | `0.448 → 0.489`（`front: sway` → `clear` `both`） |
| INT 04 | SECOND LINE（2B / 104 / 20u / 70+） | 0（1） | **78** | CLEARED | 12 / 8 / 0 / 1 | `カウンターの端から肩が跳ねる。` | `0.211 → 0.270`（終盤 `front: listen` → `clear` `both`） |
| INT 05 | STOP AND GO（2B / 108 / 16u / 70+） | 0（1） | **90** | CLEARED | 13 / 3 / 0 / 0 | `ピタッ。氷の音まで聞こえた。` | `0.418 → 0.492`（`front: sway` → `clear` `both`） |
| INT 06 | PUSH BEAT（2B / 112 / 21u / 70+） | 0（1） | **95** | CLEARED | 19 / 2 / 0 / 0 | `「次の対バン、頭の枠が空いてるよ」`（締め）<br>次：`対バン　知ってるシャツが、一枚もない。` | `0.511 → 0.566`（`front: cheer` → `clear` `both`） |
| ADV 01 | TRIPLET ROLL（1B / 104 / 14u / 70+） | 0（1） | **82** | CLEARED | 11 / 2 / 1 / 1 | `三つ転がす。知らない肩が拍を取る。` | 対バン（前後 2 列）：`0.559 → 0.559`（`rear: sway, front: cheer` → `clear` 両列 `both`） |
| ADV 02 | FLAM FILL（1B / 108 / 15u / 70+） | 0（1） | **86** | CLEARED | 12 / 2 / 1 / 0 | `二本で、ぶ厚い一発。` | `0.646 → 0.663`（`rear: sway, front: cheer` → `clear` 両列 `both`） |
| ADV 03 | LESSON 25（2B / 120 / 24u / 70+） | 0（1） | **87** | CLEARED | 18 / 6 / 0 / 0 | `腕組みがひとつほどけた。`（節目） | `0.659 → 0.707`（`rear: cheer, front: cheer` → `clear` 両列 `both`） |
| ADV 04 | SWISS ARMY（2B / 112 / 31u / 70+） | 0（1） | **76** | CLEARED | 19 / 11 / 1 / 2 | `頭を重ねて三つ。向こうの列も揺れる。` | `0.529 → 0.566`（`rear: sway, front: cheer` → `clear` 両列 `both`） |
| ADV 05 | STREET CADENCE（4B / 116 / 46u / 70+） | 0（1） | **85** | CLEARED | 33 / 13 / 0 / 0 | `四小節、物販の列まで行進中。` | `0.625 → 0.709`（`rear: sway, front: cheer` → `clear` 両列 `both`） |
| ADV 06 | LINEAR BREAK（2B / 126 / 26u / 70+） | 0（1） | **71** | CLEARED | 15 / 8 / 3 / 1 | `「本番のフロアでも、それ、やってよ」`（締め）<br>次：`大ホール　いちばん奥は、顔も見えない。` | `0.409 → 0.335`（`rear: sway, front: sway` → `clear` 両列 `both`） |
| EXT 01 | MACHINE GUN（2B / 132 / 34u / 70+） | **1**（2） | **76** | CLEARED | 22 / 9 / 3 / 1 | 69（台詞なし）→ 76：`細かい連打が、二階へ駆け上がる。` | 大ホール（3 列）：1回目 `0.219→0.312`（全 `listen`）／2回目 `0.418→0.444`（`rear/front: sway, balcony: listen` → `clear`） |
| EXT 02 | GHOST RIOT（2B / 144 / 27u / 70+） | 0（1） | **90** | CLEARED | 22 / 5 / 0 / 0 | `この広さで、小さい音を待ってる。` | `0.583 → 0.683`（`front: cheer, rear: sway, balcony: listen` → `clear`） |
| EXT 03 | DRUM CORPS（4B / 138 / 55u / 70+） | 0（1） | **74** | CLEARED | 32 / 19 / 4 / 2 | `二階の手まで、拍が合った。`（節目） | `0.345 → 0.403`（**`front: sway`**, `rear/balcony: listen` → `clear`） |
| EXT 04 | TRIPLET STORM（2B / 136 / 39u / 70+） | **3**（4） | **70** | CLEARED | 24 / 8 / 7 / 1 | 65 → 54 → 65（台詞なし）→ 70：`三連の頭が、隣の拍へ飛ぶ。` | 1〜3回目 `0.035〜0.204`（全 `listen`）／4回目 `0.365 → 0.377`（**`front: sway`**, `rear/balcony: listen` → `clear`） |
| EXT 05 | BLAST CHAMBER（4B / 152 / 57u / 70+） | 0（1） | **76** | CLEARED | 35 / 18 / 4 / 1 | `四小節、丸眼鏡がずり落ちる。` | `0.447 → 0.432`（`front/rear: sway, balcony: listen` → `clear`） |
| EXT 06 | THE GAUNTLET（8B / 144 / 112u / **80+**） | **4**（5） | **82** | **ALL CLEAR** | 79 / 27 / 6 / 0 | 68・76・69・73：`もう一回、聴かせて。`（未達）<br>82：**[試奏済札]** `「明日の試奏、何時から？」`（締め）<br>次：`今度は、歌の後ろで。` | 未達回：`0.221〜0.425`（69点は全 `listen`、76点は `front/rear: sway` → `final-fail` 前列 `wait`）<br>合格回：**`0.558 → 0.598`（`front: cheer, rear: sway, balcony: listen` → `final-clear` 全列 `both`）** |
| SONG | SHINING STAR（16B / 158 / 39u / **85+**） | 0（1） | **87** | CLEARED | 30 / 9 / 0 / 1 | 曲モードは台詞なし | `0.573 → 0.665`（`front: cheer, rear: sway, balcony: listen` → `clear`） |

- コンソール／JS エラー：**0 件**。`EXT 06 ALL CLEAR` からの `NEXT: SONG` 遷移は `449 ms` で正常完了。
- 関連スクリーンショット：[play-extreme-03-late-try1.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/play-extreme-03-late-try1.png)、[play-extreme-04-late-try4.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/play-extreme-04-late-try4.png)、[play-extreme-06-late-try5.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/play-extreme-06-late-try5.png)、[res-beginner-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/res-beginner-06.png)、[res-extreme-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/res-extreme-06.png)、[play-song-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/play-song-01.png)、[res-song-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/res-song-01.png)。

### うまい人（`skilled`）・2回目クリア・わざと外す回・中断再開の記録
- **`skilled`（`EXT 01` 〜 `SONG` 全 1 発クリア）**：`EXT 01` **98**（`midHeat=0.854`, `front:both / rear:cheer / balcony:cheer`）→ `EXT 02` **94**（`0.750`）→ `EXT 03` **95**（`0.755`）→ `EXT 04` **93**（`0.781`）→ `EXT 05` **97**（`0.850`）→ `EXT 06` **94 (ALL CLEAR)**（`midHeat=0.795`, `front:both / rear:cheer / balcony:sway`、`試奏済` 札＋`「明日の試奏、何時から？」`＋`今度は、歌の後ろで。`）→ `SONG` **100 (CLEARED)**（`midHeat=0.838`, `front:both / rear:cheer / balcony:sway`）。
- **`EXT 06` 2回目クリア（`firstClear=false`）**：スコア `95` で `#resStory` 非表示・`試奏済` 札なし・`#resNextNote`（`今度は、歌の後ろで。`）のみ表示、`final-clear` 全列 `both` 演出を確認。
- **わざと外す回（短・中・長での冷め方と `THE GAUNTLET` 未達）**：
  - 短いフレーズ `BEG 02 ROCK FILL`（9 音、`coolStep: 0.05` 上限が効く）：前半 4 音正確で `peak=0.200` → 後半大崩れ（`off 1 / miss 4 / extra 1`、`46点`）で `cooled=0.050`（急落しすぎずしっかり冷める）。
  - 短い〜中規模 `BEG 06`（27 音）：前半 14 音正確で `peak=0.213` → 後半 12 音スルー（`53点`）で `cooled=0`。
  - 中規模 `ADV 03 LESSON 25`（24 音）：前半正確で `peak=0.467`（前後列 `sway`）→ 後半外し＋余分タップで `cooled=0.197`（前後列 `listen`）まで冷め、`60点` で `fail`。
  - 長尺 `EXT 06 THE GAUNTLET`（112 音）：前半 55% 正確で `peak=0.590`（`front: cheer, rear: sway, balcony: listen`）→ 後半見送りで `cooled=0`（全列 `listen`）まで冷め、`54 (NEED 80+)` で `final-fail` 発火（`もう一回、聴かせて。`＋前列がリツ側を向く `wait` ポーズ、[check-ext06-final-fail.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/check-ext06-final-fail.png)）。
- **閉じて開き直す回・`HOME` 戻り先**：
  - `BEG 01` クリア後に別コンテキストで再起動すると `#intro` は出ず `#title` が開き、`snare-mimic-story-v1`（`{"introSeen":true,"resume":"b2"}`）により **`BEG 02` が初期選択**されていた。
  - `BEG 02` プレイ中に `#homeBtn` を押すと `BEG 02` 選択のままタイトルへ戻り、`BEG 02` を 0 点で失敗後に再起動しても `BEG 02` のまま再開した。
  - `EXT 06 ALL CLEAR` の結果画面から `#homeBtn2` を押すと、**`SONG` タブ（`SHINING STAR`）が選択されたタイトル**に戻った。

---

## 2. 7周目の指摘の確認結果

### 推奨1：長尺ステージ（`EXT 03`・`EXT 04`・`EXT 06`）で合格ペースでも客席が `listen` に留まる点 → **解消を確認**
- `js/story.js` の `nextHeat` で `off` / `extra` / `miss` の減算幅が `Math.min(step, HEAT.coolStep)`（`step = 0.9 / units`, `coolStep = 0.05`）に比例するようになった結果、長尺ステージでも合格ペースと大崩れが明確に描き分けられるようになった。
  - **`EXT 03`（55 音）**：Round 7 の 75 点クリア時は `heat=0.129`（全列 `listen`）だったが、Round 8 の 74 点クリア時は演奏終盤 `midHeat=0.345` → `endHeat=0.403` で**前列が `sway` へ成長**（[play-extreme-03-late-try1.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/play-extreme-03-late-try1.png)）。
  - **`EXT 04`（39 音）**：未達回（65 点・54 点・65 点）は `0.035〜0.204` で全 `listen` のまま、70 点の合格ボーダー回で `0.365 → 0.377` に達し**前列が `sway` へ成長**（[play-extreme-04-late-try4.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/play-extreme-04-late-try4.png)）。
  - **`EXT 06`（112 音）**：Round 7 の 80 点 ALL CLEAR 時は `0.113`（全 `listen`）だったが、Round 8 の 82 点 ALL CLEAR 時は `0.558 → 0.598` まで育ち**前列 `cheer`・中列 `sway`** から `ALL CLEAR` へ入った（[play-extreme-06-late-try5.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/play-extreme-06-late-try5.png)）。一方で 69 点未達回は `0.221 → 0.285`（全 `listen`）、後半 55% 放棄時は `0.590 → 0` まで冷え、短いフレーズ（`BEG 02` 9 音）の大崩れも `0.200 → 0.050` と自然だった。

### 軽微2：お手本中のリツの姿勢の遅れ → **解消を確認**
- `js/game.js` の `nowMs + 16` 先読みと `js/fx.js` の `modelHit` 内 `strikePending()` 即時反映により、`INT 02 GHOST FUNK`（21 打、`lat=67.6 ms`）を `MutationObserver` で実測した結果、**LISTEN 21/21・PLAY 21/21 すべて姿勢一致（取り違え 0 件）**のうえ、スピーカー発音予定時刻からのズレは以下のとおり短縮された：
  - **LISTEN 時**：**`-14.2〜+18.8 ms`（平均 `-2.7 ms`）**（Round 7 の `+14〜+50 ms` 遅れから改善）
  - **PLAY 時**：**`-9.5〜+10.5 ms`（平均 `+1.0 ms`）**
  - お手本と自演のリツの反応がほぼ同じ±1 フレーム内のキレに揃った。

### 軽微3：`SONG` タブで会場名が隠れる点 → **一部解消（390×844 では表示、ただし Safari 実表示 390×664 では残存）**
- `style.css` で `.song-panel:not([hidden]) ~ .tagline { display: none; }` が `@media (max-height: 700px)` 内へ移されたため、**`390×844`（アドレスバーなし相当）では `SONG` タブの下部に「大ホール アンコール」が表示**され（`taglineBottom=765`, `scrollH=844`, 溢れなし、[vp-iphone13-title-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-iphone13-title-song.png)）、**`320×568`・`320×480` では縦収まりのために隠れて**全要素が画面内に収まった（[vp-w320_568-title-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-w320_568-title-song.png)、[vp-w320_480-title-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-w320_480-title-song.png)）。
- ただし、iPhone 13 Safari 実機相当の **`390×664`**（アドレスバー等を含まないビューポート高さ）では `664px ≤ 700px` となるため同メディアクエリが効いてしまい、ジャケット画像に十分な高さがあるにもかかわらず **`大ホール アンコール` が非表示のまま**になる（[title-venue-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/title-venue-song.png)）。詳細はセクション 5「軽微1」に記載する。

---

## 3. 項目別評価（2〜5）

### 2. 新しい導入から通しで遊べるか、テンポ、トーン「しょうもなさと熱さの同居」
- **評価：良好**
- 初回起動の 2 行導入→「叩きに行く」1 タップで即 `BEG 01` が始まり、各ステージ終了後も 1 行の短い台詞と `NEXT` だけでテンポ良く 25 ステージを走り抜けられる。
- `ねじ箱が跳ねた`・`氷の音まで聞こえた`・`四小節、丸眼鏡がずり落ちる` といった素朴・しょうもなさのある観察と、窓の外の 1 人から地下の小箱・対バン・大ホールの 2 階席、`試奏済` 札と「明日の試奏、何時から？」→「今度は、歌の後ろで。」へ繋がる熱さの両立が通しで破綻していない。

### 3. リツの連動（強弱、遅れ）、客席の連動（会場ごと、出来ごと）
- **評価：良好（7周目の課題が解消し、演奏の手応えと視覚が一致した）**
- リツは `ghost`・`normal`・`accent` の 3 姿勢＋`rebound` を 21/21 打正確に叩き分け（[ritsu-listen-accent.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/ritsu-listen-accent.png)、[ritsu-play-ghost.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/ritsu-play-ghost.png)）、LISTEN 時の遅れも解消された。
- 客席も今回から `EXT 03`・`EXT 04`・`EXT 06` の長尺ステージで合格ペースなら終盤に向けて `sway` / `cheer` に育ち、崩れると `listen` に冷め、`THE GAUNTLET` 未達時は前列がリツ側を向く `wait` ポーズ＋「もう一回、聴かせて。」になるため、「自分の叩き方で会場が動いている」実感が全難易度で途切れなくなった。

### 4. 既存の判定・譜面・打面の気持ちよさが崩れていないか
- **評価：良好（全検証端末・全画面サイズで崩れ・溢れなし）**
- `390×844` / `390×664` / `320×568` / `320×480` の全画面で導入・タイトル・プレイ・結果（`試奏済` 札含む）・`SONG` とも `scrollW = innerW`・`scrollH = innerH`（横・縦溢れ 0 件）。
- 打面（`.pad`）は `390×844` で `317px`、`320×568` で `255px`、`320×480` で `186px` を確保しつつ、左右袖にリツと客席が収まっており、タップ領域や譜面・ミニマップを圧迫していない（[vp-w320_568-ext06-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-w320_568-ext06-play.png)、[vp-w320_480-beg01-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-w320_480-beg01-play.png)、[vp-w320_480-ext06-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-w320_480-ext06-result.png)）。

### 5. 「開いてすぐ遊べる」軽さ
- **評価：良好**
- 初回起動は `1491 ms` で導入が表示され、タップから `112 ms` で `BEG 01` が開始する。2 回目以降は導入をスキップして前回の再開ステージを選択したタイトルが開き、JS・コンソールエラーも通し／各チェックすべて 0 件だった。

---

## 4. 面白さの判定と理由

**判定：面白い（Round 7 からさらに完成度が上がった）**

### 理由
1. **最難関・長尺ステージでも「演奏中に客が湧いてくる」気持ちよさが手に入った**
   - 7 周目では `EXT 03`・`EXT 04`・`EXT 06` で合格ペースでも演奏中ずっと客席が棒立ち（`listen`）で結果画面で突然湧く違和感があったが、8 周目では 70〜82 点ペースでも終盤に向けて前列・中列が `sway` や `cheer` に反応するようになり、逆に崩れた回は冷めて `listen` に戻るため、「ギリギリ通せるかどうか」の緊張感と客席の熱気がシンクロした。
2. **お手本と自演のリツのキレが揃い、聴く時間と叩く時間がシームレスになった**
   - LISTEN 時の 1〜2 フレームの遅れが消えたことで、リズムに合わせて振り上げ・低く構えるリツの動きを見ながらフレーズを覚える体験がより自然になった。
3. **極小端末でも情報過多にならず、アンコールまでの導線が綺麗につながっている**
   - 320×480 の極小画面まで含め、打面と譜面の主役を保ったまま 4 会場と `SONG` アンコールの物語が無理なく乗っている。

---

## 5. 指摘（面白さに効く順）

- **必須**：なし（0 件）
- **推奨**：なし（0 件）

### 1. [軽微] iPhone 13 実ブラウザ高さ（`390×664`）の `SONG` タブで会場名（`大ホール アンコール`）が隠れる
- **どこで何が起きたか**：
  - [style.css](file:///home/sho/Workspace/snare-mimic/style.css#L243-L245) で `.song-panel:not([hidden]) ~ .tagline { display: none; }` が `@media (max-height: 700px)` に置かれているため、アドレスバー等を除いた実表示高さが `664px` になる iPhone 13 Safari 相当（`devices['iPhone 13']`: `390×664`）では `664 <= 700` が成立し、下にジャケット領域が十分余っているにもかかわらず `#tagline`（`大ホール アンコール`）が非表示になった（[title-venue-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/title-venue-song.png)）。
  - 一方、高さ `844px`（[vp-iphone13-title-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-iphone13-title-song.png)）では表示され、`320×568`（[vp-w320_568-title-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-w320_568-title-song.png)）と `320×480`（[vp-w320_480-title-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round8/vp-w320_480-title-song.png)）では縦収まりのため隠れている。
- **どう直すか**：
  - 隠す条件を `max-height: 600px`（または `610px` 付近）へ下げれば、実機の標準モバイルブラウザ高さ（`664px` 前後）でも `大ホール アンコール` が見えつつ、`320×568` / `320×480` の極小画面では従来どおり隠して収まりを守れる。

---

## 6. ストーリーモード（リツ版）が一通りできたと言えるか

**はい**

- 7 周目までに挙がっていた必須・推奨課題（長尺ステージでの演奏中ヒート推移）とリツの描画遅延が解消され、初回の導入から 4 会場の成長・リツの叩き分け・`THE GAUNTLET` の `試奏済` 札および未達時の `wait` 演出・アンコール `SONG` への誘導・中断再開・極小画面対応まで、必須・推奨の指摘ゼロで一通りの体験が通しで成立している（残る `SONG` タブの `max-height` 閾値は極小の軽微調整）。
