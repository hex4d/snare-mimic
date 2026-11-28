const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  const out = {};

  // 1. Inspect compiled exact/good windows across tiers (BEG 01, ADV 06, EXT 06, SONG)
  out.windows = await page.evaluate(() => {
    const pick = [0, 5, 6, 12, 17, 18, 23, 24];
    return pick.map(idx => {
      const ph = window.__snare.compiled[idx];
      return {
        idx, id: ph.id, name: ph.name, bpm: ph.bpm,
        units: ph.units.slice(0, 12).map(u => ({ pos: u.pos, div: u.div, ms: Math.round(u.ms*10)/10, dur: Math.round(u.dur*10)/10, exact: Math.round(u.exact*10)/10, good: Math.round(u.good*10)/10 })),
      };
    });
  });

  // 2. Check #banner on EXT 06 THE GAUNTLET immediately & over 2.5s
  await page.locator('.level-tab[data-level="extreme"]').tap();
  await page.locator('.pill-btn').nth(5).tap();
  await page.locator('#startBtn').tap();
  const bannerLog = [];
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(100);
    const st = await page.evaluate(() => {
      const b = document.getElementById('banner');
      return { cls: b.className, op: getComputedStyle(b).opacity, vis: getComputedStyle(b).visibility, text: b.textContent.trim(), phase: window.__snare.run?.phase };
    });
    bannerLog.push({ tMs: (i + 1) * 100, ...st });
    if (st.op !== '0' && bannerLog.filter(x => x.op !== '0').length === 2) {
      await page.screenshot({ path: path.join(OUT, 'gauntlet-banner-visible.png') });
    }
  }
  out.bannerLog = bannerLog;
  await page.locator('#homeBtn').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

  // 3. Check dp32ndAdv06 details: print units 8..13 and exact tap timestamps
  await page.locator('.level-tab[data-level="advanced"]').tap();
  await page.locator('.pill-btn').nth(5).tap();
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t);
  const adv06Units = await page.evaluate(() => window.__snare.run.ph.units.map(u => ({ i: u.i, pos: u.pos, div: u.div, ms: u.ms, exact: u.exact, good: u.good, graces: u.graces })));
  out.adv06Units = adv06Units.slice(8, 15);
  await page.evaluate((units) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    units.forEach(u => {
      u.graces.forEach(g => {
        const target = r.t.play + r.lat + g.ms / 1000;
        setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 })), Math.max(0, (target - c.currentTime) * 1000));
      });
      const offset = u.pos === '1.4·2' ? 44 : 0;
      const target = r.t.play + r.lat + (u.ms + offset) / 1000;
      setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 })), Math.max(0, (target - c.currentTime) * 1000));
    });
  }, adv06Units);
  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'));
  await page.waitForTimeout(300);
  out.adv06Detail = await page.evaluate(() => ({
    score: window.__snare.res.jr.score,
    counts: window.__snare.res.jr.counts,
    taps: window.__snare.res.taps.slice(7, 15).map(t => Math.round(t.ms * 10) / 10),
    results: window.__snare.res.jr.results.slice(8, 14).map(x => ({ pos: x.u.pos, status: x.status, delta: x.delta })),
    extras: window.__snare.res.jr.extras.map(j => Math.round(window.__snare.res.taps[j].ms * 10) / 10),
  }));
  await page.locator('#homeBtn2').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

  // 4. Check SONG audio state and replay details
  await page.locator('.level-tab[data-level="song"]').tap();
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t);
  await page.waitForTimeout(500);
  out.songAudioRun = await page.evaluate(() => {
    const r = window.__snare.run;
    const a = window.__snare.audio;
    return {
      audioKeys: Object.keys(a),
      songBufLoaded: !!(a.songBuf || a.songs || a.buffers),
      audioInspect: Object.fromEntries(Object.keys(a).map(k => [k, a[k] === null ? null : typeof a[k] === 'object' ? (a[k].constructor?.name || 'object') : a[k]])),
      runSongKeys: Object.keys(r).filter(k => k.toLowerCase().includes('song')),
      songGainVal: r.songGain?.gain?.value,
      songFrom: r.songFrom,
    };
  });
  await page.locator('#homeBtn').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

  // 5. Check BEG 01 with 3 different beginner seeds (1001, 1004, 1005)
  function makeRng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function randNorm(rng) { return Math.sqrt(-2 * Math.log(Math.max(1e-9, rng()))) * Math.cos(2 * Math.PI * rng()); }
  function genBeg(ph, seed) {
    const rng = makeRng(seed);
    const raw = [];
    for (const u of ph.units) {
      const wobble = Math.sin((u.ms / 1500) * Math.PI) * 15;
      const m = u.ms + 24 + wobble + randNorm(rng) * 38;
      raw.push(m);
      if (rng() < 0.06) raw.push(m + 85 + rng() * 60);
    }
    return raw.sort((a,b)=>a-b);
  }
  out.beg01MultiSeed = [];
  for (const seed of [1004, 1005, 1006]) {
    await page.locator('.level-tab[data-level="beginner"]').tap();
    await page.locator('.pill-btn').nth(0).tap();
    await page.locator('#startBtn').tap();
    await page.waitForFunction(() => window.__snare.run && window.__snare.run.t);
    const ph = await page.evaluate(() => ({ units: window.__snare.run.ph.units.map(u => ({ ms: u.ms })) }));
    const taps = genBeg(ph, seed);
    await page.evaluate((taps) => {
      const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
      taps.forEach(ms => {
        const target = r.t.play + r.lat + ms / 1000;
        setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 })), Math.max(0, (target - c.currentTime) * 1000));
      });
    }, taps);
    await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'));
    await page.waitForTimeout(300);
    out.beg01MultiSeed.push(await page.evaluate((seed) => ({
      seed,
      score: window.__snare.res.jr.score,
      counts: window.__snare.res.jr.counts,
      results: window.__snare.res.jr.results.map(x => ({ pos: x.u.pos, status: x.status, delta: x.delta != null ? Math.round(x.delta) : null })),
    }), seed));
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }

  fs.writeFileSync(path.join(OUT, 'followup.json'), JSON.stringify(out, null, 2));
  console.log('FOLLOWUP DONE');
  await browser.close();
})();
