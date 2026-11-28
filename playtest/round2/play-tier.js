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

// Same human profiles as Round 1 for direct comparability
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

    if (rng() < cfg.extraProb) {
      rawTaps.push(mainMs + 85 + rng() * 60);
    }
  }

  rawTaps.sort((a, b) => a - b);
  const taps = [];
  for (const t of rawTaps) {
    if (taps.length === 0 || t - taps[taps.length - 1] >= Math.min(28, cfg.minGapMs * 0.7)) {
      taps.push(t);
    }
  }
  return taps;
}

async function runOne(page, tier, stagePos, profileName, seed, opts = {}) {
  const label = opts.label || `${tier.slice(0, 3)}-${String(stagePos + 1).padStart(2, '0')}-${profileName}`;

  if (!opts.viaRetry) {
    await page.locator(`.level-tab[data-level="${tier}"]`).tap();
    await page.waitForTimeout(80);
    await page.locator('.pill-btn').nth(stagePos).tap();
    await page.waitForTimeout(100);
    if (opts.shotTitle) {
      await page.screenshot({ path: path.join(OUT, `${label}-title.png`) });
    }
    await page.locator('#startBtn').tap();
  } else {
    await page.locator('#retryBtn').tap();
  }

  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });

  if (opts.shotBanner) {
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, `${label}-banner.png`) });
  }

  const info = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      id: r.ph.id,
      level: r.ph.level,
      name: r.ph.name,
      bpm: r.ph.bpm,
      nBars: r.ph.nBars,
      unitsCount: r.ph.units.length,
      hitsCount: r.ph.hits.length,
      durMs: r.ph.durMs,
      t: r.t,
      lat: r.lat,
      badge: document.getElementById('gameBadge').textContent,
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

  const tapTimes = generateHumanTaps(info.ph, profileName, seed);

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
    await page.waitForFunction((s) => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 120000, polling: 30 });
  };

  if (opts.shotListen) {
    await waitAt(info.t.listen + (info.t.ci2 - info.t.listen) * 0.45);
    await page.screenshot({ path: path.join(OUT, `${label}-listen.png`) });
  }
  if (opts.shotReady) {
    await waitAt(info.t.ci2 + (info.t.play - info.t.ci2) * 0.5);
    await page.screenshot({ path: path.join(OUT, `${label}-ready.png`) });
  }
  if (opts.shotPlay) {
    await waitAt(info.t.play + (info.t.end - info.t.play) * (opts.playFrac || 0.5));
    await page.screenshot({ path: path.join(OUT, `${label}-play.png`) });
  }

  await page.waitForFunction(
    () => window.__snare.res && document.getElementById('result').classList.contains('active'),
    null,
    { timeout: 120000 }
  );
  await page.waitForTimeout(450);

  if (opts.shotResult) {
    await page.screenshot({ path: path.join(OUT, `${label}-result.png`) });
  }

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    const stampEl = document.querySelector('#result .stamp, .clear-stamp, #resStamp, .stamp');
    return {
      score: r.jr.score,
      passed: r.passed,
      counts: r.jr.counts,
      tapsCount: r.taps.length,
      pill: document.getElementById('resPill').textContent,
      badge: document.getElementById('resBadge').textContent,
      scoreText: document.getElementById('resScore').textContent,
      totalsText: document.getElementById('totals').textContent,
      stampText: stampEl ? stampEl.textContent : null,
      rows: r.jr.results.map((x) => ({
        pos: x.u.pos, type: x.u.type, status: x.status,
        delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
        graceHit: x.graceHit, graceNeed: x.graceNeed, graceAfter: x.graceAfter,
      })),
      extras: r.jr.extras.map((j) => Math.round(r.taps[j].ms)),
    };
  });

  if (!opts.stayOnResult) {
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }

  return {
    tier,
    stagePos: stagePos + 1,
    id: info.id,
    name: info.name,
    bpm: info.bpm,
    nBars: info.nBars,
    unitsCount: info.unitsCount,
    hitsCount: info.hitsCount,
    profile: profileName,
    seed,
    plannedTaps: tapTimes.length,
    ...res,
  };
}

