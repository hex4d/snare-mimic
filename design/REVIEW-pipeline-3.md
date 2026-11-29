# 譜面づくりの手順（`design/PIPELINE.md`）再レビュー（3回目）

`design/REQUEST-24-pipeline-review-3.md` の4観点に基づき、修正後の `design/PIPELINE.md`、前回までのレビュー（`design/REVIEW-pipeline.md`・`design/REVIEW-pipeline-2.md`）、`tools/beatgrid/`（`README.md`・`VERIFY-tool.md`・`VERIFY-dtx.md`・`analyze.py`・`subdiv.py`）、および関連実装（`js/phrases.js`・`js/game.js`・`js/judge.js`・`js/scenes.js`・`js/scenebgm.js`・`design/audio-check/render-levels.js`）を突合して確認した。また、許可された自作 BGM `design/bgm/a-code-cafe-bossa.mp3`（正解：120 BPM・小節頭 0 秒）に対し、`analyze.py`（`--bpm 120`／`--grid 120 0`／`--from 4 --to 20`）と `subdiv.py` を実行して挙動を確かめた。

**この手順で進めてよいか：直してから**

前回指摘した `--grid` コマンドと引数の不整合、`snare_attacks` の `--from` 無視、`independent_td` の外れ値除外（`robust_mask`）欠如、`tailSec`・`3(a)` の例外・`3(d)` の式・`2(c)` の偽陰性注記などは順当に直り、敵対的検証・DTX 検証の知見も大きく取り込まれた。一方で、**正しい格子を与えても同時に出る多数の `warnings` の判断基準が無い点**、**短い区間（45 秒未満）の基準が `analyze.py` の出力と合わず正解音源でも落ちる点**、**`3(d)` の `pickResponse` 条件が現行の基準曲（`SHINING STAR` 158 BPM）自身で偽になる点**が残っており、これらを直してから次に進むべき状態である。

---

## 1. 前回までの指摘（`REVIEW-pipeline-2.md`）の解消状況

`REVIEW-pipeline.md` の #6・#7 は前回（2回目）で解消済み。以下は `REVIEW-pipeline-2.md` の残り6件についての確認結果である。

| # | 重要度 | 前回の指摘 | 判定 | 確認結果 |
|---|---|---|---|---|
| 1 | 必須 | `--grid` の実装と `PIPELINE.md`・`README.md` のコマンド／説明の食い違い | **直った** | `analyze.py` 700〜701・728〜730行目で `--bpm` が任意になり、`--grid` 指定時は探索・前後半・小節頭推定・倍半テンポを飛ばすよう修正された。`README.md` の書式・出力説明と `PIPELINE.md` 1(c)（`--grid BPM 小節頭` で 1(b) と 2・3 段目を再計算）も揃った（36行目に「ほかの根拠で決め、」の重複誤記だけ残る）。 |
| 2 | 必須 | `snare_attacks` の `--from` 無視と `independent_td` の外れ値未除去 | **直った**（表記の一部残存） | `analyze.py` 352〜355・376〜400行目で `complete_bars(t0, t1, ...)` により指定区間内だけでテンプレートと `ref` を計算するようになり、246〜314行目で MAD による外れ値除外（`robust_mask`）と除外前後の両出力が実装された。`PIPELINE.md` 40行目も `verify_td.py` との違いを補ったが、「`analyze.py`（外れ値の除外なし）」という古い表現だけ残っている。 |
| 3 | 必須 | 短区間（45 秒未満）の 1(b)・2(b) 破綻と、C（生成曲）のループ切り出し順の矛盾 | **一部解消**（残る） | C は 16行目で「1（元曲で格子）→ 1.5（ループ切り出し）→ 切り出したループで 0 と 1（`--grid BPM 0`、整数倍確認）→ 2′ → 3′」の順に直った。短区間も 37行目に専用行が追加され 2(b) から参照されたが、**新基準（頭側・末尾側の小節中央値差 5 ms 以内）が `analyze.py` の出力に直結せず、正解音源の 16 秒区間でも落ちる問題が残っている**（新規／残存指摘 2）。 |
| 4 | 必須 | `SONGS` 出力から `tailSec` 抜け（実行時 `NaN`）、終了側・版差の記述不足 | **直った** | 66行目に `tailSec`・`bundled`・表示用項目が入り、`tailSec` 省略時の問題も明記された。47行目（1.5）に終了位置チェック、25行目（0）に「今の `js/game.js` は曲ごとに `bar0Sec` を1つしか持たない」注記も反映された。 |
| 5 | 推奨 | 場面 BGM（B・C）の `1′`・`3′` で使う道具と合格基準の未整備 | **一部解消**（残る） | `1′` に `OfflineAudioContext`＋`gridfit.py`（差 0.01 以内）とハネ曲の時刻照合、`3′` に C のスネア有り曲での干渉確認と `SCENES`/`SCENE_STAGES`/`SCENE_BGM` 出力・`ghostVel` 計測方針、98行目に `render-levels.js` の `SONGS[0]` 専用明記が入った。一方、**C の音声ループを `js/game.js` / `js/scenebgm.js` で鳴らす経路が未整備**、**`render-levels.js` が場面非対応のまま**、**`1′` の「スネアなし・ループ長」確認手段が未記載**の点が残る（指摘 4）。 |
| 6 | 推奨 | 測れる基準の不足（3(d)・3(a) 例外）と「道具の弱い所」漏れ | **直った** | 67行目で `3(a)` に「本体の打（装飾音を除く）」「16 分・32 分・3 連」、`3(d)` に `d × 1.35 ÷ 2.35（≒ 0.57 d）>= early.loose` と最短間隔 60 ms、56行目に `strength < 0.45` 偽陰性注意、98行目に `verify_td.py` と `127.0.0.1:8765` 依存が明記された（ただし `3(d)` 式の境界は実データで不整合あり→指摘 3）。 |

