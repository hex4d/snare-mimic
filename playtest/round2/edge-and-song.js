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

async function startStage(page, tier, stagePos, viaRetry = false) {
  if (!viaRetry) {
    await page.locator(`.level-tab[data-level="${tier}"]`).tap();
    await page.waitForTimeout(80);
    await page.locator('.pill-btn').nth(stagePos).tap();
    await page.waitForTimeout(80);
    await page.locator('#startBtn').tap();
  } else {
    await page.locator('#retryBtn').tap();
  }
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  return page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat, minMs: r.minMs,
      ph: {
        id: r.ph.id, name: r.ph.name, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs,
        units: r.ph.units.map(u => ({
          i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good,
          accent: u.accent, ghost: u.ghost, vel: u.vel,
        })),
        hits: r.ph.hits,
      },
    };
  });
}

async function playCustom(page, tier, stagePos, tapFn, opts = {}) {
  const runData = await startStage(page, tier, stagePos, !!opts.viaRetry);
  const taps = tapFn(runData);
  await page.evaluate((taps) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    taps.forEach((t) => {
      const target = (t.absTime != null) ? t.absTime : (r.t.play + r.lat + t.ms / 1000);
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, taps);

  if (opts.onDuringRun) {
    await opts.onDuringRun(runData);
  }

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 120000 });
  await page.waitForTimeout(450);
  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });
  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      score: r.jr.score, passed: r.passed, counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent,
      nextDisabled: document.getElementById('nextBtn').disabled,
      nextText: document.getElementById('nextBtn').textContent,
      retryClass: document.getElementById('retryBtn').className,
      tapsCount: r.taps.length,
      taps: r.taps.map(t => ({ ms: Math.round(t.ms * 10) / 10, vel: t.vel, acc: t.accent })),
      results: r.jr.results.map(x => ({
        i: x.u.i, pos: x.u.pos, type: x.u.type, status: x.status,
        delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
        graceHit: x.graceHit, graceNeed: x.graceNeed, graceAfter: x.graceAfter,
      })),
      extras: r.jr.extras.map(j => Math.round(r.taps[j].ms * 10) / 10),
    };
  });
  if (!opts.stayOnResult) {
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
  await page.waitForTimeout(400);

  const report = {};

  // === 1. SONG MODE (SHINING STAR, 17B, 158 BPM) ===
  const songSnapshots = [];
  report.songNormal = await playCustom(page, 'song', 0, (d) => {
    return generateHumanTaps(d.ph, 'normal', 5001).map(ms => ({ ms }));
  }, {
    stayOnResult: true,
    shot: 'song-normal-result.png',
    onDuringRun: async (d) => {
      const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 60000, polling: 25 });
      await waitAt(d.t.ci1 + 0.5);
      songSnapshots.push(await page.evaluate(() => {
        const r = window.__snare.run;
        return {
          at: 'leadin',
          phase: r.phase,
          hSmall: document.getElementById('hSmall').textContent,
          hBig: document.getElementById('hBig').textContent,
          padClass: document.getElementById('pad').className,
          padLabel: document.getElementById('padLabel').textContent,
          hasSongAudio: !!r.songAudio,
          songAudioType: r.songAudio ? typeof r.songAudio : null,
          songGainType: typeof r.songGain,
          songGainVal: typeof r.songGain === 'number' ? r.songGain : (r.songGain && r.songGain.gain ? r.songGain.gain.value : null),
          songFrom: r.songFrom,
          ctxState: window.__snare.audio.ctx.state,
        };
      }));
      await page.screenshot({ path: path.join(OUT, 'song-leadin.png') });

      // Check GET READY beat 3-4 (pad should NOT light up!)
      await waitAt(d.t.ci2 + (d.t.play - d.t.ci2) * 0.78);
      songSnapshots.push(await page.evaluate(() => {
        const r = window.__snare.run;
        return {
          at: 'getready_beat4',
          phase: r.phase,
          hBig: document.getElementById('hBig').textContent,
          padClass: document.getElementById('pad').className,
          padLabel: document.getElementById('padLabel').textContent,
          hasSongAudio: !!r.songAudio,
        };
      }));
      await page.screenshot({ path: path.join(OUT, 'song-getready-b4.png') });

      // During bar 8 and bar 16
      await waitAt(d.t.play + 7.2 * (d.ph.durMs / 17000));
      await page.screenshot({ path: path.join(OUT, 'song-play-bar8.png') });
      songSnapshots.push(await page.evaluate(() => ({
        at: 'bar8',
        metaBar: document.getElementById('metaBar').textContent,
        tapsSoFar: window.__snare.run.taps.length,
        hasSongAudio: !!window.__snare.run.songAudio,
        verdict: document.querySelector('.impact.verdict')?.textContent,
      })));

      await waitAt(d.t.play + 15.2 * (d.ph.durMs / 17000));
      await page.screenshot({ path: path.join(OUT, 'song-play-bar16.png') });
    },
  });
  report.songSnapshots = songSnapshots;

  // Test SONG mode result screen interactions (bar nav, minimap, ▶ YOU, ▶ MODEL)
  await page.locator('#nextBar').tap();
  await page.waitForTimeout(150);
  const songBar2 = await page.locator('#barLabel').textContent();
  const mmBox = await page.locator('#resMinimap').boundingBox();
  await page.touchscreen.tap(mmBox.x + mmBox.width * (15.5 / 17), mmBox.y + mmBox.height / 2);
  await page.waitForTimeout(150);
  const songBar16 = await page.locator('#barLabel').textContent();
  await page.screenshot({ path: path.join(OUT, 'song-result-bar16.png') });

  await page.locator('#replayYou').tap();
  await page.waitForTimeout(700);
  const songRepYouStart = await page.evaluate(() => ({
    active: !!window.__snare.res.replay,
    who: window.__snare.res.replay?.who,
    bar: window.__snare.res.bar,
    hasSongReplay: !!window.__snare.res.replay?.song,
    keys: window.__snare.res.replay ? Object.keys(window.__snare.res.replay) : null,
  }));
  await page.locator('#replayYou').tap(); // stop replay
  await page.waitForTimeout(120);

  await page.locator('#replayModel').tap();
  await page.waitForTimeout(700);
  const songRepModelStart = await page.evaluate(() => ({
    active: !!window.__snare.res.replay,
    who: window.__snare.res.replay?.who,
    bar: window.__snare.res.bar,
  }));
  await page.locator('#replayModel').tap(); // stop replay
  await page.waitForTimeout(120);
  report.songResultInteractions = { songBar2, songBar16, songRepYouStart, songRepModelStart };

  // Retry SONG mode as skilled and beginner
  report.songSkilled = await playCustom(page, 'song', 0, (d) => generateHumanTaps(d.ph, 'skilled', 5002).map(ms => ({ ms })), {
    viaRetry: true,
    shot: 'song-skilled-result.png',
    stayOnResult: true,
  });
  report.songBeginner = await playCustom(page, 'song', 0, (d) => generateHumanTaps(d.ph, 'beginner', 5003).map(ms => ({ ms })), {
    viaRetry: true,
    shot: 'song-beginner-result.png',
  });

  // Check SONG tab after clearing
  await page.locator('.level-tab[data-level="song"]').tap();
  await page.waitForTimeout(150);
  report.songTabAfter = await page.locator('.level-tab[data-level="song"]').textContent();
  await page.screenshot({ path: path.join(OUT, 'song-title-after.png') });

  // === 2. DP JUDGEMENT & ROUND 2 FIXES ===

  // 2a. 32nd note slightly off (+40ms) on EXT 06 THE GAUNTLET (5.4·1, u.good=26ms) & ADV 06 LINEAR BREAK (1.4·2, u.good=29.8ms)
  report.dp32ndAdv06 = await playCustom(page, 'advanced', 5, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      u.graces.forEach(g => taps.push({ ms: g.ms }));
      if (u.pos === '1.4·2') {
        taps.push({ ms: u.ms + 44 }); // slightly off (between good=29.8 and 55ms)
      } else {
        taps.push({ ms: u.ms });
      }
    });
    return taps;
  }, { shot: 'dp-32nd-adv06.png' });

  report.dp32ndGauntlet = await playCustom(page, 'extreme', 5, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      u.graces.forEach(g => taps.push({ ms: g.ms }));
      if (u.pos === '5.4·1') {
        taps.push({ ms: u.ms + 40 }); // Round 1 failed case: 5.4·1 at +40ms!
      } else {
        taps.push({ ms: u.ms });
      }
    });
    return taps;
  }, { shot: 'dp-32nd-gauntlet.png' });

  // 2b. RUFF with 2 graces vs 1 grace on ADV 05 STREET CADENCE (4.1·1)
  report.ruff2Graces = await playCustom(page, 'advanced', 4, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      if (u.grace === 'ruff') {
        // Only 2 graces!
        taps.push({ ms: u.ms - 72 }, { ms: u.ms - 36 }, { ms: u.ms });
      } else {
        u.graces.forEach(g => taps.push({ ms: g.ms }));
        taps.push({ ms: u.ms });
      }
    });
    return taps;
  }, { shot: 'dp-ruff-2graces.png' });

  report.ruff1Grace = await playCustom(page, 'advanced', 4, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      if (u.grace === 'ruff') {
        taps.push({ ms: u.ms - 36 }, { ms: u.ms });
      } else {
        u.graces.forEach(g => taps.push({ ms: g.ms }));
        taps.push({ ms: u.ms });
      }
    });
    return taps;
  });

  // 2c. GET READY pad state & early tap (BEG 01 & ADV 02)
  const getReadyPadStates = [];
  report.getReadyBeg01 = await playCustom(page, 'beginner', 0, (d) => {
    const beat = 60 / d.ph.bpm;
    return [
      { absTime: d.t.ci2 + 2 * beat }, // beat 3 of GET READY
      { absTime: d.t.play + d.lat - 0.150 },
      { absTime: d.t.play + d.lat - 0.080 },
      ...d.ph.units.map(u => ({ ms: u.ms + 4 })),
    ];
  }, {
    onDuringRun: async (d) => {
      const beat = 60 / d.ph.bpm;
      const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 20000, polling: 20 });
      await waitAt(d.t.ci2 + 3.2 * beat); // beat 4 of GET READY!
      getReadyPadStates.push(await page.evaluate(() => ({
        at: 'beg01_getready_b4',
        padClass: document.getElementById('pad').className,
        padLabel: document.getElementById('padLabel').textContent,
        hBig: document.getElementById('hBig').textContent,
      })));
      await page.screenshot({ path: path.join(OUT, 'fx-getready-b4.png') });
    },
  });
  report.getReadyPadStates = getReadyPadStates;

  report.getReadyAdv02 = await playCustom(page, 'advanced', 1, (d) => {
    return [
      { ms: -100 },
      ...d.ph.hits.map(h => ({ ms: h.ms + 3 })),
    ];
  });

  // 2d. Round 1 Fix #1a & #1b
  report.fix1aAdv02 = await playCustom(page, 'advanced', 1, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      if (u.pos === '1.3·1') {
        taps.push({ ms: u.ms - 25 }, { ms: u.ms + 2 });
      } else if (u.pos === '1.3·2') {
        taps.push({ ms: u.ms - 80.9 });
      } else {
        u.graces.forEach(g => taps.push({ ms: g.ms }));
        taps.push({ ms: u.ms });
      }
    });
    return taps;
  }, { shot: 'fix1a-adv02.png' });

  report.fix1bAdv05 = await playCustom(page, 'advanced', 4, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      if (u.pos === '1.3·2') {
        // skip
      } else if (u.pos === '1.4·1') {
        taps.push({ ms: u.ms - 75 }, { ms: u.ms - 50 }, { ms: u.ms - 25 }, { ms: u.ms });
      } else {
        u.graces.forEach(g => taps.push({ ms: g.ms }));
        taps.push({ ms: u.ms });
      }
    });
    return taps;
  }, { shot: 'fix1b-adv05.png' });

  // === 3. FX & VISUALS CAPTURE ===
  // Capture tap rings & verdicts on INT 02 GHOST FUNK (accent, ghost, off, extra)
  const fxStates = [];
  await playCustom(page, 'intermediate', 1, (d) => {
    return d.ph.units.map((u, idx) => {
      if (idx === 1) return { ms: u.ms + 40 }; // OFF
      return { ms: u.ms };
    }).concat([{ ms: d.ph.units[4].ms + 130 }]); // EXTRA
  }, {
    onDuringRun: async (d) => {
      const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 20000, polling: 15 });
      // During LISTEN on an accent hit
      const firstAcc = d.ph.units.find(u => u.accent);
      await waitAt(d.t.listen + firstAcc.ms / 1000 + 0.04);
      await page.screenshot({ path: path.join(OUT, 'fx-listen-pulse.png') });
      fxStates.push(await page.evaluate(() => ({
        at: 'listen_hit',
        padClass: document.getElementById('pad').className,
        impacts: [...document.querySelectorAll('#pad .impact')].map(el => ({ cls: el.className, text: el.textContent, op: getComputedStyle(el).opacity })),
      })));

      // During PLAY on unit 0 (accent EXACT), unit 1 (OFF), ghost unit, and EXTRA
      const u0 = d.ph.units[0];
      await waitAt(d.t.play + d.lat + u0.ms / 1000 + 0.05);
      await page.screenshot({ path: path.join(OUT, 'fx-play-exact-accent.png') });
      fxStates.push(await page.evaluate(() => ({
        at: 'play_exact_accent',
        verdict: document.querySelector('.impact.verdict')?.textContent,
        verdictCls: document.querySelector('.impact.verdict')?.className,
        impacts: [...document.querySelectorAll('#pad .impact')].map(el => ({ cls: el.className, text: el.textContent, op: getComputedStyle(el).opacity })),
      })));

      const u1 = d.ph.units[1];
      await waitAt(d.t.play + d.lat + (u1.ms + 40) / 1000 + 0.05);
      await page.screenshot({ path: path.join(OUT, 'fx-play-off.png') });
      fxStates.push(await page.evaluate(() => ({
        at: 'play_off',
        verdict: document.querySelector('.impact.verdict')?.textContent,
        verdictCls: document.querySelector('.impact.verdict')?.className,
      })));

      const uGhost = d.ph.units.find(u => u.ghost);
      await waitAt(d.t.play + d.lat + uGhost.ms / 1000 + 0.05);
      await page.screenshot({ path: path.join(OUT, 'fx-play-ghost.png') });

      await waitAt(d.t.play + d.lat + (d.ph.units[4].ms + 130) / 1000 + 0.05);
      await page.screenshot({ path: path.join(OUT, 'fx-play-extra.png') });
      fxStates.push(await page.evaluate(() => ({
        at: 'play_extra',
        verdict: document.querySelector('.impact.verdict')?.textContent,
        verdictCls: document.querySelector('.impact.verdict')?.className,
      })));
    },
  });
  report.fxStates = fxStates;

  // === 4. ZERO TAPS, WRONG RHYTHM, REAL TOUCH, AND NEXT BUTTON ===
  report.zeroTaps = await playCustom(page, 'beginner', 0, () => [], { shot: 'edge-zero-taps.png' });
  report.wrongRhythm = await playCustom(page, 'intermediate', 1, (d) => {
    const beatMs = 60000 / d.ph.bpm;
    const arr = [];
    for (let b = 0; b < 8; b++) arr.push({ ms: b * beatMs + 10 });
    return arr;
  }, { shot: 'edge-wrong-rhythm.png' });

  // Real touch on BEG 01 + NEXT button test
  await page.locator('.level-tab[data-level="beginner"]').tap();
  await page.locator('.pill-btn').nth(0).tap();
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t);
  const b1Run = await page.evaluate(() => {
    const r = window.__snare.run;
    const box = document.getElementById('pad').getBoundingClientRect();
    return { t: r.t, lat: r.lat, units: r.ph.units.map(u => u.ms), cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
  });
  for (const ms of b1Run.units) {
    const targetSec = b1Run.t.play + b1Run.lat + ms / 1000;
    const nowSec = await page.evaluate(() => window.__snare.audio.ctx.currentTime);
    const waitMs = Math.max(0, (targetSec - nowSec) * 1000 - 4);
    if (waitMs > 0) await page.waitForTimeout(waitMs);
    await page.touchscreen.tap(b1Run.cx, b1Run.cy);
  }
  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'));
  await page.waitForTimeout(450);
  report.realTouchBeg01 = await page.evaluate(() => ({
    score: window.__snare.res.jr.score,
    counts: window.__snare.res.jr.counts,
    deltas: window.__snare.res.jr.results.map(r => Math.round(r.delta)),
  }));
  // Tap NEXT button -> should advance to BEG 02!
  await page.locator('#nextBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 10000 });
  report.nextFromBeg01 = await page.evaluate(() => ({
    id: window.__snare.run.ph.id,
    name: window.__snare.run.ph.name,
    badge: document.getElementById('gameBadge').textContent,
  }));
  // Go home from game
  await page.locator('#homeBtn').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

  // === 5. SMALL VIEWPORT (iPhone SE 375x667) CHECKS ===
  await page.setViewportSize({ width: 375, height: 667 });
  await page.locator('.level-tab[data-level="beginner"]').tap();
  await page.locator('.pill-btn').nth(0).tap(); // BEG 01 (now cleared with BEST!)
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'se-title-cleared.png') });
  report.seTitleBand = await page.evaluate(() => {
    const b1 = document.getElementById('band1');
    return {
      text: b1.textContent,
      scrollW: b1.scrollWidth,
      clientW: b1.clientWidth,
      truncated: b1.scrollWidth > b1.clientWidth,
    };
  });

  // Check SE heading clipping on LISTEN IN & GET READY on EXT 06 THE GAUNTLET + FINAL STAGE banner
  await page.locator('.level-tab[data-level="extreme"]').tap();
  await page.locator('.pill-btn').nth(5).tap();
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t);
  const gT = await page.evaluate(() => ({
    t: window.__snare.run.t,
    bannerCls: document.getElementById('banner').className,
    bannerText: document.getElementById('banner').textContent.trim(),
  }));
  report.gauntletBannerAtStart = gT;
  await page.screenshot({ path: path.join(OUT, 'se-gauntlet-banner.png') });
  const seHeadings = {};
  await page.waitForFunction((sec) => window.__snare.audio.ctx.currentTime >= sec, gT.t.listen + 0.35, { timeout: 15000, polling: 20 });
  await page.screenshot({ path: path.join(OUT, 'se-gauntlet-listen.png') });
  seHeadings.listen = await page.evaluate(() => {
    const hs = document.getElementById('hSmall').getBoundingClientRect();
    const hb = document.getElementById('hBig').getBoundingClientRect();
    const hd = document.getElementById('heading').getBoundingClientRect();
    return {
      phase: window.__snare.run?.phase,
      hSmallText: document.getElementById('hSmall').textContent,
      hBigText: document.getElementById('hBig').textContent,
      hSmallBox: { top: hs.top, bottom: hs.bottom, h: hs.height, scrollH: document.getElementById('hSmall').scrollHeight },
      hBigBox: { top: hb.top, bottom: hb.bottom, h: hb.height, scrollH: document.getElementById('hBig').scrollHeight },
      headingBox: { top: hd.top, bottom: hd.bottom, h: hd.height },
    };
  });
  await page.waitForFunction((sec) => window.__snare.audio.ctx.currentTime >= sec, gT.t.ci2 + 0.35, { timeout: 30000, polling: 20 });
  await page.screenshot({ path: path.join(OUT, 'se-gauntlet-ready.png') });
  seHeadings.ready = await page.evaluate(() => {
    const hs = document.getElementById('hSmall').getBoundingClientRect();
    const hb = document.getElementById('hBig').getBoundingClientRect();
    const hd = document.getElementById('heading').getBoundingClientRect();
    return {
      phase: window.__snare.run?.phase,
      hSmallText: document.getElementById('hSmall').textContent,
      hBigText: document.getElementById('hBig').textContent,
      hSmallBox: { top: hs.top, bottom: hs.bottom, h: hs.height, scrollH: document.getElementById('hSmall').scrollHeight },
      hBigBox: { top: hb.top, bottom: hb.bottom, h: hb.height, scrollH: document.getElementById('hBig').scrollHeight },
      headingBox: { top: hd.top, bottom: hd.bottom, h: hd.height },
    };
  });
  report.seHeadings = seHeadings;

  fs.writeFileSync(path.join(OUT, 'edge-and-song.json'), JSON.stringify({ report, errs }, null, 2));
  console.log('EDGE & SONG DONE, errs:', errs.length);
  await browser.close();
})();
