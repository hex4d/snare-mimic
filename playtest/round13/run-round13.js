const { chromium, devices } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BASE_URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;
const FFMPEG = '/home/sho/.local/share/mise/installs/ffmpeg/9.0.2/bin/ffmpeg';
const CHAPTERS = ['super', 'club', 'gyudon', 'cafe'];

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

// 11・12周目と同一の人間プロファイル生成ロジック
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
  window.__r13 = { impacts: [], rimAnims: [], audienceAnims: [], feelSounds: [], songPlays: [], oscStarts: [], bufStarts: [], hits: [] };
  const origAnim = Element.prototype.animate;
  Element.prototype.animate = function(keys, opts) {
    const ac = window.__snare?.audio?.ctx;
    const r = window.__snare?.run;
    const relMs = r && r.t && ac ? (ac.currentTime - r.lat - r.t.play) * 1000 : null;
    if (this.classList && this.classList.contains('impact')) {
      window.__r13.impacts.push({
        perfMs: performance.now(), relMs, cls: this.className,
        text: this.textContent || '', judge: this.dataset?.judge || '',
      });
    } else if (this.classList && this.classList.contains('rim-response')) {
      window.__r13.rimAnims.push({
        perfMs: performance.now(), relMs, mark: this.dataset?.mark || '',
        keys, duration: typeof opts === 'number' ? opts : opts?.duration,
      });
    } else if (this.classList && this.classList.contains('audience')) {
      window.__r13.audienceAnims.push({
        perfMs: performance.now(), relMs, keys,
        duration: typeof opts === 'number' ? opts : opts?.duration,
        easing: typeof opts === 'object' ? opts?.easing : null,
      });
    }
    return origAnim.apply(this, arguments);
  };
  const gainMap = new WeakMap();
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(dest) {
    if ((this instanceof AudioBufferSourceNode || this instanceof OscillatorNode) && dest instanceof GainNode) {
      gainMap.set(this, dest);
    }
    return origConnect.apply(this, arguments);
  };
  const origBufStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function(when = 0, offset = 0, duration) {
    if (this.buffer) {
      const gn = gainMap.get(this);
      const ac = window.__snare?.audio?.ctx;
      const r = window.__snare?.run;
      const relMs = r && r.t && ac ? (ac.currentTime - r.lat - r.t.play) * 1000 : null;
      if (this.buffer.duration > 0.05 && this.buffer.duration < 0.1) {
        window.__r13.feelSounds.push({
          relMs, bufDur: +this.buffer.duration.toFixed(4), gain: gn ? gn.gain.value : null,
        });
      } else if (this.buffer.duration > 10) {
        window.__r13.songPlays.push({ when, offset, duration: duration ?? null, gain: gn ? gn.gain.value : null });
      }
      window.__r13.bufStarts.push({ when, dur: this.buffer.duration, loop: this.loop });
    }
    return origBufStart.apply(this, arguments);
  };
  const origOscStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function(when = 0) {
    window.__r13.oscStarts.push({ when, type: this.type, freq: this.frequency.value });
    return origOscStart.apply(this, arguments);
  };
})();
`;

async function saveWebp(page, webpName) {
  const pngPath = path.join(OUT, webpName.replace(/\.webp$/, '.png'));
  const webpPath = path.join(OUT, webpName);
  await page.screenshot({ path: pngPath });
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', pngPath, '-quality', '88', webpPath]);
  fs.unlinkSync(pngPath);
}

async function installAudioHook(page) {
  await page.evaluate(() => {
    if (window.__r13Hooked) return;
    window.__r13Hooked = true;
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
      window.__r13.hits.push({ t, vel, accent: !!accent, ctxTag, relMs });
      return origHit(t, vel, dest, accent);
    };
  });
}

async function clearLogs(page) {
  await page.evaluate(() => {
    window.__r13.impacts.length = 0;
    window.__r13.rimAnims.length = 0;
    window.__r13.audienceAnims.length = 0;
    window.__r13.feelSounds.length = 0;
    window.__r13.songPlays.length = 0;
    window.__r13.oscStarts.length = 0;
    window.__r13.bufStarts.length = 0;
    window.__r13.hits.length = 0;
  });
}

async function openTitleFresh(page, url = BASE_URL) {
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

async function readTitleState(page) {
  return page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
    };
    const groups = [...document.querySelectorAll('#levels .level-group')].map((g) => ({
      label: g.querySelector('.group-label')?.textContent || '',
      tabs: [...g.querySelectorAll('.level-tab')].map((t) => ({
        level: t.dataset.level,
        title: t.querySelector('b')?.textContent || '',
        sub: t.querySelector('small')?.textContent || '',
        locked: t.classList.contains('locked'),
        disabled: t.disabled,
        sel: t.classList.contains('sel'),
        done: t.classList.contains('done'),
      })),
    }));
    const entryPhrases = [...document.querySelectorAll('#tagline .entry-phrase')].map((el) => ({
      text: el.textContent,
      lineCount: el.getClientRects().length,
      rect: rect(el),
    }));
    const logoEl = document.querySelector('#title .logo');
    const pillsEl = document.getElementById('pills');
    const snareArtEl = document.querySelector('.snare-art');
    const taglineEl = document.getElementById('tagline');
    const logoRect = rect(logoEl);
    const pillsRect = rect(pillsEl);
    const artRect = rect(snareArtEl);
    const overlap = (a, b) => !!(a && b && a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y);
    return {
      venue: document.getElementById('app').dataset.venue,
      sceneChapter: document.getElementById('app').classList.contains('scene-chapter'),
      groups,
      band1: document.getElementById('band1').textContent,
      band2: [...document.querySelectorAll('#band2 .tag')].map((x) => x.textContent),
      band3: document.getElementById('band3').textContent,
      taglineText: taglineEl?.textContent || '',
      entryPhrases,
      logoRect,
      pillsRect,
      artRect,
      taglineRect: rect(taglineEl),
      logoOverlapsArt: overlap(logoRect, artRect),
      logoOverlapsPills: overlap(logoRect, pillsRect),
      innerW: window.innerWidth,
      scrollW: document.documentElement.scrollWidth,
      innerH: window.innerHeight,
      scrollH: document.documentElement.scrollHeight,
    };
  });
}

async function selectStageOnTitle(page, matcher) {
  const idx = await page.evaluate((m) => {
    return window.__snare.compiled.findIndex((p) => {
      if (m.song) return !!p.song;
      if (m.id) return p.id === m.id;
      return p.name === m.name;
    });
  }, matcher);
  if (idx < 0) throw new Error('Stage not found: ' + JSON.stringify(matcher));
  const meta = await page.evaluate((i) => {
    const p = window.__snare.compiled[i];
    const list = window.__snare.compiled.filter((x) => x.level === p.level);
    return { level: p.level, pos: list.indexOf(p) };
  }, idx);
  await page.locator(`.level-tab[data-level="${meta.level}"]`).tap();
  if (meta.level !== 'song') {
    await page.locator('#pills .pill-btn').nth(meta.pos).tap();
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
  } else if (opts.fromResultNext) {
    await page.locator('#nextBtn').tap();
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
        pass: r.ph.pass || 70, song: !!r.ph.song, scene: !!r.ph.scene, bgm: r.ph.bgm || null, beatMs: r.ph.beatMs,
        tags: r.ph.tags,
        units: r.ph.units.map((u) => ({
          i: u.i, bar: u.bar, beat: u.beat, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good, early: u.early, late: u.late,
          accent: u.accent, ghost: u.ghost, vel: u.vel,
        })),
      },
    };
  });

  const bgmSchedule = await page.evaluate(() => {
    const r = window.__snare.run;
    const oscs = window.__r13.oscStarts.map((o) => o.when);
    const minOsc = oscs.length ? Math.min(...oscs) : null;
    const maxOsc = oscs.length ? Math.max(...oscs) : null;
    return {
      hasBgmObj: !!r.bgm,
      oscCount: oscs.length,
      coversListenAndPlay: minOsc != null && maxOsc != null && minOsc <= r.t.ci1 + 0.5 && maxOsc >= r.t.play + r.ph.durMs / 1000 - 1.5,
    };
  });

  if (opts.listenShot) {
    const ls = opts.listenShot;
    const targetAudioTime = runData.t.listen + runData.lat + (ls.ms ?? 350) / 1000;
    const waitMs = await page.evaluate((tgt) => Math.max(0, (tgt - window.__snare.audio.ctx.currentTime) * 1000), targetAudioTime);
    if (waitMs > 0) await page.waitForTimeout(waitMs);
    await saveWebp(page, ls.file);
  }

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
          return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), bottom: +r.bottom.toFixed(1) };
        };
        const rows = [...document.querySelectorAll('.audience .scene-guests > *')];
        return {
          innerW: window.innerWidth, innerH: window.innerHeight,
          scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
          pad: rect('#pad'), lane: rect('#lane'), sceneStrip: rect('.scene-strip'),
          performer: rect('.scene-performer'), audience: rect('.audience'),
          stripBgImage: document.querySelector('.scene-strip') ? getComputedStyle(document.querySelector('.scene-strip')).backgroundImage : null,
          crowdPoses: rows.map((r) => ({ row: r.dataset.row || '', pose: r.dataset.pose || '' })),
        };
      });
    }
    await saveWebp(page, s.file);
  }

  await page.waitForFunction(() => document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(400);

  const result = await page.evaluate(() => {
    const rs = window.__snare.res;
    const logs = window.__r13;
    const pill = document.getElementById('resPill');
    const pillCs = getComputedStyle(pill);
    const resEl = document.getElementById('result');
    const rows = [...document.querySelectorAll('.audience .scene-guests > *')];
    const unitReturnHits = rs.jr.results.map((r) => {
      const matchedTap = r.tapIdx >= 0 ? rs.taps[r.tapIdx] : null;
      const playHit = matchedTap ? logs.hits.find((h) => h.ctxTag === 'play' && Math.abs(h.relMs - matchedTap.ms) < 25) : null;
      return {
        pos: r.u.pos,
        wantKind: r.u.accent ? 'A' : r.u.ghost ? 'g' : 'n',
        wantVel: r.u.vel,
        judge: r.judge,
        gotVel: playHit ? +playHit.vel.toFixed(3) : null,
        gotAccent: playHit ? playHit.accent : null,
      };
    });
    return {
      score: rs.jr.score,
      passed: rs.passed,
      firstClear: rs.firstClear,
      counts: rs.jr.counts,
      heat: +rs.heat.toFixed(3),
      outcome: resEl.dataset.outcome || '',
      resPillText: pill.textContent,
      resPillClass: pill.className,
      resPillAnim: pillCs.animationName,
      resPillBorder: `${pillCs.borderTopWidth} ${pillCs.borderTopStyle}`,
      resStory: document.getElementById('resStory').textContent,
      resStoryHidden: document.getElementById('resStory').hidden,
      resNextNote: document.getElementById('resNextNote').textContent,
      resNextNoteHidden: document.getElementById('resNextNote').hidden,
      nextBtnText: document.getElementById('nextBtn').textContent,
      nextBtnDisabled: document.getElementById('nextBtn').disabled,
      feelSoundsCount: logs.feelSounds.length,
      feelGains: logs.feelSounds.map((f) => +f.gain.toFixed(5)),
      rimCount: logs.rimAnims.length,
      rimMarks: logs.rimAnims.reduce((acc, a) => { acc[a.mark] = (acc[a.mark] || 0) + 1; return acc; }, {}),
      crowdPosesResult: rows.map((r) => ({ row: r.dataset.row || '', pose: r.dataset.pose || '' })),
      unitReturnHits,
      playHitsCount: logs.hits.filter((h) => h.ctxTag === 'play').length,
      bgmSchedule: null,
    };
  });
  result.bgmSchedule = bgmSchedule;
  return { runData, result, shots: shotList };
}

// Step 1: Fresh progression from blank state (iPhone 13: 390x664) including 1st & 2nd 4/4 clear + title tags check
async function runFreshProgression() {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  await openTitleFresh(page, BASE_URL);
  await selectStageOnTitle(page, { id: 'sc-super-1' });
  const initialSuperTitle = await readTitleState(page);
  await saveWebp(page, 'title-390x664-super-locked.webp');

  const sceneTagsObserved = {};
  const progression = [];
  const perfectPlan = (ph) => {
    const t = [];
    ph.units.forEach((u) => { u.graces.forEach((g) => t.push(g.ms)); t.push(u.ms); });
    return t;
  };

  for (let chIdx = 0; chIdx < CHAPTERS.length; chIdx++) {
    const ch = CHAPTERS[chIdx];
    const chStages = await page.evaluate((c) => window.__snare.compiled.filter((p) => p.level === c).map((p) => ({ id: p.id, name: p.name })), ch);

    if (chIdx > 0) {
      await page.locator('#homeBtn2').tap();
      await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
      await selectStageOnTitle(page, { id: chStages[0].id });
      const tState = await readTitleState(page);
      progression.push({ event: `title_after_unlock_${ch}`, titleState: tState });
      await saveWebp(page, `title-390x664-${ch}-unlocked.webp`);
    }

    for (let k = 0; k < chStages.length; k++) {
      const st = chStages[k];
      if (k > 0) {
        await page.locator('#homeBtn2').tap();
        await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
        await selectStageOnTitle(page, { id: st.id });
      }
      const ts = await readTitleState(page);
      sceneTagsObserved[st.id] = { band1: ts.band1, band2: ts.band2, band3: ts.band3 };

      const passRes = await runStageWithTaps(page, perfectPlan);
      progression.push({ event: `pass_${st.id}`, result: passRes.result });

      if (st.id === 'sc-cafe-4') {
        await saveWebp(page, 'result-390x664-cafe-4-first-clear.webp');
        // 2nd clear via Retry
        const repeatRes = await runStageWithTaps(page, perfectPlan, { fromResultRetry: true });
        await saveWebp(page, 'result-390x664-cafe-4-repeat-clear.webp');
        progression.push({ event: 'repeat_pass_sc-cafe-4_retry', result: repeatRes.result });

        // Also check title state after 4/4 clear
        await page.locator('#homeBtn2').tap();
        await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
        await selectStageOnTitle(page, { id: 'sc-cafe-1' });
        const afterAllTitle = await readTitleState(page);
        progression.push({ event: 'title_after_all_4_clear', titleState: afterAllTitle });
      }
    }
  }

  await browser.close();
  return { initialSuperTitle, sceneTagsObserved, progression, pageErrors };
}

// Step 2: Play fixed stages (club-2, cafe-1..4) + rest of club (1,3,4) + 1 each from super/gyudon with normal & skilled
async function runHumanPlays() {
  const targets = ['sc-super-4', 'sc-club-1', 'sc-club-2', 'sc-club-3', 'sc-club-4', 'sc-gyudon-4', 'sc-cafe-1', 'sc-cafe-2', 'sc-cafe-3', 'sc-cafe-4'];
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  await context.addInitScript(INIT_SCRIPT);
  await context.addInitScript(() => {
    localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'sc-super-1' }));
    localStorage.setItem('snare-mimic-v1', JSON.stringify({
      cleared: { 'sc-super-4': true, 'sc-club-4': true, 'sc-gyudon-4': true },
      best: {},
    }));
  });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(`[human] ${e}`));
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  await installAudioHook(page);

  const rows = [];
  for (const id of targets) {
    await selectStageOnTitle(page, { id });
    for (const profile of ['normal', 'skilled']) {
      const seed = (profile === 'normal' ? 13000 : 13500) + targets.indexOf(id) * 17 + 3;
      const out = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, profile, seed), {
        fromResultRetry: profile === 'skilled',
      });
      const r = out.result;
      const minGain = r.feelGains.length ? Math.min(...r.feelGains) : 0;
      const maxGain = r.feelGains.length ? Math.max(...r.feelGains) : 0;
      const returnMismatches = r.unitReturnHits.filter((u) => {
        if (u.judge === 'miss' || u.gotVel == null) return false;
        if (u.wantKind === 'A') return !u.gotAccent;
        if (u.wantKind === 'g') return u.gotAccent || u.gotVel > u.wantVel + 0.01;
        return u.gotAccent;
      });
      rows.push({
        id, name: out.runData.ph.name, level: out.runData.ph.level,
        bpm: out.runData.ph.bpm, bars: out.runData.ph.nBars, units: out.runData.ph.units.length,
        profile, seed,
        score: r.score, passed: r.passed, counts: r.counts, heat: r.heat,
        feelSoundsCount: r.feelSoundsCount, minGain, maxGain,
        rimCount: r.rimCount, rimMarks: r.rimMarks,
        bgmSchedule: r.bgmSchedule,
        returnMismatchCount: returnMismatches.length,
        sampleVels: {
          A: [...new Set(r.unitReturnHits.filter((u) => u.wantKind === 'A' && u.gotVel != null).map((u) => u.gotVel))],
          n: [...new Set(r.unitReturnHits.filter((u) => u.wantKind === 'n' && u.gotVel != null).map((u) => u.gotVel))],
          g: [...new Set(r.unitReturnHits.filter((u) => u.wantKind === 'g' && u.gotVel != null).map((u) => u.gotVel))],
        },
      });
      console.log(`[${id}] (${profile}) => ${r.score} ${r.passed ? 'PASS' : 'FAIL'} E/O/M/X=${r.counts.exact}/${r.counts.off}/${r.counts.miss}/${r.counts.extra} heat=${r.heat} mismatch=${returnMismatches.length}`);
    }
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }

  await browser.close();
  return { rows, pageErrors };
}

// Step 3: Viewports (390x664 iPhone13 & 320x480), Cafe audience, 320x480 4/4 clear (1st & 2nd), reduced-motion, 24 stages + song
async function runVisualAndExisting() {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pageErrors = [];
  const layoutChecks = [];

  // 3a. 390x664 (iPhone 13) cafe listen & play shots + gyudon/cafe title phrase wrap
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(INIT_SCRIPT);
    await ctx.addInitScript(() => {
      localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'sc-super-1' }));
      localStorage.setItem('snare-mimic-v1', JSON.stringify({
        cleared: { 'sc-super-4': true, 'sc-club-4': true, 'sc-gyudon-4': true },
        best: {},
      }));
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[390x664] ${e}`));
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    await installAudioHook(page);

    for (const ch of CHAPTERS) {
      await selectStageOnTitle(page, { id: `sc-${ch}-1` });
      layoutChecks.push({ tag: `390x664_title_${ch}`, ...(await readTitleState(page)) });
      if (ch === 'gyudon' || ch === 'cafe') {
        await saveWebp(page, `title-390x664-${ch}.webp`);
      }
    }
    await selectStageOnTitle(page, { id: 'sc-cafe-4' });
    const cafePlay = await runStageWithTaps(page, (ph) => ph.units.map((u) => u.ms), {
      listenShot: { ms: 400, file: 'listen-390x664-cafe.webp' },
      shots: (ph) => [{ ms: ph.units[24].ms, afterMs: 32, file: 'play-390x664-cafe.webp', measureLayout: true }],
    });
    layoutChecks.push({ tag: '390x664_play_cafe', ...cafePlay.shots[0].layout });
    await ctx.close();
  }

  // 3b. 320x480 titles (all 4 chapters), cafe listen & play, 4/4 clear 1st & 2nd
  const smallFirstAndRepeat = {};
  {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 480 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(INIT_SCRIPT);
    await ctx.addInitScript(() => {
      localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'sc-super-1' }));
      localStorage.setItem('snare-mimic-v1', JSON.stringify({
        cleared: { 'sc-super-4': true, 'sc-club-4': true, 'sc-gyudon-4': true },
        best: {},
      }));
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[320x480] ${e}`));
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    await installAudioHook(page);

    for (const ch of CHAPTERS) {
      await selectStageOnTitle(page, { id: `sc-${ch}-1` });
      layoutChecks.push({ tag: `320x480_title_${ch}`, ...(await readTitleState(page)) });
      await saveWebp(page, `title-320x480-${ch}.webp`);
    }

    await selectStageOnTitle(page, { id: 'sc-cafe-4' });
    const cafePlay = await runStageWithTaps(page, (ph) => ph.units.map((u) => u.ms), {
      listenShot: { ms: 400, file: 'listen-320x480-cafe.webp' },
      shots: (ph) => [{ ms: ph.units[24].ms, afterMs: 32, file: 'play-320x480-cafe.webp', measureLayout: true }],
    });
    layoutChecks.push({ tag: '320x480_play_cafe', ...cafePlay.shots[0].layout });
    await saveWebp(page, 'result-320x480-cafe-4-first-clear.webp');
    smallFirstAndRepeat.first = cafePlay.result;

    const cafeRepeat = await runStageWithTaps(page, (ph) => ph.units.map((u) => u.ms), { fromResultRetry: true });
    await saveWebp(page, 'result-320x480-cafe-4-repeat-clear.webp');
    smallFirstAndRepeat.repeat = cafeRepeat.result;
    await ctx.close();
  }

  // 3c. reduced-motion at 320x480 on cafe-4
  let rmResult = null;
  {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 480 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(INIT_SCRIPT);
    await ctx.addInitScript(() => {
      localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'sc-super-1' }));
      localStorage.setItem('snare-mimic-v1', JSON.stringify({
        cleared: { 'sc-super-4': true, 'sc-club-4': true, 'sc-gyudon-4': true },
        best: {},
      }));
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[rm] ${e}`));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    await installAudioHook(page);
    await selectStageOnTitle(page, { id: 'sc-cafe-4' });
    const out = await runStageWithTaps(page, (ph) => ph.units.map((u) => u.ms), {
      shots: (ph) => [{ ms: ph.units[24].ms, afterMs: 32, file: 'play-320x480-rm-cafe4.webp', measureLayout: true }],
    });
    rmResult = { score: out.result.score, passed: out.result.passed, pillAnim: out.result.resPillAnim, layout: out.shots[0].layout };
    await ctx.close();
  }

  // 3d. Existing 24 stages tags + representative 4 difficulties + song mode
  const existingResults = [];
  let practice24Tags = [];
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await ctx.addInitScript(INIT_SCRIPT);
    await ctx.addInitScript(() => localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'b1' })));
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[existing] ${e}`));
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    await installAudioHook(page);

    practice24Tags = await page.evaluate(() => window.__snare.compiled.filter((p) => !p.scene && !p.song).map((p) => ({ id: p.id, level: p.level, name: p.name, tags: p.tags })));

    const targets = [
      { name: 'FIRST HIT' },
      { name: 'GHOST FUNK' },
      { name: 'TRIPLET ROLL' },
      { name: 'THE GAUNTLET' },
      { song: true },
    ];
    for (const tgt of targets) {
      await selectStageOnTitle(page, tgt);
      const out = await runStageWithTaps(page, (ph) => {
        const taps = [];
        for (const u of ph.units) {
          if (u.graces && u.graces.length) u.graces.forEach((g) => taps.push(g.ms));
          taps.push(u.ms + 4);
        }
        return taps;
      }, tgt.song ? {
        shots: (ph) => [{ ms: ph.units[5].ms, afterMs: 30, file: 'existing-song-play.webp', measureLayout: true }],
      } : {});
      existingResults.push({
        name: out.runData.ph.name,
        level: out.runData.ph.level,
        song: out.runData.ph.song,
        tags: out.runData.ph.tags,
        score: out.result.score,
        passed: out.result.passed,
        counts: out.result.counts,
        resPillText: out.result.resPillText,
        hasBgmObj: out.result.bgmSchedule.hasBgmObj,
        songPlays: tgt.song ? await page.evaluate(() => window.__r13.songPlays.length) : 0,
      });
      await page.locator('#homeBtn2').tap();
      await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    }
    await ctx.close();
  }

  await browser.close();
  return { layoutChecks, smallFirstAndRepeat, rmResult, practice24Tags, existingResults, pageErrors };
}

(async () => {
  console.log('=== Step 1: Fresh progression & 1st/2nd 4-clear ===');
  const prog = await runFreshProgression();

  console.log('=== Step 2: Fixed stages & chapter reps (normal & skilled) ===');
  const human = await runHumanPlays();

  console.log('=== Step 3: Viewports (390x664 & 320x480), reduced-motion, existing 24 + song ===');
  const vis = await runVisualAndExisting();

  const report = {
    timestamp: new Date().toISOString(),
    progression: prog,
    humanPlays: human.rows,
    layoutChecks: vis.layoutChecks,
    smallFirstAndRepeat: vis.smallFirstAndRepeat,
    rmResult: vis.rmResult,
    practice24Tags: vis.practice24Tags,
    existingResults: vis.existingResults,
    pageErrors: [...prog.pageErrors, ...human.pageErrors, ...vis.pageErrors],
  };
  fs.writeFileSync(path.join(OUT, 'round13.json'), JSON.stringify(report, null, 2));
  console.log('ALL DONE! Page errors:', report.pageErrors.length);
  if (report.pageErrors.length) console.error(report.pageErrors);
})();
