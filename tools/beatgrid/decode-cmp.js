// ブラウザ（Chromium）の decodeAudioData で同梱 mp3 を読み、先頭 40 秒をモノラル wav で書き出す
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:8765/bgm.html'); await p.waitForTimeout(200);
  const r = await p.evaluate(async () => {
    const ab = await (await fetch('assets/songs/maou_short_14_shining_star.mp3')).arrayBuffer();
    const out = {};
    for (const sr of [44100, 48000]) {
      const ctx = new OfflineAudioContext(2, sr, sr); const buf = await ctx.decodeAudioData(ab.slice(0));
      const n = Math.floor(40 * sr), L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
      const dv = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (L[i] + R[i]) / 2)) * 32767, true);
      let s = ''; const u8 = new Uint8Array(dv.buffer); for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      out[sr] = { b64: btoa(s), dur: buf.duration, len: buf.length };
    }
    return out;
  });
  for (const sr of Object.keys(r)) { fs.writeFileSync(`${process.argv[2]}/chrome-${sr}.wav`, Buffer.from(r[sr].b64, 'base64')); console.log(sr, 'dur', r[sr].dur, 'len', r[sr].len); }
  await b.close(); })();
