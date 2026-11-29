# 譜面づくりの手順（`design/PIPELINE.md`）再レビュー（6回目）

`design/REQUEST-27-pipeline-review-6.md` の 4 観点に基づき、`design/PIPELINE.md`、`design/REVIEW-pipeline-5.md`、`tools/beatgrid/`（`README.md`・`VERIFY-tool.md`・`VERIFY-dtx.md`・`analyze.py`・`subdiv.py`・`plotbeats.py`・`gridfit.py`・`decode-cmp.js`・`verify_td.py`・`vocal_onsets.py`・`compdelay.js`・`adversarial/render_bgm.cjs`）、および関連実装・検査スクリプト（`js/phrases.js`・`js/judge.js`・`js/game.js`・`js/bgm.js`・`js/scenebgm.js`・`js/scenes.js`・`design/audio-check/render-levels.js`・`design/scenes/SCENES.md`）を確認した。また、許可された自作 BGM `design/bgm/a-code-cafe-bossa.mp3`（正解：120 BPM・小節頭 0 秒）に対して `analyze.py`（`--bpm 120`／`--grid 120 0`／`--grid 120 0 --from 4 --to 20`）と `subdiv.py`（`--grid 120 0`）を実行し、出力と手順の整合性を確かめた。

**この手順で進めてよいか：はい**

前回（`design/REVIEW-pipeline-5.md`）の必須 2 件・推奨 3 件・軽微 1 件の指摘はすべて解消された。ツールの修正と検証結果（`VERIFY-tool.md`・`VERIFY-dtx.md`）は手順・合格条件・警告表・「道具の弱い所」に誇張なく反映されており、新規警告 15 種の扱いも制作手順として判断できる形に整っている。残る点は実用上支障のない軽微な表記整理 3 件のみであり、この手順で進めて問題ない。

---

## 1. 前回までの指摘（`REVIEW-pipeline-5.md`）の解消状況

`REVIEW-pipeline-5.md` の全 6 件についての確認結果は以下のとおり。

| # | 重要度 | 前回の指摘 | 判定 | 確認結果 |
|---|---|---|---|---|
| 1 | 必須 | 1(a) の短区間表記（「2 段目のドリフトを重く見る」）が 37 行目・2(b) と矛盾 | **直った** | 36 行目 1(a) が `（区間が 45 秒より短いときは、BPM の差より位相の差と下の「短い区間」の基準で見る）` に改められ、37 行目・56 行目 2(b) と統一された。 |
| 2 | 必須 | `td_unstable` の `raw_median_ms` 条件（「18 ms 以上の区間があるか」）が `analyze.py` と食い違い | **直った** | 105 行目が `raw_median_ms（2 打以上ある区間の最大と最小の差が 18 ms 以上か。ツールの判定と同じ）` と「区間の差が 18 ms 未満で」に改められ、`analyze.py` 622〜623 行目（`measured >= 2` での `max - min >= 18`）と一致した。 |
| 3 | 推奨 | 1(c)・2(a)・2(b′) の「人の耳」判定と「人と AI の分担」の不整合 | **直った** | 8 行目に分担節への例外誘導が入り、88 行目（「人と AI の分担」）に「耳が要るかもしれない所：1(c) の半拍・1 拍の聴き比べ、2(a) の `snare_template_uncertain` のときの芯、2(b′) の僅差（10 ポイント未満）の系統」として、波形と別系統の数値で暫定決定し「未確認（要耳確認）」を残して試作の次段へ進んでよい条件と、配布前（`PLAN.md` の F）の人の確認必須が明記された。 |
| 4 | 推奨 | 3 段目 `--chart` の対象区間（`complete_bars` 仕様）と中域採用時の 3(b) 確認漏れ | **直った** | 65 行目に `startBar` の弱起時はその小節の頭より前から指定する旨と、2 段目と区間が変わるため 3(b) の `#` は 2 段目の表と突き合わせる旨が入った。67 行目 3(b) に中域採用時の `analysis.json` の `chart.hits[].attack_off_mid_ms` 参照（標準出力の要約は高域のみ）が補われた。 |
| 5 | 推奨 | 警告残存時の出口（旧 99 行目）と B・C（`1′`・`3′`）をいま回すときの前提整理 | **直った** | 101 行目にブレイク等で区間を外せず `--grid` 後に警告が残る場合の通過条件（格子を決めた区間で 1(b) を満たし、対象区間の打楽器のある拍でも残差が 1(b) の範囲なら進む）が加わった。73 行目に「いまの位置づけ」行が新設され、現状一通り終えられるのは A であり、B・C は道具・実装の前提（`render-levels.js` の場面対応、`render_bgm.cjs` への `cafe` 追加と WAV 変換、C のループ再生実装）を済ませてから使う（先行試作時は 3(e) を未測定として耳・実機へ回す）と整理された。 |
| 6 | 軽微 | 3(a) の装飾音説明（ラフ抜け）、`subdiv.py` 僅差逆転、`plotbeats.py` 出力先 | **直った** | 67 行目 3(a) が `フラム・ドラッグ・ラフの装飾音は本体の直前に詰めて置く決まり` となり（`js/phrases.js` 23・248〜255 行目と一致）、114 行目に 2・4 拍中心区間の僅差逆転と 1 段目 `grid.confidence.subdivision` の参照、119 行目に `plotbeats.py` の出力先ハードコードが補われた。 |

