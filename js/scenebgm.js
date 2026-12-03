// 場面ごとの BGM（コード作曲、Web Audio のシンセ）。その場で流れていそうな音楽を、スネア抜きで鳴らす。
// スネアはプレイヤー（とお手本）が叩くので、BGM の打楽器はキック・ハットなどだけにする。
// 音はすべて拍の格子の上に置く（ハネるものは8分3連の格子）。
//
//   const stop = SCENE_BGM.super.play(ctx, dest, t0, { bpm, bars })
//   t0 は1小節目の頭の ctx 時刻、bars は鳴らす小節数。戻り値を呼ぶと止まる。
import { cafeBossa } from './bgm.js';

const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const MAJ7 = [0, 4, 7, 11], MIN7 = [0, 3, 7, 10], DOM7 = [0, 4, 7, 10], MIN9 = [0, 3, 7, 10, 14], MAJ9 = [0, 4, 7, 11, 14], DOM9 = [0, 4, 10, 14];

export function kit(ctx, dest, gain) {
  const out = ctx.createGain();
  out.gain.value = gain;
  out.connect(dest);
  const nodes = [];
  const keep = (n) => { nodes.push(n); return n; };
  const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const env = (g, t, a, v, len) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + len); };
  const k = {
    out,
    stop() { for (const n of nodes) { try { n.stop(); } catch (e) { /* 済み */ } } try { out.disconnect(); } catch (e) { /* 済み */ } },
    // キック：低い胴に短い有音程のクリックを重ねる
    kick(t, v = 0.9, f0 = 120, f1 = 45, len = 0.32) {
      const o = keep(ctx.createOscillator()); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.09);
      const g = ctx.createGain(); env(g, t, 0.003, v * 0.52, len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
      const click = keep(ctx.createOscillator());
      click.frequency.setValueAtTime(2400, t);
      click.frequency.exponentialRampToValueAtTime(1150, t + 0.012);
      const attack = ctx.createGain();
      env(attack, t, 0.001, v * 0.24, 0.018);
      click.connect(attack).connect(out);
      click.start(t); click.stop(t + 0.020);
    },
    // ハット：高域のノイズ。open は長め
    hat(t, v = 0.12, open = false) {
      const s = keep(ctx.createBufferSource()); s.buffer = nb;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = open ? 5200 : 6400;
      const g = ctx.createGain(); const len = open ? 0.2 : 0.045; env(g, t, 0.002, v, len);
      s.connect(hp).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02);
    },
    // シェイカー（ボッサ・lo-fi 用の柔らかいノイズ）
    shaker(t, v = 0.05) {
      const s = keep(ctx.createBufferSource()); s.buffer = nb;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 6000; bp.Q.value = 1.2;
      const g = ctx.createGain(); env(g, t, 0.01, v, 0.07); s.connect(bp).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + 0.09);
    },
    // ベース：低い基音と、ローパスで丸めた上のオクターブ
    bass(t, f, len, v = 0.45, type = 'triangle', cut = 1550) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut;
      const g = ctx.createGain(); env(g, t, 0.008, v, len); lp.connect(g).connect(out);
      for (const [ratio, waveform, level] of [[1, type, 0.7], [2, 'sawtooth', 0.4]]) {
        const o = keep(ctx.createOscillator()); o.type = waveform; o.frequency.value = f * ratio;
        const layer = ctx.createGain(); layer.gain.value = level;
        o.connect(layer).connect(lp); o.start(t); o.stop(t + len + 0.02);
      }
    },
    // エレピ（FM）
    keys(t, f, len, v = 0.05, bright = 1.2) {
      const car = keep(ctx.createOscillator()); car.frequency.value = f;
      const mod = keep(ctx.createOscillator()); mod.frequency.value = f;
      const mg = ctx.createGain(); mg.gain.setValueAtTime(f * bright, t); mg.gain.exponentialRampToValueAtTime(f * 0.04, t + 0.5);
      mod.connect(mg).connect(car.frequency);
      const g = ctx.createGain(); env(g, t, 0.008, v, len); car.connect(g).connect(out);
      car.start(t); mod.start(t); car.stop(t + len + 0.02); mod.stop(t + len + 0.02);
    },
    // シンセの和音（ハウスのスタブ）：鋸歯2本をずらしてローパス
    stab(t, fs, len, v = 0.035, cut = 2200) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(cut, t); lp.frequency.exponentialRampToValueAtTime(cut * 0.35, t + len);
      const g = ctx.createGain(); env(g, t, 0.004, v, len); lp.connect(g).connect(out);
      for (const f of fs) for (const d of [-6, 6]) {
        const o = keep(ctx.createOscillator()); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + len + 0.02);
      }
    },
    // 鉄琴風のメロディ（店内 BGM）
    bell(t, f, len, v = 0.05) {
      const o = keep(ctx.createOscillator()); o.type = 'sine'; o.frequency.value = f;
      const o2 = keep(ctx.createOscillator()); o2.type = 'sine'; o2.frequency.value = f * 3.01;
      const g = ctx.createGain(); env(g, t, 0.004, v, len); const g2 = ctx.createGain(); g2.gain.value = 0.18;
      o.connect(g); o2.connect(g2).connect(g); g.connect(out); o.start(t); o2.start(t); o.stop(t + len + 0.02); o2.stop(t + len + 0.02);
    },
    // レコードのノイズ（lo-fi）：小さなプチプチ
    crackle(t, len) {
      const s = keep(ctx.createBufferSource()); s.buffer = nb; s.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000; bp.Q.value = 0.5;
      const g = ctx.createGain(); g.gain.value = 0.012; s.connect(bp).connect(g).connect(out); s.start(t); s.stop(t + len);
    },
  };
  return k;
}
const chordAt = (prog, bar) => prog[bar % prog.length];
export const voicing = (root, ints, base) => ints.map((iv) => hz(base + ((NOTE[root] + iv - (base % 12) + 120) % 12) + (iv >= 12 ? 12 : 0)));
export const low = (root) => hz(28 + ((NOTE[root] - 4 + 12) % 12)); // E1〜D#2

