import { STAGES, compile } from '../js/phrases.js';
import { judge } from '../js/judge.js';
import assert from 'node:assert/strict';

for (const s of STAGES) {
  const ph = compile(s);
  assert.equal(ph.totalTicks, s.bars.length * 1920);
  // お手本どおり（装飾音込み）に叩けば 100 点
  const taps = [];
  ph.units.forEach(u => { u.graces.forEach(g => taps.push({ ms: g.ms })); taps.push({ ms: u.ms }); });
  const r = judge(ph, taps);
  assert.equal(r.score, 100, `${s.name}: ${JSON.stringify(r.counts)}`);
  // 本体だけ叩くと、装飾音つきは OFF
  const r2 = judge(ph, ph.units.map(u => ({ ms: u.ms })));
  const nGr = ph.units.filter(u => u.graces.length).length;
  assert.equal(r2.counts.off, nGr);
  // 全部 25ms 遅れ：本体は EXACT のまま（許容幅が 25ms 以上のとき）
  const r3 = judge(ph, taps.map(t => ({ ms: t.ms + 20 })));
  // 何も叩かない
  const r4 = judge(ph, []);
  assert.equal(r4.counts.miss, ph.units.length);
  assert.equal(r4.score, 0);
  const minGood = Math.min(...ph.units.map(u => u.good));
  console.log(`${s.id} ${s.name.padEnd(15)} bpm${s.bpm} bars${ph.nBars} units${String(ph.units.length).padStart(3)} graces${nGr} tags=${ph.tags.join(',')} minWin=${minGood.toFixed(0)}ms +20ms→${r3.score}`);
}
// 余計な打撃
{
  const ph = compile(STAGES[0]);
  const taps = ph.units.map(u => ({ ms: u.ms }));
  taps.push({ ms: 1700 }); taps.sort((a, b) => a.ms - b.ms);
  const r = judge(ph, taps);
  assert.equal(r.counts.extra, 1);
}
console.log('ok');