---

## 2. ツール検証の反映・`warnings` の扱い・手順上の問題の指摘

### 1. [必須] `warnings` の判断手順が無く、正解格子でも複数警告が出て進め方が決まらない

- **どこで何が問題か**：`design/PIPELINE.md` 34・36・56・91〜95行目、`tools/beatgrid/analyze.py` 570〜636行目
  - `design/bgm/a-code-cafe-bossa.mp3` に対し、正解の格子（`--grid 120 0`）を与えて `analyze.py` を実行したところ、**正解の音源・正解の格子であっても以下の5つの警告が同時に出力された**：
    - `short_interval`（32 秒 < 45 秒）
    - `beat_phase_ambiguous`（8 分表裏のフラックス比が `0.456 / 0.650 = 0.702 >= 0.60` で `similar=True`）
    - `bands_disagree`（2–6 kHz と 180–1000 Hz の打点差 `abs_median_ms = 39.9 ms >= 12 ms`）
    - `td_unstable`（高域 `kept 15 < 0.8 * 19`、中域 `kept 13 < 0.8 * 19`）
    - `snare_template_uncertain`（`snare_vs_kick_cosine = 0.965`、`snare_vs_hat_cosine = 0.981 >= 0.85`）
  - 現状の `PIPELINE.md` 34行目は「`warnings` は出たものを全部記録に書く」とあるだけで、**「どの警告が出たら止まり、どの警告が出たら何を見て進めばよいか」の切り分けが無い**。とくに以下が判断不能になっている：
    1. **`td_unstable` と外れ値除外（1(b)）**：94行目に「外れ値の除外は局所のずれを隠す…除外前と除外後、区間ごとの中央値を両方見る」とあるが、1(b) の合格条件（36行目）には除外前・後・4区間のどこを見るか書かれておらず、`td_unstable` が出たときに不合格にするのか、`segments` の4区間中央値に 18 ms 以上の局所シフト（`VERIFY-tool.md` の +55 ms 例）が無ければ合格とするのかが分からない。
    2. **`bands_disagree` 時の採用帯域（1(b)・2(b)）**：36行目は「高域だけでなく、胴〜中域でも測る」と書くが、両帯域が食い違ったとき**どちらで 0.05 BPM・0〜+15 ms・ばらつきを判定するか**が無い。実際、`a-code-cafe-bossa.mp3` の `--grid 120 0 --from 4 --to 20` では高域（`after_rejection` `120.0050 BPM`・`+12.5 ms`）は 1(b) 合格だが、中域（`120.4129 BPM`・`+37.8 ms`）は持続するベース／和音に引かれて大きく外れ、全区間 32 秒でも `residuals_mid` の `p10..p90` 幅が `33.1 ms`（> 30 ms）になる。逆に `SONG-VERIFY.md` のシャイニングスターでは高域がハットに引かれ（−20.5 ms）、胴〜中域がスネアを捉えた（+5.5 ms）。両帯域のどちらかが通ればよいのか、波形（`plotbeats.py`）や耳でスネアを拾っている帯域を選ぶのかが決まっていない。
    3. **`snare_template_uncertain` 時の 2 段目（2(a)）**：92行目は「一覧の打をそのままスネアとは読まない」とするが、2(a) の合格条件（2・4拍が取れている）を満たせないときにどう確認し直すか（`snare_vs_kick_cosine`／`snare_vs_hat_cosine` が高い原因が「1拍ずれ」なのか「音色が重なるミックス（2・4拍の実体はスネア）」なのかを `plotbeats.py` や耳で切り分ける等）が 2 段目に無い。
    4. **1(c) の `beat_phase_ambiguous` の聴き比べ方法**：`beat_phase.candidates` は「1 拍周期の拍頭」（例 `[0.0, 0.25]` 秒）であり、`--click` は選択した格子1通りしか書き出さない。半拍違いを聴き比べる具体的な手順（`bar0 + beatPeriod / 2` を `--grid` に渡して `--click` を別ファイルに出すこと）が無い。
    5. **手順書に記述が漏れている `warnings`**：`analyze.py` 579〜636行目が出す14種のうち、`low_onset_activity`（無音・打楽器抜け区間がある）・`low_grid_support`・`td_low_coverage`（和音だけ・無音イントロの検出に重要、`VERIFY-tool.md` 45行目）・`snare_requires_four`（`--beats-per-bar != 4` で 2・4拍 TD とスネア抽出がスキップされる）・`no_grid` が `PIPELINE.md` に登場しない。

