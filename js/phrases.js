// フレーズの定義とコンパイル。
// 時刻は四分音符 = 480 tick。各拍は "|" で区切り、拍ごとに 480 tick になることを検査する。
// トークン = 種類 + 音価。
//   種類: r 休符 / n 通常 / g ゴースト / A アクセント
//         F フラム / FA アクセント付きフラム / D ドラッグ / DA / R ラフ / RA
//   音価: 4 8 16 32 / 12（8分3連） 24（16分3連） / 8. 16.（付点）
export const PPQ = 480;
export const BAR = PPQ * 4;

const DUR = { '2': 960, '4': 480, '8': 240, '16': 120, '32': 60, '12': 160, '24': 80, '8.': 360, '16.': 180 };
const MOD = {
  r: null,
  n: { v: 0.72 },
  g: { v: 0.3, ghost: true },
  A: { v: 1, accent: true },
  F: { v: 0.78, grace: 'flam' },
  FA: { v: 1, accent: true, grace: 'flam' },
  D: { v: 0.78, grace: 'drag' },
  DA: { v: 1, accent: true, grace: 'drag' },
  R: { v: 0.78, grace: 'ruff' },
  RA: { v: 1, accent: true, grace: 'ruff' },
};
export const GRACE_N = { flam: 1, drag: 2, ruff: 3 };
export const GRACE_VEL = 0.34;

// ドラマーが実際に叩きそうなフレーズとして組んだ。強弱（アクセント・ゴースト）と装飾音込み。
export const STAGES = [
  {
    id: 1, name: 'BACKBEAT CALL', bpm: 96,
    note: '8分の裏で返すコール。アクセントの位置だけ覚えればいい。',
    bars: [
      'A8 n8 | r16 n16 n8 | A8 n8 | r8 A8',
    ],
  },
  {
    id: 2, name: 'GHOST FUNK', bpm: 100,
    note: 'ファンクのスネア。小さいゴーストと強いアクセントの差がキモ。',
    bars: [
      'A8 g16 g16 | r16 g16 A8 | g16 A16 r16 g16 | A8 r8',
      'A8 g16 g16 | r16 g16 A16 g16 | g16 A8 g16 | A16 A16 A8',
    ],
  },
  {
    id: 3, name: 'TRIPLET ROLL', bpm: 104,
    note: '16分3連で転がして、拍頭に着地する。',
    bars: [
      'A8 n24 n24 n24 | A24 n24 n24 A24 n24 n24 | r24 n24 n24 A8 | A8 r8',
    ],
  },
  {
    id: 4, name: 'FLAM FILL', bpm: 108,
    note: 'フラムで太くした頭と、32分の細かいつなぎ。',
    bars: [
      'FA8 n16 n16 | FA8 n32 n32 n16 | FA16 n16 r16 n16 | n32 n32 n32 n32 A8',
    ],
  },
  {
    id: 5, name: 'STREET CADENCE', bpm: 116,
    note: 'マーチングのケイデンス。フラム、ドラッグ、ラフが全部出る4小節。',
    bars: [
      'FA8 n16 n16 | A16 n16 n16 n16 | FA8 n16 n16 | DA8 A8',
      'A16 n16 n16 A16 | n16 n16 A16 n16 | FA8 FA8 | DA4',
      'n24 n24 n24 A8 | n24 n24 n24 A8 | FA16 n16 n16 FA16 | n16 n16 FA8',
      'RA8 n16 n16 | RA8 n16 n16 | A16 A16 A16 A16 | FA8 r8',
    ],
  },
  {
    id: 6, name: 'LINEAR BREAK', bpm: 126,
    note: '裏に食うシンコペーションと32分。休符で息を止める。',
    bars: [
      'A16 r16 n16 A16 | r16 A16 n32 n32 n16 | A16 r16 r16 A16 | n32 n32 n16 A8',
      'r16 A16 r16 A16 | RA8 n16 A16 | n24 n24 n24 n24 n24 A24 | FA8 A8',
    ],
  },
  {
    id: 7, name: 'THE GAUNTLET', bpm: 144, final: true,
    note: '144 BPM で8小節。16分主体に休符・アクセント・32分・3連・装飾音を詰め込んだ最終ステージ。',
    bars: [
      'A16 n16 n16 A16 | n16 n16 A16 n16 | n16 A16 n16 n16 | A16 n16 A16 r16',
      'n32 n32 n16 A16 n16 | r16 A16 n16 n16 | A16 r16 n16 A16 | r16 n16 A8',
      'FA16 n16 n16 FA16 | n16 n16 FA16 n16 | DA8 n16 n16 | A16 A16 r8',
      'n24 n24 n24 A24 n24 n24 | A24 n24 n24 A24 n24 n24 | A16 n32 n32 A16 n16 | RA8 A8',
      'r16 A16 n16 n16 | A16 n16 n16 A16 | r16 n16 A16 n16 | n32 n32 n32 n32 A8',
      'A16 r16 A16 n16 | r16 A16 r16 A16 | n16 n16 A16 r16 | FA16 FA16 FA8',
      'n32 n32 n16 n32 n32 n16 | A16 n16 n16 A16 | n24 n24 n24 n24 n24 n24 | A16 r16 A16 n16',
      'RA8 n16 n16 | RA8 n16 n16 | A16 A16 A16 A16 | FA4',
    ],
  },
];

