# ストーリーモード コア実装レビュー（コミット `1669cba`）

`design/REQUEST-15-story-core-review.md` に基づき、コミット `1669cba`（`js/story.js`、`js/game.js`、`index.html`、`test/story.test.mjs`）と、`design/story/STORY.md`・演出側契約（`1ae6a3a:design/story/REQUEST-story-impl.md`）・`js/fx.js`・`tests/test_not_requested.py` を突合して確認した。

**このまま演出を載せてよいか：はい**

必須・推奨の修正事項はない。コアの進行・判定・保存・`fx` 契約はいずれも仕様と整合しており、演出トラック（`ui-track`）での素材・描画実装に進める状態にある。細かな確認点のみ軽微として挙げる。

---

## 観点別の確認結果

### 1. `STORY.md` との一致
- **導入画面（初回のみ → どちらのボタンでも `FIRST HIT`）**：一致。
  - `js/story.js` の `INTRO`（2行）が `STORY.md` 導入 A の全文と一致。
  - `js/game.js` の `leaveIntro()` に `#introGo`（「叩きに行く」）と `#introSkip`（「スキップ」）の両方が紐づき、`storyState.markIntro()` 後に `startWithSong(0)` → `audio.unlock()` → `startStage(0)`（`FIRST HIT`）へ進む。
- **2回目以降の起動・再開位置**：一致。
  - `startStage(i)` で `storyState.setResume(ph.id)`、`finish(r)` で `passed && !ph.song ? compiled[Math.min(r.i + 1, N)].id : ph.id` を保存しており、演奏中の中断なら同じステージ、クリア後なら次ステージ（`THE GAUNTLET` クリア後は `compiled[N]`＝`SHINING STAR`、曲終了後は曲のまま）が起動時の `sel` に選ばれる。
  - ID の照合は `String(p.id) === String(storyState.resume)` としており、数値 ID（`1`〜`7`）と文字列 ID（`'b1'`、`'song-shining-star'` など）の混在にも対応できている。
- **HOME の戻り先**：一致。
  - `goHome()` で `!run && res && res.passed && res.ph.final` のとき `sel = N`（`SONG`）へ切り替え、それ以外（演奏中の中断や通常ステージ・曲の結果画面）はそのとき遊んでいた `sel` に戻る。
- **台詞と会場の出し分け**：一致。
  - `VENUES`（4会場の名称・入り・節目・締め）、`LINES`（全24ステージの一言）、`FINAL_FAIL`（「もう一回、聴かせて。」）、`ENCORE`（「今度は、歌の後ろで。」）の文面が `STORY.md` と一字一句一致。
  - `renderTitle()` で `#band3` に各ステージの一言（曲は空文字）、`#tagline` に会場名と章先頭（`n === 1`）のみ `<small class="venue-entry">` を出力する形が `REQUEST-story-impl.md` の契約どおり。
  - `resultStory()` で初クリア時のみ `n === 3` を節目、`n === 6` を締め、それ以外をステージの一言とし、2回目以降のクリアでは台詞を空にしつつ章をまたぐ `next`（次の会場＋入り）のみ返す。
  - `THE GAUNTLET`（`ph.final`）は合格で `v.close`＋`slip: true`＋`next: ENCORE`、未達で `FINAL_FAIL`、`NEXT: SONG` 押下時は `startWithSong(k)` で大ホール（`venueOf(SONGS[0]) === 'extreme'`）の曲導入へ直行する。曲（`ph.song`）は物語の台詞を出さない。

### 2. 客席の熱量（`nextHeat`・`crowd`・`fx` 契約）
- **増減と上限・リセット**：一致。
  - `js/game.js` の `startStage(i)` で `run.heat = 0`・`run.lastMiss = 0` を初期化し、`setVenue(ph, i)` の直後に `crowd(run, 'reset')` を呼ぶ。
  - プレイ中は `padEl` の `pointerdown` で `verdict !== 'grace'` のとき `crowd(r, verdict)`（`'exact'` / `'off'` / `'extra'`）を、`frame()` 内の `judge(ph, r.taps, nowMs)` で `jr.counts.miss > r.lastMiss` の増分だけ `crowd(r, 'miss')` を呼ぶ。`frame()` の判定ループは `T.end + 0.25` まで回るため、末尾の音（`reachOf(u) <= 120ms`）の叩き逃しも `finish(r)` 前に拾える。
  - 結果画面では `showResult()` 内で `fx.phase('result', ...)` → `fx.result(...)` の順に呼び出したあと `crowd(r0, ...)` で `'clear'` / `'fail'` / `'final-clear'` / `'final-fail'` を渡す。
  - `VENUES[venueOf(r.ph)].cap`（0.4 / 0.65 / 0.85 / 1）が会場ごとの上限になり、クリアで `cap` に到達する。
- **演出側からの扱いやすさ**：良好。
  - `fx.venue?.({ venue, stage, song, final })` と `fx.crowd?.({ heat, event })` が契約どおり実装され、`fx.js` にまだ両メソッドがない状態でもオプショナルチェーンで安全に動作する。`heat` だけでなく `event` 名も同時に渡されるため、演出側は `'reset'` / `'listen'` / `'final-clear'` / `'final-fail'` などを熱量値から逆算せずに分岐できる。

