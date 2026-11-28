# 依頼：段階1の見た目・演出の仕上げのレビュー

ブランチ `ui-track` の最新（f374ff5「ステージの進捗表示と曲の導入・結果演出を仕上げる」）を、main に入れる前にレビューしてほしい。コードは直さず、指摘だけを書くこと。

## 読むもの
- 依頼：`design/ui/REQUEST-ui-polish.md`
- 比べた案と採用理由・画面の写し：`design/ui/UI-TRACK.md` の「段階1の仕上げ」、`design/ui/polish/*.webp`、`design/ui/shots/polish/`
- 実装：`style.css`、`index.html`、`js/fx.js`、`assets/shining-star-sleeve.webp`
- 前回のレビュー：`design/ui/REVIEW-ui.md`

## やること・観点
- 画像と画面の写しを開いて見る。できれば `python3 -m http.server` で配信し、Playwright（`/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright`）でスマホの画面サイズにして実際に叩く。
- 段階1（シンプルな音楽シミュレーター）として、楽しい・気持ちいいか。進み具合が一目で分かるか。曲モードの導入から演奏への入りが気持ちいいか。合格点（70／80／85）が正しく見えるか。
- タップの反応を遅らせていないか。パッドの大きさ・叩きやすさを落としていないか。320px 幅・高さの低い端末・reduced-motion。
- 曲のジャケット画像（ゲーム側で描いたレコードの絵）が、魔王魂の公式の絵と誤解されるような見せ方になっていないか。クレジット「音楽：魔王魂」が見える位置にあるか。
- 曲の音源ファイルは開かない・解析しない（魔王魂の規約）。

## 作るもの：`design/ui/REVIEW-ui-2.md`
指摘ごとに、重要度（必須／推奨／軽微）、どこで何が問題か、どう直すか。最後に、main に入れてよいか（はい／直してから）を1行で。終わったらパスだけを返すこと。
