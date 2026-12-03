// リアルタイム型の試作の音楽：クラブ（124 BPM）のハウスを、場面の BGM と同じ楽器・和音で1曲に組み直したもの。
// フレーズ（cue）は譜面の打の位置で鳴らす。スネアは鳴らさない（叩いた人だけが鳴らす）。
import { kit, voicing, low, CLUB } from './scenebgm.js';
import { BPM } from './rtchart.js';

const beat = 60 / BPM; const s16 = beat / 4;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// 小節ごとに置く。先読みで少しずつ予約する（1曲ぶんを一度に予約しない）
export class RtMusic {
  constructor(ctx, dest, ch, t0, snare) {
    this.ctx = ctx; this.ch = ch; this.t0 = t0; this.snare = snare; this.bar = 0;
    this.g = ctx.createGain(); this.g.connect(dest); this.k = kit(ctx, this.g, 0.62);
    this.timer = setInterval(() => this.pump(), 120); this.pump();
  }
  pump() {
    while (this.bar < this.ch.bars && this.t0 + this.bar * 4 * beat < this.ctx.currentTime + 2.4) this.putBar(this.bar++);
    if (this.bar >= this.ch.bars) { clearInterval(this.timer); this.timer = null; }
  }
  putBar(b) {
    const { k, ch } = this; const sec = ch.sections.find((s) => b >= s.bar && b < s.bar + s.bars); const m = sec.music;
    const bt = this.t0 + b * 4 * beat; const inSec = b - sec.bar; const last = inSec === sec.bars - 1;
    const [root, ints] = CLUB[((b - 2 + 8) % 8)];
    const notes = ch.notes.filter((n) => n.bar === b);
    // ビルドアップの最後の小節は、後ろ2拍を止めてドロップを待つ
    const quiet = m.rise && last ? 2 : 4;
    const fs = voicing(root, ints, 65);
    for (let q = 0; q < quiet; q++) {
      const t = bt + q * beat;
      if (m.kick) k.kick(t, 1, 140, 42, 0.28);
      if (m.hat) k.hat(t + 2 * s16, 0.09, true);
      if (m.hat > 1) { k.hat(t + s16, 0.035); k.hat(t + 3 * s16, 0.035); }
      if (m.tick) { k.hat(t, 0.05); k.hat(t + 2 * s16, 0.03); }
      if (m.bass) {
        k.bass(t + 2 * s16, low(root) * 2, s16 * 1.6, 0.44, 'sawtooth', 1550);
        if (m.bass > 1) k.bass(t + 3 * s16, low(root) * 2, s16 * 0.8, 0.3, 'sawtooth', 1900);
      }
      if (m.rise) for (let s = 0; s < 4; s++) if (inSec >= 2 || s % 2 === 0) k.hat(t + s * s16, 0.03 + 0.02 * inSec);
    }
    if (m.crash && inSec === 0) k.hat(bt, 0.3, true);
    if (m.pad) fs.forEach((f) => k.keys(bt, f, beat * 3.8, m.pad > 1 ? 0.085 : 0.045, 0.9));
    if (m.cue === 'bell' && m.pad) k.bass(bt, low(root) * 2, beat * 3.5, 0.3, 'triangle', 900);
    // 音楽のフレーズ＝譜面の打
    notes.forEach((n, i) => {
      const t = this.t0 + n.beat * beat; const v = n.accent ? 1 : 0.7;
      if (m.cue === 'stab') k.stab(t, fs, s16 * 1.8, (m.rise ? 0.1 : 0.12) * v, 2600 + (m.rise ? inSec * 900 : 0));
      else if (m.cue === 'bell') k.bell(t, fs[i % fs.length] * 2, beat * 0.9, 0.13 * v);
      else if (m.cue === 'lead') { k.stab(t, [fs[0], fs[2 % fs.length]], s16 * 1.6, 0.1 * v, 3800); k.bell(t, hz(69 + [0, 3, 7, 10, 12][(i * 2 + b) % 5]), s16 * 2, 0.07 * v); }
      if (n.flam) this.snare(t - 0.03, 0.3);
    });
  }
  fade(sec) {
    clearInterval(this.timer); const t = this.ctx.currentTime;
    this.g.gain.setValueAtTime(this.g.gain.value, t); this.g.gain.linearRampToValueAtTime(0.0001, t + sec);
    setTimeout(() => this.stop(), sec * 1000 + 100);
  }
  stop() { clearInterval(this.timer); this.k.stop(); try { this.g.disconnect(); } catch (e) { /* 済み */ } }
}
