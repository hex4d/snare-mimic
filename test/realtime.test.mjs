import assert from 'node:assert/strict';
import { TRACK, PRACTICE, BEAT_MS, compileTrack, buildPath, posAt, BEAT_PX } from '../js/rtchart.js';
import { RtJudge, EXACT_MS } from '../js/rtjudge.js';

for (const tr of [TRACK, ...PRACTICE]) {
  const ch = compileTrack(tr);
  // ちょうどに叩けば満点、何も叩かなければ 0
  const a = new RtJudge(ch.notes); ch.notes.forEach((n) => a.tap(n.ms)); assert.equal(a.finish().score, 100, tr.id);
  const b = new RtJudge(ch.notes).finish(); assert.equal(b.score, 0); assert.equal(b.counts.miss, ch.notes.length);
  // 隣の打の幅は重ならない
  ch.notes.forEach((n, i) => { if (i) assert.ok(ch.notes[i - 1].ms + ch.notes[i - 1].late <= n.ms - n.early + 1e-6); });
  // 装飾（フラム）は全打の5%以下
  assert.ok(ch.notes.filter((n) => n.flam).length / ch.notes.length <= 0.05);
  // 道の長さは時間に比例し、打の所で折れる
  const pts = buildPath(ch);
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    assert.ok(Math.abs(d - (pts[i].beat - pts[i - 1].beat) * BEAT_PX) < 1e-6);
    assert.ok(pts[i].y < pts[i - 1].y);
    if (i > 1) assert.ok((pts[i].x - pts[i - 1].x) * (pts[i - 1].x - pts[i - 2].x) < 0);
  }
  ch.notes.forEach((n) => { const p = posAt(pts, n.beat); assert.ok(Math.hypot(p.x - pts[n.pt].x, p.y - pts[n.pt].y) < 1e-6); });
}
const ns = compileTrack({ id: 't', sections: [{ name: 's', music: {}, bars: ['x...x...x.......'] }] }).notes;
let j = new RtJudge(ns);
assert.equal(j.tap(EXACT_MS).verdict, 'exact');
assert.equal(j.tap(ns[1].ms - EXACT_MS - 1).verdict, 'off');
assert.equal(j.combo, 2);
assert.equal(j.tap(ns[1].ms + 5).verdict, 'extra'); // 同じ打は二度数えない
assert.equal(j.combo, 0);
assert.deepEqual(j.sweep(ns[2].ms + 90), []);
assert.deepEqual(j.sweep(ns[2].ms + 91), [2]);
assert.deepEqual(j.finish().counts, { exact: 1, off: 1, miss: 1, extra: 1 });
assert.equal(j.finish().score, Math.floor((100 + 50 - 25) / 3));
assert.ok(Math.abs(BEAT_MS - 483.871) < 0.001);
console.log('realtime ok');
