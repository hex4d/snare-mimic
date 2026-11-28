const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

async function playOnce(page, tier, pos, tapFn, opts = {}) {
  await page.locator(`.level-tab[data-level="${tier}"]`).tap();
  await page.waitForTimeout(80);
  await page.locator('.pill-btn').nth(pos).tap();
  await page.waitForTimeout(80);
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  const runData = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat,
      ph: { id: r.ph.id, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs, units: r.ph.units.map(u => ({ pos: u.pos, ms: u.ms, good: u.good, exact: u.exact, graces: u.graces })) }
    };
  });
  const taps = tapFn(runData);
  await page.evaluate((taps) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    taps.forEach(ms => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 })), Math.max(0, (target - c.currentTime) * 1000));
    });
  }, taps);
  if (opts.onDuringRun) await opts.onDuringRun(runData);
  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(350);
  const res = await page.evaluate(() => ({
    score: window.__snare.res.jr.score,
    passed: window.__snare.res.passed,
    pill: document.getElementById('resPill').textContent,
    counts: window.__snare.res.jr.counts,
    results: window.__snare.res.jr.results.map(x => ({ pos: x.u.pos, status: x.status, delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null, good: x.u.good })),
    extras: window.__snare.res.jr.extras.map(j => Math.round(window.__snare.res.taps[j].ms * 10) / 10),
  }));
  await page.locator('#homeBtn2').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  return res;
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);

  const out = {};

  // 1. BEG 01: test +98ms and +110ms exact timing check
  out.beg01Late98 = await playOnce(page, 'beginner', 0, (d) =>
    d.ph.units.map((u, i) => i === 1 ? u.ms + 98 : u.ms)
  );
  out.beg01Late110 = await playOnce(page, 'beginner', 0, (d) =>
    d.ph.units.map((u, i) => i === 1 ? u.ms + 110 : u.ms)
  );
  // Also test BEG 01 with 1 EXTRA only vs 2 EXTRAs
  out.beg01TwoExtra = await playOnce(page, 'beginner', 0, (d) =>
    [...d.ph.units.map(u => u.ms), d.ph.units[0].ms + 220, d.ph.units[3].ms + 220]
  );

  // 2. EXT 06 THE GAUNTLET: aim for ~76-78 score (hit ~88 exact, miss ~24 -> ~78)
  out.gauntlet77 = await playOnce(page, 'extreme', 5, (d) => {
    const taps = [];
    d.ph.units.forEach((u, i) => {
      if (i % 5 === 0) return; // miss 23 units (~79%)
      u.graces.forEach(g => taps.push(g.ms));
      taps.push(u.ms);
    });
    return taps;
  });

  // 3. SONG mode: pure 2 & 4 backbeats (31 hits, skipping 8 non-backbeat fill hits) + check metaBar transition around Bar 4
  const metaBarCheck = [];
  out.songPureBackbeats31 = await playOnce(page, 'song', 0, (d) => {
    return d.ph.units
      .filter(u => u.pos.includes('.2') || u.pos.includes('.4'))
      // Wait: 8.4·1 is beat 4.5 (offbeat!), 8.4·2 is beat 4.75! Only .2, .4, 7.4·1, 11.2·1, 16.4·1 are on beats 2 & 4!
      .filter(u => !['8.4·1', '8.4·2', '7.4·2', '11.2·2', '16.4·2'].includes(u.pos))
      .map(u => u.ms);
  }, {
    onDuringRun: async (d) => {
      const bar4Start = d.t.play + 12 * (60 / d.ph.bpm);
      const waitAt = (s) => page.waitForFunction(sec => window.__snare.audio.ctx.currentTime >= sec, s, { timeout: 30000, polling: 10 });
      await waitAt(bar4Start + 0.005);
      metaBarCheck.push(await page.evaluate((bar4Start) => ({
        at: 'bar4_+5ms',
        dtFromPlayMs: Math.round((window.__snare.audio.ctx.currentTime - bar4Start) * 1000),
        latMs: Math.round(window.__snare.run.lat * 1000),
        metaBar: document.getElementById('metaBar').textContent,
      }), bar4Start));
      await waitAt(bar4Start + d.lat + 0.020);
      metaBarCheck.push(await page.evaluate((bar4Start) => ({
        at: 'bar4_+lat+20ms',
        dtFromPlayMs: Math.round((window.__snare.audio.ctx.currentTime - bar4Start) * 1000),
        latMs: Math.round(window.__snare.run.lat * 1000),
        metaBar: document.getElementById('metaBar').textContent,
      }), bar4Start));
    },
  });
  out.metaBarCheck = metaBarCheck;

  fs.writeFileSync(path.join(OUT, 'followup-report.json'), JSON.stringify(out, null, 2));
  console.log('FOLLOWUP DONE:', JSON.stringify({
    beg01Late98: { score: out.beg01Late98.score, counts: out.beg01Late98.counts, u1: out.beg01Late98.results[1] },
    beg01Late110: { score: out.beg01Late110.score, counts: out.beg01Late110.counts, u1: out.beg01Late110.results[1] },
    beg01TwoExtra: { score: out.beg01TwoExtra.score, counts: out.beg01TwoExtra.counts },
    gauntlet77: { score: out.gauntlet77.score, passed: out.gauntlet77.passed, pill: out.gauntlet77.pill, counts: out.gauntlet77.counts },
    songPureBackbeats31: { score: out.songPureBackbeats31.score, passed: out.songPureBackbeats31.passed, pill: out.songPureBackbeats31.pill, counts: out.songPureBackbeats31.counts },
    metaBarCheck: out.metaBarCheck,
  }, null, 2));
  await browser.close();
})();
