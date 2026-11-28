const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

// Deterministic PRNG for reproducible human-like variation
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

// Generate realistic human tap timestamps (in ms relative to play start) for a compiled phrase
function generateHumanTaps(ph, profileName, seed) {
  const rng = makeRng(seed);
  const profiles = {
    skilled: {
      bias: 3, jitter: 9, fastJitter: 15, fastBias: 5,
      dropGraceProb: 0.06, dropFastProb: 0.0, extraProb: 0.0,
      minGapMs: 36, wobbleAmp: 4,
    },
    normal: {
      bias: 11, jitter: 20, fastJitter: 27, fastBias: 14,
      dropGraceProb: 0.35, dropFastProb: 0.12, extraProb: 0.02,
      minGapMs: 52, wobbleAmp: 9,
    },
    beginner: {
      bias: 24, jitter: 38, fastJitter: 45, fastBias: 28,
      dropGraceProb: 0.78, dropFastProb: 0.35, extraProb: 0.06,
      minGapMs: 68, wobbleAmp: 15,
    },
  };
  const cfg = profiles[profileName];
  const rawTaps = [];

  for (let i = 0; i < ph.units.length; i++) {
    const u = ph.units[i];
    const isFast = u.div === '32nd' || (u.dur <= 80 && ph.bpm >= 120);
    // Occasional complete miss on fast passages for beginners/normal
    if (isFast && rng() < cfg.dropFastProb) continue;

    // Slight bar-level tempo wobble
    const wobble = Math.sin((u.ms / 1500) * Math.PI) * cfg.wobbleAmp;
    const jit = isFast ? cfg.fastJitter : cfg.jitter;
    const bias = isFast ? cfg.fastBias : cfg.bias;
    const mainMs = u.ms + bias + wobble + randNorm(rng) * jit;

    // Graces before main hit
    if (u.graces && u.graces.length > 0) {
      const n = u.graces.length;
      if (rng() >= cfg.dropGraceProb) {
        // Human tries to space graces before mainMs, limited by physical tap speed
        const idealSp = u.grace === 'flam' ? 30 : 36;
        let prevT = mainMs;
        const gList = [];
        for (let k = 0; k < n; k++) {
          // Sometimes drops 3rd grace in a ruff if normal/beginner
          if (k >= 1 && profileName === 'normal' && rng() < 0.35) break;
          if (k >= 1 && profileName === 'beginner' && rng() < 0.7) break;
          const sp = Math.max(cfg.minGapMs, idealSp + randNorm(rng) * 5);
          const gm = prevT - sp;
          gList.push(gm);
          prevT = gm;
        }
        gList.reverse().forEach((gm) => rawTaps.push(gm));
      }
    }
    rawTaps.push(mainMs);

    // Occasional accidental extra/double tap
    if (rng() < cfg.extraProb) {
      rawTaps.push(mainMs + 85 + rng() * 60);
    }
  }

  // Sort and enforce physical minimum inter-tap interval on same pad
  rawTaps.sort((a, b) => a - b);
  const taps = [];
  for (const t of rawTaps) {
    if (taps.length === 0 || t - taps[taps.length - 1] >= Math.min(28, cfg.minGapMs * 0.7)) {
      taps.push(t);
    }
  }
  return taps;
}

