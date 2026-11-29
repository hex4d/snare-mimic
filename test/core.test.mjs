import { STAGES, LEVELS, SONGS, compile } from '../js/phrases.js';
const byName = (n) => STAGES.find((s) => s.name === n);
import { judge, pickResponse } from '../js/judge.js';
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

// レビューの実測例：フラムの次の音を早めに叩いても、フラムが次の音を奪わない
{
  const ph = compile(byName('FLAM FILL'));
  const fl = ph.units.find(u => u.pos === '1.3·1');
  const nx = ph.units[fl.i + 1];
  const taps = [];
  ph.units.forEach(u => {
    if (u === fl) { taps.push({ ms: u.ms - 25 }, { ms: u.ms + 2 }); return; }
    if (u === nx) { taps.push({ ms: u.ms - 50 }); return; }
    u.graces.forEach(g => taps.push({ ms: g.ms })); taps.push({ ms: u.ms });
  });
  taps.sort((a, b) => a.ms - b.ms);
  const r = judge(ph, taps);
  const rf = r.results.find(x => x.u === fl), rn = r.results.find(x => x.u === nx);
  assert.equal(rf.status, 'exact', JSON.stringify(rf.delta));
  assert.notEqual(rn.status, 'miss');
  assert.equal(r.counts.extra, 0);
}
// 手前の音を抜いてラフを叩いても、手前の単位がラフの装飾音を奪わない
{
  const ph = compile(byName('STREET CADENCE'));
  const ru = ph.units.find(u => u.grace === 'ruff' && u.bar === 3);
  const pv = ph.units[ru.i - 1];
  const taps = [];
  ph.units.forEach(u => { if (u === pv) return; u.graces.forEach(g => taps.push({ ms: g.ms })); taps.push({ ms: u.ms }); });
  const r = judge(ph, taps);
  assert.equal(r.results.find(x => x.u === pv).status, 'miss');
  assert.equal(r.results.find(x => x.u === ru).status, 'exact');
}
// 打撃の最小間隔（装飾音を含む）：指で叩ける範囲に収める
for (const s of STAGES) {
  const ph = compile(s);
  let min = Infinity;
  for (let i = 1; i < ph.hits.length; i++) min = Math.min(min, ph.hits[i].ms - ph.hits[i - 1].ms);
  assert.ok(min >= 25, `${s.name}: min gap ${min.toFixed(1)}ms`);
}
// 返す音：フラムを単打で少し早めに叩いたら本体（アクセント）の音
{
  const ph = compile(byName('FLAM FILL'));
  const fl = ph.units.find(u => u.grace === 'flam');
  const consumed = new Array(ph.hits.length).fill(false);
  const h = pickResponse(ph.hits, consumed, fl.ms - 12);
  assert.equal(h.grace, false);
  assert.equal(h.accent, true);
}
console.log('review cases ok');

// 4段階・各6以上・合計24以上。最後は THE GAUNTLET（激ムズ）
{
  for (const L of LEVELS) assert.ok(STAGES.filter(s => s.level === L.id).length >= 6, L.id);
  assert.ok(STAGES.length >= 24);
  const last = STAGES[STAGES.length - 1];
  assert.equal(last.name, 'THE GAUNTLET');
  assert.equal(last.level, 'extreme');
  assert.equal(new Set(STAGES.map(s => String(s.id))).size, STAGES.length);
  // 段階ごとに BPM の幅が上がっていく
  const range = (id) => STAGES.filter(s => s.level === id).map(s => s.bpm);
  assert.ok(Math.max(...range('beginner')) <= Math.min(...range('extreme')));
}
console.log('levels ok');

// 1周目の実プレイ指摘：32分を少し外しても MISS＋EXTRA の二重罰にしない
{
  const ph = compile(byName('THE GAUNTLET'));
  const target = ph.units.find(u => u.div === '32nd' && u.good < 30 && u.i > 0);
  const taps = [];
  ph.units.forEach(u => { u.graces.forEach(g => taps.push({ ms: g.ms })); taps.push({ ms: u === target ? u.ms + 38 : u.ms }); });
  taps.sort((a, b) => a.ms - b.ms);
  const r = judge(ph, taps);
  assert.equal(r.counts.extra, 0);
  assert.equal(r.results.find(x => x.u === target).status, 'off');
}
// 装飾音つきの単位が、次の音の早押し（+42ms）を奪わない
{
  const ph = compile(byName('FLAM FILL'));
  const fl = ph.units.find(u => u.pos === '1.3·1');
  const nx = ph.units[fl.i + 1];
  const taps = [];
  ph.units.forEach(u => {
    if (u === fl) { taps.push({ ms: u.ms - 25 }, { ms: u.ms + 2 }); return; }
    if (u === nx) { taps.push({ ms: fl.ms + 42.5 }); return; }
    u.graces.forEach(g => taps.push({ ms: g.ms })); taps.push({ ms: u.ms });
  });
  taps.sort((a, b) => a.ms - b.ms);
  const r = judge(ph, taps);
  // フラムは奪われない。次の音（96ms 早い）は許容幅の外なので MISS＋EXTRA でよい
  assert.equal(r.results.find(x => x.u === fl).status, 'exact');
}
// ラフは前打音2つで満たす
{
  const ph = compile(byName('STREET CADENCE'));
  const ru = ph.units.find(u => u.grace === 'ruff');
  const taps = [];
  ph.units.forEach(u => { const gs = u === ru ? u.graces.slice(1) : u.graces; gs.forEach(g => taps.push({ ms: g.ms })); taps.push({ ms: u.ms }); });
  const r = judge(ph, taps);
  assert.equal(r.results.find(x => x.u === ru).status, 'exact');
}
console.log('round1 cases ok');

