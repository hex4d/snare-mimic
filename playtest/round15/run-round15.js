const { chromium, devices } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BASE_URL = 'https://hex4d.github.io/snare-mimic/';
const RT_URL = BASE_URL + 'realtime.html';
const OUT = __dirname;
const FFMPEG = '/home/sho/.local/share/mise/installs/ffmpeg/9.0.2/bin/ffmpeg';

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

// 13・14周目と同じ人間プロファイル生成
function generateHumanTaps(notes, profileName, seed) {
  const rng = makeRng(seed);
  const profiles = {
    skilled: { bias: 3, jitter: 9, fastJitter: 15, fastBias: 5, dropFastProb: 0.0, extraProb: 0.0, minGapMs: 36, wobbleAmp: 4 },
    normal: { bias: 11, jitter: 20, fastJitter: 27, fastBias: 14, dropFastProb: 0.12, extraProb: 0.02, minGapMs: 52, wobbleAmp: 9 },
  };
  const cfg = profiles[profileName];
  const raw = [];
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const prevGap = i > 0 ? n.ms - notes[i - 1].ms : 1e9;
    const isFast = prevGap <= 105;
    if (isFast && rng() < cfg.dropFastProb) continue;
    const wobble = Math.sin((n.ms / 1500) * Math.PI) * cfg.wobbleAmp;
    const jit = isFast ? cfg.fastJitter : cfg.jitter;
    const bias = isFast ? cfg.fastBias : cfg.bias;
    const t = n.ms + bias + wobble + randNorm(rng) * jit;
    raw.push(t);
    if (rng() < cfg.extraProb) raw.push(t + 85 + rng() * 60);
  }
  raw.sort((a, b) => a - b);
  const taps = [];
  for (const t of raw) {
    if (taps.length === 0 || t - taps[taps.length - 1] >= Math.min(28, cfg.minGapMs * 0.7)) taps.push(t);
  }
  return taps;
}

function toWebp(pngPath, webpPath) {
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', pngPath, '-quality', '85', webpPath]);
  fs.unlinkSync(pngPath);
}

async function shot(page, name) {
  const png = path.join(OUT, `${name}.png`);
  const webp = path.join(OUT, `${name}.webp`);
  await page.screenshot({ path: png });
  toWebp(png, webp);
  return `${name}.webp`;
}

async function measureLayoutAtFrame(pg) {
  return pg.evaluate(() => {
    const comboBox = document.querySelector('.rt-combo');
    const comboVal = document.getElementById('rtCombo')?.textContent || '';
    const padEl = document.getElementById('rtPad');
    const cvEl = document.getElementById('rtCanvas');
    const cr = comboBox && comboVal ? comboBox.getBoundingClientRect() : null;
    const pr = padEl.getBoundingClientRect();
    const cvr = cvEl.getBoundingClientRect();
    const overlapComboPad = cr
      ? !(cr.right <= pr.left || cr.left >= pr.right || cr.bottom <= pr.top || cr.top >= pr.bottom)
      : false;
    const overlapComboCanvas = cr
      ? !(cr.right <= cvr.left || cr.left >= cvr.right || cr.bottom <= cvr.top || cr.top >= cvr.bottom)
      : false;
    return {
      comboText: comboVal,
      comboRect: cr ? { x: +cr.x.toFixed(1), y: +cr.y.toFixed(1), w: +cr.width.toFixed(1), h: +cr.height.toFixed(1), right: +cr.right.toFixed(1), bottom: +cr.bottom.toFixed(1) } : null,
      padRect: { x: +pr.x.toFixed(1), y: +pr.y.toFixed(1), w: +pr.width.toFixed(1), h: +pr.height.toFixed(1), right: +pr.right.toFixed(1), bottom: +pr.bottom.toFixed(1) },
      canvasRect: { x: +cvr.x.toFixed(1), y: +cvr.y.toFixed(1), w: +cvr.width.toFixed(1), h: +cvr.height.toFixed(1), right: +cvr.right.toFixed(1), bottom: +cvr.bottom.toFixed(1) },
      overlapComboPad,
      overlapComboCanvas,
      comboGapToPadPx: cr ? +(pr.left - cr.right).toFixed(1) : null,
      comboTopAboveCanvasBottomPx: cr ? +(cvr.bottom - cr.top).toFixed(1) : null,
    };
  });
}

