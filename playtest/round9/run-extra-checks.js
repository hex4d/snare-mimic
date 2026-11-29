const { chromium, devices } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function randNorm(rng) {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// Variant of normal profile where 158 BPM 16th notes (gap <= 105ms) use fastJitter=27, dropFastProb=0.12
function generateFast16thNormalTaps(ph, seed) {
  const rng = makeRng(seed);
  const cfg = { bias: 11, jitter: 20, fastJitter: 27, fastBias: 14, dropGraceProb: 0.35, dropFastProb: 0.12, extraProb: 0.02, minGapMs: 52, wobbleAmp: 9 };
  const rawTaps = [];
  for (let i = 0; i < ph.units.length; i++) {
    const u = ph.units[i];
    const prevGap = i > 0 ? u.ms - ph.units[i - 1].ms : 1e9;
    const nextGap = i < ph.units.length - 1 ? ph.units[i + 1].ms - u.ms : 1e9;
    const isFast = u.div === '32nd' || Math.min(prevGap, nextGap) <= 105;
    if (isFast && rng() < cfg.dropFastProb) continue;
    const wobble = Math.sin((u.ms / 1500) * Math.PI) * cfg.wobbleAmp;
    const jit = isFast ? cfg.fastJitter : cfg.jitter;
    const bias = isFast ? cfg.fastBias : cfg.bias;
    const mainMs = u.ms + bias + wobble + randNorm(rng) * jit;
    if (u.graces && u.graces.length > 0 && rng() >= cfg.dropGraceProb) {
      const sp = Math.max(cfg.minGapMs, 30 + randNorm(rng) * 5);
      rawTaps.push(mainMs - sp);
    }
    rawTaps.push(mainMs);
    if (rng() < cfg.extraProb) rawTaps.push(mainMs + 85 + rng() * 60);
  }
  rawTaps.sort((a, b) => a - b);
  const taps = [];
  for (const t of rawTaps) {
    if (taps.length === 0 || t - taps[taps.length - 1] >= Math.min(28, cfg.minGapMs * 0.7)) taps.push(t);
  }
  return taps;
}

async function openSong(page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const isIntro = await page.evaluate(() => document.getElementById('intro').classList.contains('active'));
  if (isIntro) {
    await page.locator('#introSkip').tap();
    await page.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run, null, { timeout: 15000 });
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'), null, { timeout: 10000 });
  }
  await page.locator('.level-tab[data-level="song"]').tap();
  await page.waitForFunction(() => !document.getElementById('startBtn').disabled && (document.querySelector('.song-state')?.textContent || '').includes('READY'), null, { timeout: 20000 });
  const title390x664 = await page.evaluate(() => {
    const tl = document.getElementById('tagline');
    const st = tl ? getComputedStyle(tl) : null;
    return {
      innerW: window.innerWidth, innerH: window.innerHeight,
      scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
      taglineVisible: !!(tl && st && st.display !== 'none' && tl.getBoundingClientRect().height > 0),
    };
  });
  await page.screenshot({ path: path.join(OUT, 'vp-iphone13_664-song-title.png') });
  await page.locator('#startBtn').tap();
  return title390x664;
}

