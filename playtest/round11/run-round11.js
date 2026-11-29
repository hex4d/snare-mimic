const { chromium, devices } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const { butterBandpassSOS, sosfilt, db, peakDb } = require('../round10/dsp.js');

const BASE_URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;
const SR = 44100;
const SOS = butterBandpassSOS(4, 500, 8000, SR);

const STAGES = [
  { key: 'first_hit', name: 'FIRST HIT' },
  { key: 'ghost_funk', name: 'GHOST FUNK' },
  { key: 'linear_break', name: 'LINEAR BREAK' },
  { key: 'the_gauntlet', name: 'THE GAUNTLET' },
  { key: 'song', name: 'SHINING STAR', song: true },
];

const MODES = ['off', 'soft', 'full'];

function modeUrl(mode) {
  return mode === 'default' ? BASE_URL : `${BASE_URL}?feel=${mode}`;
}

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
    const prevGap = i > 0 ? u.ms - ph.units[i - 1].ms : 1e9;
    const isFast = u.div === '32nd' || prevGap <= 105;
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

const INIT_SCRIPT = `
(() => {
  window.__r11 = { impacts: [], rimAnims: [], feelSounds: [], songPlays: [], hits: [], clicks: [], lastSongBuffer: null };
  const origAnim = Element.prototype.animate;
  Element.prototype.animate = function(keys, opts) {
    const ac = window.__snare?.audio?.ctx;
    const r = window.__snare?.run;
    const relMs = r && r.t && ac ? (ac.currentTime - r.lat - r.t.play) * 1000 : null;
    if (this.classList && this.classList.contains('impact')) {
      window.__r11.impacts.push({
        perfMs: performance.now(),
        ctxTime: ac ? ac.currentTime : null,
        relMs,
        cls: this.className,
        text: this.textContent || '',
        judge: this.dataset?.judge || '',
        keys,
        duration: typeof opts === 'number' ? opts : opts?.duration,
      });
    } else if (this.classList && this.classList.contains('rim-response')) {
      window.__r11.rimAnims.push({
        perfMs: performance.now(),
        ctxTime: ac ? ac.currentTime : null,
        relMs,
        mark: this.dataset?.mark || '',
        keys,
        duration: typeof opts === 'number' ? opts : opts?.duration,
        easing: typeof opts === 'object' ? opts?.easing : null,
      });
    }
    return origAnim.apply(this, arguments);
  };
  const gainMap = new WeakMap();
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(dest) {
    if (this instanceof AudioBufferSourceNode && dest instanceof GainNode) {
      gainMap.set(this, dest);
    }
    return origConnect.apply(this, arguments);
  };
  const origStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function(when = 0, offset = 0, duration) {
    if (this.buffer) {
      const gn = gainMap.get(this);
      const ac = window.__snare?.audio?.ctx;
      const r = window.__snare?.run;
      const relMs = r && r.t && ac ? (ac.currentTime - r.lat - r.t.play) * 1000 : null;
      if (this.buffer.duration > 0.05 && this.buffer.duration < 0.1) {
        window.__r11.feelSounds.push({
          perfMs: performance.now(),
          ctxTime: ac ? ac.currentTime : null,
          relMs,
          bufDur: this.buffer.duration,
          gain: gn ? gn.gain.value : null,
          when,
        });
      } else if (this.buffer.duration > 10) {
        window.__r11.lastSongBuffer = this.buffer;
        window.__r11.songPlays.push({
          perfMs: performance.now(),
          when,
          offset,
          duration: duration ?? null,
          gain: gn ? gn.gain.value : null,
        });
      }
    }
    return origStart.apply(this, arguments);
  };
})();
`;

async function installAudioHook(page) {
  await page.evaluate(() => {
    if (window.__r11Hooked) return;
    window.__r11Hooked = true;
    const a = window.__snare.audio;
    const origHit = a.hit.bind(a);
    a.hit = function(t, vel = 0.72, dest = a.bus, accent = false) {
      const r = window.__snare.run;
      let ctxTag = 'other';
      let relMs = null;
      if (r && r.t) {
        if (dest === a.bus) {
          ctxTag = 'play';
          relMs = (t - r.lat - r.t.play) * 1000;
        } else {
          ctxTag = 'listen';
          relMs = (t - r.t.listen) * 1000;
        }
      }
      window.__r11.hits.push({ perfMs: performance.now(), t, vel, accent: !!accent, ctxTag, relMs });
      return origHit(t, vel, dest, accent);
    };
  });
}

