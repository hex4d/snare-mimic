# 実プレイ・ループ 4周目 評価レポート（ROUND 4：段階1の仕上がりの確認）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 縦持ち相当（390×844 / touch 有効 / DPR 2）および小型画面確認として iPhone SE 相当（375×667）
- 関連ファイル：[inspect.js](file:///home/sho/Workspace/snare-mimic/playtest/round4/inspect.js)、[run-playthrough.js](file:///home/sho/Workspace/snare-mimic/playtest/round4/run-playthrough.js)、[run-skilled-and-checks.js](file:///home/sho/Workspace/snare-mimic/playtest/round4/run-skilled-and-checks.js)、[diagnose-ext04-and-ux.js](file:///home/sho/Workspace/snare-mimic/playtest/round4/diagnose-ext04-and-ux.js)、[playthrough-normal.json](file:///home/sho/Workspace/snare-mimic/playtest/round4/playthrough-normal.json)、[skilled-and-checks.json](file:///home/sho/Workspace/snare-mimic/playtest/round4/skilled-and-checks.json)、[diagnose.json](file:///home/sho/Workspace/snare-mimic/playtest/round4/diagnose.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音（スネア音色、メトロノーム音、同梱の「シャイニングスター」ショート版の楽曲音声）を直接聞き取ることができない。また、魔王魂の規約に基づき音源ファイルそのものは開かず・解析していない。そのため本レポートの評価は、`window.__snare.run` / `window.__snare.res` / `window.__snare.compiled` の実測値、Web Audio API 上のタイミング同期、実タップおよび人間プロファイルによる入力結果、画面表示・スクリーンショットから観測できる範囲に基づいている。

---

## 1. 通しのプレイ記録

### プレイ方針と叩き方
- **ふつうの人（`normal`）**：Round 1〜3 と同一プロファイル（bias `+11 ms` / SD `±20 ms`、速い音符 bias `+14 ms` / SD `±27 ms`、32分・高密度抜け率 `12%`、装飾音落ち `35%`、最短打鍵間隔 `52 ms`、揺れ幅 `9 ms`、誤タップ率 `2%`）で、初回アクセス（`localStorage` 空）から `BEG 01` → `EXT 06` → `SONG` の順に全 25 ステージを通しプレイ。合格するまで `#retryBtn` でリトライ（各ステージ最大 5 回＝初回＋リトライ 4 回まで）し、合格後は `#nextBtn` で次ステージへ進む流れを実プレイで確認した。
- **うまい人（`skilled`）**：bias `+3 ms` / SD `±9 ms`（速い音符 bias `+5 ms` / SD `±15 ms`、装飾音落ち `6%`、最短打鍵間隔 `36 ms`）で `EXT 01`〜`EXT 06` および `SONG` を通した。
- 全プレイを通じて JS エラー・コンソールエラーは **0 件**。

### 全 24 ステージ＋曲モード 通し記録（`normal`）

| ステージ | タイトル（小節 / BPM / 打数 / 合格点） | リトライ回数（試行数） | 最終スコア | 判定 | 内訳（E / O / M / X） | 試行推移・導線・観察 |
|---|---|---:|---:|---|---|---|
| BEG 01 | FIRST HIT（1B / 80 / 6 / 70+） | 0（1） | **83** | CLEARED | 4 / 2 / 0 / 0 | 初見の入り口として `WAIT`→`READY`→`TAP` が明瞭（[ux-beg01-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/ux-beg01-listen.png)、[ux-beg01-yourturn.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/ux-beg01-yourturn.png)） |
| BEG 02 | ROCK FILL（1B / 84 / 9 / 70+） | 0（1） | **88** | CLEARED | 7 / 2 / 0 / 0 | 安定して通過 |
| BEG 03 | MARCH STEP（1B / 88 / 9 / 70+） | 0（1） | **83** | CLEARED | 6 / 3 / 0 / 0 | 安定して通過 |
| BEG 04 | COUNT OFF（2B / 92 / 20 / 70+） | 0（1） | **95** | CLEARED | 18 / 2 / 0 / 0 | 2小節のノリに乗って高得点 |
| BEG 05 | BACKBEAT CALL（1B / 96 / 7 / 70+） | 0（1） | **82** | CLEARED | 6 / 0 / 1 / 1 | ミス1＋EXTRA1でも余裕をもって通過 |
| BEG 06 | SIXTEEN RUN（2B / 96 / 27 / 70+） | 0（1） | **90** | CLEARED | 22 / 5 / 0 / 0 | `NEXT` でそのまま **INT 01 へ自動遷移** |
| INT 01 | OFFBEAT（1B / 100 / 5 / 70+） | 0（1） | **90** | CLEARED | 4 / 1 / 0 / 0 | 少打数の裏拍を1発で通過 |
| INT 02 | GHOST FUNK（2B / 100 / 21 / 70+） | 0（1） | **86** | CLEARED | 16 / 5 / 0 / 1 | ゴーストの粒が心地よい |
| INT 03 | DISPLACED THREES（2B / 104 / 29 / 70+） | 0（1） | **91** | CLEARED | 25 / 4 / 0 / 1 | 3連系アクセント移動が楽しい |
| INT 04 | SECOND LINE（2B / 104 / 20 / 70+） | 0（1） | **88** | CLEARED | 18 / 1 / 1 / 2 | 跳ねたノリで快調 |
| INT 05 | STOP AND GO（2B / 108 / 16 / 70+） | 0（1） | **90** | CLEARED | 13 / 3 / 0 / 0 | 休符のキメが気持ちよい |
| INT 06 | PUSH BEAT（2B / 112 / 21 / 70+） | 0（1） | **92** | CLEARED | 18 / 3 / 0 / 0 | `NEXT` でそのまま **ADV 01 へ自動遷移** |
| ADV 01 | TRIPLET ROLL（1B / 104 / 14 / 70+） | 0（1） | **82** | CLEARED | 11 / 2 / 1 / 1 | 3連ロール導入 |
| ADV 02 | FLAM FILL（1B / 108 / 15u·18h / 70+） | 0（1） | **83** | CLEARED | 11 / 3 / 1 / 0 | フラム判定が素直に通る |
| ADV 03 | LESSON 25（2B / 120 / 24u·33h / 70+） | 0（1） | **71** | CLEARED | 12 / 11 / 1 / 1 | ここで一気に 71 点の引き締まり |
| ADV 04 | SWISS ARMY（2B / 112 / 31u·40h / 70+） | 0（1） | **78** | CLEARED | 20 / 10 / 1 / 2 | フラム＋3連の歯ごたえ |
| ADV 05 | STREET CADENCE（4B / 116 / 46u·63h / 70+） | 0（1） | **90** | CLEARED | 37 / 9 / 0 / 0 | 4小節のマーチング調で快感がある |
| ADV 06 | LINEAR BREAK（2B / 126 / 26u·30h / 70+） | **1**（2） | **79** | CLEARED | 18 / 6 / 2 / 1 | 66（NEED 70+）→ **79**。`NEXT` で **EXT 01 へ自動遷移**（[normal-advanced-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-advanced-06-final.png)） |
| EXT 01 | MACHINE GUN（2B / 132 / 34u·35h / 70+） | 0（1） | **75** | CLEARED | 22 / 7 / 5 / 0 | 32分の速さで 75 点ギリギリ突破（[normal-extreme-01-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-extreme-01-final.png)） |
| EXT 02 | GHOST RIOT（2B / 144 / 27u·27h / 70+） | 0（1） | **85** | CLEARED | 21 / 5 / 1 / 1 | 高速だが強弱の骨格が掴みやすい |
| EXT 03 | DRUM CORPS（4B / 138 / 55u·66h / 70+） | 0（1） | **82** | CLEARED | 40 / 12 / 3 / 1 | 4小節を叩き切る満足感 |
| **EXT 04** | **TRIPLET STORM**（2B / 150 / 39u·43h / 70+） | **4（5 / 上限）** | **58** | **NEED 70+（未クリア）** | 16 / 14 / 9 / 0 | **64 → 53 → 66 → 64 → 58** と 5 回すべて未達。ここで足止め（[normal-extreme-04-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-extreme-04-final.png)） |
| EXT 05 | BLAST CHAMBER（4B / 152 / 57u·60h / 70+） | 0（1） | **80** | CLEARED | 39 / 14 / 4 / 1 | EXT 04 を飛ばすと 1 発 80 点でクリア（[normal-extreme-05-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-extreme-05-final.png)） |
| EXT 06 | THE GAUNTLET（8B / 144 / 112u·130h / **80+**） | **2**（3） | **80** | **ALL CLEAR** | 80 / 22 / 10 / 1 | **75 → 67 → 80**。右下ボタンが **`PLAY AGAIN`** になり押すと `BEG 01` に戻る（[normal-extreme-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-extreme-06-final.png)） |
| SONG | SHINING STAR（16B / 158 / 39 / **85+**） | 0（1） | **90** | CLEARED | 32 / 7 / 0 / 1 | 追加 3 シードでも **93 / 88 / 83（NEED 85+）** と適度な緊張感（[normal-song-01-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-song-01-final.png)） |

### うまい人（`skilled`）での EXTREME・SONG 通し記録

| ステージ | タイトル | リトライ回数（試行数） | 最終スコア | 判定 | 内訳（E / O / M / X） | 観察 |
|---|---|---:|---:|---|---|---|
| EXT 01 | MACHINE GUN | 0（1） | **92** | CLEARED | 29 / 5 / 0 / 0 | 安定クリア |
| EXT 02 | GHOST RIOT | 0（1） | **98** | CLEARED | 26 / 1 / 0 / 0 | ほぼ完璧 |
| EXT 03 | DRUM CORPS | 0（1） | **93** | CLEARED | 49 / 5 / 1 / 0 | 安定クリア |
| EXT 04 | TRIPLET STORM | 0（1） | **92** | CLEARED | 33 / 6 / 0 / 0 | `skilled`（SD ±15ms / 最短 36ms）なら 1 発突破 |
| EXT 05 | BLAST CHAMBER | 0（1） | **98** | CLEARED | 55 / 2 / 0 / 0 | ほぼ完璧 |
| EXT 06 | THE GAUNTLET | 0（1） | **95** | ALL CLEAR | 103 / 7 / 2 / 0 | 8小節を余裕をもって `ALL CLEAR`（[skilled-ext-06-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/skilled-ext-06-result.png)） |
| SONG | SHINING STAR | 0（1） | **100** | CLEARED | 39 / 0 / 0 / 0 | 100 点満点 |

### 難しさの階段（`normal` のリトライ回数とスコア帯の並び）
- **BEGINNER（`0, 0, 0, 0, 0, 0` / スコア 82〜95）**：全ステージ 1 発通過でテンポよく基本操作と強弱を覚えられる。
- **INTERMEDIATE（`0, 0, 0, 0, 0, 0` / スコア 86〜92）**：裏拍・ゴースト・セカンドライン・休符とフレーズが大きく広がりつつ、迷わず爽快に進める。
- **ADVANCED（`0, 0, 0, 0, 0, 1` / スコア 71〜90）**：`ADV 03`（71 点）〜 `ADV 04`（78 点）で一気にスコアが引き締まり、締め `ADV 06` で初めてリトライ 1 回（`66 → 79`）が入る綺麗な階段。
- **EXTREME（`0, 0, 0, 4[未達], 0, 2` / スコア 58〜85）**：`EXT 01〜03` と `EXT 05` を 75〜85 点で切り抜け、最後の `THE GAUNTLET` で 2 回リトライの末に 80 点で `ALL CLEAR` する山場ができている。ただし **`EXT 04 TRIPLET STORM` だけが 5 回連続失敗（最高 66 点）** となり、階段の途中に突発的な崖ができている。
- **SONG（`0` / スコア 90、追加シード 93・88・83）**：85 点合格ラインにより「基本は楽しく乗れるが、少し雑に叩くと 83 点で落ちる」絶妙な手応えになっている。

---

## 2. 段階1の仕上がりの評価（[PLAN.md](file:///home/sho/Workspace/snare-mimic/PLAN.md) の目安ごと）

| 一通りできた、の目安 | 判定 | 満たしている点／足りない点 |
|---|---|---|
| **1. 24ステージと曲モードを、スマホのブラウザで最初から最後まで迷わず遊べる。** | **概ね満たしている（あと少し足りない）** | **満たしている**：390×844（iPhone 13）と 375×667（iPhone SE）のどちらでもタイトル・プレイ・結果が1画面に収まる（[se-title.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/se-title.png)、[se-song-title.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/se-song-title.png)）。`WAIT` 中の誤タップは無視され（`tapsLen: 0`）、進捗もリロード後も保持される。`BEG 06 → INT 01`、`INT 06 → ADV 01`、`ADV 06 → EXT 01` は `NEXT` 1 タップで途切れず進める。<br>**足りない**：`EXT 06` を `ALL CLEAR` した後の右下ボタンが `PLAY AGAIN` になっており、押すと `BEG 01` に戻るため、24 ステージを終えた人がそのまま **`SONG` モードに誘導されない**。 |
| **2. AGY 実プレイで「面白い」が続き、必須の指摘が出ない。曲モードで拍のずれの指摘が出ない。** | **あと1歩で達成（必須1件あり）** | **満たしている**：面白さの判定は引き続き「面白い」。`SONG` モードは拍・小節のずれがなく、85 点合格化により 2・4 拍だけの抜け道（79 点）も塞がれた。<br>**足りない**：**`EXT 04 TRIPLET STORM` だけが必須の指摘（`normal` 5回連続未達）として残っている**。ここさえ直れば必須指摘ゼロになる。 |
| **3. 遊んだ人の感想で、叩きづらさ・理不尽さの指摘が残っていない。** | **あと1歩で達成（`EXT 04` に残存）** | **満たしている**：3周目までに挙がっていた理不尽さ（少打数での重い減点、フラムの前後逆転、フライングで1拍目アクセント消失、`THE GAUNTLET` の70点クリア）はすべて解消された。<br>**足りない**：`EXT 04 TRIPLET STORM` の「BPM 150 で 16分3連（66.7ms 間隔）連続＋32分4連（50ms 間隔）」は単一パッドでふつうの人が叩くには物理的に過密で、直後の音符の判定幅引きずりも残っている。 |

---

## 3. 面白さの判定と理由

**判定：面白い**

### 理由
1. **通しで遊んだときのリズムの階段と締めくくりが心地よい**：BEGINNER〜INTERMEDIATE でスネアの強弱・裏拍・ゴーストをテンポよく体験し、ADVANCED で 3 連・フラムに苦戦し始め（`ADV 06` で初リトライ）、EXTREME の最後 `THE GAUNTLET` で「75 → 67 → 80 (`ALL CLEAR`)」と 3 度目の正直で壁を越える流れがしっかり機能している。
2. **判定への納得感とリトライ欲が高い**：結果画面の `MODEL / YOU` 2レーン、小節ミニマップ、1打ごとの `EXACT / OFF / MISS / EXTRA` と `delta (ms)` 表示、さらに `▶ YOU` / `▶ MODEL` の聴き比べにより、「なぜ落ちたか・どこを直せば次通るか」が即座に分かる。`BEG 01` の `EXTRA` 減点緩和（`-4点`）も効いており、入門から理不尽さを感じにくい。
3. **音楽シミュレーターとしての見た目の完成度が高い**：黒・クリーム・オレンジを基調にしたパッドやタイムラインの視認性、打鍵時のリム発光と判定バッジ（`✓ EXACT` / `△ OFF LATE`）の即時反応、タイトル画面の達成進捗表示（`6 / 6` 緑字と `BEST` 表示：[title-after-extreme.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/title-after-extreme.png)）まで一通りの手触りが整っている。

---

## 4. 指摘（面白さに効く順）

### 1. [必須] `EXT 04 TRIPLET STORM` だけが突出して過密・高難度で、ふつうの人が 5 回連続で詰まる
- **どこで何を感じたか**：`EXT 01`（75点）・`EXT 02`（85点）・`EXT 03`（82点）・`EXT 05`（80点）をすべて 1 発で抜けるふつうの人（`normal`）が、`EXT 04 TRIPLET STORM` だけは **5 回連続で不合格（`64 → 53 → 66 → 64 → 58`）** になった（[normal-extreme-04-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-extreme-04-final.png)）。原因を調べたところ、BPM 150 で **16 分 3 連（`66.7 ms` 間隔＝秒間 15 打）が 5 拍** と **32 分 4 連（`50.0 ms` 間隔＝秒間 20 打）** が続いており、判定窓もそれぞれ `good: ±33.3 ms`・`±25.0 ms` まで狭まっている。遅れ癖ゼロ・抜けゼロ（`bias=0, drop=0`）の条件にしても人間の揺らぎ（SD ±20〜27 ms）だけで **`65 点 / 9 MISS`** になり、直後の `EXT 05` より明らかに難しい壁になっている。
- **どう直すとよいか**：`EXT 04` の BPM を `132〜136` 程度に下げるか、16 分 3 連連続の一部を 8 分 3 連＋アクセント区切りに整理し、`EXT 03` と `EXT 05` の間に収まる難易度へ均す。

### 2. [推奨] `EXT 06 THE GAUNTLET` を `ALL CLEAR` した後のボタンが `PLAY AGAIN` で `BEG 01` に戻り、`SONG` へ繋がらない
- **どこで何を感じたか**：`BEG 06 → INT 01`、`INT 06 → ADV 01`、`ADV 06 → EXT 01` まではすべて `NEXT` で次の難易度へシームレスに進めるのに、`EXT 06` を `ALL CLEAR` したときだけ右下ボタンが **`PLAY AGAIN`** に変わり（[normal-extreme-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-extreme-06-final.png)）、押すと `SONG` ではなく `BEG 01 FIRST HIT` に戻った。24 ステージを順に攻略してきたプレイヤーが、そのまま最後の見せ場である `SONG（SHINING STAR）` に案内されず見落とす可能性がある。
- **どう直すとよいか**：`EXT 06` クリア後の右下ボタンで `SONG` モードへ進む（例：`NEXT: SONG`）か、タイトルへ戻す導線と合わせて `SONG` の存在をわかりやすく案内する。

### 3. [推奨] 速い音符の直後にある通常音符の判定幅まで狭まりすぎている箇所がある（`EXT 04` の `2.3·5`）
- **どこで何を感じたか**：[diagnose.json](file:///home/sho/Workspace/snare-mimic/playtest/round4/diagnose.json) で `EXT 04` の各打の判定窓を確認したところ、32 分 4 連（`dur: 60 ms`）の直後に置かれた `2.3·5`（`ACCENT`, `dur: 240 ms`）の判定幅が、直前の 32 分音符と同じ **`exact: 16 ms / good: 25 ms`** になっており、`+26.9 ms` の自然な打鍵でも `OFF` 判定になった。
- **どう直すとよいか**：32 分音符の「後ろに続く」長い音符（`dur: 240 ms` など）は、直前の間隔だけで `exact / good` を極端に縮めず、次の音までの余裕や音符種別を踏まえて最低幅を保つ。

### 4. [軽微] 高密度譜面での拍番号と `┌32┐` 括弧・右端 `B2` 表示のわずかな干渉
- **どこで何を感じたか**：`ADV 06 LINEAR BREAK` の結果画面（[normal-advanced-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-advanced-06-final.png)）の 4 拍目で拍番号 `4` と `┌32┐` の上部がわずかに接しており、`EXT 06 THE GAUNTLET` のプレイ画面（[play-extreme-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/play-extreme-06.png)）では右端バーライン上の `B2` 表示がキャンバス右端で少し見切れていた。プレイ上の支障はないが、段階1の見た目仕上げとして整えるとさらに引き締まる。
- **どう直すとよいか**：拍番号と連符括弧の縦マージンを 2〜3px 広げ、右端バーラインに次の小節ラベルが乗る場合は描画位置を左に寄せるか非表示にする。

---

## 5. 3周目の指摘（[ROUND3.md](file:///home/sho/Workspace/snare-mimic/playtest/ROUND3.md)）の確認結果

| # | Round 3 の指摘内容 | 確認結果 | 詳細・根拠 |
|---:|---|---|---|
| 1 | [必須] `EXT 06 THE GAUNTLET` の合格ラインが `70+` のままになっている | **解消済み** | 合格ライン `80` を確認。`89E / 23M = 79点` で **`NEED 80+`**（`NEXT` 無効：[check-gauntlet-79.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/check-gauntlet-79.png)）、`normal` の `75点 / 67点` も不合格、3回目の `80点`（[normal-extreme-06-final.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/normal-extreme-06-final.png)）および `83点`・`95点` が **`ALL CLEAR`** になった。 |
| 2 | [推奨] `SONG` モードでフィル無視・2・4拍だけでも `79点` でクリアできてしまう | **解消済み** | 合格ライン `85` を確認。2・4拍バックビートのみ 31 打（フィル 8 箇所全無視）の `79点` は **`NEED 85+`**（不合格：[check-song-backbeat-79.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/check-song-backbeat-79.png)）となり、`normal` の `83点` も不合格、`88 / 90 / 93点` および `skilled` の `100点` が `CLEARED` になった。 |
| 3 | [推奨] 少打数ステージ（`BEG 01`）の `EXTRA` 1 打の減点幅（`-7点`）が重い | **解消済み** | `BEG 01`（6打）で全 6 打 `EXACT` ＋意図的 `EXTRA` 1 打が **`96点`**（`-4点`）、`EXTRA` 2 打が **`93点`**（Round 3 の `86点` から改善：[check-beg01-two-extra.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/check-beg01-two-extra.png)）、`INT 01`（5打）でも `EXTRA` 1 打が **`96点`** になった。 |
| 4 | [軽微] `SONG` タブのラベルからプレイ後に `（同梱）` が落ちる | **解消済み** | 初期表示・`SONG` プレイ後・全ステージ通し後のいずれでも、タイトル画面の `SONG` タブに **`READY · SHORT 版（同梱）`** が維持されることを確認（[check-song-title-after.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/check-song-title-after.png)、[title-after-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round4/title-after-song.png)）。 |
