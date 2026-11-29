const { chromium, devices } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');
const path = require('path');
const fs = require('fs');
const { butterBandpassSOS, sosfilt, db, peakDb } = require('../round10/dsp.js');

const BASE_URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;
const SR = 44100;
const SOS = butterBandpassSOS(4, 500, 8000, SR);

async function openTitleViaSkip(page, url) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  const isIntro = await page.evaluate(() => document.getElementById('intro').classList.contains('active'));
  if (isIntro) {
    await page.locator('#introSkip').tap();
    await page.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run, null, { timeout: 15000 });
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'), null, { timeout: 10000 });
  }
}

async function selectStage(page, name) {
  const idx = await page.evaluate((n) => window.__snare.compiled.findIndex(p => p.name === n), name);
  const meta = await page.evaluate((i) => {
    const p = window.__snare.compiled[i];
    const list = window.__snare.compiled.filter(x => x.level === p.level);
    return { level: p.level, pos: list.indexOf(p) };
  }, idx);
  await page.locator(`.level-tab[data-level="${meta.level}"]`).tap();
  if (meta.level !== 'song') await page.locator('#pills .pill-btn').nth(meta.pos).tap();
  await page.waitForTimeout(80);
}

// Schedule taps up to target shot, then pause all pad/rim animations at exact targetMs (40ms for rim, 28ms for impact)
async function capturePinnedShot(page, stageName, tapPlanFn, targetTapIdx, rimTimeMs, impactTimeMs, filename) {
  await selectStage(page, stageName);
  const prevCi1 = await page.evaluate(() => window.__snare.run?.t?.ci1 ?? null);
  await page.locator('#startBtn').tap();
  await page.waitForFunction((p) => {
    const r = window.__snare.run;
    return r && r.t && r.t.ci1 !== p && document.getElementById('game').classList.contains('active');
  }, prevCi1, { timeout: 20000 });

  const ph = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      t: r.t, lat: r.lat,
      units: r.ph.units.map(u => ({ ms: u.ms, early: u.early, late: u.late, ghost: u.ghost, accent: u.accent })),
    };
  });
  const taps = tapPlanFn(ph);
  const upTo = taps.slice(0, targetTapIdx + 1);
  const lastMs = upTo[upTo.length - 1];

  await page.evaluate(({ taps }) => {
    const r = window.__snare.run;
    const c = window.__snare.audio.ctx;
    const pad = document.getElementById('pad');
    taps.forEach((ms) => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, { taps: upTo });

  // Wait until 20ms after last tap (so rAF has fired and both rim and impact animations exist), then pin them
  const waitMs = await page.evaluate(({ lastMs }) => {
    const r = window.__snare.run;
    const c = window.__snare.audio.ctx;
    return Math.max(0, (r.t.play + r.lat + (lastMs + 22) / 1000 - c.currentTime) * 1000);
  }, { lastMs });
  if (waitMs > 0) await page.waitForTimeout(waitMs);

  const animInfo = await page.evaluate(({ rimTimeMs, impactTimeMs }) => {
    const out = [];
    for (const a of document.getAnimations()) {
      const el = a.effect && a.effect.target;
      if (!el) continue;
      if (el.classList.contains('rim-response')) {
        a.pause();
        a.currentTime = rimTimeMs;
        out.push({ el: 'rim', mark: el.dataset.mark, op: getComputedStyle(el).opacity });
      } else if (el.classList.contains('impact')) {
        a.pause();
        a.currentTime = impactTimeMs;
        out.push({ el: el.className, op: getComputedStyle(el).opacity });
      }
    }
    return out;
  }, { rimTimeMs, impactTimeMs });

  await page.screenshot({ path: path.join(OUT, filename) });
  await page.locator('#homeBtn').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  return animInfo;
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const shotLog = {};

  for (const mode of ['off', 'soft', 'full']) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage();
    await openTitleViaSkip(page, `${BASE_URL}?feel=${mode}`);

    shotLog[`${mode}_hit2_two`] = await capturePinnedShot(page, 'FIRST HIT', ph => ph.units.map(u => u.ms), 1, 40, 28, `pin-firsthit-${mode}-hit2-two.png`);
    shotLog[`${mode}_hit5_four`] = await capturePinnedShot(page, 'FIRST HIT', ph => ph.units.map(u => u.ms), 4, 40, 28, `pin-firsthit-${mode}-hit5-four.png`);
    if (mode !== 'off') {
      shotLog[`${mode}_off_early`] = await capturePinnedShot(page, 'FIRST HIT', ph => [ph.units[0].ms, ph.units[1].ms, ph.units[2].ms, ph.units[3].ms, ph.units[4].ms - (ph.units[4].early.exact + 25)], 4, 40, 28, `pin-firsthit-${mode}-off-early.png`);
      shotLog[`${mode}_off_late`] = await capturePinnedShot(page, 'FIRST HIT', ph => [ph.units[0].ms, ph.units[1].ms, ph.units[2].ms, ph.units[3].ms, ph.units[4].ms + (ph.units[4].late.exact + 25)], 4, 40, 28, `pin-firsthit-${mode}-off-late.png`);
      shotLog[`${mode}_extra`] = await capturePinnedShot(page, 'FIRST HIT', ph => [ph.units[0].ms, ph.units[1].ms, ph.units[2].ms, ph.units[3].ms, ph.units[4].ms - 220], 4, 40, 28, `pin-firsthit-${mode}-extra.png`);
      shotLog[`${mode}_gf_ghost`] = await capturePinnedShot(page, 'GHOST FUNK', ph => ph.units.map(u => u.ms), 1, 40, 28, `pin-ghostfunk-${mode}-ghost.png`);
      shotLog[`${mode}_gf_accent`] = await capturePinnedShot(page, 'GHOST FUNK', ph => ph.units.map(u => u.ms), 0, 40, 28, `pin-ghostfunk-${mode}-accent.png`);
    }
    await ctx.close();
  }

  // Reduced motion pinned @ 25ms (of 100ms linear fade)
  for (const mode of ['soft', 'full']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTitleViaSkip(page, `${BASE_URL}?feel=${mode}`);
    shotLog[`rm_${mode}_four`] = await capturePinnedShot(page, 'FIRST HIT', ph => ph.units.map(u => u.ms), 4, 25, 25, `pin-rm-${mode}-four.png`);
    shotLog[`rm_${mode}_early`] = await capturePinnedShot(page, 'FIRST HIT', ph => [ph.units[0].ms, ph.units[1].ms, ph.units[2].ms, ph.units[3].ms, ph.units[4].ms - (ph.units[4].early.exact + 25)], 4, 25, 25, `pin-rm-${mode}-early.png`);
    await ctx.close();
  }

  // Deterministic difference-RMS audio measurement (identical Math.random seed across off/soft/full!)
  const ctxA = await browser.newContext({ ...devices['iPhone 13'] });
  const pageA = await ctxA.newPage();
  await openTitleViaSkip(pageA, `${BASE_URL}?feel=soft`);
  const diffRaw = await pageA.evaluate(async () => {
    const { Snare } = await import('./js/audio.js');
    const sr = 44100;
    function seededRandom(seed) {
      let s = seed >>> 0;
      return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }
    async function renderWithMode(strength, isSong, pattern) {
      const origRand = Math.random;
      Math.random = seededRandom(424242);
      try {
        const ctx = new OfflineAudioContext(2, Math.ceil(sr * 6), sr);
        const s = new Snare();
        s.ctx = ctx;
        s.build();
        const shell = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.075), ctx.sampleRate);
        const samples = shell.getChannelData(0);
        const ramp = ctx.sampleRate * 0.002;
        for (let i = 0; i < samples.length; i++) {
          const t = i / ctx.sampleRate;
          const body = Math.sin(2 * Math.PI * 155 * t) * Math.exp(-t / 0.014);
          const overtone = 0.35 * Math.sin(2 * Math.PI * 418 * t) * Math.exp(-t / 0.008);
          const env = Math.min(1, i / ramp, (samples.length - 1 - i) / ramp);
          samples[i] = (body + overtone) * env;
        }
        const ss = Math.min(strength, 0.7);
        pattern.forEach(({ t, vel, accent, exactRun }) => {
          s.hit(t, vel, s.bus, accent);
          if (strength > 0) {
            const src = ctx.createBufferSource();
            src.buffer = shell;
            const g = ctx.createGain();
            const lvl = exactRun >= 4 ? 0.23 : 0.19;
            g.gain.value = lvl * ss * (vel ** 1.35) * (isSong ? 0.35 : 1);
            src.connect(g).connect(s.bus);
            src.start(t);
          }
        });
        const buf = await ctx.startRendering();
        const L = buf.getChannelData(0), R = buf.getChannelData(1);
        const m = new Float32Array(L.length);
        for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) / 2;
        return m;
      } finally {
        Math.random = origRand;
      }
    }
    const toB64 = (f32) => {
      const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
      let str = '';
      for (let i = 0; i < u8.length; i += 0x8000) str += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return btoa(str);
    };
    // FIRST HIT exact pattern: A4(0.5), n8(1.25), n8(1.625), A4(2.0), n8(2.75), n8(3.125)
    const fh = [
      { t: 0.5, vel: 1.0, accent: true, exactRun: 1 },
      { t: 1.25, vel: 0.72, accent: false, exactRun: 2 },
      { t: 1.625, vel: 0.72, accent: false, exactRun: 3 },
      { t: 2.0, vel: 1.0, accent: true, exactRun: 4 },
      { t: 2.75, vel: 0.72, accent: false, exactRun: 5 },
      { t: 3.125, vel: 0.72, accent: false, exactRun: 6 },
    ];
    const offFh = await renderWithMode(0, false, fh);
    const softFh = await renderWithMode(0.55, false, fh);
    const fullFh = await renderWithMode(1.0, false, fh);
    return { offFh: toB64(offFh), softFh: toB64(softFh), fullFh: toB64(fullFh) };
  });
  await ctxA.close();
  await browser.close();

  const dec = (b64) => {
    const buf = Buffer.from(b64, 'base64');
    return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  };
  const off = dec(diffRaw.offFh), soft = dec(diffRaw.softFh), full = dec(diffRaw.fullFh);
  const diffSoft = new Float32Array(off.length);
  const diffFull = new Float32Array(off.length);
  for (let i = 0; i < off.length; i++) {
    diffSoft[i] = soft[i] - off[i];
    diffFull[i] = full[i] - off[i];
  }
  const offFullDb = db(off, Math.round(0.5 * SR), Math.round(4.0 * SR));
  const softDiffDb = db(diffSoft, Math.round(0.5 * SR), Math.round(4.0 * SR));
  const fullDiffDb = db(diffFull, Math.round(0.5 * SR), Math.round(4.0 * SR));
  const offPhone = sosfilt(SOS, off);
  const softDiffPhone = sosfilt(SOS, diffSoft);
  const fullDiffPhone = sosfilt(SOS, diffFull);
  const offPhoneDb = db(offPhone, Math.round(0.5 * SR), Math.round(4.0 * SR));
  const softDiffPhoneDb = db(softDiffPhone, Math.round(0.5 * SR), Math.round(4.0 * SR));
  const fullDiffPhoneDb = db(fullDiffPhone, Math.round(0.5 * SR), Math.round(4.0 * SR));

  const diffReport = {
    firstHitFullBand: {
      offTotalDb: +offFullDb.toFixed(2),
      softDiffRelDb: +(softDiffDb - offFullDb).toFixed(2),
      fullDiffRelDb: +(fullDiffDb - offFullDb).toFixed(2),
      offPeakDb: +peakDb(off, 0, off.length).toFixed(2),
      softPeakDb: +peakDb(soft, 0, soft.length).toFixed(2),
      fullPeakDb: +peakDb(full, 0, full.length).toFixed(2),
    },
    firstHitPhoneBand: {
      offTotalDb: +offPhoneDb.toFixed(2),
      softDiffRelDb: +(softDiffPhoneDb - offPhoneDb).toFixed(2),
      fullDiffRelDb: +(fullDiffPhoneDb - offPhoneDb).toFixed(2),
    },
    shotLog,
  };
  fs.writeFileSync(path.join(OUT, 'round11-pins.json'), JSON.stringify(diffReport, null, 2));
  console.log(JSON.stringify(diffReport, null, 2));
})();
