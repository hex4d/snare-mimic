# 譜面づくりの手順（`design/PIPELINE.md`）再レビュー（4回目）

`design/REQUEST-25-pipeline-review-4.md` の4観点および 3(d) の判断について、改訂後の `design/PIPELINE.md`、前回のレビュー（`design/REVIEW-pipeline-3.md`）、`tools/beatgrid/`（`README.md`・`VERIFY-tool.md`・`VERIFY-dtx.md`・`analyze.py`・`subdiv.py`・`plotbeats.py`・`adversarial/render_bgm.cjs`）、および関連実装・検査スクリプト（`js/phrases.js`・`js/judge.js`・`js/game.js`・`js/scenes.js`・`js/scenebgm.js`・`design/AUDIBILITY.md`・`design/audio-check/render-levels.js`・`design/audio-check/ana.py`）を突合して確認した。また、許可された自作 BGM `design/bgm/a-code-cafe-bossa.mp3`（正解：120 BPM・小節頭 0 秒）に対し、`analyze.py`（`--bpm 120`／`--grid 120 0`／`--grid 120 0 --from 4 --to 20`）と `subdiv.py`（`--grid 120 0`）を実行して出力と数値の一致を確かめた。

**この手順で進めてよいか：直してから**

前回の必須・推奨指摘のうち、`warnings` 判断表の追加、短い区間（45 秒未満）の基準と数値例の修正、3(d) の後ろゴーストの追加、C（生成曲）のループ形式・未実装の明記、`td_detail` や `--chart` 16 分固定・4/4 専用の注記、2(b′) 系統決定の追記、`SONGS` 出力項目や誤記の修正は順当に反映された。一方で、**3(d) に新しく入れた「その側の `loose` 以下」は間隔 $d \le 95.74\text{ ms}$ でしか数学的に成り立たず、通常テンポの譜面や既存の場面ステージの大半が不合格になる点**と、**2(b′) の「偶然を引いた値が大きい方を系統とする」基準がノイズ混入時の `subdiv.py` 出力と合わず、既存の基準曲（シャイニングスター）の検証結果でも 3 系へ逆転してしまう点**が残っており、ここを直してから進めるべき状態である。

---

## 1. 前回までの指摘（`REVIEW-pipeline-3.md`）の解消状況

`REVIEW-pipeline-2.md` の残課題と `REVIEW-pipeline-3.md` の全6件についての確認結果は以下のとおり。

