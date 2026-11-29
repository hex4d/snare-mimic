const { chromium, devices } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BASE_URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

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

// 11周目と同一の人間プロファイル生成ロジック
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
  window.__r12 = { impacts: [], rimAnims: [], audienceAnims: [], feelSounds: [], songPlays: [], oscStarts: [], bufStarts: [], hits: [] };
  const origAnim = Element.prototype.animate;
  Element.prototype.animate = function(keys, opts) {
    const ac = window.__snare?.audio?.ctx;
    const r = window.__snare?.run;
    const relMs = r && r.t && ac ? (ac.currentTime - r.lat - r.t.play) * 1000 : null;
    if (this.classList && this.classList.contains('impact')) {
      window.__r12.impacts.push({
        perfMs: performance.now(), relMs, cls: this.className,
        text: this.textContent || '', judge: this.dataset?.judge || '',
      });
    } else if (this.classList && this.classList.contains('rim-response')) {
      window.__r12.rimAnims.push({
        perfMs: performance.now(), relMs, mark: this.dataset?.mark || '',
        keys, duration: typeof opts === 'number' ? opts : opts?.duration,
      });
    } else if (this.classList && this.classList.contains('audience')) {
      window.__r12.audienceAnims.push({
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
        window.__r12.feelSounds.push({
          relMs, bufDur: +this.buffer.duration.toFixed(4), gain: gn ? gn.gain.value : null,
        });
      } else if (this.buffer.duration > 10) {
        window.__r12.songPlays.push({ when, offset, duration: duration ?? null, gain: gn ? gn.gain.value : null });
      }
      window.__r12.bufStarts.push({ when, dur: this.buffer.duration, loop: this.loop });
    }
    return origBufStart.apply(this, arguments);
  };
  const origOscStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function(when = 0) {
    window.__r12.oscStarts.push({ when, type: this.type, freq: this.frequency.value });
    return origOscStart.apply(this, arguments);
  };
})();
`;

const FFMPEG = '/home/sho/.local/share/mise/installs/ffmpeg/9.0.2/bin/ffmpeg';
async function saveWebp(page, webpName) {
  const pngPath = path.join(OUT, webpName.replace(/\.webp$/, '.png'));
  const webpPath = path.join(OUT, webpName);
  await page.screenshot({ path: pngPath });
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', pngPath, '-quality', '88', webpPath]);
  fs.unlinkSync(pngPath);
}

async function installAudioHook(page) {
  await page.evaluate(() => {
    if (window.__r12Hooked) return;
    window.__r12Hooked = true;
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
      window.__r12.hits.push({ t, vel, accent: !!accent, ctxTag, relMs });
      return origHit(t, vel, dest, accent);
    };
  });
}

async function clearLogs(page) {
  await page.evaluate(() => {
    window.__r12.impacts.length = 0;
    window.__r12.rimAnims.length = 0;
    window.__r12.audienceAnims.length = 0;
    window.__r12.feelSounds.length = 0;
    window.__r12.songPlays.length = 0;
    window.__r12.oscStarts.length = 0;
    window.__r12.bufStarts.length = 0;
    window.__r12.hits.length = 0;
  });
}

async function openTitleFresh(page, url = BASE_URL) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await installAudioHook(page);
  const isIntro = await page.evaluate(() => document.getElementById('intro').classList.contains('active'));
  let introText = null;
  if (isIntro) {
    introText = await page.evaluate(() => ({
      p1: document.getElementById('intro1').textContent,
      p2: document.getElementById('intro2').textContent,
    }));
    await page.locator('#introSkip').tap();
    await page.waitForFunction(() => document.getElementById('game').classList.contains('active') && window.__snare.run, null, { timeout: 15000 });
    await page.locator('#homeBtn').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'), null, { timeout: 10000 });
  }
  return introText;
}

async function readTitleState(page) {
  return page.evaluate(() => {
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
        scene: t.classList.contains('scene'),
      })),
    }));
    const pills = [...document.querySelectorAll('#pills .pill-btn')].map((p) => ({
      num: p.querySelector('b')?.textContent,
      bars: p.querySelector('small')?.textContent,
      sel: p.classList.contains('sel'),
      cleared: p.classList.contains('cleared'),
    }));
    return {
      venue: document.getElementById('app').dataset.venue,
      sceneChapter: document.getElementById('app').classList.contains('scene-chapter'),
      groups,
      pills,
      band1: document.getElementById('band1').textContent,
      band2: [...document.querySelectorAll('#band2 .tag')].map((x) => x.textContent),
      band3: document.getElementById('band3').textContent,
      tagline: document.getElementById('tagline').textContent,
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
        units: r.ph.units.map((u) => ({
          i: u.i, bar: u.bar, beat: u.beat, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
          grace: u.grace, graces: u.graces, exact: u.exact, good: u.good, early: u.early, late: u.late,
          accent: u.accent, ghost: u.ghost, vel: u.vel,
        })),
      },
    };
  });

  // Check BGM oscillator schedule coverage across LISTEN and PLAY
  const bgmSchedule = await page.evaluate(() => {
    const r = window.__snare.run;
    const oscs = window.__r12.oscStarts.map((o) => o.when);
    const minOsc = oscs.length ? Math.min(...oscs) : null;
    const maxOsc = oscs.length ? Math.max(...oscs) : null;
    return {
      hasBgmObj: !!r.bgm,
      oscCount: oscs.length,
      minOscRelToCi1: minOsc != null ? +(minOsc - r.t.ci1).toFixed(3) : null,
      maxOscRelToEnd: maxOsc != null ? +(maxOsc - r.t.end).toFixed(3) : null,
      coversListenAndPlay: minOsc != null && maxOsc != null && minOsc <= r.t.ci1 + 0.5 && maxOsc >= r.t.play + r.ph.durMs / 1000 - 1.5,
    };
  });

  // Optional listen phase screenshot
  if (opts.listenShot) {
    const ls = opts.listenShot;
    const targetAudioTime = runData.t.listen + runData.lat + (ls.ms ?? 300) / 1000;
    const waitMs = await page.evaluate((tgt) => Math.max(0, (tgt - window.__snare.audio.ctx.currentTime) * 1000), targetAudioTime);
    if (waitMs > 0) await page.waitForTimeout(waitMs);
    ls.crowd = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.audience .scene-guests > *')];
      return {
        event: document.querySelector('.scene-strip')?.dataset.event,
        poses: rows.map((r) => ({ row: r.dataset.row || '', pose: r.dataset.pose || '' })),
      };
    });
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
          return { x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2), bottom: +r.bottom.toFixed(2) };
        };
        const rows = [...document.querySelectorAll('.audience .scene-guests > *')];
        const rimEl = document.querySelector('.rim-response');
        return {
          innerW: window.innerWidth, innerH: window.innerHeight,
          scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
          pad: rect('#pad'), lane: rect('#lane'), minimap: rect('#minimap'),
          sceneStrip: rect('.scene-strip'), performer: rect('.scene-performer'), audience: rect('.audience'),
          crowdPoses: rows.map((r) => ({ row: r.dataset.row || '', pose: r.dataset.pose || '' })),
          rimMark: rimEl?.dataset.mark || '',
          rimOpacity: rimEl ? getComputedStyle(rimEl).opacity : null,
        };
      });
    }
    await saveWebp(page, s.file);
  }

  await page.waitForFunction(() => document.getElementById('result').classList.contains('active'), null, { timeout: 60000 });
  await page.waitForTimeout(400);

  const result = await page.evaluate(() => {
    const rs = window.__snare.res;
    const logs = window.__r12;
    const rows = [...document.querySelectorAll('.audience .scene-guests > *')];
    return {
      score: rs.jr.score,
      passed: rs.passed,
      counts: rs.jr.counts,
      heat: +rs.heat.toFixed(3),
      tapsCount: rs.taps.length,
      resPill: document.getElementById('resPill').textContent,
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
      rimOpacities: [...new Set(logs.rimAnims.map((a) => a.keys?.[0]?.opacity))],
      audienceAnimCount: logs.audienceAnims.length,
      crowdPosesResult: rows.map((r) => ({ row: r.dataset.row || '', pose: r.dataset.pose || '' })),
      bgmSchedule: null,
    };
  });
  result.bgmSchedule = bgmSchedule;
  return { runData, result, shots: shotList };
}

// Step 1: Fresh progression flow + unlock checks + replay check + result shots
async function runProgressionAndUnlockFlow() {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));

  const introText = await openTitleFresh(page, BASE_URL);
  const initialPracticeTitle = await readTitleState(page);

  await selectStageOnTitle(page, { id: 'sc-super-1' });
  const initialSuperTitle = await readTitleState(page);
  await saveWebp(page, 'title-super-locked.webp');

  const progression = [];
  for (let chIdx = 0; chIdx < CHAPTERS.length; chIdx++) {
    const ch = CHAPTERS[chIdx];
    const chStages = await page.evaluate((c) => window.__snare.compiled.filter((p) => p.level === c).map((p) => ({ id: p.id, name: p.name })), ch);

    if (chIdx > 0) {
      // Previous chapter's NEXT button can take us directly, or we go home to inspect title tabs
      await page.locator('#homeBtn2').tap();
      await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
      await selectStageOnTitle(page, { id: chStages[0].id });
      const tState = await readTitleState(page);
      progression.push({ event: `title_after_unlock_${ch}`, titleState: tState });
      await saveWebp(page, `title-${ch}-unlocked.webp`);
    }

    for (let k = 0; k < chStages.length; k++) {
      const st = chStages[k];
      const perfectPlan = (ph) => {
        const t = [];
        ph.units.forEach((u) => { u.graces.forEach((g) => t.push(g.ms)); t.push(u.ms); });
        return t;
      };

      if (k === 3) {
        // After stage 3 clear, return home briefly to verify next chapter is STILL locked before stage 4 clear
        await page.locator('#homeBtn2').tap();
        await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
        const midTitle = await readTitleState(page);
        progression.push({ event: `mid_title_before_${st.id}`, groups: midTitle.groups });
        await selectStageOnTitle(page, { id: st.id });

        if (st.id === 'sc-super-4') {
          // Intentional FAIL first to confirm next chapter stays locked & no next-chapter note
          const failRes = await runStageWithTaps(page, (ph) => ph.units.slice(0, 4).map((u) => u.ms));
          await page.locator('#homeBtn2').tap();
          await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
          const afterFailTitle = await readTitleState(page);
          progression.push({
            event: 'intentional_fail_super_4',
            score: failRes.result.score,
            passed: failRes.result.passed,
            resNextNote: failRes.result.resNextNote,
            nextBtnDisabled: failRes.result.nextBtnDisabled,
            clubStillLocked: afterFailTitle.groups[0].tabs.find((t) => t.level === 'club').locked,
          });
          await selectStageOnTitle(page, { id: st.id });
        }

        const passRes = await runStageWithTaps(page, perfectPlan);
        await saveWebp(page, `result-${ch}-final.webp`);

        // Verify Replay MODEL starts BGM too
        await clearLogs(page);
        await page.locator('#replayModel').tap();
        await page.waitForTimeout(350);
        const replayCheck = await page.evaluate(() => ({
          oscCount: window.__r12.oscStarts.length,
          hitsCount: window.__r12.hits.length,
          isPlaying: document.getElementById('replayModel').classList.contains('on'),
        }));
        await page.locator('#replayModel').tap();
        progression.push({ event: `pass_${st.id}`, result: passRes.result, replayCheck });
      } else {
        const useNext = k > 0;
        const passRes = await runStageWithTaps(page, perfectPlan, { fromResultNext: useNext });
        progression.push({ event: `pass_${st.id}`, result: passRes.result });
      }
    }
  }

  await browser.close();
  return { introText, initialPracticeTitle, initialSuperTitle, progression, pageErrors };
}

// Step 2: 16 stages x 2 profiles (normal & skilled)
async function runSceneMatrixForChapter(ch) {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(`[${ch}] ${e}`));

  // Pre-unlock all chapters in localStorage so each worker can run its own chapter directly
  await page.addInitScript(() => {
    localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'sc-super-1' }));
    localStorage.setItem('snare-mimic-v1', JSON.stringify({
      cleared: { 'sc-super-4': true, 'sc-club-4': true, 'sc-gyudon-4': true },
      best: {},
    }));
  });
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  await installAudioHook(page);

  const stages = await page.evaluate((c) => window.__snare.compiled.filter((p) => p.level === c).map((p, idx) => ({ id: p.id, name: p.name, idx })), ch);
  const rows = [];

  for (const st of stages) {
    await selectStageOnTitle(page, { id: st.id });
    for (const profile of ['normal', 'skilled']) {
      const chIdx = CHAPTERS.indexOf(ch);
      const seed = (profile === 'normal' ? 12000 : 12500) + chIdx * 100 + st.idx * 10 + 1;
      const out = await runStageWithTaps(page, (ph) => generateHumanTaps(ph, profile, seed), {
        fromResultRetry: profile === 'skilled',
      });
      const r = out.result;
      const minGain = r.feelGains.length ? Math.min(...r.feelGains) : 0;
      const maxGain = r.feelGains.length ? Math.max(...r.feelGains) : 0;
      rows.push({
        chapter: ch, id: st.id, name: st.name, bpm: out.runData.ph.bpm, bars: out.runData.ph.nBars,
        units: out.runData.ph.units.length, profile, seed,
        score: r.score, passed: r.passed, counts: r.counts, heat: r.heat,
        feelSoundsCount: r.feelSoundsCount, minGain, maxGain,
        rimCount: r.rimCount, rimMarks: r.rimMarks, rimOpacities: r.rimOpacities,
        audienceAnimCount: r.audienceAnimCount,
        bgmSchedule: r.bgmSchedule,
      });
      console.log(`[${st.id}] (${profile}) => ${r.score} ${r.passed ? 'PASS' : 'FAIL'} E/O/M/X=${r.counts.exact}/${r.counts.off}/${r.counts.miss}/${r.counts.extra} heat=${r.heat} bgm=${r.bgmSchedule.coversListenAndPlay}`);
    }
    await page.locator('#homeBtn2').tap();
    await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }

  await browser.close();
  return { chapter: ch, rows, pageErrors };
}

// Step 3: Viewports (390x844, 320x568, 320x480), FX groove check, reduced-motion, existing modes
async function runVisualAndExistingChecks() {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pageErrors = [];
  const viewports = [
    { name: '390x844', w: 390, h: 844 },
    { name: '320x568', w: 320, h: 568 },
    { name: '320x480', w: 320, h: 480 },
  ];

  const layoutChecks = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await context.addInitScript(INIT_SCRIPT);
    await context.addInitScript(() => {
      localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'sc-super-1' }));
      localStorage.setItem('snare-mimic-v1', JSON.stringify({
        cleared: { 'sc-super-4': true, 'sc-club-4': true, 'sc-gyudon-4': true },
        best: {},
      }));
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => pageErrors.push(`[vp-${vp.name}] ${e}`));
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    await installAudioHook(page);

    for (const ch of CHAPTERS) {
      await selectStageOnTitle(page, { id: `sc-${ch}-4` });
      const titleInfo = await readTitleState(page);
      await saveWebp(page, `vp-${vp.name}-title-${ch}.webp`);
      layoutChecks.push({ tag: `${vp.name}_title_${ch}`, ...titleInfo });

      const playOut = await runStageWithTaps(page, (ph) => {
        const t = [];
        ph.units.forEach((u) => { u.graces.forEach((g) => t.push(g.ms)); t.push(u.ms); });
        return t;
      }, {
        listenShot: vp.name === '390x844' ? { ms: 400, file: `listen-390x844-${ch}.webp` } : null,
        shots: (ph) => {
          const midIdx = Math.max(0, Math.floor(ph.units.length * 0.72));
          return [{ ms: ph.units[midIdx].ms, afterMs: 32, file: `vp-${vp.name}-play-${ch}.webp`, measureLayout: true }];
        },
      });
      layoutChecks.push({ tag: `${vp.name}_play_${ch}`, ...playOut.shots[0].layout });
      if (vp.name === '320x480' && ch === 'club') {
        await saveWebp(page, 'vp-320x480-result-club.webp');
      }
      await page.locator('#homeBtn2').tap();
      await page.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    }
    await context.close();
  }

  // FX pinned shots: EARLY/LATE outer groove & EXACT four (default = full)
  const fxCtx = await browser.newContext({ ...devices['iPhone 13'] });
  await fxCtx.addInitScript(INIT_SCRIPT);
  await fxCtx.addInitScript(() => {
    localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'sc-super-1' }));
  });
  const fxPage = await fxCtx.newPage();
  fxPage.on('pageerror', (e) => pageErrors.push(`[fx] ${e}`));
  await fxPage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await fxPage.waitForTimeout(250);
  await installAudioHook(fxPage);

  async function pinShot(id, tapFn, targetIdx, file) {
    await selectStageOnTitle(fxPage, { id });
    const prevCi1 = await fxPage.evaluate(() => window.__snare.run?.t?.ci1 ?? null);
    await fxPage.locator('#startBtn').tap();
    await fxPage.waitForFunction((p) => {
      const r = window.__snare.run;
      return r && r.t && r.t.ci1 !== p && document.getElementById('game').classList.contains('active');
    }, prevCi1, { timeout: 20000 });
    const ph = await fxPage.evaluate(() => {
      const r = window.__snare.run;
      return { t: r.t, lat: r.lat, units: r.ph.units.map((u) => ({ ms: u.ms, early: u.early, late: u.late })) };
    });
    const taps = tapFn(ph).slice(0, targetIdx + 1);
    const lastMs = taps[taps.length - 1];
    await fxPage.evaluate((ts) => {
      const r = window.__snare.run;
      const c = window.__snare.audio.ctx;
      const pad = document.getElementById('pad');
      ts.forEach((ms) => {
        const tgt = r.t.play + r.lat + ms / 1000;
        setTimeout(() => pad.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch' })), Math.max(0, (tgt - c.currentTime) * 1000));
      });
    }, taps);
    const waitMs = await fxPage.evaluate((lm) => Math.max(0, (window.__snare.run.t.play + window.__snare.run.lat + (lm + 22) / 1000 - window.__snare.audio.ctx.currentTime) * 1000), lastMs);
    if (waitMs > 0) await fxPage.waitForTimeout(waitMs);
    const animInfo = await fxPage.evaluate(() => {
      const out = [];
      for (const a of document.getAnimations()) {
        const el = a.effect && a.effect.target;
        if (!el) continue;
        if (el.classList.contains('rim-response')) {
          a.pause(); a.currentTime = 40;
          const cs = getComputedStyle(el);
          out.push({ el: 'rim', mark: el.dataset.mark, op: cs.opacity, inset: cs.inset });
        } else if (el.classList.contains('impact')) {
          a.pause(); a.currentTime = 28;
          out.push({ el: el.className, op: getComputedStyle(el).opacity });
        }
      }
      return out;
    });
    await saveWebp(fxPage, file);
    await fxPage.locator('#homeBtn').tap();
    await fxPage.waitForFunction(() => document.getElementById('title').classList.contains('active'));
    return animInfo;
  }

  const fxPins = {};
  fxPins.exactFour = await pinShot('sc-super-1', (ph) => ph.units.map((u) => u.ms), 4, 'fx-super-exact-four.webp');
  fxPins.earlyGroove = await pinShot('sc-super-1', (ph) => [ph.units[0].ms, ph.units[1].ms - (ph.units[1].early.exact + 25)], 1, 'fx-super-early-groove.webp');
  fxPins.lateGroove = await pinShot('sc-super-1', (ph) => [ph.units[0].ms, ph.units[1].ms + (ph.units[1].late.exact + 25)], 1, 'fx-super-late-groove.webp');
  await fxCtx.close();

  // Reduced motion check at 320x480 on super-4
  const rmCtx = await browser.newContext({ viewport: { width: 320, height: 480 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await rmCtx.addInitScript(INIT_SCRIPT);
  await rmCtx.addInitScript(() => localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'sc-super-4' })));
  const rmPage = await rmCtx.newPage();
  await rmPage.emulateMedia({ reducedMotion: 'reduce' });
  await rmPage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await rmPage.waitForTimeout(250);
  await installAudioHook(rmPage);
  await selectStageOnTitle(rmPage, { id: 'sc-super-4' });
  const rmPlay = await runStageWithTaps(rmPage, (ph) => ph.units.map((u) => u.ms), {
    shots: (ph) => [{ ms: ph.units[14].ms, afterMs: 32, file: 'vp-320x480-rm-super4.webp', measureLayout: true }],
  });
  const rmAudienceKeys = rmPlay.result.audienceAnimCount ? await rmPage.evaluate(() => window.__r12.audienceAnims[0]?.keys) : null;
  await rmCtx.close();

  // Existing 24 stages (1 from each difficulty) + SONG check
  const exCtx = await browser.newContext({ ...devices['iPhone 13'] });
  await exCtx.addInitScript(INIT_SCRIPT);
  await exCtx.addInitScript(() => localStorage.setItem('snare-mimic-story-v1', JSON.stringify({ introSeen: true, resume: 'b1' })));
  const exPage = await exCtx.newPage();
  exPage.on('pageerror', (e) => pageErrors.push(`[existing] ${e}`));
  await exPage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await exPage.waitForTimeout(250);
  await installAudioHook(exPage);

  const existingTargets = [
    { name: 'FIRST HIT' },
    { name: 'GHOST FUNK' },
    { name: 'TRIPLET ROLL' },
    { name: 'THE GAUNTLET' },
    { song: true },
  ];
  const existingResults = [];
  for (const tgt of existingTargets) {
    await selectStageOnTitle(exPage, tgt);
    const out = await runStageWithTaps(exPage, (ph) => {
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
      score: out.result.score,
      passed: out.result.passed,
      counts: out.result.counts,
      hasBgmObj: out.result.bgmSchedule.hasBgmObj,
      songPlays: tgt.song ? await exPage.evaluate(() => window.__r12.songPlays.length) : 0,
    });
    console.log(`[EXISTING] ${out.runData.ph.name} => ${out.result.score} ${out.result.passed ? 'PASS' : 'FAIL'}`);
    await exPage.locator('#homeBtn2').tap();
    await exPage.waitForFunction(() => document.getElementById('title').classList.contains('active'));
  }
  await exCtx.close();

  await browser.close();
  return { layoutChecks, fxPins, rmCheck: { score: rmPlay.result.score, audienceKeys: rmAudienceKeys, layout: rmPlay.shots[0].layout }, existingResults, pageErrors };
}

(async () => {
  console.log('=== Step 1: Fresh progression & unlock flow ===');
  const prog = await runProgressionAndUnlockFlow();

  console.log('=== Step 2: 16 scene stages x 2 profiles (4 chapters parallel) ===');
  const matrix = await Promise.all(CHAPTERS.map((ch) => runSceneMatrixForChapter(ch)));

  console.log('=== Step 3: Viewports, FX groove, reduced-motion, existing modes ===');
  const vis = await runVisualAndExistingChecks();

  const report = {
    timestamp: new Date().toISOString(),
    progression: prog,
    matrix: matrix.flatMap((m) => m.rows),
    layoutChecks: vis.layoutChecks,
    fxPins: vis.fxPins,
    rmCheck: vis.rmCheck,
    existingResults: vis.existingResults,
    pageErrors: [
      ...prog.pageErrors,
      ...matrix.flatMap((m) => m.pageErrors),
      ...vis.pageErrors,
    ],
  };
  fs.writeFileSync(path.join(OUT, 'round12.json'), JSON.stringify(report, null, 2));
  console.log('ALL DONE! Page errors:', report.pageErrors.length);
  if (report.pageErrors.length) console.error(report.pageErrors);
})();
