// Web Audio でスネアを合成する。サンプルは使わない。
export const AMP_FLOOR = 0.26;
export const CRACK_FLOOR = 0.26;
// 強さ（vel）で音量だけでなく、明るさ・余韻・アタックの鋭さも変える。
export class Snare {
  constructor() {
    this.ctx = null;
  }

  async unlock() {
    if (!this.ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* 対応していない端末 */ }
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.build();
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
    // iOS で経路を確実に起こすため、無音を1回鳴らす
    const b = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
    const src = this.ctx.createBufferSource();
    src.buffer = b;
    src.connect(this.ctx.destination);
    src.start();
  }

  build() {
    const c = this.ctx;
    const sr = c.sampleRate;
    const len = Math.floor(sr * 1);
    this.noise = c.createBuffer(1, len, sr);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -5;
    this.comp.ratio.value = 3;
    this.comp.attack.value = 0.002;
    this.comp.release.value = 0.12;
    this.out = c.createGain();
    this.out.gain.value = 0.8;
    this.comp.connect(this.out).connect(c.destination);

    // 小さな部屋の響き
    const irLen = Math.floor(sr * 0.7);
    const ir = c.createBuffer(2, irLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const x = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    this.verbSend = c.createGain();
    this.verbSend.gain.value = 0.16;
    this.verbSend.connect(this.verb).connect(this.comp);

    this.bus = this.newBus();
  }

  newBus() {
    const g = this.ctx.createGain();
    g.connect(this.comp);
    g.connect(this.verbSend);
    return g;
  }

  // 出力までの遅れ（秒）。聞こえた時刻とタップの時刻を合わせるのに使う。
  latency() {
    const c = this.ctx;
    if (!c) return 0;
    return (c.outputLatency || 0) + (c.baseLatency || 0);
  }

  hit(t, vel = 0.72, dest = this.bus, accent = false) {
    const c = this.ctx;
    t = Math.max(t, c.currentTime);
    const v = Math.max(0.05, Math.min(1.15, vel));
    // 小さい音にも下限を設ける（ゴーストがスマホのスピーカーで消えないように。design/AUDIBILITY.md）
    const amp = AMP_FLOOR + (1 - AMP_FLOOR) * Math.pow(v, 1.35);

    // スナッピー（響き線）：ノイズ
    const n = c.createBufferSource();
    n.buffer = this.noise;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100 - v * 450;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600 + v * 8500;
    const ng = c.createGain();
    const dec = 0.09 + v * 0.16 + (accent ? 0.04 : 0);
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.85 * amp, t + 0.0015);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    n.connect(hp).connect(lp).connect(ng).connect(dest);
    n.start(t, Math.random() * 0.5, dec + 0.05);

    // 胴鳴り：音程が少し下がる三角波を2つ
    [[238, 172, 0.75], [342, 290, 0.32]].forEach(([f0, f1, g0]) => {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f0 * (0.98 + Math.random() * 0.04), t);
      o.frequency.exponentialRampToValueAtTime(f1, t + 0.06);
      const og = c.createGain();
      const od = 0.06 + v * 0.06;
      og.gain.setValueAtTime(0.0001, t);
      og.gain.linearRampToValueAtTime(g0 * amp, t + 0.001);
      og.gain.exponentialRampToValueAtTime(0.0001, t + od);
      o.connect(og).connect(dest);
      o.start(t);
      o.stop(t + od + 0.02);
    });

    // アタックのクラック：強く叩いたときほど鋭く
    const k = c.createBufferSource();
    k.buffer = this.noise;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3800 + v * 1800;
    bp.Q.value = 0.9;
    const kg = c.createGain();
    kg.gain.setValueAtTime(0.0001, t);
    kg.gain.linearRampToValueAtTime(0.9 * (CRACK_FLOOR + (1 - CRACK_FLOOR) * v * v) * (accent ? 1.25 : 1), t + 0.0008);
    kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
    k.connect(bp).connect(kg).connect(dest);
    k.start(t, Math.random() * 0.5, 0.04);
  }

  // カウントインのクリック（スネアと混ざらない乾いたリム風の音）
  click(t, strong = false, dest = this.bus, gain = 0.32) {
    const c = this.ctx;
    t = Math.max(t, c.currentTime);
    const o = c.createOscillator();
    o.type = 'square';
    o.frequency.value = strong ? 1850 : 1350;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = strong ? 1850 : 1350;
    bp.Q.value = 6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    o.connect(bp).connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.05);
  }
}
