// 場面 BGM のコード作曲（試作1号：カフェの裏・ボッサ／ジャズ）。
// コード進行・ベース・ギターのコンピング・ブラシ・鍵盤・メロディをコードで書き、Web Audio のシンセで鳴らす。
// 音はすべて拍の格子の上に置く（ずれは 0）。ファイルは使わない。
//
//   const stop = cafeBossa.play(ctx, dest, t0, { bpm: 120, loops: 1 })
//   t0 は1小節目の頭の ctx 時刻。戻り値を呼ぶと止まる。

const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const m = (name, oct) => 12 * (oct + 1) + NOTE[name];

// 16小節（120 BPM で 32 秒）。1小節に1〜2個のコード：[拍, ルート, 構成音（ルートからの半音）]
const MAJ9 = [4, 7, 11, 14], MIN9 = [3, 7, 10, 14], DOM13 = [4, 10, 14, 21], DOM7b9 = [4, 10, 13], M7b5 = [3, 6, 10];
const CHORDS = [
  [[0, 'D', MIN9]], [[0, 'G', DOM13]], [[0, 'C', MAJ9]], [[0, 'C', MAJ9]],
  [[0, 'E', M7b5], [2, 'A', DOM7b9]], [[0, 'D', MIN9]], [[0, 'F', [3, 7, 10, 14]]], [[0, 'Bb', DOM13]],
  [[0, 'E', [3, 7, 10, 14]]], [[0, 'A', DOM7b9]], [[0, 'D', MIN9]], [[0, 'G', DOM13]],
  [[0, 'C', MAJ9], [2, 'A', [3, 7, 10, 14]]], [[0, 'D', MIN9], [2, 'G', DOM13]], [[0, 'C', MAJ9]], [[0, 'D', [3, 7, 10, 14]], [2, 'G', DOM7b9]],
];
// メロディ：[小節, 拍（8分単位 0〜7）, 長さ（8分）, 音]
const MEL = [
  [0, 1, 2, m('A', 4)], [0, 3, 1, m('F', 4)], [0, 4, 3, m('E', 4)], [1, 0, 1, m('D', 4)], [1, 1, 2, m('F', 4)], [1, 3, 4, m('E', 4)],
  [2, 1, 2, m('G', 4)], [2, 3, 1, m('E', 4)], [2, 4, 4, m('D', 4)], [3, 2, 1, m('B', 3)], [3, 3, 5, m('C', 4)],
  [4, 1, 2, m('D', 4)], [4, 3, 1, m('E', 4)], [4, 4, 2, m('G', 4)], [4, 6, 2, m('C#', 4)], [5, 0, 1, m('D', 4)], [5, 1, 2, m('F', 4)], [5, 3, 4, m('A', 4)],
  [6, 1, 2, m('G', 4)], [6, 3, 1, m('Ab', 4)], [6, 4, 3, m('G', 4)], [7, 1, 2, m('F', 4)], [7, 3, 4, m('D', 4)],
  [8, 1, 2, m('G', 4)], [8, 3, 1, m('F', 4)], [8, 4, 3, m('D', 4)], [9, 0, 1, m('C#', 4)], [9, 1, 2, m('E', 4)], [9, 3, 4, m('G', 4)],
  [10, 1, 2, m('F', 4)], [10, 3, 1, m('E', 4)], [10, 4, 4, m('C', 4)], [11, 1, 2, m('B', 3)], [11, 3, 1, m('D', 4)], [11, 4, 3, m('F', 4)],
  [12, 1, 2, m('E', 4)], [12, 3, 5, m('G', 4)], [13, 1, 2, m('F', 4)], [13, 3, 1, m('A', 4)], [13, 4, 3, m('B', 4)],
  [14, 0, 6, m('C', 5)], [15, 2, 1, m('A', 4)], [15, 3, 1, m('F', 4)], [15, 4, 2, m('D', 4)], [15, 6, 2, m('B', 3)],
];
// ボッサのギターの刻み（2小節で一周、8分単位）。ベースは1・3拍（3拍目の前に8分の先取り）
const COMP = [[0, 2, 3, 5, 6], [1, 2, 4, 5, 7]];

function chordAt(bar, beat) {
  const list = CHORDS[bar % CHORDS.length];
  let c = list[0];
  for (const x of list) if (x[0] <= beat) c = x;
  return { root: NOTE[c[1]], ints: c[2] };
}