async function clearLogs(page) {
  await page.evaluate(() => {
    window.__r11.impacts.length = 0;
    window.__r11.rimAnims.length = 0;
    window.__r11.feelSounds.length = 0;
    window.__r11.songPlays.length = 0;
    window.__r11.hits.length = 0;
    window.__r11.clicks.length = 0;
  });
}

async function openTitleViaSkip(page, url) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await installAudioHook(page);
  const isIntro = await page.evaluate(() => document.getElementById('intro').classList.contains('active'));
  if (isIntro) {
    await page.locator('#introSkip').tap();
    await page.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run, null, { timeout: 15000 });
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'), null, { timeout: 10000 });
  }
}

async function selectStageOnTitle(page, stageMatcher) {
  const idx = await page.evaluate((matcher) => {
    return window.__snare.compiled.findIndex((p) => {
      if (matcher.song) return !!p.song;
      return p.name === matcher.name;
    });
  }, stageMatcher);
  if (idx < 0) throw new Error('Stage not found: ' + JSON.stringify(stageMatcher));
  const meta = await page.evaluate((i) => {
    const p = window.__snare.compiled[i];
    return { level: p.level, name: p.name };
  }, idx);
  await page.locator(`.level-tab[data-level="${meta.level}"]`).tap();
  if (meta.level !== 'song') {
    const posInLevel = await page.evaluate((i) => {
      const p = window.__snare.compiled[i];
      const list = window.__snare.compiled.filter((x) => x.level === p.level);
      return list.indexOf(p);
    }, idx);
    await page.locator('#pills .pill-btn').nth(posInLevel).tap();
  } else {
    await page.waitForFunction(() => {
      const start = document.getElementById('startBtn');
      const st = document.querySelector('.song-state')?.textContent || '';
      return start && !start.disabled && st.includes('READY');
    }, null, { timeout: 25000 });
  }
  await page.waitForTimeout(100);
}

async function runStageWithTaps(page, tapPlanFn, opts = {}) {
  await clearLogs(page);
  const prevCi1 = await page.evaluate(() => window.__snare.run?.t?.ci1 ?? null);
  if (opts.fromResultRetry) {
    await page.locator('#retryBtn').tap();
  } else {
    await page.locator('#startBtn').tap();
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
        pass: r.ph.pass || 70, song: !!r.ph.song, beatMs: r.ph.beatMs, gain: r.ph.gain || null,
        units: r.ph.units.map(u => ({
          i: u.i, bar: u.bar, beat: u.beat, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good, early: u.early, late: u.late,
          accent: u.accent, ghost: u.ghost, vel: u.vel,
        })),
      },
    };
  });

  const plannedTaps = tapPlanFn(runData.ph);
  await page.evaluate((taps) => {
    const r = window.__snare.run;
    const c = window.__snare.audio.ctx;
    const pad = document.getElementById('pad');
    taps.forEach((ms) => {
      const target = r.t.play + r.lat + ms / 1000;
      setTimeout(() => {
        pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' }));
      }, Math.max(0, (target - c.currentTime) * 1000));
    });
  }, plannedTaps);

  const shotList = typeof opts.shots === 'function' ? opts.shots(runData.ph, plannedTaps) : (opts.shots || []);
  for (const s of shotList.slice().sort((a, b) => a.ms - b.ms)) {
    const targetAudioTime = runData.t.play + runData.lat + (s.ms + (s.afterMs ?? 30)) / 1000;
    const waitMs = await page.evaluate((tgt) => Math.max(0, (tgt - window.__snare.audio.ctx.currentTime) * 1000), targetAudioTime);
    if (waitMs > 0) await page.waitForTimeout(waitMs);
    if (s.measureLayout) {
      s.layout = await page.evaluate(() => {
        const rect = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2), top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2), left: +r.left.toFixed(2), right: +r.right.toFixed(2) };
        };
        const rimEl = document.querySelector('.rim-response');
        const rimCs = getComputedStyle(rimEl);
        const verdictEl = document.querySelector('.impact.verdict');
        const verdictCs = getComputedStyle(verdictEl);
        return {
          innerW: window.innerWidth, innerH: window.innerHeight,
          scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
          pad: rect('#pad'),
          membrane: rect('.membrane'),
          rim: rect('.rim-response'),
          rimOpacity: rimCs.opacity,
          rimMark: rimEl.dataset.mark || '',
          padLabel: rect('#padLabel'),
          verdict: rect('.impact.verdict'),
          verdictOpacity: verdictCs.opacity,
          verdictText: verdictEl.textContent,
          lane: rect('#lane'),
          minimap: rect('#minimap'),
          sceneStrip: rect('.scene-strip'),
        };
      });
    }
    await page.screenshot({ path: path.join(OUT, s.file) });
  }

  await page.waitForFunction(() => document.getElementById('result').classList.contains('active'), null, { timeout: 55000 });
  await page.waitForTimeout(350);

  const result = await page.evaluate(() => {
    const rs = window.__snare.res;
    const logs = window.__r11;
    return {
      score: rs.jr.score,
      passed: rs.passed,
      counts: rs.jr.counts,
      heat: +rs.heat.toFixed(3),
      tapsCount: rs.taps.length,
      playHitsCount: logs.hits.filter(h => h.ctxTag === 'play').length,
      feelSounds: logs.feelSounds.slice(),
      rimAnims: logs.rimAnims.slice(),
      verdicts: logs.impacts.filter(i => i.cls.includes('verdict')).map(i => ({ relMs: i.relMs, judge: i.judge, text: i.text })),
    };
  });

  return { runData, plannedTaps, result, shots: shotList };
}

