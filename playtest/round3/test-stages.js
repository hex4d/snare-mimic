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

async function playStage(page, tier, stagePos, tapPlanFn, opts = {}) {
  if (!opts.viaRetry) {
    await page.locator(`.level-tab[data-level="${tier}"]`).tap();
    await page.waitForTimeout(80);
    await page.locator('.pill-btn').nth(stagePos).tap();
    await page.waitForTimeout(80);
    await page.locator('#startBtn').tap();
  } else {
    await page.locator('#retryBtn').tap();
  }
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  const runData = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat, minMs: r.minMs,
      ph: {
        id: r.ph.id, level: r.ph.level, name: r.ph.name, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs,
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
    taps.forEach(item => {
      const ms = typeof item === 'number' ? item : item.ms;
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, taps);

  if (opts.onDuringRun) await opts.onDuringRun(runData);

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(450);
  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    return {
      id: r.ph.id,
      name: r.ph.name,
      bpm: r.ph.bpm,
      nBars: r.ph.nBars,
      unitsCount: r.ph.units.length,
      hitsCount: r.ph.hits.length,
      score: r.jr.score,
      passed: r.passed,
      counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent,
      totals: document.getElementById('totals').textContent,
      taps: r.taps.map(t => ({ ms: Math.round(t.ms * 10) / 10, vel: t.vel, accent: t.accent })),
      results: r.jr.results.map(x => ({
        pos: x.u.pos, type: x.u.type, status: x.status,
        delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
        graceHit: x.graceHit, graceNeed: x.graceNeed, graceAfter: x.graceAfter,
        exact: Math.round(x.u.exact * 10) / 10, good: Math.round(x.u.good * 10) / 10,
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

  const out = { stages: [], checks: {} };

  // A. Entrance & Final stages + EXT 03 + ADV 02/05
  const plan = [
    // BEG 01 (Round 2 #1 check + entrance)
    { tier: 'beginner', pos: 0, profile: 'beginner', seed: 1001, shot: 'beg-01-beginner-1001-result.png' },
    { tier: 'beginner', pos: 0, profile: 'beginner', seed: 1004 },
    { tier: 'beginner', pos: 0, profile: 'beginner', seed: 1005 },
    { tier: 'beginner', pos: 0, profile: 'normal', seed: 1002 },
    { tier: 'beginner', pos: 0, profile: 'skilled', seed: 1003 },
    // BEG 06 (final)
    { tier: 'beginner', pos: 5, profile: 'beginner', seed: 1501 },
    { tier: 'beginner', pos: 5, profile: 'normal', seed: 1502 },
    { tier: 'beginner', pos: 5, profile: 'skilled', seed: 1503 },
    // INT 01 (5 hits, entrance)
    { tier: 'intermediate', pos: 0, profile: 'beginner', seed: 2001 },
    { tier: 'intermediate', pos: 0, profile: 'normal', seed: 2002 },
    { tier: 'intermediate', pos: 0, profile: 'skilled', seed: 2003 },
    // INT 06 (final)
    { tier: 'intermediate', pos: 5, profile: 'beginner', seed: 2501 },
    { tier: 'intermediate', pos: 5, profile: 'normal', seed: 2502 },
    { tier: 'intermediate', pos: 5, profile: 'skilled', seed: 2503 },
    // ADV 01 (entrance + bracket/accent visual check during listen)
    { tier: 'advanced', pos: 0, profile: 'beginner', seed: 3001 },
    { tier: 'advanced', pos: 0, profile: 'normal', seed: 3002, shotListenBeat2: 'adv-01-bracket-listen.png' },
    { tier: 'advanced', pos: 0, profile: 'skilled', seed: 3003 },
    // ADV 02 (FLAM stage)
    { tier: 'advanced', pos: 1, profile: 'normal', seed: 3102 },
    { tier: 'advanced', pos: 1, profile: 'skilled', seed: 3103 },
    // ADV 05 (bar 3 bracket + B3 visual check)
    { tier: 'advanced', pos: 4, profile: 'normal', seed: 3402, shotPlayBar3: 'adv-05-bar3-play.png' },
    // ADV 06 (final)
    { tier: 'advanced', pos: 5, profile: 'beginner', seed: 3501 },
    { tier: 'advanced', pos: 5, profile: 'normal', seed: 3502 },
    { tier: 'advanced', pos: 5, profile: 'skilled', seed: 3503 },
    // EXT 01 (entrance)
    { tier: 'extreme', pos: 0, profile: 'beginner', seed: 4001 },
    { tier: 'extreme', pos: 0, profile: 'normal', seed: 4002, shot: 'ext-01-normal-result.png' },
    { tier: 'extreme', pos: 0, profile: 'skilled', seed: 4003 },
    // EXT 03
    { tier: 'extreme', pos: 2, profile: 'normal', seed: 4202, shot: 'ext-03-normal-result.png' },
    { tier: 'extreme', pos: 2, profile: 'skilled', seed: 4203 },
    // EXT 06 THE GAUNTLET (Round 2 #2 check: 80+ pass?)
    { tier: 'extreme', pos: 5, profile: 'beginner', seed: 4501 },
    { tier: 'extreme', pos: 5, profile: 'normal', seed: 4502, shot: 'ext-06-normal-4502-result.png' },
    { tier: 'extreme', pos: 5, profile: 'normal', seed: 4505, shot: 'ext-06-normal-4505-result.png' },
    { tier: 'extreme', pos: 5, profile: 'skilled', seed: 4503, shot: 'ext-06-skilled-4503-result.png' },
  ];

  for (const job of plan) {
    const res = await playStage(page, job.tier, job.pos, (d) => generateHumanTaps(d.ph, job.profile, job.seed), {
      shot: job.shot,
      onDuringRun: (job.shotListenBeat2 || job.shotPlayBar3) ? async (d) => {
        const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 30000, polling: 15 });
        if (job.shotListenBeat2) {
          await waitAt(d.t.listen + (60 / d.ph.bpm) * 1.4);
          await page.screenshot({ path: path.join(OUT, job.shotListenBeat2) });
        }
        if (job.shotPlayBar3) {
          await waitAt(d.t.play + (60 / d.ph.bpm) * 8.2);
          await page.screenshot({ path: path.join(OUT, job.shotPlayBar3) });
        }
      } : null,
    });
    // keep summary compact
    out.stages.push({
      tier: job.tier, stagePos: job.pos + 1, id: res.id, name: res.name, profile: job.profile, seed: job.seed,
      score: res.score, passed: res.passed, pill: res.pill, counts: res.counts,
      unitsCount: res.unitsCount, hitsCount: res.hitsCount,
      goodWin: res.results[0]?.good,
    });
    console.log(`[${job.tier} ${job.pos + 1} ${res.name}] ${job.profile}(${job.seed}): ${res.score} (${res.pill}) E=${res.counts.exact} O=${res.counts.off} M=${res.counts.miss} X=${res.counts.extra}`);
  }

  // B. Specific verification checks for Round 2 fixes
  // Check 1: BEG 01 sparse note tolerance (+100ms, +113ms on 2 notes, like seed 1001 in Round 2!)
  out.checks.beg01Late100_113 = await playStage(page, 'beginner', 0, (d) => {
    return d.ph.units.map((u, idx) => {
      if (idx === 1) return u.ms + 100;
      if (idx === 4) return u.ms + 113;
      return u.ms + 5;
    });
  }, { shot: 'check-beg01-late100-113.png' });

  // Check 2: FLAM early grace (-20.4ms) + late main (+26.0ms) on ADV 02 (1.3·1 and all flams)
  out.checks.flamEarlyGraceLateMain = await playStage(page, 'advanced', 1, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      if (u.grace === 'flam') {
        taps.push(u.ms - 20.4);
        taps.push(u.ms + 26.0);
      } else {
        u.graces.forEach(g => taps.push(g.ms));
        taps.push(u.ms + 3);
      }
    });
    return taps;
  }, { shot: 'check-adv02-flam.png' });

  // Check 2b: FLAM extreme case (-25ms grace, +30ms main)
  out.checks.flamEarlyGrace25LateMain30 = await playStage(page, 'advanced', 1, (d) => {
    const taps = [];
    d.ph.units.forEach(u => {
      if (u.grace === 'flam') {
        taps.push(u.ms - 25.0);
        taps.push(u.ms + 30.0);
      } else {
        u.graces.forEach(g => taps.push(g.ms));
        taps.push(u.ms + 3);
      }
    });
    return taps;
  });

  // Check 3: GET READY flying tap (-73.2ms on BEG 01, plus beat 1 at +19.7ms)
  out.checks.getReadyFly73 = await playStage(page, 'beginner', 0, (d) => {
    return [
      -73.2,
      d.ph.units[0].ms + 19.7,
      ...d.ph.units.slice(1).map(u => u.ms + 4),
    ];
  }, { shot: 'check-beg01-fly73.png' });

  // Check 3b: GET READY flying tap (-45ms on BEG 01, plus beat 1 at +19.7ms)
  out.checks.getReadyFly45 = await playStage(page, 'beginner', 0, (d) => {
    return [
      -45.0,
      d.ph.units[0].ms + 19.7,
      ...d.ph.units.slice(1).map(u => u.ms + 4),
    ];
  });

  // Check 4: EXT 06 THE GAUNTLET pass threshold check (aim for ~76-78 points -> should be NEED 80+!)
  out.checks.gauntlet75Check = await playStage(page, 'extreme', 5, (d) => {
    // intentionally miss ~18 units or hit off so score lands in 72..79
    return d.ph.units.map((u, idx) => {
      const list = [];
      if (idx % 6 === 0) return []; // miss every 6th unit
      u.graces.forEach(g => list.push(g.ms));
      list.push(u.ms + (idx % 3 === 0 ? 38 : 5));
      return list;
    }).flat();
  }, { shot: 'check-ext06-threshold.png' });

  fs.writeFileSync(path.join(OUT, 'stages-report.json'), JSON.stringify({ out, errs }, null, 2));
  console.log('STAGES TEST DONE! errs:', errs.length);
  await browser.close();
})();