| # | 重要度 | 前回の指摘 | 判定 | 確認結果 |
|---|---|---|---|---|
| 1 | 必須 | `warnings` の判断手順が無く、正解格子でも複数警告が出て進め方が決まらない | **一部解消（細部が一部残る）** | 89〜106行目に「警告（`warnings`）の読み方」が新設され、`analyze.py` 579〜636行目が出す全15種が網羅された。1(c) に `--grid BPM 小節頭＋半拍 --click 別のファイル`、1(b)・2(a)・2(b) にも各警告の参照が入った。ただし `td_unstable` で比較する中央値の種類（`raw`／`kept`）と `null` 区間・他帯域の扱い、および `bands_disagree` 時の記述に詰めが甘い所が残る（指摘 3）。 |
| 2 | 必須 | 短い区間（45 秒未満）の判定基準が `analyze.py` の出力と噛み合わず、正解音源でも不合格になる | **直った（小さな補足が望ましい）** | 37行目が `independent_td`（スネア側帯域）の `after_rejection.end_to_end_ms`（±5 ms）、4区間 `segments` の `kept_median_ms` 最大差（10 ms 以内）、`residuals.bar_median_sd_ms`（10 ms 以内）に直り、実測値（`119.9668 → 120.0050 BPM`、`+16.62 → -2.52 ms/分`、`−0.63 ms`、`1.7 ms`）も一致した（`bar_median_sd_ms` の例値 `5.0 ms` 抜けと `kept_median_ms` の `null` 扱い・中域時 `residuals_mid` 参照の補足のみ残る→指摘 3）。 |
| 3 | 必須 | 3 段目 (d) の `pickResponse` 条件が現行の基準曲（`SHINING STAR`）で不合格になり、後ろのゴーストが抜けている | **一部解消（`loose 以下` で別問題が残り、要修正）** | 67行目に後ろのゴースト（遅い側の幅）が入った点は直った。しかし「その側の `good` 以上・**`loose` 以下**」とした新条件は $d \le 95.74\text{ ms}$（16 分なら約 156.7 BPM 以上）でしか成立せず、通常の曲・場面のほとんどを不合格にしてしまう（下の「3(d) の判断の当否」および指摘 1）。 |
| 4 | 推奨 | C（生成曲）のゲーム側再生経路と、1′・3′・3(e) の道具不足が残っている | **直った** | 47行目に WAV 等でサンプル単位にそろえる点と `js/game.js`・`js/scenebgm.js` に音声ループ再生機構が無い（別実装が要る）旨、73行目に `render_bgm.cjs` と `.f32`→WAV 変換・スネア無しとループ長のコード確認、74・117行目に `render-levels.js` の `SONGS[0]` 専用（場面対応は別作業）が明記された（`render_bgm.cjs` が 3 場面＋`bgm.js` で `cafe` を出さない小差は軽微→指摘 5）。 |
| 5 | 推奨 | 検証知見の反映に、ツール実装・出力キー名との細かな食い違いや言い過ぎが残る | **一部解消（2(b′) の判定基準のみ残る）** | 36・113行目の `td_detail` は `grid.confidence.independent_td`（`before_rejection`・`after_rejection`・`segments`）に、40行目のシャイニングスター注記は「外れ値の除外を入れる前の版」に、112行目に `--chart` 16 分固定と `--beats-per-bar != 4`／`js/phrases.js` 4/4 専用が正しく反映された。一方、56行目に追加された 2(b′) の `subdiv.py` 系統判定（「偶然の分を引いて比べ、大きい方」）は、僅差のとき 2 系の曲でも 3 系に逆転する問題がある（指摘 2）。 |
| 6 | 軽微 | 細かな誤記と `SONGS` 出力項目の抜け | **直った** | 36行目の重複文が消え、和音・ベースが同じクロマ処理で 1 系統と数える点と `grid.confidence.downbeat_conflicting_cues` の真偽値表現が整った。66行目の `SONGS` 項目にも `id`・`name`・`level: 'song'`・`song: true` が補われた。 |

### 3(d) の判断（「その側の `good` 以上・`loose` 以下」）の当否

結論から言うと、**この条件（とくに「`loose` 以下」）を譜面の合格条件にするのは不適切（不成立になる譜面が多すぎる）**。

`js/phrases.js` 262〜267行目の許容幅は、ゴーストと強い打の間隔 $d$（`= g`）に対し：
- `exact = min(35, 0.32 * d)`
- `good = max(exact, min(90, 0.5 * d))`
- `loose = max(good, 55, min(120, 0.32 * d))`

一方、`js/judge.js` 140〜150行目の `pickResponse` の境目は $b = d \times \frac{1.35}{2.35} \approx 0.5745\,d$ である。両者をすべての $d > 0$ で比べると：

1. **下限（`b >= good`）は任意の $d > 0$ で常に自動成立する**：$d \le 180$ では $\text{good} = 0.5\,d < 0.5745\,d$、$d > 180$ では $\text{good} = 90 < 103.40 < 0.5745\,d$。
2. **上限（`b <= loose`）は $d \le 95.74\text{ ms}$ のときしか成り立たない**：
   - $d \le 110$ では $\text{loose} = 55\text{ ms}$ なので $0.5745\,d \le 55 \iff d \le 95.74\text{ ms}$。
   - $110 < d \le 180$ では $\text{loose} = \text{good} = 0.5\,d < 0.5745\,d$（**常に不成立**）。
   - $180 < d \le 375$ では $\text{loose} = \max(90, 0.32\,d) \le 120$ に対し $b > 103.4\text{ ms}$ かつ $0.5745\,d > 0.32\,d$（**常に不成立**）。
   - $d > 375$ では $\text{loose} = 120 < 215.4 < b$（**常に不成立**）。