// ---- スーパーの売り場：店内 BGM 風の軽いシティポップ（8小節）
const SUPER = [['F', MAJ9], ['E', MIN7], ['D', MIN9], ['C', MAJ7], ['Bb', MAJ7], ['A', MIN7], ['G', MIN7], ['C', DOM9]];
const SUPER_MEL = [[0, 2, 2, 77], [0, 4, 4, 76], [1, 0, 2, 74], [1, 2, 6, 72], [2, 2, 2, 74], [2, 4, 2, 77], [2, 6, 2, 81], [3, 0, 8, 79],
  [4, 2, 2, 77], [4, 4, 4, 74], [5, 0, 2, 72], [5, 2, 6, 76], [6, 2, 2, 74], [6, 4, 2, 72], [6, 6, 2, 70], [7, 0, 8, 72]];
const superPop = {
  name: 'スーパーの店内 BGM（シティポップ）',
  play(ctx, dest, t0, { bpm = 112, bars = 8, gain = 0.62 } = {}) {
    const k = kit(ctx, dest, gain); const beat = 60 / bpm, e8 = beat / 2;
    for (let b = 0; b < bars; b++) {
      const bt = t0 + b * 4 * beat; const [root, ints] = chordAt(SUPER, b);
      [0, 2.5].forEach((x) => k.kick(bt + x * beat, 0.8));
      k.kick(bt + 2 * beat, 0.7);
      for (let s = 0; s < 8; s++) k.hat(bt + s * e8, s % 2 ? 0.06 : 0.1);
      // ベース：8分のルート、4拍目の裏で次へ
      for (let s = 0; s < 8; s++) k.bass(bt + s * e8, low(root) * (s === 7 ? 1.5 : 1), e8 * 0.9, 0.38);
      // エレピ：1拍目と2拍目の裏に和音
      voicing(root, ints, 67).forEach((f) => {
        k.keys(bt, f, beat * 1.4, 0.11, 1.55);
        k.keys(bt + 1.5 * beat, f, beat * 1.8, 0.095, 1.55);
      });
      for (const [mb, p, len, n] of SUPER_MEL) if (mb === b % 8) k.bell(bt + p * e8, hz(n), len * e8, 0.14);
    }
    return () => k.stop();
  },
};

// ---- クラブ：ハウス（四つ打ち、裏のオープンハット、ベースは裏、スタブ）（8小節）
export const CLUB = [['A', MIN7], ['A', MIN7], ['F', MAJ7], ['F', MAJ7], ['D', MIN7], ['D', MIN7], ['E', MIN7], ['E', DOM7]];
const clubHouse = {
  name: 'クラブのハウス',
  play(ctx, dest, t0, { bpm = 124, bars = 8, gain = 0.66 } = {}) {
    const k = kit(ctx, dest, gain); const beat = 60 / bpm, s16 = beat / 4;
    for (let b = 0; b < bars; b++) {
      const bt = t0 + b * 4 * beat; const [root, ints] = chordAt(CLUB, b);
      for (let q = 0; q < 4; q++) {
        k.kick(bt + q * beat, 1, 140, 42, 0.28);
        k.hat(bt + q * beat + 2 * s16, 0.09, true);
        k.hat(bt + q * beat + s16, 0.035); k.hat(bt + q * beat + 3 * s16, 0.035);
        k.bass(bt + q * beat + 2 * s16, low(root) * 2, s16 * 1.6, 0.47, 'sawtooth', 1550);
      }
      // スタブ：1拍目の裏の16分と3拍目の裏
      const fs = voicing(root, ints, 65);
      [3, 10].forEach((x) => k.stab(bt + x * s16, fs, s16 * 2.5, 0.18, 3500));
    }
    return () => k.stop();
  },
};

