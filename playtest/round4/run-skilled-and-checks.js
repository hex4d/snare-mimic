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
function generateHumanTaps(ph, profileName, seed) {
  const rng = makeRng(seed);
  const profiles = {
    skilled: { bias: 3, jitter: 9, fastJitter: 15, fastBias: 5, dropGraceProb: 0.06, dropFastProb: 0.0, extraProb: 0.0, minGapMs: 36, wobbleAmp: 4 },
    normal: { bias: 11, jitter: 20, fastJitter: 27, fastBias: 14, dropGraceProb: 0.35, dropFastProb: 0.12, extraProb: 0.02, minGapMs: 52, wobbleAmp: 9 },
    beginner: { bias: 24, jitter: 38, fastJitter: 45, fastBias: 28, dropGraceProb: 0.78, dropFastProb: 0.35, extraProb: 0.06, minGapMs: 68, wobbleAmp: 15 },
  };
  const cfg = profiles[profileName];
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
    if (rng() < cfg.extraProb) rawTaps.push(mainMs + 85 + rng() * 60);
  }
  rawTaps.sort((a, b) => a - b);
  const taps = [];
  for (const t of rawTaps) {
    if (taps.length === 0 || t - taps[taps.length - 1] >= Math.min(28, cfg.minGapMs * 0.7)) taps.push(t);
  }
  return taps;
}

