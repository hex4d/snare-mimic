const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  await page.locator('.level-tab[data-level="song"]').tap();
  await page.waitForTimeout(200);
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });

  const initialRun = await page.evaluate(() => {
    const r = window.__snare.run;
    const inspectVal = (v) => {
      if (v === null || v === undefined) return v;
      if (typeof v !== 'object') return v;
      if (Array.isArray(v)) return `Array(${v.length})`;
      if (v.constructor && v.constructor.name !== 'Object') return v.constructor.name;
      return v;
    };
    const out = {};
    for (const k of Object.keys(r)) {
      if (k === 'ph') out[k] = { id: r.ph.id, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs, bar0Sec: r.ph.bar0Sec, beatSec: r.ph.beatSec, leadInBars: r.ph.leadInBars, versions: r.ph.versions };
      else out[k] = inspectVal(r[k]);
    }
    return {
      run: out,
      ctxTime: window.__snare.audio.ctx.currentTime,
      ctxState: window.__snare.audio.ctx.state,
      songGainValue: r.songGain?.gain?.value,
    };
  });
  console.log('INITIAL RUN:', JSON.stringify(initialRun, null, 2));

  // Sample during leadIn
  await page.waitForTimeout(500);
  const leadInSnap = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      ctxTime: window.__snare.audio.ctx.currentTime,
      phase: r.phase,
      hSmall: document.getElementById('hSmall').textContent,
      hBig: document.getElementById('hBig').textContent,
      metaBar: document.getElementById('metaBar').textContent,
      padLabel: document.getElementById('padLabel').textContent,
      padClass: document.getElementById('pad').className,
    };
  });
  await page.screenshot({ path: path.join(OUT, 'song-probe-leadin.png') });
  console.log('LEADIN SNAP:', JSON.stringify(leadInSnap));

  // Schedule exact hits for all 39 notes and sample bars 1, 7, 8, 11, 12, 16
  await page.evaluate(() => {
    const r = window.__snare.run;
    const c = window.__snare.audio.ctx;
    const pad = document.getElementById('pad');
    r.ph.units.forEach((u) => {
      const target = r.t.play + r.lat + u.ms / 1000;
      const delay = (target - c.currentTime) * 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, delay));
    });
  });

  const samples = [];
  const sampleAtBar = async (barNum, beatOffset = 1.5) => {
    // bar 1 starts at t.play; each bar is 4 * beatSec (or durMs / 16000)
    const barSec = initialRun.run.ph.durMs / 16000;
    const targetSec = initialRun.run.t.play + (barNum - 1 + beatOffset / 4) * barSec;
    await page.waitForFunction((s) => window.__snare.audio.ctx.currentTime >= s, targetSec, { timeout: 60000, polling: 20 });
    const snap = await page.evaluate((barNum) => {
      const r = window.__snare.run;
      const c = window.__snare.audio.ctx;
      const mmDots = [...document.querySelectorAll('#minimap .mm-bar, #gameMinimap .mm-bar, #minimap > *')].map(el => ({
        cls: el.className,
        txt: el.textContent,
      }));
      return {
        targetBar: barNum,
        ctxTime: c.currentTime,
        elapsedSincePlay: c.currentTime - r.t.play,
        phase: r.phase,
        metaBar: document.getElementById('metaBar').textContent,
        hSmall: document.getElementById('hSmall').textContent,
        hBig: document.getElementById('hBig').textContent,
        verdict: document.querySelector('.impact.verdict')?.textContent || null,
        tapsLen: r.taps.length,
        minimapCount: mmDots.length,
        activeMinimap: mmDots.filter(d => d.cls.includes('active') || d.cls.includes('cur') || d.cls.includes('now')),
      };
    }, barNum);
    samples.push(snap);
    await page.screenshot({ path: path.join(OUT, `song-probe-bar${barNum}.png`) });
  };

  // Also capture leadIn right before play (bar -0.5, i.e., GET READY)
  const prePlaySec = initialRun.run.t.play - 0.5;
  await page.waitForFunction((s) => window.__snare.audio.ctx.currentTime >= s, prePlaySec, { timeout: 30000, polling: 20 });
  const prePlaySnap = await page.evaluate(() => ({
    ctxTime: window.__snare.audio.ctx.currentTime,
    deltaToPlay: window.__snare.audio.ctx.currentTime - window.__snare.run.t.play,
    phase: window.__snare.run.phase,
    hSmall: document.getElementById('hSmall').textContent,
    hBig: document.getElementById('hBig').textContent,
    padClass: document.getElementById('pad').className,
    padLabel: document.getElementById('padLabel').textContent,
  }));
  await page.screenshot({ path: path.join(OUT, 'song-probe-preplay.png') });
  console.log('PREPLAY SNAP:', JSON.stringify(prePlaySnap));

  for (const [b, beat] of [[1, 1.8], [7, 3.6], [8, 3.6], [12, 2.2], [16, 3.2]]) {
    await sampleAtBar(b, beat);
  }

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 30000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, 'song-probe-exact-result.png') });

  const resultInfo = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      score: r.jr.score,
      passed: r.passed,
      counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent,
      totals: document.getElementById('totals').textContent,
      nextBtn: {
        disabled: document.getElementById('nextBtn').disabled,
        text: document.getElementById('nextBtn').textContent,
        cls: document.getElementById('nextBtn').className,
        display: getComputedStyle(document.getElementById('nextBtn')).display,
      },
      retryBtn: {
        disabled: document.getElementById('retryBtn').disabled,
        text: document.getElementById('retryBtn').textContent,
        cls: document.getElementById('retryBtn').className,
      },
      deltas: r.jr.results.map(x => ({ pos: x.u.pos, status: x.status, delta: Math.round(x.delta * 100) / 100 })),
    };
  });

  // Start replay YOU and inspect replay object
  await page.locator('#replayYou').tap();
  await page.waitForTimeout(300);
  const replaySnap1 = await page.evaluate(() => {
    const rep = window.__snare.res.replay;
    return {
      keys: rep ? Object.keys(rep) : null,
      who: rep?.who,
      bar: window.__snare.res.bar,
      barLabel: document.getElementById('barLabel').textContent,
      songFrom: rep?.songFrom,
      t0: rep?.t0,
      ctxTime: window.__snare.audio.ctx.currentTime,
      songGainVal: rep?.songGain?.gain?.value,
    };
  });
  await page.waitForTimeout(2500);
  const replaySnap2 = await page.evaluate(() => {
    const rep = window.__snare.res.replay;
    return {
      active: !!rep,
      bar: window.__snare.res.bar,
      barLabel: document.getElementById('barLabel').textContent,
      ctxTime: window.__snare.audio.ctx.currentTime,
    };
  });
  await page.locator('#replayYou').tap();

  fs.writeFileSync(path.join(OUT, 'song-probe.json'), JSON.stringify({
    initialRun, leadInSnap, prePlaySnap, samples, resultInfo, replaySnap1, replaySnap2, errs
  }, null, 2));
  console.log('PROBE DONE! score:', resultInfo.score, 'errs:', errs.length);
  await browser.close();
})();
