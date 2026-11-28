const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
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
function generateHumanTaps(ph, profileName, seed, overrides = {}) {
  const rng = makeRng(seed);
  const profiles = {
    skilled: { bias: 3, jitter: 9, fastJitter: 15, fastBias: 5, dropGraceProb: 0.06, dropFastProb: 0.0, extraProb: 0.0, minGapMs: 36, wobbleAmp: 4 },
    normal: { bias: 11, jitter: 20, fastJitter: 27, fastBias: 14, dropGraceProb: 0.35, dropFastProb: 0.12, extraProb: 0.02, minGapMs: 52, wobbleAmp: 9 },
  };
  const cfg = { ...profiles[profileName], ...overrides };
  const rawTaps = [];
  for (let i = 0; i < ph.units.length; i++) {
    const u = ph.units[i];
    const isFast = u.div === '32nd' || (u.dur <= 80 && ph.bpm >= 120);
    if (isFast && rng() < cfg.dropFastProb) continue;
    const wobble = Math.sin((u.ms / 1500) * Math.PI) * cfg.wobbleAmp;
    const jit = isFast ? cfg.fastJitter : cfg.jitter;
    const bias = isFast ? cfg.fastBias : cfg.bias;
    const mainMs = u.ms + bias + wobble + randNorm(rng) * jit;
    if (u.graces && u.graces.length > 0) {
      const n = u.graces.length;
      if (rng() >= cfg.dropGraceProb) {
        const idealSp = u.grace === 'flam' ? 30 : 36;
        let prevT = mainMs;
        const gList = [];
        for (let k = 0; k < n; k++) {
          if (k >= 1 && profileName === 'normal' && rng() < 0.35) break;
          const sp = Math.max(cfg.minGapMs, idealSp + randNorm(rng) * 5);
          const gm = prevT - sp;
          gList.push(gm);
          prevT = gm;
        }
        gList.reverse().forEach((gm) => rawTaps.push(gm));
      }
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

async function runStage(page, tier, pos, tapFn, opts = {}) {
  const prevCi1 = await page.evaluate(() => window.__snare.run?.t?.ci1 ?? null);
  await page.locator(`.level-tab[data-level="${tier}"]`).tap();
  await page.waitForTimeout(80);
  await page.locator('.pill-btn').nth(pos).tap();
  await page.waitForTimeout(80);
  await page.locator('#startBtn').tap();

  await page.waitForFunction((pCi1) => {
    const r = window.__snare.run;
    return r && r.t && r.t.ci1 !== pCi1 && document.getElementById('game').classList.contains('active');
  }, prevCi1, { timeout: 20000 });

  const runData = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat,
      ph: {
        id: r.ph.id, level: r.ph.level, name: r.ph.name, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs,
        units: r.ph.units.map(u => ({
          i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good, accent: u.accent, ghost: u.ghost,
        })),
      },
    };
  });

  const taps = tapFn(runData);
  await page.evaluate((taps) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    taps.forEach(ms => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, taps);

  if (opts.onDuringRun) await opts.onDuringRun(runData);

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(400);

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      score: r.jr.score,
      passed: r.passed,
      counts: r.jr.counts,
      results: r.jr.results.map(x => ({
        pos: x.u.pos, type: x.u.type, div: x.u.div, ms: Math.round(x.u.ms * 10) / 10,
        dur: Math.round(x.u.dur * 10) / 10,
        exactWin: Math.round(x.u.exact * 10) / 10, goodWin: Math.round(x.u.good * 10) / 10,
        status: x.status, delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
        graceHit: x.graceHit, graceNeed: x.graceNeed,
      })),
      extras: r.jr.extras.map(j => Math.round(r.taps[j].ms * 10) / 10),
    };
  });

  await page.locator('#homeBtn2').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  return { runData, res };
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // 1. Capture BEG 01 phases (count-in, listen, get-ready, your-turn) + test tapping during LISTEN
  const begPhases = {};
  await runStage(page, 'beginner', 0, (d) => d.ph.units.map(u => u.ms), {
    onDuringRun: async (d) => {
      const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 20000, polling: 10 });
      await waitAt(d.t.ci1 + 0.15);
      begPhases.countIn = await page.evaluate(() => ({ phase: window.__snare.run.phase, hSmall: document.getElementById('hSmall').textContent, hBig: document.getElementById('hBig').textContent, padLabel: document.getElementById('padLabel').textContent, padDisabled: document.getElementById('pad').disabled }));
      await page.screenshot({ path: path.join(OUT, 'ux-beg01-countin.png') });

      await waitAt(d.t.listen + 0.25);
      // Try tapping during LISTEN to see if it affects anything
      await page.locator('#pad').tap({ force: true }).catch(() => {});
      begPhases.listen = await page.evaluate(() => ({ phase: window.__snare.run.phase, hSmall: document.getElementById('hSmall').textContent, hBig: document.getElementById('hBig').textContent, padLabel: document.getElementById('padLabel').textContent, tapsLen: window.__snare.run.taps.length }));
      await page.screenshot({ path: path.join(OUT, 'ux-beg01-listen.png') });

      await waitAt(d.t.ci2 + 0.25);
      begPhases.getReady = await page.evaluate(() => ({ phase: window.__snare.run.phase, hSmall: document.getElementById('hSmall').textContent, hBig: document.getElementById('hBig').textContent, padLabel: document.getElementById('padLabel').textContent }));
      await page.screenshot({ path: path.join(OUT, 'ux-beg01-getready.png') });

      await waitAt(d.t.play + 0.15);
      begPhases.yourTurn = await page.evaluate(() => ({ phase: window.__snare.run.phase, hSmall: document.getElementById('hSmall').textContent, hBig: document.getElementById('hBig').textContent, padLabel: document.getElementById('padLabel').textContent }));
      await page.screenshot({ path: path.join(OUT, 'ux-beg01-yourturn.png') });
    },
  });

  // 2. Diagnose EXT 04 TRIPLET STORM
  const ext04NormalDetail = await runStage(page, 'extreme', 3, (d) => generateHumanTaps(d.ph, 'normal', 12101));
  const ext04NormalNoDrop = await runStage(page, 'extreme', 3, (d) => generateHumanTaps(d.ph, 'normal', 12101, { dropFastProb: 0.0, dropGraceProb: 0.0 }));
  const ext04NormalBias0 = await runStage(page, 'extreme', 3, (d) => generateHumanTaps(d.ph, 'normal', 12101, { bias: 0, fastBias: 0, dropFastProb: 0.0, dropGraceProb: 0.0, extraProb: 0.0 }));
  const ext04Exact = await runStage(page, 'extreme', 3, (d) => {
    const t = [];
    d.ph.units.forEach(u => { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); });
    return t;
  });

  // 3. Test reload persistence
  const beforeReload = await page.evaluate(() => ({ ...localStorage }));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const afterReloadProgress = await page.evaluate(() => [...document.querySelectorAll('.level-tab')].map(el => el.textContent.trim().replace(/\s+/g, ' ')));

  // 4. Test SONG with 3 more normal seeds to see typical variance on SONG
  const songNormalRuns = [];
  for (const s of [12402, 12403, 12404]) {
    const r = await runStage(page, 'song', 0, (d) => generateHumanTaps(d.ph, 'normal', s));
    songNormalRuns.push({ seed: s, score: r.res.score, passed: r.res.passed, counts: r.res.counts });
  }

  const out = {
    begPhases,
    ext04Units: ext04NormalDetail.runData.ph.units,
    ext04NormalDetail: { score: ext04NormalDetail.res.score, counts: ext04NormalDetail.res.counts, results: ext04NormalDetail.res.results, extras: ext04NormalDetail.res.extras },
    ext04NormalNoDrop: { score: ext04NormalNoDrop.res.score, counts: ext04NormalNoDrop.res.counts },
    ext04NormalBias0: { score: ext04NormalBias0.res.score, counts: ext04NormalBias0.res.counts },
    ext04Exact: { score: ext04Exact.res.score, counts: ext04Exact.res.counts },
    beforeReload,
    afterReloadProgress,
    songNormalRuns,
  };
  fs.writeFileSync(path.join(OUT, 'diagnose.json'), JSON.stringify(out, null, 2));
  console.log('DIAGNOSE DONE!');
  console.log('ext04 normal:', out.ext04NormalDetail.score, out.ext04NormalDetail.counts);
  console.log('ext04 normal(noDrop):', out.ext04NormalNoDrop.score, out.ext04NormalNoDrop.counts);
  console.log('ext04 normal(bias0,noDrop):', out.ext04NormalBias0.score, out.ext04NormalBias0.counts);
  console.log('ext04 exact:', out.ext04Exact.score, out.ext04Exact.counts);
  console.log('song normal extra seeds:', songNormalRuns);
  console.log('afterReloadProgress:', afterReloadProgress);
  await browser.close();
})();