async function runStage(page, stageIdx, profileName, seed, opts = {}) {
  const label = opts.label || `s${stageIdx + 1}-${profileName}`;
  await page.locator('.pill-btn').nth(stageIdx).tap();
  await page.waitForTimeout(150);
  if (opts.shotTitle) {
    await page.screenshot({ path: path.join(OUT, `${label}-title.png`) });
  }
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });

  const info = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      id: r.ph.id,
      name: r.ph.name,
      bpm: r.ph.bpm,
      nBars: r.ph.nBars,
      unitsCount: r.ph.units.length,
      durMs: r.ph.durMs,
      t: r.t,
      lat: r.lat,
      ph: {
        bpm: r.ph.bpm,
        durMs: r.ph.durMs,
        units: r.ph.units.map((u) => ({
          i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good,
          accent: u.accent, ghost: u.ghost, vel: u.vel,
        })),
      },
    };
  });

  let tapTimes;
  if (opts.customTaps) {
    tapTimes = opts.customTaps(info.ph);
  } else {
    tapTimes = generateHumanTaps(info.ph, profileName, seed);
  }

  // Schedule taps via pointerdown on #pad at exact audio clock times
  await page.evaluate((tapTimes) => {
    const r = window.__snare.run;
    const c = window.__snare.audio.ctx;
    const pad = document.getElementById('pad');
    tapTimes.forEach((ms) => {
      const target = r.t.play + r.lat + ms / 1000;
      const delay = (target - c.currentTime) * 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, delay));
    });
  }, tapTimes);

  const waitAt = async (sec) => {
    await page.waitForFunction((s) => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 120000, polling: 40 });
  };

  if (opts.shotListen) {
    await waitAt(info.t.listen + (info.t.ci2 - info.t.listen) * 0.45);
    await page.screenshot({ path: path.join(OUT, `${label}-listen.png`) });
  }
  if (opts.shotReady) {
    await waitAt(info.t.ci2 + (info.t.play - info.t.ci2) * 0.4);
    await page.screenshot({ path: path.join(OUT, `${label}-ready.png`) });
  }
  if (opts.shotPlay) {
    await waitAt(info.t.play + (info.t.end - info.t.play) * (opts.playFrac || 0.55));
    await page.screenshot({ path: path.join(OUT, `${label}-play.png`) });
  }

  await page.waitForFunction(
    () => window.__snare.res && document.getElementById('result').classList.contains('active'),
    null,
    { timeout: 120000 }
  );
  await page.waitForTimeout(450); // allow score count-up animation (320ms) to finish

  if (opts.shotResult !== false) {
    await page.screenshot({ path: path.join(OUT, `${label}-result.png`) });
  }

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      score: r.jr.score,
      passed: r.passed,
      counts: r.jr.counts,
      tapsCount: r.taps.length,
      pill: document.getElementById('resPill').textContent,
      scoreText: document.getElementById('resScore').textContent,
      totalsText: document.getElementById('totals').textContent,
      rows: r.jr.results.map((x) => ({
        pos: x.u.pos, type: x.u.type, status: x.status,
        delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
        graceHit: x.graceHit, graceNeed: x.graceNeed, graceAfter: x.graceAfter,
      })),
      extras: r.jr.extras.map((j) => Math.round(r.taps[j].ms)),
      tapVels: r.taps.map((t) => ({ ms: Math.round(t.ms), vel: t.vel, acc: t.accent })),
    };
  });

  // Go home to prepare next run unless caller stays on result screen
  if (!opts.stayOnResult) {
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }

  return { stage: stageIdx + 1, name: info.name, bpm: info.bpm, nBars: info.nBars, profile: profileName, plannedTaps: tapTimes.length, ...res };
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({
    ...devices['iPhone 13'],
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const summary = { titleInfo: [], runs: [], errors: errs };

  // Inspect all 7 stage pills on title
  for (let i = 0; i < 7; i++) {
    await page.locator('.pill-btn').nth(i).tap();
    const tInfo = await page.evaluate(() => ({
      band1: document.getElementById('band1').textContent,
      tags: [...document.querySelectorAll('#band2 .tag')].map((el) => el.textContent),
    }));
    summary.titleInfo.push({ stage: i + 1, ...tInfo });
    if (i === 0) await page.screenshot({ path: path.join(OUT, 'title-s1.png') });
    if (i === 6) await page.screenshot({ path: path.join(OUT, 'title-s7.png') });
  }

  // Run all 7 stages with multiple profiles
  const plan = [
    { idx: 0, profile: 'beginner', seed: 101, shotResult: true },
    { idx: 0, profile: 'normal', seed: 102, shotListen: true, shotReady: true, shotPlay: true, shotResult: true },
    { idx: 0, profile: 'skilled', seed: 103, shotResult: true },

    { idx: 1, profile: 'beginner', seed: 201, shotResult: true },
    { idx: 1, profile: 'normal', seed: 202, shotPlay: true, shotResult: true },
    { idx: 1, profile: 'skilled', seed: 203, shotResult: true },

    { idx: 2, profile: 'normal', seed: 302, shotListen: true, shotResult: true },
    { idx: 2, profile: 'skilled', seed: 303, shotResult: true },

    { idx: 3, profile: 'normal', seed: 402, shotPlay: true, shotResult: true },
    { idx: 3, profile: 'skilled', seed: 403, shotResult: true },

    { idx: 4, profile: 'normal', seed: 502, shotListen: true, shotPlay: true, shotResult: true },
    { idx: 4, profile: 'skilled', seed: 503, shotResult: true },

    { idx: 5, profile: 'normal', seed: 602, shotPlay: true, shotResult: true },
    { idx: 5, profile: 'skilled', seed: 603, shotResult: true },

    // Stage 07: multiple attempts (beginner, normal, skilled x2 with retry button)
    { idx: 6, profile: 'beginner', seed: 701, label: 's7-try1-beginner', shotListen: true, shotResult: true },
    { idx: 6, profile: 'normal', seed: 702, label: 's7-try2-normal', shotPlay: true, shotResult: true },
    { idx: 6, profile: 'skilled', seed: 703, label: 's7-try3-skilled', shotResult: true, stayOnResult: true },
  ];

  for (const job of plan) {
    const res = await runStage(page, job.idx, job.profile, job.seed, job);
    summary.runs.push(res);
    console.log(`S${res.stage} [${res.profile}]: score=${res.score} (${res.pill}) E=${res.counts.exact} O=${res.counts.off} M=${res.counts.miss} X=${res.counts.extra}`);
  }

  // Test bar navigation, row selection, and replay on Stage 7 result!
  await page.locator('.row').first().tap();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 's7-result-bar1-row-sel.png') });

  await page.locator('#nextBar').tap();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 's7-result-bar2.png') });

  // Jump to bar 4 and bar 8 via minimap click
  const mmBox = await page.locator('#resMinimap').boundingBox();
  await page.touchscreen.tap(mmBox.x + mmBox.width * (3.5 / 8), mmBox.y + mmBox.height / 2);
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 's7-result-bar4.png') });

  await page.touchscreen.tap(mmBox.x + mmBox.width * (7.5 / 8), mmBox.y + mmBox.height / 2);
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 's7-result-bar8.png') });

  // Test RETRY button directly from Stage 7 result
  await page.locator('#retryBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  const retryInfo = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat,
      ph: {
        bpm: r.ph.bpm, durMs: r.ph.durMs,
        units: r.ph.units.map((u) => ({
          i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good,
          accent: u.accent, ghost: u.ghost, vel: u.vel,
        })),
      },
    };
  });
  const retryTaps = generateHumanTaps(retryInfo.ph, 'skilled', 704);
  await page.evaluate((tapTimes) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    tapTimes.forEach((ms) => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 })), Math.max(0, (target - c.currentTime) * 1000));
    });
  }, retryTaps);
  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 's7-try4-retry-result.png') });
  const retryRes = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      stage: 7, profile: 'skilled-retry',
      score: r.jr.score, passed: r.passed, counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent,
      tapsCount: r.taps.length,
    };
  });
  summary.runs.push(retryRes);
  console.log(`S7 [skilled-retry]: score=${retryRes.score} (${retryRes.pill}) E=${retryRes.counts.exact} O=${retryRes.counts.off} M=${retryRes.counts.miss} X=${retryRes.counts.extra}`);

  fs.writeFileSync(path.join(OUT, 'playtest-summary.json'), JSON.stringify(summary, null, 2));
  console.log('ERRORS:', errs.length ? errs.join('\n') : 'none');
  await browser.close();
})();