async function runSong(page, tapPlanFn, prevCi1, onDuringRun) {
  await page.waitForFunction((pCi1) => {
    const r = window.__snare.run;
    return r && r.t && r.t.ci1 !== pCi1 && document.getElementById('game').classList.contains('active');
  }, prevCi1, { timeout: 25000 });

  const runData = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat, minMs: r.minMs,
      ph: {
        id: r.ph.id, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs, msPerTick: r.ph.msPerTick,
        units: r.ph.units.map(u => ({ i: u.i, bar: u.bar, pos: u.pos, ms: u.ms, dur: u.dur, div: u.div, grace: u.grace, graces: u.graces, ghost: u.ghost, accent: u.accent, early: u.early, late: u.late })),
      },
    };
  });

  const taps = tapPlanFn(runData);
  await page.evaluate((taps) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    taps.forEach(ms => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, taps);

  let extra = null;
  if (onDuringRun) extra = await onDuringRun(runData);
  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(550);

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      score: r.jr.score, passed: r.passed, pill: document.getElementById('resPill').textContent.trim(),
      counts: r.jr.counts, heat: Math.round((r.heat ?? 0) * 1000) / 1000,
      ghostUnits: r.jr.results.filter(x => x.u.ghost).map(x => ({ i: x.u.i, bar: x.u.bar, pos: x.u.pos, status: x.status, delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null })),
      extras: r.jr.extras.map(j => ({ j, ms: Math.round(r.taps[j].ms * 10) / 10 })),
    };
  });
  return { res, runData, extra };
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();

  const out = {};
  out.title390x664 = await openSong(page);

  // 1. Detailed cursor & heading trace during LEAD IN -> GET READY -> YOUR TURN + Late ghost (+58ms) test
  let lastCi1 = null;
  {
    const { res, runData, extra } = await runSong(page, d => {
      const t = [];
      d.ph.units.forEach(u => {
        if (u.ghost && u.bar !== 8 && u.bar !== 16) {
          t.push(u.ms + 58); // Late ghost: outside late.loose (55ms), only 37ms before beat 4!
        } else {
          u.graces.forEach(g => t.push(g.ms));
          t.push(u.ms);
        }
      });
      return t;
    }, lastCi1, async (d) => {
      // Poll every 80ms from ci2 - 0.3s to go + 0.3s
      await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.ci2 - 0.35, { timeout: 15000, polling: 10 });
      const trace = await page.evaluate(async (endAt) => {
        const rows = [];
        const c = window.__snare.audio.ctx;
        while (c.currentTime < endAt) {
          const r = window.__snare.run;
          if (!r) break;
          const vn = c.currentTime - (r.lat || 0);
          const nowMs = (vn - r.t.play) * 1000;
          rows.push({
            vnRelPlayMs: Math.round(nowMs),
            curTick: Math.round(Math.max(0, nowMs / r.ph.msPerTick)),
            hSmall: document.getElementById('hSmall').textContent.trim(),
            hBig: document.getElementById('hBig').textContent.trim(),
            padLabel: document.getElementById('padLabel').textContent.trim(),
            padLive: document.getElementById('pad').classList.contains('live'),
          });
          await new Promise(res => setTimeout(res, 75));
        }
        return rows;
      }, d.t.go + 0.25);
      return trace;
    });
    lastCi1 = runData.t.ci1;
    out.startTrace = extra;
    out.lateGhostPlus58 = { score: res.score, passed: res.passed, counts: res.counts, ghostSample: res.ghostUnits.slice(0, 6), extrasSample: res.extras.slice(0, 6) };
    console.log('[LATE GHOST +58ms]', JSON.stringify({ score: res.score, counts: res.counts }));
  }

  // 2. Fast-16th realistic normal profile (3 seeds)
  out.fast16thNormal = [];
  for (const seed of [9301, 9302, 9303]) {
    await page.locator('#retryBtn').tap();
    const { res, runData } = await runSong(page, d => generateFast16thNormalTaps(d.ph, seed), lastCi1);
    lastCi1 = runData.t.ci1;
    const fillMiss = res.ghostUnits.filter(g => (g.bar === 8 || g.bar === 16) && g.status === 'miss').length;
    const addedGhostMiss = res.ghostUnits.filter(g => g.bar !== 8 && g.bar !== 16 && g.status === 'miss').length;
    out.fast16thNormal.push({ seed, score: res.score, passed: res.passed, counts: res.counts, heat: res.heat, fillGhostMiss: fillMiss, addedGhostMiss });
    console.log(`[FAST16 NORMAL seed=${seed}] score=${res.score} (${res.pill}) counts=${JSON.stringify(res.counts)}`);
  }

  // 3. Test row click in result list + replay auto-finish check (optional fast check: click a row in #list)
  await page.locator('#list .row').first().tap();
  await page.waitForTimeout(100);
  out.rowSelectedAfterTap = await page.evaluate(() => document.querySelector('#list .row.sel') !== null);

  fs.writeFileSync(path.join(OUT, 'round9-extra.json'), JSON.stringify(out, null, 2));
  await ctx.close();
  await browser.close();
  console.log('EXTRA CHECKS DONE!');
})();