async function runMatrixWorker(mode) {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await openTitleViaSkip(page, modeUrl(mode));
  const matrix = [];

  for (const st of STAGES) {
    await selectStageOnTitle(page, st.song ? { song: true } : { name: st.name });
    for (const profile of ['normal', 'skilled']) {
      const seed = (profile === 'normal' ? 11000 : 11500) + STAGES.indexOf(st) * 10 + 1;
      const out = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, profile, seed), {
        fromResultRetry: profile === 'skilled',
      });
      const r = out.result;
      const marks = r.rimAnims.reduce((acc, a) => { acc[a.mark] = (acc[a.mark] || 0) + 1; return acc; }, {});
      const maxFeelGain = r.feelSounds.length ? Math.max(...r.feelSounds.map(f => f.gain)) : 0;
      const minFeelGain = r.feelSounds.length ? Math.min(...r.feelSounds.map(f => f.gain)) : 0;
      matrix.push({
        mode, stage: st.name, profile, seed,
        score: r.score, passed: r.passed, counts: r.counts, heat: r.heat,
        feelSoundCount: r.feelSounds.length,
        rimAnimCount: r.rimAnims.length,
        rimMarks: marks,
        maxFeelGain: +maxFeelGain.toFixed(5),
        minFeelGain: +minFeelGain.toFixed(5),
      });
      console.log(`[${mode}] ${st.name} (${profile}) => ${r.score} ${r.passed ? 'PASS' : 'FAIL'} E/O/M/X=${r.counts.exact}/${r.counts.off}/${r.counts.miss}/${r.counts.extra} feelAudio=${r.feelSounds.length} rim=${r.rimAnims.length}`);
    }
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }

  // Also verify default (no ?feel=) on FIRST HIT if mode === 'soft'
  let defaultCheck = null;
  if (mode === 'soft') {
    await openTitleViaSkip(page, modeUrl('default'));
    await selectStageOnTitle(page, { name: 'FIRST HIT' });
    const outDef = await runStageWithTaps(page, (ph) => ph.units.map(u => u.ms));
    defaultCheck = {
      score: outDef.result.score,
      feelSounds: outDef.result.feelSounds.map(f => ({ gain: +f.gain.toFixed(5), bufDur: +f.bufDur.toFixed(4) })),
      rimAnims: outDef.result.rimAnims.map(a => ({ mark: a.mark, opacity: a.keys[0].opacity, duration: a.duration })),
    };
  }

  await browser.close();
  return { mode, matrix, defaultCheck, pageErrors };
}