async function playPlan(browser, { label, vp, selector, planFn, shots = [], resultShotFlag = false }) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: vp });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

  await pg.goto(RT_URL, { waitUntil: 'networkidle' });
  await pg.locator(selector).tap();
  await pg.waitForFunction(() => window.__rt && window.__rt.notes);
  await pg.waitForTimeout(60);

  const initInfo = await pg.evaluate(() => {
    const cv = document.getElementById('rtCanvas').getBoundingClientRect();
    const pad = document.getElementById('rtPad').getBoundingClientRect();
    const notes = window.__rt.notes;
    return {
      canvasW: Math.round(cv.width), canvasH: Math.round(cv.height),
      padW: Math.round(pad.width), padH: Math.round(pad.height),
      noteCount: notes.length,
      notes: notes.map((n) => ({ i: n.i, ms: n.ms, beat: n.beat, accent: n.accent, flam: n.flam, section: n.section, bar: n.bar, early: n.early, late: n.late })),
    };
  });

  const plan = planFn(initInfo.notes);

  await pg.evaluate((plan) => {
    let i = 0;
    const el = document.getElementById('rtPlay');
    window.__frames = [];
    window.__drift = [];
    window.__comboGeom = [];
    let last = performance.now();
    const f = (t) => {
      window.__frames.push(t - last);
      last = t;
      const comboText = document.getElementById('rtCombo')?.textContent || '';
      if (comboText.length >= 3 && window.__comboGeom.length < 30) {
        const cr = document.querySelector('.rt-combo').getBoundingClientRect();
        const pr = document.getElementById('rtPad').getBoundingClientRect();
        const cvr = document.getElementById('rtCanvas').getBoundingClientRect();
        window.__comboGeom.push({
          comboText,
          cr: { x: +cr.x.toFixed(1), y: +cr.y.toFixed(1), r: +cr.right.toFixed(1), b: +cr.bottom.toFixed(1), w: +cr.width.toFixed(1), h: +cr.height.toFixed(1) },
          pr: { x: +pr.x.toFixed(1), y: +pr.y.toFixed(1), r: +pr.right.toFixed(1), b: +pr.bottom.toFixed(1) },
          cvBottom: +cvr.bottom.toFixed(1),
          gapToPad: +(pr.left - cr.right).toFixed(1),
          overlapPad: !(cr.right <= pr.left || cr.left >= pr.right || cr.bottom <= pr.top || cr.top >= pr.bottom),
          overlapCanvas: !(cr.right <= cvr.left || cr.left >= cvr.right || cr.bottom <= cvr.top || cr.top >= cvr.bottom),
        });
      }
      if (window.__rt.now() != null) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);

    const startPerf = performance.now();
    const startRt = window.__rt.now();
    window.__driftTimer = setInterval(() => {
      const rt = window.__rt.now();
      if (rt == null) { clearInterval(window.__driftTimer); return; }
      window.__drift.push({ perfElapsed: +(performance.now() - startPerf).toFixed(2), rtDelta: +(rt - startRt).toFixed(2) });
    }, 5000);

    const id = setInterval(() => {
      const now = window.__rt.now();
      if (now == null) return clearInterval(id);
      while (i < plan.length && plan[i] <= now) {
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        i++;
      }
    }, 1);
  }, plan);

  const takenShots = [];
  for (const s of shots) {
    if (s.minCombo) {
      await pg.waitForFunction(
        ({ m, c }) => (window.__rt.now() ?? 1e9) >= m && Number(document.getElementById('rtCombo')?.textContent || 0) >= c,
        { m: s.ms, c: s.minCombo },
        { timeout: 120000 }
      );
    } else {
      await pg.waitForFunction((m) => (window.__rt.now() ?? 1e9) >= m, s.ms, { timeout: 120000 });
    }
    const secText = await pg.locator('#rtSection').textContent();
    const geom = await measureLayoutAtFrame(pg);
    const file = await shot(pg, s.name);
    takenShots.push({ name: s.name, file, targetMs: s.ms, section: secText, geom });
  }

  await pg.waitForFunction(() => window.__rt.last, null, { timeout: 120000 });
  await pg.waitForTimeout(350);

  let resultShot = null;
  if (resultShotFlag || shots.length > 0 || label.includes('track') || label.includes('spam')) {
    resultShot = await shot(pg, `${label}-result`);
  }

  const res = await pg.evaluate(() => {
    const l = window.__rt.last;
    const secs = [...document.querySelectorAll('#rtSecs > div')].map((d) => ({
      name: d.children[0]?.textContent,
      pct: d.children[2]?.textContent,
    }));
    const resOverflow = {
      innerH: window.innerHeight,
      scrollH: document.documentElement.scrollHeight,
      innerW: window.innerWidth,
      scrollW: document.documentElement.scrollWidth,
    };
    const drift = window.__drift || [];
    const frames = window.__frames || [];
    const avgFrame = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : 0;
    const slowFrames = frames.filter((x) => x > 34).length;
    return {
      id: l.id,
      score: l.score,
      counts: l.counts,
      mean: l.mean != null ? +l.mean.toFixed(2) : null,
      maxCombo: l.maxCombo,
      secs,
      resOverflow,
      frames: frames.length,
      avgFrameMs: +avgFrame.toFixed(2),
      slowFrames,
      drift,
      comboGeomSamples: window.__comboGeom || [],
      tapCount: l.taps.length,
    };
  });

  await ctx.close();
  return {
    label,
    vp,
    canvas: { w: initInfo.canvasW, h: initInfo.canvasH, padW: initInfo.padW, padH: initInfo.padH, noteCount: initInfo.noteCount },
    plannedTaps: plan.length,
    res,
    takenShots,
    resultShot,
    errs,
  };
}

