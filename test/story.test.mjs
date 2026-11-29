import assert from 'node:assert/strict';
import { STAGES, SONGS, LEVELS } from '../js/phrases.js';
import { INTRO, VENUES, VENUE_ORDER, LINES, resultStory, nextHeat, venueOf, ENCORE, FINAL_FAIL } from '../js/story.js';

// 24ステージすべてに一言、4会場すべてに入り・節目・締め
for (const s of STAGES) assert.ok(LINES[s.name], `line for ${s.name}`);
assert.equal(Object.keys(LINES).length, STAGES.length);
assert.deepEqual(VENUE_ORDER, LEVELS.map((L) => L.id));
for (const id of VENUE_ORDER) for (const k of ['name', 'entry', 'mid', 'close']) assert.ok(VENUES[id][k]);
assert.equal(INTRO.length, 2);
assert.equal(venueOf(SONGS[0]), 'extreme');

const lv = (id) => STAGES.filter((s) => s.level === id);
const beg = lv('beginner'); const int = lv('intermediate');
// 初クリア：1・2・4・5番目はステージの一言、3番目は節目、6番目は締め＋次の会場
assert.equal(resultStory({ ph: beg[0], n: 1, passed: true, firstClear: true, nextPh: beg[1] }).line, LINES['FIRST HIT']);
assert.equal(resultStory({ ph: beg[2], n: 3, passed: true, firstClear: true, nextPh: beg[3] }).line, VENUES.beginner.mid);
const close = resultStory({ ph: beg[5], n: 6, passed: true, firstClear: true, nextPh: int[0] });
assert.equal(close.line, VENUES.beginner.close);
assert.equal(close.next, `${VENUES.intermediate.name}　${VENUES.intermediate.entry}`);
// 2回目以降のクリアは台詞なし（次の会場の案内は出す）
const again = resultStory({ ph: beg[5], n: 6, passed: true, firstClear: false, nextPh: int[0] });
assert.equal(again.line, ''); assert.ok(again.next);
// 未達は台詞なし
assert.equal(resultStory({ ph: beg[1], n: 2, passed: false, firstClear: false, nextPh: null }).line, '');
// THE GAUNTLET：合格で伝票と締め＋アンコール、未達で「もう一回、聴かせて。」
const fin = STAGES.find((s) => s.final);
const ok = resultStory({ ph: fin, n: 6, passed: true, firstClear: true, nextPh: SONGS[0] });
assert.equal(ok.line, VENUES.extreme.close); assert.equal(ok.slip, true); assert.equal(ok.next, ENCORE);
const ok2 = resultStory({ ph: fin, n: 6, passed: true, firstClear: false, nextPh: SONGS[0] });
assert.equal(ok2.line, ''); assert.equal(ok2.slip, false); assert.equal(ok2.next, ENCORE);
assert.equal(resultStory({ ph: fin, n: 6, passed: false, firstClear: false, nextPh: null }).line, FINAL_FAIL);
// 曲は物語の台詞を出さない
assert.equal(resultStory({ ph: SONGS[0], n: 1, passed: true, firstClear: true, nextPh: null }).line, '');

// 熱量：合うと育ち、上限は会場ごと、ミスで冷める、クリアで上限まで
let h = nextHeat(0, 'reset', 0.4);
for (let k = 0; k < 50; k++) h = nextHeat(h, 'exact', 0.4, 6);
assert.equal(h, 0.4);
// 音の数ぶん全部合わせると上限の手前まで育つ（短くても長くても）
for (const units of [6, 112]) {
  let x = nextHeat(0, 'reset', 1, units);
  for (let k = 0; k < units; k++) x = nextHeat(x, 'exact', 1, units);
  assert.ok(x >= 0.95 && x <= 1, `units ${units}: ${x}`);
  let y = nextHeat(0, 'reset', 1, units);
  for (let k = 0; k < units / 2; k++) y = nextHeat(y, 'exact', 1, units);
  assert.ok(y < 0.7, `half ${units}: ${y}`);
}
// 冷め方も会場の上限に比例
assert.ok(Math.abs((0.3 - nextHeat(0.3, 'miss', 0.4)) / 0.4 - (0.9 - nextHeat(0.9, 'miss', 1))) < 1e-9);
const cooled = nextHeat(h, 'miss', 0.4);
assert.ok(cooled < h && cooled > 0);
assert.equal(nextHeat(0.1, 'clear', 0.65), 0.65);
assert.ok(nextHeat(0.6, 'fail', 1) < 0.6);
assert.equal(nextHeat(0, 'miss', 1), 0);
// 合格ペースの長いフレーズでも演奏中に育つ（ROUND7：THE GAUNTLET 78E/26O/8M/2X で 0.11 だった）
{
  const sim = (units, e, o, m, x) => {
    let v = nextHeat(0, 'reset', 1, units);
    const ev = [...Array(e).fill('exact'), ...Array(o).fill('off'), ...Array(m).fill('miss'), ...Array(x).fill('extra')];
    // 混ぜて流す
    ev.sort((a, b) => (a.charCodeAt(1) * 7 + b.length) % 3 - 1);
    for (const k of ev) v = nextHeat(v, k, 1, units);
    return v;
  };
  assert.ok(sim(112, 78, 26, 8, 2) > 0.4, 'gauntlet pass pace');
  assert.ok(sim(39, 23, 10, 6, 0) > 0.25, 'storm pass pace');
  assert.ok(sim(55, 34, 17, 4, 2) > 0.35, 'corps pass pace');
  // 大崩れは冷める
  assert.ok(sim(112, 20, 20, 60, 10) < 0.15, 'collapse cools');
}
console.log('story ok');