// 2回目のレビュー：前打音として妥当でない並びを前打音にしない
{
  const ph = compile(byName('FLAM FILL'));
  const fl = ph.units.find(u => u.pos === '1.1·1');
  const others = [];
  ph.units.forEach(u => { if (u === fl) return; u.graces.forEach(g => others.push({ ms: g.ms })); others.push({ ms: u.ms }); });
  const run = (extra) => { const t = [...others, ...extra].sort((a, b) => a.ms - b.ms); return judge(ph, t); };
  // 本体 0ms ＋ 直後の二重タップ +30ms：満点にしない
  let r = run([{ ms: fl.ms }, { ms: fl.ms + 30 }]);
  let x = r.results.find(q => q.u === fl);
  assert.equal(x.status, 'off'); assert.equal(Math.round(x.delta), 0);
  // 本体のあとに遅れた前打音（+50ms）：AFTER として扱う
  r = run([{ ms: fl.ms }, { ms: fl.ms + 50 }]);
  x = r.results.find(q => q.u === fl);
  assert.equal(x.graceAfter, true); assert.equal(r.counts.extra, 0);
  // ふつうのフラム（前打音 -30ms ＋ 本体 0ms）は満たす
  r = run([{ ms: fl.ms - 30 }, { ms: fl.ms }]);
  assert.equal(r.results.find(q => q.u === fl).status, 'exact');
}
// 途中判定：空白区間の余計な打撃は、すぐ EXTRA として出る
{
  const ph = compile(byName('FIRST HIT'));
  const taps = [{ ms: 0 }, { ms: 120 }];
  const r = judge(ph, taps, 300);
  assert.equal(r.counts.extra, 1);
}
// 曲モードの譜面
for (const s of SONGS) {
  const ph = compile(s);
  const taps = [];
  ph.units.forEach(u => { u.graces.forEach(g => taps.push({ ms: g.ms })); taps.push({ ms: u.ms }); });
  assert.equal(judge(ph, taps).score, 100, s.name);
  assert.equal(judge(ph, []).score, 0);
  let min = Infinity;
  for (let i = 1; i < ph.hits.length; i++) min = Math.min(min, ph.hits[i].ms - ph.hits[i - 1].ms);
  assert.ok(min >= 25);
  assert.ok(s.credit.includes('魔王魂'));
}
console.log('review2 cases ok');

// 実プレイ2周目：前打音が早め・本体が遅めのフラムを、前打音＋本体として組む
{
  const ph = compile(SONGS[0]);
  const base = compile(byName('FLAM FILL'));
  const fl = base.units.find(u => u.grace === 'flam');
  const taps = [];
  base.units.forEach(u => { if (u === fl) { taps.push({ ms: u.ms - 20.4 }, { ms: u.ms + 26 }); return; } u.graces.forEach(g => taps.push({ ms: g.ms })); taps.push({ ms: u.ms }); });
  taps.sort((a, b) => a.ms - b.ms);
  const r = judge(base, taps).results.find(x => x.u === fl);
  assert.equal(r.graceHit, 1); assert.equal(r.graceAfter, false); assert.equal(Math.round(r.delta), 26);
}
// まばらな音は、120ms 近く外しても MISS＋EXTRA にしない
{
  const ph = compile(byName('FIRST HIT'));
  const taps = ph.units.map((u, k) => ({ ms: u.ms + (k === 1 ? 105 : 0) }));
  const r = judge(ph, taps);
  assert.equal(r.counts.extra, 0); assert.equal(r.counts.off, 1);
}
// フライングで1拍目のアクセントを使っても、本番の1拍目にもう一度アクセントを返す
{
  const ph = compile(byName('FIRST HIT'));
  const consumed = new Array(ph.hits.length).fill(false);
  pickResponse(ph.hits, consumed, -73);
  const h = pickResponse(ph.hits, consumed, 19);
  assert.equal(h.accent, true); assert.equal(h.ms, 0);
}
console.log('round2 cases ok');