// rtchart.js + realtime.js の道座標・カメラ・画面範囲の数値検証（実プレイと同一数式）
async function checkPathGeometry(browser) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 664 } });
  const pg = await ctx.newPage();
  await pg.goto(RT_URL, { waitUntil: 'networkidle' });
  const geom = await pg.evaluate(async () => {
    const { TRACK, PRACTICE, BEAT_PX, compileTrack, buildPath, posAt } = await import('./js/rtchart.js');
    const out = {};
    for (const vp of [{ tag: '390x664', W: 390, H: 400 }, { tag: '320x480', W: 320, H: 280 }]) {
      out[vp.tag] = {};
      const oy = vp.H * 0.74;
      for (const tr of [TRACK, ...PRACTICE]) {
        const ch = compileTrack(tr);
        const pts = buildPath(ch);
        let maxAbsOffset = 0;
        let maxNoteX = -1e9;
        let minNoteX = 1e9;
        let outOfViewNotes = 0;
        let overlapComboBoxNotes = 0;
        const totalBeats = ch.bars * 4;
        // 想定 3桁 COMBO ボックス位置（390x664 / 320x480 の実寸に合わせ後で実測値とも照合）
        for (let b = 0; b <= totalBeats; b += 0.25) {
          const ball = posAt(pts, b);
          let cx = 0;
          for (let k = 0; k < 13; k++) cx += posAt(pts, b - 0.8 + k * 0.4).x;
          cx /= 13;
          const lo = b - 2.2;
          const hi = b + (oy + 40) / (BEAT_PX * Math.SQRT1_2);
          for (const n of ch.notes) {
            if (n.beat < lo || n.beat > hi) continue;
            const p = posAt(pts, n.beat);
            const sx = vp.W / 2 + p.x - cx;
            const sy = oy + p.y - ball.y;
            const off = Math.abs(sx - vp.W / 2);
            if (off > maxAbsOffset) maxAbsOffset = off;
            if (sx > maxNoteX) maxNoteX = sx;
            if (sx < minNoteX) minNoteX = sx;
            if (sy >= 0 && sy <= vp.H && (sx < 6 || sx > vp.W - 6)) outOfViewNotes++;
            // 旧位置（右上） vs 新位置（左下、ただし canvas 下端と combo 上端の重なりも確認）
            if (sx < 95 && sy > vp.H - 45) overlapComboBoxNotes++;
          }
        }
        out[vp.tag][tr.id] = {
          noteCount: ch.notes.length,
          maxAbsOffsetFromCenter: +maxAbsOffset.toFixed(1),
          minNoteX: +minNoteX.toFixed(1),
          maxNoteX: +maxNoteX.toFixed(1),
          outOfViewNotes,
          nearBottomLeftNotes: overlapComboBoxNotes,
        };
      }
    }
    return out;
  });
  await ctx.close();
  return geom;
}