つまり「`good` 以上・`loose` 以下」は、**ゴーストと強い打の間隔が $60 \le d \le 95.74\text{ ms}$ に入る場合だけ合格**という意味になり、
- 16 分のゴーストなら **BPM 156.7 以上**しか置けず（120 BPM の $d = 125\text{ ms}$ は `loose = 62.5 < 71.8 = b` で不合格）、
- 8 分 3 連のゴーストは **BPM 208.9 以上**、8 分のゴーストは **BPM 313.3 以上**でないと不合格になる。
- 実際、3′ で「3 の (d) を使う」とされている現行の `js/scenes.js` の場面ステージ（`sc-super-2` 112 BPM の `g16 | A8` は $d = 133.9\text{ ms}$ で `loose 66.96 < 76.94`、`sc-gyudon-1` 84 BPM の `g12 | A4` は $d = 238.1\text{ ms}$ で `loose 90 < 136.8`、`sc-cafe-2` 124 BPM の `A8 g8` は $d = 241.9\text{ ms}$ で `loose 90 < 139.0`）はいずれも不合格になる。

「`loose` より広いと EXTRA の判定で強い打の音が返る」現象自体は正しいが、それは譜面の配置ミスではなく、`pickResponse`（`js/judge.js` 141行目）が `loose` と無関係に固定 `window = 120` で音を拾い、`GHOST_PICK = 1.35` を掛ける仕様から生じる（そもそも隣と 375 ms 未満の単打でも `loose < window = 120` の範囲では EXTRA で強い音が返る）。`SHINING STAR`（158 BPM・$d = 94.94\text{ ms}$）でたまたま `54.54 <= 55.00` に収まった特殊値を、全 BPM 共通の譜面合格条件にしてはいけない。

---

## 2. ツール検証の反映・誇張の有無・`warnings` の扱い（観点 2・3）

- **誇張の有無と検証結果の反映（観点 2）**：「道具の弱い所」（108〜117行目）は `VERIFY-tool.md`・`VERIFY-dtx.md` の制約（小節頭比 3.716 でも 1 拍ずれうる点、8 分表裏の取り違え、自己参照型の限界、16 分固定、`--chart` も 16 分固定、`4/4` 固定、外れ値除外による局所ずれの隠蔽、`bands_disagree` が正しい帯域を決めない点、50% 到達と 1 hop 刻み、閾値の根拠が合成音と DTX 2 曲である点、既存スクリプトのハードコードと `127.0.0.1:8765` 依存）を過不足なく書けており、**文書のトーンがツールの力を言い過ぎている箇所は見当たらない**。
- ただし個別箇所では、**2(b′) の `subdiv.py` 系統判定の扱い**（指摘 2）、**`plotbeats.py` が 2000 Hz 以上のみ描画する点**（指摘 3・5）、**`render_bgm.cjs` が `cafe` を出さない点**（指摘 5）にツール実体とのズレがある。
- **`warnings` の扱い（観点 3）**：全 15 種のコードが表に整理され、止まる条件（`no_grid`・`tempo_variation`・非 4/4 の `meter_suspected`・`snare_requires_four`）と区間調整・確認して進む条件が概ね判断できる形になった。自作ボッサ（`--grid 120 0`）での 5 警告の再現例も実測（`short_interval`・`beat_phase_ambiguous`・`bands_disagree`・`td_unstable`・`snare_template_uncertain`）と一致している。ただ `td_unstable` と `bands_disagree` は、同じ自作ボッサの 16 秒区間（`--from 4 --to 20`）で実際に読み当てようとすると表現の曖昧さに引っかかるため、微調整が必要（指摘 3）。

---

## 3. 指摘一覧（どこで何が問題か／どう直すか）

### 1. [必須] 3(d) の「その側の `loose` 以下」条件が通常のテンポ・場面譜面をすべて不合格にする

- **どこで何が問題か**：`design/PIPELINE.md` 67・74行目、`js/phrases.js` 262〜267行目、`js/judge.js` 140〜154行目、`js/scenes.js` 24〜104行目
  - 上記「3(d) の判断の当否」で示したとおり、`good <= 0.5745 d <= loose` は $d \le 95.74\text{ ms}$ でしか成り立たず、156.7 BPM 未満の 16 分ゴースト・208.9 BPM 未満の 3 連ゴースト・8 分ゴーストの隣では必ず不成立になる。3′ も 3(d) を参照しているため、場面 BGM の既存ステージすら通らない。