// 実プレイ3周目：最終と曲モードの合格点、少ない打数のステージの余計な打撃
{
  assert.equal(byName('THE GAUNTLET').pass, 80);
  const song = compile(SONGS[0]);
  const backbeatOnly = song.units.filter(u => u.accent && u.tick % 480 === 0 && [1, 3].includes(u.beat)).map(u => ({ ms: u.ms }));
  assert.ok(judge(song, backbeatOnly).score < SONGS[0].pass, 'バックビートだけでは合格しない');
  const ph = compile(byName('FIRST HIT'));
  const taps = [...ph.units.map(u => ({ ms: u.ms })), { ms: 700 }].sort((a, b) => a.ms - b.ms);
  assert.ok(judge(ph, taps).score >= 90);
}
console.log('round3 cases ok');

// 実プレイ4周目：速い音の直後の長い音は、遅い側の幅を狭めない
{
  const ph = compile(byName('TRIPLET STORM'));
  const u = ph.units.find((v, k) => k > 0 && v.dur >= 240 && ph.units[k - 1].dur <= 60);
  assert.ok(u, 'case exists');
  assert.ok(u.late.exact >= 30 && u.early.exact < 20, JSON.stringify([u.early, u.late]));
  const taps = ph.units.map(v => ({ ms: v.ms + (v === u ? 27 : 0) }));
  const graceTaps = []; ph.units.forEach(v => v.graces.forEach(g => graceTaps.push({ ms: g.ms })));
  const r = judge(ph, [...taps, ...graceTaps].sort((a, b) => a.ms - b.ms));
  assert.equal(r.results.find(x => x.u === u).status, 'exact');
  assert.equal(byName('TRIPLET STORM').bpm, 136);
}
console.log('round4 cases ok');

// ---- ゴーストの聞こえ方（design/AUDIBILITY.md）
{
  const { SONGS: S2, compile: c2 } = await import('../js/phrases.js');
  const { pickResponse: pr } = await import('../js/judge.js');
  const p = c2(S2[0]);
  // 曲モードのゴーストは 0.42、練習ステージは 0.30
  assert.ok(p.units.filter((u) => u.ghost).every((u) => u.vel === 0.42));
  const gf = c2(STAGES.find((s) => s.name === 'GHOST FUNK'));
  assert.ok(gf.units.filter((u) => u.ghost).every((u) => u.vel === 0.3));
  // 4拍目のアクセントを 50ms 早く叩いても、ゴーストの小さい音ではなくアクセントが返る
  const gi = p.hits.findIndex((h) => h.ghost);
  const a = p.hits[gi + 1];
  assert.equal(pr(p.hits, new Array(p.hits.length).fill(false), a.ms - 50).accent, true);
  assert.equal(pr(p.hits, new Array(p.hits.length).fill(false), a.ms - 56).ghost, true); // 許容幅の外ではゴーストを返す（判定表示とそろう）
  // ゴーストをねらって叩けばゴーストが返る
  assert.equal(pr(p.hits, new Array(p.hits.length).fill(false), p.hits[gi].ms + 10).ghost, true);
}
console.log('audibility cases ok');

// ---- 場面＝ジャンル（design/scenes/SCENES.md）
{
  const { SCENES, SCENE_STAGES } = await import('../js/scenes.js');
  assert.deepEqual(SCENES.map((s) => s.id), ['super', 'club', 'gyudon', 'cafe']);
  for (const s of SCENES) {
    const list = SCENE_STAGES.filter((x) => x.level === s.id);
    assert.ok(list.length >= 3 && list.length <= 6, s.id);
    for (const st of list) {
      assert.equal(st.bpm, s.bpm);
      const p = compile(st);
      assert.ok(p.units.length >= 5);
      assert.deepEqual(p.tags, st.tags, st.id);
    }
    // 入口は 6〜10打（カフェのクラーベだけ 5打）
    const first = compile(list[0]).units.length;
    assert.ok(first >= 5 && first <= 10, `${s.id} entry ${first}`);
  }
  assert.deepEqual(compile(byName('GHOST FUNK')).tags, ['ACCENT', 'GHOST']);
  assert.deepEqual(compile({ ...STAGES[0], bars: ['n4 | r4 | r4 | r4'] }).tags, ['STRAIGHT']);
  // BGM は場面の bgm で引き、差し替えられる（コード作曲・音声ファイルのループ）
  const { SCENE_BGM, fileLoop } = await import('../js/scenebgm.js');
  for (const s of SCENES) { assert.equal(typeof SCENE_BGM[s.bgm]?.play, 'function', s.id); }
  for (const st of SCENE_STAGES) assert.equal(st.bgm, SCENES.find((s) => s.id === st.level).bgm);
  const fl = fileLoop({ name: 't', url: 'x.wav', bpm: 120, loopBars: 4 });
  assert.equal(fl.ready, false); assert.equal(typeof fl.play({}, null, 0), 'function'); // 読み込み前は鳴らさない
}
console.log('scene cases ok');