export const PASS_SCORE = 70;

export function unitType(u) {
  if (u.grace) return u.grace.toUpperCase();
  if (u.div === 'triplet') return 'TRIPLET';
  if (u.div === '32nd') return '32ND';
  if (u.accent) return 'ACCENT';
  if (u.ghost) return 'GHOST';
  return 'NOTE';
}

export function compile(stage) {
  const units = [];
  let tick = 0;
  stage.bars.forEach((bar, bi) => {
    const beats = bar.split('|');
    if (beats.length !== 4) throw new Error(`${stage.name} bar ${bi + 1}: ${beats.length} beats`);
    beats.forEach((beat, bt) => {
      const start = tick;
      beat.trim().split(/\s+/).forEach((tok) => {
        const m = tok.match(/^(FA|DA|RA|[rngAFDR])(\d+\.?)$/);
        if (!m || !(m[2] in DUR)) throw new Error(`${stage.name}: bad token ${tok}`);
        const d = DUR[m[2]];
        const mod = MOD[m[1]];
        if (mod) {
          units.push({
            tick, vel: mod.v, accent: !!mod.accent, ghost: !!mod.ghost, grace: mod.grace || null,
            div: d === 80 || d === 160 ? 'triplet' : d === 60 ? '32nd' : null, dur: d,
          });
        }
        tick += d;
      });
      if (tick - start !== PPQ) throw new Error(`${stage.name} bar ${bi + 1} beat ${bt + 1}: ${tick - start} ticks`);
    });
  });

  const msPerTick = 60000 / (stage.bpm * PPQ);
  units.forEach((u, i) => {
    u.i = i;
    u.ms = u.tick * msPerTick;
    u.bar = Math.floor(u.tick / BAR);
    u.beat = Math.floor((u.tick % BAR) / PPQ);
    u.type = unitType(u);
  });

  // 位置ラベル：小節.拍（同じ拍に複数あれば 小節.拍·順番）
  const byBeat = new Map();
  units.forEach((u) => {
    const k = `${u.bar}.${u.beat}`;
    if (!byBeat.has(k)) byBeat.set(k, []);
    byBeat.get(k).push(u);
  });
  byBeat.forEach((list) => list.forEach((u, j) => {
    u.pos = `${u.bar + 1}.${u.beat + 1}` + (list.length > 1 ? `·${j + 1}` : '');
  }));

  // 装飾音：本体の直前に詰めて置く。前の音との間が狭いときは詰める。
  units.forEach((u, i) => {
    u.graces = [];
    if (!u.grace) return;
    const n = GRACE_N[u.grace];
    const gapPrev = i ? u.ms - units[i - 1].ms : 1e9;
    const sp = Math.min(u.grace === 'flam' ? 34 : 30, (gapPrev * 0.7) / (n + 1));
    for (let k = n; k >= 1; k--) {
      const ms = u.ms - k * sp;
      u.graces.push({ ms, tick: ms / msPerTick });
    }
  });

  // 判定の許容幅：EXACT ±35ms・OFF ±90ms を上限に、隣の音との間の半分に収める。
  units.forEach((u, i) => {
    const gp = i ? u.ms - units[i - 1].ms : 1e9;
    const gn = i < units.length - 1 ? units[i + 1].ms - u.ms : 1e9;
    const g = Math.min(gp, gn);
    u.exact = Math.min(35, g * 0.45);
    u.good = Math.max(u.exact, Math.min(90, g * 0.5));
  });

  // 叩いたときに返す音の候補（本体と装飾音を時刻順に並べる）
  const hits = [];
  units.forEach((u) => {
    u.graces.forEach((g) => hits.push({ ms: g.ms, vel: GRACE_VEL, accent: false, grace: true, unit: u.i }));
    hits.push({ ms: u.ms, vel: u.vel, accent: u.accent, grace: false, unit: u.i });
  });
  hits.sort((a, b) => a.ms - b.ms);

  const tagOrder = ['ACCENT', 'GHOST', 'TRIPLET', '32ND', 'FLAM', 'DRAG', 'RUFF'];
  const has = new Set();
  units.forEach((u) => {
    if (u.accent) has.add('ACCENT');
    if (u.ghost) has.add('GHOST');
    if (u.div === 'triplet') has.add('TRIPLET');
    if (u.div === '32nd') has.add('32ND');
    if (u.grace) has.add(u.grace.toUpperCase());
  });
  const tags = tagOrder.filter((t) => has.has(t));

  return {
    ...stage, units, hits, msPerTick, totalTicks: tick, nBars: stage.bars.length,
    beatMs: 60000 / stage.bpm, durMs: tick * msPerTick, tags: tags.length ? tags : ['STRAIGHT'],
  };
}
