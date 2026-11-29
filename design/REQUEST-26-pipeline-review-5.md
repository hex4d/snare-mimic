# 依頼：譜面づくりの手順（`design/PIPELINE.md`）の5回目のレビュー

前回（`design/REVIEW-pipeline-4.md`）の判定は「直してから」だった。その指摘をすべて反映した（3(d) は「`good` 以上」だけにし、`loose` の外で強い打の音が返る件は判定の仕様として切り分けた。2(b′) は 10 ポイント以上の差と内訳で決め、僅差は耳で決める。ほか警告の表、短い区間、1.5 の助走、3(a)(b)、道具の説明）。これまでに、解析ツール `tools/beatgrid/analyze.py` の直しと敵対的検証（`tools/beatgrid/VERIFY-tool.md`）、DTX 譜面を物差しにした検証と拍単位の当てはまり（`tools/beatgrid/VERIFY-dtx.md`、`tools/beatgrid/subdiv.py`）が入り、`PIPELINE.md` の 1 段目 (c)・道具の欄・「道具の弱い所」を書き直した。コードは直さない。

## 見るもの
- `design/PIPELINE.md`、`design/REVIEW-pipeline-4.md`（前回の指摘）
- `tools/beatgrid/README.md`・`VERIFY-tool.md`・`VERIFY-dtx.md`・`analyze.py`・`subdiv.py`
- **曲の音源ファイル（`assets/songs/` の mp3 など）、`~/Workspace/snare-mimic-audio/`、DTX の譜面・音源は開かない・解析しない。** ツールを試すなら `design/bgm/a-code-cafe-bossa.mp3`（自作の BGM、答えは 120 BPM・小節頭 0 秒）を使う。

## 観点
1. 前回までの必須・推奨の指摘が直っているか（一つずつ、直った／残る）。
2. ツールの直しと検証の結果（小節頭・8 分の表裏・3 連・外れ値の除外・帯域の食い違い）が、各段の合格条件と道具の欄に正しく反映されているか。文書がツールの力を言い過ぎていないか。
3. 新しく出る警告（`warnings`）の扱いが、制作の手順として判断できる形になっているか。
4. ほかに、この手順で譜面を作ると困る所。

## 作るもの：`design/REVIEW-pipeline-5.md`
指摘（必須／推奨／軽微、どこで何が問題か、どう直すか）と、**この手順で進めてよいか（はい／直してから）**。

終わったら `design/REVIEW-pipeline-5.md` のパスだけを返すこと。