- **どう直すか**：
  - `PIPELINE.md`（1・2 段目または独立した「`warnings` の判断表」）に、`warnings` ごとの「止まる条件／確認して進める条件」を整理する：
    - `no_grid`・区間全体の `tempo_variation`・4/4 以外の `meter_suspected`：**止まる**（`--from`/`--to` で区間を切る、曲や区間を分ける）。
    - `low_onset_activity`・`low_grid_support`・`td_low_coverage`：打楽器の抜けたイントロ等を `--from`/`--to` から外して再実行し、必要なら元曲全体で確定した格子を `--grid` で与える。
    - `td_unstable`：`independent_td` の `before_rejection`・`after_rejection` と 4 区間の `segments` 中央値（`raw_median_ms` / `kept_median_ms`）を並べ、特定区間だけ大きくずれる局所シフトでなければ（単に数打が MAD で落ちただけなら）通過可とする。
    - `bands_disagree`：1(b)・2(b) はスネアを捉えている側の帯域（高域のハット先行か、中域の和音・ベース混入かを `plotbeats.py` や区間別中央値で切り分け、片側が基準を満たせば可とするなど）で判定する旨を 1(b)・2(b) に明記する。
    - `beat_phase_ambiguous`・`tempo_alias`：正解格子でも出る警告であることを注記し、`--grid BPM (bar0 + beatPeriod / 2) --click ...` 等と 1(c) の別系統根拠で確認できれば通過可とする。
    - `snare_template_uncertain`：まず 1(c) の小節頭誤りを疑い、小節頭が正しければ `snare_attacks` の `#`/`+` だけで機械的に 2(a) を判定せず、`plotbeats.py`（波形）や人の耳を補って芯を確認する旨を 2 段目に書く。

---

### 2. [必須] 短い区間（45 秒未満）の判定基準が `analyze.py` の出力と噛み合わず、正解音源でも不合格になる