async function runFxAndViewportChecks() {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const fxResults = {};
  const layoutAudits = [];
  const reducedMotionResults = {};
  const pageErrors = [];

  for (const mode of MODES) {
    const context = await browser.newContext({ ...devices['iPhone 13'] });
    await context.addInitScript(INIT_SCRIPT);
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[${mode}] ${e}`));
    await openTitleViaSkip(page, modeUrl(mode));

    // 1. FIRST HIT controlled: Run A (all EXACT -> capture hit 2 'two' and hit 5 'four')
    await selectStageOnTitle(page, { name: 'FIRST HIT' });
    const fhExact = await runStageWithTaps(page, (ph) => ph.units.map(u => u.ms), {
      shots: (ph) => [
        { ms: ph.units[1].ms, afterMs: 30, file: `fx-firsthit-${mode}-hit2-two.png`, measureLayout: true },
        { ms: ph.units[4].ms, afterMs: 30, file: `fx-firsthit-${mode}-hit5-four.png`, measureLayout: true },
      ],
    });
    layoutAudits.push({ tag: `firsthit_${mode}_390x664_hit2`, ...fhExact.shots[0].layout });
    layoutAudits.push({ tag: `firsthit_${mode}_390x664_hit5`, ...fhExact.shots[1].layout });

    // 2. FIRST HIT controlled: Run B (4 EXACT -> OFF EARLY -> EXTRA -> OFF LATE)
    const fhMixed = await runStageWithTaps(page, (ph) => {
      const u = ph.units;
      const earlyOff = -(u[4].early.exact + 25);
      const extraMs = u[4].ms + u[4].late.loose + 45;
      const lateOff = +(u[5].late.exact + 25);
      return [u[0].ms, u[1].ms, u[2].ms, u[3].ms, u[4].ms + earlyOff, extraMs, u[5].ms + lateOff];
    }, {
      fromResultRetry: true,
      shots: (ph, taps) => [
        { ms: taps[4], afterMs: 30, file: `fx-firsthit-${mode}-off-early.png`, measureLayout: true },
        { ms: taps[5], afterMs: 30, file: `fx-firsthit-${mode}-extra.png`, measureLayout: true },
        { ms: taps[6], afterMs: 30, file: `fx-firsthit-${mode}-off-late.png`, measureLayout: true },
      ],
    });

    // 3. GHOST FUNK controlled: Accent + Ghost + 4th-streak Ghost + Miss reset verification
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    await selectStageOnTitle(page, { name: 'GHOST FUNK' });
    const gfCtrl = await runStageWithTaps(page, (ph) => {
      // Hit units 0..3 (A8, g16, g16, g16) -> unit 3 is 4th consecutive EXACT (on ghost!)
      // Skip unit 4 (r16->g16) -> MISS resets streak! Then hit units 5..end accurately
      return ph.units.filter((_, i) => i !== 4).map(u => u.ms);
    }, {
      shots: (ph) => [
        { ms: ph.units[0].ms, afterMs: 30, file: `fx-ghostfunk-${mode}-accent.png` },
        { ms: ph.units[1].ms, afterMs: 30, file: `fx-ghostfunk-${mode}-ghost.png` },
        { ms: ph.units[3].ms, afterMs: 30, file: `fx-ghostfunk-${mode}-ghost-four.png` },
      ],
    });

    // 4. SONG controlled: Accent + Ghost
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    await selectStageOnTitle(page, { song: true });
    const songCtrl = await runStageWithTaps(page, (ph) => {
      const taps = [];
      for (const u of ph.units) {
        if (u.graces && u.graces.length) u.graces.forEach(g => taps.push(g.ms));
        taps.push(u.ms);
      }
      return taps;
    }, {
      shots: (ph) => {
        const acc = ph.units.find(u => u.bar === 1 && u.beat === 3);
        const gh = ph.units.find(u => u.bar === 2 && u.ghost);
        return [
          { ms: acc.ms, afterMs: 30, file: `fx-song-${mode}-accent.png`, measureLayout: true },
          { ms: gh.ms, afterMs: 30, file: `fx-song-${mode}-ghost.png`, measureLayout: true },
        ];
      },
    });
    layoutAudits.push({ tag: `song_${mode}_390x664_accent`, ...songCtrl.shots[0].layout });

    fxResults[mode] = {
      firstHitExact: fhExact.result,
      firstHitMixed: fhMixed.result,
      ghostFunkCtrl: gfCtrl.result,
      songCtrl: songCtrl.result,
    };

    await context.close();
  }

  // 5. Reduced Motion checks (soft & full at 390x844 and 320x480)
  for (const mode of ['soft', 'full']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await context.addInitScript(INIT_SCRIPT);
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[rm-${mode}] ${e}`));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openTitleViaSkip(page, modeUrl(mode));
    await selectStageOnTitle(page, { name: 'FIRST HIT' });
    const rmRun = await runStageWithTaps(page, (ph) => {
      const u = ph.units;
      return [u[0].ms, u[1].ms, u[2].ms, u[3].ms, u[4].ms, u[5].ms - (u[5].early.exact + 25)];
    }, {
      shots: (ph, taps) => [
        { ms: taps[4], afterMs: 30, file: `rm-${mode}-390x844-four.png`, measureLayout: true },
        { ms: taps[5], afterMs: 30, file: `rm-${mode}-390x844-early.png`, measureLayout: true },
      ],
    });

    await page.setViewportSize({ width: 320, height: 480 });
    await page.waitForTimeout(150);
    const rm320 = await runStageWithTaps(page, (ph) => ph.units.map(u => u.ms), {
      fromResultRetry: true,
      shots: (ph) => [{ ms: ph.units[4].ms, afterMs: 30, file: `rm-${mode}-320x480-four.png`, measureLayout: true }],
    });
    layoutAudits.push({ tag: `rm_${mode}_320x480_hit5`, ...rm320.shots[0].layout });
    reducedMotionResults[mode] = { run844: rmRun.result, run320: rm320.result };
    await context.close();
  }

  // 6. Viewport geometry comparison across off / soft / full (390x844, 320x568, 320x480)
  for (const vp of [
    { name: '390x844', w: 390, h: 844 },
    { name: '320x568', w: 320, h: 568 },
    { name: '320x480', w: 320, h: 480 },
  ]) {
    for (const mode of MODES) {
      const context = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      await context.addInitScript(INIT_SCRIPT);
      const page = await context.newPage();
      await openTitleViaSkip(page, modeUrl(mode));
      await selectStageOnTitle(page, { name: 'FIRST HIT' });
      const vpOut = await runStageWithTaps(page, (ph) => ph.units.map(u => u.ms), {
        shots: (ph) => [{ ms: ph.units[4].ms, afterMs: 30, file: `vp-${vp.name}-${mode}-firsthit.png`, measureLayout: true }],
      });
      layoutAudits.push({ tag: `vp_${vp.name}_${mode}`, ...vpOut.shots[0].layout });
      await context.close();
    }
  }

  await browser.close();
  return { fxResults, layoutAudits, reducedMotionResults, pageErrors };
}