---

## 2. ツールの検証結果の反映・誇張の有無・`warnings` の扱い（観点 2・3）

### 観点 2：検証結果の反映と誇張の有無
`PIPELINE.md` の 1(b)・1(c)・2(a)・2(b)・2(b′)・3(a)・3(b)・34・54・110〜119 行目を `VERIFY-tool.md`・`VERIFY-dtx.md`・`analyze.py`・`subdiv.py` と照合し、**ツールの力を言い過ぎている箇所は見当たらない**ことを確認した。
- **小節頭・8 分の表裏**：和音 1 拍ずれの合成音で比 3.716 でも 1 拍ずれる例（`VERIFY-tool.md` 18・28 行目）、クロマ同一処理の 1 系統カウント、単独採用禁止、比 1.3 未満・`downbeat_uncertain`・`beat_phase_ambiguous`・`downbeat_conflicting_cues` の扱い、`--grid BPM 小節頭＋半拍 --click` での聴き比べ、確定格子を `--grid` で与え直して 1(b)・2・3 段目を計算する流れが正確に書かれている。
- **3 連・細分**：1 段目では `analyze.py` の `grid.confidence.subdivision` を見ること、格子確定後の 2 段目でスネアに絞った `subdiv.py` を使うこと、16 分固定一覧・`--chart` 16 分固定の限界（3 連・32 分は一覧に載らず `max_grid_off_ms` だけで落とさない）、2・4 拍中心の僅差逆転（シャイニングスター +27 対 +30 ポイント）と 10 ポイント差＋`by_coarsest_N` 内訳＋僅差時の耳・波形判定が揃っている。`a-code-cafe-bossa.mp3` での `subdiv.py --grid 120 0` 実測（16 分まで 66%／16% で +50 ポイント、12 まで 26%／11% で +15 ポイント、`by_coarsest_N` 10 ms で `8: 14, 1: 5, 2: 2, 4: 2, 64: 4`）とも整合した。
- **外れ値除外と帯域の食い違い**：`before_rejection`・`after_rejection`・`segments` の併用、局所ずれ隠蔽の数値例（+55 ms でも除外後 120.0021 BPM）、`bands_disagree` は正しい帯域を決めるものではない点、中域採用時の `residuals_mid` と `chart.hits[].attack_off_mid_ms` 参照が反映されている。
- **短区間実測値の再確認**：`a-code-cafe-bossa.mp3`（`--grid 120 0 --from 4 --to 20`）を実行し、`before_rejection` 119.9668 BPM・+16.62 ms/分、`after_rejection` 120.005 BPM・−2.52 ms/分・`end_to_end_ms` −0.63 ms、`kept_median_ms` `[12.4, null, 11.7, 10.7]`（最大差 1.7 ms）、`residuals.bar_median_sd_ms` 5.04 ms（文書記載 −0.63 ms、1.7 ms、5.0 ms）が一致することを確認した。