- **どこで何が問題か**：`design/PIPELINE.md` 37・56行目、`tools/beatgrid/analyze.py` 263〜290・416〜427行目
  - `PIPELINE.md` 37行目の「短い区間（45 秒未満）」は、「**区間の頭側と末尾側の小節の残差の中央値の差が 5 ms 以内**、小節ごとの中央値の SD が 10 ms 以内」を合格条件にしている。
  - しかし `analyze.py` は「頭側の小節中央値 − 末尾側の小節中央値」を直接出力しない（`independent_td.*.segments` が出すのは4区間の拍残差中央値、`residuals.end_to_end_ms` が出すのは全打点の直線回帰から計算した端点差、`residuals.bar_median_sd_ms` が小節ごとの中央値の SD）。
  - さらに実際に `design/bgm/a-code-cafe-bossa.mp3`（完全に 120.000 BPM 固定）を `--grid 120 0 --from 4 --to 20`（16 秒）で測ると、`snare_attacks.csv`（`strength >= 0.7` の 18 打）では 2〜5 小節の中央値 `+0.4 ms` に対し 6〜9 小節の中央値 `+11.2 ms` で**差が `+10.8 ms`（> 5 ms）**、`residuals.end_to_end_ms` も **`+5.12 ms`（> 5 ms）** になり、正しい音源・正しい格子でも不合格になる（原因は同じ曲の中のクロススティック系 0 ms とブラシ／減衰包絡 +11 ms の揺れ）。一方、`independent_td.high.segments` の `kept_median_ms` は `[12.4, None, 11.7, 10.7]`（差 `1.7 ms`）、`after_rejection.end_to_end_ms` は `-0.63 ms` で安定している。
  - また 37行目の例示「独立の物差しが 119.94 BPM、ドリフト +16 ms/分」は修正前の数値が残っている（現行 `analyze.py` の `--grid 120 0 --from 4 --to 20` では `independent_td.high` が `before_rejection 119.9668 → after_rejection 120.0050 BPM`、ドリフト `+16.62 → -2.52 ms/分`、`residuals` のドリフトが `+22.0 ms/分`）。

- **どう直すか**：
  - 45 秒未満の判定に**どの出力項目を使うか**を `analyze.py` の項目名に合わせて書き直す。たとえば `independent_td`（スネアを捉えている帯域）の `after_rejection.end_to_end_ms`（および `segments` 4 区間の `kept_median_ms` の最大差、例：10 ms 以内など）と `residuals.bar_median_sd_ms`（10 ms 以内）を使い、音色差が混ざりやすい `snare_attacks` の 2 分割中央値差で 5 ms を要求しない（あるいは `a-code-cafe-bossa.mp3` の 16 秒区間が無理なく通る閾値・見方に揃える）。
  - 1(b) にも「45 秒未満のときは下の『短い区間』の基準で見る」ことを明記し、37行目の数値例を現行 `analyze.py` の実測値に合わせる。

---

### 3. [必須] 3 段目 (d) の `pickResponse` 条件が現行の基準曲（`SHINING STAR`）で不合格になり、後ろのゴーストが抜けている

- **どこで何が問題か**：`design/PIPELINE.md` 67行目、`js/phrases.js` 262〜270・335〜350行目、`js/judge.js` 140〜153行目、`design/AUDIBILITY.md` 20行目
  - `PIPELINE.md` 67行目の 3(d) は「ゴーストと強い打の間隔を $d$ ms とすると、強い打を $d \times 1.35 \div 2.35$（≒ $0.57 d$）ms より早く叩くとゴーストの音が返る。この値が、その強い打の早い側の許容幅（`early.loose`）以上であること」としている。
  - ところが `js/phrases.js` 266行目は `const loose = Math.max(good, 55, Math.min(120, g * 0.32));` としており、`early.loose` には **最低 `55 ms` の下限**がある。そのため 16 分のゴーストの直後に強い打を置く場合、$0.5745\,d \ge 55$ を満たすには $d \ge 95.74\text{ ms}$（**BPM 156.67 以下**）が必要になる。
  - 実際に `node` で `SONGS[0]`（`SHINING STAR`、158 BPM、`r8. g16 | A4` が 19 箇所、$d = 94.94\text{ ms}$）を計算すると、全 19 箇所で **$0.5745\,d = 54.54\text{ ms} < 55.00\text{ ms} = \text{early.loose}$**（`early.good = 47.47 ms`）となり、**現行の基準譜面そのものが 3(d) の文言どおりに判定すると不合格になる**（`AUDIBILITY.md` 20行目も「54.6 ms ＝ 55 ms の内側にそろえた」と書いている）。
  - 加えて、3(d) の冒頭は「強い打のすぐ**前後**のゴースト」と書いているのに、条件式は「早く叩くと〜`early.loose`」しか無く、強い打の直後にゴーストがある場合の「遅く叩くとゴーストが返る（`late.loose`／`late.good`）」チェックが抜けている。

