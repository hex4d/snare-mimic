# 実プレイ・ループ 2周目 評価レポート（ROUND 2）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 縦持ち相当（390×844 / touch 有効 / DPR 2）および小型画面確認として iPhone SE 相当（375×667）
- 関連ファイル：[play-tier.js](file:///home/sho/Workspace/snare-mimic/playtest/round2/play-tier.js)、[edge-and-song.js](file:///home/sho/Workspace/snare-mimic/playtest/round2/edge-and-song.js)、[followup-checks.js](file:///home/sho/Workspace/snare-mimic/playtest/round2/followup-checks.js)、[results-beginner.json](file:///home/sho/Workspace/snare-mimic/playtest/round2/results-beginner.json)、[results-intermediate.json](file:///home/sho/Workspace/snare-mimic/playtest/round2/results-intermediate.json)、[results-advanced.json](file:///home/sho/Workspace/snare-mimic/playtest/round2/results-advanced.json)、[results-extreme.json](file:///home/sho/Workspace/snare-mimic/playtest/round2/results-extreme.json)、[edge-and-song.json](file:///home/sho/Workspace/snare-mimic/playtest/round2/edge-and-song.json)、[followup.json](file:///home/sho/Workspace/snare-mimic/playtest/round2/followup.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音（スネア音色、メトロノーム音、同梱されている「シャイニングスター」ショート版の楽曲音声）を直接聞き取ることができない。また、魔王魂の規約に基づき音源ファイルそのものは開かず・解析していない。そのため本レポートの曲モードおよび音声面の評価は、ブラウザ上の Web Audio API 状態（`AudioContext.state`、`songGain` / `songFrom`、`res.replay` の進行）、`window.__snare.run` / `window.__snare.res` / `window.__snare.compiled` の数値、実タップ時の判定応答・画面表示・スクリーンショットから観測できる範囲に基づいている。

---

## 1. プレイ記録

### 叩き方の設定（人間モデル）
Round 1 との比較および段階感の正確な検証のため、Round 1 と同一の人間プロファイル（遅れ癖・ばらつき・速い音符の抜け・装飾音落ち・物理的最短打鍵間隔・誤タップ率）に加え、実タッチ（`touchscreen.tap`）・無入力・別リズム・DP 判定境界テスト・`GET READY` 中タップを実施した。

| プロファイル | 遅れ癖（bias） | ばらつき（SD） | 32分・速いパッセージ | 装飾音（FLAM / DRAG / RUFF） | 誤タップ（EXTRA）率 |
|---|---:|---:|---|---|---:|
| **初めての人（beginner）** | +24 ms | ±38 ms（速い箇所 ±45 ms） | 35% で抜け | 78% で前打音落ち、最短間隔 68 ms | 6% |
| **ふつうの人（normal）** | +11 ms | ±20 ms（速い箇所 ±27 ms） | 12% で抜け | 35% で前打音落ち（2打目以降も 35% で落ち）、最短間隔 52 ms | 2% |
| **うまい人（skilled）** | +3 ms | ±9 ms（速い箇所 ±15 ms） | 抜けなし | 6% で前打音落ち、最短間隔 36 ms | 0% |

### 全 24 ステージ実プレイ結果（通算 63 プレイ＋SONG 3 プレイ＋実タッチ・検証 14 プレイ）

#### BEGINNER（`BEGINNER 6 / 6` クリア）

| Stage | タイトル（小節 / BPM / 打数） | 叩き方 | 回数 | スコア | 判定 | 内訳（E / O / M / X） | 備考・観察 |
|---|---|---|---:|---:|---|---|---|
| BEG 01 | FIRST HIT（1B / 80 / 6打） | beginner | 1+3 | **45**（他シード: **75 / 83 / 91**） | NEED 70+ / CLEARED | 3/1/2/2（他: 3/3/0/0〜5/1/0/0） | seed 1001 では `+100ms` と `+113ms` の2打が `u.good (90ms)` を僅かに外れ `MISS+EXTRA` になり 45 点に急落（[beg-01-beginner-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/beg-01-beginner-result.png)）。別シード 3 回は 75〜91 点で通過 |
| BEG 01 | FIRST HIT（1B / 80 / 6打） | normal | 1 | **100** | CLEARED | 6 / 0 / 0 / 0 | 完璧 |
| BEG 01 | FIRST HIT（1B / 80 / 6打） | skilled | 1 | **100** | CLEARED | 6 / 0 / 0 / 0 | 完璧 |
| BEG 01 | FIRST HIT（1B / 80 / 6打） | 実タッチ（`touchscreen.tap`） | 1 | **100** | CLEARED | 6 / 0 / 0 / 0 | デルタ `+12, +28, +1, -2, +14, +11 ms`。`NEXT` ボタンで BEG 02 へ正常遷移 |
| BEG 02 | ROCK FILL（1B / 84 / 9打） | beginner | 1 | **67** | NEED 70+ | 4 / 5 / 0 / 1 | 誤タップ 1 で惜敗 |
| BEG 02 | ROCK FILL（1B / 84 / 9打） | normal | 1 | **94** | CLEARED | 8 / 1 / 0 / 0 | 安定クリア |
| BEG 02 | ROCK FILL（1B / 84 / 9打） | skilled | 1 | **100** | CLEARED | 9 / 0 / 0 / 0 | 完璧 |
| BEG 03 | MARCH STEP（1B / 88 / 9打） | beginner | 1 | **57** | NEED 70+ | 5 / 2 / 2 / 2 | 2 ミス＋2 EXTRA で足踏み |
| BEG 03 | MARCH STEP（1B / 88 / 9打） | normal | 1 | **72** | CLEARED | 4 / 5 / 0 / 0 | 通過 |
| BEG 03 | MARCH STEP（1B / 88 / 9打） | skilled | 1 | **100** | CLEARED | 9 / 0 / 0 / 0 | 完璧 |
| BEG 04 | COUNT OFF（2B / 92 / 20打） | beginner | 1 | **71** | CLEARED | 11 / 8 / 1 / 2 | 20 打あるため 1 ミスでも粘ってクリア |
| BEG 04 | COUNT OFF（2B / 92 / 20打） | normal | 1 | **85** | CLEARED | 16 / 3 / 1 / 1 | 安定クリア |
| BEG 04 | COUNT OFF（2B / 92 / 20打） | skilled | 1 | **97** | CLEARED | 19 / 1 / 0 / 0 | ほぼ完璧 |
| BEG 05 | BACKBEAT CALL（1B / 96 / 7打） | beginner | 1 | **65** | NEED 70+ | 4 / 2 / 1 / 1 | 7 打のため 1 ミスが重い |
| BEG 05 | BACKBEAT CALL（1B / 96 / 7打） | normal | 1 | **78** | CLEARED | 4 / 3 / 0 / 0 | 通過 |
| BEG 05 | BACKBEAT CALL（1B / 96 / 7打） | skilled | 1 | **100** | CLEARED | 7 / 0 / 0 / 0 | 完璧 |
| BEG 06 | SIXTEEN RUN（2B / 96 / 27打） | beginner | 1 | **83** | CLEARED | 20 / 6 / 1 / 1 | 16 分連続を叩き切り快勝（[beg-06-beginner-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/beg-06-beginner-result.png)） |
| BEG 06 | SIXTEEN RUN（2B / 96 / 27打） | normal | 1 | **89** | CLEARED | 22 / 5 / 0 / 1 | ミスなしクリア |
| BEG 06 | SIXTEEN RUN（2B / 96 / 27打） | skilled | 1 | **100** | CLEARED | 27 / 0 / 0 / 0 | 完璧 |

#### INTERMEDIATE（`INTERMEDIATE 6 / 6` クリア）

| Stage | タイトル（小節 / BPM / 打数） | 叩き方 | 回数 | スコア | 判定 | 内訳（E / O / M / X） | 備考・観察 |
|---|---|---|---:|---:|---|---|---|
| INT 01 | OFFBEAT（1B / 100 / 5打） | beginner | 1 | **62** | NEED 70+ | 2 / 3 / 0 / 1 | 裏拍主体でミスゼロだが EXTRA 1 により 62 点（[int-01-beginner-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/int-01-beginner-result.png)） |
| INT 01 | OFFBEAT（1B / 100 / 5打） | normal | 1 | **90** | CLEARED | 4 / 1 / 0 / 0 | 余裕の入り口 |
| INT 01 | OFFBEAT（1B / 100 / 5打） | skilled | 1 | **100** | CLEARED | 5 / 0 / 0 / 0 | 完璧 |
| INT 02 | GHOST FUNK（2B / 100 / 21打） | beginner | 1 | **62** | NEED 70+ | 9 / 10 / 2 / 2 | ゴーストの粒で崩れる |
| INT 02 | GHOST FUNK（2B / 100 / 21打） | normal | 1 | **93** | CLEARED | 19 / 2 / 0 / 1 | ファンクのノリで気持ちよくクリア（[int-02-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/int-02-normal-play.png)） |
| INT 02 | GHOST FUNK（2B / 100 / 21打） | skilled | 1 | **100** | CLEARED | 21 / 0 / 0 / 0 | 完璧 |
| INT 03 | DISPLACED THREES（2B / 104 / 29打） | normal | 1 | **94** | CLEARED | 26 / 3 / 0 / 0 | ミスなし |
| INT 03 | DISPLACED THREES（2B / 104 / 29打） | skilled | 1 | **100** | CLEARED | 29 / 0 / 0 / 0 | 完璧 |
| INT 04 | SECOND LINE（2B / 104 / 20打） | normal | 1 | **81** | CLEARED | 15 / 5 / 0 / 3 | ゴースト混じりでも安定クリア |
| INT 04 | SECOND LINE（2B / 104 / 20打） | skilled | 1 | **95** | CLEARED | 18 / 2 / 0 / 0 | 安定 |
| INT 05 | STOP AND GO（2B / 108 / 16打） | normal | 1 | **93** | CLEARED | 14 / 2 / 0 / 0 | キメが気持ちいい |
| INT 05 | STOP AND GO（2B / 108 / 16打） | skilled | 1 | **100** | CLEARED | 16 / 0 / 0 / 0 | 完璧 |
| INT 06 | PUSH BEAT（2B / 112 / 21打） | beginner | 1 | **57** | NEED 70+ | 10 / 9 / 2 / 6 | 食い気味のシンコペで EXTRA 多発 |
| INT 06 | PUSH BEAT（2B / 112 / 21打） | normal | 1 | **90** | CLEARED | 17 / 4 / 0 / 0 | 安定クリア（[int-06-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/int-06-normal-result.png)） |
| INT 06 | PUSH BEAT（2B / 112 / 21打） | skilled | 1 | **100** | CLEARED | 21 / 0 / 0 / 0 | 完璧 |

#### ADVANCED（`ADVANCED 6 / 6` クリア）

| Stage | タイトル（小節 / BPM / 単位） | 叩き方 | 回数 | スコア | 判定 | 内訳（E / O / M / X） | 備考・観察 |
|---|---|---|---:|---:|---|---|---|
| ADV 01 | TRIPLET ROLL（1B / 104 / 14） | beginner | 1 | **55** | NEED 70+ | 7 / 4 / 3 / 3 | 6連3連が追いつかない |
| ADV 01 | TRIPLET ROLL（1B / 104 / 14） | normal | 1 | **89** | CLEARED | 11 / 3 / 0 / 0 | Round 1 (84点) より上昇、ミス 0 |
| ADV 01 | TRIPLET ROLL（1B / 104 / 14） | skilled | 1 | **100** | CLEARED | 14 / 0 / 0 / 0 | 完璧 |
| ADV 02 | FLAM FILL（1B / 108 / 15） | normal | 1 | **73** | CLEARED | 8 / 6 / 1 / 0 | フラム＋32分の歯ごたえあり（[adv-02-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/adv-02-normal-play.png)） |
| ADV 02 | FLAM FILL（1B / 108 / 15） | skilled | 1 | **96** | CLEARED | 14 / 1 / 0 / 0 | ほぼ完璧 |
| ADV 03 | LESSON 25（2B / 120 / 24） | normal | 1 | **83** | CLEARED | 17 / 6 / 1 / 0 | FLAM/DRAG 混在を 83 点で突破 |
| ADV 03 | LESSON 25（2B / 120 / 24） | skilled | 1 | **100** | CLEARED | 24 / 0 / 0 / 0 | 完璧 |
| ADV 04 | SWISS ARMY（2B / 112 / 31） | normal | 1 | **79** | CLEARED | 19 / 11 / 1 / 0 | 3連＋FLAM/DRAG 連続に手応え |
| ADV 04 | SWISS ARMY（2B / 112 / 31） | skilled | 1 | **98** | CLEARED | 30 / 1 / 0 / 0 | ほぼ完璧 |
| ADV 05 | STREET CADENCE（4B / 116 / 46） | normal | 1 | **79** | CLEARED | 29 / 17 / 0 / 2 | 4小節マーチング。RUFF 2打緩和もありミス 0（[adv-05-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/adv-05-normal-play.png)） |
| ADV 05 | STREET CADENCE（4B / 116 / 46） | skilled | 1 | **95** | CLEARED | 42 / 4 / 0 / 0 | 安定クリア |
| ADV 06 | LINEAR BREAK（2B / 126 / 26） | beginner | 1 | **59** | NEED 70+ | 12 / 10 / 4 / 4 | 32分と RUFF で敗退 |
| ADV 06 | LINEAR BREAK（2B / 126 / 26） | normal | 1 | **70** | CLEARED | 14 / 10 / 2 / 2 | Round 1 (68点) からギリギリ 70 点突破（[adv-06-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/adv-06-normal-result.png)） |
| ADV 06 | LINEAR BREAK（2B / 126 / 26） | skilled | 1 | **82** | CLEARED | 17 / 9 / 0 / 0 | ミス 0 だが 32分前後のずれで OFF 9 |

#### EXTREME（`EXTREME 6 / 6` クリア）

| Stage | タイトル（小節 / BPM / 単位） | 叩き方 | 回数 | スコア | 判定 | 内訳（E / O / M / X） | 備考・観察 |
|---|---|---|---:|---:|---|---|---|
| EXT 01 | MACHINE GUN（2B / 132 / 34） | beginner | 1 | **42** | NEED 70+ | 11 / 11 / 12 / 5 | 32分の壁に弾かれる |
| EXT 01 | MACHINE GUN（2B / 132 / 34） | normal | 1 | **63** | NEED 70+ | 17 / 11 / 6 / 2 | EXTREME の洗礼。ADV 06 を越えた normal を初めて阻止（[ext-01-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/ext-01-normal-result.png)） |
| EXT 01 | MACHINE GUN（2B / 132 / 34） | skilled | 1 | **91** | CLEARED | 29 / 4 / 1 / 0 | しっかり 90 点台で突破 |
| EXT 02 | GHOST RIOT（2B / 144 / 27） | normal | 1 | **87** | CLEARED | 21 / 5 / 1 / 0 | 高速だがゴースト中心で乗れる |
| EXT 02 | GHOST RIOT（2B / 144 / 27） | skilled | 1 | **94** | CLEARED | 25 / 1 / 1 / 0 | 安定クリア |
| EXT 03 | DRUM CORPS（4B / 138 / 55） | normal | 1 | **66** | NEED 70+ | 28 / 22 / 5 / 6 | 装飾音 8 箇所＋32分で 4 点届かず |
| EXT 03 | DRUM CORPS（4B / 138 / 55） | skilled | 1 | **95** | CLEARED | 50 / 5 / 0 / 0 | 完璧に近い |
| EXT 04 | TRIPLET STORM（2B / 150 / 39） | normal | 1 | **70** | CLEARED | 23 / 9 / 7 / 0 | BPM 150 の 3連・32分に食らいつき 70 点ジャスト |
| EXT 04 | TRIPLET STORM（2B / 150 / 39） | skilled | 1 | **88** | CLEARED | 31 / 7 / 1 / 0 | 150 BPM で手応え十分 |
| EXT 05 | BLAST CHAMBER（4B / 152 / 57） | normal | 1 | **81** | CLEARED | 40 / 15 / 2 / 2 | BPM 152 だがスペースがあり乗りやすい |
| EXT 05 | BLAST CHAMBER（4B / 152 / 57） | skilled | 1 | **94** | CLEARED | 52 / 4 / 1 / 0 | 安定クリア |
| EXT 06 | THE GAUNTLET（8B / 144 / 112） | beginner（1回目） | 1 | **54** | NEED 70+ | 51 / 31 / 30 / 15 | 8小節の総力戦に歯が立たず敗退 |
| EXT 06 | THE GAUNTLET（8B / 144 / 112） | normal（2回目） | 2 | **85** | ALL CLEAR | 90 / 15 / 7 / 3 | DP＋RUFF 2打緩和で Round 1 (68点) から大幅上昇し一発クリア（[ext-06-gauntlet-try2-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/ext-06-gauntlet-try2-normal-result.png)） |
| EXT 06 | THE GAUNTLET（8B / 144 / 112） | normal（3回目・別シード） | 3 | **75** | ALL CLEAR | 68 / 35 / 9 / 3 | 別乱数でも 75 点でクリア |
| EXT 06 | THE GAUNTLET（8B / 144 / 112） | skilled（4回目） | 4 | **93** | ALL CLEAR | 99 / 11 / 2 / 0 | EXTRA 0 で堂々クリア |
| EXT 06 | THE GAUNTLET（8B / 144 / 112） | skilled（5回目・RETRY） | 5 | **94** | ALL CLEAR | 102 / 8 / 2 / 0 | 結果画面 `RETRY` からの再挑戦でも 94 点で更新 |

### エッジケース・DP 判定・小型画面確認
- **無入力（BEG 01）**：`0 / 100`（`NEED 70+`、`MISS 6`）、`RETRY` がプライマリ、`NEXT` は disabled（[edge-zero-taps.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/edge-zero-taps.png)）。
- **別リズム（INT 02 に4分音符等間隔打ち）**：`24 / 100`（`NEED 70+`、`EXACT 6 / MISS 15 / EXTRA 2`）（[edge-wrong-rhythm.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/edge-wrong-rhythm.png)）。
- **32分音符の 55ms 以内救済**：
  - `EXT 06 THE GAUNTLET` の `5.4·1`（`u.good = 26.0ms`）を意図的に `+48.2ms` 遅らせて叩いた結果、`△ OFF` として救済され、続く `5.4·2`（`-3.9ms`）・`5.4·3`（`+13.7ms`）はすべて `EXACT`、`EXTRA 0`・スコア **99**（[dp-32nd-gauntlet.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/dp-32nd-gauntlet.png)）。
  - `ADV 06 LINEAR BREAK` の `1.4·2`（`u.good = 29.8ms`）を `+50.3ms` 遅らせた確認でも `△ OFF`、`1.4·3` は `EXACT`、`EXTRA 0`・スコア **98**（[followup.json](file:///home/sho/Workspace/snare-mimic/playtest/round2/followup.json)）。
- **RUFF の前打音 2 打判定（ADV 05 `4.1·1`）**：前打音 2 打＋本体で **`100 / 100`（`EXACT`、`graceHit: 2/3`）**（[dp-ruff-2graces.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/dp-ruff-2graces.png)）、前打音 1 打のみでは **`98 / 100`（`OFF`、`graceHit: 1/3`）**。
- **`GET READY` 中のパッド表示と早押し**：4拍目表示（`hBig: "1"`）でもパッドは `pad`（灰色）＋ `READY` 表記を維持（[fx-getready-b4.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fx-getready-b4.png)、[beg-01-normal-ready.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/beg-01-normal-ready.png)）。`ADV 02` の `-100ms` 早押しは無視され `100 / 100`、`BEG 01` の `-150ms` は無視・`-73.2ms` は記録されて `+ EXTRA`（かつ 1 拍目本体の `vel` が `0.62` に消費）。
- **iPhone SE（375×667）**：タイトルの `BEST` 表記は `BEG 01 · FIRST HIT ｜ 1 B ｜ 80 BPM ｜ BEST 100`（`scrollW === clientW === 343`）で省略なし（[se-title-cleared.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/se-title-cleared.png)）。`THE GAUNTLET` の `LISTEN.`・`GET READY 4` 見出しも上下見切れなし（[se-gauntlet-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/se-gauntlet-listen.png)、[se-gauntlet-ready.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/se-gauntlet-ready.png)）。

---

## 2. 段階感の評価（入り口と最終のスコアの並び）

| 難易度 | 区分 | Stage | タイトル（小節 / BPM） | beginner | normal | skilled | 境界の感触 |
|---|---|---|---|---:|---:|---:|---|
| BEGINNER | 入り口 | BEG 01 | FIRST HIT（1B / 80） | **45**（他: 75/83/91） | **100** | **100** | 80 BPM で素直だが、6打しかないため1度の遅れ(`>90ms`)の減点比重が重い |
| BEGINNER | 最終 | BEG 06 | SIXTEEN RUN（2B / 96） | **83** | **89** | **100** | 16分連続の練習台。打数が多い分、初心者でもリズムに乗れば通りやすい |
| INTERMEDIATE | 入り口 | INT 01 | OFFBEAT（1B / 100） | **62** | **90** | **100** | `BEG 06 → INT 01`（normal `89 → 90`）の接続は滑らかで理不尽さなし |
| INTERMEDIATE | 最終 | INT 06 | PUSH BEAT（2B / 112） | **57** | **90** | **100** | ゴーストとシンコペの総まとめ。`normal` で安定 90 点とやや易しめ |
| ADVANCED | 入り口 | ADV 01 | TRIPLET ROLL（1B / 104） | **55** | **89** | **100** | `INT 06 → ADV 01`（normal `90 → 89`）はスムーズ。3連符の入門として適切 |
| ADVANCED | 最終 | ADV 06 | LINEAR BREAK（2B / 126） | **59** | **70** | **82** | 32分＋RUFF が入り、ADVANCED 内で段階的に難化（89→73→83→79→79→70） |
| EXTREME | 入り口 | EXT 01 | MACHINE GUN（2B / 132） | **42** | **63** | **91** | `ADV 06 → EXT 01`（normal `70 → 63`）で明確な壁。「EXTREME に入った」実感がある |
| EXTREME | 最終 | EXT 06 | THE GAUNTLET（8B / 144） | **54** | **85 / 75** | **93 / 94** | 8小節の長丁場で迫力はあるが、Round 2 では手前の EXT 01(63)/03(66) よりスコアが出やすい |

### 評価まとめ
- **4段階の境界（BEG 06→INT 01、INT 06→ADV 01、ADV 06→EXT 01）は概ね理想的**：階段を登って次のタブへ移った瞬間に「急に理不尽に跳ねる」ことも「拍子抜けする」こともなく、特に `ADV 06 (70)` → `EXT 01 (63)` の壁の立て方が鮮やか。
- **一方で気になる2点**：
  1. **BEGINNER 内の逆転**：`BEG 01`（6打）がミス1回の重みから `45` になるシードがあり、`BEG 06`（27打、83点）より初心者スコアが乱高下しやすい。
  2. **EXTREME 内の最終ボス逆転**：DP の 32分救済と RUFF 2打緩和により、Round 1 では `normal` にとって `68` 点の壁だった `THE GAUNTLET` が今回は `75〜85` 点で通りやすくなり、手前の `EXT 01 (63)` や `EXT 03 (66)` の方がクリア難度が高い状態になっている。

---

## 3. 曲モード（`SONG` タブ：`SHINING STAR`）の評価

- **前提**：音は聞き取れないこと、および音源ファイル自体は開いていない・解析していないことを前提に、UI・Web Audio 状態・進行・判定・リプレイの挙動から評価した。
- **導線とクレジット表示**：タイトルの `SONG` タブ（[tab-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/tab-song.png)）で「シャイニングスター」「音楽：魔王魂（作詞・作曲：森田交一　歌：詩歩）」、`READY · SHORT 版（同梱）`、`LOAD MP3`（フル版・カラオケ版差し替え用）、`魔王魂で入手` の導線が1画面に端正に収まっている。
- **ゲーム開始〜プレイの進行**：
  - `START` 押下後、`countin-listen` フェーズで上部に曲名・クレジットと `LEAD IN` が表示され（[song-leadin.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-leadin.png)）、`GET READY`（[song-getready-b4.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-getready-b4.png)）を経て 17 小節（サビ16小節＋着地小節、`BPM 158`、`83 units / 90 hits`）の `YOUR TURN.` へ遷移した。
  - 実行時 `window.__snare.audio.ctx.state === "running"`、`window.__snare.run.songGain`（`GainNode`）および `songFrom`（`34.966275`）が生成され、JS エラーゼロで完走。17小節のミニマップも1行に収まり、8小節目・16小節目のスクロール追従やタップ時の `✓ EXACT` / `△ OFF LATE` 表示も遅れなく返っていた（[song-play-bar8.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-play-bar8.png)、[song-play-bar16.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-play-bar16.png)）。
- **スコア・納得感・結果画面とリプレイ**：
  - 実プレイ結果は `beginner: 57 (NEED 70+)`、`normal: 81 (CLEARED)`、`skilled: 96 (CLEARED)` と腕前に応じた自然なスコア差がついた（[song-beginner-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-beginner-result.png)、[song-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-normal-result.png)、[song-skilled-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-skilled-result.png)）。クリア後はタイトルの `SONG` タブも緑色の `1 / 1` 表示になる（[song-title-after.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-title-after.png)）。
  - 譜面自体も単なる4分打ちではなく、サビのキメに合わせた `FLAM`（1.1, 8.4, 13.1, 17.1）、`DRAG`（16.1）、ゴースト、3連フィルが配置されており、17小節を通して叩きごたえがある。
  - 結果画面では `<` / `>`・17小節ミニマップ直接タップ（Bar 16 へのジャンプ確認：[song-result-bar16.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-result-bar16.png)）・`▶ YOU` / `▶ MODEL` リプレイ（`res.replay` 内に `songGain` を保持して再生、再タップで停止）がいずれも動作した。
- **気になった点**：
  - `skilled`（96点）の冒頭 `1.1 FLAM` で、前打音（`-20.4ms`）・本体（`+26.0ms`）と叩いたのに DP が `-20.4ms` を本体に選んでしまい `GRACE 0/1 · AFTER` になった（詳細は指摘 #3）。
  - クリア後の結果画面で `NEXT` が無効のまま `RETRY` が白枠（非 primary）で残るため、次の操作ボタンの主役がぼやける（指摘 #5）。

---

## 4. 面白さの判定

**判定：面白い**

### 理由（Round 1 から大きく変わった点）
1. **パッドの手触りと視覚の「気持ちよさ」が段違いに上がった**：Round 1 では無反応に近かった `LISTEN.` 中にパッド外周が脈動してビートを体に入れやすくなり（[adv-01-normal-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/adv-01-normal-listen.png)）、`YOUR TURN.` では叩いた瞬間にパッド上に `✓ EXACT` / `△ OFF LATE` / `+ EXTRA` が出ると同時にアクセント・ゴーストで波紋の強弱が変わり、上段レーンにも即座に緑・黄の対応線が伸びる（[adv-02-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/adv-02-normal-play.png)、[fx-play-off.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fx-play-off.png)、[fx-play-ghost.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fx-play-ghost.png)、[fx-play-extra.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fx-play-extra.png)）。「今ハマった！」が視線を外さず手元で分かるようになった。
2. **DP 判定による「納得感」の獲得**：Round 1 で理不尽感の原因だった「32分を僅かに外すと `MISS + EXTRA (-40)` の二重罰」が解消され（`EXT 06` `+48.2ms` → `△ OFF`、`ADV 06` `+50.3ms` → `△ OFF`）、`RUFF` も前打音2打で `EXACT` になるため、スマホで叩いた感覚とスコアが素直に一致する。
3. **24 ステージ＋曲モード＋演出の「ゲームとしての厚み」**：4段階のタブを埋めていく達成感、`CLEARED` / `ALL CLEAR` / `NEED 70+` のスタンプ演出、`THE GAUNTLET` 突入時の斜め帯バナー `FINAL STAGE`（[gauntlet-banner-visible.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/gauntlet-banner-visible.png)）、そして同梱曲ですぐ叩ける `SONG` モードが揃い、「もう1回・次のステージも」と触りたくなるループが完成している。

---

## 5. 指摘（面白さに効く順）

致命的な進行不能・理不尽バグはなく、いずれも「さらに完成度を上げる改善点」として整理した（必須 0 件、推奨 4 件、軽微 2 件）。

### 1. [推奨] 少打数ステージ（`BEG 01` 6打 / `INT 01` 5打）での単発ズレに対する減点が重い
- **どこで何を感じたか**：`BEG 01 FIRST HIT`（80 BPM、8分音符間隔 `375ms`、`u.good = 90ms`）。`beginner` シード 1001 は 6 打しか叩いていないにもかかわらず、`+100ms` と `+113ms` の 2 打が `u.good` を少し超えただけで `MISS + EXTRA` となり **45 / 100** に急落した（[beg-01-beginner-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/beg-01-beginner-result.png)）。同じ `beginner` が 27 打の `BEG 06 SIXTEEN RUN` では **83 / 100** を取れており、最初のステージの方が1打のミスで 23 点以上飛ぶ逆転が起きている。
- **どう直すとよいか**：周辺に次の音符まで十分な空きがある疎な音符（例：隣接音符まで 300ms 以上）については、`OFF` として救済する DP マッチ許容幅を少し広げる（例：`115〜120ms` 程度まで `OFF` に留める）か、少打数ステージでの `EXTRA` 減点比率を和らげると、初見の離脱を防げる。

### 2. [推奨] `EXT 06 THE GAUNTLET` より手前の `EXT 01` / `EXT 03` の方がクリア難度が高い逆転
- **どこで何を感じたか**：`EXTREME` タブの `normal` スコアを比較すると、`EXT 01 MACHINE GUN` が **63**、`EXT 03 DRUM CORPS` が **66**（ともに `NEED 70+`）だったのに対し、最終ステージ `EXT 06 THE GAUNTLET` は **85 / 75** で 2 回とも `ALL CLEAR` になった（[ext-01-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/ext-01-normal-result.png)、[ext-06-gauntlet-try2-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/ext-06-gauntlet-try2-normal-result.png)）。`FINAL STAGE` バナーで盛り上げた直後だけに、ラストが一番手強い方が締まる。
- **どう直すとよいか**：`EXT 06` のクリアラインを少し引き上げる（例：75+ / 80+）、または `EXT 01` / `EXT 03` の一部 32 分・装飾音の密度を少し下げて `EXT 01 → 06` に向かって順当に厳しくなる並びへ整える。

### 3. [推奨] 装飾音つき単位で「前打音が早め・本体が少し遅め」だと `GRACE 0/1 · AFTER` に誤認される
- **どこで何を感じたか**：`SONG` モード（158 BPM）`skilled`（96点）の `1.1 FLAM`（[song-skilled-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-skilled-result.png)）。プレイヤーは `-20.4ms` に前打音（`vel=0.34`）、`+26.0ms` に本体（`vel=1.0`）と正しい順序・間隔（`46.4ms`）でフラムを叩いたが、単発の絶対距離が `|-20.4| < |+26.0|` だったため DP が `-20.4ms` を本体に採用し、`+26.0ms` が後打ち判定（`GRACE 0/1 · AFTER`、`△ OFF`）になった。
- **どう直すとよいか**：装飾音つき単位とタップ列を照合する際、直前に前打音候補となる近接タップが並んでいる場合は「後ろのタップを本体・前のタップを装飾音」とするペアのコストを優遇する（たとえば前後 2 打の組なら `△ OFF` ではなく `✓ EXACT` のまま組めるようにする）。

### 4. [推奨] `GET READY` 末尾のフライング1打による 1 拍目強弱（`vel`）の消費が残っている
- **どこで何を感じたか**：`BEG 01` で `GET READY` 中の `-73.2ms` にタップした検証（[edge-and-song.json](file:///home/sho/Workspace/snare-mimic/playtest/round2/edge-and-song.json)）。パッドがオレンジにならず `READY` 表記を保ち、`-100ms`（`ADV 02`）が無視される改善は確認できたものの、`-73.2ms` が記録されて `+ EXTRA` になった際、続く本番 1 拍目（`+19.7ms`）の `vel` が `1.0` ではなく `0.62` に落ちていた。
- **どう直すとよいか**：`0ms` より前のタップ（先頭装飾音がない場合）は応答音の先頭アクセントを消費させない、あるいは先頭装飾音なし時の記録下限を `-45ms` 程度までさらに詰める。

### 5. [軽微] `SONG` モードクリア後に `NEXT` が無効のまま `RETRY` も強調されない
- **どこで何を感じたか**：`SHINING STAR` クリア時の結果画面（[song-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/song-normal-result.png)）。`NEXT` が disabled になり、`RETRY` も白枠（`.ghost`）のままのため、`THE GAUNTLET` の `PLAY AGAIN`（[ext-06-gauntlet-try2-normal-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/ext-06-gauntlet-try2-normal-result.png)）のような自然な再挑戦ボタンの誘導が弱い。
- **どう直すとよいか**：`SONG` モードなど次ステージが存在しない結果画面では、`RETRY` を `.primary` にするか `PLAY AGAIN` 相当のラベルに切り替える。

### 6. [軽微] レーン上の小節頭 `1 ▼ B3` 付近と 2 拍目 `>` のわずかな密集
- **どこで何を感じたか**：`ADV 05` Bar 3 突入時（[adv-05-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/adv-05-normal-play.png)）に `1`・再生ヘッド `▼`・`B3`・3連の `3` が横方向に密集する瞬間があり、また `ADV 01` 2拍目（[adv-01-normal-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/adv-01-normal-listen.png)）では `>` の上端が分割後の `3` 括弧線にわずかに触れる。Round 1 に比べれば大幅に読みやすく、実プレイの支障はほぼない。
- **どう直すとよいか**：`Y.bracket` と `Y.accent` の縦間隔を 2〜3px だけ広げるか、`B3` 表記を `1` と少し離して配置する。

---

## 6. 前回の指摘（[ROUND1.md](file:///home/sho/Workspace/snare-mimic/playtest/ROUND1.md)）の確認結果

| # | Round 1 の指摘内容 | 確認結果 | 詳細 |
|---:|---|---|---|
| 1 | [必須] お手本中・プレイ中の視覚フィードバック不足 | **解消済み** | `LISTEN.` 中のパッド脈動（[adv-01-normal-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/adv-01-normal-listen.png)）、タップ時の輪＋強弱差（[fx-play-exact-accent.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fx-play-exact-accent.png)、[fx-play-ghost.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fx-play-ghost.png)）、パッド上の `✓ EXACT` / `△ OFF LATE` / `+ EXTRA` 表示、プレイ中のリアルタイム対応線を確認。 |
| 2 | [必須] 32分音符の `MISS`＋`EXTRA (-40)` 二重罰 | **解消済み** | `EXT 06` `5.4·1 (+48.2ms)`（[dp-32nd-gauntlet.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/dp-32nd-gauntlet.png)）および `ADV 06` `1.4·2 (+50.3ms)` で `△ OFF`・`EXTRA 0` となることを確認。 |
| 3 | [必須] `GET READY` 4拍目の `TAP` 点灯と直前タップの `-40` 点・音色消費 | **一部解消** | パッドのオレンジ点灯・`TAP` 表示抑止（`READY` 維持：[fx-getready-b4.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fx-getready-b4.png)）と `-100ms`（`ADV 02`）無視は解消。`-73.2ms` 記録時の `vel` 消費のみ残存（指摘 #4）。 |
| 4 | [推奨] 装飾音つき単位が次単位の早押しを奪う（Round 1 #1a） | **解消済み** | `ADV 02` `1.3·1 FLAM`（`-25ms, +2ms`）と `1.3·2` 早押し（`-80.9ms`）の再検証で、`1.3·1` が `EXACT`（`delta: +3.3ms`）のまま保たれ逆転しないことを確認（[fix1a-adv02.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fix1a-adv02.png)）。なお `1.3·2` への早押し抜き再検証（`fix1bAdv05`）も `1.3·2` が `MISS` のまま `DRAG` に奪われないことを確認（[fix1b-adv05.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/fix1b-adv05.png)）。 |
| 5 | [推奨] `GET READY` / `LISTEN IN` の上部見出しの上下見切れ | **解消済み** | iPhone 13・iPhone SE（375×667）の双方で `LISTEN.` / `GET READY` が見切れないことを確認（[se-gauntlet-listen.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/se-gauntlet-listen.png)、[se-gauntlet-ready.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/se-gauntlet-ready.png)）。 |
| 6 | [推奨] スマホ 1 パッドの `RUFF`（3前打音）の厳しさ | **解消済み** | `ADV 05` `4.1·1 RUFF` で前打音 2 打のみ入れて **`100 / 100`（`EXACT`、`graceHit: 2/3`）** を確認（[dp-ruff-2graces.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/dp-ruff-2graces.png)）。 |
| 7 | [推奨] 譜面レーン上の細かな視認性（左端拍数字見切れ、6連3連括弧と `>` 干渉） | **概ね解消** | スクロール中の左端拍数字の欠けは解消（[int-02-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/int-02-normal-play.png)、[ext-06-gauntlet-try2-normal-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/ext-06-gauntlet-try2-normal-play.png)）、6連3連括弧も3音単位に分割された。軽微な近接のみ残存（指摘 #6）。 |
| 8 | [軽微] 小型画面（375×667）のタイトル帯 `BEST` 省略 | **解消済み** | `BEG 01 · FIRST HIT ｜ 1 B ｜ 80 BPM ｜ BEST 100` が省略なし（`scrollW === clientW === 343`）で収まることを確認（[se-title-cleared.png](file:///home/sho/Workspace/snare-mimic/playtest/round2/se-title-cleared.png)）。 |
