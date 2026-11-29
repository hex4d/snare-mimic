const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage(); await p.goto('http://127.0.0.1:8765/bgm.html'); await p.waitForTimeout(200);
  const r = await p.evaluate(async () => {
    const { Snare } = await import('./js/audio.js'); const sr = 48000;
    const run = async (viaGame) => { const ctx = new OfflineAudioContext(1, sr, sr); const s = new Snare(); s.ctx = ctx; s.build();
      const b = ctx.createBuffer(1, 1, sr); b.getChannelData(0)[0] = 1; const src = ctx.createBufferSource(); src.buffer = b;
      if (viaGame) src.connect(s.bus); else src.connect(ctx.destination); src.start(0.1);
      const d = (await ctx.startRendering()).getChannelData(0); let k = 0; while (k < d.length && Math.abs(d[k]) < 1e-4) k++; return (k / sr - 0.1) * 1000; };
    return { direct: await run(false), gamePath: await run(true) };
  });
  console.log(JSON.stringify(r)); await b.close(); })();