(async () => {
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const report = { entry: {}, pathGeom: {}, runs: [], flows: {} };

  // 0. 道とカメラの幾何確認
  report.pathGeom = await checkPathGeometry(br);

  // 1. 入口とメニュー
  for (const [tag, vp] of [['390x664', { width: 390, height: 664 }], ['320x480', { width: 320, height: 480 }]]) {
    const ctx = await br.newContext({ ...devices['iPhone 13'], viewport: vp });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(RT_URL, { waitUntil: 'networkidle' });
    await pg.waitForSelector('#rtMenu.active');
    const rtMenuShot = await shot(pg, `rt-menu-${tag}`);
    const rtLayout = await pg.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight,
    }));
    report.entry[tag] = { rtMenuShot, rtLayout, errs };
    await ctx.close();
  }

  const A = { width: 390, height: 664 };
  const B = { width: 320, height: 480 };
  const BEAT_MS = 60000 / 124;

  // 2. 1曲 (CLUB NIGHT) - skilled & normal on 390x664 and 320x480
  // セクション: KICK IN 3871..19355, GROOVE 19355..34839, BREAK 34839..42581, BUILD UP 42581..50323, DROP 50323..65806, LAST CALL 65806..81290
  const trackShotsSkilled390 = [
    { name: 'play-390-kickin', ms: 8500 },
    { name: 'play-390-buildup', ms: 48500 },
    { name: 'play-390-drop-combo100', ms: 60000, minCombo: 100 },
    { name: 'play-390-lastcall-combo3', ms: 78500, minCombo: 140 },
  ];
  const trackShotsSkilled320 = [
    { name: 'play-320-kickin', ms: 8500 },
    { name: 'play-320-buildup', ms: 48500 },
    { name: 'play-320-drop-combo100', ms: 60000, minCombo: 100 },
    { name: 'play-320-lastcall-combo3', ms: 78500, minCombo: 140 },
  ];

  report.runs.push(...await Promise.all([
    playPlan(br, { label: 'track-skilled-390', vp: A, selector: '#rtStart', planFn: (ns) => generateHumanTaps(ns, 'skilled', 101), shots: trackShotsSkilled390 }),
    playPlan(br, { label: 'track-normal-390', vp: A, selector: '#rtStart', planFn: (ns) => generateHumanTaps(ns, 'normal', 202), shots: [] }),
    playPlan(br, { label: 'track-skilled-320', vp: B, selector: '#rtStart', planFn: (ns) => generateHumanTaps(ns, 'skilled', 101), shots: trackShotsSkilled320 }),
    playPlan(br, { label: 'track-normal-320', vp: B, selector: '#rtStart', planFn: (ns) => generateHumanTaps(ns, 'normal', 202), shots: [] }),
  ]));

  // 3. 練習5つ (p1..p5) - skilled & normal on 390x664 + p3,p4,p5 on 320x480
  for (const prof of ['skilled', 'normal']) {
    const resList = await Promise.all([1, 2, 3, 4, 5].map((k) => {
      const shots = prof === 'normal'
        ? (k === 3 ? [{ name: 'p3-390-early', ms: 7500 }, { name: 'p3-390-late', ms: 14500 }]
          : k === 5 ? [{ name: 'p5-390-mid', ms: 16500 }]
          : [{ name: `p${k}-390-mid`, ms: 9000 }])
        : [];
      return playPlan(br, {
        label: `p${k}-${prof}-390`,
        vp: A,
        selector: `#rtPractice button:nth-child(${k})`,
        planFn: (ns) => generateHumanTaps(ns, prof, k * 31 + (prof === 'skilled' ? 1 : 2)),
        shots,
        resultShotFlag: prof === 'normal',
      });
    }));
    report.runs.push(...resList);
  }

  report.runs.push(...await Promise.all([
    playPlan(br, { label: 'p3-normal-320', vp: B, selector: '#rtPractice button:nth-child(3)', planFn: (ns) => generateHumanTaps(ns, 'normal', 303), shots: [{ name: 'p3-320-early', ms: 7500 }], resultShotFlag: true }),
    playPlan(br, { label: 'p4-normal-320', vp: B, selector: '#rtPractice button:nth-child(4)', planFn: (ns) => generateHumanTaps(ns, 'normal', 404), shots: [{ name: 'p4-320-mid', ms: 9000 }] }),
    playPlan(br, { label: 'p5-normal-320', vp: B, selector: '#rtPractice button:nth-child(5)', planFn: (ns) => generateHumanTaps(ns, 'normal', 505), shots: [{ name: 'p5-320-mid', ms: 16500 }] }),
  ]));

  // 4. わざと外す・連打・16分/8分叩き続け
  const spam16thAll = (ns) => {
    const startMs = 2 * 4 * BEAT_MS;
    const endMs = ns[ns.length - 1].ms + 100;
    const taps = [];
    for (let t = startMs; t <= endMs; t += BEAT_MS / 4) taps.push(t);
    return taps;
  };
  const spam8thAll = (ns) => {
    const startMs = 2 * 4 * BEAT_MS;
    const endMs = ns[ns.length - 1].ms + 100;
    const taps = [];
    for (let t = startMs; t <= endMs; t += BEAT_MS / 2) taps.push(t);
    return taps;
  };
  const spam75msAll = (ns) => {
    const startMs = 2 * 4 * BEAT_MS;
    const endMs = ns[ns.length - 1].ms + 100;
    const taps = [];
    for (let t = startMs; t <= endMs; t += 75) taps.push(t);
    return taps;
  };
  const intentionalMissEarlyLate = (ns) => ns.map((n, idx) => n.ms + (idx % 2 === 0 ? -75 : 75));

  report.runs.push(...await Promise.all([
    playPlan(br, { label: 'p1-idle-390', vp: A, selector: '#rtPractice button:nth-child(1)', planFn: () => [], shots: [], resultShotFlag: true }),
    playPlan(br, { label: 'p1-off75ms-390', vp: A, selector: '#rtPractice button:nth-child(1)', planFn: intentionalMissEarlyLate, shots: [], resultShotFlag: true }),
    playPlan(br, { label: 'p1-spam16th-390', vp: A, selector: '#rtPractice button:nth-child(1)', planFn: spam16thAll, shots: [] }),
    playPlan(br, { label: 'p1-spam75ms-390', vp: A, selector: '#rtPractice button:nth-child(1)', planFn: spam75msAll, shots: [] }),
    playPlan(br, { label: 'p5-spam16th-390', vp: A, selector: '#rtPractice button:nth-child(5)', planFn: spam16thAll, shots: [] }),
    playPlan(br, { label: 'p5-spam8th-390', vp: A, selector: '#rtPractice button:nth-child(5)', planFn: spam8thAll, shots: [] }),
    playPlan(br, { label: 'track-spam16th-390', vp: A, selector: '#rtStart', planFn: spam16thAll, shots: [] }),
    playPlan(br, { label: 'track-spam8th-390', vp: A, selector: '#rtStart', planFn: spam8thAll, shots: [] }),
    playPlan(br, { label: 'track-spam75ms-390', vp: A, selector: '#rtStart', planFn: spam75msAll, shots: [] }),
  ]));

  // 5. 途中でやめる・もう一度・スペースキー
  {
    const ctx = await br.newContext({ ...devices['iPhone 13'], viewport: A });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(RT_URL, { waitUntil: 'networkidle' });
    await pg.locator('#rtStart').tap();
    await pg.waitForFunction(() => (window.__rt.now() ?? -1) > 4000);
    await pg.keyboard.press('Space');
    await pg.waitForTimeout(200);
    const beforeQuit = await pg.evaluate(() => ({ active: document.querySelector('.screen.active')?.id, now: window.__rt.now() }));
    await pg.locator('#rtQuit').tap();
    await pg.waitForSelector('#rtMenu.active');
    const afterQuit = await pg.evaluate(() => ({ active: document.querySelector('.screen.active')?.id, now: window.__rt.now() }));

    await pg.locator('#rtPractice button:nth-child(1)').tap();
    await pg.waitForFunction(() => window.__rt.notes);
    const notes = await pg.evaluate(() => window.__rt.notes.map((n) => n.ms));
    await pg.evaluate((notes) => {
      let i = 0; const el = document.getElementById('rtPlay');
      const id = setInterval(() => {
        const now = window.__rt.now(); if (now == null) return clearInterval(id);
        while (i < notes.length && notes[i] <= now) { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); i++; }
      }, 1);
    }, notes);
    await pg.waitForFunction(() => window.__rt.last, null, { timeout: 60000 });
    const firstScore = await pg.evaluate(() => window.__rt.last.score);
    await pg.locator('#rtRetry').tap();
    await pg.waitForFunction(() => (window.__rt.now() ?? -1) > 0);
    const retryStarted = await pg.evaluate(() => ({ active: document.querySelector('.screen.active')?.id, now: window.__rt.now(), notesLen: window.__rt.notes?.length }));
    await pg.locator('#rtQuit').tap();
    await pg.waitForSelector('#rtMenu.active');

    report.flows = { beforeQuit, afterQuit, firstScore, retryStarted, errs };
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'round15.json'), JSON.stringify(report, null, 2));
  console.log('DONE round15. Errors summary:',
    'entry:', report.entry['390x664'].errs.length + report.entry['320x480'].errs.length,
    'runs:', report.runs.reduce((a, r) => a + r.errs.length, 0),
    'flows:', report.flows.errs.length
  );
  await br.close();
})();
