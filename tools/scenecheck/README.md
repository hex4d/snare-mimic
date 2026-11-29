# scenecheck：場面のステージと BGM の確かめ（design/PIPELINE.md の 1′・3′）

```sh
NODE_PATH=<playwright のある node_modules> node tools/scenecheck/render.cjs 出力フォルダ [ステージid ...]
uv run --with numpy --with scipy --with soundfile python tools/scenecheck/check.py 出力フォルダ
```

`render.cjs` は、ゲームと同じ経路・同じ時刻の関係でオフラインに書き出す（Chromium の OfflineAudioContext）。

- `loop-<場面>.wav`：BGM を 16 小節（`gridfit.py` で BPM を測る）
- `<id>.bgm.wav`・`<id>.snare.wav`：BGM だけ／お手本の打音だけ。プレイの区間の位置（BGM の頭から 2＋小節数 小節目）
- `codegrid.json`：1′ のコードの確かめ。BGM が音を置いた時刻（`start` の時刻）を全部記録し、1 拍の 12 等分の格子からの差を数える。弦ずらし（ギター 7 ms、鍵盤 12 ms 刻み）は差として出る
- 標準出力の `fileLoop`：音声ファイルのループ（`js/scenebgm.js` の `fileLoop`）が、10 小節回して格子とサンプル単位で合うか

`check.py` は 3′ の数値の条件を表にする：打数、3(d)（最短間隔 60 ms、ゴーストの返り音の境目）、3(e)（スマホ帯域で打音と同じ 60 ms の BGM との差。ゴーストは平均 0 dB 以上・最小 −5 dB 以上、ゴーストはアクセントより 6 dB 以上小さい）。

BGM そのものの大きさ（スマホの帯域で聞こえるか）は `check.py` では見ない。`loop-<場面>.wav` を測る。
