const { chromium, devices } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');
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

// Round 1-8 exact normal / skilled human profiles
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

async function openTitleViaSkip(page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const isIntro = await page.evaluate(() => document.getElementById('intro').classList.contains('active'));
  if (isIntro) {
    await page.locator('#introSkip').tap();
    await page.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run, null, { timeout: 15000 });
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'), null, { timeout: 10000 });
  }
}

async function startSongFromTitle(page) {
  await page.locator('.level-tab[data-level="song"]').tap();
  await page.waitForFunction(() => {
    const start = document.getElementById('startBtn');
    const st = document.querySelector('.song-state')?.textContent || '';
    return start && !start.disabled && st.includes('READY');
  }, null, { timeout: 20000 });
  const titleSongState = await page.evaluate(() => ({
    band1: document.getElementById('band1')?.textContent.trim(),
    band2: [...document.querySelectorAll('#band2 .tag')].map(el => el.textContent.trim()),
    band3: document.getElementById('band3')?.textContent.trim(),
    songTitle: document.querySelector('.song-title')?.textContent.trim(),
    songState: document.querySelector('.song-state')?.textContent.trim(),
    songHelp: document.querySelector('.song-help')?.textContent.trim(),
    tagline: document.getElementById('tagline')?.textContent.trim(),
  }));
  await page.locator('#startBtn').tap();
  return titleSongState;
}