### 3. 既存の判定・譜面・音・曲モードへの影響
- **判定・タイミング・音**：`js/judge.js`・`js/phrases.js`・`js/audio.js`・`js/lane.js`・`js/fx.js` への変更はなく、`js/game.js` 内の判定・スケジューリング計算にも手が入っていない。
- **保存の分離とフォールバック**：
  - 既存のクリア・ベストは `'snare-mimic-v1'`（`js/game.js`）、導入既読と再開位置は `'snare-mimic-story-v1'`（`js/story.js`）で別キーになっており、既存記録を消さない。
  - `story.js` の読み込み・保存はどちらも `try / catch` で囲まれ、ストレージ不可の環境でも `mem` でその回だけ状態を保持して遊べる。
- **曲モード**：`#songPanel` 挿入位置や `#band1`（`fx.js` の `MutationObserver` 対象）・`.tagline`・`.snare-art` の DOM 順序が保たれており、既存のセレクタと競合しない。
- **自動テスト**：`node test/story.test.mjs` および `node test/core.test.mjs` を実行し、全ケース通過を確認。

### 4. 「開いてすぐ遊べる」軽さ
- 初回画面の「叩きに行く」「スキップ」のどちらでも、1タップ目で `audio.unlock()` が走りそのまま `FIRST HIT` のカウントインが始まる。
- 曲モードの MP3 取得は従来どおり `SONG` タブ選択時または `NEXT: SONG` 押下時まで遅延されており、初回起動時の通信を増やしていない。

### 5. 頼まれていない挙動の有無
- `tests/test_not_requested.py` に記録されている未依頼案（遅延調整、タイトルからの導入再視聴ボタン、客席の歓声・拍手音声、2回目以降クリアでの一言再表示）や、その他の仕様外機能は追加されていない。

---

## 指摘（軽微のみ）

### 1. [軽微] 初回ロード時の画面ちらつきと、2回目以降も走る導入画像の読み込み
- **どこで何が問題か**：`index.html` L15-16, L23 / `js/game.js` L721
  - `<section id="title" class="screen active">` が初期状態で `active` なため、初回アクセスでモジュール JS の読み込み・実行前に一瞬タイトル画面が見える可能性がある。
  - また `#intro` 内の `<img src="design/story/intro-delivery.webp">` は `display: none` のままでも2回目以降の起動時にブラウザが画像を取得する（現在は `design/story/` 配下を参照しており、UI トラックで `assets/story/intro.webp` へ差し替える想定）。
- **どう直すか**：
  - 初回のちらつきを避けるなら HTML 側の初期 `active` を外して JS 側で `!storyState.introSeen ? 'intro' : 'title'` を選んで `show()` する（または現状どおりモジュール実行が十分速ければ許容する）。
  - 導入画像の `<img>` には `loading="lazy"` を付けるか、未読のときだけ `src` を設定すると 2回目以降の無駄な取得を防げる。

### 2. [軽微] `THE GAUNTLET` の2回目以降のクリアでも伝票と締めの一言が出る
- **どこで何が問題か**：`js/story.js` L55-58（`resultStory`）
  - `STORY.md`（「譜面に添える一言」「任意のアンコール」）では「03・06・09・12・15・18・21・24 の初クリア結果は章の台詞を優先する」「THE GAUNTLET の初クリア結果に伝票と締めの一言を出し」と記述されている。
  - 現行実装は `if (ph.final)` 側では `firstClear` を見ずに毎回 `out.line = v.close; out.slip = true; out.next = ENCORE;` を返している（6・12・18 ステージ目は `if (firstClear)` で2回目以降の `line` を抑止している）。
- **どう直すか**：
  - 再挑戦での `ALL CLEAR` でも毎回エンディングとして伝票・締めを出したい意図ならこのままでよい。厳密に「初クリアのみ」に揃えるなら、`out.next = ENCORE` は残しつつ `out.line` と `out.slip` だけ `if (firstClear)` の内側に置く。

### 3. [軽微] `nextHeat` の上昇と冷却で会場上限 `cap` の掛け方が非対称
- **どこで何が問題か**：`js/story.js` L81-88（`nextHeat`）
  - `heat + d * (d > 0 ? cap : 1)` としているため、`exact`（`+0.05`）は会場ごとの `cap` に比例するのに対し、`off`（`-0.02`）・`extra`（`-0.04`）・`miss`（`-0.06`）は固定値で引かれる。
  - その結果、`beginner`（`cap = 0.4`）では `exact` 1回が `+0.02` に対して `miss` 1回が `-0.06`（`exact` 3回分）となり、`extreme`（`cap = 1`）より冷却が相対的に強い。またどの会場でも `exact` 18打で上限に達するため、1小節（5〜9打）の短い曲ではプレイ中の最大値が上限の半分以下、8小節（112打）の `THE GAUNTLET` では序盤で上限に達する。
- **どう直すか**：
  - 仕様上のバグではなく、`0〜cap` に収まりクリアで `cap` まで上がるためコアとしては問題ない。演出トラックで客席の見た目をつなぐ際に、実際の動きを見て必要なら冷却側にも `cap` を掛ける（例：`d * cap`）か増減幅を微調整すればよい。
