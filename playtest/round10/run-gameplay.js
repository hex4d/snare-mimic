const { chromium, devices } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const { butterBandpassSOS, sosfilt, db, peakDb } = require('./dsp.js');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;
const SR = 44100;
const SOS = butterBandpassSOS(4, 500, 8000, SR);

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

// Round 1-9 exact normal / skilled human profiles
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
  window.__r10 = { impacts: [], songPlays: [], hits: [], clicks: [], lastSongBuffer: null };
  const origAnim = Element.prototype.animate;
  Element.prototype.animate = function(keys, opts) {
    if (this.classList && this.classList.contains('impact')) {
      const ac = window.__snare?.audio?.ctx;
      const r = window.__snare?.run;
      const relMs = r && r.t && ac ? (ac.currentTime - r.lat - r.t.play) * 1000 : null;
      window.__r10.impacts.push({
        perfMs: performance.now(),
        ctxTime: ac ? ac.currentTime : null,
        relMs,
        cls: this.className,
        text: this.textContent || '',
        judge: this.dataset?.judge || '',
        keys,
        duration: typeof opts === 'number' ? opts : opts?.duration,
        performerPose: document.querySelector('.scene-performer')?.dataset?.pose || '',
      });
    }
    return origAnim.apply(this, arguments);
  };
  const origStart = AudioBufferSourceNode.prototype.start;
  const gainMap = new WeakMap();
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(dest) {
    if (this instanceof AudioBufferSourceNode && dest instanceof GainNode) {
      gainMap.set(this, dest);
    }
    return origConnect.apply(this, arguments);
  };
  AudioBufferSourceNode.prototype.start = function(when = 0, offset = 0, duration) {
    if (this.buffer && this.buffer.duration > 10) {
      window.__r10.lastSongBuffer = this.buffer;
      const gn = gainMap.get(this);
      window.__r10.songPlays.push({
        perfMs: performance.now(),
        when,
        offset,
        duration: duration ?? null,
        gain: gn ? gn.gain.value : null,
        inRun: !!window.__snare?.run,
        inRes: !!window.__snare?.res,
      });
    }
    return origStart.apply(this, arguments);
  };
})();
`;

async function installAudioHook(page) {
  await page.evaluate(() => {
    if (window.__r10Hooked) return;
    window.__r10Hooked = true;
    const a = window.__snare.audio;
    const origHit = a.hit.bind(a);
    const origClick = a.click.bind(a);
    const busIds = new WeakMap();
    let nextBusId = 1;
    const getBusId = (b) => {
      if (!b) return 0;
      if (!busIds.has(b)) busIds.set(b, nextBusId++);
      return busIds.get(b);
    };
    a.hit = function(t, vel = 0.72, dest = a.bus, accent = false) {
      const r = window.__snare.run;
      const res = window.__snare.res;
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
      } else if (res) {
        ctxTag = 'replay';
      }
      window.__r10.hits.push({
        perfMs: performance.now(),
        t,
        vel,
        accent: !!accent,
        ctxTag,
        relMs,
        busId: getBusId(dest),
      });
      return origHit(t, vel, dest, accent);
    };
    a.click = function(t, strong = false, dest = a.bus, gain = 0.32) {
      const r = window.__snare.run;
      const res = window.__snare.res;
      let ctxTag = 'other';
      if (r) ctxTag = dest === a.bus ? 'idle-pad' : (r.phase || 'run');
      else if (res) ctxTag = 'replay';
      else if (dest === a.bus) ctxTag = 'idle-pad';
      window.__r10.clicks.push({ perfMs: performance.now(), t, strong: !!strong, gain, ctxTag, busId: getBusId(dest) });
      return origClick(t, strong, dest, gain);
    };
  });
}

async function clearLogs(page) {
  await page.evaluate(() => {
    window.__r10.impacts.length = 0;
    window.__r10.songPlays.length = 0;
    window.__r10.hits.length = 0;
    window.__r10.clicks.length = 0;
  });
}

async function openTitleViaSkip(page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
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
    }, null, { timeout: 20000 });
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
      t: r.t, lat: r.lat, minMs: r.minMs, songFrom: r.songFrom ?? null,
      ph: {
        id: r.ph.id, level: r.ph.level, name: r.ph.name, bpm: r.ph.bpm, nBars: r.ph.nBars, durMs: r.ph.durMs,
        pass: r.ph.pass || 70, song: !!r.ph.song, startBar: r.ph.startBar ?? 0, leadInBars: r.ph.leadInBars ?? 0,
        msPerTick: r.ph.msPerTick, beatMs: r.ph.beatMs, gain: r.ph.gain || null,
        units: r.ph.units.map(u => ({
          i: u.i, bar: u.bar, beat: u.beat, pos: u.pos, type: u.type, tick: u.tick, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good, early: u.early, late: u.late,
          accent: u.accent, ghost: u.ghost, vel: u.vel,
        })),
        hits: r.ph.hits.map(h => ({ unit: h.unit, ms: h.ms, vel: h.vel, accent: h.accent, ghost: !!h.ghost, grace: h.grace })),
      },
    };
  });

  const plannedTaps = tapPlanFn(runData.ph);
  for (let i = 0; i < plannedTaps.length; i++) {
    if (!Number.isFinite(plannedTaps[i])) {
      throw new Error(`Invalid tap at index ${i}: ${plannedTaps[i]} in ${runData.ph.name}`);
    }
  }

  // Schedule high-precision PointerEvents directly inside page (like Round 9)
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

  const shotList = typeof opts.shots === 'function' ? opts.shots(runData.ph) : (opts.shots || []);
  for (const s of shotList.slice().sort((a, b) => a.ms - b.ms)) {
    const targetAudioTime = runData.t.play + runData.lat + (s.ms + (s.afterMs ?? 28)) / 1000;
    const waitMs = await page.evaluate((tgt) => Math.max(0, (tgt - window.__snare.audio.ctx.currentTime) * 1000), targetAudioTime);
    if (waitMs > 0) await page.waitForTimeout(waitMs);
    await page.screenshot({ path: path.join(OUT, s.file) });
  }

  await page.waitForFunction(() => document.getElementById('result').classList.contains('active'), null, { timeout: 45000 });
  await page.waitForTimeout(450);

  const result = await page.evaluate(() => {
    const rs = window.__snare.res;
    const logs = window.__r10;
    return {
      score: rs.jr.score,
      passed: rs.passed,
      counts: rs.jr.counts,
      heat: rs.heat,
      taps: rs.taps,
      results: rs.jr.results.map(r => ({
        i: r.u.i, pos: r.u.pos, type: r.u.type, ms: r.u.ms, vel: r.u.vel,
        accent: r.u.accent, ghost: !!r.u.ghost, status: r.status, delta: r.delta,
        graceNeed: r.graceNeed, graceHit: r.graceHit, graceOk: r.graceOk, tapIdx: r.tap,
      })),
      extras: rs.jr.extras,
      logs: {
        hits: logs.hits.slice(),
        clicks: logs.clicks.slice(),
        songPlays: logs.songPlays.slice(),
        impacts: logs.impacts.slice(),
      },
      ui: {
        resPill: document.getElementById('resPill')?.textContent.trim(),
        resScore: document.getElementById('resScore')?.textContent.trim(),
        totals: document.getElementById('totals')?.textContent.trim(),
      },
    };
  });

  return { runData, plannedTaps, result };
}

async function testReplay(page, who, durMs, shotFile) {
  await clearLogs(page);
  const btn = who === 'you' ? '#replayYou' : '#replayModel';
  await page.locator(btn).tap();
  await page.waitForFunction(() => !!window.__snare.res?.replay, null, { timeout: 5000 });
  const rpMeta = await page.evaluate(() => ({
    who: window.__snare.res.replay.who,
    t0: window.__snare.res.replay.t0,
    lat: window.__snare.res.replay.lat,
  }));
  await page.waitForTimeout(Math.min(3500, durMs * 0.4));
  const midUi = await page.evaluate(() => ({
    barLabel: document.getElementById('barLabel')?.textContent.trim(),
    youOn: document.getElementById('replayYou').classList.contains('on'),
    modelOn: document.getElementById('replayModel').classList.contains('on'),
  }));
  if (shotFile) await page.screenshot({ path: path.join(OUT, shotFile) });
  await page.waitForFunction(() => !window.__snare.res?.replay, null, { timeout: durMs + 6000 });
  const logs = await page.evaluate((t0) => ({
    hits: window.__r10.hits.map((h) => ({ ...h, relMs: (h.t - t0) * 1000 })),
    clicks: window.__r10.clicks.map((c) => ({ ...c, relMs: (c.t - t0) * 1000 })),
    songPlays: window.__r10.songPlays.map((s) => ({ ...s, offsetFromT0: s.when - t0 })),
  }), rpMeta.t0);
  return { rpMeta, midUi, ...logs };
}

function summarizeRun(label, out) {
  const { result, runData } = out;
  const ghosts = result.results.filter(r => r.ghost);
  const flams = result.results.filter(r => r.graceNeed > 0);
  const fills = runData.ph.song ? result.results.filter(r => (r.i >= 23 && r.i <= 31) || r.i >= 55) : [];
  return {
    label,
    stage: runData.ph.name,
    score: result.score,
    passed: result.passed,
    counts: result.counts,
    heat: Number(result.heat.toFixed(3)),
    ghostSummary: {
      total: ghosts.length,
      exact: ghosts.filter(r => r.status === 'exact').length,
      off: ghosts.filter(r => r.status === 'off').length,
      miss: ghosts.filter(r => r.status === 'miss').length,
    },
    flamSummary: flams.length ? {
      total: flams.length,
      exact: flams.filter(r => r.status === 'exact').length,
      off: flams.filter(r => r.status === 'off').length,
    } : null,
    fillSummary: fills.length ? {
      total: fills.length,
      exact: fills.filter(r => r.status === 'exact').length,
      off: fills.filter(r => r.status === 'off').length,
      miss: fills.filter(r => r.status === 'miss').length,
    } : null,
  };
}

async function measureAudioInPage(page, runsToMeasure) {
  const res = await page.evaluate(async (jobs) => {
    const { Snare } = await import('./js/audio.js');
    const sr = 44100;
    const renderSnare = async (durSec, fn) => {
      const ctx = new OfflineAudioContext(2, Math.ceil(sr * durSec), sr);
      const s = new Snare();
      s.ctx = ctx;
      s.build();
      fn(s, ctx);
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      const m = new Float32Array(L.length);
      for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) / 2;
      return m;
    };
    const toB64 = (f32) => {
      const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
      let str = '';
      for (let i = 0; i < u8.length; i += 0x8000) str += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return btoa(str);
    };

    const levels = [['ghost_0.30', 0.3, false], ['grace_0.34', 0.34, false], ['song_ghost_0.42', 0.42, false], ['normal_0.72', 0.72, false], ['accent_1.00', 1.0, true]];
    const lv = await renderSnare(levels.length * 3 + 1, (s) => {
      levels.forEach(([, v, a], k) => { for (let j = 0; j < 3; j++) s.hit(0.5 + k * 3 + j, v, s.bus, a); });
    });

    const out = { lv: toB64(lv), stems: {} };
    for (const j of jobs) {
      const dur = j.durMs / 1000 + 1.2;
      const pcm = await renderSnare(dur, (s) => {
        j.hits.forEach((h) => s.hit(0.5 + h.ms / 1000, h.vel, s.bus, !!h.accent));
      });
      out.stems[j.key] = toB64(pcm);
    }
    return out;
  }, runsToMeasure);

  const songMeta = await page.evaluate(async () => {
    const songPh = window.__snare.compiled.find((p) => p.song);
    const songBuf = window.__r10.lastSongBuffer;
    if (!songBuf) throw new Error('No in-game decoded song buffer captured');
    const sr = 44100;
    const dur = songPh.durMs / 1000 + 1.2;
    const version = songPh.versions.find((v) => Math.abs(v.dur - songBuf.duration) < 1.5);
    const start = songPh.bar0Sec + (version.chorusBar + songPh.startBar) * 4 * songPh.beatSec;
    const sctx = new OfflineAudioContext(2, Math.ceil(sr * dur), sr);
    const src = sctx.createBufferSource();
    src.buffer = songBuf;
    const g = sctx.createGain();
    g.gain.value = songPh.gain;
    src.connect(g).connect(sctx.destination);
    src.start(0.5, start);
    const sb = await sctx.startRendering();
    const L = sb.getChannelData(0), R = sb.getChannelData(1);
    const sm = new Float32Array(sb.length);
    for (let i = 0; i < sb.length; i++) sm[i] = (L[i] + R[i]) / 2;

    function cMul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
    function cAdd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
    function cSub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
    function cDiv(a, b) { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }
    function cSqrt(z) { const r = Math.hypot(z[0], z[1]); const a = Math.atan2(z[1], z[0]) / 2; const s = Math.sqrt(r); return [s * Math.cos(a), s * Math.sin(a)]; }
    function butterBP(N, f1, f2, fs) {
      const w1 = 2 * Math.tan(Math.PI * f1 / fs), w2 = 2 * Math.tan(Math.PI * f2 / fs);
      const bw = w2 - w1, w0 = Math.sqrt(w1 * w2);
      const poles = [];
      for (let k = 0; k < N; k++) {
        const th = (Math.PI * (2 * k + 1 + N)) / (2 * N);
        const p = [Math.cos(th), Math.sin(th)];
        const pbw = [p[0] * bw / 2, p[1] * bw / 2];
        const sq = cSqrt(cSub(cMul(pbw, pbw), [w0 * w0, 0]));
        poles.push(cAdd(pbw, sq), cSub(pbw, sq));
      }
      const dp = poles.map((s) => cDiv(cAdd([2, 0], s), cSub([2, 0], s)));
      const used = new Array(dp.length).fill(false), pairs = [];
      for (let i = 0; i < dp.length; i++) {
        if (used[i]) continue; used[i] = true; const p = dp[i];
        let j = -1, best = Infinity;
        for (let k = i + 1; k < dp.length; k++) {
          if (used[k]) continue;
          const d = Math.abs(p[1]) < 1e-10 ? (Math.abs(dp[k][1]) < 1e-10 ? 0 : Infinity) : Math.hypot(dp[k][0] - p[0], dp[k][1] + p[1]);
          if (d < best) { best = d; j = k; }
        }
        if (j >= 0) { used[j] = true; pairs.push([p, dp[j]]); } else pairs.push([p, null]);
      }
      const sos = pairs.map(([p1, p2]) => [1, 0, -1, 1, -(p1[0] + (p2 ? p2[0] : 0)), p2 ? (p1[0] * p2[0] - p1[1] * p2[1]) : 0]);
      const om = 2 * Math.PI * Math.sqrt(f1 * f2) / fs;
      const z1 = [Math.cos(-om), Math.sin(-om)], z2 = cMul(z1, z1);
      let mag = 1;
      for (const [b0, b1, b2, a0, a1, a2] of sos) {
        const num = cAdd([b0, 0], cAdd([b1 * z1[0], b1 * z1[1]], [b2 * z2[0], b2 * z2[1]]));
        const den = cAdd([a0, 0], cAdd([a1 * z1[0], a1 * z1[1]], [a2 * z2[0], a2 * z2[1]]));
        const h = cDiv(num, den); mag *= Math.hypot(h[0], h[1]);
      }
      const gs = Math.pow(1 / mag, 1 / sos.length);
      sos.forEach((s) => { s[0] *= gs; s[1] *= gs; s[2] *= gs; });
      return sos;
    }
    const sos = butterBP(4, 500, 8000, sr);
    const y = new Float64Array(sm.length);
    for (let i = 0; i < sm.length; i++) y[i] = sm[i];
    for (const [b0, b1, b2, , a1, a2] of sos) {
      let z1 = 0, z2 = 0;
      for (let i = 0; i < y.length; i++) {
        const xi = y[i]; const yi = b0 * xi + z1;
        z1 = b1 * xi - a1 * yi + z2; z2 = b2 * xi - a2 * yi; y[i] = yi;
      }
    }
    const dbWin = (tSec) => {
      const a = Math.floor(tSec * sr), b = Math.floor((tSec + 0.06) * sr);
      let sum = 0;
      for (let i = a; i < b; i++) sum += y[i] * y[i];
      return 10 * Math.log10(sum / (b - a) + 1e-12);
    };
    return songPh.units.map((u) => ({
      i: u.i, pos: u.pos, ms: u.ms, vel: u.vel, accent: !!u.accent, ghost: !!u.ghost,
      songPhoneDb: dbWin(0.5 + u.ms / 1000),
    }));
  });

  const decodeF32 = (b64) => {
    const b = Buffer.from(b64, 'base64');
    return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  };
  const lv = decodeF32(res.lv);
  const lvf = sosfilt(SOS, lv);
  const lvNames = ['ghost 0.30', 'grace 0.34', 'song-ghost 0.42', 'normal 0.72', 'accent 1.00'];
  const levelStats = lvNames.map((name, k) => {
    let pkFloat = 0, pkClipped = 0, rms = 0, phone = 0;
    for (let j = 0; j < 3; j++) {
      const t = 0.5 + k * 3 + j;
      const pRaw = peakDb(lv, Math.floor(t * SR), Math.floor((t + 0.1) * SR));
      pkFloat += pRaw / 3;
      pkClipped += Math.min(0, pRaw) / 3;
      rms += db(lv, Math.floor(t * SR), Math.floor((t + 0.06) * SR)) / 3;
      phone += db(lvf, Math.floor(t * SR), Math.floor((t + 0.06) * SR)) / 3;
    }
    return { name, pkFloat: +pkFloat.toFixed(2), pkClipped: +pkClipped.toFixed(2), rms: +rms.toFixed(2), phone: +phone.toFixed(2) };
  });
  const accPhone = levelStats[levelStats.length - 1].phone;
  levelStats.forEach((r) => { r.vsAccent = +(r.phone - accPhone).toFixed(2); });

  const stemStats = {};
  for (const job of runsToMeasure) {
    const pcm = decodeF32(res.stems[job.key]);
    const f = sosfilt(SOS, pcm);
    const perHit = job.hits.map((h, idx) => {
      const t = 0.5 + h.ms / 1000;
      const phDb = db(f, Math.floor(t * SR), Math.floor((t + 0.06) * SR));
      const rawDb = db(pcm, Math.floor(t * SR), Math.floor((t + 0.06) * SR));
      const pk = peakDb(pcm, Math.floor(t * SR), Math.floor((t + 0.1) * SR));
      return {
        idx: idx + 1,
        pos: h.pos || null,
        kind: h.kind,
        vel: h.vel,
        accent: !!h.accent,
        ghost: !!h.ghost,
        grace: !!h.grace,
        ms: +h.ms.toFixed(1),
        phoneDb: +phDb.toFixed(2),
        rawDb: +rawDb.toFixed(2),
        peakDb: +pk.toFixed(2),
        songPhoneDb: h.songPhoneDb != null ? +h.songPhoneDb.toFixed(2) : null,
        marginDb: h.songPhoneDb != null ? +(phDb - h.songPhoneDb).toFixed(2) : null,
      };
    });
    stemStats[job.key] = perHit;
  }

  return { levelStats, songMeta, stemStats };
}

(async () => {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const iphone = devices['iPhone 13'];
  const context = await browser.newContext({
    ...iphone,
    viewport: { width: 390, height: 664 },
  });
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await openTitleViaSkip(page);

  const report = {
    url: URL,
    viewport: '390x664 (iPhone 13 touch)',
    songRuns: [],
    songSpecialRuns: {},
    replays: {},
    stageRuns: {},
    viewports: [],
    pageErrors,
  };

  // --- A. SONG MODE ---
  await selectStageOnTitle(page, { song: true });
  await page.screenshot({ path: path.join(OUT, 'song-title-390x664.png') });

  // A1. Normal x 4
  for (let k = 0; k < 4; k++) {
    const seed = 10001 + k;
    console.log('Running Song normal', k + 1);
    const out = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, 'normal', seed), { fromResultRetry: k > 0 });
    report.songRuns.push({ profile: 'normal', seed, summary: summarizeRun(`normal#${k + 1}`, out), result: out.result });
  }

  // A2. Skilled x 3
  for (let k = 0; k < 3; k++) {
    const seed = 10101 + k;
    console.log('Running Song skilled', k + 1);
    const out = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, 'skilled', seed), { fromResultRetry: true });
    report.songRuns.push({ profile: 'skilled', seed, summary: summarizeRun(`skilled#${k + 1}`, out), result: out.result });
    if (k === 0) {
      await page.screenshot({ path: path.join(OUT, 'song-result-skilled1.png') });
      const rpYou = await testReplay(page, 'you', out.runData.ph.durMs, 'song-replay-you.png');
      const rpModel = await testReplay(page, 'model', out.runData.ph.durMs, 'song-replay-model.png');
      report.replays.songSkilled1 = { you: rpYou, model: rpModel };
    }
  }

  // A3. Early 4th-beat accent WITHOUT hitting preceding ghost (tests GHOST_PICK 58ms boundary on the 14 non-fill pairs)
  console.log('Running Song earlyAccentNoGhost');
  const earlyOffsets = [-40, -45, -50, -55, -57, -58, -59, -60, -62, -65, -68, -70, -52, -48];
  const isNonFillPairGhost = (ph, i) => {
    const u = ph.units[i], next = ph.units[i + 1];
    return u.bar !== 8 && u.bar !== 16 && u.ghost && next && next.accent && Math.abs((next.ms - u.ms) - 94.94) < 2 && next.beat === 3;
  };
  const isNonFillPairAccent = (ph, i) => {
    const u = ph.units[i], prev = ph.units[i - 1];
    return u.bar !== 8 && u.bar !== 16 && u.accent && prev && prev.ghost && Math.abs((u.ms - prev.ms) - 94.94) < 2 && u.beat === 3;
  };
  const earlyNoGhostOut = await runStageWithTaps(page, (ph) => {
    const taps = [];
    let ei = 0;
    for (let i = 0; i < ph.units.length; i++) {
      const u = ph.units[i];
      if (isNonFillPairGhost(ph, i)) continue;
      if (isNonFillPairAccent(ph, i)) {
        taps.push(u.ms + earlyOffsets[ei++]);
      } else {
        if (u.graces && u.graces.length) u.graces.forEach((g) => taps.push(g.ms));
        taps.push(u.ms);
      }
    }
    return taps;
  }, {
    fromResultRetry: true,
    shots: (ph) => {
      // bar 3 beat 4 (u.bar=3 -> ei=2 -> -50ms), bar 7 beat 4 (u.bar=7 -> ei=6 -> -59ms), bar 11 beat 4 (u.bar=11 -> ei=9 -> -65ms)
      const b4a4 = ph.units.find((u) => u.bar === 3 && u.beat === 3);
      const b8a4 = ph.units.find((u) => u.bar === 7 && u.beat === 3);
      const b12a4 = ph.units.find((u) => u.bar === 11 && u.beat === 3);
      return [
        { ms: b4a4.ms - 50, file: 'fx-early-accent-50ms.png' },
        { ms: b8a4.ms - 59, file: 'fx-early-accent-59ms.png' },
        { ms: b12a4.ms - 65, file: 'fx-early-accent-65ms.png' },
      ];
    },
  });
  report.songSpecialRuns.earlyAccentNoGhost = {
    offsets: earlyOffsets,
    summary: summarizeRun('earlyAccentNoGhost', earlyNoGhostOut),
    result: earlyNoGhostOut.result,
    phUnits: earlyNoGhostOut.runData.ph.units,
  };

  // A4. Early 4th-beat accent WITH hitting preceding ghost accurately
  console.log('Running Song earlyAccentWithGhost');
  const earlyWithGhostOut = await runStageWithTaps(page, (ph) => {
    const taps = [];
    let ei = 0;
    for (let i = 0; i < ph.units.length; i++) {
      const u = ph.units[i];
      if (isNonFillPairAccent(ph, i)) {
        taps.push(u.ms + earlyOffsets[ei++]);
      } else {
        if (u.graces && u.graces.length) u.graces.forEach((g) => taps.push(g.ms));
        taps.push(u.ms);
      }
    }
    return taps;
  }, { fromResultRetry: true });
  report.songSpecialRuns.earlyAccentWithGhost = {
    offsets: earlyOffsets,
    summary: summarizeRun('earlyAccentWithGhost', earlyWithGhostOut),
    result: earlyWithGhostOut.result,
  };

  // A5. Target ghosts within +-35 ms + capture FX screenshots for Ghost / Normal / Accent
  console.log('Running Song targetGhosts');
  const ghostOffsets = [-35, -25, -15, -5, 0, 5, 15, 25, 35, -30, -20, -10, 10, 20, 30, -35, -15, 0, 15, 35];
  const targetGhostsOut = await runStageWithTaps(page, (ph) => {
    const taps = [];
    let gi = 0;
    for (const u of ph.units) {
      if (u.ghost) {
        taps.push(u.ms + ghostOffsets[gi++]);
      } else {
        if (u.graces && u.graces.length) u.graces.forEach((g) => taps.push(g.ms));
        taps.push(u.ms);
      }
    }
    return taps;
  }, {
    fromResultRetry: true,
    shots: (ph) => {
      const gUnit = ph.units.find((u) => u.bar === 1 && u.ghost);
      const aUnit = ph.units.find((u) => u.bar === 1 && u.beat === 3);
      const nUnit = ph.units.find((u) => u.bar === 7 && !u.accent && !u.ghost);
      return [
        { ms: gUnit.ms + ghostOffsets[0], file: 'fx-song-ghost.png' },
        { ms: aUnit.ms, file: 'fx-song-accent.png' },
        { ms: nUnit.ms, file: 'fx-song-normal.png' },
      ];
    },
  });
  report.songSpecialRuns.targetGhosts = {
    offsets: ghostOffsets,
    summary: summarizeRun('targetGhosts', targetGhostsOut),
    result: targetGhostsOut.result,
  };

  // --- B. GHOST FUNK & GHOST RIOT ---
  await page.locator('#homeBtn2').tap();
  await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));

  for (const stageName of ['GHOST FUNK', 'GHOST RIOT']) {
    console.log('Running stage', stageName);
    await selectStageOnTitle(page, { name: stageName });
    const stageRuns = [];
    for (let k = 0; k < 2; k++) {
      const seed = (stageName === 'GHOST FUNK' ? 10201 : 10301) + k;
      const out = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, 'normal', seed), { fromResultRetry: k > 0 });
      stageRuns.push({ profile: 'normal', seed, summary: summarizeRun(`${stageName}-normal#${k + 1}`, out), result: out.result });
    }
    const skSeed = stageName === 'GHOST FUNK' ? 10211 : 10311;
    const skOut = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, 'skilled', skSeed), {
      fromResultRetry: true,
      shots: (ph) => {
        const g1 = ph.units.find((u) => u.ghost);
        return [{ ms: g1.ms, file: `fx-${stageName.toLowerCase().replace(/\s+/g, '-')}-ghost.png` }];
      },
    });
    const skFile = stageName.toLowerCase().replace(/\s+/g, '-');
    await page.screenshot({ path: path.join(OUT, `${skFile}-result.png`) });
    const rpYou = await testReplay(page, 'you', skOut.runData.ph.durMs);
    const rpModel = await testReplay(page, 'model', skOut.runData.ph.durMs);
    stageRuns.push({ profile: 'skilled', seed: skSeed, summary: summarizeRun(`${stageName}-skilled`, skOut), result: skOut.result });

    const testOffsets = stageName === 'GHOST FUNK' ? [-60, -80, -90, -95, -100, -50] : [-45, -55, -62, -65, -70, -40];
    const boundaryOut = await runStageWithTaps(page, (ph) => {
      const taps = [];
      let oi = 0;
      for (let i = 0; i < ph.units.length; i++) {
        const u = ph.units[i];
        const next = ph.units[i + 1];
        const prev = ph.units[i - 1];
        const isGap16 = (x, y) => x && y && Math.abs((y.ms - x.ms) - (60000 / ph.bpm / 4)) < 5;
        if (u.ghost && next && next.accent && isGap16(u, next)) continue;
        if (u.accent && prev && prev.ghost && isGap16(prev, u) && oi < testOffsets.length) {
          taps.push(u.ms + testOffsets[oi++]);
        } else {
          if (u.graces && u.graces.length) u.graces.forEach((g) => taps.push(g.ms));
          taps.push(u.ms);
        }
      }
      return taps;
    }, { fromResultRetry: true });

    report.stageRuns[stageName] = {
      runs: stageRuns,
      replays: { you: rpYou, model: rpModel },
      earlyBoundary: { offsets: testOffsets, summary: summarizeRun(`${stageName}-boundary`, boundaryOut), result: boundaryOut.result, phUnits: boundaryOut.runData.ph.units },
      phUnits: skOut.runData.ph.units,
    };
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }

  // --- C. AUDIO MEASUREMENT (in-game Snare & in-game decoded Song buffer) ---
  console.log('Measuring audio levels and overlaps...');
  const songPh = await page.evaluate(() => window.__snare.compiled.find((p) => p.song));
  const songModelHits = [];
  songPh.units.forEach((u) => {
    u.graces.forEach((g) => songModelHits.push({ pos: u.pos + '(grace)', kind: 'grace', vel: 0.34, accent: false, ghost: false, grace: true, ms: g.ms }));
    songModelHits.push({ pos: u.pos, kind: u.accent ? 'A' : (u.ghost ? 'g' : 'n'), vel: u.vel, accent: !!u.accent, ghost: !!u.ghost, grace: false, ms: u.ms });
  });
  songModelHits.sort((a, b) => a.ms - b.ms);

  const normal1 = report.songRuns.find((r) => r.profile === 'normal');
  const skilled1 = report.songRuns.find((r) => r.profile === 'skilled');
  const gfUnits = report.stageRuns['GHOST FUNK'].phUnits;
  const gfSkilled = report.stageRuns['GHOST FUNK'].runs.find((r) => r.profile === 'skilled');
  const grUnits = report.stageRuns['GHOST RIOT'].phUnits;
  const grSkilled = report.stageRuns['GHOST RIOT'].runs.find((r) => r.profile === 'skilled');

  const audioJobs = [
    { key: 'song_model', durMs: songPh.durMs, hits: songModelHits },
    { key: 'song_skilled1_you', durMs: songPh.durMs, hits: skilled1.result.taps.map((t, i) => ({ pos: `tap#${i+1}`, kind: t.accent ? 'A' : (t.vel <= 0.45 ? 'g' : 'n'), vel: t.vel, accent: t.accent, ghost: t.vel <= 0.45, ms: t.ms })) },
    { key: 'song_normal1_you', durMs: songPh.durMs, hits: normal1.result.taps.map((t, i) => ({ pos: `tap#${i+1}`, kind: t.accent ? 'A' : (t.vel <= 0.45 ? 'g' : 'n'), vel: t.vel, accent: t.accent, ghost: t.vel <= 0.45, ms: t.ms })) },
    { key: 'song_earlyNoGhost_you', durMs: songPh.durMs, hits: earlyNoGhostOut.result.taps.map((t, i) => ({ pos: `tap#${i+1}`, kind: t.accent ? 'A' : (t.vel <= 0.45 ? 'g' : 'n'), vel: t.vel, accent: t.accent, ghost: t.vel <= 0.45, ms: t.ms })) },
    { key: 'song_replay_you', durMs: songPh.durMs, hits: report.replays.songSkilled1.you.hits.map((h, i) => ({ pos: `rp#${i+1}`, kind: h.accent ? 'A' : (h.vel <= 0.45 ? 'g' : 'n'), vel: h.vel, accent: h.accent, ms: h.relMs })) },
    { key: 'song_replay_model', durMs: songPh.durMs, hits: report.replays.songSkilled1.model.hits.map((h, i) => ({ pos: `rpm#${i+1}`, kind: h.accent ? 'A' : (h.vel <= 0.45 ? 'g' : 'n'), vel: h.vel, accent: h.accent, ms: h.relMs })) },
    { key: 'gf_model', durMs: 9600, hits: gfUnits.map((u) => ({ pos: u.pos, kind: u.accent ? 'A' : (u.ghost ? 'g' : 'n'), vel: u.vel, accent: u.accent, ghost: u.ghost, ms: u.ms })) },
    { key: 'gf_skilled_you', durMs: 9600, hits: gfSkilled.result.taps.map((t, i) => ({ pos: `gf#${i+1}`, kind: t.accent ? 'A' : (t.vel <= 0.35 ? 'g' : 'n'), vel: t.vel, accent: t.accent, ms: t.ms })) },
    { key: 'gr_model', durMs: 13333, hits: grUnits.flatMap((u) => [...u.graces.map((g) => ({ pos: u.pos + '(g)', kind: 'grace', vel: 0.34, accent: false, grace: true, ms: g.ms })), { pos: u.pos, kind: u.accent ? 'A' : (u.ghost ? 'g' : 'n'), vel: u.vel, accent: u.accent, ghost: u.ghost, ms: u.ms }]) },
    { key: 'gr_skilled_you', durMs: 13333, hits: grSkilled.result.taps.map((t, i) => ({ pos: `gr#${i+1}`, kind: t.accent ? 'A' : (t.vel <= 0.35 ? 'g' : 'n'), vel: t.vel, accent: t.accent, ms: t.ms })) },
  ];

  const audioAnalysis = await measureAudioInPage(page, audioJobs);
  const songUnitMap = new Map(audioAnalysis.songMeta.map((m) => [m.pos, m.songPhoneDb]));
  audioAnalysis.stemStats.song_model.forEach((h) => {
    if (songUnitMap.has(h.pos)) {
      h.songPhoneDb = +songUnitMap.get(h.pos).toFixed(2);
      h.marginDb = +(h.phoneDb - h.songPhoneDb).toFixed(2);
    }
  });
  report.audioAnalysis = audioAnalysis;

  // --- D. VIEWPORT CHECKS (390x664, 390x844, 320x568, 320x480) ---
  console.log('Checking viewports...');
  for (const vp of [
    { name: 'iphone13_664', width: 390, height: 664 },
    { name: 'iphone13_844', width: 390, height: 844 },
    { name: 'w320_568', width: 320, height: 568 },
    { name: 'w320_480', width: 320, height: 480 },
  ]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150);
    await selectStageOnTitle(page, { song: true });
    const titleMetrics = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      scrollH: document.documentElement.scrollHeight,
      innerH: window.innerHeight,
      startRect: document.getElementById('startBtn').getBoundingClientRect().toJSON(),
    }));
    await page.screenshot({ path: path.join(OUT, `vp-${vp.name}-song-title.png`) });

    if (vp.name === 'w320_568' || vp.name === 'w320_480') {
      await selectStageOnTitle(page, { name: 'GHOST FUNK' });
      const gfVpOut = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, 'skilled', 10999), {
        shots: (ph) => [{ ms: ph.units.find((u) => u.ghost).ms, file: `vp-${vp.name}-gf-play.png` }],
      });
      const resMetrics = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        scrollH: document.documentElement.scrollHeight,
        innerH: window.innerHeight,
      }));
      await page.screenshot({ path: path.join(OUT, `vp-${vp.name}-gf-result.png`) });
      report.viewports.push({ name: vp.name, titleMetrics, resMetrics, gfScore: gfVpOut.result.score });
      await page.locator('#homeBtn2').tap();
      await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    } else {
      report.viewports.push({ name: vp.name, titleMetrics });
    }
  }

  await page.setViewportSize({ width: 320, height: 568 });
  await selectStageOnTitle(page, { song: true });
  const song320Out = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, 'skilled', 10888), {
    shots: (ph) => [{ ms: ph.units.find((u) => u.bar === 1 && u.beat === 3).ms, file: 'vp-w320_568-song-play.png' }],
  });
  const song320Metrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    scrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight,
  }));
  await page.screenshot({ path: path.join(OUT, 'vp-w320_568-song-result.png') });
  report.viewports.push({ name: 'w320_568_song', resMetrics: song320Metrics, songScore: song320Out.result.score });

  fs.writeFileSync(path.join(OUT, 'round10.json'), JSON.stringify(report, null, 2));
  console.log('DONE! errors:', report.pageErrors.length);
  await browser.close();
})();