- **どう直すか**：
  - 3(d) の許容比較を、実際の設計意図（`AUDIBILITY.md` 20行目）に合うように「`early.good` 以上（あるいは `early.loose` 以上または `54 ms` 付近で `early.good` を十分上回ること。157 BPM 以上で 16 分直前にゴーストを置く場合は `early.loose = 55 ms` をわずかに割り込む点に注意）」へ直す。
  - 強い打の直後にゴーストを置く場合についても、遅い側の間隔 $d$ と `late.good`／`late.loose` で同様に確認する旨を添える。

---

### 4. [推奨] C（生成曲）のゲーム側再生経路と、1′・3′・3(e) の道具不足が残っている

- **どこで何が問題か**：`design/PIPELINE.md` 16・47・73〜74・98行目、`js/game.js` 149〜163・369〜403行目、`js/scenebgm.js`、`design/audio-check/render-levels.js`
  - **C（生成曲）のゲーム再生手順が繋がっていない**：16行目は C を「切り出したループで 0 と 1 → `2′` → `3′`」とし、74行目（`3′`）の出力先は `js/scenes.js` と `js/scenebgm.js` と書いている。しかし現行の `js/game.js` 403行目（`startBgm`）は `SCENE_BGM[ph.bgm].play(c, g, at, { bpm: ph.bpm, bars })`（Web Audio のコード合成）を呼ぶだけで、**切り出した音声ファイルをループ再生する実装が無い**（`scheduleSong` は `SONGS` 用の単発再生）。また 1.5（47行目）は「ループの長さが小節の整数倍とサンプル単位で一致」を要求するが、MP3 で書き出すと 1152 サンプル単位のフレーム端数とエンコーダー遅延が避けられないため、切り出しループの形式（WAV 等の非圧縮／デコード後にトリム）の指定が抜けると 1.5 を満たせない。
  - **`1′` の検査対象とスクリプト**：73行目は「拍・ノリ・ループの長さ・スネアを鳴らしていないことを確かめる」としつつ、`gridfit.py`（BPM 差 0.01 以内）だけでは「スネアを鳴らしていないこと」「ループ長」を測れない。また「場面 BGM 4 曲を書き出した試作のスクリプトは `tools/beatgrid/` に入れていない」とあるが、`tools/beatgrid/adversarial/render_bgm.cjs` がすでに 4 曲を書き出している（`.f32` 形式のため `gridfit.py` がそのまま読めないだけ）。
  - **`3′` の `3(e)` 測定不能**：`3′` は「場面の `ghostVel` は BGM の上で聞こえるかを測ってから決める」と書くが、98行目のとおり `render-levels.js` は `SONGS[0]` 専用で `SCENE_BGM`・`SCENE_STAGES` を測れず、現状では手順どおりに `3′` の `3(e)` を実行できない。

- **どう直すか**：
  - C について「ループ切り出しは MP3 ではなく WAV 等（サンプル単位で長さが揃う形式）で扱うこと」「今の `js/game.js`・`js/scenebgm.js` には音声ファイルループの再生機構が無いため、C をゲームに載せるには別作業の実装が要ること」を 1.5／`3′`／98行目に明記する。
  - `1′` の「スネアを鳴らしていないこと／ループ長」はコード確認（`kit` にスネア呼び出しが無いこと、`bars` 引数分の長さ）として切り分ける。`render_bgm.cjs` と `render-levels.js` の場面未対応は、実行前に改修タスクへ切り出す前提を揃える。

---

### 5. [推奨] 検証知見の反映に、ツール実装・出力キー名との細かな食い違いや言い過ぎが残る