### 観点 3：`warnings`（15 種）の扱い
`analyze.py` 579〜636 行目が出力する全 15 種の警告（`no_grid`、`tempo_variation`、`meter_suspected`、`snare_requires_four`、`low_onset_activity`、`low_grid_support`、`td_low_coverage`、`short_interval`、`tempo_alias`、`downbeat_uncertain`、`beat_phase_ambiguous`、`td_unstable`、`bands_disagree`、`triplet_or_swing`、`snare_template_uncertain`）が 95〜108 行目の表に漏れなく網羅され、止まる／区間を分ける／確かめて進む条件が判断できる形になっている。

`a-code-cafe-bossa.mp3`（`--grid 120 0` 全区間）でも文書 93 行目と同じ 5 警告（`short_interval`・`beat_phase_ambiguous`・`bands_disagree`・`td_unstable`・`snare_template_uncertain`）が再現した。このときの `td_unstable` は高域の `kept = 15 < 0.8 * strong_n(19)` によるものであり、`after_rejection`（120.0002 BPM、+12.2 ms、−0.05 ms）・`raw_median_ms` 区間差（11.3 − 5.3 = 6.0 ms < 18 ms）・`kept_median_ms` 区間差（13.9 − 10.3 = 3.6 ms）から 105 行目の手順どおり「数打が外れ値で落ちただけ」と判断して進めることを確認した。

---

## 3. ほかに、この手順で譜面を作ると困る所・軽微な指摘（観点 4）

必須・推奨レベルの欠陥は解消済み。以下は実運用でより迷いを減らすための軽微な整理点である。

### 1. [軽微] 16 行目（音楽の種類による分かれ道）の C の段表記が 49・57・75 行目と少しずれている
- **どこで何が問題か**：`design/PIPELINE.md` 16・49・57・75 行目
  - 49 行目（`2. 原曲のスネア（A。C はスネアがあれば）`）・57 行目（`C でスネアがないとき（2′）`）・75 行目（`C でスネアの入った曲なら…`）は、C でもスネアがあれば 2 段目を通り、なければ 2′ に進む流れになっている。
  - しかし 16 行目の表では C の「通る段」が `… → 2′ → 3′` とだけ書かれている。
- **どう直すか**：
  - 16 行目の末尾を `→ 2（スネアがなければ 2′）→ 3′` にそろえる。

### 2. [軽微] 65 行目 `--chart` の `--from` 指定で、小節頭ぴったりからの余裕が分かると安全
- **どこで何が問題か**：`design/PIPELINE.md` 65 行目、`tools/beatgrid/analyze.py` 193・388 行目
  - 65 行目は「`startBar` の弱起がある場合は、その小節の頭より前から指定する」と書いている。
  - `analyze.py` 388 行目の `rise()` は解析開始 `t0` から約 23 ms（`i < 4`、172.27 fps）をゼロにし、193 行目の `td_attack()` も先頭約 50 ms 以内は立ち上がりを測れないため、小節頭ぎりぎりではなく十分な余裕を取って前から指定する必要がある。
- **どう直すか**：
  - 「その小節の頭より前から指定する」の括弧内等に「（少なくとも 0.1 秒以上、できれば 1 小節前から。先頭数十 ms は立ち上がりを測れない）」程度の目安を 1 句添える（0 小節目より前に弱起がない通常の曲では 1 小節前からでよい）。

### 3. [軽微] 56 行目 2(b) の「短い区間（45 秒未満）」で置き換わる範囲の明記
- **どこで何が問題か**：`design/PIPELINE.md` 37・56 行目
  - 37 行目（「短い区間」）には「BPM の差とドリフトの代わりに」と書かれているため読み取れるものの、56 行目 2(b) 末尾の「短い区間（45 秒未満）は 1 段目の「短い区間」の基準で見る。」だけを見ると、2(b) の一定のずれ（0〜+15 ms）やばらつき（10〜90% の幅 30 ms 以内）も置き換わるのか残るのかが一瞬迷いやすい。
- **どう直すか**：
  - 56 行目の文を「短い区間（45 秒未満）は、ドリフトの代わりに 1 段目の『短い区間』の基準で見る（一定のずれと 10〜90% の幅はそのまま見る）。」のように明確にするとより迷わない。

---

**この手順で進めてよいか：はい**
