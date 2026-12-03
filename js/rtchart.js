// リアルタイム型の試作：譜面。音楽が鳴り続ける中で、角に来た瞬間にスネア1音を叩く。
// 1小節＝16文字（16分）。'.' 休み、'x' 打、'X' アクセント、'F' フラム（アクセント）。
// フラムの前打音は音楽の側が鳴らす。プレイヤーが叩くのはどれも1打（装飾はこの F だけで、曲に3回）。
// 音楽のフレーズ（cue）は、この譜面の打の位置で鳴る。譜面と音楽は同じデータから出る。
export const BPM = 124;
export const BEAT_MS = 60000 / BPM;
const LEAD = ['................', '................'];

export const TRACK = {
  id: 'track', name: 'CLUB NIGHT', line: '1曲まるごと。音楽は最後まで止まらない。',
  sections: [
    { name: 'LEAD IN', music: { kick: 1, hat: 1 }, bars: LEAD },
    { name: 'KICK IN', music: { kick: 1, hat: 1, bass: 1, cue: 'stab' }, bars: [
      '....X.......X...', '....X.......X...', '....X.......X.x.', '....X.......X...',
      '....X...x...X...', '....X.......X.x.', '....X...x...X...', '....X...x.x.X...'] },
    { name: 'GROOVE', music: { kick: 1, hat: 2, bass: 1, cue: 'stab', pad: 1 }, bars: [
      '....X.....x.X...', '....X.....x.X...', '..x.X.....x.X...', '..x.X...x.x.X...',
      '....X..x..x.X...', '....X..x..x.X...', '..x.X..x..x.X...', 'x...x...x.x.X...'] },
    { name: 'BREAK', music: { pad: 2, cue: 'bell', tick: 1 }, bars: [
      'X.....x.....x...', 'X.....x.....x...', 'X..x..x.....x...', 'X..x..x...x.x...'] },
    { name: 'BUILD UP', music: { kick: 1, hat: 2, cue: 'stab', rise: 1 }, bars: [
      'x...x...x...x...', 'x...x...x.x.x.x.', 'x.x.x.x.x.x.x.x.', 'xxxxxxxxX.......'] },
    { name: 'DROP', music: { kick: 1, hat: 2, bass: 2, cue: 'lead', pad: 1, crash: 1 }, bars: [
      'F...X.....x.X...', '..x.X..x..x.X...', 'X..x..x.....X...', 'X..x..x...x.X...',
      '....X.....x.X...', '..x.X..x..x.X...', 'X..x..x..x..x.x.', 'X..x..x.X.X.X...'] },
    { name: 'LAST CALL', music: { kick: 1, hat: 2, bass: 2, cue: 'lead', pad: 1, crash: 1 }, bars: [
      'F...X..x..x.X...', '..x.X..x..x.X.x.', 'X..x..x.X..x..x.', 'X..x..x.X...X...',
      '....X.xx..x.X...', '..x.X.xx..x.X...', 'x.x.x.x.x.x.x.x.', 'xxxxX...xxxxX...'] },
    { name: 'OUT', music: { cue: 'stab', crash: 1 }, bars: ['F...............'] },
  ],
};

// 基本フレーズ。クリックではなく、曲と同じ伴奏の上で8小節
const P = (id, name, line, a, b, cue = 'stab') => ({
  id, name, line, sections: [
    { name: 'LEAD IN', music: { kick: 1, hat: 1 }, bars: LEAD },
    { name, music: { kick: 1, hat: 2, bass: 1, pad: 1, cue }, bars: [...a, ...b] },
    { name: 'OUT', music: { cue, crash: 1 }, bars: ['X...............'] },
  ],
});
const x2 = (...v) => [...v, ...v];
export const PRACTICE = [
  P('p1', '2・4拍', 'キックの合間の2拍目と4拍目。', ['....X.......X...', '....X.......X...', '....X...x...X...', '....X.......X...'], x2('....X...x...X...', '....X.......X.x.')),
  P('p2', '裏拍', 'ハットが開く、拍と拍のまん中。', x2('..x...x...x...x.', '..x...x...x...x.'), x2('..x.X.x...x.X.x.', '..x.X.x...x.X...')),
  P('p3', '16分の拾い', '2・4拍のまわりに16分を足す。', x2('....X.xx....X...', '....X.xx..x.X...'), x2('....X..x..x.X...', '..x.X..x..x.X...')),
  P('p4', '3・3・2', '音楽のリフと同じ、3つずつの割り方。', x2('X..x..x.........', 'X..x..x.....X...'), x2('X..x..x.X..x..x.', 'X..x..x.....X...'), 'lead'),
  P('p5', '連打', '4分から8分、最後だけ16分。', ['x...x...x...x...', 'x...x...x...x...', 'x.x.x.x.x...x...', 'x.x.x.x.x...x...'],
    ['x.x.x.x.x.x.x.x.', 'x.x.x.x.X.......', 'xxxxX...xxxxX...', 'xxxxxxxxX.......']),
];

export function compileTrack(tr) {
  const notes = []; const sections = []; let bar = 0;
  tr.sections.forEach((s, si) => {
    sections.push({ name: s.name, music: s.music, bar, bars: s.bars.length });
    s.bars.forEach((p) => {
      if (p.length !== 16 || /[^.xXF]/.test(p)) throw new Error(`${tr.id}: 小節 ${bar} の書き方が違う: ${p}`);
      [...p].forEach((ch, i) => {
        if (ch === '.') return;
        const beat = bar * 4 + i / 4;
        notes.push({ i: notes.length, beat, ms: beat * BEAT_MS, accent: ch !== 'x', flam: ch === 'F', vel: ch === 'x' ? 0.72 : 1, section: si, bar });
      });
      bar++;
    });
  });
  // 受け付ける幅：±90 ms。隣の打との中間は越えない
  notes.forEach((n, i) => {
    const prev = i ? n.ms - notes[i - 1].ms : Infinity; const next = i + 1 < notes.length ? notes[i + 1].ms - n.ms : Infinity;
    n.early = Math.min(90, prev / 2); n.late = Math.min(90, next / 2);
  });
  return { id: tr.id, name: tr.name, line: tr.line, notes, sections, bars: bar, durMs: bar * 4 * BEAT_MS };
}

// 道：拍に比例した長さで上へ進み、打のたびに左右へ折れる（距離＝時間なので、間隔がそのまま見える）
export const BEAT_PX = 92;
export function buildPath(ch) {
  const pts = [{ beat: 0, x: 0, y: 0 }]; let dir = 1;
  const push = (beat) => {
    const p = pts[pts.length - 1]; const d = (beat - p.beat) * BEAT_PX * Math.SQRT1_2;
    pts.push({ beat, x: p.x + dir * d, y: p.y - d }); dir = -dir; 
  };
  ch.notes.forEach((n) => { if (n.beat > 0) push(n.beat); n.pt = pts.length - 1; });
  push(ch.bars * 4 + 4);
  return pts;
}
export function posAt(pts, beat) {
  const first = pts[0]; const last = pts[pts.length - 1];
  if (beat <= first.beat) { const d = (beat - first.beat) * BEAT_PX * Math.SQRT1_2; return { x: first.x + d, y: first.y - d }; }
  if (beat >= last.beat) return { x: last.x, y: last.y };
  let a = 0; let b = pts.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (pts[m].beat <= beat) a = m; else b = m; }
  const k = (beat - pts[a].beat) / (pts[b].beat - pts[a].beat);
  return { x: pts[a].x + (pts[b].x - pts[a].x) * k, y: pts[a].y + (pts[b].y - pts[a].y) * k };
}
