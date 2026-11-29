# beatgrid｜スネア真似ゲームの音楽解析ツール

信号処理で BPM・拍と小節の格子・スネア候補を測り、ゲームの譜面と突き合わせる。制作手順は [PIPELINE.md](../../design/PIPELINE.md)。

```sh
uv run tools/beatgrid/analyze.py 音源.mp3 --bpm 158 [--span 4] [--from 秒 --to 秒] \
  [--beats-per-bar 4] [--chart song-shining-star --version SHORT] [--click 確認用.wav] [--out 出力フォルダ]
uv run tools/beatgrid/analyze.py 音源.mp3 --grid BPM BAR0 [--from 秒 --to 秒] \
  [--beats-per-bar 4] [--chart song-shining-star --version SHORT] [--click 確認用.wav] [--out 出力フォルダ]
```

- `--bpm` は探索の中心。全区間と前半・後半をそれぞれ同じ `± --span` の範囲で探す。倍・半テンポの候補は別に評価する。
- `--grid BPM BAR0` は 1 拍の BPM と 0 小節目の頭の秒。指定時は格子探索、小節頭の推定、倍・半テンポの探索を飛ばす。両方指定した場合も `--grid` を使う。固定した格子に対する時間領域・拍の表裏・分割の診断は出る。
- `--from`／`--to` は解析する秒の範囲。スネア候補とテンプレートは範囲内に全体が入る小節だけを使い、音源上の小節番号を保つ。時間領域の拍と譜面の打は範囲内なら部分小節も対象。
- `--beats-per-bar` は小節あたりの拍数。小節頭の候補と確認用クリックに反映する。スネア候補と時間領域の 2・4 拍の検証は4拍子用。途中で拍子が変わる場合は区間を分ける。
- `--chart` と `--version` は `js/phrases.js` の `SONGS` の id と版。Node.js が必要。譜面の開始位置はその版の `chorusBar`、`startBar` と曲データの格子で決まる。
- `--click` は解析範囲に関わらず、採用格子の拍クリックを音源全体に重ねた WAV。小節頭を高い音で鳴らす。格子を得られたときに書き出す。音源の権利を確認して扱う。

## 出力（既定は `beatgrid-out/`）

| 項目 | 中身 |
|---|---|
| `analysis.json` の `range_s`、`grid` | 解析区間、採用BPM・拍周期・小節頭・拍数。 `grid.given` は指定格子の有無。 `grid.fitted` は探索結果で、指定時や探索不能時は `null` |
| `grid.confidence` | 探索時の前半・後半 BPM と位相差、二つの BPM が半区間で作る端点差、得点の鋭さ、倍・半テンポ比較、小節頭候補と比・手掛かり別得点。指定格子で省略した推定の項目は `null` |
| `grid.confidence.beat_phase`、`pulse`、`section_activity` | 半拍ずれた2候補のフラックス、拍内6位置の得点と小節周期の診断、4区間の強い立ち上がりの密度 |
| `grid.confidence.subdivision` | 16分の枠を使わずに選んだフラックスピークを `subdiv.py` の `fit_divisions` で集計した結果。ピーク数、格子の和集合のカバー率と偶然のカバー率、最も粗い N の内訳、10 ms での2系・3系の偶然との差（`coarse_excess_10ms`）。4拍子の格子と8個以上のピークがあるときに出る |
| `grid.confidence.independent_td` | 高域 2–6 kHz・中域 180–1000 Hz の `raw`（検出全部）、`before_rejection`（強さで選別後）、`after_rejection`（外れ値除外後）の回帰・打数・測定スパンと端点差。4区間の選別前後の残差・採用数、同じ拍での帯域差。3打未満の回帰は `null`。従来の `independent_td_bpm`／`independent_td_phase_ms` は高域の除外後 |
| `snare_template`、`snare_attacks`・`snare_attacks.csv` | テンプレートの小節範囲・強さの基準と型同士の類似度。候補の小節・16分位置・時刻・強さ・型の割合（`likelihood`）、両帯域の打点・残差・食い違い。 `attack_s`／`resid_ms` は高域、`attack_mid_s`／`resid_mid_ms` は中域 |
| `residuals`、`residuals_mid` | 強さ0.7以上の候補の残差分布、高域と中域。絶対的な ±15 ms 以内率、傾き、実測範囲での端点差、小節中央値の SD を含む |
| `chart` | 区間内の譜面本体各打について、16分格子からの差、近くのスネア候補の有無、両帯域で拾った立ち上がり。 `orig_snare`／`on_original_snare` は候補あり、`added` は候補なしを表す。集計の `n` は対象打、`measured_n` は高域で立ち上がりを拾った数。 `out_of_range_n` は区間外の打数 |
| `warnings` | 標準出力に「要確認」としても出る診断コードと理由。探索で格子を得られなかったときは BPM などが `null` で、候補一覧は空 |