async function runAudioMeasurements() {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  await openTitleViaSkip(page, modeUrl('soft'));

  // Trigger song buffer load by selecting SONG and starting/cancelling
  await selectStageOnTitle(page, { song: true });
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => !!window.__r11.lastSongBuffer, null, { timeout: 25000 });
  await page.locator('#homeBtn').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

  const raw = await page.evaluate(async () => {
    const { Snare } = await import('./js/audio.js');
    const sr = 44100;

    function buildShell(ctx) {
      const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.075), ctx.sampleRate);
      const samples = buf.getChannelData(0);
      const rampSamples = ctx.sampleRate * 0.002;
      for (let i = 0; i < samples.length; i++) {
        const t = i / ctx.sampleRate;
        const body = Math.sin(2 * Math.PI * 155 * t) * Math.exp(-t / 0.014);
        const overtone = 0.35 * Math.sin(2 * Math.PI * 418 * t) * Math.exp(-t / 0.008);
        const envelope = Math.min(1, i / rampSamples, (samples.length - 1 - i) / rampSamples);
        samples[i] = (body + overtone) * envelope;
      }
      return buf;
    }

    async function renderOffline(sec, fn) {
      const ctx = new OfflineAudioContext(2, Math.ceil(sr * sec), sr);
      const s = new Snare();
      s.ctx = ctx;
      s.build();
      const shell = buildShell(ctx);
      fn(s, ctx, shell);
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      const m = new Float32Array(L.length);
      for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) / 2;
      return m;
    }

    const toB64 = (f32) => {
      const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
      let str = '';
      for (let i = 0; i < u8.length; i += 0x8000) str += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return btoa(str);
    };

    const addFeel = (s, ctx, shell, t, strength, vel, level, isSong) => {
      const soundStrength = Math.min(strength, 0.7);
      const src = ctx.createBufferSource();
      src.buffer = shell;
      const g = ctx.createGain();
      g.gain.value = level * soundStrength * (vel ** 1.35) * (isSong ? 0.35 : 1);
      src.connect(g).connect(s.bus);
      src.start(t);
    };

    // 1. Snare baselines (each 3 hits @ 0.5, 1.5, 2.5s)
    const snareCases = [
      ['ghost_0.30', 0.30, false],
      ['grace_0.34', 0.34, false],
      ['song_ghost_0.42', 0.42, false],
      ['normal_0.72', 0.72, false],
      ['accent_1.00', 1.00, true],
    ];
    const snareData = {};
    for (const [k, v, acc] of snareCases) {
      const pcm = await renderOffline(4, (s) => {
        for (let j = 0; j < 3; j++) s.hit(0.5 + j, v, s.bus, acc);
      });
      snareData[k] = toB64(pcm);
    }

    // 2. Feel-only renders (through same Snare compressor + reverb bus, 3 hits @ 0.5, 1.5, 2.5s)
    const feelCases = [
      ['normal_soft_exact1_acc', 0.55, 1.00, 0.19, false],
      ['normal_soft_exact4_acc', 0.55, 1.00, 0.23, false],
      ['normal_soft_off_acc',    0.55, 1.00, 0.075, false],
      ['normal_soft_exact4_nor', 0.55, 0.72, 0.23, false],
      ['normal_soft_exact4_gh',  0.55, 0.30, 0.23, false],
      ['normal_full_exact1_acc', 1.00, 1.00, 0.19, false],
      ['normal_full_exact4_acc', 1.00, 1.00, 0.23, false],
      ['normal_full_off_acc',    1.00, 1.00, 0.075, false],
      ['normal_full_exact4_gh',  1.00, 0.30, 0.23, false],
      ['song_soft_exact4_acc',   0.55, 1.00, 0.23, true],
      ['song_soft_exact4_gh',    0.55, 0.42, 0.23, true],
      ['song_full_exact4_acc',   1.00, 1.00, 0.23, true],
      ['song_full_exact4_gh',    1.00, 0.42, 0.23, true],
    ];
    const feelOnlyData = {};
    for (const [k, str, vel, lvl, isSong] of feelCases) {
      const pcm = await renderOffline(4, (s, ctx, shell) => {
        for (let j = 0; j < 3; j++) addFeel(s, ctx, shell, 0.5 + j, str, vel, lvl, isSong);
      });
      feelOnlyData[k] = toB64(pcm);
    }

    // 3. Combined Snare + Feel (single hit comparison with same seed? Note Snare uses Math.random() for noise, so average 3 hits)
    const comboCases = [
      ['off_acc', 0, 1.00, true, 0, false],
      ['soft_exact4_acc', 0.55, 1.00, true, 0.23, false],
      ['full_exact4_acc', 1.00, 1.00, true, 0.23, false],
      ['off_gh', 0, 0.30, false, 0, false],
      ['soft_exact4_gh', 0.55, 0.30, false, 0.23, false],
      ['full_exact4_gh', 1.00, 0.30, false, 0.23, false],
    ];
    const comboData = {};
    for (const [k, str, vel, acc, lvl, isSong] of comboCases) {
      const pcm = await renderOffline(4, (s, ctx, shell) => {
        for (let j = 0; j < 3; j++) {
          s.hit(0.5 + j, vel, s.bus, acc);
          if (str > 0) addFeel(s, ctx, shell, 0.5 + j, str, vel, lvl, isSong);
        }
      });
      comboData[k] = toB64(pcm);
    }

    // 4. Song decoded buffer (gain = 0.45) at each unit's 60ms window
    const songPh = window.__snare.compiled.find(p => p.song);
    const songBuf = window.__r11.lastSongBuffer;
    const dur = songPh.durMs / 1000 + 1.2;
    const version = songPh.versions.find(v => Math.abs(v.dur - songBuf.duration) < 1.5);
    const start = songPh.bar0Sec + (version.chorusBar + songPh.startBar) * 4 * songPh.beatSec;
    const sctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
    const src = sctx.createBufferSource();
    src.buffer = songBuf;
    const sg = sctx.createGain();
    sg.gain.value = songPh.gain;
    src.connect(sg).connect(sctx.destination);
    src.start(0.5, start);
    const sb = await sctx.startRendering();
    const sL = sb.getChannelData(0), sR = sb.getChannelData(1);
    const sm = new Float32Array(sb.length);
    for (let i = 0; i < sb.length; i++) sm[i] = (sL[i] + sR[i]) / 2;

    return {
      snareData,
      feelOnlyData,
      comboData,
      songPcm: toB64(sm),
      songUnits: songPh.units.map(u => ({ pos: u.pos, ms: u.ms, vel: u.vel, accent: !!u.accent, ghost: !!u.ghost })),
    };
  });

  await browser.close();

  function analyzeB64(b64, offsetsSec = [0.5, 1.5, 2.5], winMs = 60) {
    const buf = Buffer.from(b64, 'base64');
    const pcm = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
    const filtered = sosfilt(SOS, pcm);
    const wSamp = Math.round(winMs * SR / 1000);
    const fullDbs = [], phoneDbs = [], peaks = [];
    for (const t0 of offsetsSec) {
      const i0 = Math.round(t0 * SR);
      fullDbs.push(db(pcm, i0, i0 + wSamp));
      phoneDbs.push(db(filtered, i0, i0 + wSamp));
      peaks.push(peakDb(pcm, i0, i0 + wSamp));
    }
    const avg = (a) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
    return { full60: avg(fullDbs), phone60: avg(phoneDbs), peak: +Math.max(...peaks).toFixed(2) };
  }

  const snareStats = {};
  for (const [k, v] of Object.entries(raw.snareData)) snareStats[k] = analyzeB64(v);
  const feelStats = {};
  for (const [k, v] of Object.entries(raw.feelOnlyData)) feelStats[k] = analyzeB64(v);
  const comboStats = {};
  for (const [k, v] of Object.entries(raw.comboData)) comboStats[k] = analyzeB64(v);

  // Song RMS at each unit
  const sBuf = Buffer.from(raw.songPcm, 'base64');
  const sPcm = new Float32Array(sBuf.buffer, sBuf.byteOffset, sBuf.byteLength / 4);
  const sFilt = sosfilt(SOS, sPcm);
  const w60 = Math.round(0.06 * SR);
  const songUnitFull = [], songUnitPhone = [];
  for (const u of raw.songUnits) {
    const i0 = Math.round((0.5 + u.ms / 1000) * SR);
    songUnitFull.push(db(sPcm, i0, i0 + w60));
    songUnitPhone.push(db(sFilt, i0, i0 + w60));
  }
  const avg = (a) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
  const songSummary = {
    avgFull60: avg(songUnitFull),
    minFull60: +Math.min(...songUnitFull).toFixed(2),
    maxFull60: +Math.max(...songUnitFull).toFixed(2),
    avgPhone60: avg(songUnitPhone),
    minPhone60: +Math.min(...songUnitPhone).toFixed(2),
    maxPhone60: +Math.max(...songUnitPhone).toFixed(2),
  };

  return { snareStats, feelStats, comboStats, songSummary };
}

(async () => {
  console.log('=== Step 1: Running 3-mode play matrix in parallel ===');
  const matrixResults = await Promise.all(MODES.map(m => runMatrixWorker(m)));

  console.log('=== Step 2: Running controlled FX, reduced-motion, and viewport checks ===');
  const fxAndVp = await runFxAndViewportChecks();

  console.log('=== Step 3: Running OfflineAudioContext audio measurements ===');
  const audioMeas = await runAudioMeasurements();

  const report = {
    timestamp: new Date().toISOString(),
    matrixResults,
    fxResults: fxAndVp.fxResults,
    layoutAudits: fxAndVp.layoutAudits,
    reducedMotionResults: fxAndVp.reducedMotionResults,
    audioMeasurements: audioMeas,
    pageErrors: [
      ...matrixResults.flatMap(r => r.pageErrors),
      ...fxAndVp.pageErrors,
    ],
  };

  fs.writeFileSync(path.join(OUT, 'round11.json'), JSON.stringify(report, null, 2));
  console.log('ALL DONE! Total page errors:', report.pageErrors.length);
})();
