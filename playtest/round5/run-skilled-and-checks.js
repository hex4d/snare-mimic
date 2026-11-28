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
          early: u.early, late: u.late,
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

  if (opts.onDuringRun) await opts.onDuringRun(runData);

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(550);
  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    const rs = document.getElementById('result');
    return {
      id: r.ph.id,
      level: r.ph.level,
      name: r.ph.name,
      score: r.jr.score,
      passed: r.passed,
      passThreshold: r.ph.pass ?? 70,
      counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent.trim(),
      resHeading: document.getElementById('resHeading')?.textContent.trim() || null,
      resTarget: document.getElementById('resTarget')?.textContent.trim() || null,
      scoreVar: rs.style.getPropertyValue('--score'),
      targetVar: rs.style.getPropertyValue('--target'),
      outcomeAttr: rs.dataset.outcome || null,
      totals: document.getElementById('totals').textContent.trim(),
      nextDisabled: document.getElementById('nextBtn').disabled,
      nextText: document.getElementById('nextBtn').textContent.trim(),
      results: r.jr.results.map(x => ({
        pos: x.u.pos, ms: Math.round(x.u.ms * 10) / 10, dur: Math.round(x.u.dur * 10) / 10,
        early: x.u.early, late: x.u.late, status: x.status,
        delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
      })),
    };
  });

  if (opts.goHome) {
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }
  return { res, runData };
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

  const report = { skilledExtremeAndSong: [], checks: {}, viewports: {}, errs: [] };

  // 1. Skilled playthrough: EXTREME 01..06 and SONG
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
      const { res } = await runStage(page, tgt.tier, tgt.pos, (d) => generateHumanTaps(d.ph, 'skilled', seed), {
        viaRetry: attempt > 1,
      });
      attempts.push({ attempt, seed, score: res.score, passed: res.passed, pill: res.pill, nextText: res.nextText, counts: res.counts });
      finalRes = res;
      console.log(`[SKILLED ${tgt.label} ${res.name}] try ${attempt}/5: ${res.score} (${res.pill}) E=${res.counts.exact} O=${res.counts.off} M=${res.counts.miss} X=${res.counts.extra} next="${res.nextText}"`);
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
      nextText: finalRes.nextText,
      finalCounts: finalRes.counts,
      attempts,
    });
  }

  // 2. Round 4 Fix #1 & #3: EXT 04 TRIPLET STORM windows + multiple normal seeds + late window check
  const ext04Check = await runStage(page, 'extreme', 3, (d) => generateHumanTaps(d.ph, 'normal', 12101), {
    shot: 'check-ext04-normal.png',
    goHome: true,
  });
  // Test late-tap tolerance right after 32nd notes in EXT 04 (2.3.5 at +27ms)
  const ext04LateAfterFast = await runStage(page, 'extreme', 3, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      u.graces.forEach(g => taps.push(g.ms));
      if (u.pos === '2.3·5') taps.push(u.ms + 27); // previously OFF when symmetrical 25ms!
      else taps.push(u.ms);
    });
    return taps;
  }, { goHome: true });

  const ext04NormalSeeds = [];
  for (const s of [12101, 12102, 12103, 12104, 12105]) {
    const { res } = await runStage(page, 'extreme', 3, (d) => generateHumanTaps(d.ph, 'normal', s), { goHome: true });
    ext04NormalSeeds.push({ seed: s, score: res.score, passed: res.passed, counts: res.counts });
  }
  report.checks.ext04Units = ext04Check.runData.ph.units.map(u => ({
    pos: u.pos, div: u.div, dur: Math.round(u.dur * 10) / 10, exact: u.exact, good: u.good, early: u.early, late: u.late,
  }));
  report.checks.ext04LateAfterFast = {
    score: ext04LateAfterFast.res.score,
    counts: ext04LateAfterFast.res.counts,
    targetUnit: ext04LateAfterFast.res.results.find(r => r.pos === '2.3·5'),
  };
  report.checks.ext04NormalSeeds = ext04NormalSeeds;

  // 3. Round 4 Fix #4: ADV 06 beat 4 tuplet spacing & EXT 06 bar end label clipping check
  await runStage(page, 'advanced', 5, (d) => {
    const t = [];
    d.ph.units.forEach(u => { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); });
    return t;
  }, { shot: 'check-adv06-result.png', goHome: true });

  // EXT 06 play screen right near end of bar 1 (B2 label on barline)
  await runStage(page, 'extreme', 5, (d) => {
    const t = [];
    d.ph.units.forEach(u => { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); });
    return t;
  }, {
    onDuringRun: async (d) => {
      const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 30000, polling: 10 });
      await waitAt(d.t.play + (60 / d.ph.bpm) * 1.1);
      await page.screenshot({ path: path.join(OUT, 'check-ext06-play-b2edge.png') });
    },
    shot: 'check-ext06-allclear.png',
    goHome: true,
  });

  // 4. UI Polish checks: Fail screens (BEG 01 < 70, EXT 06 79, SONG 79) for score-track tick marks
  report.checks.beg01Fail = (await runStage(page, 'beginner', 0, (d) => d.ph.units.slice(0, 3).map(u => u.ms), {
    shot: 'check-beg01-fail.png', goHome: true,
  })).res;
  report.checks.ext06Fail79 = (await runStage(page, 'extreme', 5, (d) => {
    const t = [];
    d.ph.units.forEach((u, i) => { if (i % 5 !== 0) { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); } });
    return t;
  }, { shot: 'check-ext06-fail79.png', goHome: true })).res;
  report.checks.songFail79 = (await runStage(page, 'song', 0, (d) => {
    return d.ph.units
      .filter(u => u.pos.includes('.2') || u.pos.includes('.4'))
      .filter(u => !['8.4·1', '8.4·2', '7.4·2', '11.2·2', '16.4·2'].includes(u.pos))
      .map(u => u.ms);
  }, { shot: 'check-song-fail79.png', goHome: true })).res;

  // Extra SONG normal seeds
  const songNormalRuns = [];
  for (const s of [12402, 12403, 12404]) {
    const { res } = await runStage(page, 'song', 0, (d) => generateHumanTaps(d.ph, 'normal', s), { goHome: true });
    songNormalRuns.push({ seed: s, score: res.score, passed: res.passed, counts: res.counts });
  }
  report.checks.songNormalRuns = songNormalRuns;

  // 5. Small viewport checks (iPhone SE 375x667 + compact 320x568) + reducedMotion check
  for (const vp of [
    { name: 'se', width: 375, height: 667 },
    { name: 'w320', width: 320, height: 568 },
  ]) {
    const vpCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const vpPage = await vpCtx.newPage();
    await vpPage.goto(URL, { waitUntil: 'networkidle' });
    await vpPage.waitForTimeout(350);
    const titleMetrics = await vpPage.evaluate(() => ({
      innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
      innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
    }));
    await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-title.png`) });
    await vpPage.locator('.level-tab[data-level="song"]').tap();
    await vpPage.waitForTimeout(150);
    const songTitleMetrics = await vpPage.evaluate(() => ({
      innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
      innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
      creditText: document.querySelector('#songPanel')?.textContent.includes('音楽：魔王魂') || false,
    }));
    await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-song-title.png`) });
    await vpPage.locator('#startBtn').tap();
    await vpPage.waitForFunction(() => window.__snare.run && document.getElementById('game').classList.contains('active'));
    await vpPage.waitForTimeout(200);
    const gameMetrics = await vpPage.evaluate(() => {
      const padRect = document.getElementById('pad').getBoundingClientRect();
      return {
        innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
        innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
        padW: Math.round(padRect.width), padH: Math.round(padRect.height),
      };
    });
    await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-song-play.png`) });
    await vpCtx.close();
    report.viewports[vp.name] = { titleMetrics, songTitleMetrics, gameMetrics };
  }

  // Reduced motion check
  const rmCtx = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const rmPage = await rmCtx.newPage();
  const rmErrs = [];
  rmPage.on('pageerror', e => rmErrs.push('RM_PAGEERROR: ' + e));
  await rmPage.goto(URL, { waitUntil: 'networkidle' });
  await rmPage.waitForTimeout(300);
  const rmRes = (await runStage(rmPage, 'beginner', 0, (d) => d.ph.units.map(u => u.ms))).res;
  await rmCtx.close();
  report.checks.reducedMotion = { score: rmRes.score, passed: rmRes.passed, errs: rmErrs };

  report.errs = errs;
  fs.writeFileSync(path.join(OUT, 'skilled-and-checks.json'), JSON.stringify(report, null, 2));
  console.log('SKILLED & CHECKS DONE! errs:', errs.length);
  await browser.close();
})();
