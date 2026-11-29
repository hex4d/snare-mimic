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

// 難易度は4段階。各段階の性格：
//   BEGINNER     遅めの BPM、短め、8分・16分中心の素直なフレーズ
//   INTERMEDIATE シンコペーション、休符、アクセントの移動、ゴースト
//   ADVANCED     3連・32分・装飾音、複数小節
//   EXTREME      速い BPM＋高密度＋装飾＋長尺。最後は THE GAUNTLET
export const LEVELS = [
  { id: 'beginner', label: 'BEGINNER', short: 'BEG' },
  { id: 'intermediate', label: 'INTERMEDIATE', short: 'INT' },
  { id: 'advanced', label: 'ADVANCED', short: 'ADV' },
  { id: 'extreme', label: 'EXTREME', short: 'EXT' },
];

// ドラマーが実際に叩きそうなフレーズとして組んだ。強弱（アクセント・ゴースト）と装飾音込み。
export const STAGES = [
  // ---- BEGINNER
  { id: 'b1', level: 'beginner', name: 'FIRST HIT', bpm: 80,
    note: '4分のアクセントと8分。まずは拍に乗る。',
    bars: ['A4 | n8 n8 | A4 | n8 n8'] },
  { id: 'b2', level: 'beginner', name: 'ROCK FILL', bpm: 84,
    note: 'ロックの定番フィル。8分で刻んで16分で駆け込み、4分のアクセントで着地。',
    bars: ['n8 n8 | n8 n8 | n16 n16 n16 n16 | A4'] },
  { id: 'b3', level: 'beginner', name: 'MARCH STEP', bpm: 88,
    note: '「タン・タカ」の行進。拍の頭にアクセント。',
    bars: ['A8 n16 n16 | A8 n16 n16 | A8 n8 | A4'] },
  { id: 'b5', level: 'beginner', name: 'COUNT OFF', bpm: 92,
    note: 'カウントで入る2小節。前半は8分、後半は16分2つで畳みかける。',
    bars: [
      'A8 n8 | A8 n8 | A16 n16 n16 n16 | A8 r8',
      'n16 n16 A8 | n16 n16 A8 | n16 n16 n16 n16 | A4',
    ] },
  { id: 1, level: 'beginner', name: 'BACKBEAT CALL', bpm: 96,
    note: '8分の裏で返すコール。アクセントの位置だけ覚えればいい。',
    bars: ['A8 n8 | r16 n16 n8 | A8 n8 | r8 A8'] },
  { id: 'b6', level: 'beginner', name: 'SIXTEEN RUN', bpm: 96,
    note: '16分を拍頭アクセントで走り切る。最後に「タカタカ・ドン」。',
    bars: [
      'A16 n16 n16 n16 | A16 n16 n16 n16 | A16 n16 n16 n16 | A16 n16 n16 n16',
      'A8 n16 n16 | A8 n16 n16 | A16 n16 A16 n16 | A4',
    ] },

  // ---- INTERMEDIATE
  { id: 'i1', level: 'intermediate', name: 'OFFBEAT', bpm: 100,
    note: '裏拍だけを叩く。表で手を止める我慢。',
    bars: ['r8 A8 | r8 A8 | r16 A16 r16 n16 | A8 r8'] },
  { id: 2, level: 'intermediate', name: 'GHOST FUNK', bpm: 100,
    note: 'ファンクのスネア。小さいゴーストと強いアクセントの差がキモ。',
    bars: [
      'A8 g16 g16 | r16 g16 A8 | g16 A16 r16 g16 | A8 r8',
      'A8 g16 g16 | r16 g16 A16 g16 | g16 A8 g16 | A16 A16 A8',
    ] },
  { id: 'i3', level: 'intermediate', name: 'DISPLACED THREES', bpm: 104,
    note: '16分を3つずつ区切るアクセント。拍とずれていき、最後に2つで拍頭へ戻る。',
    bars: [
      'A16 n16 n16 A16 | n16 n16 A16 n16 | n16 A16 n16 n16 | A16 n16 A16 n16',
      'n16 A16 n16 n16 | A16 n16 n16 A16 | n16 n16 A16 n16 | A8 r8',
    ] },
  { id: 'i4', level: 'intermediate', name: 'SECOND LINE', bpm: 104,
    note: 'ニューオーリンズのセカンドライン風。跳ねるアクセントとゴースト。',
    bars: [
      'A8 n16 A16 | r16 n16 A8 | g16 n16 A16 g16 | A8 r8',
      'A16 g16 g16 A16 | g16 g16 A8 | r16 A16 r16 A16 | A4',
    ] },
  { id: 'i5', level: 'intermediate', name: 'STOP AND GO', bpm: 108,
    note: 'キメと休符。止まるところで止まれるか。',
    bars: [
      'A16 n16 n16 n16 | A8 r8 | r16 n16 n16 A16 | r4',
      'A16 A16 r8 | n16 n16 A8 | r8 n16 n16 | A8 r8',
    ] },
  { id: 'i6', level: 'intermediate', name: 'PUSH BEAT', bpm: 112,
    note: '拍の手前に食う「プッシュ」。最後は付点で溜めて放つ。',
    bars: [
      'A8 r16 A16 | r16 A16 r8 | A16 n16 n16 A16 | r16 A16 n16 n16',
      'A8 g16 g16 | r16 A16 g16 g16 | A16 g16 A16 g16 | r16 A8.',
    ] },

  // ---- ADVANCED
  { id: 3, level: 'advanced', name: 'TRIPLET ROLL', bpm: 104,
    note: '16分3連で転がして、拍頭に着地する。',
    bars: ['A8 n24 n24 n24 | A24 n24 n24 A24 n24 n24 | r24 n24 n24 A8 | A8 r8'] },
  { id: 4, level: 'advanced', name: 'FLAM FILL', bpm: 108,
    note: 'フラムで太くした頭と、32分の細かいつなぎ。',
    bars: ['FA8 n16 n16 | FA8 n32 n32 n16 | FA16 n16 r16 n16 | n32 n32 n32 n32 A8'] },
  { id: 'a5', level: 'advanced', name: 'LESSON 25', bpm: 120,
    note: 'ドラッグの基礎ルーディメント「レッスン25」を崩したフレーズ。',
    bars: [
      'DA16 n16 A8 | DA16 n16 A8 | n16 n16 A16 n16 | n16 A16 r8',
      'n8 DA8 | n8 DA8 | n32 n32 n32 n32 n16 n16 | A8 FA8',
    ] },
  { id: 'a3', level: 'advanced', name: 'SWISS ARMY', bpm: 112,
    note: 'スイス・アーミー・トリプレット（フラム＋2打の3連）。ドラッグで締める。',
    bars: [
      'FA24 n24 n24 FA24 n24 n24 | FA24 n24 n24 FA24 n24 n24 | A8 n24 n24 n24 | FA4',
      'n24 n24 A24 A8 | DA8 n16 n16 | FA24 n24 n24 FA24 n24 n24 | A8 r8',
    ] },
  { id: 5, level: 'advanced', name: 'STREET CADENCE', bpm: 116,
    note: 'マーチングのケイデンス。フラム、ドラッグ、ラフが全部出る4小節。',
    bars: [
      'FA8 n16 n16 | A16 n16 n16 n16 | FA8 n8 | DA8 A8',
      'A16 n16 n16 A16 | n16 n16 A16 n16 | FA8 FA8 | DA4',
      'n24 n24 n24 A8 | n24 n24 n24 A8 | FA16 n16 n16 FA16 | n16 n16 FA8',
      'RA8 n16 n16 | A8 n8 | DA8 A16 A16 | FA8 r8',
    ] },
  { id: 6, level: 'advanced', name: 'LINEAR BREAK', bpm: 126,
    note: '裏に食うシンコペーションと32分。休符で息を止める。',
    bars: [
      'A16 r16 n16 A16 | r16 A16 n32 n32 n16 | A16 r16 r16 A16 | n32 n32 n16 A8',
      'r16 A16 A8 | RA8 n16 A16 | n24 n24 n24 n24 n24 A24 | FA8 A8',
    ] },

  // ---- EXTREME
  { id: 'x1', level: 'extreme', name: 'MACHINE GUN', bpm: 132,
    note: '16分の連射に32分のバースト。3連の転がりからフラムで撃ち抜く。',
    bars: [
      'A16 n16 n16 n16 | n32 n32 n16 A16 n16 | A16 n16 n16 A16 | n32 n32 n32 n32 A8',
      'r16 A16 n16 n16 | A16 n16 A16 n16 | n24 n24 n24 A24 n24 n24 | A16 A16 FA8',
    ] },
  { id: 'x3', level: 'extreme', name: 'GHOST RIOT', bpm: 144,
    note: '144 BPM のゴーストノート地獄。小さく速く、アクセントだけ立てる。',
    bars: [
      'A16 g16 g16 g16 | r16 g16 A16 g16 | g16 g16 A16 g16 | r16 A16 g16 g16',
      'g32 g32 g16 A16 g16 | r16 A16 r16 A16 | g16 g16 A8 | A16 A16 A16 r16',
    ] },
  { id: 'x2', level: 'extreme', name: 'DRUM CORPS', bpm: 138,
    note: 'ドラムコー（マーチングバンド）のスネアライン。4小節の装飾音ラッシュ。',
    bars: [
      'FA8 n16 n16 | FA8 n16 n16 | A16 n16 n16 A16 | n16 n16 A8',
      'DA8 n16 n16 | A16 n16 A16 n16 | n24 n24 n24 A24 n24 n24 | A8 r8',
      'FA16 n16 n16 FA16 | n16 n16 FA8 | n32 n32 n16 A16 n16 | n32 n32 n16 A8',
      'RA8 n8 | A16 n16 n16 A16 | n16 A16 n16 A16 | FA8 A8',
    ] },
  { id: 'x4', level: 'extreme', name: 'TRIPLET STORM', bpm: 136,
    note: '136 BPM の16分3連。アクセントが拍をまたいで移動する。',
    bars: [
      'A24 n24 n24 A24 n24 n24 | n24 A24 n24 n24 A24 n24 | n24 n24 A24 n24 n24 A24 | r16 FA16 A8',
      'A24 n24 n24 n24 n24 n24 | A24 n24 n24 n24 n24 n24 | n32 n32 n32 n32 A8 | RA8 A8',
    ] },
  { id: 'x5', level: 'extreme', name: 'BLAST CHAMBER', bpm: 152,
    note: '152 BPM で4小節。16分・32分・3連・装飾音を休みなく。',
    bars: [
      'A16 n16 n16 n16 | A16 n16 n16 n16 | A16 n16 A16 n16 | A16 n16 A16 n16',
      'A16 n16 n16 A16 | n16 n16 A16 n16 | n16 A16 n16 n16 | A8 FA8',
      'r16 A16 n16 A16 | r16 A16 n16 A16 | n32 n32 n16 n32 n32 n16 | A8 r8',
      'DA8 n16 n16 | A16 n16 n16 A16 | n24 n24 n24 n24 n24 n24 | A4',
    ] },

  // 激ムズの最終ステージ
  {
    id: 7, level: 'extreme', name: 'THE GAUNTLET', bpm: 144, final: true, pass: 80,
    note: '144 BPM で8小節。16分主体に休符・アクセント・32分・3連・装飾音を詰め込んだ最終ステージ。',
    bars: [
      'A16 n16 n16 A16 | n16 n16 A16 n16 | n16 A16 n16 n16 | A16 n16 A16 r16',
      'n32 n32 n16 A16 n16 | r16 A16 n16 n16 | A16 r16 n16 A16 | r16 n16 A8',
      'FA16 n16 n16 FA16 | n16 n16 FA8 | DA8 n16 n16 | A16 A16 r8',
      'n24 n24 n24 A24 n24 n24 | A24 n24 n24 A24 n24 n24 | A16 n32 n32 A8 | RA8 A8',
      'r16 A16 n16 n16 | A16 n16 n16 A16 | r16 n16 A16 n16 | n32 n32 n32 n32 A8',
      'A16 r16 A16 n16 | r16 A16 r16 A16 | n16 n16 A16 r16 | FA16 FA16 FA8',
      'n32 n32 n16 n32 n32 n16 | A16 n16 n16 A16 | n24 n24 n24 n24 n24 n24 | A16 r16 A8',
      'RA8 n8 | RA8 n16 n16 | A16 A16 A16 A16 | FA4',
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
            tick, vel: mod.ghost && stage.ghostVel ? stage.ghostVel : mod.v, accent: !!mod.accent, ghost: !!mod.ghost, grace: mod.grace || null,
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
    const sp = Math.min(u.grace === 'flam' ? 34 : 40, (gapPrev * 0.7) / (n + 1));
    for (let k = n; k >= 1; k--) {
      const ms = u.ms - k * sp;
      u.graces.push({ ms, tick: ms / msPerTick });
    }
  });

  // 判定の許容幅：EXACT ±35ms・OFF ±90ms を上限に、隣の音との間の半分に収める（早い側・遅い側で別に）。
  units.forEach((u, i) => {
    const gp = i ? u.ms - units[i - 1].ms : 1e9;
    const gn = i < units.length - 1 ? units[i + 1].ms - u.ms : 1e9;
    // 早い側は前の音との間、遅い側は次の音との間で決める（速い音の直後の長い音が、遅い側まで狭くならないように）
    const side = (g) => {
      const exact = Math.min(35, g * 0.32);
      const good = Math.max(exact, Math.min(90, g * 0.5));
      // 許容幅の外でも OFF として拾う幅：55ms。まばらな音（隣まで遠い）は 120ms まで広げる
      const loose = Math.max(good, 55, Math.min(120, g * 0.32));
      return { exact, good, loose };
    };
    u.early = side(gp);
    u.late = side(gn);
    u.exact = Math.min(u.early.exact, u.late.exact);
    u.good = Math.min(u.early.good, u.late.good);
    u.loose = Math.min(u.early.loose, u.late.loose);
  });

  // 叩いたときに返す音の候補（本体と装飾音を時刻順に並べる）
  const hits = [];
  units.forEach((u) => {
    u.graces.forEach((g) => hits.push({ ms: g.ms, vel: GRACE_VEL, accent: false, grace: true, unit: u.i }));
    hits.push({ ms: u.ms, vel: u.vel, accent: u.accent, ghost: !!u.ghost, grace: false, unit: u.i });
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
    beatMs: 60000 / stage.bpm, durMs: tick * msPerTick, tags: stage.tags ?? (tags.length ? tags : ['STRAIGHT']),
  };
}

// ---- 曲モード
// 音源：魔王魂のショート版を assets/songs/ に同梱（音楽：魔王魂）。ほかの版は遊ぶ人が読み込める。
// 拍と小節は音源から解析して確定した（design/SONG-ANALYSIS.md）：4/4、157.9985 BPM（1拍 379.750ms）、
// 小節の頭は 0.7843 秒＋小節番号×1.51900 秒（0小節目＝曲の頭。ショート版・フル版で共通）。
// サビはフル版の37〜52小節、ショート版の23〜38小節。
// 譜面は原曲のスネアを土台にした：サビは全16小節が2・4拍のバックビートで、8小節ごとの終わりにだけ短いフィルが入る。
export const SONGS = [
  {
    id: 'song-shining-star', level: 'song', song: true, name: 'SHINING STAR', bpm: 158,
    title: 'シャイニングスター', artist: '魔王魂', credit: '音楽：魔王魂', detail: '作詞・作曲：森田交一　歌：詩歩',
    page: 'https://maou.audio/14_shining_star/',
    bundled: ['assets/songs/maou_short_14_shining_star.mp3'],
    beatSec: 0.3797499, bar0Sec: 0.7843,
    // 音源の長さで版を見分け、サビの頭の小節を決める（歌入り・カラオケは同じ長さ・同じ位置）
    versions: [
      { key: 'SHORT', dur: 94.43, chorusBar: 23 },
      { key: 'FULL', dur: 276.56, chorusBar: 37 },
    ],
    // 譜面の0小節目はサビの1小節前（startBar: -1）。サビの歌い出し「シャイニングスター」は
    // その4拍目からの弱起なので、最初の打をそこに置く（design/SONG-ANALYSIS.md「サビの歌い出し」）。
    // 曲はその2小節前（サビの3小節前）から鳴らし、最初の打の直前4拍でカウントする
    startBar: -1, leadInBars: 3, tailSec: 3,
    // 曲の音量。スネア（ゴーストまで）が曲に埋もれないよう下げてある（design/AUDIBILITY.md）
    gain: 0.45,
    // 曲の上ではゴーストを少し強めに（それでもアクセントとの差は保つ）
    ghostVel: 0.42,
    // 合格は 80。ゴーストやフィルを抜くと届かない（ゴースト全抜きで 68、足したゴースト抜きで 76。実プレイ9周目）
    pass: 80,
    note: 'サビの歌い出しから16小節。原曲どおり2・4拍のバックビートが芯。4拍目の前のゴースト、前半・後半の頭のフラム、8小節目と16小節目に広げたフィルを足した。',
    bars: [
      // 原曲のサビ（フル版 37〜52 小節）のスネアを土台に、ノリの範囲で足した。
      // 足した音：各小節の3拍目の最後の16分にゴースト（4拍目のバックビートへの「ため」）、
      // 37・45小節の2拍目をフラム、44・52小節のフィルを原曲の音を含む16分のフィルに広げた
      'r4 | r4 | r4 | A4', // 36：サビの歌い出し（4拍目）。原曲のスネアもここに入る
      'r4 | FA4 | r8. g16 | A4', // 37
      'r4 | A4 | r8. g16 | A4', // 38
      'r4 | A4 | r8. g16 | A4', // 39
      'r4 | A4 | r8. g16 | A4', // 40
      'r4 | A4 | r8. g16 | A4', // 41
      'r4 | A4 | r8. g16 | A4', // 42
      'r4 | A4 | r8. g16 | A8 n8', // 43：4拍目の裏に1打（原曲）
      'r4 | A4 | n16 g16 g16 n16 | g16 g16 A16 n16', // 44：8小節目のフィル（原曲の3拍目・4拍目の裏・16分を含む）
      'r4 | FA4 | r8. g16 | A4', // 45
      'r4 | A4 | r8. g16 | A4', // 46
      'r4 | A8 n8 | r8. g16 | A4', // 47：2拍目の裏に1打（原曲）
      'r4 | A4 | n8. g16 | A4', // 48：3拍目に1打（原曲）
      'r4 | A4 | r8. g16 | A4', // 49
      'r4 | A4 | r8. g16 | A4', // 50
      'r4 | A4 | r8. g16 | A4', // 51
      'r4 | A4 | n16 g16 n16 g16 | A16 n16 A16 n16', // 52：16小節目のフィル（原曲の3拍目・4拍目・裏を含む）
    ],
  },
];
