# 実プレイ・ループ 6周目 評価レポート（ROUND 6：段階1 一通り完成の確認）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 縦持ち相当（390×844 / touch 有効 / DPR 2）、iPhone SE 相当（375×667）、320px 幅（320×568）、`prefers-reduced-motion: reduce` 確認
- 関連ファイル：[inspect.js](file:///home/sho/Workspace/snare-mimic/playtest/round6/inspect.js)、[run-playthrough.js](file:///home/sho/Workspace/snare-mimic/playtest/round6/run-playthrough.js)、[run-skilled-and-checks.js](file:///home/sho/Workspace/snare-mimic/playtest/round6/run-skilled-and-checks.js)、[inspect.json](file:///home/sho/Workspace/snare-mimic/playtest/round6/inspect.json)、[playthrough-normal.json](file:///home/sho/Workspace/snare-mimic/playtest/round6/playthrough-normal.json)、[skilled-and-checks.json](file:///home/sho/Workspace/snare-mimic/playtest/round6/skilled-and-checks.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音（スネア音色、メトロノーム音、同梱の「シャイニングスター」ショート版の楽曲音声）を直接聞き取ることができない。また、魔王魂の規約に基づき曲モードの音源ファイルそのものは開かず・解析していない。そのため本レポートの評価は、`window.__snare.run` / `window.__snare.res` / `window.__snare.compiled` の実測値、Web Audio API 上のタイミング同期、実タップおよび人間プロファイルによる入力結果、画面表示・スクリーンショットから観測できる範囲に基づいている。

---

## 1. 通しのプレイ記録

### プレイ方針と条件
- **ふつうの人（`normal`）**：Round 1〜5 と同一プロファイル（bias `+11 ms` / SD `±20 ms`、速い音符 bias `+14 ms` / SD `±27 ms`、32分・高密度抜け率 `12%`、装飾音落ち `35%`、最短打鍵間隔 `52 ms`、揺れ幅 `9 ms`、誤タップ率 `2%`）。**保存データなし（`localStorage` 空）のまっさらな状態から、一度も `SONG` タブを開かずに** `BEG 01` を開始し、合格するまで `#retryBtn` でリトライ（上限 5 回）しながら `#nextBtn` で `EXT 06` → **`NEXT: SONG`** → `SONG` まで1本で完走した。
- **うまい人（`skilled`）**：bias `+3 ms` / SD `±9 ms`（速い音符 bias `+5 ms` / SD `±15 ms`、装飾音落ち `6%`、最短打鍵間隔 `36 ms`）で、同じく `SONG` タブ未訪問の状態から `EXT 01` → … → `EXT 06` → `NEXT: SONG` → `SONG` を `#nextBtn` で連続完走した。

### 全 24 ステージ＋曲モード 通し記録（`normal`・初回起動・`SONG` タブ未訪問）

| ステージ | タイトル（小節 / BPM / 打数 / 合格点） | リトライ回数（試行数） | 最終スコア | 判定 | 内訳（E / O / M / X） | 試行推移・導線・観察 |
|---|---|---:|---:|---|---|---|
| BEG 01 | FIRST HIT（1B / 80 / 6 / 70+） | 0（1） | **83** | CLEARED | 4 / 2 / 0 / 0 | 初見の入り口。`YOUR TURN.` と即時判定が明瞭（[play-beginner-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-beginner-01.png)、[normal-beginner-01-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/normal-beginner-01-final.png)） |
| BEG 02 | ROCK FILL（1B / 84 / 9 / 70+） | 0（1） | **100** | CLEARED | 9 / 0 / 0 / 0 | 満点通過 |
| BEG 03 | MARCH STEP（1B / 88 / 9 / 70+） | 0（1） | **88** | CLEARED | 7 / 2 / 0 / 0 | 安定して通過 |
| BEG 04 | COUNT OFF（2B / 92 / 20 / 70+） | 0（1） | **95** | CLEARED | 18 / 2 / 0 / 0 | 安定して通過 |
| BEG 05 | BACKBEAT CALL（1B / 96 / 7 / 70+） | 0（1） | **92** | CLEARED | 6 / 1 / 0 / 0 | 安定して通過 |
| BEG 06 | SIXTEEN RUN（2B / 96 / 27 / 70+） | 0（1） | **88** | CLEARED | 21 / 6 / 0 / 0 | `NEXT` でそのまま **INT 01 へ遷移**（`48ms`） |
| INT 01 | OFFBEAT（1B / 100 / 5 / 70+） | 0（1） | **100** | CLEARED | 5 / 0 / 0 / 0 | 満点通過 |
| INT 02 | GHOST FUNK（2B / 100 / 21 / 70+） | 0（1） | **83** | CLEARED | 15 / 6 / 0 / 1 | 安定して通過 |
| INT 03 | DISPLACED THREES（2B / 104 / 29 / 70+） | 0（1） | **81** | CLEARED | 19 / 10 / 0 / 1 | 安定して通過 |
| INT 04 | SECOND LINE（2B / 104 / 20 / 70+） | 0（1） | **88** | CLEARED | 16 / 4 / 0 / 1 | 跳ねたノリで通過 |
| INT 05 | STOP AND GO（2B / 108 / 16 / 70+） | 0（1） | **93** | CLEARED | 14 / 2 / 0 / 0 | 安定して通過 |
| INT 06 | PUSH BEAT（2B / 112 / 21 / 70+） | 0（1） | **83** | CLEARED | 14 / 7 / 0 / 0 | `NEXT` でそのまま **ADV 01 へ遷移**（`49ms`） |
| ADV 01 | TRIPLET ROLL（1B / 104 / 14 / 70+） | 0（1） | **79** | CLEARED | 10 / 3 / 1 / 1 | 3連導入（[play-advanced-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-advanced-01.png)） |
| ADV 02 | FLAM FILL（1B / 108 / 15u·18h / 70+） | 0（1） | **80** | CLEARED | 10 / 4 / 1 / 0 | フラムが素直に通る |
| ADV 03 | LESSON 25（2B / 120 / 24u·33h / 70+） | 0（1） | **89** | CLEARED | 19 / 5 / 0 / 0 | 安定して通過 |
| ADV 04 | SWISS ARMY（2B / 112 / 31u·40h / 70+） | 0（1） | **85** | CLEARED | 23 / 8 / 0 / 1 | 安定して通過 |
| ADV 05 | STREET CADENCE（4B / 116 / 46u·63h / 70+） | 0（1） | **76** | CLEARED | 24 / 22 / 0 / 0 | 4小節を粘って通過 |
| ADV 06 | LINEAR BREAK（2B / 126 / 26u·30h / 70+） | 0（1） | **79** | CLEARED | 19 / 4 / 3 / 1 | `NEXT` でそのまま **EXT 01 へ遷移**（`51ms`、[normal-advanced-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/normal-advanced-06-final.png)） |
| EXT 01 | MACHINE GUN（2B / 132 / 34u·35h / 70+） | **1**（2） | **82** | CLEARED | 24 / 8 / 2 / 0 | **66（NEED 70+）→ 82**。1回リトライで突破（[normal-extreme-01-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/normal-extreme-01-final.png)） |
| EXT 02 | GHOST RIOT（2B / 144 / 27u·27h / 70+） | 0（1） | **98** | CLEARED | 26 / 1 / 0 / 0 | ほぼ完璧に通過 |
| EXT 03 | DRUM CORPS（4B / 138 / 55u·66h / 70+） | 0（1） | **80** | CLEARED | 37 / 15 / 3 / 1 | 4小節を1発突破 |
| EXT 04 | TRIPLET STORM（2B / 136 / 39u·43h / 70+） | **3**（4） | **75** | CLEARED | 26 / 7 / 6 / 0 | **63 → 50 → 61 → 75**。中盤の山場として3回リトライで突破（[play-extreme-04.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-extreme-04.png)、[normal-extreme-04-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/normal-extreme-04-final.png)） |
| EXT 05 | BLAST CHAMBER（4B / 152 / 57u·60h / 70+） | 0（1） | **78** | CLEARED | 37 / 16 / 4 / 1 | 高速4小節を1発突破（[normal-extreme-05-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/normal-extreme-05-final.png)） |
| EXT 06 | THE GAUNTLET（8B / 144 / 112u·130h / **80+**） | **2**（3） | **81** | **ALL CLEAR** | 80 / 23 / 9 / 0 | **78 → 75 → 81（ALL CLEAR）**。`NEXT: SONG` で**そのまま SONG へ正常遷移**（`646ms`、[play-extreme-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-extreme-06.png)、[normal-extreme-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/normal-extreme-06-final.png)） |
| SONG | SHINING STAR（16B / 158 / 39 / **85+**） | **1**（2） | **88** | CLEARED | 31 / 8 / 0 / 1 | **82（NEED 85+）→ 88**。`NEXT: SONG` 直通で開始・クリア（[play-song-leadin.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-song-leadin.png)、[play-song-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-song-01.png)、[normal-song-01-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/normal-song-01-final.png)） |

- コンソール／JS エラー：**0 件**。全 25 ステージのクリア・ベスト記録が `localStorage` に保存され、ホーム復帰後の進捗バー（`6/6`・`1/1`・`BEST` バッジ）もすべて正しく反映された（[title-after-beginner.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/title-after-beginner.png)、[title-after-extreme.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/title-after-extreme.png)、[title-after-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/title-after-song.png)）。

### うまい人（`skilled`）での EXTREME・SONG 通し記録（`NEXT` 連続遷移）

| ステージ | タイトル | リトライ回数（試行数） | 最終スコア | 判定 | 内訳（E / O / M / X） | 観察 |
|---|---|---:|---:|---|---|---|
| EXT 01 | MACHINE GUN | 0（1） | **92** | CLEARED | 29 / 5 / 0 / 0 | 余裕の1発クリア |
| EXT 02 | GHOST RIOT | 0（1） | **100** | CLEARED | 27 / 0 / 0 / 0 | 満点クリア |
| EXT 03 | DRUM CORPS | 0（1） | **98** | CLEARED | 54 / 0 / 1 / 0 | 安定クリア |
| EXT 04 | TRIPLET STORM | 0（1） | **79** | CLEARED | 23 / 16 / 0 / 0 | 1発クリア（MISS 0） |
| EXT 05 | BLAST CHAMBER | 0（1） | **97** | CLEARED | 54 / 3 / 0 / 0 | 高得点クリア |
| EXT 06 | THE GAUNTLET | 0（1） | **95** | **ALL CLEAR** | 104 / 6 / 2 / 0 | 8小節を1発で `ALL CLEAR` → `NEXT: SONG` でそのまま SONG へ遷移（[skilled-ext-06-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/skilled-ext-06-result.png)） |
| SONG | SHINING STAR | 0（1） | **100** | CLEARED | 39 / 0 / 0 / 0 | 満点クリア（[skilled-song-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/skilled-song-result.png)） |

---

## 2. 段階1の仕上がりの評価（[PLAN.md](file:///home/sho/Workspace/snare-mimic/PLAN.md) の目安ごと）

| 一通りできた、の目安 | 判定 | 満たしている点／足りない点 |
|---|---|---|
| **1. 24ステージと曲モードを、スマホのブラウザで最初から最後まで迷わず遊べる。** | **満たしている** | 初回起動（保存データなし）から `SONG` タブを一度も開かずに `BEG 01` → … → `EXT 06` → `NEXT: SONG` → `SONG` を1本の導線で完走でき（エラー 0）、万一同梱音源が取得できない場合もクラッシュせず `SONG` タブへ戻るフォールバックが動作した。iPhone 13（390×844）・iPhone SE（375×667）・最小幅 320×568 の全画面（タイトル・通常プレイ・通常結果・曲タブ・曲プレイ・曲結果・クリア後タイトル）で `scrollW === innerW` / `scrollH === innerH` を保ち、パッド径も 317 / 303 / 255px を確保している。`prefers-reduced-motion: reduce` でもエラーなく動作した。 |
| **2. AGY 実プレイで「面白い」が続き、必須の指摘が出ない。曲モードで拍のずれの指摘が出ない。** | **満たしている** | 面白さの判定は **「面白い」** が継続し、必須の指摘は **0 件**。曲モードは拍・小節のずれがなく、`normal` で `82 → 88`（MISS 0）、`skilled` で `100`（EXACT 39 / 39）と安定して曲に乗って叩ける。 |
| **3. 遊んだ人の感想で、叩きづらさ・理不尽さの指摘が残っていない。** | **満たしている** | `normal` では `BEG`〜`ADV` を無理なく通過し、`EXT 01`（1リトライ）・`EXT 04`（3リトライ）・`EXT 06`（2リトライ）・`SONG`（1リトライ）という納得感のある手応えに収まっている。`skilled` は全段 1 発クリア（79〜100点）で理不尽さ・叩きづらさは残っていない。 |

**段階1が一通りできたと言えるか：はい**

---

## 3. 面白さの判定と理由

**判定：面白い**

### 理由
1. **初回起動から `SONG` クリアまで1本の体験として綺麗につながった**
   - `EXT 06 THE GAUNTLET` を 2 回リトライの末に `81 ALL CLEAR` で突破し、そのまま `NEXT: SONG` を押すとレコード背景の `LEAD IN` → `GET READY` → `YOUR TURN.` がシームレスに始まる（[play-song-leadin.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-song-leadin.png)、[play-song-ready.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-song-ready.png)、[play-song-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-song-01.png)）。これまで練習してきたスネアを最後に1曲叩き切るご褒美として自然に機能している。
2. **難易度カーブと合格ラインの緊張感が心地よい**
   - `BEG`〜`ADV` で基礎と装飾音（フラム・ドラッグ・ラッフ・3連）を掴み、`EXT` で一気に密度が上がって `EXT 01`（1リトライ）、`EXT 04`（3リトライ）、`EXT 06`（2リトライ）と山場が続く。合格点も通常 `70+` → `EXT 06` `80+` → `SONG` `85+` と段階的に上がり、スコアバー上の白い目盛りと `PASS` 表示によって「あと少しで届いた／超えた」の手応えが伝わる（[check-ext06-fail79.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/check-ext06-fail79.png)、[check-song-fail79.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/check-song-fail79.png)）。
3. **小さいスマホ幅（320×568）でも窮屈さや崩れがない**
   - 今回確認した 320px 幅のタイトル・プレイ・通常結果・曲結果すべてで情報欠けやボタンのはみ出しがなく、直された `SONG RESULT` ヘッダーも 1 画面にすっきりと収まっている（[vp-w320-title-cleared.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/vp-w320-title-cleared.png)、[vp-w320-beg01-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/vp-w320-beg01-play.png)、[vp-w320-beg01-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/vp-w320-beg01-result.png)、[vp-w320-song-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/vp-w320-song-result.png)）。

---

## 4. 指摘（面白さに効く順）

- **必須**：なし（0 件）
- **推奨**：なし（0 件）

### 1. [軽微] 初回 `NEXT: SONG` 押下直後の音源取得中（約 0.65 秒）にボタン無反応に見える時間がある
- **どこで何が起きたか**：`EXT 06 ALL CLEAR` から `SONG` タブ未訪問のまま `NEXT: SONG` を押した際、同梱音源の取得とデコードが完了してプレイ画面へ切り替わるまで `646ms` かかった。通常の回線では一瞬だが、低速回線では「押せたかどうか」が分かりづらい瞬間が出る可能性がある。段階1の完了を止めるものではないため軽微扱い（段階2 以降の余力でローディング表示などを入れてもよい）。

### 2. [軽微] 320px 幅の `SONG` タブ説明文で「ダウンロー / ドして」の語中改行が入る
- **どこで何が起きたか**：320×568 の `SONG` タブ（[vp-w320-song-title.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/vp-w320-song-title.png)）で、案内文の折り返しが「ダウンロード」の途中で改行されている。可読性や操作には支障ない。

---

## 5. 5周目の指摘（[ROUND5.md](file:///home/sho/Workspace/snare-mimic/playtest/ROUND5.md)）と今回 UI 修正の確認結果

| # | 内容 | 確認結果 | 詳細・根拠 |
|---:|---|---|---|
| 1 | [必須] `EXT 06 THE GAUNTLET` を `ALL CLEAR` 後、`SONG` タブ未訪問で `NEXT: SONG` を押すと `TypeError` で固まる | **解消済み** | 初回起動（`localStorage` 空・`SONG` タブ未訪問）からの通しプレイで、`EXT 06 ALL CLEAR` → `NEXT: SONG` → `SONG` へ `646ms` で正常遷移し、`82 → 88 (CLEARED)` まで完走（`errs: []`）。`skilled` 連続プレイでも `EXT 06` → `NEXT: SONG` → `SONG`（100点）が正常動作した。また同梱 MP3 の通信を遮断した状態での `NEXT: SONG` も確認し、クラッシュせず `SONG` タブへ戻って案内表示（`曲の音源を読み込むと遊べる`）となることを確認した。 |
| 2 | [軽微] `EXT 06` プレイ画面右端のバーライン上部に次小節頭の `┌3` 括弧が 2〜3px 覗く | **解消済み** | `EXT 06` 1小節目プレイ中（[play-extreme-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/play-extreme-06.png)、[check-ext06-play-b2edge.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/check-ext06-play-b2edge.png)）の右端バーライン付近を目視し、次小節頭の連符括弧が描画されなくなったことを確認した。 |
| 補 | UI 修正：ステージ選択の視認性・タイトル帯の作り（[tab-beginner.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/tab-beginner.png) ほか） | **確認済み** | クリア済みかつ選択中のピル（`01✓` / `06✓`）のチェック色が暗い背景色になり、オレンジ地の上でもくっきり読める（[title-after-beginner.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/title-after-beginner.png)、[title-after-extreme.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/title-after-extreme.png)）。`THE GAUNTLET` のメタ行先頭 `FINAL` の強調色と、`SONG` タブ・レコード背景のスリーブ配置も自然。 |
| 補 | UI 修正：小画面の曲結果表示（320×568 / 375×667） | **確認済み** | 320×568（[vp-w320-song-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/vp-w320-song-result.png)）および 375×667（[vp-se-song-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round6/vp-se-song-result.png)）で `SONG RESULT`・`100 / 100`・`CLEARED` スタンプ・`PASS 85+` が重なりや折り返し崩れなく収まっている。 |
