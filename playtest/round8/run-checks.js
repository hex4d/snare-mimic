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

async function dismissIntroIfPresent(page) {
  const isIntro = await page.evaluate(() => document.getElementById('intro').classList.contains('active'));
  if (isIntro) {
    await page.locator('#introSkip').tap();
    await page.waitForFunction(() => document.getElementById('game').classList.contains('active'), null, { timeout: 10000 });
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'), null, { timeout: 10000 });
  }
}

async function runStage(page, tier, pos, tapPlanFn, opts = {}) {
  const prevCi1 = opts.alreadyStarted ? null : await page.evaluate(() => window.__snare.run?.t?.ci1 ?? null);
  if (!opts.viaRetry && !opts.viaNext && !opts.alreadyStarted) {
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
  }, prevCi1, { timeout: 25000 });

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
        hits: r.ph.hits.map(h => ({ unit: h.unit, ms: h.ms, vel: h.vel, accent: h.accent, grace: h.grace })),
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

  let extra = null;
  if (opts.onDuringRun) extra = await opts.onDuringRun(runData, taps);

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(550);
  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    const storyEl = document.getElementById('resStory');
    const nextNoteEl = document.getElementById('resNextNote');
    const strip = document.querySelector('.scene-strip');
    const aud = document.querySelector('.audience');
    return {
      id: r.ph.id,
      level: r.ph.level,
      name: r.ph.name,
      score: r.jr.score,
      passed: r.passed,
      firstClear: r.firstClear,
      heat: Math.round((r.heat ?? 0) * 1000) / 1000,
      counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent.trim(),
      resStory: storyEl && !storyEl.hidden ? storyEl.textContent.trim() : null,
      resStorySlip: !!(storyEl && storyEl.dataset.slip),
      resNextNote: nextNoteEl && !nextNoteEl.hidden ? nextNoteEl.textContent.trim() : null,
      nextDisabled: document.getElementById('nextBtn').disabled,
      nextText: document.getElementById('nextBtn').textContent.trim(),
      crowdEvent: strip?.dataset.event || null,
      audOpacity: aud?.style.opacity || null,
      rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({
        row: g.dataset.row || null,
        pose: g.dataset.pose || null,
        opacity: g.style.opacity || null,
      })),
    };
  });

  if (opts.goHome) {
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }
  return { res, runData, extra };
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const report = {
    skilledExtremeAndSong: [],
    ext06SecondClear: null,
    ritsuAccuracy: null,
    coolingAndGauntletFail: null,
    resumeAndHome: null,
    viewports: {},
    errs: [],
  };

  // 1. Skilled playthrough: EXTREME 01..06 -> NEXT: SONG -> SONG + second clear of EXT 06
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => report.errs.push('SKILLED_PAGEERROR: ' + e));
    await page.goto(URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);

    await page.locator('#introSkip').tap();
    await page.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run, null, { timeout: 10000 });
    const afterSkipStage = await page.evaluate(() => window.__snare.run.ph.id);
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

    const targets = [
      { tier: 'extreme', pos: 0, label: 'EXT 01' },
      { tier: 'extreme', pos: 1, label: 'EXT 02' },
      { tier: 'extreme', pos: 2, label: 'EXT 03' },
      { tier: 'extreme', pos: 3, label: 'EXT 04' },
      { tier: 'extreme', pos: 4, label: 'EXT 05' },
      { tier: 'extreme', pos: 5, label: 'EXT 06' },
      { tier: 'song', pos: 0, label: 'SONG' },
    ];
    let viaNext = false;
    for (let i = 0; i < targets.length; i++) {
      const tgt = targets[i];
      let finalRes = null;
      let finalMid = null;
      const attempts = [];
      for (let attempt = 1; attempt <= 5; attempt++) {
        const seed = 20000 + i * 100 + attempt;
        const { res, extra } = await runStage(page, tgt.tier, tgt.pos, d => generateHumanTaps(d.ph, 'skilled', seed), {
          viaRetry: attempt > 1,
          viaNext: attempt === 1 && viaNext,
          onDuringRun: async (d) => {
            const sampleAt = d.t.play + (d.ph.durMs * 0.85) / 1000;
            await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s || document.getElementById('result').classList.contains('active'), sampleAt, { timeout: 35000, polling: 30 });
            return page.evaluate(() => ({
              heat: window.__snare.run?.heat != null ? Math.round(window.__snare.run.heat * 1000) / 1000 : null,
              rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })),
            }));
          },
        });
        attempts.push({ attempt, score: res.score, passed: res.passed, pill: res.pill, heat: res.heat, midHeat: extra?.heat, midRows: extra?.rows, resStory: res.resStory, resStorySlip: res.resStorySlip, resNextNote: res.resNextNote, counts: res.counts });
        finalRes = res;
        finalMid = extra;
        console.log(`[SKILLED ${tgt.label}] try ${attempt}: ${res.score} (${res.pill}) midHeat=${extra?.heat} endHeat=${res.heat} story="${res.resStory || ''}"`);
        if (res.passed) break;
      }
      if (tgt.label === 'EXT 06' || tgt.label === 'SONG') {
        await page.screenshot({ path: path.join(OUT, `skilled-${tgt.label.toLowerCase().replace(/\s+/g, '-')}-result.png`) });
      }
      viaNext = !!(finalRes.passed && i < targets.length - 1 && !finalRes.nextDisabled);
      if (!viaNext) {
        await page.locator('#homeBtn2').tap();
        await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
      }
      report.skilledExtremeAndSong.push({ label: tgt.label, name: finalRes.name, afterSkipStage: i === 0 ? afterSkipStage : undefined, attemptsCount: attempts.length, finalScore: finalRes.score, finalPill: finalRes.pill, midHeat: finalMid?.heat, midRows: finalMid?.rows, resStory: finalRes.resStory, resStorySlip: finalRes.resStorySlip, resNextNote: finalRes.resNextNote, attempts });
    }

    const { res: ext06Second } = await runStage(page, 'extreme', 5, d => {
      const t = [];
      d.ph.units.forEach(u => { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); });
      return t;
    }, { goHome: true });
    report.ext06SecondClear = ext06Second;
    fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(report, null, 2));
    await ctx.close();
  }

  // 2. Ritsu accuracy & timing check (INT 02 GHOST FUNK has accent + ghost + normal)
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(URL, { waitUntil: 'networkidle' });
    await dismissIntroIfPresent(page);

    const { res, runData, extra } = await runStage(page, 'intermediate', 1, d => {
      const t = [];
      d.ph.units.forEach(u => { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); });
      return t;
    }, {
      onDuringRun: async (d) => {
        await page.evaluate(() => {
          window.__poseEvents = [];
          const perf = document.querySelector('.scene-performer');
          const c = window.__snare.audio.ctx;
          window.__poseObs = new MutationObserver(() => {
            window.__poseEvents.push({
              pose: perf.dataset.pose,
              ctxTime: c.currentTime,
              perfNow: performance.now(),
              phase: window.__snare.run?.phase || null,
            });
          });
          window.__poseObs.observe(perf, { attributes: true, attributeFilter: ['data-pose'] });
        });
        const accHit = d.ph.hits.find(h => h.accent);
        if (accHit) {
          await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.listen + d.lat + accHit.ms / 1000 + 0.015, { timeout: 15000, polling: 5 });
          await page.screenshot({ path: path.join(OUT, 'ritsu-listen-accent.png') });
        }
        const ghostUnit = d.ph.units.find(u => u.ghost);
        if (ghostUnit) {
          await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + d.lat + ghostUnit.ms / 1000 + 0.015, { timeout: 15000, polling: 5 });
          await page.screenshot({ path: path.join(OUT, 'ritsu-play-ghost.png') });
        }
        await page.waitForFunction(() => document.getElementById('result').classList.contains('active'), null, { timeout: 30000 });
        return page.evaluate(() => {
          window.__poseObs?.disconnect();
          return window.__poseEvents || [];
        });
      },
      goHome: true,
    });

    const expectedHits = runData.ph.hits.map(h => {
      const u = runData.ph.units[h.unit];
      return {
        ms: Math.round(h.ms * 10) / 10,
        expectedPose: (h.grace || (!h.grace && u.ghost)) ? 'ghost' : (h.accent ? 'accent' : 'normal'),
      };
    });
    const listenHitsOnly = extra
      .filter(e => e.phase === 'listen' && ['ghost', 'normal', 'accent'].includes(e.pose))
      .map(e => ({
        pose: e.pose,
        msFromAudioOut: Math.round((e.ctxTime - runData.t.listen - runData.lat) * 10000) / 10,
      }));
    const playHitsOnly = extra
      .filter(e => (e.phase === 'play' || e.phase === 'countin-play') && ['ghost', 'normal', 'accent'].includes(e.pose))
      .map(e => ({
        pose: e.pose,
        msFromAudioOut: Math.round((e.ctxTime - runData.t.play - runData.lat) * 10000) / 10,
      }));

    // Match each expected hit to observed listenHitsOnly
    const listenDeltas = expectedHits.map((eh, idx) => {
      const obs = listenHitsOnly[idx];
      return obs ? { idx, expectedPose: eh.expectedPose, obsPose: obs.pose, match: eh.expectedPose === obs.pose, hitMs: eh.ms, obsMs: obs.msFromAudioOut, deltaMs: Math.round((obs.msFromAudioOut - eh.ms) * 10) / 10 } : null;
    }).filter(Boolean);

    const playDeltas = expectedHits.map((eh, idx) => {
      const obs = playHitsOnly[idx];
      return obs ? { idx, expectedPose: eh.expectedPose, obsPose: obs.pose, match: eh.expectedPose === obs.pose, hitMs: eh.ms, obsMs: obs.msFromAudioOut, deltaMs: Math.round((obs.msFromAudioOut - eh.ms) * 10) / 10 } : null;
    }).filter(Boolean);

    report.ritsuAccuracy = {
      stage: res.id,
      score: res.score,
      latMs: Math.round(runData.lat * 10000) / 10,
      expectedCount: expectedHits.length,
      listenMatchCount: listenDeltas.filter(d => d.match).length,
      listenDeltaMinMaxMs: listenDeltas.length ? [Math.min(...listenDeltas.map(d => d.deltaMs)), Math.max(...listenDeltas.map(d => d.deltaMs))] : null,
      playMatchCount: playDeltas.filter(d => d.match).length,
      playDeltaMinMaxMs: playDeltas.length ? [Math.min(...playDeltas.map(d => d.deltaMs)), Math.max(...playDeltas.map(d => d.deltaMs))] : null,
      listenDeltas,
      playDeltas,
    };
    console.log('[RITSU TIMING]', 'latMs=' + report.ritsuAccuracy.latMs, 'listenMatches=' + report.ritsuAccuracy.listenMatchCount + '/' + expectedHits.length, 'listenDelta=' + JSON.stringify(report.ritsuAccuracy.listenDeltaMinMaxMs), 'playDelta=' + JSON.stringify(report.ritsuAccuracy.playDeltaMinMaxMs));
    fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(report, null, 2));
    await ctx.close();
  }

  // 3. Cooling audience (short, medium, long + THE GAUNTLET fail)
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(URL, { waitUntil: 'networkidle' });
    await dismissIntroIfPresent(page);

    // 3a. Short phrase (BEG 02 ROCK FILL, 9 units): hit first 4 cleanly, then miss + extra taps
    const begCool = await runStage(page, 'beginner', 1, d => {
      const t = [];
      for (let i = 0; i < 4; i++) t.push(d.ph.units[i].ms);
      const midMs = d.ph.units[4].ms;
      for (let k = 0; k < 5; k++) t.push(midMs + k * 140 + 70);
      return t;
    }, {
      onDuringRun: async (d) => {
        const halfMs = d.ph.units[3].ms;
        await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + d.lat + (halfMs + 60) / 1000, { timeout: 25000, polling: 15 });
        const peak = await page.evaluate(() => ({ heat: Math.round((window.__snare.run?.heat ?? 0) * 1000) / 1000, rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })) }));
        await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + (d.ph.durMs - 60) / 1000, { timeout: 25000, polling: 15 });
        const cooled = await page.evaluate(() => ({ heat: Math.round((window.__snare.run?.heat ?? 0) * 1000) / 1000, rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })) }));
        return { peak, cooled };
      },
      goHome: true,
    });

    // 3b. Medium phrase (ADV 03 LESSON 25): hit first half cleanly, then miss + extra taps
    const advCool = await runStage(page, 'advanced', 2, d => {
      const half = Math.floor(d.ph.units.length / 2);
      const t = [];
      for (let i = 0; i < half; i++) {
        d.ph.units[i].graces.forEach(g => t.push(g.ms));
        t.push(d.ph.units[i].ms);
      }
      const midMs = d.ph.units[half].ms;
      for (let k = 0; k < 6; k++) t.push(midMs + k * 210 + 95);
      return t;
    }, {
      onDuringRun: async (d) => {
        const halfMs = d.ph.units[Math.floor(d.ph.units.length / 2) - 1].ms;
        await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + d.lat + (halfMs + 80) / 1000, { timeout: 25000, polling: 20 });
        const peak = await page.evaluate(() => ({
          heat: Math.round((window.__snare.run?.heat ?? 0) * 1000) / 1000,
          audOpacity: document.querySelector('.audience')?.style.opacity || null,
          rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })),
        }));
        await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + (d.ph.durMs - 80) / 1000, { timeout: 25000, polling: 20 });
        const cooled = await page.evaluate(() => ({
          heat: Math.round((window.__snare.run?.heat ?? 0) * 1000) / 1000,
          audOpacity: document.querySelector('.audience')?.style.opacity || null,
          rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })),
        }));
        return { peak, cooled };
      },
      shot: 'check-adv03-cool-fail.png',
      goHome: true,
    });

    // 3c. Long phrase (EXT 06 THE GAUNTLET fail): hit first 55% cleanly -> warms up, then miss the rest -> cools + final-fail
    const ext06Fail = await runStage(page, 'extreme', 5, d => {
      const cut = Math.floor(d.ph.units.length * 0.55);
      const t = [];
      for (let i = 0; i < cut; i++) {
        d.ph.units[i].graces.forEach(g => t.push(g.ms));
        t.push(d.ph.units[i].ms);
      }
      return t;
    }, {
      onDuringRun: async (d) => {
        const cutMs = d.ph.units[Math.floor(d.ph.units.length * 0.55) - 1].ms;
        await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + d.lat + (cutMs + 50) / 1000, { timeout: 35000, polling: 30 });
        const peak = await page.evaluate(() => ({
          heat: Math.round((window.__snare.run?.heat ?? 0) * 1000) / 1000,
          audOpacity: document.querySelector('.audience')?.style.opacity || null,
          rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })),
        }));
        await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + (d.ph.durMs - 100) / 1000, { timeout: 35000, polling: 30 });
        const cooled = await page.evaluate(() => ({
          heat: Math.round((window.__snare.run?.heat ?? 0) * 1000) / 1000,
          audOpacity: document.querySelector('.audience')?.style.opacity || null,
          rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })),
        }));
        return { peak, cooled };
      },
      shot: 'check-ext06-final-fail.png',
      goHome: true,
    });

    report.coolingAndGauntletFail = {
      beg02Cool: { score: begCool.res.score, passed: begCool.res.passed, peak: begCool.extra.peak, cooled: begCool.extra.cooled, resultHeat: begCool.res.heat },
      adv03Cool: { score: advCool.res.score, passed: advCool.res.passed, peak: advCool.extra.peak, cooled: advCool.extra.cooled, resultCrowd: { event: advCool.res.crowdEvent, audOpacity: advCool.res.audOpacity, rows: advCool.res.rows } },
      ext06Fail: { score: ext06Fail.res.score, passed: ext06Fail.res.passed, pill: ext06Fail.res.pill, resStory: ext06Fail.res.resStory, peak: ext06Fail.extra.peak, cooled: ext06Fail.extra.cooled, resultCrowd: { event: ext06Fail.res.crowdEvent, audOpacity: ext06Fail.res.audOpacity, rows: ext06Fail.res.rows } },
    };
    console.log('[COOLING]', 'beg02:', begCool.extra.peak.heat, '->', begCool.extra.cooled.heat, 'adv03:', advCool.extra.peak.heat, '->', advCool.extra.cooled.heat, 'ext06:', ext06Fail.extra.peak.heat, '->', ext06Fail.extra.cooled.heat);
    fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(report, null, 2));
    await ctx.close();
  }

  // 4. Close & reopen persistence + HOME button return destination
  {
    const ctx1 = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const p1 = await ctx1.newPage();
    await p1.goto(URL, { waitUntil: 'networkidle' });
    await p1.waitForTimeout(250);
    await p1.locator('#introGo').tap();
    await runStage(p1, 'beginner', 0, d => d.ph.units.map(u => u.ms), { alreadyStarted: true });
    const storageAfterBeg01 = await ctx1.storageState();
    const storyStorageAfterBeg01 = await p1.evaluate(() => localStorage.getItem('snare-mimic-story-v1'));
    await ctx1.close();

    const ctx2 = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2, storageState: storageAfterBeg01 });
    const p2 = await ctx2.newPage();
    await p2.goto(URL, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(250);
    const reopenAfterClear = await p2.evaluate(() => ({
      introActive: document.getElementById('intro').classList.contains('active'),
      titleActive: document.getElementById('title').classList.contains('active'),
      band1: document.getElementById('band1')?.textContent.trim() || null,
      selectedLevel: document.querySelector('.level-tab.sel')?.dataset.level || null,
      selectedPill: document.querySelector('.pill-btn.sel b')?.textContent.trim() || null,
    }));

    await p2.locator('#startBtn').tap();
    await p2.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run, null, { timeout: 10000 });
    await p2.locator('#homeBtn').tap();
    await p2.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    const homeMidRun = await p2.evaluate(() => ({
      band1: document.getElementById('band1')?.textContent.trim() || null,
      selectedPill: document.querySelector('.pill-btn.sel b')?.textContent.trim() || null,
    }));

    await runStage(p2, 'beginner', 1, () => []);
    const storageAfterFailBeg02 = await ctx2.storageState();
    await ctx2.close();

    const ctx3 = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2, storageState: storageAfterFailBeg02 });
    const p3 = await ctx3.newPage();
    await p3.goto(URL, { waitUntil: 'networkidle' });
    await p3.waitForTimeout(250);
    const reopenAfterFail = await p3.evaluate(() => ({
      introActive: document.getElementById('intro').classList.contains('active'),
      titleActive: document.getElementById('title').classList.contains('active'),
      band1: document.getElementById('band1')?.textContent.trim() || null,
      selectedPill: document.querySelector('.pill-btn.sel b')?.textContent.trim() || null,
    }));

    await runStage(p3, 'extreme', 5, d => {
      const t = [];
      d.ph.units.forEach(u => { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); });
      return t;
    }, { goHome: true });
    const homeAfterExt06AllClear = await p3.evaluate(() => ({
      selectedLevel: document.querySelector('.level-tab.sel')?.dataset.level || null,
      band1: document.getElementById('band1')?.textContent.trim() || null,
    }));
    await ctx3.close();

    report.resumeAndHome = {
      storyStorageAfterBeg01,
      reopenAfterClear,
      homeMidRun,
      reopenAfterFail,
      homeAfterExt06AllClear,
    };
    fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(report, null, 2));
  }

  // 5. Viewports: iPhone 13 (390x844), 320x568, 320x480 + SONG tab venue visibility
  for (const vp of [
    { name: 'iphone13', width: 390, height: 844 },
    { name: 'w320_568', width: 320, height: 568 },
    { name: 'w320_480', width: 320, height: 480 },
  ]) {
    const vpCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const vpPage = await vpCtx.newPage();
    const vpErrs = [];
    vpPage.on('pageerror', e => vpErrs.push('VP_PAGEERROR: ' + e));
    await vpPage.goto(URL, { waitUntil: 'networkidle' });
    await vpPage.waitForTimeout(300);

    const introMetrics = await vpPage.evaluate(() => {
      const go = document.getElementById('introGo').getBoundingClientRect();
      const skip = document.getElementById('introSkip').getBoundingClientRect();
      const t1 = document.getElementById('intro1').getBoundingClientRect();
      const t2 = document.getElementById('intro2').getBoundingClientRect();
      return {
        innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
        innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
        goBottom: Math.round(go.bottom), skipBottom: Math.round(skip.bottom),
        t1Lines: Math.round(t1.height / parseFloat(getComputedStyle(document.getElementById('intro1')).lineHeight)),
        t2Lines: Math.round(t2.height / parseFloat(getComputedStyle(document.getElementById('intro2')).lineHeight)),
      };
    });
    await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-intro.png`) });

    await vpPage.locator('#introSkip').tap();
    await vpPage.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run);
    await vpPage.locator('#homeBtn').tap();
    await vpPage.waitForFunction(() => document.getElementById('title').classList.contains('active'));

    const titleMetrics = await vpPage.evaluate(() => ({
      innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
      innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
      snareArtBox: document.querySelector('.snare-art')?.getBoundingClientRect() || null,
      startBottom: Math.round(document.getElementById('startBtn').getBoundingClientRect().bottom),
    }));
    await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-title.png`) });

    // Check SONG tab on title screen for each viewport
    await vpPage.locator('.level-tab[data-level="song"]').tap();
    await vpPage.waitForTimeout(200);
    const titleSongMetrics = await vpPage.evaluate(() => {
      const tl = document.getElementById('tagline');
      const tlStyle = tl ? getComputedStyle(tl) : null;
      const snareArt = document.querySelector('.snare-art')?.getBoundingClientRect();
      const startBtn = document.getElementById('startBtn')?.getBoundingClientRect();
      return {
        innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
        innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
        taglineText: tl?.textContent.trim() || null,
        taglineDisplay: tlStyle?.display || null,
        taglineVisible: !!(tl && tlStyle && tlStyle.display !== 'none' && tl.getBoundingClientRect().height > 0),
        taglineBottom: tl ? Math.round(tl.getBoundingClientRect().bottom) : null,
        snareArtH: snareArt ? Math.round(snareArt.height) : null,
        startBottom: startBtn ? Math.round(startBtn.bottom) : null,
      };
    });
    await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-title-song.png`) });

    // Play BEG 01
    let begPlayMetrics = null;
    await runStage(vpPage, 'beginner', 0, d => d.ph.units.map(u => u.ms), {
      onDuringRun: async (d) => {
        await vpPage.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + (60 / d.ph.bpm) * 0.5, { timeout: 25000, polling: 15 });
        begPlayMetrics = await vpPage.evaluate(() => {
          const strip = document.querySelector('.scene-strip')?.getBoundingClientRect();
          const lane = document.getElementById('lane')?.getBoundingClientRect();
          const meta = document.querySelector('.meta')?.getBoundingClientRect();
          const pad = document.getElementById('pad')?.getBoundingClientRect();
          const perf = document.querySelector('.scene-performer')?.getBoundingClientRect();
          const aud = document.querySelector('.audience')?.getBoundingClientRect();
          return {
            innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
            innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
            padD: pad ? Math.round(pad.width) : 0,
            stripBox: strip ? { top: Math.round(strip.top), bottom: Math.round(strip.bottom), h: Math.round(strip.height) } : null,
            laneBottom: lane ? Math.round(lane.bottom) : null,
            metaBottom: meta ? Math.round(meta.bottom) : null,
            padTop: pad ? Math.round(pad.top) : null,
            padBottom: pad ? Math.round(pad.bottom) : null,
            stripOverlapsPad: !!(strip && pad && strip.bottom > pad.top && strip.top < pad.bottom && (perf?.right > pad.left || aud?.left < pad.right)),
            perfRight: perf ? Math.round(perf.right) : null,
            padLeft: pad ? Math.round(pad.left) : null,
            padRight: pad ? Math.round(pad.right) : null,
            audLeft: aud ? Math.round(aud.left) : null,
          };
        });
        await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-beg01-play.png`) });
      },
      shot: `vp-${vp.name}-beg01-result.png`,
      goHome: true,
    });

    // EXT 06 ALL CLEAR
    let ext06PlayMetrics = null;
    await runStage(vpPage, 'extreme', 5, d => {
      const t = [];
      d.ph.units.forEach(u => { u.graces.forEach(g => t.push(g.ms)); t.push(u.ms); });
      return t;
    }, {
      onDuringRun: async (d) => {
        await vpPage.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + (60 / d.ph.bpm) * 1.1, { timeout: 30000, polling: 15 });
        ext06PlayMetrics = await vpPage.evaluate(() => {
          const mm = document.getElementById('minimap')?.getBoundingClientRect();
          const strip = document.querySelector('.scene-strip')?.getBoundingClientRect();
          const pad = document.getElementById('pad')?.getBoundingClientRect();
          return {
            minimapBottom: mm ? Math.round(mm.bottom) : null,
            stripTop: strip ? Math.round(strip.top) : null,
            stripBottom: strip ? Math.round(strip.bottom) : null,
            padTop: pad ? Math.round(pad.top) : null,
          };
        });
        await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-ext06-play.png`) });
      },
      shot: `vp-${vp.name}-ext06-result.png`,
      goHome: false,
    });
    const ext06ResultMetrics = await vpPage.evaluate(() => {
      const resEl = document.getElementById('result');
      const actions = document.querySelector('.actions')?.getBoundingClientRect();
      const story = document.getElementById('resStory')?.getBoundingClientRect();
      const nextNote = document.getElementById('resNextNote')?.getBoundingClientRect();
      return {
        innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
        innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
        resClientH: resEl.clientHeight, resScrollH: resEl.scrollHeight,
        storyBottom: story ? Math.round(story.bottom) : null,
        nextNoteBottom: nextNote ? Math.round(nextNote.bottom) : null,
        actionsBottom: actions ? Math.round(actions.bottom) : null,
      };
    });

    // NEXT: SONG -> SONG play & result
    let songPlayMetrics = null;
    await runStage(vpPage, 'song', 0, d => generateHumanTaps(d.ph, 'skilled', 20601), {
      viaNext: true,
      onDuringRun: async (d) => {
        await vpPage.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + (60 / d.ph.bpm) * 1.1, { timeout: 30000, polling: 15 });
        songPlayMetrics = await vpPage.evaluate(() => ({
          innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
          innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
        }));
        await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-song-play.png`) });
      },
      shot: `vp-${vp.name}-song-result.png`,
      goHome: false,
    });
    const songResultMetrics = await vpPage.evaluate(() => ({
      innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
      innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
    }));

    await vpCtx.close();
    report.viewports[vp.name] = { introMetrics, titleMetrics, titleSongMetrics, begPlayMetrics, ext06PlayMetrics, ext06ResultMetrics, songPlayMetrics, songResultMetrics, errs: vpErrs };
  }

  fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(report, null, 2));
  console.log('ROUND 8 CHECKS DONE! errs:', report.errs.length);
  await browser.close();
})();
