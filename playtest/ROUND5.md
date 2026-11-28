# 実プレイ・ループ 5周目 評価レポート（ROUND 5：段階1の仕上がりの再確認）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 縦持ち相当（390×844 / touch 有効 / DPR 2）、小型画面確認（iPhone SE 相当 375×667 および 320×568）、`prefers-reduced-motion: reduce` 確認
- 関連ファイル：[inspect.js](file:///home/sho/Workspace/snare-mimic/playtest/round5/inspect.js)、[run-playthrough.js](file:///home/sho/Workspace/snare-mimic/playtest/round5/run-playthrough.js)、[run-skilled-and-checks.js](file:///home/sho/Workspace/snare-mimic/playtest/round5/run-skilled-and-checks.js)、[finish-normal-song-and-crash-check.js](file:///home/sho/Workspace/snare-mimic/playtest/round5/finish-normal-song-and-crash-check.js)、[inspect.json](file:///home/sho/Workspace/snare-mimic/playtest/round5/inspect.json)、[playthrough-normal.json](file:///home/sho/Workspace/snare-mimic/playtest/round5/playthrough-normal.json)、[skilled-and-checks.json](file:///home/sho/Workspace/snare-mimic/playtest/round5/skilled-and-checks.json)、[song-and-bug-check.json](file:///home/sho/Workspace/snare-mimic/playtest/round5/song-and-bug-check.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音（スネア音色、メトロノーム音、同梱の「シャイニングスター」ショート版の楽曲音声）を直接聞き取ることができない。また、魔王魂の規約に基づき曲モードの音源ファイルそのものは開かず・解析していない。そのため本レポートの評価は、`window.__snare.run` / `window.__snare.res` / `window.__snare.compiled` の実測値、Web Audio API 上のタイミング同期、実タップおよび人間プロファイルによる入力結果、画面表示・スクリーンショットから観測できる範囲に基づいている。

---

## 1. 通しのプレイ記録

### プレイ方針と叩き方
- **ふつうの人（`normal`）**：Round 1〜4 と同一プロファイル（bias `+11 ms` / SD `±20 ms`、速い音符 bias `+14 ms` / SD `±27 ms`、32分・高密度抜け率 `12%`、装飾音落ち `35%`、最短打鍵間隔 `52 ms`、揺れ幅 `9 ms`、誤タップ率 `2%`）で、初回アクセス（`localStorage` 空）から `BEG 01` → `EXT 06` を `#nextBtn` で順に実プレイ（各ステージ合格まで `#retryBtn` でリトライ、上限 5 回＝初回＋リトライ 4 回）。
  - **注記（導線上の不具合）**：`EXT 06 THE GAUNTLET` を `ALL CLEAR` 後に **`NEXT: SONG`** を押した際、`SONG` タブ未訪問の状態だと JS エラーで進行不能となったため（後述の必須指摘 #1）、`SONG` はタイトルの `SONG` タブから入り直して同一プロファイル（`normal`・シード `12401`）で実プレイした。
- **うまい人（`skilled`）**：bias `+3 ms` / SD `±9 ms`（速い音符 bias `+5 ms` / SD `±15 ms`、装飾音落ち `6%`、最短打鍵間隔 `36 ms`）で `EXT 01`〜`EXT 06` および `SONG` を通した。

### 全 24 ステージ＋曲モード 通し記録（`normal`）

| ステージ | タイトル（小節 / BPM / 打数 / 合格点） | リトライ回数（試行数） | 最終スコア | 判定 | 内訳（E / O / M / X） | 試行推移・導線・観察 |
|---|---|---:|---:|---|---|---|
| BEG 01 | FIRST HIT（1B / 80 / 6 / 70+） | 0（1） | **75** | CLEARED | 3 / 3 / 0 / 0 | 初見の入り口として `YOUR TURN.`＋即時判定バッジが明瞭（[play-beginner-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/play-beginner-01.png)） |
| BEG 02 | ROCK FILL（1B / 84 / 9 / 70+） | 0（1） | **100** | CLEARED | 9 / 0 / 0 / 0 | 満点通過 |
| BEG 03 | MARCH STEP（1B / 88 / 9 / 70+） | 0（1） | **88** | CLEARED | 7 / 2 / 0 / 0 | 安定して通過 |
| BEG 04 | COUNT OFF（2B / 92 / 20 / 70+） | 0（1） | **97** | CLEARED | 19 / 1 / 0 / 0 | 2小節のノリに乗って高得点 |
| BEG 05 | BACKBEAT CALL（1B / 96 / 7 / 70+） | 0（1） | **92** | CLEARED | 6 / 1 / 0 / 0 | 安定して通過 |
| BEG 06 | SIXTEEN RUN（2B / 96 / 27 / 70+） | 0（1） | **96** | CLEARED | 25 / 2 / 0 / 0 | `NEXT` でそのまま **INT 01 へ遷移** |
| INT 01 | OFFBEAT（1B / 100 / 5 / 70+） | 0（1） | **90** | CLEARED | 4 / 1 / 0 / 0 | 少打数の裏拍を1発通過 |
| INT 02 | GHOST FUNK（2B / 100 / 21 / 70+） | 0（1） | **86** | CLEARED | 16 / 5 / 0 / 1 | ゴーストの粒が心地よい |
| INT 03 | DISPLACED THREES（2B / 104 / 29 / 70+） | 0（1） | **90** | CLEARED | 24 / 5 / 0 / 1 | 3連系アクセント移動 |
| INT 04 | SECOND LINE（2B / 104 / 20 / 70+） | 0（1） | **78** | CLEARED | 12 / 8 / 0 / 1 | 跳ねたノリで通過 |
| INT 05 | STOP AND GO（2B / 108 / 16 / 70+） | 0（1） | **93** | CLEARED | 14 / 2 / 0 / 0 | 休符のキメが気持ちよい |
| INT 06 | PUSH BEAT（2B / 112 / 21 / 70+） | 0（1） | **80** | CLEARED | 13 / 8 / 0 / 0 | `NEXT` でそのまま **ADV 01 へ遷移** |
| ADV 01 | TRIPLET ROLL（1B / 104 / 14 / 70+） | 0（1） | **82** | CLEARED | 11 / 2 / 1 / 1 | 3連ロール導入（[play-advanced-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/play-advanced-01.png)） |
| ADV 02 | FLAM FILL（1B / 108 / 15u·18h / 70+） | 0（1） | **83** | CLEARED | 11 / 3 / 1 / 0 | フラムが素直に通る |
| ADV 03 | LESSON 25（2B / 120 / 24u·33h / 70+） | 0（1） | **87** | CLEARED | 18 / 6 / 0 / 0 | 安定して通過 |
| ADV 04 | SWISS ARMY（2B / 112 / 31u·40h / 70+） | 0（1） | **79** | CLEARED | 21 / 9 / 1 / 2 | フラム＋3連の歯ごたえ |
| ADV 05 | STREET CADENCE（4B / 116 / 46u·63h / 70+） | 0（1） | **86** | CLEARED | 34 / 12 / 0 / 0 | 4小節を叩き切る満足感 |
| ADV 06 | LINEAR BREAK（2B / 126 / 26u·30h / 70+） | 0（1） | **81** | CLEARED | 20 / 3 / 3 / 1 | `NEXT` でそのまま **EXT 01 へ遷移**（[normal-advanced-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/normal-advanced-06-final.png)） |
| EXT 01 | MACHINE GUN（2B / 132 / 34u·35h / 70+） | **1**（2） | **86** | CLEARED | 27 / 5 / 2 / 0 | **67（NEED 70+）→ 86**。EXTREME の洗礼として 1 回リトライ |
| EXT 02 | GHOST RIOT（2B / 144 / 27u·27h / 70+） | 0（1） | **92** | CLEARED | 23 / 4 / 0 / 0 | 強弱の骨格が掴みやすい |
| EXT 03 | DRUM CORPS（4B / 138 / 55u·66h / 70+） | 0（1） | **89** | CLEARED | 45 / 8 / 2 / 0 | 4小節を力強く通過 |
| **EXT 04** | **TRIPLET STORM**（2B / **136** / 39u·43h / 70+） | **3**（4） | **75** | **CLEARED** | 26 / 7 / 6 / 0 | **68 → 54 → 62 → 75** と 3 回リトライで突破（[normal-extreme-04-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/normal-extreme-04-final.png)） |
| EXT 05 | BLAST CHAMBER（4B / 152 / 57u·60h / 70+） | 0（1） | **75** | CLEARED | 37 / 14 / 6 / 3 | 高速 4 小節をギリギリ突破（[normal-extreme-05-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/normal-extreme-05-final.png)） |
| EXT 06 | THE GAUNTLET（8B / 144 / 112u·130h / **80+**） | **1**（2） | **80** | **ALL CLEAR** | 82 / 19 / 11 / 3 | **77（NEED 80+）→ 80**。`NEXT: SONG` ボタン表示を確認（[normal-extreme-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/normal-extreme-06-final.png)）。押下時は `SONG` タブ未訪問だとクラッシュ（[bug-next-song-freeze.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/bug-next-song-freeze.png)） |
| SONG | SHINING STAR（16B / 158 / 39 / **85+**） | 0（1） | **87** | CLEARED | 30 / 9 / 0 / 1 | `SONG` タブから開始して通過。追加 3 シードでも **92 / 85 / 88**（[normal-song-01-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/normal-song-01-final.png)） |

### うまい人（`skilled`）での EXTREME・SONG 通し記録

| ステージ | タイトル | リトライ回数（試行数） | 最終スコア | 判定 | 内訳（E / O / M / X） | 観察 |
|---|---|---:|---:|---|---|---|
| EXT 01 | MACHINE GUN | 0（1） | **91** | CLEARED | 28 / 6 / 0 / 0 | 安定クリア |
| EXT 02 | GHOST RIOT | 0（1） | **98** | CLEARED | 26 / 1 / 0 / 0 | ほぼ完璧 |
| EXT 03 | DRUM CORPS | 0（1） | **96** | CLEARED | 52 / 2 / 1 / 0 | 安定クリア |
| EXT 04 | TRIPLET STORM | 0（1） | **93** | CLEARED | 34 / 5 / 0 / 0 | 1発で余裕のクリア |
| EXT 05 | BLAST CHAMBER | 0（1） | **98** | CLEARED | 55 / 2 / 0 / 0 | ほぼ完璧 |
| EXT 06 | THE GAUNTLET | 0（1） | **92** | **ALL CLEAR** | 97 / 13 / 2 / 0 | 8小節を余裕で `ALL CLEAR`（[skilled-ext-06-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/skilled-ext-06-result.png)） |
| SONG | SHINING STAR | 0（1） | **98** | CLEARED | 38 / 1 / 0 / 0 | 高得点クリア（[skilled-song-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/skilled-song-result.png)） |

### EXTREME の並び（リトライ回数 `1, 0, 0, 3, 0, 1`）と難易度カーブ
- Round 4 で突発的な崖だった `EXT 04 TRIPLET STORM`（5回連続失敗）が、BPM 150→136 への調整により **3 回リトライ（`68 → 54 → 62 → 75`）で突破できる山場**に収まった。
- `EXT 04` の追加 5 シード（`12101〜12105`）でも `63 / 55 / 58 / 73 / 66` となり、ふつうの人にとっては「2〜4 回粘れば通る、EXTREME 中盤の山」として機能している。`EXT 01`（`67 → 86`）で一度引き締め、`EXT 04`（3回リトライ）を乗り越え、最後に `EXT 06 THE GAUNTLET`（`77 → 80 ALL CLEAR`）で締める階段が気持ちよく並んでいる。

---

## 2. 段階1の仕上がりの評価（[PLAN.md](file:///home/sho/Workspace/snare-mimic/PLAN.md) の目安ごと）

| 一通りできた、の目安 | 判定 | 満たしている点／足りない点 |
|---|---|---|
| **1. 24ステージと曲モードを、スマホのブラウザで最初から最後まで迷わず遊べる。** | **あと少し足りない（必須1件あり）** | **満たしている**：390×844（iPhone 13）・375×667（iPhone SE）・320×568 のすべてでタイトル・プレイ・結果が1画面に収まり（横スクロール 0、最小 320px 幅でもパッド `255px` 確保）、`prefers-reduced-motion: reduce` でもエラーなく動作する。新しい進捗バー（`--progress`）、`BEST` バッジ、`PASS` 目盛り、`SONG` の導入・結果演出も分かりやすい。<br>**足りない**：**`EXT 06` を `ALL CLEAR` して `NEXT: SONG` を押しても、`SONG` タブを一度も開いていないと音源未読込でクラッシュして画面が固まる**ため、初見で `BEG 01` から順番に最後まで通す一本の導線が途中で止まってしまう。 |
| **2. AGY 実プレイで「面白い」が続き、必須の指摘が出ない。曲モードで拍のずれの指摘が出ない。** | **あと少し足りない（必須1件あり）** | **満たしている**：面白さの判定は引き続き「面白い」。Round 4 で唯一残っていた `EXT 04` の必須指摘は解消された。曲モードは拍・小節のずれがなく、`normal` 4シード（`87, 92, 85, 88`）および `skilled`（`98`）で安定クリアできている。<br>**足りない**：上記の **`NEXT: SONG` 遷移時のクラッシュ** が必須の指摘として 1 件発生した。 |
| **3. 遊んだ人の感想で、叩きづらさ・理不尽さの指摘が残っていない。** | **満たしている** | **満たしている**：Round 4 まで残っていた `EXT 04` の過密（BPM 150→136）と、速い音の直後の通常音符の許容幅引きずり（`early` / `late` 非対称化により `2.3·5` の `late` 側が `exact 35ms / good 90ms` に回復）が解消され、叩きづらさ・理不尽さの指摘はなくなった。 |

---

## 3. 面白さの判定と理由

**判定：面白い**

### 理由
1. **段階1の見た目・演出の仕上げが「手応え」と「わかりやすさ」にしっかり効いている**
   - **進捗表示**：タイトル画面の難易度タブ下部に緑のプログレスバーが伸び（[title-after-extreme.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/title-after-extreme.png)、[title-after-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/title-after-song.png)）、`6 / 6`・`1 / 1` と `BEST 86` のチケット風バッジが並ぶため、「いま自分がどこまで進み、次に何を埋めればよいか」が直感的に見える。
   - **曲の導入と結果演出**：`SONG` タブのレコード盤アートとクレジット表示（[tab-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/tab-song.png)）、プレイ時の `LEAD IN` → `GET READY` → `YOUR TURN.` へ続くレコード背景演出（[play-song-leadin.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/play-song-leadin.png)、[play-song-ready.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/play-song-ready.png)、[play-song-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/play-song-01.png)）、結果画面の `SONG RESULT` スリーブ帯（[normal-song-01-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/normal-song-01-final.png)）まで一連の統一感があり、24ステージ後の特別ステージとしての特別感がちゃんと出ている。クレジット「音楽：魔王魂」もタイトル・プレイ中ヘッダー・結果ヘッダーのすべてで視認できる。
   - **合格点の目盛り**：スコアバー上に `70%` / `80%` / `85%` の白い目盛りと `PASS 70+` / `PASS 80+` / `PASS 85+` が付いたことで、79 点で落ちたとき（[check-ext06-fail79.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/check-ext06-fail79.png)、[check-song-fail79.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/check-song-fail79.png)）に「あと1歩届かなかった」感覚が視覚的に伝わり、もう1回叩きたくなる。
2. **EXTREME を含めた 24 ステージのリズムの階段が破綻なく繋がった**
   - `BEG`（全1発）→ `INT`（全1発）→ `ADV`（79〜87点で引き締まり）→ `EXT`（`EXT 01` で1リトライ、`EXT 04` で3リトライ、`EXT 06` で1リトライして `ALL CLEAR`）という波が、初めて遊ぶ人にとってちょうどよい達成感になっている。
3. **小型画面でもパッドの叩きやすさを損なっていない**
   - 320×568 端末（[vp-w320-title.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/vp-w320-title.png)、[vp-w320-song-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/vp-w320-song-play.png)）でも横スクロールせず、パッドは `255×255px` を維持している。

---

## 4. 指摘（面白さに効く順）

### 1. [必須] `EXT 06 THE GAUNTLET` を `ALL CLEAR` した直後に `NEXT: SONG` を押すとエラーで固まる
- **どこで何が起きたか**：初回起動から `BEG 01` → … → `EXT 06` まで順に遊び、**一度もタイトル画面の `SONG` タブを開かずに** `EXT 06` を `ALL CLEAR` して右下ボタン `NEXT: SONG` をタップすると、`PAGEERROR: TypeError: Cannot destructure property 'version' of 'songAudio[ph.id]' as it is undefined.` が発生し、プレイ画面がフリーズする（[bug-next-song-freeze.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/bug-next-song-freeze.png)）。画面は上部が `SONG · 音楽：魔王魂` に切り替わる一方、見出しは空欄、パッドは `WAIT` のまま止まり、前ステージ `EXT 06` の `BAR 8 / 8` レーンが残ったまま進行不能になる（`run.t` が未設定）。
- **原因**：`js/game.js` において、同梱音源の取得 `tryBundled(ph)` はタイトル画面で `SONG` タブを開いたとき（`renderSongPanel`）にのみ呼ばれ、デコード `loadSong(ph, buf, true)` もタイトルの `#startBtn` クリック時にのみ実行される。一方 `#nextBtn` は `startStage(k)` を直接呼ぶため、`SONG` タブ未訪問のまま `NEXT: SONG` を押すと `songAudio['song-shining-star']` が `undefined` のまま `scheduleSong(r)` が実行されてクラッシュする。
- **どう直すとよいか**：`#nextBtn` から `SONG` を起動する際（または `startStage` で `ph.song` を開く際）に、`songAudio[ph.id]` が無ければ同梱音源の取得・デコード（`loadSong`）を待ってから `scheduleSong` を開始する。もし同梱音源が取得／デコードできない環境だった場合もクラッシュさせず、曲タブへ戻して案内を表示する。

### 2. [軽微] `EXT 06` のプレイ画面右端に、次小節1拍目の連符括弧 `┌3` の左端がわずかに覗く
- **どこで何が起きたか**：4周目で指摘した右端の `B2` ラベルの見切れは解消されたが、`EXT 06` の 1 小節目プレイ中（[check-ext06-play-b2edge.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/check-ext06-play-b2edge.png)）の右端バーライン上部に、2小節目1拍目先頭の3連符括弧 `┌3` の端だけが 2〜3px 見えている。プレイ上の支障はないが、次の小節にはみ出す括弧描画もクリップまたは非表示にするとさらにすっきりする。

---

## 5. 4周目の指摘（[ROUND4.md](file:///home/sho/Workspace/snare-mimic/playtest/ROUND4.md)）の確認結果

| # | Round 4 の指摘内容 | 確認結果 | 詳細・根拠 |
|---:|---|---|---|
| 1 | [必須] `EXT 04 TRIPLET STORM` だけが突出して過密・高難度で、ふつうの人が 5 回連続で詰まる | **解消済み** | BPM 150→136 の調整を確認（[inspect.json](file:///home/sho/Workspace/snare-mimic/playtest/round5/inspect.json)）。`normal` の通しプレイで **`68 → 54 → 62 → 75 (CLEARED)`**（リトライ 3 回：[normal-extreme-04-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/normal-extreme-04-final.png)）、追加 5 シードでも `73` 点でクリアが出ており、EXTREME の中で納得感のある難しさに収まった。`skilled` は 1 発 93 点。 |
| 2 | [推奨] `EXT 06 THE GAUNTLET` を `ALL CLEAR` した後のボタンが `PLAY AGAIN` で `BEG 01` に戻り、`SONG` へ繋がらない | **一部解消（不具合あり・必須 #1 へ）** | `EXT 06 ALL CLEAR` 時の右下ボタンが **`NEXT: SONG`** に変わったことを確認（[normal-extreme-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/normal-extreme-06-final.png)、[skilled-ext-06-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/skilled-ext-06-result.png)）。ただし `SONG` タブ未訪問の状態で押すと音源未ロードによる `TypeError` で固まるため、最後まで通しで機能するよう修正が必要。 |
| 3 | [推奨] 速い音符の直後にある通常音符の判定幅まで狭まりすぎている箇所がある（`EXT 04` の `2.3·5`） | **解消済み** | `EXT 04` のユニット判定幅を実測し、32分4連直後の `2.3·5`（`ACCENT`, `dur: 240ms`）が **`early: exact 17.6ms / good 27.6ms`** に対して **`late: exact 35ms / good 90ms / loose 90ms`** と非対称に広がっていることを確認（[skilled-and-checks.json](file:///home/sho/Workspace/snare-mimic/playtest/round5/skilled-and-checks.json)）。意図的に `+27ms` 遅らせた打鍵（実到達 `+45.2ms`）でも `MISS` にならず `OFF` として拾われた。 |
| 4 | [軽微] 高密度譜面での拍番号と `┌32┐` 括弧・右端 `B2` 表示のわずかな干渉 | **ほぼ解消済み** | `ADV 06` の 4 拍目で拍番号 `4` と `┌32┐` の縦マージンが空いて重なりが解消された（[check-adv06-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/check-adv06-result.png)）。`EXT 06` プレイ画面右端バーラインの `B2` ラベル見切れも解消された（次小節頭の `┌3` 左端のみ 2〜3px 残存：[check-ext06-play-b2edge.png](file:///home/sho/Workspace/snare-mimic/playtest/round5/check-ext06-play-b2edge.png)）。 |
