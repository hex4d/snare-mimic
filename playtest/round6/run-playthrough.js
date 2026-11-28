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

async function completeCurrentRun(page, profile, seed, prevCi1, opts = {}) {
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
      },
    };
  });

  const taps = generateHumanTaps(runData.ph, profile, seed);
  await page.evaluate((taps) => {
    const r = window.__snare.run, c = window.__snare.audio.ctx, pad = document.getElementById('pad');
    taps.forEach(ms => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, taps);

  if (opts.onDuringRun) await opts.onDuringRun(runData);

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(550);

  const res = await page.evaluate(() => {
    const r = window.__snare.res;
    const rs = document.getElementById('result');
    return {
      id: r.ph.id,
      level: r.ph.level,
      name: r.ph.name,
      bpm: r.ph.bpm,
      nBars: r.ph.nBars,
      pass: r.ph.pass,
      unitsCount: r.ph.units.length,
      hitsCount: r.ph.hits.length,
      score: r.jr.score,
      passed: r.passed,
      counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent.trim(),
      totals: document.getElementById('totals').textContent.trim(),
      resHeading: document.getElementById('resHeading')?.textContent.trim() || null,
      resTarget: document.getElementById('resTarget')?.textContent.trim() || null,
      scoreVar: rs.style.getPropertyValue('--score'),
      targetVar: rs.style.getPropertyValue('--target'),
      outcomeAttr: rs.dataset.outcome || null,
      nextDisabled: document.getElementById('nextBtn').disabled,
      nextText: document.getElementById('nextBtn').textContent.trim(),
      nextClass: document.getElementById('nextBtn').className,
      retryClass: document.getElementById('retryBtn').className,
      retryText: document.getElementById('retryBtn').textContent.trim(),
    };
  });

  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });
  return { ...res, runT: runData.t };
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(450);

  const initialStorage = await page.evaluate(() => ({ ...localStorage }));
  const compiledMeta = await page.evaluate(() => window.__snare.compiled.map((ph, idx) => ({
    idx, id: ph.id, level: ph.level, name: ph.name, bpm: ph.bpm, nBars: ph.nBars,
    pass: ph.pass, final: !!ph.final, song: !!ph.song,
    unitsCount: ph.units.length, hitsCount: ph.hits.length,
  })));

  const tierOffsets = {};
  const stageList = compiledMeta.map(m => {
    tierOffsets[m.level] = (tierOffsets[m.level] || 0);
    const pos = tierOffsets[m.level]++;
    return { ...m, pos };
  });

  const report = {
    profile: 'normal',
    maxAttempts: 5,
    initialStorage,
    songTabVisitedBeforeNextSong: false,
    stages: [],
    tierTransitions: [],
    errs: [],
  };

  let onPlayScreenViaNext = false;
  let lastCi1 = null;

  for (let sIdx = 0; sIdx < stageList.length; sIdx++) {
    const st = stageList[sIdx];
    const tag = `${st.level.toUpperCase().slice(0, 3)} ${String(st.pos + 1).padStart(2, '0')}`;
    const attempts = [];
    let finalRes = null;

    for (let attempt = 1; attempt <= 5; attempt++) {
      if (attempt === 1 && !onPlayScreenViaNext) {
        // Fresh start on BEGINNER 01 without touching SONG tab
        await page.locator(`.level-tab[data-level="${st.level}"]`).tap();
        await page.waitForTimeout(100);
        await page.locator('.pill-btn').nth(st.pos).tap();
        await page.waitForTimeout(100);
        await page.locator('#startBtn').tap();
      } else if (attempt > 1) {
        await page.locator('#retryBtn').tap();
      }

      const seed = 10000 + sIdx * 100 + attempt;
      const shouldShotPlay = (attempt === 1 && (st.idx === 0 || st.idx === 12 || st.idx === 21 || st.idx === 23 || st.idx === 24));
      const res = await completeCurrentRun(page, 'normal', seed, lastCi1, {
        onDuringRun: shouldShotPlay ? async (d) => {
          const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s, sec, { timeout: 30000, polling: 10 });
          if (st.idx === 24) {
            await waitAt(d.t.ci1 + 0.25);
            await page.screenshot({ path: path.join(OUT, 'play-song-leadin.png') });
            await waitAt(d.t.listen + 0.4);
            await page.screenshot({ path: path.join(OUT, 'play-song-listen.png') });
            await waitAt(d.t.ci2 + 0.25);
            await page.screenshot({ path: path.join(OUT, 'play-song-ready.png') });
            await waitAt(d.t.play + (60 / d.ph.bpm) * 1.1);
            await page.screenshot({ path: path.join(OUT, 'play-song-01.png') });
          } else {
            await waitAt(d.t.play + (60 / d.ph.bpm) * 1.1);
            await page.screenshot({ path: path.join(OUT, `play-${st.level}-${String(st.pos + 1).padStart(2, '0')}.png`) });
          }
        } : null,
      });
      lastCi1 = res.runT.ci1;

      attempts.push({
        attempt,
        seed,
        score: res.score,
        passed: res.passed,
        pill: res.pill,
        resHeading: res.resHeading,
        resTarget: res.resTarget,
        outcomeAttr: res.outcomeAttr,
        counts: res.counts,
        nextDisabled: res.nextDisabled,
        nextText: res.nextText,
        nextClass: res.nextClass,
        retryClass: res.retryClass,
      });
      finalRes = res;

      console.log(`[${tag} ${st.name}] try ${attempt}/5: ${res.score} (${res.pill}) E=${res.counts.exact} O=${res.counts.off} M=${res.counts.miss} X=${res.counts.extra} next="${res.nextText}" disabled=${res.nextDisabled}`);

      if (res.passed) break;
    }

    if (st.idx === 0 || st.pos === 5 || st.level === 'extreme' || st.level === 'song' || !finalRes.passed || attempts.length > 1) {
      await page.screenshot({ path: path.join(OUT, `normal-${st.level}-${String(st.pos + 1).padStart(2, '0')}-final.png`) });
    }

    const stageRecord = {
      idx: st.idx,
      tag,
      level: st.level,
      pos: st.pos + 1,
      id: st.id,
      name: st.name,
      bpm: st.bpm,
      nBars: st.nBars,
      unitsCount: st.unitsCount,
      hitsCount: st.hitsCount,
      passThreshold: st.pass ?? 70,
      attemptsCount: attempts.length,
      retriesCount: attempts.length - 1,
      passed: finalRes.passed,
      finalScore: finalRes.score,
      finalPill: finalRes.pill,
      finalCounts: finalRes.counts,
      finalNextText: finalRes.nextText,
      resHeading: finalRes.resHeading,
      resTarget: finalRes.resTarget,
      outcomeAttr: finalRes.outcomeAttr,
      attempts,
      navToNext: null,
    };

    onPlayScreenViaNext = false;
    if (sIdx < stageList.length - 1) {
      const nextSt = stageList[sIdx + 1];
      const isTierBoundary = nextSt.level !== st.level;
      if (!finalRes.nextDisabled) {
        const tTap = Date.now();
        await page.locator('#nextBtn').tap();
        // Wait for next stage to enter #game (especially async fetch/decode for NEXT: SONG) or #title fallback
        await page.waitForFunction((targetId) => {
          const g = document.getElementById('game').classList.contains('active');
          const t = document.getElementById('title').classList.contains('active');
          const r = window.__snare.run;
          return (g && r && r.ph && r.ph.id === targetId) || t;
        }, nextSt.id, { timeout: 20000 }).catch(() => {});
        const transitionMs = Date.now() - tTap;
        await page.waitForTimeout(200);
        const stateAfterNext = await page.evaluate(() => ({
          playActive: document.getElementById('game').classList.contains('active'),
          titleActive: document.getElementById('title').classList.contains('active'),
          resultActive: document.getElementById('result').classList.contains('active'),
          runId: window.__snare.run?.ph?.id ?? null,
          runLevel: window.__snare.run?.ph?.level ?? null,
          runName: window.__snare.run?.ph?.name ?? null,
          gameBadge: document.getElementById('gameBadge')?.textContent.trim() || null,
          songErr: document.getElementById('songErr')?.textContent.trim() || null,
        }));
        stageRecord.navToNext = { method: 'nextBtn', buttonText: finalRes.nextText, isTierBoundary, transitionMs, stateAfterNext };
        if (stateAfterNext.playActive && stateAfterNext.runId === nextSt.id) {
          onPlayScreenViaNext = true;
        } else {
          if (!stateAfterNext.titleActive) {
            await page.locator('#homeBtn').tap().catch(() => {});
            await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
          }
        }
        if (isTierBoundary) report.tierTransitions.push({ from: tag, to: nextSt.level, via: 'nextBtn', buttonText: finalRes.nextText, transitionMs, stateAfterNext });
      } else {
        stageRecord.navToNext = { method: 'homeBtn2 (nextBtn disabled)', isTierBoundary };
        if (isTierBoundary) report.tierTransitions.push({ from: tag, to: nextSt.level, via: 'homeBtn2 (nextBtn disabled)' });
        await page.locator('#homeBtn2').tap();
        await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
      }
    } else {
      stageRecord.navToNext = { method: 'homeBtn2 (end of run)', nextDisabled: finalRes.nextDisabled, buttonText: finalRes.nextText };
      await page.locator('#homeBtn2').tap();
      await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    }

    report.stages.push(stageRecord);
    report.errs = errs;
    fs.writeFileSync(path.join(OUT, 'playthrough-normal.json'), JSON.stringify(report, null, 2));
  }

  // Inspect title screen after full playthrough
  const titleAfter = {};
  for (const t of ['beginner', 'intermediate', 'advanced', 'extreme', 'song']) {
    await page.locator(`.level-tab[data-level="${t}"]`).tap();
    await page.waitForTimeout(150);
    if (t === 'extreme') {
      await page.locator('.pill-btn').nth(5).tap();
      await page.waitForTimeout(150);
    }
    titleAfter[t] = await page.evaluate(() => ({
      tierProgress: [...document.querySelectorAll('.level-tab')].map(el => ({
        level: el.dataset.level,
        text: el.textContent.trim().replace(/\s+/g, ' '),
        progressVar: el.style.getPropertyValue('--progress'),
      })),
      band1: document.getElementById('band1')?.textContent.trim() || null,
      band1Html: document.getElementById('band1')?.innerHTML || null,
      bestTicket: document.querySelector('.best-ticket')?.textContent.trim() || null,
      songStateText: document.querySelector('#songPanel .song-state')?.textContent.trim() || null,
      pills: [...document.querySelectorAll('.pill-btn')].map(p => ({
        text: p.textContent.trim().replace(/\s+/g, ' '),
        className: p.className,
      })),
    }));
    if (t === 'beginner' || t === 'extreme' || t === 'song') {
      await page.screenshot({ path: path.join(OUT, `title-after-${t}.png`) });
    }
  }
  report.titleAfter = titleAfter;
  report.localStorage = await page.evaluate(() => ({ ...localStorage }));
  report.errs = errs;

  fs.writeFileSync(path.join(OUT, 'playthrough-normal.json'), JSON.stringify(report, null, 2));
  console.log('FULL PLAYTHROUGH DONE! errs:', errs.length);
  await browser.close();
})();