- **どこで何が問題か**：`design/PIPELINE.md` 34・36・40・54・56・65・93〜94行目、`tools/beatgrid/analyze.py` 438〜470・757〜772行目、`tools/beatgrid/subdiv.py` 73〜78・141〜173行目、`tools/beatgrid/VERIFY-dtx.md` 87行目
  - **94行目 `（td_detail）` は存在しない出力キー**：`analyze.py` の `analysis.json` で時間領域の詳細が入るのは `grid.confidence.independent_td`（中の `before_rejection`・`after_rejection`・`segments`）であり、`td_detail` は `tools/beatgrid/adversarial/check_analyze.py` 内部でだけ使われるキー名。
  - **40行目のシャイニングスター注記が古い**：`analyze.py（外れ値の除外なし）で 158.05 BPM` と書かれているが、現行 `analyze.py` は MAD 外れ値除外を持つ（`before_rejection` と `after_rejection` の両方を出す）。
  - **`analyze.py --chart` も 16 分固定である点が 93行目から抜けている**：`compare_chart`（448〜452行目）は `per / 4` の 16 分格子からのずれしか計算せず、`orig_snare` も 16 分固定の `snare_attacks` としか照合しない。そのため 3 連・32 分を含む譜面では 65行目の `--chart` を使うと `max_grid_off_ms` が数十 ms に跳ね、原曲の 3 連スネアも `added` 扱いになる。
  - **`--beats-per-bar` 指定時の制約と `js/phrases.js` の 4/4 固定**：93行目は「区間を分け `--beats-per-bar` を与える」と書くが、`analyze.py` 746〜772行目は `meter != 4` のとき `subdivision`・`independent_td`・`snare_attacks`・`residuals` をすべて飛ばす（`snare_requires_four`）。さらに `js/phrases.js` 204行目の `compile()` は 1 小節 4 拍固定（`beats.length !== 4` でエラー）のため、3/4 や 7/8 の曲そのものは現行の譜面形式に乗らない。
  - **2・3 段目の `subdiv.py` による系統決定が手順化されていない**：`VERIFY-dtx.md` 87行目は「2・3 段では原曲のスネアの系統（16 分か 3 連か）をこの比べ方で決め、譜面の細分をその系統にそろえる」としているが、`PIPELINE.md` には `subdiv.py` が道具欄に載っただけで、**`covered - chance`（`16分まで` と `12（8分3連）まで`）をどう見比べて系統を決め、3 段目の譜面に反映するか**の判定手順・合格条件が無い（また `subdiv.py` も 4/4 専用で、8 分 8 位置のうち胴が強い所から型を作るため 16 分裏・3 連主体では精度が落ちる）。

- **どう直すか**：
  - 94行目の `（td_detail）` を `（independent_td の before_rejection・after_rejection・segments）` に直し、40行目の「外れ値の除外なし」は実装前の記録である旨を補足（または現行 `analyze.py` の値に更新）する。
  - 93行目に「`--chart` の格子差と `orig_snare` 照合も 16 分固定（3 連・32 分を含む譜面は 3(a) を計算で確かめ、`--chart` の `max_grid_off_ms` だけで落とさない）」「`--beats-per-bar != 4` では 2・4 拍の時間領域検証・スネア抽出・細分診断は動かず、現行の `js/phrases.js` 自体も 4/4 専用」を追記する。
  - 2 段目・3 段目に、`triplet_or_swing` が出たとき（または `subdiv.py` を使うとき）の系統決定の読み方（`16分まで` vs `12（8分3連）まで` の `covered - chance` 比較と、3 段目で譜面の細分を揃えること）を 1〜2 行足す。

---

### 6. [軽微] 細かな誤記と `SONGS` 出力項目の抜け

- **どこで何が問題か**：`design/PIPELINE.md` 36・66行目、`tools/beatgrid/analyze.py` 559・752行目、`js/game.js` 114行目、`js/phrases.js` 309行目
  - **36行目（1(c)）の重複文と用語混同**：`beat_phase.candidates の半拍違いの候補も聴き比べる。ほかの根拠で決め、` と「ほかの根拠で決め、」が2回連続している。また `downbeat_conflicting_cues` は `warnings` コードではなく `grid.confidence` の真偽値（True なら `downbeat_uncertain` 警告が必ず立つ）。さらに 36行目の「和音・ベースの変化」は `analyze.py` の `downbeat` が同じクロマ処理でまとめて見ている手掛かりなので、「2 つ以上の別系統の根拠」として和音変化とベース変化の2つだけで数えないほうが安全。
  - **66行目（3 段目の `SONGS` 出力項目）の抜け**：`js/game.js` 114行目がタイトル画面で `${ph.name}` を参照するため、`name` が抜けると画面に `undefined` が出る。また `id`・`level: 'song'`・`song: true` も `SONGS` エントリの動作に必須だが列挙から抜けている。

- **どう直すか**：
  - 36行目の重複「ほかの根拠で決め、」を削り、`downbeat_conflicting_cues` が `grid.confidence` の項目であることを補足し、和音・ベース（`analyze.py` のクロマ）以外の別系統（歌の頭、クラッシュ、フィルの終わり、耳）を1つ以上必ず添える形に整える。
  - 66行目の `SONGS` 項目一覧に `id`・`level: 'song'`・`song: true`・`name` を補う。

---

**この手順で進めてよいか：直してから**