- **どう直すか**：
  - 3(d) の合格条件から「`loose` 以下」を外し、譜面側で守る条件を **(1) 隣り合う本体の打の間隔を 60 ms 以上にする**、**(2) `d * 1.35 / 2.35` がその側の `good` 以上（許容内の打でゴースト音が返らない。現行の `side()` 式では $d > 0$ で常に満たす）** にする。
  - そのうえで注記として、**「$d > 95.74\text{ ms}$ では $0.574\,d > \text{loose}$ となるため、`loose` より外（EXTRA）かつ $0.574\,d$ 未満の位置を叩くと `pickResponse`（`window = 120`）の仕様上強い打の音が返る（`SHINING STAR` 158 BPM の 16 分 $d = 94.94\text{ ms}$ では `54.54 <= 55.00` でたまたま内側に入る）」** ことを切り分けて書く（EXTRA 側の仕様を直すなら手順ではなく `js/judge.js` 側の改修課題とする）。

---

### 2. [必須] 2(b′) の系統判定（「偶然を引いて大きい方」）が、打数が少ない・2・4 拍主体の曲で誤判定する

- **どこで何が問題か**：`design/PIPELINE.md` 56・111〜112行目、`tools/beatgrid/VERIFY-dtx.md` 75・82行目、`tools/beatgrid/analyze.py` 166〜169行目、`tools/beatgrid/subdiv.py` 68〜83・170〜173行目
  - `PIPELINE.md` 56行目（2(b′)）は「`subdiv.py` で『16分まで』と『12（8分3連）まで』のカバー率から偶然の分を引いて比べ、**大きい方をその曲のスネアの系統とする**」としている。
  - ところが `VERIFY-dtx.md` 75行目のシャイニングスター（2 系の 16 分の曲）の実測では、`16分まで` が `48% / 21%`（**偶然との差 +27 ポイント**）、`12（8分3連）まで` が `45% / 15%`（**偶然との差 +30 ポイント**）であり、**2 系の基準曲そのもので `12（8分3連）まで` のほうが大きくなる**。これは両系統が `1, 2, 4` 等分（4 分拍・2・4 拍）を共有する一方、`12まで` の偶然率が 6 ポイント低い（15% 対 21%）ためで、`N=4`（2・4 拍）中心で 8 分・16 分や 3 連の打数が少ない区間では、非スネア音の混入（`VERIFY-dtx.md` 82行目）だけで簡単に逆転する。
  - そのため `analyze.py` 168〜169行目の `ternary_supported` 自体も、単なる大小ではなく **10 ポイント以上の差（`excess['ternary'] - excess['binary'] >= 0.10`）** と `covered >= 0.35`・`excess >= 0.20` を要求している。
- **どう直すか**：
  - 2(b′) を「偶然の分を引いた差だけで即決せず、**10 ポイント以上の明確な差があり、`by_coarsest_N` の内訳（`8・16` 中心か `3・6・12` 中心か）とも合う方**を系統とする。シャイニングスターのように 2・4 拍（`N=4`）中心で僅差（例：+27 対 +30）のときは、非スネア音の混入で逆転しうるため `subdiv.py` の数字だけで決めず人の耳と波形で決める」へ直す。
  - 「道具の弱い所」（111〜112行目）にも、`subdiv.py` は 4/4 の小節内 8 分 8 位置の胴スコアから型を作るため 16 分裏・3 連主体で精度が落ちる点と、2・4 拍主体で打数が少ない区間では `12まで` の偶然率が低いぶん僅差で逆転しうる点を追記する。

---

### 3. [推奨] `td_unstable`・短い区間・`bands_disagree` の判定対象（どの数値・どちらの帯域か）が曖昧