// ---- 牛丼屋の路地裏：lo-fi ヒップホップ（ハネ＝8分3連の後ろ、4小節）
const LOFI = [['D', MIN9], ['G', DOM9], ['C', MAJ9], ['A', MIN7]];
const lofi = {
  name: '路地裏の lo-fi',
  play(ctx, dest, t0, { bpm = 84, bars = 4, gain = 0.63 } = {}) {
    const k = kit(ctx, dest, gain); const beat = 60 / bpm, sw = beat * 2 / 3; // ハネた裏（8分3連の3つ目）
    k.crackle(t0, bars * 4 * beat + 0.5);
    for (let b = 0; b < bars; b++) {
      const bt = t0 + b * 4 * beat; const [root, ints] = chordAt(LOFI, b);
      // キック：1拍目、2拍目のハネた裏、3拍目のハネた裏
      [[0, 0.8], [beat + sw, 0.55], [2 * beat + sw, 0.7]].forEach(([x, v]) => k.kick(bt + x, v, 95, 42, 0.35));
      for (let q = 0; q < 4; q++) { k.hat(bt + q * beat, 0.05); k.hat(bt + q * beat + sw, 0.035); }
      // ベース：ゆったり
      k.bass(bt, low(root), beat * 1.8, 0.4, 'sine'); k.bass(bt + 2 * beat + sw, low(root) * 1.5, beat * 1.2, 0.3, 'sine');
      // 鍵盤：くぐもらせた和音を1拍目とハネた2拍目の裏
      voicing(root, ints, 65).forEach((f, i) => {
        const strum = i * 0.006;
        k.keys(bt + strum, f, beat * 1.6, 0.165, 0.9);
        k.keys(bt + beat + sw + strum, f, beat * 1.4, 0.135, 0.9);
      });
    }
    return () => k.stop();
  },
};

// ---- カフェの裏：ボッサ（試作1号の流用。2・4拍のクロススティックは外し、ギターの刻みをクラーベに寄せる）
const clave = [[0, 3, 4, 6], [2, 3, 5, 7]];
const claveAccents = [[0, 3, 6], [2, 5]];
const cafe = {
  name: 'カフェの裏のボッサ',
  play(ctx, dest, t0, { bpm = 124, bars = 16, gain = 0.56 } = {}) {
    return cafeBossa.play(ctx, dest, t0, { bpm, bars, gain, rim: false, comp: clave, phone: true, compAccents: claveAccents });
  },
};

// ---- 音声ファイルのループ（生成曲など。design/PIPELINE.md の C）。コード作曲の BGM と同じ呼び方で鳴る。
// 音源の bar0Sec から loopBars 小節をサンプル単位で切ってくり返す（WAV など長さがそろう形で用意する）。
// 鳴らす前に load(ctx) で読み込んでおく（play は同期で呼ばれる）。読み込み前・失敗時は鳴らさない。
export function fileLoop({ name, url, bpm, bar0Sec = 0, loopBars, gain = 0.5 }) {
  let buffer = null; let loading = null;
  return {
    name, url, bpm, kind: 'file',
    get ready() { return !!buffer; },
    useBuffer(b) { buffer = b; },
    load(ctx) {
      if (buffer) return Promise.resolve(buffer);
      if (!loading) loading = fetch(url).then((r) => r.arrayBuffer()).then((ab) => ctx.decodeAudioData(ab)).then((b) => { buffer = b; return b; })
        .catch((e) => { loading = null; throw e; });
      return loading;
    },
    play(ctx, dest, t0, { bpm: b = bpm, bars = loopBars } = {}) {
      if (!buffer) return () => {};
      const bar = (4 * 60) / bpm;
      const s = ctx.createBufferSource(); s.buffer = buffer;
      s.loop = true; s.loopStart = bar0Sec; s.loopEnd = bar0Sec + loopBars * bar;
      // 場面のステージの BPM と音源の BPM がちがうときは、再生の速さで合わせる（音程も変わる）
      s.playbackRate.value = b / bpm;
      const g = ctx.createGain(); g.gain.value = gain; s.connect(g).connect(dest);
      s.start(t0, bar0Sec); s.stop(t0 + (bars * bar * bpm) / b - 0.5 / ctx.sampleRate); // 次の小節頭の1サンプルを鳴らさない
      return () => { try { s.stop(); } catch (e) { /* 済み */ } try { g.disconnect(); } catch (e) { /* 済み */ } };
    },
  };
}

// BGM の実体の一覧。場面は js/scenes.js の bgm（この一覧の名前）で引く。差し替えるときは、ここに足して場面の bgm を書き換える
export const SCENE_BGM = { super: superPop, club: clubHouse, gyudon: lofi, cafe };
