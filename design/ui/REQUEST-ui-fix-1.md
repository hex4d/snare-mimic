# 依頼：UI・演出トラック 修正1回目

AGY の UI レビュー（`design/ui/REVIEW-ui.md`）の判定は「直してから」だった。あわせて、main 側でコアが進んだので取り込んでほしい。推論は high のまま、画像生成は必要なら惜しまず使ってよい。

## 1. main を取り込む
`git merge main` で ui-track に取り込む（rebase はしない）。main で増えたもの：
- 難易度4段階＋曲モードのタブ（`#levels` の `.level-tab`、`data-level` は beginner／intermediate／advanced／extreme／song）と、各難易度6ステージ（`.stage-pills` は6列）。`js/game.js` が DOM を作る。仮のスタイルは `style.css` 末尾にある。
- 曲モードのパネル（`#songPanel`：`.song-title`・`.song-state`・`.song-actions`（`.song-load`・`.song-get`）・`.song-help`・`.song-err`）。曲は魔王魂「シャイニングスター」。クレジット「音楽：魔王魂」は必ず見える位置に残す。
- `fx.tap` に、叩いた瞬間の目安の判定 `verdict`（'exact'｜'off'｜'extra'｜'grace'）と `deltaMs`（+ は遅い）を渡すようにした（`js/fx.js` 冒頭のコメント）。これで、レビュー指摘4（HOOKS-NEEDED）は満たせる。
- 見出しの見切れは main 側でも少し直した（`.h-small` の行高、低い画面の `.heading` 60px、カウント数字 38px）。衝突したら、見切れないほうを採る。
- `js/fx.js` は、main 側はコメントの追記だけ。ui-track の実装を正にして、冒頭コメントだけ main のものに合わせる。

## 2. REVIEW-ui.md の指摘を直す
必須の1〜3は必ず直す。推奨と軽微もできる範囲で直す。とくに：
- 通常・ゴースト・装飾音の打撃が、朱色の打面の上でもはっきり見えて気持ちいいこと。アクセントとの強弱の差は保つ。
- お手本中に、拍（とくに小節頭）とお手本の打撃に合わせて、パッドが脈動すること。
- `verdict` を使って、叩いた瞬間の手応えを返す（EXACT／OFF／EXTRA の見分けが、レーンを見なくても指の周りで分かる）。判定色は既存の EXACT #3DDC84・OFF #FFB020・EXTRA #38BDF8 に合わせる。
- 難易度タブ・ステージ選択・曲パネルの見た目を、トンマナに合わせて仕上げる。スマホで選びやすいこと（タップ領域 44px 以上）。320px 幅でも崩れないこと。

## 3. 確かめる
これまでどおり Playwright で 390×844・390×664・320×568 と reduced-motion を確かめ、画面の写しを `design/ui/shots/` に置く。曲モードは、同梱の音源（`assets/songs/`）で START まで確かめる（音そのものは聞けなくてよい）。

## 決まり
コアの js（game.js・judge.js・phrases.js・audio.js・lane.js）は変えない。足りない情報は `design/ui/HOOKS-NEEDED.md` に書く。頼まれていない仕組みや操作は `design/ui/IDEAS.md` に書くだけにする。終わったら ui-track にコミットし（push しない）、直した点の一覧を返すこと。