function buildPlan(tier) {
  if (tier === 'beginner') {
    return [
      { pos: 0, profile: 'beginner', seed: 1001, shotResult: true },
      { pos: 0, profile: 'normal', seed: 1002, shotListen: true, shotReady: true, shotPlay: true, shotResult: true },
      { pos: 0, profile: 'skilled', seed: 1003, shotResult: true },
      { pos: 1, profile: 'beginner', seed: 1101 },
      { pos: 1, profile: 'normal', seed: 1102 },
      { pos: 1, profile: 'skilled', seed: 1103 },
      { pos: 2, profile: 'beginner', seed: 1201 },
      { pos: 2, profile: 'normal', seed: 1202 },
      { pos: 2, profile: 'skilled', seed: 1203 },
      { pos: 3, profile: 'beginner', seed: 1301 },
      { pos: 3, profile: 'normal', seed: 1302, shotPlay: true },
      { pos: 3, profile: 'skilled', seed: 1303 },
      { pos: 4, profile: 'beginner', seed: 1401 },
      { pos: 4, profile: 'normal', seed: 1402 },
      { pos: 4, profile: 'skilled', seed: 1403 },
      { pos: 5, profile: 'beginner', seed: 1501, shotResult: true },
      { pos: 5, profile: 'normal', seed: 1502, shotPlay: true, shotResult: true },
      { pos: 5, profile: 'skilled', seed: 1503, shotResult: true },
    ];
  }
  if (tier === 'intermediate') {
    return [
      { pos: 0, profile: 'beginner', seed: 2001, shotResult: true },
      { pos: 0, profile: 'normal', seed: 2002, shotResult: true },
      { pos: 0, profile: 'skilled', seed: 2003, shotResult: true },
      { pos: 1, profile: 'beginner', seed: 2101 },
      { pos: 1, profile: 'normal', seed: 2102, shotPlay: true, shotResult: true },
      { pos: 1, profile: 'skilled', seed: 2103 },
      { pos: 2, profile: 'normal', seed: 2202 },
      { pos: 2, profile: 'skilled', seed: 2203 },
      { pos: 3, profile: 'normal', seed: 2302 },
      { pos: 3, profile: 'skilled', seed: 2303 },
      { pos: 4, profile: 'normal', seed: 2402 },
      { pos: 4, profile: 'skilled', seed: 2403 },
      { pos: 5, profile: 'beginner', seed: 2501, shotResult: true },
      { pos: 5, profile: 'normal', seed: 2502, shotPlay: true, shotResult: true },
      { pos: 5, profile: 'skilled', seed: 2503, shotResult: true },
    ];
  }
  if (tier === 'advanced') {
    return [
      { pos: 0, profile: 'beginner', seed: 3001, shotResult: true },
      { pos: 0, profile: 'normal', seed: 3002, shotListen: true, shotResult: true },
      { pos: 0, profile: 'skilled', seed: 3003, shotResult: true },
      { pos: 1, profile: 'normal', seed: 3102, shotPlay: true, shotResult: true },
      { pos: 1, profile: 'skilled', seed: 3103 },
      { pos: 2, profile: 'normal', seed: 3202 },
      { pos: 2, profile: 'skilled', seed: 3203 },
      { pos: 3, profile: 'normal', seed: 3302 },
      { pos: 3, profile: 'skilled', seed: 3303 },
      { pos: 4, profile: 'normal', seed: 3402, shotPlay: true, shotResult: true },
      { pos: 4, profile: 'skilled', seed: 3403 },
      { pos: 5, profile: 'beginner', seed: 3501, shotResult: true },
      { pos: 5, profile: 'normal', seed: 3502, shotPlay: true, shotResult: true },
      { pos: 5, profile: 'skilled', seed: 3503, shotResult: true },
    ];
  }
  if (tier === 'extreme') {
    return [
      { pos: 0, profile: 'beginner', seed: 4001, shotResult: true },
      { pos: 0, profile: 'normal', seed: 4002, shotPlay: true, shotResult: true },
      { pos: 0, profile: 'skilled', seed: 4003, shotResult: true },
      { pos: 1, profile: 'normal', seed: 4102 },
      { pos: 1, profile: 'skilled', seed: 4103 },
      { pos: 2, profile: 'normal', seed: 4202 },
      { pos: 2, profile: 'skilled', seed: 4203 },
      { pos: 3, profile: 'normal', seed: 4302 },
      { pos: 3, profile: 'skilled', seed: 4303 },
      { pos: 4, profile: 'normal', seed: 4402 },
      { pos: 4, profile: 'skilled', seed: 4403 },
      { pos: 5, profile: 'beginner', seed: 4501, label: 'ext-06-gauntlet-try1-beginner', shotBanner: true, shotListen: true, shotResult: true },
      { pos: 5, profile: 'normal', seed: 4502, label: 'ext-06-gauntlet-try2-normal', shotPlay: true, shotResult: true },
      { pos: 5, profile: 'normal', seed: 4505, label: 'ext-06-gauntlet-try3-normal2', shotResult: true },
      { pos: 5, profile: 'skilled', seed: 4503, label: 'ext-06-gauntlet-try4-skilled', shotResult: true, stayOnResult: true },
      { pos: 5, profile: 'skilled', seed: 4504, label: 'ext-06-gauntlet-try5-retry-skilled', viaRetry: true, shotResult: true },
    ];
  }
  throw new Error('Unknown tier: ' + tier);
}

(async () => {
  const argTier = process.argv.find(a => a.startsWith('--tier='));
  const tier = argTier ? argTier.split('=')[1] : 'beginner';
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
  await page.waitForTimeout(400);

  const plan = buildPlan(tier);
  const runs = [];
  for (const job of plan) {
    const r = await runOne(page, tier, job.pos, job.profile, job.seed, job);
    runs.push(r);
    console.log(`[${tier} ${String(r.stagePos).padStart(2, '0')} ${r.name}] ${r.profile}: score=${r.score} (${r.pill}) E=${r.counts.exact} O=${r.counts.off} M=${r.counts.miss} X=${r.counts.extra}`);
  }

  // Capture tab progress after clearing
  await page.locator(`.level-tab[data-level="${tier}"]`).tap();
  await page.waitForTimeout(150);
  const tabCount = await page.locator(`.level-tab[data-level="${tier}"]`).textContent();
  await page.screenshot({ path: path.join(OUT, `after-${tier}-title.png`) });

  fs.writeFileSync(path.join(OUT, `results-${tier}.json`), JSON.stringify({ tier, tabCount, runs, errs }, null, 2));
  console.log(`DONE ${tier}: runs=${runs.length}, errs=${errs.length}, tab=${tabCount.trim()}`);
  await browser.close();
})();