- **どこで何が問題か**：`design/PIPELINE.md` 37・56・103〜104行目、`tools/beatgrid/analyze.py` 416〜427・614〜630行目、`tools/beatgrid/plotbeats.py` 6行目
  - **`td_unstable`（103行目）**：`segments` には `raw_median_ms`・`strong_median_ms`・`kept_median_ms` の 3 つの中央値があり、高域と中域の 2 帯域がある。`PIPELINE.md` は「4 区間の `segments` の中央値を並べる。一つの区間だけ 10 ms 以上ずれていれば局所のずれ」と書くが、どれを並べるかが書かれていない。実際、`a-code-cafe-bossa.mp3`（`--grid 120 0 --from 4 --to 20`）で実行すると、高域の `raw_median_ms` は `[12.1, 0.2, 11.7, 10.3]`（**差 11.9 ms > 10 ms**。2 番目の区間が `strong=1, kept=0` のため）、`kept_median_ms` は `[12.4, null, 11.7, 10.7]`（`null` あり・差 1.7 ms）、中域はベースに引かれて `[9.2, 46.9, -38.4, -31.0]`（差 85.3 ms）になる。`analyze.py` 622〜628行目自体も、`raw_median_ms`（`measured >= 2`）で **18 ms 以上**、かつ `fit_residual_sd_ms >= 16` や `abs(end_to_end_ms) >= 18` を**両帯域のどちらかで**満たせば `td_unstable` を出す仕様なので、103行目をそのまま読むと正しい短区間でも止まりやすい。
  - **短い区間（37行目）**：3 つの指標（`end_to_end_ms`、`kept_median_ms` 最大差、`residuals.bar_median_sd_ms`）を挙げた後の実測例が `（同じ BGM の 16 秒区間で順に −0.63 ms、1.7 ms）` と 2 つしか無く 3 つ目（`5.0 ms`）が抜けている。また上記のように `kept_median_ms` に `null` が出たとき `null` を除いて（`kept >= 2` の区間等で）最大差を取るのかが未記載。
  - **`bands_disagree` と 2(b)（56・104行目）**：104行目の `（片方が基準を満たせばよい）` は「ハットに引かれた高域が偶然数値だけ綺麗に揃う」場合と紛らわしい（`114行目`の趣旨どおり「スネアを捉えていると確認できた側の帯域が基準を満たせばよい」とすべき）。また `2(b)` と `37行目` が `residuals` と書いているが、中域で判定する場合は stdout に出ない `analysis.json` の **`residuals_mid`** を読む必要がある。さらに `plotbeats.py` 6行目は 2000 Hz 以上の高域しか描かないので、中域の波形を見比べるには中域用の描き直しが要る。
- **どう直すか**：
  - 103行目（`td_unstable`）を、**スネアを捉えている側の帯域**の `before_rejection`・`after_rejection`（傾きと `fit_residual_sd_ms`）と `segments`（`kept_median_ms` の非 `null` 区間、および `raw_median_ms` の 18 ms 以上の局所シフト有無）を見る形に具体化し、和音・ベースに引かれた他帯域側の `td_unstable` や数打の MAD 除外だけなら進める旨を明記する。
  - 37行目に `bar_median_sd_ms` の実測値（`5.0 ms`）と `kept_median_ms` の `null` 区間を飛ばす扱い、37・56行目に中域側で判定するなら `residuals_mid`（JSON のみ）を読む旨を補う。104行目の括弧書きを「スネア側と確認した帯域が基準を満たせばよい」に改め、`plotbeats.py` が高域（2000 Hz 以上）のみ描画する点も 117行目または 104行目に添える。

---

### 4. [推奨] 実曲制作時に引っかかる実装・手順上の落とし穴（1.5 の助走長、3(a) の整数 BPM、3(b) の `#` 条件・`--chart` 範囲）

- **どこで何が問題か**：`design/PIPELINE.md` 47・65・67行目、`js/game.js` 378〜384行目、`js/phrases.js` 224行目、`tools/beatgrid/analyze.py` 438〜470行目
  1. **1.5 の `GET READY` カウント分の助走長がチェックから抜けている（`js/game.js` 378〜384行目）**：`scheduleSong` は `play = t0 + (start - from)`、`go = play + units[0].ms / 1000`、`ci2 = go - 4 * beat` と計算する。`PIPELINE.md` 47行目は `from >= 0` と終了側しか確認していないが、最初の打 `units[0]` の前に 1 小節（4 拍）以上の余裕（`leadInBars + startBar + (units[0].ms / 1000) / (4 * beatSec) >= 1`）が無いと、`ci2 < t0` になって `GET READY` の 4 拍カウントが欠け、開始直後にいきなり打つ譜面になる。
  2. **3(a) の `bpm（整数）` と `1 ms 以内` の両立不能（`js/phrases.js` 224行目）**：`PIPELINE.md` 67行目は「譜面の `bpm`（整数）と曲の BPM の差による累積も含めて計算で確かめる」としたうえで `1 ms 以内` を要求する。しかし 16 小節（120 BPM で 32 秒）だと、整数への丸めで **0.01 BPM ずれただけで累積 2.67 ms** になり 1 ms を超える（120.3 BPM の曲なら 120 との差で 80 ms ずれる）。`compile()` 自体は小数の `stage.bpm` でもそのまま動く（`60000 / (stage.bpm * PPQ)`）。
  3. **3(b) の「原曲の `#` の打の再現率 100%」と `--chart` 実行時の区間**：`a-code-cafe-bossa.mp3`（`--grid 120 0`）のように `snare_template_uncertain` が出る音源では、1・3 拍のキック等が `snare_attacks` で `strength >= 0.7`（`#`、`1.03` や `1.09`）として出力される。2(a) で除外した偽陽性の `#` まで 3(b) で再現率 100% を求めると破綻する。また、Stage 3 の `analyze.py --chart` コマンド（65行目）は `--from`/`--to` を伴わないと曲全体からテンプレートを作り、`startBar: -1` の弱起を含めた区間に絞らないと `out_of_range_n` が増える。
