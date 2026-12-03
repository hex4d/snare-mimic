// リアルタイム試作を Chromium で通して遊ばせる。node run.cjs <URL> <出力先>
const { chromium, devices } = require('playwright');
const fs = require('fs');
const [,, URL_, OUT] = process.argv;
const rnd = (seed) => { let s = seed; const u = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; return () => Math.sqrt(-2 * Math.log(Math.max(1e-9, u()))) * Math.cos(2 * Math.PI * u()); };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const play = async (name, vp, sel, prof, shots) => {
    const ctx = await br.newContext({ ...devices['iPhone 13'], viewport: vp }); const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await pg.goto(URL_); await pg.screenshot({ path: `${OUT}/${name}-menu.png` });
    await pg.locator(sel).tap(); await pg.waitForFunction(() => window.__rt.notes);
    const n = rnd(prof.seed); const jit = await pg.evaluate(() => window.__rt.notes.map((x) => x.ms));
    const plan = jit.map((ms) => ms + prof.bias + n() * prof.jitter);
    await pg.evaluate((plan) => {
      let i = 0; const el = document.getElementById('rtPad'); window.__frames = []; let last = performance.now();
      const f = (t) => { window.__frames.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
      const id = setInterval(() => { const now = window.__rt.now(); if (now == null) return clearInterval(id); while (i < plan.length && plan[i] <= now) { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); i++; } }, 1);
    }, prof.idle ? [] : plan);
    for (const ms of shots) { await pg.waitForFunction((m) => (window.__rt.now() ?? 1e9) > m, ms, { timeout: 120000 }); await pg.screenshot({ path: `${OUT}/${name}-${ms}.png` }); }
    await pg.waitForFunction(() => window.__rt.last, null, { timeout: 120000 }); await pg.waitForTimeout(300); await pg.screenshot({ path: `${OUT}/${name}-result.png` });
    const r = await pg.evaluate(() => ({ score: __rt.last.score, counts: __rt.last.counts, mean: __rt.last.mean, combo: __rt.last.maxCombo, slow: __frames.filter((x) => x > 34).length, frames: __frames.length }));
    console.log(name, JSON.stringify(r), errs.length ? errs : 'no errors'); await ctx.close();
  };
  const A = { width: 390, height: 664 }, B = { width: 320, height: 480 };
  await Promise.all([
    play('track-skilled', A, '#rtStart', { bias: 3, jitter: 9, seed: 7 }, [2000, 8000, 30000, 46000, 60000]),
    play('track-normal-320', B, '#rtStart', { bias: 11, jitter: 20, seed: 8 }, [30000, 47000]),
    play('idle', A, '#rtPractice button:nth-child(1)', { idle: 1, bias: 0, jitter: 0, seed: 1 }, [9000]),
    ...[2, 3, 4, 5].map((k) => play('p' + k, A, `#rtPractice button:nth-child(${k})`, { bias: 11, jitter: 20, seed: k }, [])),
  ]);
  await br.close();
})();
