# 実プレイ・ループ 3周目 評価レポート（ROUND 3）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 縦持ち相当（390×844 / touch 有効 / DPR 2）
- 関連ファイル：[inspect.js](file:///home/sho/Workspace/snare-mimic/playtest/round3/inspect.js)、[probe-song.js](file:///home/sho/Workspace/snare-mimic/playtest/round3/probe-song.js)、[test-song.js](file:///home/sho/Workspace/snare-mimic/playtest/round3/test-song.js)、[test-stages.js](file:///home/sho/Workspace/snare-mimic/playtest/round3/test-stages.js)、[test-followup.js](file:///home/sho/Workspace/snare-mimic/playtest/round3/test-followup.js)、[song-report.json](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-report.json)、[stages-report.json](file:///home/sho/Workspace/snare-mimic/playtest/round3/stages-report.json)、[followup-report.json](file:///home/sho/Workspace/snare-mimic/playtest/round3/followup-report.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音（スネア音色、メトロノーム音、同梱の「シャイニングスター」ショート版の楽曲音声）を直接聞き取ることができない。また、魔王魂の規約に基づき音源ファイルそのものは開かず・解析していない。そのため曲モードの拍・小節の一致およびゲーム挙動の評価は、`window.__snare.run`（`t` / `lat` / `songFrom` / `songGain`）・`window.__snare.compiled`（`bar0Sec` / `beatSec` / `versions` / `units`）・`window.__snare.res`（`jr` / `replay`）・[SONG-ANALYSIS.md](file:///home/sho/Workspace/snare-mimic/design/SONG-ANALYSIS.md) の数値計算、ならびに画面表示・スクリーンショットから観測できる範囲に基づいている。

---

## 1. プレイ記録

### 叩き方の設定
Round 1 / 2 と同一の人間プロファイル（`beginner`: bias +24ms / SD ±38ms、`normal`: bias +11ms / SD ±20ms、`skilled`: bias +3ms / SD ±9ms）に加え、曲モードでは `exact`（0ms 狙い）・実タッチ（`touchscreen.tap`）・**2・4拍バックビートのみ（フィル無視）** を実施。該当ステージでは境界タップ検証（遅れタップ・早め前打音フラム・フライング）も実施した。全プレイを通じて JS エラー・コンソールエラーは 0 件。

### SONG モード（`SHINING STAR`：16B / BPM 158 / 39 units / 39 hits）

| 叩き方 | 回数 | スコア | 判定 | 内訳（E / O / M / X） | 備考・観察 |
|---|---:|---:|---|---|---|
| exact（0ms 狙い） | 1 | **100** | CLEARED | 39 / 0 / 0 / 0 | 全 39 打を EXACT。`RETRY` が `.btn.primary` 化（[song-probe-exact-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-probe-exact-result.png)） |
| 実タッチ（`touchscreen.tap`） | 1 | **100** | CLEARED | 39 / 0 / 0 / 0 | パッド実タップで反応遅延なく全打 EXACT（[song-realtouch-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-realtouch-result.png)） |
| skilled（seed 5002） | 1 | **98** | CLEARED | 38 / 1 / 0 / 0 | `11.4`（+36.5ms）のみ `OFF`（[song-skilled-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-skilled-result.png)） |
| normal（seed 5001） | 1 | **82** | CLEARED | 25 / 14 / 0 / 0 | 158 BPM の `exact(35ms)` を外れた 14 打が `OFF`（[song-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-normal-result.png)） |
| beginner（seed 5003） | 1 | **62** | NEED 70+ | 18 / 18 / 3 / 7 | `7.4·2`, `8.4·1`, `11.2·1` の8分/16分フィルで抜け・誤打（[song-beginner-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-beginner-result.png)） |
| **純粋バックビートのみ（31打）** | 1 | **79** | **CLEARED** | 31 / 0 / 8 / 0 | 8箇所のフィル（`7.4·2`, `8.3`, `8.4·1`, `8.4·2`, `11.2·2`, `12.3`, `16.3`, `16.4·2`）を全無視しても **79 点でクリア** |
| **2・4拍単発のみ（28打）** | 1 | **71** | **CLEARED** | 28 / 0 / 11 / 0 | 11 打欠け（`7.4·1`, `11.2·1`, `16.4·1` も無視）でも **71 点でクリア**（[song-backbeat-only-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-backbeat-only-result.png)） |

### 各難易度（入り口・最終・2周目指摘の該当ステージ）

| Stage | タイトル（小節 / BPM / 打数） | 叩き方 | 回数 | スコア | 判定 | 内訳（E / O / M / X） | 備考・観察 |
|---|---|---|---:|---:|---|---|---|
| BEG 01 | FIRST HIT（1B / 80 / 6） | beginner (1001/1004/1005) | 3 | **68 / 83 / 66** | NEED / CLEARED / NEED | 1001: 3/3/0/1 | Round 2 の 45 点（M2/X2）から M=0 の 68 点へ改善（[beg-01-beginner-1001-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/beg-01-beginner-1001-result.png)） |
| BEG 01 | FIRST HIT | normal / skilled | 2 | **100 / 100** | CLEARED | 6 / 0 / 0 / 0 | 安定クリア |
| BEG 06 | SIXTEEN RUN（2B / 96 / 27） | beginner / normal / skilled | 3 | **67 / 92 / 100** | NEED / CLEARED / CLEARED | 14/11/2/3 / 23/4/0/0 / 27/0/0/0 | 段階的にスコア上昇 |
| INT 01 | OFFBEAT（1B / 100 / 5） | beginner / normal / skilled | 3 | **72 / 90 / 100** | CLEARED | 3/2/0/1 / 4/1/0/0 / 5/0/0/0 | `beginner(2001)` が Round 2 (62点) から 72 点でクリア |
| INT 06 | PUSH BEAT（2B / 112 / 21） | beginner / normal / skilled | 3 | **81 / 95 / 100** | CLEARED | 15/6/0/2 / 19/2/0/0 / 21/0/0/0 | 安定 |
| ADV 01 | TRIPLET ROLL（1B / 104 / 14） | beginner / normal / skilled | 3 | **68 / 85 / 100** | NEED / CLEARED / CLEARED | 6/8/0/1 / 10/4/0/0 / 14/0/0/0 | 2拍目 `3` 括弧と `>` の余白確認（[adv-01-bracket-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/adv-01-bracket-listen.png)） |
| ADV 02 | FLAM FILL（1B / 108 / 15u·18h） | normal / skilled | 2 | **73 / 100** | CLEARED | 9/4/2/0 / 15/0/0/0 | FLAM 3 箇所正常 |
| ADV 05 | STREET CADENCE（4B / 116 / 46u·63h） | normal | 1 | **85** | CLEARED | 33 / 13 / 0 / 1 | Bar 3 突入時の `1 B3` と `3` 括弧の重なり解消（[adv-05-bar3-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/adv-05-bar3-play.png)） |
| ADV 06 | LINEAR BREAK（2B / 126 / 26u·30h） | beginner / normal / skilled | 3 | **58 / 83 / 92** | NEED / CLEARED / CLEARED | 13/6/7/2 / 20/4/2/1 / 22/4/0/0 | `ADV` 最終として適切な歯ごたえ |
| EXT 01 | MACHINE GUN（2B / 132 / 34u·35h） | beginner / normal / skilled | 3 | **50 / 74 / 95** | NEED / CLEARED / CLEARED | 14/9/11/3 / 24/4/6/2 / 31/3/0/0 | Round 2 の `normal 63` から 74 点でクリア（[ext-01-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/ext-01-normal-result.png)） |
| EXT 03 | DRUM CORPS（4B / 138 / 55u·66h） | normal / skilled | 2 | **72 / 93** | CLEARED | 29/22/4/1 / 48/7/0/0 | `normal 72` でクリア（[ext-03-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/ext-03-normal-result.png)） |
| EXT 06 | THE GAUNTLET（8B / 144 / 112u·130h） | beginner / normal (4502/4505) / skilled | 4 | **48 / 73 / 71 / 87** | NEED 70+ / **ALL CLEAR** | 48/29/35/21 / 68/31/13/4 / 69/29/14/8 / 88/21/3/0 | **71 点・73 点でも `ALL CLEAR`**（[ext-06-normal-4502-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/ext-06-normal-4502-result.png)） |

### 境界・個別検証プレイ（10 プレイ）

| 検証項目 | 対象 | 入力条件 | スコア | 判定・観察 |
|---|---|---|---:|---|
| 疎な音符の `OFF` 許容幅 | BEG 01 | `1.2·1` を `+98ms`（実測 delta `+108.7ms`） | **91** | `OFF` 救済（`E=5, O=1, M=0, X=0`） |
| 疎な音符の `OFF` 許容幅 | BEG 01 | `1.2·1` を `+110ms`（実測 delta `+112.8ms`） | **91** | `OFF` 救済（`E=5, O=1, M=0, X=0`） |
| 疎な音符の上限外 | BEG 01 | `1.2·1 +100ms(実+89.6)`, `1.4·1 +113ms(実+122.1)` | **68** | `+89.6ms` は `OFF`、`+122.1ms` は `MISS + EXTRA`（[check-beg01-late100-113.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/check-beg01-late100-113.png)） |
| 少打数での `EXTRA` 重み | BEG 01 | 全6打 EXACT ＋ 意図的 `EXTRA` 2打 | **86** | `E=6, X=2`（`EXTRA` 1打あたり約 `-7` 点） |
| フラム（前打音早・本体遅） | ADV 02 | 全3箇所の FLAM を grace `-20.4ms` / main `+26.0ms` | **100** | 全3箇所が `GRACE 1/1`・`✓ EXACT`（[check-adv02-flam.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/check-adv02-flam.png)） |
| フラム（前打音早・本体さらに遅） | ADV 02 | 全3箇所の FLAM を grace `-25.0ms` / main `+30.0ms` | **90** | 全3箇所が `GRACE 1/1`・`graceAfter: false`（`delta +38〜+42ms` のため `OFF`） |
| `GET READY` 末尾フライング | BEG 01 | `-73.2ms`（実 `-66ms`）＋ 1拍目 `+19.7ms` | **93** | `-66ms` は `EXTRA` だが **1拍目は `vel: 1, accent: true` を維持**（[check-beg01-fly73.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/check-beg01-fly73.png)） |
| `GET READY` 末尾フライング（近め） | BEG 01 | `-45.0ms`（実 `-34.7ms`）＋ 1拍目 `+11.7ms` | **93** | `-34.7ms` は `EXTRA`、1拍目 `vel: 1, accent: true` 維持 |
| THE GAUNTLET 合格ライン | EXT 06 | 約 8 割正打（`E=89, O=0, M=23, X=0`） | **79** | **`ALL CLEAR`（80 未満で合格）** |
| THE GAUNTLET 合格ライン下 | EXT 06 | 66 exact / 24 off / 22 miss / 3 extra | **68** | スタンプ表記は **`NEED 70+`**（[check-ext06-threshold.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/check-ext06-threshold.png)） |

---

## 2. 曲モードの評価

### 拍・小節の一致の確認方法と結果

1. **参照パラメータの確認**
   - `window.__snare.compiled[24]`（`song-shining-star`）：`bpm = 158`、`nBars = 16`、`durMs = 24303.797`、`bar0Sec = 0.7843`、`beatSec = 0.3797499`、`leadInBars = 4`、`versions = [{ key: "SHORT", dur: 94.43, chorusBar: 23 }, { key: "FULL", dur: 276.56, chorusBar: 37 }]`。
   - [SONG-ANALYSIS.md](file:///home/sho/Workspace/snare-mimic/design/SONG-ANALYSIS.md)：拍位相 `0.0248 s + n × 0.379750 s`、小節の頭 `0.7843 s + k × 1.51900 s`（`k=0` が曲の頭）、ショート版のサビは `23〜38` 小節（`35.721 s〜`）、フル版のサビは `37〜52` 小節（`56.987 s〜`）。

2. **サビ頭・リードインと `songFrom` の一致計算**
   - 実行時（`normal` ラン）の `window.__snare.run` の実測値：
     - `t.ci1 = 0.474150 s`、`t.listen = t.ci2 = 5.031161 s`、`t.play = 6.550148 s`、`t.end = 31.073946 s`、`songFrom = 29.6452924 s`。
     - `ci2 - ci1 = 4.557011 s`（ちょうど **3 小節 / 12 拍**：`LEAD IN`）、`play - ci2 = 1.518987 s`（ちょうど **1 小節 / 4 拍**：`GET READY`）、合計 `play - ci1 = 6.075998 s`（`leadInBars = 4` 小節）。
     - `songFrom` の式は `bar0Sec + (chorusBar - leadInBars) × 4 × beatSec = 0.7843 + (23 - 4) × 4 × 0.3797499 = 29.6452924 s` と小数点以下 7 桁まで一致。
     - したがって曲の再生開始 `t.ci1` から 4 小節後の `t.play` 時点で、ショート版音源の再生位置は `29.6452924 + 6.0759984 = 35.72129 s` となり、`SONG-ANALYSIS.md` のサビ開始位置 **35.721 s（`k = 23`）に 0.01 ms 以内で一致**する（`FULL` 版でも `0.7843 + 37 × 1.5189996 = 56.98729 s` で一致）。

3. **全 39 音と原曲グリッドとの照合**
   - 全 39 音について `songSec = 35.72129 + u.ms / 1000` を計算し、`bar0Sec = 0.7843 s`・`beatSec = 0.379750 s` の 16 分格子と照合した（[song-report.json](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-report.json) `noteTimingAudit`）。
   - **結果**：冒頭 `1.2`（`ms = 379.75`, `songSec = 36.1010 s`, ショート版 `k=23` 2拍目, 格子差 `-0.01 ms`）から、8 小節目のフィル `8.3`（`47.1137 s`, `k=30` 3拍目, `-0.10 ms`）・`8.4·1`（`47.6833 s`, `k=30` 4拍目裏, `-0.11 ms`）・`8.4·2`（`47.7783 s`, `k=30` 4拍目 16分裏, `-0.11 ms`）、最終 `16.4·2`（`59.8352 s`, `k=38` 4拍目裏, `-0.21 ms`）まで、**全 39 音が 0.21 ms 以内の誤差で原曲の拍・16分格子に完全に乗っている**。

4. **再生中のカーソル・小節表示・ミニマップ・リプレイの追従**
   - プレイ中：`LEAD IN`（3 小節）→ `GET READY`（1 小節、4 拍目 `hBig: "1"` でもパッドは灰色 `READY` のまま：[song-getready_b4.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-getready_b4.png)）→ `YOUR TURN.` へ途切れなく遷移。
   - 小節表示（`#metaBar`）と再生ヘッドは音声出力遅延 `run.lat` を加味した `t.play + lat` 基準で進み（Bar 4 開始 `+27ms` (`< lat 108ms`) 時は `BAR 3 / 16`、`+143ms` (`> lat`) で `BAR 4 / 16`）、実際に音が鳴るタイミングと画面のカーソル・ミニマップが揃っている。Bar 7・8・11・12・16 でもミニマップの赤枠＋白下線プログレスバー・譜面上の音符位置が一致していた（[song-bar7_b4.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-bar7_b4.png)、[song-bar8_b4.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-bar8_b4.png)、[song-bar11_b2.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-bar11_b2.png)、[song-bar12_b3.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-bar12_b3.png)、[song-bar16_b4.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-bar16_b4.png)）。
   - 判定と結果・リプレイ：タップ応答は即時で、`▶ YOU` / `▶ MODEL` ともに `res.replay.songGain` を保持して曲と同期再生し、`BAR 1 / 16` → `BAR 2 / 16` への自動追従、再タップ停止、ミニマップによる Bar 8 / 16 ジャンプ（[song-result-bar8.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-result-bar8.png)、[song-result-bar16.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-result-bar16.png)）がいずれも正常に動作した。

### 新しい譜面はゲームとして叩いて楽しいか
- **良かった点**：小節の頭が完全に修正され、サビ頭から「2・4拍のバックビート＋8小節目のキメ（`7.4·2`, `8.3`, `8.4·1`, `8.4·2`）＋折り返し（`11.2·2`, `12.3`）＋サビ締め（`16.3`, `16.4·1`, `16.4·2`）」というバンドのスネアの骨格に素直に乗れるようになった。158 BPM の 8分/16分フィルは見た目にもリズムの区切りとして効いており、Round 2 であった「原曲と無関係なフラムが乗って叩きづらい」感覚はないはず。
- **気になった点（易しすぎないか）**：全 39 打のうち **31 打（79.5%）が単純な 2・4 拍** で、1〜6 小節（6 小節連続）と 13〜15 小節（3 小節連続）は 2・4 拍の 4 分打ちだけが続く。実プレイで検証したところ、**8 つのフィルを一切叩かず 2・4 拍だけ叩き続けても `79 / 100（CLEARED）`** になってしまい、フィルが「高得点のおまけ」に留まっている。音に合わせて叩く気持ちよさは獲得した一方、スネアゲームとしてはもう少し「フィルを決めないとクリアできない」緊張感や手応えが欲しい。

---

## 3. 面白さの判定

**判定：面白い**

### 理由
1. **曲モードの拍・小節の一致が根本から直り、「曲に合わせて叩く」土台が整った**：`t.play`＝ショート版 23 小節頭（`35.721 s`）の誤差 0.01 ms、全 39 音のグリッド誤差 0.21 ms 以内と極めて高精度で、リプレイやミニマップとの同期も破綻なく機能している。結果画面の `RETRY` ボタン強調（Round 2 #5）も直り、1曲通して気持ちよく周回できる。
2. **2周目の判定・視認性の課題が軒並み解消された**：フラムの前後逆転誤認（Round 2 #3）、`GET READY` フライングによる 1 拍目アクセント消失（#4）、疎な音符（`BEG 01`）の過度な二重罰（#1）、括弧と `>` の干渉（#6）がいずれも直り、操作に対する納得感がさらに高まった。
3. **ただし EXTREME の締め（`THE GAUNTLET`）が未調整な点は惜しい**：合格ライン 80 点化がライブ版に未反映（依然 70+）で、ここだけは 2 周目の期待通りになっていない。

---

## 4. 指摘（面白さに効く順）

### 1. [必須] `EXT 06 THE GAUNTLET` の合格ラインがまだ `70+` のままになっている
- **どこで何を感じたか**：今回の変更点に「THE GAUNTLET（合格を 80 点に）」とあったが、実際にプレイすると `normal` の **73 点・71 点**、意図的欠けテストの **79 点** がすべて `ALL CLEAR` となり、68 点のスタンプも **`NEED 70+`** のままだった（[ext-06-normal-4502-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/ext-06-normal-4502-result.png)、[check-ext06-threshold.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/check-ext06-threshold.png)）。しかも手前の `EXT 01`（normal 74 点）・`EXT 03`（normal 72 点）とほぼ同じ点数帯で通ってしまう。
- **どう直すとよいか**：`THE GAUNTLET` の合格ラインを実際に `80` に設定し、スタンプ・判定表示（`NEED 80+`）も連動させる。

### 2. [推奨] `SONG` モードでフィルをすべて見逃して 2・4 拍だけ叩いても `79 点` でクリアできてしまう
- **どこで何を感じたか**：`SHINING STAR` で 8 箇所のフィル・装飾的リズムをすべてスキップして 2・4 拍の 31 打だけ叩いたところ、`31 / 39` 正打で **`79 / 100（CLEARED）`** になった（`7.4·1`, `11.2·1`, `16.4·1` まで外した 28 打でも **`71 / 100（CLEARED）`**：[song-backbeat-only-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-backbeat-only-result.png)）。1〜6 小節・13〜15 小節に変化がなく、2・4 拍を機械的に刻むだけで通過できてしまうため、ゲームとしての張り合いがやや薄い。
- **どう直すとよいか**：曲モードの合格点を `80+`（または `85+`）に上げてフィル成功をクリア条件に絡めるか、原曲のノリを壊さない範囲で小節つなぎ（4 小節目・14 小節目など）に控えめなゴーストノート／8分アクセントを少し足して飽きを防ぐ。

### 3. [推奨] 少打数ステージ（`BEG 01`）の `EXTRA` 1 打の減点幅（`-7点`）は引き続きやや重い
- **どこで何を感じたか**：疎な音符の `OFF` 許容幅が広がり、`+108.7ms` / `+112.8ms` が `OFF`（91 点）で救われるようになった結果、Round 2 で 45 点だった `beginner` seed 1001 は 68 点まで持ち直した。ただ 6 打ステージでは `EXTRA` 1 打が約 `-7` 点になるため、`E=3, O=3, M=0, X=1` でも 68 点で足踏みするケースが残る。入門ステージとしては `EXTRA` 1 打での足切りがわずかに厳しい。
- **どう直すとよいか**：`BEG 01`（あるいは総打数 8 打以下のステージ）に限り、`EXTRA` 減点の上限や係数を少し抑える。

### 4. [軽微] `SONG` タブのラベル表記の小さな揺れ（`（同梱）` の有無）
- **どこで何を感じたか**：初期表示の `SONG` タブでは `READY · SHORT 版（同梱）` と表示される（[tab-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/tab-song.png)）が、1 回プレイしてタイトルへ戻ると `READY · SHORT 版` に変わり `（同梱）` が落ちる（[song-title-after.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-title-after.png)）。機能上の支障はないが、同じ状態の表記が揺れるため気づきやすい。
- **どう直すとよいか**：同梱音声を使っている間はタイトル復帰後も同じラベル（`READY · SHORT 版（同梱）`）を出す。

---

## 5. 2周目の指摘（[ROUND2.md](file:///home/sho/Workspace/snare-mimic/playtest/ROUND2.md)）の確認結果

| # | Round 2 の指摘内容 | 確認結果 | 詳細・根拠 |
|---:|---|---|---|
| 1 | [推奨] 少打数ステージ（`BEG 01` / `INT 01`）で 1 打の外れが重い | **一部解消（大きく改善）** | 疎な音符の `OFF` 救済幅が拡大され、`BEG 01` の `+108.7ms`・`+112.8ms` が `OFF`（`91点`、`MISS 0 / EXTRA 0`）になった。`BEG 01` seed 1001 も `45 → 68`（`MISS 0`）、`INT 01` seed 2001 も `62 → 72 (CLEARED)` へ改善。ただし `+122.1ms` は `MISS + EXTRA`、`EXTRA` 1打は約 `-7` 点のまま（指摘 #3）。 |
| 2 | [推奨] `THE GAUNTLET` が手前より易しい（合格を 80 点に） | **未解消** | 実プレイで `71点`・`73点`・`79点` がすべて `ALL CLEAR`、68 点が **`NEED 70+`** 表示であり、合格ライン 80 点化は未反映（指摘 #1）。 |
| 3 | [推奨] 前打音が早め・本体が遅めのフラムで `AFTER` 誤認 | **解消済み** | `ADV 02` の全 3 箇所の FLAM に対し、Round 2 で誤認した `-20.4ms / +26.0ms` を入力した結果、全箇所が `GRACE 1/1`・`graceAfter: false`・`✓ EXACT`・**`100 / 100`** となった（[check-adv02-flam.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/check-adv02-flam.png)）。`-25ms / +30ms` でも `GRACE 1/1` を維持。 |
| 4 | [推奨] `GET READY` 末尾のフライングで 1 拍目のアクセントが消える | **解消済み** | `BEG 01` で `-73.2ms`（実 `-66ms`）と `-45ms`（実 `-34.7ms`）のフライングを入れて検証した結果、どちらも 1 拍目本体（`1.1`）は **`vel: 1, accent: true`** を保ったまま記録された。 |
| 5 | [軽微] `SONG` モード結果画面で `NEXT` 無効のまま `RETRY` が強調されない | **解消済み** | クリア後・未クリア後ともに `RETRY` が `.btn.primary`（オレンジ色強調）になり、無効状態の `NEXT` と明確に役割が分かれた（[song-probe-exact-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/song-probe-exact-result.png)）。 |
| 6 | [軽微] 括弧とアクセント `>` の近接・`1 ▼ B3` 付近の密集 | **解消済み** | `ADV 01` 2 拍目で `>` と `3` 括弧の間に明瞭な縦の隙間が確保され（[adv-01-bracket-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/adv-01-bracket-listen.png)）、`ADV 05` Bar 3 突入時も `1` の右横に `B3` が収まり `3` 括弧との重なりが解消された（[adv-05-bar3-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round3/adv-05-bar3-play.png)）。 |
