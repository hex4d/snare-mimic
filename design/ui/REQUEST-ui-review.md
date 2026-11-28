# 依頼：UI・演出トラックのレビュー

ブランチ `ui-track`（この作業フォルダ `~/Workspace/snare-mimic-ui`）で、見た目と演出を作った。main に入れる前にレビューしてほしい。コードは直さず、指摘だけを書くこと。

## 読むもの
- 狙いと進め方：`design/REQUEST-7-ui-track.md`
- 比較と採用理由：`design/ui/UI-TRACK.md`（各案の画像 `design/ui/*.webp`、画面の写し `design/ui/shots/`）
- 実装：`style.css`、`index.html`、`js/fx.js`、`assets/`
- 前回の実プレイで出た指摘：`~/Workspace/snare-mimic/playtest/ROUND1.md` の指摘1（お手本中・プレイ中の視覚フィードバックが乏しい）

## やること
- 画像と画面の写しを実際に開いて見る。できれば `python3 -m http.server` で配信し、Playwright（`/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright`、Chromium は `~/.cache/ms-playwright`、`--autoplay-policy=no-user-gesture-required`）でスマホの画面サイズにして、実際に叩いて見る（参考：同じフォルダの `play.js`、`window.__snare`）。

## 観点
- 「楽しい・気持ちいい・面白い」に効いているか（叩いた瞬間の手応え、アクセント／ふつう／ゴースト／装飾音の見せ分け、お手本中の脈動、クリアと最終ステージの見せ場、画面遷移）。無難に整っているだけになっていないか。
- 複数案から選ぶ進め方になっているか。採用理由は妥当か。
- タップの反応を遅らせていないか（pointerdown の処理の重さ、描画の負荷）。
- スマホ縦持ち・高さの低い端末・prefers-reduced-motion で崩れないか。
- 遊び（判定・譜面の読みやすさ）を邪魔していないか。

## 作るもの：`design/ui/REVIEW-ui.md`
指摘ごとに、重要度（必須／推奨／軽微）、どこで何が問題か、どう直すか。最後に、main に入れてよいか（はい／直してから）を1行で。終わったらパスだけを返すこと。
