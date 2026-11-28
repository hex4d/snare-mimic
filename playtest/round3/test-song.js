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
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rng());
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

async function runSong(page, tapPlanFn, opts = {}) {
  if (!opts.viaRetry) {
    await page.locator('.level-tab[data-level="song"]').tap();
    await page.waitForTimeout(100);
    await page.locator('#startBtn').tap();
  } else {
    await page.locator('#retryBtn').tap();
  }
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  const runData = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat, minMs: r.minMs, songFrom: r.songFrom,
      ph: {
        id: r.ph.id, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs,
        bar0Sec: r.ph.bar0Sec, beatSec: r.ph.beatSec, leadInBars: r.ph.leadInBars, versions: r.ph.versions,
        units: r.ph.units.map(u => ({ i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div, grace: u.grace, graces: u.graces, exact: u.exact, good: u.good, accent: u.accent, vel: u.vel })),
      },
    };
  });

  const tapMsList = tapPlanFn(runData);
  await page.evaluate((tapMsList) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    tapMsList.forEach(ms => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, tapMsList);

  const syncLog = [];
  if (opts.trackSync) {
    // Check sync at leadIn, getReady, and bars 1, 4, 7, 8, 11, 12, 16
    const checkpoints = [
      { label: 'leadin_b1', sec: runData.t.ci1 + 0.1 },
      { label: 'leadin_b3', sec: runData.t.ci1 + 8 * runData.ph.beatSec + 0.05 },
      { label: 'getready_b4', sec: runData.t.ci2 + 3.1 * runData.ph.beatSec },
      { label: 'bar1_b2', sec: runData.t.play + 1.05 * runData.ph.beatSec },
      { label: 'bar4_b1', sec: runData.t.play + 12.05 * runData.ph.beatSec },
      { label: 'bar7_b4', sec: runData.t.play + 27.1 * runData.ph.beatSec },
      { label: 'bar8_b4', sec: runData.t.play + 31.6 * runData.ph.beatSec },
      { label: 'bar11_b2', sec: runData.t.play + 41.1 * runData.ph.beatSec },
      { label: 'bar12_b3', sec: runData.t.play + 46.1 * runData.ph.beatSec },
      { label: 'bar16_b4', sec: runData.t.play + 63.6 * runData.ph.beatSec },
    ];
    for (const cp of checkpoints) {
      await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, cp.sec, { timeout: 40000, polling: 15 });
      const snap = await page.evaluate((label) => {
        const r = window.__snare.run;
        const c = window.__snare.audio.ctx;
        const t = c.currentTime;
        const songPosSec = r.songFrom + (t - r.t.ci1);
        const analysisBarFrom0 = (songPosSec - 0.7843) / 1.51900;
        const analysisBeatFromPlay = (t - r.t.play) / 0.379750;
        return {
          label,
          ctxTime: t,
          phase: r.phase,
          metaBar: document.getElementById('metaBar').textContent,
          hSmall: document.getElementById('hSmall').textContent,
          hBig: document.getElementById('hBig').textContent,
          padClass: document.getElementById('pad').className,
          padLabel: document.getElementById('padLabel').textContent,
          songPosSec: Math.round(songPosSec * 10000) / 10000,
          analysisBarFrom0: Math.round(analysisBarFrom0 * 1000) / 1000,
          analysisBeatFromPlay: Math.round(analysisBeatFromPlay * 1000) / 1000,
          verdict: document.querySelector('.impact.verdict')?.textContent || null,
          tapsLen: r.taps.length,
        };
      }, cp.label);
      syncLog.push(snap);
      if (opts.shotCheckpoints && opts.shotCheckpoints.includes(cp.label)) {
        await page.screenshot({ path: path.join(OUT, `song-${cp.label}.png`) });
      }
    }
  }

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(450);
  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      score: r.jr.score,
      passed: r.passed,
      counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent,
      totals: document.getElementById('totals').textContent,
      nextDisabled: document.getElementById('nextBtn').disabled,
      retryClass: document.getElementById('retryBtn').className,
      retryText: document.getElementById('retryBtn').textContent,
      tapsCount: r.taps.length,
      results: r.jr.results.map(x => ({
        pos: x.u.pos, type: x.u.type, status: x.status,
        delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
      })),
      extras: r.jr.extras.map(j => Math.round(r.taps[j].ms * 10) / 10),
    };
  });

  return { runData, syncLog, res };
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

  // 1. Normal profile with full sync tracking + screenshots of key bars
  report.normal = await runSong(page, (d) => generateHumanTaps(d.ph, 'normal', 5001), {
    trackSync: true,
    shotCheckpoints: ['leadin_b1', 'getready_b4', 'bar7_b4', 'bar8_b4', 'bar11_b2', 'bar12_b3', 'bar16_b4'],
    shot: 'song-normal-result.png',
  });

  // Compute chart-to-song-timestamp table for all 39 notes
  const rd = report.normal.runData;
  const chorusStartInShort = rd.songFrom + (rd.t.play - rd.t.ci1);
  report.noteTimingAudit = rd.ph.units.map(u => {
    const songSec = chorusStartInShort + u.ms / 1000;
    const beatFromBar0 = (songSec - 0.7843) / 0.379750; // beat 0 is k=0 bar0Sec
    const barIndex = Math.floor(beatFromBar0 / 4);
    const beatInBar = beatFromBar0 - barIndex * 4;
    const sixteenthInBar = Math.round(beatInBar * 4);
    const gridDeltaMs = (beatFromBar0 - Math.round(beatFromBar0 * 4) / 4) * 379.750;
    return {
      i: u.i, pos: u.pos, type: u.type, ms: Math.round(u.ms * 100) / 100,
      songSec: Math.round(songSec * 10000) / 10000,
      shortBar: barIndex, // bar 23..38
      beatInBar: Math.round(beatInBar * 1000) / 1000,
      sixteenthSlot: sixteenthInBar,
      gridDeltaMs: Math.round(gridDeltaMs * 100) / 100,
    };
  });

  // Check result screen bar jumps & replay with song sync
  await page.locator('#nextBar').tap();
  await page.waitForTimeout(150);
  const resBar2 = await page.locator('#barLabel').textContent();
  const mmBox = await page.locator('#resMinimap').boundingBox();
  await page.touchscreen.tap(mmBox.x + mmBox.width * (7.5 / 16), mmBox.y + mmBox.height / 2);
  await page.waitForTimeout(150);
  const resBar8 = await page.locator('#barLabel').textContent();
  await page.screenshot({ path: path.join(OUT, 'song-result-bar8.png') });
  await page.touchscreen.tap(mmBox.x + mmBox.width * (15.5 / 16), mmBox.y + mmBox.height / 2);
  await page.waitForTimeout(150);
  const resBar16 = await page.locator('#barLabel').textContent();
  await page.screenshot({ path: path.join(OUT, 'song-result-bar16.png') });

  // Test replay YOU and replay MODEL
  await page.locator('#replayYou').tap();
  await page.waitForTimeout(250);
  const repYouSamples = [];
  for (const ms of [0, 1600, 3200]) {
    if (ms > 0) await page.waitForTimeout(1600);
    repYouSamples.push(await page.evaluate(() => {
      const rep = window.__snare.res.replay;
      const c = window.__snare.audio.ctx;
      return rep ? {
        who: rep.who,
        bar: window.__snare.res.bar,
        barLabel: document.getElementById('barLabel').textContent,
        elapsed: Math.round((c.currentTime - rep.t0) * 1000) / 1000,
        hasSongGain: !!rep.songGain,
      } : null;
    }));
  }
  await page.locator('#replayYou').tap(); // stop
  await page.waitForTimeout(150);
  const repYouStopped = await page.evaluate(() => !!window.__snare.res.replay);

  await page.locator('#replayModel').tap();
  await page.waitForTimeout(500);
  const repModelSample = await page.evaluate(() => {
    const rep = window.__snare.res.replay;
    return rep ? { who: rep.who, bar: window.__snare.res.bar, barLabel: document.getElementById('barLabel').textContent, hasSongGain: !!rep.songGain } : null;
  });
  await page.locator('#replayModel').tap(); // stop

  report.resultInteractions = { resBar2, resBar8, resBar16, repYouSamples, repYouStopped, repModelSample };

  // 2. Skilled profile (via RETRY)
  report.skilled = await runSong(page, (d) => generateHumanTaps(d.ph, 'skilled', 5002), {
    viaRetry: true,
    shot: 'song-skilled-result.png',
  });

  // 3. Beginner profile (via RETRY)
  report.beginner = await runSong(page, (d) => generateHumanTaps(d.ph, 'beginner', 5003), {
    viaRetry: true,
    shot: 'song-beginner-result.png',
  });

  // 4. Backbeat-only play style (only hitting .2 and .4 beats, ignoring all fill notes!)
  report.backbeatOnly = await runSong(page, (d) => {
    return d.ph.units
      .filter(u => u.pos.endsWith('.2') || u.pos.endsWith('.4'))
      .map(u => u.ms + 5);
  }, {
    viaRetry: true,
    shot: 'song-backbeat-only-result.png',
  });

  // 5. Real touch play style on SONG mode (tap all 39 hits with touchscreen.tap)
  await page.locator('#retryBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  const rtRun = await page.evaluate(() => {
    const r = window.__snare.run;
    const box = document.getElementById('pad').getBoundingClientRect();
    return { t: r.t, lat: r.lat, units: r.ph.units.map(u => ({ pos: u.pos, ms: u.ms })), cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
  });
  for (const u of rtRun.units) {
    const targetSec = rtRun.t.play + rtRun.lat + u.ms / 1000;
    const nowSec = await page.evaluate(() => window.__snare.audio.ctx.currentTime);
    const waitMs = (targetSec - nowSec) * 1000 - 3;
    if (waitMs > 1) await page.waitForTimeout(waitMs);
    await page.touchscreen.tap(rtRun.cx, rtRun.cy);
  }
  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 30000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, 'song-realtouch-result.png') });
  report.realTouch = await page.evaluate(() => ({
    score: window.__snare.res.jr.score,
    passed: window.__snare.res.passed,
    counts: window.__snare.res.jr.counts,
    deltas: window.__snare.res.jr.results.map(x => ({ pos: x.u.pos, status: x.status, delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null })),
    extras: window.__snare.res.jr.extras.length,
  }));

  // Return home and check SONG tab cleared badge
  await page.locator('#homeBtn2').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  await page.locator('.level-tab[data-level="song"]').tap();
  await page.waitForTimeout(150);
  report.songTabAfter = await page.locator('.level-tab[data-level="song"]').textContent();
  await page.screenshot({ path: path.join(OUT, 'song-title-after.png') });

  // Trim runData.ph.units from output to keep JSON tidy
  for (const k of ['normal', 'skilled', 'beginner', 'backbeatOnly']) {
    delete report[k].runData.ph.units;
  }

  fs.writeFileSync(path.join(OUT, 'song-report.json'), JSON.stringify({ report, errs }, null, 2));
  console.log('SONG TEST DONE! errs:', errs.length,
    'normal:', report.normal.res.score,
    'skilled:', report.skilled.res.score,
    'beginner:', report.beginner.res.score,
    'backbeatOnly:', report.backbeatOnly.res.score,
    'realTouch:', report.realTouch.score);
  await browser.close();
})();