## 得点と警告の読み方

- 格子探索は HPSS の 1.5〜5 kHz と150〜300 Hz の立ち上がりを等間隔の8分格子に当てる。 `tempo_variation` は半区間の位相差20 ms以上、または半区間の BPM 差が作る端点差18 ms以上。 `low_onset_activity`／`low_grid_support` は無音、打楽器の少ない区間、一定格子に乗る打が少ない区間の手掛かり。 `tempo_alias` は倍・半分でも立ち上がりを説明できる場合。
- `beat_phase_ambiguous` は8分の表裏を比較し、広帯域の弱い側が強い側の60%以上、または広帯域・低域40〜125 Hzのどちらかで、採用しなかった側の得点が採用側の1.25倍を超える場合。拍頭の候補は1拍周期で併記する。
- `triplet_or_swing` は、拍の1/3・2/3の立ち上がりが強い場合、または粗い格子への当てはまりで3系が優勢な場合。後者は±10 msで「12（8分3連）まで」が35%以上を覆い、偶然を20ポイント以上上回り、偶然を引いた値で「16分まで」を10ポイント以上上回るとき。 `meter_suspected` は広帯域・低域の8分列で別のアクセント周期が繰り返す場合。16分固定の候補から漏れた3連、ハネ、32分を別に確かめる。
- 小節頭の比は和音とベースのクロマ変化の1位／2位。1.3未満、和音・ベース・強い低域アクセントの不一致、拍の表裏や周期の警告、小節不足は `downbeat_uncertain`。比が高い場合も、曲構造と確認用クリックで小節頭の候補を確かめる。
- 時間領域は前後方向の帯域通過とヒルベルト包絡の50%点を使い、指定格子の2・4拍の周囲を探す。上位約60%を選び、回帰残差の MAD で外れ値を除く。 `td_unstable` では区間ごとの選別前後の値を、`bands_disagree` では帯域ごとの打点を比較する。 `short_interval`（45秒未満）では BPM 差や ms/分と実測端点差を併読する。
- スネアは2・4拍、キックは1・3拍、ハットは8分裏を材料にしたスペクトル型の非負最小二乗。「型の割合」は楽器の識別確率ではない。 `snare_template_uncertain` のほか、小節頭の誤りやタムとの混同に注意。強さ0.45未満は候補に出ない。譜面の立ち上がりは音の種類を問わず拾うため、時刻が近くてもスネアが存在する証拠にはならない。

合成音での測定値と警告の限界は [VERIFY-tool.md](VERIFY-tool.md)。既存の個別スクリプトは `verify_td.py`（時間領域）、`gridfit.py`（探索）、`plotbeats.py`（波形）、`vocal_onsets.py`（歌の立ち上がり）、`decode-cmp.js`・`compdelay.js`（デコードとコンプレッサーの遅れ）。

## 拍単位の当てはまり（`subdiv.py`）

```sh
uv run tools/beatgrid/subdiv.py 音源 --grid BPM 小節頭 [--from 秒 --to 秒] [--truth dtx.py の JSON] [--out 出力.json]
```

スネアの打を 16 分の枠を使わずに拾い、1 小節を N 等分した格子（2 系 1〜64、3 系 3〜48）のどれに乗るかを比べる。各打には許容（5・10・15 ms）の中でいちばん粗い N を割り当てる。カバー率は「でたらめな位置なら何 % 乗るか」と並べて読む（細かい格子は偶然でも乗る）。結果の読み方は `VERIFY-dtx.md` の「ビート単位の当てはまり」。

`analyze.py` の細分診断は同じ集計を打楽器成分の帯域フラックスピークに適用する。スネアらしい打に絞って確認するときは `subdiv.py` を使う。