async function runCurrentStage(page, tapPlanFn, opts = {}) {
  const prevCi1 = opts.prevCi1 ?? null;
  await page.waitForFunction((pCi1) => {
    const r = window.__snare.run;
    const game = document.getElementById('game');
    return r && r.t && r.t.ci1 !== pCi1 && game && game.classList.contains('active');
  }, prevCi1, { timeout: 25000 });

  const runData = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat, minMs: r.minMs, songFrom: r.songFrom ?? null,
      ph: {
        id: r.ph.id, level: r.ph.level, name: r.ph.name, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs,
        pass: r.ph.pass, song: !!r.ph.song, startBar: r.ph.startBar ?? 0, leadInBars: r.ph.leadInBars ?? 0,
        msPerTick: r.ph.msPerTick, beatMs: r.ph.beatMs,
        units: r.ph.units.map(u => ({
          i: u.i, bar: u.bar, beat: u.beat, pos: u.pos, type: u.type, tick: u.tick, ms: u.ms, dur: u.dur, div: u.div,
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

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    const jr = r.jr;
    const unitSummary = jr.results.map(x => ({
      i: x.u.i,
      bar: x.u.bar,
      pos: x.u.pos,
      type: x.u.type,
      ghost: !!x.u.ghost,
      accent: !!x.u.accent,
      grace: x.u.grace || null,
      status: x.status,
      delta: x.delta != null ? Math.round(x.delta * 10) / 10 : null,
      graceNeed: x.graceNeed,
      graceHit: x.graceHit,
      graceAfter: x.graceAfter,
      graceOk: x.graceOk,
    }));
    const extras = jr.extras.map(j => ({
      tapIdx: j,
      ms: Math.round(r.taps[j].ms * 10) / 10,
      bar: Math.max(0, Math.min(r.ph.nBars - 1, Math.floor(r.taps[j].ms / r.ph.msPerTick / 1920))),
    }));
    return {
      id: r.ph.id,
      name: r.ph.name,
      score: jr.score,
      passed: r.passed,
      firstClear: r.firstClear,
      pass: r.ph.pass,
      heat: Math.round((r.heat ?? 0) * 1000) / 1000,
      counts: jr.counts,
      pill: document.getElementById('resPill').textContent.trim(),
      totals: document.getElementById('totals').textContent.trim(),
      resBadge: document.getElementById('resBadge').textContent.trim(),
      barLabel: document.getElementById('barLabel').textContent.trim(),
      unitSummary,
      extras,
      tapsCount: r.taps.length,
    };
  });

  return { res, runData, extra, taps };
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const report = {
    songMeta: null,
    titleSongState: null,
    flowTimeline: [],
    normalRuns: [],
    skilledRuns: [],
    edgeRuns: {},
    replayCheck: null,
    storyRegression: [],
    viewports: {},
    errs: [],
  };

  // =========================================================================
  // 1. iPhone 13 (390x664): SONG flow, normal runs (up to 5 tries to pass + extra seeds),
  //    skilled runs, edge cases, replay YOU/MODEL
  // =========================================================================
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => report.errs.push('IPHONE_PAGEERROR: ' + e));
    page.on('console', m => { if (m.type() === 'error') report.errs.push('IPHONE_CONSOLE: ' + m.text()); });

    await openTitleViaSkip(page);
    report.titleSongState = await startSongFromTitle(page);

    // Run 1: Normal seed 9001 + detailed LEAD IN / GET READY / YOUR TURN timeline & screenshots
    let lastCi1 = null;
    const normalSeeds = [9001, 9002, 9003, 9004, 9005];
    let passedYet = false;

    for (let idx = 0; idx < normalSeeds.length; idx++) {
      if (idx > 0) await page.locator('#retryBtn').tap();
      const seed = normalSeeds[idx];
      const isFirst = idx === 0;

      const { res, runData, extra } = await runCurrentStage(page, d => generateHumanTaps(d.ph, 'normal', seed), {
        prevCi1: lastCi1,
        onDuringRun: isFirst ? async (d) => {
          const beatSec = 60 / d.ph.bpm;
          // Sample states at key moments from ci1 to Bar 17
          const samples = [];
          const snapAt = async (label, ctxSec, shotName) => {
            await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s || document.getElementById('result').classList.contains('active'), ctxSec, { timeout: 35000, polling: 8 });
            const info = await page.evaluate(() => {
              const r = window.__snare.run;
              const c = window.__snare.audio.ctx;
              const vn = c.currentTime - (r?.lat || 0);
              const pad = document.getElementById('pad');
              return {
                vnRelPlayMs: r?.t ? Math.round((vn - r.t.play) * 1000) : null,
                phase: r?.phase || null,
                hSmall: document.getElementById('hSmall')?.textContent.trim() || '',
                hBig: document.getElementById('hBig')?.textContent.trim() || '',
                padLabel: document.getElementById('padLabel')?.textContent.trim() || '',
                padLive: pad?.classList.contains('live') || false,
                metaBar: document.getElementById('metaBar')?.textContent.trim() || '',
                heat: r?.heat != null ? Math.round(r.heat * 1000) / 1000 : null,
                rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })),
              };
            });
            samples.push({ label, ...info });
            if (shotName) await page.screenshot({ path: path.join(OUT, shotName) });
          };

          // T.ci1 = t0, T.ci2 = T.go - 4*beat, T.play = start of Bar 1 (bar 22), T.go = Bar 1 Beat 4 (first hit)
          await snapAt('lead_in_start', d.t.ci1 + 0.3, 'song-leadin.png');
          await snapAt('lead_in_mid', d.t.ci1 + 3.5 * beatSec, null);
          await snapAt('get_ready_4', d.t.ci2 + 0.08, 'song-ready-4.png');
          await snapAt('get_ready_3', d.t.ci2 + 1.08 * beatSec, 'song-ready-3.png');
          await snapAt('get_ready_2', d.t.ci2 + 2.08 * beatSec, 'song-ready-2.png');
          await snapAt('get_ready_1_early', d.t.ci2 + 3.08 * beatSec, 'song-ready-1-early.png');
          await snapAt('get_ready_1_liveSoon', d.t.play + (d.minMs + 25) / 1000, 'song-ready-1-live.png');
          await snapAt('your_turn_first_hit', d.t.go + 0.03, 'song-your-turn-b1b4.png');
          await snapAt('bar2_flam_ghost', d.t.play + (d.ph.units[2].ms + 20) / 1000, 'song-b2-flam.png');
          await snapAt('bar9_fill', d.t.play + (8 * 4 * beatSec + 2.5 * beatSec), 'song-b9-fill.png');
          await snapAt('bar17_fill', d.t.play + (16 * 4 * beatSec + 2.5 * beatSec), 'song-b17-fill.png');
          return samples;
        } : async (d) => {
          const sampleAt = d.t.play + (d.ph.durMs * 0.85) / 1000;
          await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s || document.getElementById('result').classList.contains('active'), sampleAt, { timeout: 35000, polling: 30 });
          return page.evaluate(() => ({
            heat: window.__snare.run?.heat != null ? Math.round(window.__snare.run.heat * 1000) / 1000 : null,
            rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({ row: g.dataset.row, pose: g.dataset.pose })),
          }));
        },
      });
      lastCi1 = runData.t.ci1;

      if (isFirst) {
        report.songMeta = {
          id: runData.ph.id,
          name: runData.ph.name,
          bpm: runData.ph.bpm,
          nBars: runData.ph.nBars,
          durMs: Math.round(runData.ph.durMs),
          pass: runData.ph.pass,
          startBar: runData.ph.startBar,
          leadInBars: runData.ph.leadInBars,
          unitsCount: runData.ph.units.length,
          hitsCount: runData.ph.hits.length,
          minMs: Math.round(runData.minMs * 10) / 10,
          t: runData.t,
          ghostCount: runData.ph.units.filter(u => u.ghost).length,
          accentCount: runData.ph.units.filter(u => u.accent).length,
          flamCount: runData.ph.units.filter(u => u.grace === 'flam').length,
          firstUnit: runData.ph.units[0],
        };
        report.flowTimeline = extra;
        await page.screenshot({ path: path.join(OUT, 'song-result-normal1.png') });
      }

      if (res.passed && !passedYet) passedYet = true;

      // Summarize by note category (firstUnit, backbeat, ghost, flam, fill, other)
      const ghostUnits = res.unitSummary.filter(u => u.ghost);
      const flamUnits = res.unitSummary.filter(u => u.grace === 'flam');
      const fillUnits = res.unitSummary.filter(u => u.bar === 8 || u.bar === 16);
      const accentUnits = res.unitSummary.filter(u => u.accent);

      report.normalRuns.push({
        attempt: idx + 1,
        seed,
        score: res.score,
        passed: res.passed,
        pill: res.pill,
        counts: res.counts,
        heat: res.heat,
        ghostStats: {
          total: ghostUnits.length,
          exact: ghostUnits.filter(u => u.status === 'exact').length,
          off: ghostUnits.filter(u => u.status === 'off').length,
          miss: ghostUnits.filter(u => u.status === 'miss').length,
        },
        flamStats: {
          total: flamUnits.length,
          exact: flamUnits.filter(u => u.status === 'exact').length,
          off: flamUnits.filter(u => u.status === 'off').length,
          miss: flamUnits.filter(u => u.status === 'miss').length,
          graceOk: flamUnits.filter(u => u.graceOk).length,
        },
        fillStats: {
          total: fillUnits.length,
          exact: fillUnits.filter(u => u.status === 'exact').length,
          off: fillUnits.filter(u => u.status === 'off').length,
          miss: fillUnits.filter(u => u.status === 'miss').length,
        },
        accentStats: {
          total: accentUnits.length,
          exact: accentUnits.filter(u => u.status === 'exact').length,
          off: accentUnits.filter(u => u.status === 'off').length,
          miss: accentUnits.filter(u => u.status === 'miss').length,
        },
        firstUnitResult: res.unitSummary[0],
        extras: res.extras,
      });
      console.log(`[NORMAL #${idx + 1} seed=${seed}] score=${res.score} (${res.pill}) counts=${JSON.stringify(res.counts)} heat=${res.heat}`);
    }

    // Skilled runs (3 seeds)
    const skilledSeeds = [9101, 9102, 9103];
    for (let idx = 0; idx < skilledSeeds.length; idx++) {
      await page.locator('#retryBtn').tap();
      const seed = skilledSeeds[idx];
      const { res, runData } = await runCurrentStage(page, d => generateHumanTaps(d.ph, 'skilled', seed), { prevCi1: lastCi1 });
      lastCi1 = runData.t.ci1;
      if (idx === 0) await page.screenshot({ path: path.join(OUT, 'song-result-skilled1.png') });
      const ghostUnits = res.unitSummary.filter(u => u.ghost);
      const flamUnits = res.unitSummary.filter(u => u.grace === 'flam');
      const fillUnits = res.unitSummary.filter(u => u.bar === 8 || u.bar === 16);
      report.skilledRuns.push({
        attempt: idx + 1,
        seed,
        score: res.score,
        passed: res.passed,
        pill: res.pill,
        counts: res.counts,
        heat: res.heat,
        ghostStats: {
          total: ghostUnits.length,
          exact: ghostUnits.filter(u => u.status === 'exact').length,
          off: ghostUnits.filter(u => u.status === 'off').length,
          miss: ghostUnits.filter(u => u.status === 'miss').length,
        },
        flamStats: {
          total: flamUnits.length,
          exact: flamUnits.filter(u => u.status === 'exact').length,
          off: flamUnits.filter(u => u.status === 'off').length,
          miss: flamUnits.filter(u => u.status === 'miss').length,
          graceOk: flamUnits.filter(u => u.graceOk).length,
        },
        fillStats: {
          total: fillUnits.length,
          exact: fillUnits.filter(u => u.status === 'exact').length,
          off: fillUnits.filter(u => u.status === 'off').length,
          miss: fillUnits.filter(u => u.status === 'miss').length,
        },
      });
      console.log(`[SKILLED #${idx + 1} seed=${seed}] score=${res.score} (${res.pill}) counts=${JSON.stringify(res.counts)} heat=${res.heat}`);
    }

    // Replay check (YOU & MODEL) on the skilled result screen
    {
      // Test bar switching first (bar 1, bar 2, bar 9, bar 17)
      await page.locator('#nextBar').tap(); // BAR 2 / 17
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(OUT, 'song-result-bar2.png') });
      for (let k = 0; k < 7; k++) await page.locator('#nextBar').tap(); // BAR 9 / 17
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(OUT, 'song-result-bar9.png') });
      for (let k = 0; k < 8; k++) await page.locator('#nextBar').tap(); // BAR 17 / 17
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(OUT, 'song-result-bar17.png') });

      // Replay YOU
      await page.locator('#replayYou').tap();
      await page.waitForTimeout(900);
      const youStart = await page.evaluate(() => ({
        youOn: document.getElementById('replayYou').classList.contains('on'),
        modelOn: document.getElementById('replayModel').classList.contains('on'),
        who: window.__snare.res?.replay?.who || null,
        bar: window.__snare.res?.bar,
        barLabel: document.getElementById('barLabel').textContent.trim(),
        tick: Math.round((window.__snare.res?.replay?.tick ?? 0) * 10) / 10,
      }));
      await page.waitForTimeout(2500);
      const youMid = await page.evaluate(() => ({
        who: window.__snare.res?.replay?.who || null,
        bar: window.__snare.res?.bar,
        barLabel: document.getElementById('barLabel').textContent.trim(),
        tick: Math.round((window.__snare.res?.replay?.tick ?? 0) * 10) / 10,
      }));
      await page.screenshot({ path: path.join(OUT, 'song-result-replay-you.png') });

      // Switch directly to Replay MODEL while YOU is playing
      await page.locator('#replayModel').tap();
      await page.waitForTimeout(900);
      const modelStart = await page.evaluate(() => ({
        youOn: document.getElementById('replayYou').classList.contains('on'),
        modelOn: document.getElementById('replayModel').classList.contains('on'),
        who: window.__snare.res?.replay?.who || null,
        bar: window.__snare.res?.bar,
        barLabel: document.getElementById('barLabel').textContent.trim(),
        tick: Math.round((window.__snare.res?.replay?.tick ?? 0) * 10) / 10,
      }));
      await page.waitForTimeout(2800);
      const modelMid = await page.evaluate(() => ({
        who: window.__snare.res?.replay?.who || null,
        bar: window.__snare.res?.bar,
        barLabel: document.getElementById('barLabel').textContent.trim(),
        tick: Math.round((window.__snare.res?.replay?.tick ?? 0) * 10) / 10,
      }));
      await page.screenshot({ path: path.join(OUT, 'song-result-replay-model.png') });

      // Stop replay by toggling MODEL
      await page.locator('#replayModel').tap();
      await page.waitForTimeout(150);
      const afterToggleOff = await page.evaluate(() => ({
        youOn: document.getElementById('replayYou').classList.contains('on'),
        modelOn: document.getElementById('replayModel').classList.contains('on'),
        replay: window.__snare.res?.replay || null,
      }));
      report.replayCheck = { youStart, youMid, modelStart, modelMid, afterToggleOff };
      console.log('[REPLAY]', JSON.stringify(report.replayCheck));
    }

    // Edge cases on SONG:
    // A) Skip all ghost notes (only play non-ghost main notes + flams) -> checks score & miss behavior
    await page.locator('#retryBtn').tap();
    {
      const { res, runData } = await runCurrentStage(page, d => {
        const t = [];
        d.ph.units.forEach(u => {
          if (u.ghost) return;
          u.graces.forEach(g => t.push(g.ms));
          t.push(u.ms);
        });
        return t;
      }, { prevCi1: lastCi1 });
      lastCi1 = runData.t.ci1;
      report.edgeRuns.noGhosts = { score: res.score, passed: res.passed, counts: res.counts, heat: res.heat };
      console.log('[EDGE noGhosts]', JSON.stringify(report.edgeRuns.noGhosts));
    }

    // B) Only original 2&4 backbeats + simple original fills (ignore added 14 ghosts, extra fill 16ths, flams -> single hit)
    await page.locator('#retryBtn').tap();
    {
      const { res, runData } = await runCurrentStage(page, d => {
        // Hit all units accurately EXCEPT added ghosts (14 ghosts in non-fill bars)
        const t = [];
        d.ph.units.forEach(u => {
          if (u.ghost && u.bar !== 8 && u.bar !== 16) return;
          t.push(u.ms);
        });
        return t;
      }, { prevCi1: lastCi1 });
      lastCi1 = runData.t.ci1;
      report.edgeRuns.skipAdded14GhostsAndGraces = { score: res.score, passed: res.passed, counts: res.counts, heat: res.heat };
      console.log('[EDGE skipAdded14GhostsAndGraces]', JSON.stringify(report.edgeRuns.skipAdded14GhostsAndGraces));
    }

    // C) Tap slightly early/late on ghost+beat4 pairs (ghost -35ms, beat4 +25ms) -> check if EXTRA/MISS triggers
    await page.locator('#retryBtn').tap();
    {
      const { res, runData } = await runCurrentStage(page, d => {
        const t = [];
        d.ph.units.forEach(u => {
          if (u.ghost && u.bar !== 8 && u.bar !== 16) {
            t.push(u.ms - 45); // early ghost (within loose 55? or outside?)
          } else {
            u.graces.forEach(g => t.push(g.ms));
            t.push(u.ms + 10);
          }
        });
        return t;
      }, { prevCi1: lastCi1 });
      lastCi1 = runData.t.ci1;
      report.edgeRuns.earlyGhostMinus45 = {
        score: res.score, passed: res.passed, counts: res.counts, heat: res.heat,
        ghostSample: res.unitSummary.filter(u => u.ghost && u.bar !== 8 && u.bar !== 16).slice(0, 5),
        extras: res.extras.slice(0, 5),
      };
      console.log('[EDGE earlyGhostMinus45]', JSON.stringify({ score: res.score, counts: res.counts }));
    }

    // D) Tap during LEAD IN and early GET READY (before minMs) -> verify not counted as EXTRA
    await page.locator('#retryBtn').tap();
    {
      const { res, runData } = await runCurrentStage(page, d => {
        const t = [];
        // Tap at -1500ms, -800ms, -400ms (during LEAD IN / GET READY before minMs)
        t.push(-1500, -800, -400);
        d.ph.units.forEach(u => {
          u.graces.forEach(g => t.push(g.ms));
          t.push(u.ms);
        });
        return t;
      }, { prevCi1: lastCi1 });
      lastCi1 = runData.t.ci1;
      report.edgeRuns.tapsDuringLeadIn = { score: res.score, counts: res.counts, tapsCount: res.tapsCount };
      console.log('[EDGE tapsDuringLeadIn]', JSON.stringify(report.edgeRuns.tapsDuringLeadIn));
    }

    // Story Mode regression check: BEG 01 FIRST HIT & ADV 02 FLAM FILL
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    for (const st of [{ level: 'beginner', pos: 0, label: 'BEG 01' }, { level: 'advanced', pos: 1, label: 'ADV 02' }]) {
      await page.locator(`.level-tab[data-level="${st.level}"]`).tap();
      await page.waitForTimeout(100);
      await page.locator('.pill-btn').nth(st.pos).tap();
      await page.waitForTimeout(100);
      await page.locator('#startBtn').tap();
      const { res, runData } = await runCurrentStage(page, d => generateHumanTaps(d.ph, 'normal', 9500 + st.pos), { prevCi1: lastCi1 });
      lastCi1 = runData.t.ci1;
      const storyText = await page.evaluate(() => document.getElementById('resStory')?.textContent.trim() || null);
      report.storyRegression.push({
        label: st.label,
        name: res.name,
        score: res.score,
        passed: res.passed,
        pill: res.pill,
        counts: res.counts,
        heat: res.heat,
        storyText,
      });
      console.log(`[STORY ${st.label}] score=${res.score} (${res.pill}) story="${storyText}"`);
      await page.locator('#homeBtn2').tap();
      await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    }

    await ctx.close();
  }

  // =========================================================================
  // 2. Viewports: 390x844, 320x568, 320x480 on SONG title, play, result
  // =========================================================================
  for (const vp of [
    { name: 'iphone13_844', width: 390, height: 844 },
    { name: 'w320_568', width: 320, height: 568 },
    { name: 'w320_480', width: 320, height: 480 },
  ]) {
    const vpCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const vpPage = await vpCtx.newPage();
    const vpErrs = [];
    vpPage.on('pageerror', e => vpErrs.push('VP_PAGEERROR: ' + e));
    vpPage.on('console', m => { if (m.type() === 'error') vpErrs.push('VP_CONSOLE: ' + m.text()); });

    await openTitleViaSkip(vpPage);
    const titleSongState = await startSongFromTitle(vpPage);
    // Wait until title screenshot? Oops startSongFromTitle clicked #startBtn! Let's screenshot title before clicking start in a separate step? No, let's check both by going home after run, or let's inspect during run & result first, then goHome for title!
    let playMetrics = null;
    const { res } = await runCurrentStage(vpPage, d => generateHumanTaps(d.ph, 'skilled', 9201), {
      onDuringRun: async (d) => {
        await vpPage.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, d.t.play + (d.ph.units[2].ms + 20) / 1000, { timeout: 30000, polling: 15 });
        playMetrics = await vpPage.evaluate(() => {
          const mm = document.getElementById('minimap')?.getBoundingClientRect();
          const pad = document.getElementById('pad')?.getBoundingClientRect();
          const lane = document.getElementById('lane')?.getBoundingClientRect();
          return {
            innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
            innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
            laneH: lane ? Math.round(lane.height) : null,
            mmW: mm ? Math.round(mm.width) : null,
            mmH: mm ? Math.round(mm.height) : null,
            padD: pad ? Math.round(pad.width) : null,
          };
        });
        await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-song-play.png`) });
      },
    });
    const resultMetrics = await vpPage.evaluate(() => {
      const mm = document.getElementById('resMinimap')?.getBoundingClientRect();
      const resEl = document.getElementById('result');
      const actions = document.querySelector('.actions')?.getBoundingClientRect();
      const replayBar = document.getElementById('replayYou')?.getBoundingClientRect();
      return {
        innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
        innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
        resClientH: resEl.clientHeight, resScrollH: resEl.scrollHeight,
        mmW: mm ? Math.round(mm.width) : null,
        actionsBottom: actions ? Math.round(actions.bottom) : null,
        replayTop: replayBar ? Math.round(replayBar.top) : null,
      };
    });
    await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-song-result.png`) });

    await vpPage.locator('#homeBtn2').tap();
    await vpPage.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    await vpPage.locator('.level-tab[data-level="song"]').tap();
    await vpPage.waitForTimeout(200);
    const titleMetrics = await vpPage.evaluate(() => {
      const tl = document.getElementById('tagline');
      const tlStyle = tl ? getComputedStyle(tl) : null;
      return {
        innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
        innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
        taglineVisible: !!(tl && tlStyle && tlStyle.display !== 'none' && tl.getBoundingClientRect().height > 0),
        startBottom: Math.round(document.getElementById('startBtn').getBoundingClientRect().bottom),
      };
    });
    await vpPage.screenshot({ path: path.join(OUT, `vp-${vp.name}-song-title.png`) });

    report.viewports[vp.name] = { titleSongState, titleMetrics, playMetrics, resultMetrics, songScore: res.score, errs: vpErrs };
    await vpCtx.close();
  }

  fs.writeFileSync(path.join(OUT, 'round9.json'), JSON.stringify(report, null, 2));
  console.log('ROUND 9 DONE! errs:', report.errs.length);
  await browser.close();
})();
