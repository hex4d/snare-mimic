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
    normal: { bias: 11, jitter: 20, fastJitter: 27, fastBias: 14, dropGraceProb: 0.35, dropFastProb: 0.12, extraProb: 0.02, minGapMs: 52, wobbleAmp: 9 },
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

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);

  // 1. Reproduce EXT 06 ALL CLEAR -> NEXT: SONG without ever opening SONG tab first
  await page.locator('.level-tab[data-level="extreme"]').tap();
  await page.waitForTimeout(100);
  await page.locator('.pill-btn').nth(5).tap();
  await page.waitForTimeout(100);
  await page.locator('#startBtn').tap();

  await page.waitForFunction(() => window.__snare.run?.t && document.getElementById('game').classList.contains('active'), null, { timeout: 20000 });
  const extTaps = await page.evaluate(() => {
    const t = [];
    window.__snare.run.ph.units.forEach(u => { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); });
    return t;
  });
  await page.evaluate((taps) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    taps.forEach(ms => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, extTaps);

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(450);

  const ext06Res = await page.evaluate(() => ({
    score: window.__snare.res.jr.score,
    nextText: document.getElementById('nextBtn').textContent.trim(),
    nextDisabled: document.getElementById('nextBtn').disabled,
  }));

  // Now tap NEXT: SONG
  await page.locator('#nextBtn').tap();
  await page.waitForTimeout(1500);
  const afterNextSong = await page.evaluate(() => ({
    gameActive: document.getElementById('game').classList.contains('active'),
    gameBadge: document.getElementById('gameBadge').textContent.trim(),
    hSmall: document.getElementById('hSmall').textContent.trim(),
    hBig: document.getElementById('hBig').textContent.trim(),
    padLabel: document.getElementById('padLabel').textContent.trim(),
    runId: window.__snare.run?.ph?.id ?? null,
    runHasScheduleT: !!window.__snare.run?.t,
  }));
  await page.screenshot({ path: path.join(OUT, 'bug-next-song-freeze.png') });

  // Return home from frozen screen
  await page.locator('#homeBtn').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

  // 2. Now run SONG normally (normal profile, up to 5 tries) via SONG tab
  const songAttempts = [];
  let finalSongRes = null;
  let lastCi1 = null;

  for (let attempt = 1; attempt <= 5; attempt++) {
    if (attempt === 1) {
      await page.locator('.level-tab[data-level="song"]').tap();
      await page.waitForTimeout(300);
      await page.locator('#startBtn').tap();
    } else {
      await page.locator('#retryBtn').tap();
    }
    await page.waitForFunction((pCi1) => {
      const r = window.__snare.run;
      return r && r.t && r.t.ci1 !== pCi1 && document.getElementById('game').classList.contains('active');
    }, lastCi1, { timeout: 20000 });

    const runData = await page.evaluate(() => {
      const r = window.__snare.run;
      return {
        t: r.t, lat: r.lat,
        ph: {
          id: r.ph.id, level: r.ph.level, name: r.ph.name, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs, pass: r.ph.pass,
          units: r.ph.units.map(u => ({ i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div, grace: u.grace, graces: u.graces })),
        },
      };
    });
    lastCi1 = runData.t.ci1;

    const seed = 10000 + 24 * 100 + attempt;
    const taps = generateHumanTaps(runData.ph, 'normal', seed);
    await page.evaluate((taps) => {
      const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
      taps.forEach(ms => {
        const target = r.t.play + r.lat + ms / 1000;
        setTimeout(() => {
          pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
        }, Math.max(0, (target - c.currentTime) * 1000));
      });
    }, taps);

    if (attempt === 1) {
      const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 30000, polling: 15 });
      await waitAt(runData.t.ci1 + 0.3);
      await page.screenshot({ path: path.join(OUT, 'play-song-leadin.png') });
      await waitAt(runData.t.ci2 + 0.25);
      await page.screenshot({ path: path.join(OUT, 'play-song-ready.png') });
      await waitAt(runData.t.play + (60 / runData.ph.bpm) * 1.1);
      await page.screenshot({ path: path.join(OUT, 'play-song-01.png') });
    }

    await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
    await page.waitForTimeout(550);

    const res = await page.evaluate(() => {
      const r = window.__snare.res;
      return {
        score: r.jr.score, passed: r.passed, pill: document.getElementById('resPill').textContent.trim(),
        counts: r.jr.counts, resHeading: document.getElementById('resHeading').textContent.trim(),
        resTarget: document.getElementById('resTarget').textContent.trim(),
        nextText: document.getElementById('nextBtn').textContent.trim(),
        nextDisabled: document.getElementById('nextBtn').disabled,
      };
    });
    songAttempts.push({ attempt, seed, ...res });
    finalSongRes = res;
    console.log(`[NORMAL SONG] try ${attempt}/5: ${res.score} (${res.pill}) E=${res.counts.exact} O=${res.counts.off} M=${res.counts.miss} X=${res.counts.extra}`);
    if (res.passed) break;
  }
  await page.screenshot({ path: path.join(OUT, 'normal-song-01-final.png') });

  await page.locator('#homeBtn2').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  await page.locator('.level-tab[data-level="song"]').tap();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'title-after-song.png') });

  // Also test title-after-all-cleared by seeding localStorage from playthrough-normal.json
  const pNorm = JSON.parse(fs.readFileSync(path.join(OUT, 'playthrough-normal.json'), 'utf8'));
  const clearedMap = {};
  const bestMap = {};
  for (const s of pNorm.stages) {
    if (s.passed) clearedMap[s.id] = true;
    bestMap[s.id] = Math.max(...s.attempts.map(a => a.score));
  }
  clearedMap['song-shining-star'] = finalSongRes.passed;
  bestMap['song-shining-star'] = Math.max(...songAttempts.map(a => a.score));
  await page.evaluate((data) => {
    localStorage.setItem('snare-mimic-v1', JSON.stringify(data));
  }, { cleared: clearedMap, best: bestMap });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.locator('.level-tab[data-level="beginner"]').tap();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'title-after-beginner.png') });
  await page.locator('.level-tab[data-level="extreme"]').tap();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'title-after-extreme.png') });

  const out = { ext06Res, afterNextSong, errs, songAttempts, finalSongRes };
  fs.writeFileSync(path.join(OUT, 'song-and-bug-check.json'), JSON.stringify(out, null, 2));
  console.log('SONG & BUG CHECK DONE! errs:', errs);
  await browser.close();
})();
