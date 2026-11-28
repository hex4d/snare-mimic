const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

async function playCustom(page, stageIdx, tapFn, opts = {}) {
  await page.locator('.pill-btn').nth(stageIdx).tap();
  await page.waitForTimeout(100);
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  const runData = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat, minMs: r.minMs,
      units: r.ph.units.map((u) => ({ i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, exact: u.exact, good: u.good, graces: u.graces, vel: u.vel, accent: u.accent })),
      hits: r.ph.hits,
    };
  });
  const taps = tapFn(runData);
  await page.evaluate((taps) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    taps.forEach((t) => {
      const target = (t.absTime != null) ? t.absTime : (r.t.play + r.lat + t.ms / 1000);
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, taps);
  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 120000 });
  await page.waitForTimeout(420);
  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });
  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      score: r.jr.score, passed: r.passed, counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent,
      nextDisabled: document.getElementById('nextBtn').disabled,
      nextClass: document.getElementById('nextBtn').className,
      retryClass: document.getElementById('retryBtn').className,
      taps: r.taps.map((t) => ({ ms: Math.round(t.ms * 10) / 10, vel: t.vel, acc: t.accent })),
      results: r.jr.results.map((x) => ({
        i: x.u.i, pos: x.u.pos, type: x.u.type, status: x.status,
        delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
        graceHit: x.graceHit, graceNeed: x.graceNeed, graceAfter: x.graceAfter,
      })),
      extras: r.jr.extras.map((j) => Math.round(r.taps[j].ms * 10) / 10),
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
  page.on('pageerror', (e) => errs.push(String(e)));

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const report = {};

  // 1. Inspect Fix #2 (GRACE spacing across all 7 stages) & Fix #4 (touch-action / audio)
  report.compiledInspection = await page.evaluate(() => {
    const out = [];
    window.__snare.compiled.forEach((ph) => {
      ph.units.forEach((u, i) => {
        if (u.graces && u.graces.length) {
          const prev = i > 0 ? ph.units[i - 1] : null;
          const gapPrev = prev ? u.ms - prev.ms : null;
          const sp = u.graces.length > 1 ? (u.graces[1].ms - u.graces[0].ms) : (u.ms - u.graces[0].ms);
          out.push({
            stage: ph.id, bpm: ph.bpm, pos: u.pos, type: u.type,
            prevType: prev ? prev.type : null, prevDur: prev ? prev.dur : null,
            gapPrevMs: gapPrev ? Math.round(gapPrev * 10) / 10 : null,
            spMs: Math.round(sp * 10) / 10,
            totalSpanMs: Math.round((u.ms - u.graces[0].ms) * 10) / 10,
          });
        }
      });
    });
    return out;
  });

  report.fix4Check = await page.evaluate(() => {
    const cs = (sel) => {
      const el = document.querySelector(sel);
      return el ? getComputedStyle(el).touchAction : null;
    };
    return {
      htmlTouchAction: cs('html'),
      bodyTouchAction: cs('body'),
      padAreaTouchAction: cs('.pad-area'),
      padTouchAction: cs('.pad'),
      listTouchAction: cs('.list'),
      btnTouchAction: cs('#startBtn'),
    };
  });

  // 2. Zero taps (Stage 1)
  report.zeroTaps = await playCustom(page, 0, () => [], { shot: 'edge-s1-zero-taps.png' });

  // 3. GET READY early taps test (Stage 1: tap at beat 3, beat 4 (-150ms), and -80ms before play, plus rest of phrase)
  report.getReadyS1 = await playCustom(page, 0, (d) => {
    const beat = 60 / 96;
    return [
      { absTime: d.t.ci2 + 2 * beat }, // GET READY "2" (beat 3)
      { absTime: d.t.play + d.lat - 0.150 }, // -150ms (outside minMs=-90)
      { absTime: d.t.play + d.lat - 0.080 }, // -80ms (inside minMs=-90! Will it become EXTRA and consume beat 1?)
      ...d.units.map((u) => ({ ms: u.ms + 5 })),
    ];
  }, { shot: 'edge-s1-getready-tap.png' });

  // 4. GET READY early taps test on Stage 4 (starts with FA8, grace at -34ms, minMs=-124ms)
  report.getReadyS4 = await playCustom(page, 3, (d) => {
    return [
      { ms: -100 }, // during GET READY beat 4, inside minMs=-124!
      ...d.hits.map((h) => ({ ms: h.ms + 3 })),
    ];
  }, { shot: 'edge-s4-getready-tap.png' });

  // 5. Wrong rhythm (steady quarter notes on Stage 2 GHOST FUNK)
  report.wrongRhythmS2 = await playCustom(page, 1, (d) => {
    const beatMs = 60000 / 100;
    const arr = [];
    for (let b = 0; b < 8; b++) arr.push({ ms: b * beatMs + 10 });
    return arr;
  }, { shot: 'edge-s2-wrong-rhythm.png' });

  // 6. Fix #1a reproduction on Stage 4: 1.3·1 (FA16) at -25ms, +2ms, and 1.3·2 (n16) early at -80.9ms
  report.fix1aStage4 = await playCustom(page, 3, (d) => {
    const taps = [];
    d.units.forEach((u) => {
      if (u.pos === '1.3·1') {
        taps.push({ ms: u.ms - 25 });
        taps.push({ ms: u.ms + 2 });
      } else if (u.pos === '1.3·2') {
        taps.push({ ms: u.ms - 80.9 });
      } else {
        u.graces.forEach((g) => taps.push({ ms: g.ms }));
        taps.push({ ms: u.ms });
      }
    });
    return taps;
  }, { shot: 'fix1a-s4-result.png' });

  // 7. Fix #1b reproduction on Stage 5: skip unit right before 4.1·1 (RA8)? Wait: 4.1·1 is after 3.4·3 (FA8).
  // Skip 3.4·3 (FA8) and hit 4.1·1 (RA8) early at -75, -50, -25, 0. Also test skipping 4.1·3 (n16) -> 4.2·1 (A8).
  // Better yet, Stage 7 4.3·3 (A8) skipped -> 4.4·1 (RA8) at -75, -50, -25, 0! Let's test Stage 5 skipping 1.3·2 (n8) -> 1.4·1 (DA8) at -75, -50, -25, 0!
  report.fix1bStage5 = await playCustom(page, 4, (d) => {
    const taps = [];
    d.units.forEach((u) => {
      if (u.pos === '1.3·2') {
        // skip 1.3·2 intentionally!
      } else if (u.pos === '1.4·1') {
        taps.push({ ms: u.ms - 75 }, { ms: u.ms - 50 }, { ms: u.ms - 25 }, { ms: u.ms });
      } else {
        u.graces.forEach((g) => taps.push({ ms: g.ms }));
        taps.push({ ms: u.ms });
      }
    });
    return taps;
  }, { shot: 'fix1b-s5-result.png' });

  // 8. Real Playwright touchscreen.tap test on Stage 1 + Replay test (▶ YOU / ▶ MODEL) on Stage 2
  await page.locator('.pill-btn').nth(0).tap();
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t);
  const s1Run = await page.evaluate(() => {
    const r = window.__snare.run;
    const box = document.getElementById('pad').getBoundingClientRect();
    return { t: r.t, lat: r.lat, units: r.ph.units.map((u) => u.ms), cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
  });
  for (const ms of s1Run.units) {
    const targetSec = s1Run.t.play + s1Run.lat + ms / 1000;
    const nowSec = await page.evaluate(() => window.__snare.audio.ctx.currentTime);
    const waitMs = Math.max(0, (targetSec - nowSec) * 1000 - 4);
    if (waitMs > 0) await page.waitForTimeout(waitMs);
    await page.touchscreen.tap(s1Run.cx, s1Run.cy);
  }
  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'));
  await page.waitForTimeout(400);
  report.realTouchS1 = await page.evaluate(() => ({
    score: window.__snare.res.jr.score,
    counts: window.__snare.res.jr.counts,
    deltas: window.__snare.res.jr.results.map((r) => Math.round(r.delta)),
  }));
  await page.screenshot({ path: path.join(OUT, 'edge-s1-realtouch-result.png') });
  await page.locator('#homeBtn2').tap();

  // 9. Stage 2 replay (▶ YOU and ▶ MODEL) + Ghost/Accent pickResponse velocity check
  report.s2ReplayCheck = await playCustom(page, 1, (d) => {
    // Hit ghosts slightly off (+18ms) and accents slightly early (-15ms) to inspect returned vel
    return d.units.map((u) => ({ ms: u.ms + (u.ghost ? 18 : -15) }));
  }, { stayOnResult: true, shot: 'edge-s2-ghost-accent-result.png' });

  await page.locator('#replayYou').tap();
  await page.waitForTimeout(300);
  const repYouStart = await page.evaluate(() => ({ active: !!window.__snare.res.replay, who: window.__snare.res.replay?.who, tick: window.__snare.res.replay?.tick, bar: window.__snare.res.bar }));
  await page.waitForTimeout(2800);
  const repYouMid = await page.evaluate(() => ({ active: !!window.__snare.res.replay, tick: window.__snare.res.replay?.tick, bar: window.__snare.res.bar }));
  await page.screenshot({ path: path.join(OUT, 'edge-s2-replay-you.png') });
  await page.waitForFunction(() => !window.__snare.res.replay, null, { timeout: 10000 });
  const repYouEnd = await page.evaluate(() => ({ active: !!window.__snare.res.replay, bar: window.__snare.res.bar }));

  await page.locator('#replayModel').tap();
  await page.waitForTimeout(500);
  const repModelStart = await page.evaluate(() => ({ active: !!window.__snare.res.replay, who: window.__snare.res.replay?.who, tick: window.__snare.res.replay?.tick }));
  // Toggle off mid-replay
  await page.locator('#replayModel').tap();
  await page.waitForTimeout(100);
  const repModelToggled = await page.evaluate(() => ({ active: !!window.__snare.res.replay }));
  report.replayState = { repYouStart, repYouMid, repYouEnd, repModelStart, repModelToggled };

  // 10. Small viewport (iPhone SE 375x667) check on Title, Game, Result
  await page.setViewportSize({ width: 375, height: 667 });
  await page.locator('#homeBtn2').tap();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'se-title.png') });
  await page.locator('.pill-btn').nth(6).tap(); // Stage 7
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 'se-s7-game.png') });
  const sePadMetrics = await page.evaluate(() => {
    const p = document.getElementById('pad').getBoundingClientRect();
    const pa = document.querySelector('.pad-area').getBoundingClientRect();
    return { padW: p.width, padH: p.height, areaW: pa.width, areaH: pa.height, appScrollH: document.getElementById('app').scrollHeight, appClientH: document.getElementById('app').clientHeight };
  });
  report.sePadMetrics = sePadMetrics;

  fs.writeFileSync(path.join(OUT, 'edge-and-fixes.json'), JSON.stringify(report, null, 2));
  console.log('EDGE & FIXES DONE, errs:', errs.length);
  await browser.close();
})();