function noiseBuffer(ctx) {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export const cafeBossa = {
  name: 'カフェの裏（ボッサ）',
  bars: CHORDS.length,
  // rim：2・4拍のクロススティック、comp：ギターの刻み（2小節周期）、bars：鳴らす小節数（省くと loops 周）
  // phone：スマホ向けの場面版。compAccents：そのうち強く弾くギターの位置（2小節周期）
  play(ctx, dest, t0, { bpm = 120, loops = 1, gain = 0.5, rim: withRim = true, comp = COMP, phone = false, compAccents, bars } = {}) {
    const beat = 60 / bpm, e8 = beat / 2, barSec = beat * 4;
    const out = ctx.createGain();
    out.gain.value = gain;
    // 室内の小さな響き（短いディレイ2本）
    const wet = ctx.createGain(); wet.gain.value = 0.16;
    const d1 = ctx.createDelay(); d1.delayTime.value = 0.083;
    const d2 = ctx.createDelay(); d2.delayTime.value = 0.131;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    out.connect(dest); out.connect(lp); lp.connect(d1); lp.connect(d2); d1.connect(wet); d2.connect(wet); wet.connect(dest);
    const noise = noiseBuffer(ctx);
    const nodes = [];
    const keep = (n) => { nodes.push(n); return n; };

    // ナイロンギター風：三角波＋ノコギリ波をローパスで丸め、速く減衰
    function pluck(t, f, v, len = 0.9) {
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass';
      flt.frequency.setValueAtTime(phone ? Math.min(5800, f * 10) : Math.min(5200, f * 7), t);
      flt.frequency.exponentialRampToValueAtTime(Math.max(400, f * 1.5), t + len * 0.6);
      for (const [type, k] of [['triangle', 1], ['sawtooth', phone ? 0.4 : 0.25]]) {
        const o = keep(ctx.createOscillator()); o.type = type; o.frequency.value = f;
        const og = ctx.createGain(); og.gain.value = k; o.connect(og); og.connect(flt);
        o.start(t); o.stop(t + len + 0.05);
      }
      flt.connect(g); g.connect(out);
    }
    // ウッドベース風：サインに倍音を少し、指で弾いたアタック
    function bass(t, f, len) {
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(phone ? 0.36 : 0.55, t + 0.012);
      g.gain.exponentialRampToValueAtTime(phone ? 0.15 : 0.18, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      const partials = phone ? [[1, 1], [2, 0.25], [3, 0.14], [6, 0.1]] : [[1, 1], [2, 0.18]];
      for (const [mul, k] of partials) {
        const o = keep(ctx.createOscillator()); o.type = 'sine'; o.frequency.value = f * mul;
        const og = ctx.createGain(); og.gain.value = k; o.connect(og); og.connect(g); o.start(t); o.stop(t + len + 0.05);
      }
      g.connect(out);
    }
    // ローズ風の鍵盤：FM（変調の深さが減っていく）
    function keys(t, f, v, len) {
      const car = keep(ctx.createOscillator()); car.frequency.value = f;
      const mod = keep(ctx.createOscillator()); mod.frequency.value = f * 1;
      const mg = ctx.createGain(); mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.6);
      mod.connect(mg); mg.connect(car.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      car.connect(g); g.connect(out);
      car.start(t); mod.start(t); car.stop(t + len + 0.05); mod.stop(t + len + 0.05);
    }
    // ブラシ：帯域ノイズ。スウィープ（長い）とタップ（短い）
    function brush(t, v, len, freq) {
      const s = keep(ctx.createBufferSource()); s.buffer = noise;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.7;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, len / 3)); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      s.connect(bp); bp.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02);
    }
    // リムの音（ボッサのクロススティック）
    function rim(t, v) {
      const o = keep(ctx.createOscillator()); o.type = 'square'; o.frequency.value = 1700;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 3;
      const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      o.connect(bp); bp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.06);
    }

    const total = bars ?? CHORDS.length * loops;
    for (let b = 0; b < total; b++) {
      const bt = t0 + b * barSec;
      const bar = b % CHORDS.length;
      // ベース：1拍目にルート、3拍目に5度（3拍目でコードが変わればそのルート）。どちらも付点4分。
      // 2拍目と4拍目の裏に8分の経過音（次の音への先取り）は入れない素直な形
      const c1 = chordAt(bar, 0), c3 = chordAt(bar, 2);
      const low = (pc) => 28 + ((pc - 4 + 12) % 12); // E1〜D#2
      const fifth = (pc) => { const n = low(pc) + 7; return n > 40 ? n - 12 : n; };
      bass(bt, hz(low(c1.root)), beat * 1.45);
      bass(bt + beat * 2, hz(c3.root === c1.root ? fifth(c1.root) : low(c3.root)), beat * 1.45);
      // ギター：2小節周期の刻み。コードの構成音を試聴版は G3、場面版は C4 から並べる
      for (const s of comp[b % 2]) {
        const c = chordAt(bar, s / 2);
        const t = bt + s * e8;
        const strong = compAccents?.[b % 2].includes(s) ?? true;
        const v = phone ? (strong ? 0.20 : 0.12) : 0.09;
        const base = phone ? 60 : 55;
        c.ints.slice(0, 4).forEach((iv, k) => pluck(t + k * 0.007, hz(base + ((c.root + iv - base + 120) % 12)), v, 0.5));
      }
      // 鍵盤：小節の頭に柔らかく和音（2小節に1回、長め）
      if (b % 2 === 0) {
        const c = chordAt(bar, 0);
        const strum = phone ? 0.009 : 0.012;
        const base = phone ? 72 : 60;
        c.ints.forEach((iv, k) => keys(bt + strum * k, hz(base + ((c.root + iv) % 12)), phone ? 0.070 : 0.05, barSec * 1.8));
      }
      // ブラシ：8分のスウィープとタップ、2・4拍にクロススティック
      for (let s = 0; s < 8; s++) brush(bt + s * e8, s % 2 ? 0.05 : 0.08, e8 * 0.9, 5200);
      brush(bt, 0.06, beat * 1.9, 2600); brush(bt + beat * 2, 0.06, beat * 1.9, 2600);
      if (withRim) { rim(bt + beat * 1, 0.11); rim(bt + beat * 3, 0.09); }
      // メロディ（鍵盤の音色で少し前へ）
      for (const [mb, p, len, note] of MEL) if (mb === bar) keys(bt + p * e8, hz(note), phone ? 0.16 : 0.11, len * e8 * 1.05 + 0.15);
    }
    return () => {
      for (const n of nodes) { try { n.stop(); } catch (e) { /* 済み */ } }
      try { out.disconnect(); wet.disconnect(); } catch (e) { /* 済み */ }
    };
  },
};