- **どう直すか**：
  - 47行目（1.5）に「最初の打の前に `GET READY` の 4 拍が入ること（`leadInBars + startBar + 最初の打の小節内位置 >= 1`）」を追加する。
  - 67行目（3(a)）で、整数の `bpm` で 1 ms を超える曲（曲の BPM が整数から約 0.004 BPM 以上離れる曲）は `bpm` に小数を持たせる（または `phrases.js` で `beatSec` から打点を決める実装変更を伴う）旨を明記する。
  - 67行目（3(b)）を「2 段目で確認した原曲のスネア（`snare_template_uncertain` の誤拾いを除いた `#`）の再現率 100%」に改め、65行目の `--chart` 例にも `[--from --to]`（`startBar` を含めた対象区間）を添える。

---

### 5. [軽微] ツール説明の細かな事実違いと導線の整理

- **どこで何が問題か**：`design/PIPELINE.md` 34・73・102・117行目、`tools/beatgrid/adversarial/render_bgm.cjs` 24〜27行目、`tools/beatgrid/analyze.py` 749〜756行目、`design/audio-check/render-levels.js` 7・26・29行目
  - **73行目（1′）**：`tools/beatgrid/adversarial/render_bgm.cjs` を「場面の BGM 4 曲を書き出す」と書いているが、実際に書き出すのは `bossa`・`bossa-no-rim`（`js/bgm.js`）と `super`・`club`・`gyudon`（`js/scenebgm.js`）で、**4 場面のうち `cafe`（124 BPM）は含まれていない**。
  - **117行目（道具の弱い所）**：ローカルサーバー（`127.0.0.1:8765`）を前提にしているのは `decode-cmp.js`・`compdelay.js` だけでなく `design/audio-check/render-levels.js`（7行目 `http://127.0.0.1:8765/bgm.html`）も同じ。また `render-levels.js` 26行目の段階比較（`lv.wav`）は `ghost 0.3` 固定で、`SONGS[0]` の `ghostVel: 0.42` は `chart.wav` 側にのみ反映される。
  - **34行目（1 の道具）と 102行目（`warnings`）**：1 段目の道具に載せた `subdiv.py` は `--grid BPM 小節頭` が必須で 4/4 用・小節頭確定後向きなので、1 段目では主に `analyze.py` の `grid.confidence.subdivision` を使い、2 段目の `2(b′)` で `subdiv.py` を使う位置づけを揃えると迷わない。また 102行目で `--grid` を与えて再実行したときは `downbeat_uncertain` は出力されず（`analyze.py` 749行目）、`beat_phase_ambiguous` だけが出続ける点、36行目のクリック聴き比べで 1 拍ずれを確かめるときは `downbeat_candidates_s` の候補時刻（`小節頭 + 1〜3 拍`）も `--grid` に渡す点を補うと親切である。
- **どう直すか**：
  - 73行目を「`render_bgm.cjs` は `super`・`club`・`gyudon` と `bgm.js` のボッサを書き出す（`cafe` は別途追加が必要）」に直す。
  - 117行目の `127.0.0.1:8765` 依存一覧に `render-levels.js` を加え、34・36・102行目の `subdiv.py`／`--grid` 再実行時の挙動を 1 行ずつ補う。

---

**この手順で進めてよいか：直してから**
