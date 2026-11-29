# 実プレイ・ループ 7周目 評価レポート（ROUND 7：ストーリーモード・リツ版の初回）

- 対象：`https://hex4d.github.io/snare-mimic/`
- 環境：Playwright + Chromium（`--autoplay-policy=no-user-gesture-required`）、iPhone 13 縦持ち相当（390×844 / touch 有効 / DPR 2）、320×568、320×480
- 関連ファイル：[run-playthrough.js](file:///home/sho/Workspace/snare-mimic/playtest/round7/run-playthrough.js)、[run-checks.js](file:///home/sho/Workspace/snare-mimic/playtest/round7/run-checks.js)、[playthrough-normal.json](file:///home/sho/Workspace/snare-mimic/playtest/round7/playthrough-normal.json)、[checks.json](file:///home/sho/Workspace/snare-mimic/playtest/round7/checks.json)

> **音に関する制約の明記**
> 本環境ではスピーカー出力の音（スネア音色、メトロノーム音、同梱の「シャイニングスター」ショート版の楽曲音声）を直接聞き取ることができない。また、魔王魂の規約に基づき曲モードの音源ファイルそのものは開かず・解析していない。そのため本レポートの評価は、`window.__snare.run` / `window.__snare.res` / `window.__snare.compiled` の実測値、`MutationObserver` 等による DOM 変化・タイミング計測、実タップおよび人間プロファイルによる入力結果、画面表示・スクリーンショットから観測できる範囲に基づいている。

---

## 1. 通しのプレイ記録

### プレイ方針と条件
- **まっさらな初回起動（保存データなし・`localStorage` 空）**で開き、導入画面（`#intro`）の「叩きに行く」から直接 `BEG 01` を開始。
- **ふつうの人（`normal`）**：Round 1〜6 と同一プロファイル（bias `+11 ms` / SD `±20 ms`、速い音符 bias `+14 ms` / SD `±27 ms`、32分・高密度抜け率 `12%`、装飾音落ち `35%`、最短打鍵間隔 `52 ms`、揺れ幅 `9 ms`、誤タップ率 `2%`）で、合格するまで `#retryBtn` でリトライ（上限 5 回）しながら `#nextBtn` で `BEG 01` → … → `EXT 06` → `NEXT: SONG` → `SONG` まで1本で完走した。
- **うまい人（`skilled`）**：bias `+3 ms` / SD `±9 ms`（速い音符 bias `+5 ms` / SD `±15 ms`、装飾音落ち `6%`、最短打鍵間隔 `36 ms`）で、導入の「スキップ」経由で `EXT 01` → … → `EXT 06` → `NEXT: SONG` → `SONG` を連続完走し、さらに `EXT 06` の2回目クリア時の表示も確認した。

### 導入画面の記録（初回・保存データなし）
- `goto` → `networkidle`：`1480 ms`（うち `domcontentloaded` まで `790 ms`、別計測）
- 表示テキスト：`「閉店後の試奏は、直した楽器だけ」` / `今日、リツが直したのはスネア一台。`
- ボタン：`叩きに行く`（`#introGo`）・`スキップ`（`#introSkip`）
- 導入絵（`assets/story/intro.webp`）：`744×992` 正常読込（[intro-iphone13.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/intro-iphone13.png)）
- `叩きに行く` タップ → `BEG 01` プレイ画面起動：`106 ms`

### 全 25 ステージ通し記録（`normal`・初回起動・`BEG 01` 〜 `SONG`）

| ステージ | タイトル（小節 / BPM / 合格点） | リトライ回数（試行数） | 最終スコア | 判定 | 内訳（E / O / M / X） | 出た台詞・次会場案内（`#resStory` / `#resNextNote`） | 演奏終盤熱量 `heat`（結果イベント） |
|---|---|---:|---:|---|---|---|---:|
| BEG 01 | FIRST HIT（1B / 80 / 70+） | 0（1） | **83** | CLEARED | 4 / 2 / 0 / 0 | `ドン。……ちゃんと鳴る。` | 0.264（`clear` / 1人出現） |
| BEG 02 | ROCK FILL（1B / 84 / 70+） | 0（1） | **100** | CLEARED | 9 / 0 / 0 / 0 | `タカタカ、ドン。ねじ箱が跳ねた。` | 0.400（`clear`） |
| BEG 03 | MARCH STEP（1B / 88 / 70+） | 0（1） | **88** | CLEARED | 7 / 2 / 0 / 0 | `窓の外、ひとり聴いてる。`（節目） | 0.304（`clear`） |
| BEG 04 | COUNT OFF（2B / 92 / 70+） | 0（1） | **97** | CLEARED | 19 / 1 / 0 / 0 | `いち、に。今度は二小節ぶん。` | 0.374（`clear`） |
| BEG 05 | BACKBEAT CALL（1B / 96 / 70+） | 0（1） | **92** | CLEARED | 6 / 1 / 0 / 0 | `隙間を空けたら、窓をトン、トン。` | 0.341（`clear`） |
| BEG 06 | SIXTEEN RUN（2B / 96 / 70+） | 0（1） | **87** | CLEARED | 20 / 7 / 0 / 0 | `「今夜、うちの地下で叩かない？」`（締め）<br>次：`地下の小箱　五人。全員と目が合う。` | 0.251（`clear`） |
| INT 01 | OFFBEAT（1B / 100 / 70+） | 0（1） | **90** | CLEARED | 4 / 1 / 0 / 0 | `足が床を離れたとこで、一発。` | 0.520（`clear` / 終盤 `cheer`） |
| INT 02 | GHOST FUNK（2B / 100 / 70+） | 0（1） | **88** | CLEARED | 17 / 4 / 0 / 1 | `小さく刻むと、五人が耳を寄せる。` | 0.461（`clear` / 終盤 `sway`） |
| INT 03 | DISPLACED THREES（2B / 104 / 70+） | 0（1） | **95** | CLEARED | 27 / 2 / 0 / 1 | `あ、店長まで揺れてる。`（節目） | 0.571（`clear` / 終盤 `cheer`） |
| INT 04 | SECOND LINE（2B / 104 / 70+） | 0（1） | **93** | CLEARED | 18 / 2 / 0 / 1 | `カウンターの端から肩が跳ねる。` | 0.540（`clear` / 終盤 `sway`） |
| INT 05 | STOP AND GO（2B / 108 / 70+） | 0（1） | **93** | CLEARED | 14 / 2 / 0 / 0 | `ピタッ。氷の音まで聞こえた。` | 0.551（`clear` / 終盤 `sway`） |
| INT 06 | PUSH BEAT（2B / 112 / 70+） | 0（1） | **90** | CLEARED | 17 / 4 / 0 / 0 | `「次の対バン、頭の枠が空いてるよ」`（締め）<br>次：`対バン　知ってるシャツが、一枚もない。` | 0.487（`clear` / 終盤 `sway`） |
| ADV 01 | TRIPLET ROLL（1B / 104 / 70+） | 0（1） | **82** | CLEARED | 11 / 2 / 1 / 1 | `三つ転がす。知らない肩が拍を取る。` | 0.584（`clear` / 前 `cheer` 後 `sway`） |
| ADV 02 | FLAM FILL（1B / 108 / 70+） | 0（1） | **80** | CLEARED | 10 / 4 / 1 / 0 | `二本で、ぶ厚い一発。` | 0.544（`clear` / 前 `cheer` 後 `sway`） |
| ADV 03 | LESSON 25（2B / 120 / 70+） | 0（1） | **75** | CLEARED | 13 / 11 / 0 / 1 | `腕組みがひとつほどけた。`（節目） | 0.425（`clear` / 前 `sway` 後 `listen`） |
| ADV 04 | SWISS ARMY（2B / 112 / 70+） | 0（1） | **79** | CLEARED | 21 / 9 / 1 / 2 | `頭を重ねて三つ。向こうの列も揺れる。` | 0.608（`clear` / 前 `sway` 後 `sway`） |
| ADV 05 | STREET CADENCE（4B / 116 / 70+） | 0（1） | **75** | CLEARED | 23 / 23 / 0 / 0 | `四小節、物販の列まで行進中。` | 0.363（`clear` / 前 `sway` 後 `listen`） |
| ADV 06 | LINEAR BREAK（2B / 126 / 70+） | 0（1） | **75** | CLEARED | 19 / 3 / 4 / 2 | `「本番のフロアでも、それ、やってよ」`（締め）<br>次：`大ホール　いちばん奥は、顔も見えない。` | 0.355（`clear` / 前 `sway` 後 `listen`） |
| EXT 01 | MACHINE GUN（2B / 132 / 70+） | **2**（3） | **79** | CLEARED | 26 / 3 / 5 / 1 | 65 → 69（台詞なし）→ 79：`細かい連打が、二階へ駆け上がる。` | 0.106 → 0.171 → 0.455（`clear` / 前中 `sway`） |
| EXT 02 | GHOST RIOT（2B / 144 / 70+） | 0（1） | **92** | CLEARED | 23 / 4 / 0 / 0 | `この広さで、小さい音を待ってる。` | 0.787（`clear` / 前 `cheer` 中二階 `sway`） |
| EXT 03 | DRUM CORPS（4B / 138 / 70+） | 0（1） | **75** | CLEARED | 34 / 17 / 4 / 2 | `二階の手まで、拍が合った。`（節目） | 0.129（`clear` / 終盤全列 `listen`） |
| EXT 04 | TRIPLET STORM（2B / 136 / 70+） | **3**（4） | **71** | CLEARED | 23 / 10 / 6 / 0 | 63 → 51 → 65（台詞なし）→ 71：`三連の頭が、隣の拍へ飛ぶ。` | 0.049 → 0.006 → 0.075 → 0.157（終盤全列 `listen`） |
| EXT 05 | BLAST CHAMBER（4B / 152 / 70+） | 0（1） | **81** | CLEARED | 41 / 12 / 4 / 1 | `四小節、丸眼鏡がずり落ちる。` | 0.283（`clear` / 前 `sway`） |
| EXT 06 | THE GAUNTLET（8B / 144 / **80+**） | 0（1） | **80** | **ALL CLEAR** | 78 / 26 / 8 / 2 | **[試奏済札]** `「明日の試奏、何時から？」`（締め）<br>次：`今度は、歌の後ろで。` | 0.113（終盤全列 `listen` → `final-clear` 全列 `both`） |
| SONG | SHINING STAR（16B / 158 / **85+**） | **1**（2） | **87** | CLEARED | 30 / 9 / 0 / 1 | 84（NEED 85+）→ 87（CLEARED）（曲モードは台詞なし） | 0.572（`clear` / 前中 `sway` 2階 `listen` → 結果 `cheer/both`） |

- コンソール／JS エラー：**0 件**。`EXT 06 ALL CLEAR` からの `NEXT: SONG` 遷移は `402 ms` で正常完了。
- 関連スクリーンショット：[res-beginner-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/res-beginner-01.png)、[res-beginner-03.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/res-beginner-03.png)、[res-beginner-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/res-beginner-06.png)、[res-intermediate-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/res-intermediate-06.png)、[res-advanced-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/res-advanced-06.png)、[res-extreme-06.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/res-extreme-06.png)、[res-song-01.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/res-song-01.png)。

### うまい人（`skilled`）と 2回目クリア・わざと外す回・中断再開の記録
- **`skilled`（`EXT 01` 〜 `SONG` 全1発クリア）**：`EXT 01` **95** → `EXT 02` **100** → `EXT 03` **96** → `EXT 04` **94** → `EXT 05` **98** → `EXT 06` **94 (ALL CLEAR)**（`試奏済` 札＋`「明日の試奏、何時から？」`＋`今度は、歌の後ろで。`、[skilled-ext-06-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/skilled-ext-06-result.png)）→ `SONG` **100 (CLEARED)**（[skilled-song-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/skilled-song-result.png)）。
- **`EXT 06` 2回目クリア（`firstClear=false`）**：スコア `100` で `#resStory` 非表示・`試奏済` 札なし・`#resNextNote`（`今度は、歌の後ろで。`）のみ表示、`final-clear` 演出は正常動作。
- **わざと外す回（客席の冷め方と `THE GAUNTLET` 未達）**：
  - `ADV 03`：前半を正確に叩き（`heat=0.467`、透明度 `0.851`、前後列 `sway`）、後半を外し＋余分タップで落とすと終盤には `heat=0.174`（透明度 `0.769`、全列 `listen`）まで冷め、`60 (NEED 70+)` で `fail`（[check-adv03-cool-fail.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/check-adv03-cool-fail.png)）。
  - `EXT 06` 未達：前半55%を正確に叩き（`heat=0.590`、透明度 `0.885`、前列 `cheer`・中列 `sway`）、後半を見送ると `heat=0`（透明度 `0.72`、全列 `listen`）まで冷め、`54 (NEED 80+)` で終了。`final-fail` イベントが発火し、`もう一回、聴かせて。` と表示され、**前列の客席がリツ側を向いて腕を下ろした `wait` ポーズ**になった（[check-ext06-final-fail.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/check-ext06-final-fail.png)）。
- **途中閉鎖→再起動・再開ステージ・`HOME` 戻り先**：
  - `BEG 01` クリア後にブラウザを閉じて別コンテキストで開き直したところ、**`#intro` は二度出ず** `#title` が開き、`localStorage`（`snare-mimic-story-v1`：`{"introSeen":true,"resume":"b2"}`）に従って **`BEG 02` が初期選択**されていた。
  - `BEG 02` プレイ中に `#homeBtn`（`HOME`）を押すと `BEG 02` 選択のタイトルへ戻り、`BEG 02` を未達（0点）にして閉じて開き直しても `BEG 02` のまま再開した。
  - `EXT 06 ALL CLEAR` の結果画面から `#homeBtn2`（`HOME`）を押すと、**`SONG` タブ（`SHINING STAR`）が選択されたタイトル**に戻った。

---

## 2. 項目別評価（1〜5）

### 1. 新しい導入から通しで遊べるか・テンポ・トーン「しょうもなさと熱さの同居」
- **評価：良好（通しプレイに支障なし、トーンも一貫）**
- 保存データなしから導入 2 行（各 1 行・計 34 文字）→「叩きに行く」1 押しで `BEG 01` が始まるためテンポを止めない。「スキップ」も同様に即座に `BEG 01` へ入る。
- 結果画面の一言も `resStory` 1〜2 行のみでリストやボタンを圧迫せず、節目（03）と締め（06）だけが会場の変化を伝えるため、リトライや連続プレイのテンポを壊さない。
- 「ねじ箱が跳ねた」「氷の音まで聞こえた」「物販の列まで行進中」「丸眼鏡がずり落ちる」といったしょうもない生活感と、「窓の外、ひとり聴いてる」「『今夜、うちの地下で叩かない？』」「『明日の試奏、何時から？』」という会場が育つ熱さの同居が最初から最後まで通っている。

### 2. リツがお手本とタップに合わせて叩くか（強弱・遅れ・取り違え）
- **評価：良好（取り違え 0、強弱の描き分けも明瞭）**
- `INT 02 GHOST FUNK`（全 21 打：`accent` 8 / `ghost` 13）を `MutationObserver` で全打計測したところ、**お手本（LISTEN）・プレイ（PLAY）とも 21/21 打すべて期待ポーズ（`accent` / `ghost`）と一致し、取り違えは 0 件**だった。`accent` 後には `rebound` ポーズも挟まる。
- 見た目でも `ghost`（[ritsu-play-ghost.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/ritsu-play-ghost.png)）は顎を上げて両手を低く構え、`normal`（[play-intermediate-02.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/play-intermediate-02.png)）は眼鏡が下向きで片方のばちが立ち、`accent`（[play-advanced-02.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/play-advanced-02.png)、[vp-w320_568-ext06-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-w320_568-ext06-play.png)）は振り上げており強弱がひと目で分かる。
- タイミング面では、PLAY 時のタップ入力に対するリツのポーズ切替は `−6〜+15 ms`（次の描画フレーム内）でほぼ遅延なし。一方 LISTEN 時は音声の先行スケジュール分（`lat ≈ 60 ms`）を補正した `vn = currentTime - r.lat` がヒット時刻を跨いだ次フレームで `renderHits` が走るため、実音（`t.listen + lat`）に対して約 1〜2 フレーム（`+14〜+50 ms` 程度）遅れて切り替わる挙動を確認した（遊んでいて破綻するほどではない）。

### 3. 客席の連動（湧く・冷める・会場規模の増加・クリアの沸き）
- **評価：概ね良好（会場格差と未達演出は秀逸、ただし長尺ステージの演奏中熱量に課題あり）**
- **会場規模と熱量上限**：修理工房（1人・`cap 0.4`）→ 地下の小箱（5人・`cap 0.65`）→ 対バン（前後2列9人・`cap 0.85`）→ 大ホール（前列・中列・2階席26人・`cap 1.0`）と数・奥行き・ポーズ段階が明確に育つ（[title-venue-beginner.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/title-venue-beginner.png)、[title-venue-intermediate.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/title-venue-intermediate.png)、[title-venue-advanced.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/title-venue-advanced.png)、[title-venue-extreme.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/title-venue-extreme.png)）。
- **クリア・未達の沸き/冷め**：クリア時は全列 `both`（2階席は通常クリア時 `cheer`、最終クリア時は全列 `both`）で跳ね、故意に外すと演奏中から `cheer`/`sway` → `listen` へ冷め、`THE GAUNTLET` 未達時は前列がリツ側を向く `wait` ポーズに切り替わる。
- **課題点（長尺ステージ）**：`EXT 03`（55 units）・`EXT 04`（39 units）・`EXT 06`（112 units）では、合格ペース（71〜80点）で叩いていても演奏終盤の `heat` が `0.113〜0.157` に留まり、演奏中ずっと全列 `listen` のまま動かなかった（詳細はセクション 4「推奨」を参照）。

### 4. 既存の判定・譜面・打面の気持ちよさと舞台との干渉
- **評価：良好（390×844 / 320×568 / 320×480 の全画面で破綻なし）**
- 舞台帯（`.stage-scene`）は高さ 0 のアンカーから配置されており、`sizePad` が測る領域や譜面・ミニマップを押し下げていない。
- **iPhone 13（390×844）**：`padD = 317px`、`stripBottom = 398` に対し `padTop = 401` で縦方向にも重なりゼロ（[vp-iphone13-beg01-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-iphone13-beg01-play.png)、[vp-iphone13-ext06-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-iphone13-ext06-play.png)）。
- **320×568**：`padD = 255px`、`stripBox`（`277..340`）と `padTop = 288` が上下で交差するが、パッドが円形であるため左袖のリツ（`x ≤ 59`）と右袖の客席（`x ≥ 261`）は円弧の外側の左右三角スペースに収まり、打面（`z-index: 2`）も遮られない（[vp-w320_568-beg01-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-w320_568-beg01-play.png)、[vp-w320_568-ext06-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-w320_568-ext06-play.png)）。
- **320×480**：`max-height: 550px` の縮小が効き `padD = 186px`（`padLeft=67, padRight=253`）、リツ（`x ≤ 70`）と客席（`x ≥ 250`）がパッド左右に綺麗に並び、結果画面の `試奏済` 札（`65×30px`）＋台詞＋ボタンも `scrollH = 480` 内に収まる（[vp-w320_480-intro.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-w320_480-intro.png)、[vp-w320_480-beg01-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-w320_480-beg01-play.png)、[vp-w320_480-ext06-play.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-w320_480-ext06-play.png)、[vp-w320_480-ext06-result.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/vp-w320_480-ext06-result.png)）。

### 5. 「開いてすぐ遊べる」軽さ
- **評価：良好**
- 初回アクセス時は `domcontentloaded` `790 ms`、`networkidle` `1480 ms` で導入画面が揃い、タイトル画面の4会場背景は結果画面まで先読みを遅らせている（`scene.js`）。
- 導入画面で「叩きに行く」（または「スキップ」）を押してから `BEG 01` プレイ画面が開くまでは **`106 ms`** と即座に始まる。2回目以降の起動は `#intro` を飛ばして直接タイトルが開く。

---

## 3. 面白さの判定と理由

**判定：面白い（ストーリーが付いたことで面白さが増した）**

### 理由
1. **「もう1回／次のステージへ」を後押しする文脈と手触りが生まれた**
   - 段階1の段階では純粋なスコアリングと難易度突破の達成感だけだったが、段階2では「閉店後の工房に窓の外から1人現れ、地下の小箱→対バン→大ホールへ客が増え、最後に『試奏済』の札と『明日の試奏、何時から？』でアンコールへ繋がる」という一本の線ができ、特に `EXT 06` から `SONG` への流れが「ご褒美のアンコール」として数段気持ちよくなった。
2. **リツが自分の演奏と同じ強弱で叩く「セッション感」**
   - お手本をただ待つ時間にもリツがアクセント・ゴースト・ノーマルを叩き分け、自分のタップにも即座に連動するため、打面だけの無機質なリズムゲームよりも「自分が楽器を鳴らしている」感覚が強まった。
3. **極小画面でも元のゲーム性を一切犠牲にしていない**
   - `320×480` のような窮屈な画面でも導入・譜面・打面・結果札のすべてが破綻なく収まっており、ストーリー追加によるテンポや視認性の低下が見られない。

---

## 4. 指摘（面白さに効く順）

- **必須**：なし（0 件）

### 1. [推奨] 長尺ステージ（`EXT 03`・`EXT 04`・`EXT 06`）で合格ペースでも演奏中の客席が湧ききらず `listen` に留まる
- **どこで何が起きたか**：
  - `normal` 通しプレイで、`EXT 03`（55 units、75点クリア時 `heat=0.129`）、`EXT 04`（39 units、71点クリア時 `heat=0.157`）、`EXT 06 THE GAUNTLET`（112 units、80点 ALL CLEAR 時 `heat=0.113`）のいずれも、演奏終盤（85%時点）で `heat < 0.25` のままとなり、3列とも `listen` ポーズかつ拍の縦揺れなしで進み、結果画面へ移った瞬間に `heat=1.0`（`both`）へ急変した。
- **原因**：
  - [js/story.js](file:///home/sho/Workspace/snare-mimic/js/story.js#L84-L91) の `nextHeat` で、`exact` の加算幅だけは `HEAT.fill / units`（112 音の `EXT 06` なら `+0.008`）と音数で割っている一方、`off: -0.02`・`extra: -0.04`・`miss: -0.06` の減算幅が音数によらず固定値になっている。そのため 8 小節・112 音の `EXT 06` では `MISS` 1 回で `EXACT` 約 7.5 回分の熱量が相殺され、80点合格ペース（78 E / 26 O / 8 M / 2 X）でも演奏中の熱量がほぼ増えない。
- **どう直すか**：
  - `off`・`extra`・`miss` の減算量も `units` に連動させる（例：`const step = HEAT.fill / Math.max(1, units)` を基準に `off` は `-0.5 * step`、`extra` は `-1.0 * step`、`miss` は `-1.5 * step` 程度に比例させる、または連続ミスの減衰を別枠で制御する）。そうすれば、80点前後の合格ペースなら演奏後半に向けて前列・中列がちゃんと `sway` / `cheer` へ育ち、大崩れしたときだけ冷める自然な連動になる。

### 2. [軽微] お手本（LISTEN）時のリツの動作が実音出力より約 1〜2 フレーム遅れて見える
- **どこで何が起きたか**：
  - `INT 02` の `MutationObserver` 実測で、PLAY 時はタップから `−6〜+15 ms`（次の 1 フレーム内）でリツのポーズが切り替わるのに対し、LISTEN 時は `frame()` の `rAF` 内で `ph.hits[r.lit].ms <= nowMs` を通過したあと `fx.modelHit` → `pulse` でさらに次の `rAF` へ持ち越されるため、スピーカー発音予定時刻（`t.listen + r.lat`）より約 1〜2 フレーム（`+14〜+50 ms`）遅れて切り替わっていた。
- **どう直すか**：
  - プレイ体験を損ねるレベルではないが、`modelHit` から `strike` だけは `requestAnimationFrame` を挟まず即時に反映させるか、先読み判定を少し早めることで、お手本時のスティックの動きがさらにキレよく聞こえるタイミングに揃う。

### 3. [軽微] `SONG` タブのタイトル画面で会場名（`大ホール アンコール`）が画面に表示されない
- **どこで何が起きたか**：
  - 4 難易度のタイトル画面では最下部に会場名と一言（例：`大ホール　いちばん奥は、顔も見えない。`）が出るが、`SONG` タブを開くと [style.css](file:///home/sho/Workspace/snare-mimic/style.css#L80) の `.song-panel:not([hidden]) ~ .tagline { display: none; }` により `#tagline`（DOM 上は `大ホール アンコール`）が非表示になる（[title-venue-song.png](file:///home/sho/Workspace/snare-mimic/playtest/round7/title-venue-song.png)）。
- **どう直すか**：
  - `#songPanel` を優先して小画面での縦収まりを保つ設計としては合理的だが、高さに余裕がある端末（`min-height: 700px` 等）では `大ホール アンコール` を残す、あるいは `#songPanel` の見出し付近に添えても物語の締めとの繋がりが分かりやすくなる。
