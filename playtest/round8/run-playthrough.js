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

async function getCrowdSnapshot(page) {
  return page.evaluate(() => {
    const strip = document.querySelector('.scene-strip');
    const aud = document.querySelector('.audience');
    const perf = document.querySelector('.scene-performer');
    const r = window.__snare.run;
    const rows = [...document.querySelectorAll('.scene-guests > g')].map(g => ({
      row: g.dataset.row || null,
      pose: g.dataset.pose || null,
      opacity: g.style.opacity || null,
      childCount: g.children.length,
    }));
    return {
      venue: document.getElementById('app')?.dataset.venue || null,
      event: strip?.dataset.event || null,
      heat: r?.heat != null ? Math.round(r.heat * 1000) / 1000 : null,
      audOpacity: aud?.style.opacity || null,
      performerPose: perf?.dataset.pose || null,
      rows,
    };
  });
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

  let midCrowd = null;
  if (opts.onDuringRun) {
    midCrowd = await opts.onDuringRun(runData);
  } else {
    const sampleAt = runData.t.play + (runData.ph.durMs * 0.85) / 1000;
    await page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s || document.getElementById('result').classList.contains('active'), sampleAt, { timeout: 30000, polling: 30 });
    midCrowd = await getCrowdSnapshot(page);
  }

  await page.waitForFunction(() => window.__snare.res && document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(550);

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
      bpm: r.ph.bpm,
      nBars: r.ph.nBars,
      pass: r.ph.pass,
      score: r.jr.score,
      passed: r.passed,
      firstClear: r.firstClear,
      heat: Math.round((r.heat ?? 0) * 1000) / 1000,
      counts: r.jr.counts,
      pill: document.getElementById('resPill').textContent.trim(),
      totals: document.getElementById('totals').textContent.trim(),
      resHeading: document.getElementById('resHeading')?.textContent.trim() || null,
      resTarget: document.getElementById('resTarget')?.textContent.trim() || null,
      resStory: storyEl && !storyEl.hidden ? storyEl.textContent.trim() : null,
      resStorySlip: !!(storyEl && storyEl.dataset.slip),
      resNextNote: nextNoteEl && !nextNoteEl.hidden ? nextNoteEl.textContent.trim() : null,
      nextDisabled: document.getElementById('nextBtn').disabled,
      nextText: document.getElementById('nextBtn').textContent.trim(),
      sceneInResult: strip ? strip.parentElement?.id === 'result' : false,
      resultCrowd: {
        event: strip?.dataset.event || null,
        audOpacity: aud?.style.opacity || null,
        rows: [...document.querySelectorAll('.scene-guests > g')].map(g => ({
          row: g.dataset.row || null,
          pose: g.dataset.pose || null,
          opacity: g.style.opacity || null,
        })),
      },
    };
  });

  if (opts.shot) await page.screenshot({ path: path.join(OUT, opts.shot) });
  return { ...res, midCrowd, runT: runData.t };
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  const tNavStart = Date.now();
  await page.goto(URL, { waitUntil: 'networkidle' });
  const navNetworkIdleMs = Date.now() - tNavStart;
  await page.waitForTimeout(300);

  const introInfo = await page.evaluate(() => {
    const img = document.querySelector('.intro-art img');
    const go = document.getElementById('introGo');
    const skip = document.getElementById('introSkip');
    return {
      introActive: document.getElementById('intro').classList.contains('active'),
      titleActive: document.getElementById('title').classList.contains('active'),
      intro1: document.getElementById('intro1')?.textContent.trim() || null,
      intro2: document.getElementById('intro2')?.textContent.trim() || null,
      goText: go?.textContent.trim() || null,
      skipText: skip?.textContent.trim() || null,
      imgLoaded: !!(img && img.complete && img.naturalWidth > 0),
      imgNatural: img ? { w: img.naturalWidth, h: img.naturalHeight } : null,
      innerW: window.innerWidth, scrollW: document.documentElement.scrollWidth,
      innerH: window.innerHeight, scrollH: document.documentElement.scrollHeight,
      goRect: go ? go.getBoundingClientRect() : null,
      localStorage: { ...localStorage },
    };
  });
  await page.screenshot({ path: path.join(OUT, 'intro-iphone13.png') });

  const tIntroGo = Date.now();
  await page.locator('#introGo').tap();
  await page.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  const introToPlayMs = Date.now() - tIntroGo;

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
    navNetworkIdleMs,
    introToPlayMs,
    introInfo,
    stages: [],
    errs: [],
  };

  let lastCi1 = null;
  let onPlayScreenViaNext = true;

  for (let sIdx = 0; sIdx < stageList.length; sIdx++) {
    const st = stageList[sIdx];
    const tag = `${st.level.toUpperCase().slice(0, 3)} ${String(st.pos + 1).padStart(2, '0')}`;
    const attempts = [];
    let finalRes = null;

    for (let attempt = 1; attempt <= 5; attempt++) {
      if (attempt === 1 && !onPlayScreenViaNext) {
        await page.locator(`.level-tab[data-level="${st.level}"]`).tap();
        await page.waitForTimeout(100);
        await page.locator('.pill-btn').nth(st.pos).tap();
        await page.waitForTimeout(100);
        await page.locator('#startBtn').tap();
      } else if (attempt > 1) {
        await page.locator('#retryBtn').tap();
      }

      const seed = 10000 + sIdx * 100 + attempt;
      // Shot key moments: BEG 01, INT 02, ADV 02, EXT 03 (85%), EXT 04 (85%), EXT 06 (85%), SONG
      const shouldShotPlay = (st.idx === 0 || st.idx === 7 || st.idx === 13 || st.idx === 20 || st.idx === 21 || st.idx === 23 || st.idx === 24);
      const res = await completeCurrentRun(page, 'normal', seed, lastCi1, {
        onDuringRun: shouldShotPlay ? async (d) => {
          const waitAt = (sec) => page.waitForFunction(s => window.__snare.audio.ctx.currentTime >= s || document.getElementById('result').classList.contains('active'), sec, { timeout: 30000, polling: 10 });
          if (st.idx === 24 && attempt === 1) {
            await waitAt(d.t.ci1 + 0.25);
            await page.screenshot({ path: path.join(OUT, 'play-song-leadin.png') });
            await waitAt(d.t.play + (60 / d.ph.bpm) * 1.1);
            await page.screenshot({ path: path.join(OUT, 'play-song-01.png') });
          } else if (attempt === 1 && (st.idx === 0 || st.idx === 7 || st.idx === 13)) {
            await waitAt(d.t.listen + 0.2);
            if (st.idx === 0) await page.screenshot({ path: path.join(OUT, 'play-beg01-listen.png') });
            await waitAt(d.t.play + (60 / d.ph.bpm) * 1.1);
            await page.screenshot({ path: path.join(OUT, `play-${st.level}-${String(st.pos + 1).padStart(2, '0')}.png`) });
          }
          const sampleAt = d.t.play + (d.ph.durMs * 0.85) / 1000;
          await waitAt(sampleAt);
          const snap = await getCrowdSnapshot(page);
          if (st.idx === 20 || st.idx === 21 || st.idx === 23) {
            await page.screenshot({ path: path.join(OUT, `play-${st.level}-${String(st.pos + 1).padStart(2, '0')}-late-try${attempt}.png`) });
          }
          return snap;
        } : null,
      });
      lastCi1 = res.runT.ci1;

      attempts.push({
        attempt,
        seed,
        score: res.score,
        passed: res.passed,
        firstClear: res.firstClear,
        pill: res.pill,
        heat: res.heat,
        resStory: res.resStory,
        resStorySlip: res.resStorySlip,
        resNextNote: res.resNextNote,
        midCrowd: res.midCrowd,
        resultCrowd: res.resultCrowd,
        counts: res.counts,
        nextDisabled: res.nextDisabled,
        nextText: res.nextText,
      });
      finalRes = res;

      const rowSummary = res.midCrowd?.rows?.map(r => `${r.row}:${r.pose}`).join(',') || '';
      console.log(`[${tag} ${st.name}] try ${attempt}/5: ${res.score} (${res.pill}) endHeat=${res.heat} midHeat=${res.midCrowd?.heat} [${rowSummary}] story="${res.resStory || ''}"`);

      if (res.passed) break;
    }

    if (st.pos === 0 || st.pos === 2 || st.pos === 5 || st.level === 'extreme' || st.level === 'song') {
      await page.screenshot({ path: path.join(OUT, `res-${st.level}-${String(st.pos + 1).padStart(2, '0')}.png`) });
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
      passThreshold: st.pass ?? 70,
      attemptsCount: attempts.length,
      retriesCount: attempts.length - 1,
      passed: finalRes.passed,
      finalScore: finalRes.score,
      finalPill: finalRes.pill,
      finalCounts: finalRes.counts,
      resStory: finalRes.resStory,
      resStorySlip: finalRes.resStorySlip,
      resNextNote: finalRes.resNextNote,
      finalNextText: finalRes.nextText,
      sceneInResult: finalRes.sceneInResult,
      attempts,
      navToNext: null,
    };

    onPlayScreenViaNext = false;
    if (sIdx < stageList.length - 1) {
      const nextSt = stageList[sIdx + 1];
      if (!finalRes.nextDisabled) {
        const tTap = Date.now();
        await page.locator('#nextBtn').tap();
        await page.waitForFunction((targetId) => {
          const g = document.getElementById('game').classList.contains('active');
          const t = document.getElementById('title').classList.contains('active');
          const r = window.__snare.run;
          return (g && r && r.ph && r.ph.id === targetId) || t;
        }, nextSt.id, { timeout: 20000 }).catch(() => {});
        const transitionMs = Date.now() - tTap;
        const playActive = await page.evaluate(() => document.getElementById('game').classList.contains('active'));
        stageRecord.navToNext = { method: 'nextBtn', buttonText: finalRes.nextText, transitionMs, playActive };
        if (playActive) onPlayScreenViaNext = true;
      } else {
        await page.locator('#homeBtn2').tap();
        await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
      }
    } else {
      await page.locator('#homeBtn2').tap();
      await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    }

    report.stages.push(stageRecord);
    report.errs = errs;
    fs.writeFileSync(path.join(OUT, 'playthrough-normal.json'), JSON.stringify(report, null, 2));
  }

  const titleVenues = {};
  for (const t of ['beginner', 'intermediate', 'advanced', 'extreme', 'song']) {
    await page.locator(`.level-tab[data-level="${t}"]`).tap();
    await page.waitForTimeout(200);
    titleVenues[t] = await page.evaluate(() => {
      const tl = document.getElementById('tagline');
      const tlStyle = tl ? getComputedStyle(tl) : null;
      return {
        venueAttr: document.getElementById('app')?.dataset.venue || null,
        band1: document.getElementById('band1')?.textContent.trim() || null,
        band3: document.getElementById('band3')?.textContent.trim() || null,
        tagline: tl?.textContent.trim() || null,
        taglineVisible: !!(tl && tlStyle && tlStyle.display !== 'none' && tl.getBoundingClientRect().height > 0),
        venueName: document.querySelector('.venue-name')?.textContent.trim() || null,
        venueEntry: document.querySelector('.venue-entry')?.textContent.trim() || null,
      };
    });
    await page.screenshot({ path: path.join(OUT, `title-venue-${t}.png`) });
  }
  report.titleVenues = titleVenues;
  report.localStorageAfter = await page.evaluate(() => ({ ...localStorage }));
  report.errs = errs;

  fs.writeFileSync(path.join(OUT, 'playthrough-normal.json'), JSON.stringify(report, null, 2));
  console.log('ROUND 8 NORMAL PLAYTHROUGH DONE! errs:', errs.length);
  await browser.close();
})();
