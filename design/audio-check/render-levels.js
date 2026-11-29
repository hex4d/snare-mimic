// 強さの段階ごとの打音と、曲モードの譜面の打音・曲を、ゲームと同じ経路でオフラインに書き出す
const { chromium } = require('playwright'); const fs = require('fs');
const out = process.argv[2];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/bgm.html'); await p.waitForTimeout(300);
  const res = await p.evaluate(async () => {
    const { Snare } = await import('./js/audio.js');
    const { SONGS, compile } = await import('./js/phrases.js');
    const sr = 44100;
    const wav = (bufs, n) => { // mono 16bit
      const dv = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) { let s = 0; for (const x of bufs) s += x[i] || 0; dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true); }
      let str = ''; const u8 = new Uint8Array(dv.buffer); for (let i = 0; i < u8.length; i += 0x8000) str += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(str);
    };
    const render = async (sec, fn) => {
      const ctx = new OfflineAudioContext(2, Math.ceil(sr * sec), sr);
      const s = new Snare(); s.ctx = ctx; s.build(); fn(s, ctx);
      const buf = await ctx.startRendering(); const L = buf.getChannelData(0), R = buf.getChannelData(1);
      const m = new Float32Array(L.length); for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) / 2; return m;
    };
    // 1. 段階ごと（1 秒おき、各 3 回）：ゴースト 0.3、装飾音 0.34、通常 0.72、アクセント 1.0（accent）
    const levels = [['ghost', 0.3, false], ['grace', 0.34, false], ['normal', 0.72, false], ['accent', 1, true]];
    const lv = await render(levels.length * 3 + 1, (s) => levels.forEach(([, v, a], k) => { for (let j = 0; j < 3; j++) s.hit(0.5 + k * 3 + j, v, s.bus, a); }));
    // 2. 曲モードの譜面（お手本の鳴らし方：装飾音 0.34、本体 vel）
    const ph = compile(SONGS[0]);
    const dur = ph.durMs / 1000 + 1;
    const chart = await render(dur, (s) => ph.units.forEach((u) => { u.graces.forEach((g) => s.hit(0.5 + g.ms / 1000, 0.34, s.bus)); s.hit(0.5 + u.ms / 1000, u.vel, s.bus, u.accent); }));
    // 3. 曲（同梱ショート版）の同じ区間、ゲームと同じゲイン 0.85
    const ab = await (await fetch(ph.bundled[0])).arrayBuffer();
    const tmp = new OfflineAudioContext(2, sr, sr); const song = await tmp.decodeAudioData(ab);
    const start = ph.bar0Sec + (ph.versions[0].chorusBar + ph.startBar) * 4 * ph.beatSec;
    const sctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
    const src = sctx.createBufferSource(); src.buffer = song; const g = sctx.createGain(); g.gain.value = ph.gain || 0.85;
    src.connect(g).connect(sctx.destination); src.start(0.5, start);
    const sb = await sctx.startRendering(); const sm = new Float32Array(sb.length); const L = sb.getChannelData(0), R = sb.getChannelData(1); for (let i = 0; i < L.length; i++) sm[i] = (L[i] + R[i]) / 2;
    return { lv: wav([lv], lv.length), chart: wav([chart], chart.length), song: wav([sm], sm.length),
      units: ph.units.map((u) => ({ ms: u.ms, vel: u.vel, accent: !!u.accent, ghost: !!u.ghost, graces: u.graces.length, pos: u.pos })) };
  });
  for (const k of ['lv', 'chart', 'song']) fs.writeFileSync(`${out}/${k}.wav`, Buffer.from(res[k], 'base64'));
  fs.writeFileSync(`${out}/units.json`, JSON.stringify(res.units));
  console.log('ok', errs.join('|') || 'no errors'); await b.close();
})();