async function runStage(page, tier, pos, tapPlanFn, opts = {}) {
  const prevCi1 = await page.evaluate(() => window.__snare.run?.t?.ci1 ?? null);
  if (!opts.viaRetry && !opts.viaNext) {
    await page.locator(`.level-tab[data-level="${tier}"]`).tap();
    await page.waitForTimeout(100);
    await page.locator('.pill-btn').nth(pos).tap();
    await page.waitForTimeout(100);
    await page.locator('#startBtn').tap();
  } else if (opts.viaRetry) {
    await page.locator('#retryBtn').tap();
  } else if (opts.viaNext) {
    await page.locator('#nextBtn').tap();
  }

  await page.waitForFunction((pCi1) => {
    const r = window.__snare.run;
    const game = document.getElementById('game');
    return r && r.t && r.t.ci1 !== pCi1 && game && game.classList.contains('active');
  }, prevCi1, { timeout: 20000 });

  const runData = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat, minMs: r.minMs,
      ph: {
        id: r.ph.id, level: r.ph.level, name: r.ph.name, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs,
        pass: r.ph.pass,
        units: r.ph.units.map(u => ({
          i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good,
          accent: u.accent, ghost: u.ghost, vel: u.vel,
        })),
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

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(450);
  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      id: r.ph.id,
      level: r.ph.level,
      name: r.ph.name,
      score: r.jr.score,
      passed: r.passed,
      passThreshold: r.ph.pass ?? 70,
      counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent.trim(),
      totals: document.getElementById('totals').textContent.trim(),
      nextDisabled: document.getElementById('nextBtn').disabled,
    };
  });

  if (opts.goHome) {
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }
  return res;
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);

  const report = { skilledExtremeAndSong: [], checks: {}, viewportSE: null, errs: [] };

  // 1. Skilled playthrough: EXTREME 01..06 and SONG (up to 5 attempts each)
  const targets = [
    { tier: 'extreme', pos: 0, label: 'EXT 01' },
    { tier: 'extreme', pos: 1, label: 'EXT 02' },
    { tier: 'extreme', pos: 2, label: 'EXT 03' },
    { tier: 'extreme', pos: 3, label: 'EXT 04' },
    { tier: 'extreme', pos: 4, label: 'EXT 05' },
    { tier: 'extreme', pos: 5, label: 'EXT 06' },
    { tier: 'song', pos: 0, label: 'SONG' },
  ];

  for (let tIdx = 0; tIdx < targets.length; tIdx++) {
    const tgt = targets[tIdx];
    const attempts = [];
    let finalRes = null;
    for (let attempt = 1; attempt <= 5; attempt++) {
      const seed = 20000 + tIdx * 100 + attempt;
      const res = await runStage(page, tgt.tier, tgt.pos, (d) => generateHumanTaps(d.ph, 'skilled', seed), {
        viaRetry: attempt > 1,
      });
      attempts.push({ attempt, seed, score: res.score, passed: res.passed, pill: res.pill, counts: res.counts });
      finalRes = res;
      console.log(`[SKILLED ${tgt.label} ${res.name}] try ${attempt}/5: ${res.score} (${res.pill}) E=${res.counts.exact} O=${res.counts.off} M=${res.counts.miss} X=${res.counts.extra}`);
      if (res.passed) break;
    }
    if (tgt.label === 'EXT 06' || tgt.label === 'SONG') {
      await page.screenshot({ path: path.join(OUT, `skilled-${tgt.label.toLowerCase().replace(/\s+/g, '-')}-result.png`) });
    }
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

    report.skilledExtremeAndSong.push({
      label: tgt.label,
      name: finalRes.name,
      attemptsCount: attempts.length,
      retriesCount: attempts.length - 1,
      passed: finalRes.passed,
      finalScore: finalRes.score,
      finalPill: finalRes.pill,
      finalCounts: finalRes.counts,
      attempts,
    });
  }

  // Check SONG tab label right after playing bundled SHORT version (Round 3 #4 fix)
  await page.locator('.level-tab[data-level="song"]').tap();
  await page.waitForTimeout(150);
  report.checks.songTabStateAfterPlay = await page.locator('#songPanel .song-state').textContent();
  await page.screenshot({ path: path.join(OUT, 'check-song-title-after.png') });

  // 2. Round 3 Fix #1: EXT 06 THE GAUNTLET pass=80 check
  report.checks.gauntlet79 = await runStage(page, 'extreme', 5, (d) => {
    const taps = [];
    d.ph.units.forEach((u, i) => {
      if (i % 5 === 0) return; // ~79 points
      u.graces.forEach(g => taps.push(g.ms));
      taps.push(u.ms);
    });
    return taps;
  }, { shot: 'check-gauntlet-79.png', goHome: true });

  report.checks.gauntlet82 = await runStage(page, 'extreme', 5, (d) => {
    const taps = [];
    d.ph.units.forEach((u, i) => {
      if (i % 6 === 0) return; // ~83 points
      u.graces.forEach(g => taps.push(g.ms));
      taps.push(u.ms);
    });
    return taps;
  }, { shot: 'check-gauntlet-82.png', goHome: true });

  // 3. Round 3 Fix #2: SONG mode pass=85 check (backbeat only = 79 should now fail NEED 85+)
  report.checks.songBackbeatOnly31 = await runStage(page, 'song', 0, (d) => {
    return d.ph.units
      .filter(u => u.pos.includes('.2') || u.pos.includes('.4'))
      .filter(u => !['8.4·1', '8.4·2', '7.4·2', '11.2·2', '16.4·2'].includes(u.pos))
      .map(u => u.ms);
  }, { shot: 'check-song-backbeat-79.png', goHome: true });

  // Also exact 0ms check on SONG
  report.checks.songExact = await runStage(page, 'song', 0, (d) => d.ph.units.map(u => u.ms), { goHome: true });

  // 4. Round 3 Fix #3: Low-hit-count stages EXTRA penalty check (BEG 01 = 6 hits, INT 01 = 5 hits)
  report.checks.beg01OneExtra = await runStage(page, 'beginner', 0, (d) => [
    ...d.ph.units.map(u => u.ms),
    d.ph.units[0].ms + 220,
  ], { goHome: true });

  report.checks.beg01TwoExtra = await runStage(page, 'beginner', 0, (d) => [
    ...d.ph.units.map(u => u.ms),
    d.ph.units[0].ms + 220,
    d.ph.units[3].ms + 220,
  ], { shot: 'check-beg01-two-extra.png', goHome: true });

  report.checks.int01OneExtra = await runStage(page, 'intermediate', 0, (d) => [
    ...d.ph.units.map(u => u.ms),
    d.ph.units[0].ms + 220,
  ], { goHome: true });

  report.checks.beg01BeginnerSeed1001 = await runStage(page, 'beginner', 0, (d) =>
    generateHumanTaps(d.ph, 'beginner', 1001), { goHome: true }
  );

  // 5. Small viewport sanity check (iPhone SE 375x667) on title, game, result
  const seCtx = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const sePage = await seCtx.newPage();
  await sePage.goto(URL, { waitUntil: 'networkidle' });
  await sePage.waitForTimeout(350);
  const titleScroll = await sePage.evaluate(() => ({
    innerH: window.innerHeight,
    scrollH: document.documentElement.scrollHeight,
    innerW: window.innerWidth,
    scrollW: document.documentElement.scrollWidth,
  }));
  await sePage.screenshot({ path: path.join(OUT, 'se-title.png') });
  await sePage.locator('.level-tab[data-level="song"]').tap();
  await sePage.waitForTimeout(150);
  const songTitleScroll = await sePage.evaluate(() => ({
    innerH: window.innerHeight,
    scrollH: document.documentElement.scrollHeight,
  }));
  await sePage.screenshot({ path: path.join(OUT, 'se-song-title.png') });
  await seCtx.close();

  report.viewportSE = { titleScroll, songTitleScroll };
  report.errs = errs;
  fs.writeFileSync(path.join(OUT, 'skilled-and-checks.json'), JSON.stringify(report, null, 2));
  console.log('SKILLED & CHECKS DONE! errs:', errs.length);
  await browser.close();
})();
