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

// 13周目と同じ人間プロファイル生成（フラムの前打音は音楽側が鳴らすので本体のみ）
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
    // 13周目は 32分または <=105ms を isFast としていた。124BPM 16分は 121ms だが、連続16分(<=125ms)も比較確認できるようそのまま13周目式を使う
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
  const plannedDeltas = notes.map((n, i) => {
    // approximate expected delta if matched
    return null;
  });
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

async function playPlan(browser, { label, vp, selector, planFn, shots = [], driftCheck = false }) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: vp });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

  await pg.goto(RT_URL, { waitUntil: 'networkidle' });
  const menuMetrics = await pg.evaluate(() => {
    const startBtn = document.getElementById('rtStart')?.getBoundingClientRect();
    const pracBtns = [...document.querySelectorAll('#rtPractice button')].map((b) => ({
      text: b.textContent,
      w: Math.round(b.getBoundingClientRect().width),
      h: Math.round(b.getBoundingClientRect().height),
    }));
    return {
      innerW: window.innerWidth, innerH: window.innerHeight,
      scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
      startH: startBtn ? Math.round(startBtn.height) : 0,
      pracBtns,
    };
  });

  await pg.locator(selector).tap();
  await pg.waitForFunction(() => window.__rt && window.__rt.notes);
  await pg.waitForTimeout(60);

  const initInfo = await pg.evaluate(() => {
    const cv = document.getElementById('rtCanvas').getBoundingClientRect();
    const pad = document.getElementById('rtPad').getBoundingClientRect();
    const notes = window.__rt.notes;
    const durMs = notes[notes.length - 1].ms + 1935; // approx
    return {
      canvasW: Math.round(cv.width), canvasH: Math.round(cv.height),
      padW: Math.round(pad.width), padH: Math.round(pad.height),
      noteCount: notes.length,
      notes: notes.map((n) => ({ i: n.i, ms: n.ms, beat: n.beat, accent: n.accent, flam: n.flam, section: n.section, bar: n.bar, early: n.early, late: n.late })),
    };
  });

  const plan = planFn(initInfo.notes);

  // Inject tap scheduler and drift tracker
  await pg.evaluate((plan) => {
    let i = 0;
    const el = document.getElementById('rtPlay');
    window.__frames = [];
    window.__drift = [];
    let last = performance.now();
    const f = (t) => {
      window.__frames.push(t - last);
      last = t;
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
    await pg.waitForFunction((m) => (window.__rt.now() ?? 1e9) >= m, s.ms, { timeout: 120000 });
    const secText = await pg.locator('#rtSection').textContent();
    const file = await shot(pg, s.name);
    takenShots.push({ name: s.name, file, targetMs: s.ms, section: secText });
  }

  await pg.waitForFunction(() => window.__rt.last, null, { timeout: 120000 });
  await pg.waitForTimeout(350);

  let resultShot = null;
  if (shots.length > 0 || label.includes('track') || label.includes('p1') || label.includes('spam')) {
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
      tapCount: l.taps.length,
    };
  });

  await ctx.close();
  return {
    label,
    vp,
    menuMetrics,
    canvas: { w: initInfo.canvasW, h: initInfo.canvasH, padW: initInfo.padW, padH: initInfo.padH, noteCount: initInfo.noteCount },
    plannedTaps: plan.length,
    res,
    takenShots,
    resultShot,
    errs,
  };
}

(async () => {
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const report = { entry: {}, runs: [], flows: {}, existing: {} };

  // 1. 現行版からの導線確認 (390x664 & 320x480) + メニュー写し
  for (const [tag, vp] of [['390x664', { width: 390, height: 664 }], ['320x480', { width: 320, height: 480 }]]) {
    const ctx = await br.newContext({ ...devices['iPhone 13'], viewport: vp });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(BASE_URL, { waitUntil: 'networkidle' });
    // intro が出たらスキップ
    const introVisible = await pg.locator('#intro.active').count();
    if (introVisible) {
      await pg.locator('#introSkip').tap();
      await pg.waitForSelector('#game.active');
      await pg.locator('#homeBtn').tap();
    }
    await pg.waitForSelector('#title.active');
    const entryRect = await pg.evaluate(() => {
      const a = document.querySelector('a.rt-entry');
      const r = a.getBoundingClientRect();
      return { text: a.textContent, href: a.getAttribute('href'), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
    });
    const titleShot = await shot(pg, `entry-title-${tag}`);
    await pg.locator('a.rt-entry').tap();
    await pg.waitForLoadState('networkidle');
    await pg.waitForSelector('#rtMenu.active');
    const rtMenuShot = await shot(pg, `rt-menu-${tag}`);
    const rtLayout = await pg.evaluate(() => ({
      url: location.href,
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight,
    }));
    report.entry[tag] = { entryRect, titleShot, rtMenuShot, rtLayout, errs };
    await ctx.close();
  }

  const A = { width: 390, height: 664 };
  const B = { width: 320, height: 480 };
  const BEAT_MS = 60000 / 124;

  // 2. 1曲 (CLUB NIGHT) - skilled & normal on 390x664 and 320x480
  // セクション時刻目安 (LEAD IN: 0..2B=3871ms, KICK IN: 2..10B=3871..19355, GROOVE: 10..18B=19355..34839, BREAK: 18..22B=34839..42581, BUILD UP: 22..26B=42581..50323, DROP: 26..34B=50323..65806, LAST CALL: 34..42B=65806..81290, OUT: 42..43B=81290..83226)
  const trackShots390 = [
    { name: 'play-390-leadin', ms: 2200 },
    { name: 'play-390-kickin', ms: 8500 },
    { name: 'play-390-groove', ms: 29000 },
    { name: 'play-390-break', ms: 37500 },
    { name: 'play-390-buildup', ms: 48500 },
    { name: 'play-390-drop', ms: 52000 },
    { name: 'play-390-lastcall', ms: 78500 },
  ];
  const trackShots320 = [
    { name: 'play-320-kickin', ms: 8500 },
    { name: 'play-320-buildup', ms: 48500 },
    { name: 'play-320-drop', ms: 52000 },
  ];

  // 並列で回して時間短縮（CPU負荷を抑えるため2〜3本ずつ）
  report.runs.push(...await Promise.all([
    playPlan(br, { label: 'track-skilled-390', vp: A, selector: '#rtStart', planFn: (ns) => generateHumanTaps(ns, 'skilled', 101), shots: trackShots390, driftCheck: true }),
    playPlan(br, { label: 'track-normal-390', vp: A, selector: '#rtStart', planFn: (ns) => generateHumanTaps(ns, 'normal', 202), shots: [] }),
    playPlan(br, { label: 'track-skilled-320', vp: B, selector: '#rtStart', planFn: (ns) => generateHumanTaps(ns, 'skilled', 101), shots: [] }),
    playPlan(br, { label: 'track-normal-320', vp: B, selector: '#rtStart', planFn: (ns) => generateHumanTaps(ns, 'normal', 202), shots: trackShots320 }),
  ]));

  // 3. 練習5つ (p1..p5) - skilled & normal on 390x664
  for (const prof of ['skilled', 'normal']) {
    const resList = await Promise.all([1, 2, 3, 4, 5].map((k) =>
      playPlan(br, {
        label: `p${k}-${prof}-390`,
        vp: A,
        selector: `#rtPractice button:nth-child(${k})`,
        planFn: (ns) => generateHumanTaps(ns, prof, k * 31 + (prof === 'skilled' ? 1 : 2)),
        shots: prof === 'normal' ? [{ name: `p${k}-390-mid`, ms: 9000 }] : [],
      })
    ));
    report.runs.push(...resList);
  }

  // 練習 p4, p5 を 320x480 でも確認
  report.runs.push(...await Promise.all([
    playPlan(br, { label: 'p4-normal-320', vp: B, selector: '#rtPractice button:nth-child(4)', planFn: (ns) => generateHumanTaps(ns, 'normal', 404), shots: [{ name: 'p4-320-mid', ms: 9000 }] }),
    playPlan(br, { label: 'p5-normal-320', vp: B, selector: '#rtPractice button:nth-child(5)', planFn: (ns) => generateHumanTaps(ns, 'normal', 505), shots: [{ name: 'p5-320-mid', ms: 16500 }] }),
  ]));

  // 4. わざと外す・連打テスト (p1, p5, CLUB NIGHT)
  const spam16thAll = (ns) => {
    const startMs = 2 * 4 * BEAT_MS; // bar 2 head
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
    playPlan(br, { label: 'p1-idle-390', vp: A, selector: '#rtPractice button:nth-child(1)', planFn: () => [], shots: [{ name: 'p1-idle-mid', ms: 9000 }] }),
    playPlan(br, { label: 'p1-off75ms-390', vp: A, selector: '#rtPractice button:nth-child(1)', planFn: intentionalMissEarlyLate, shots: [] }),
    playPlan(br, { label: 'p1-spam16th-390', vp: A, selector: '#rtPractice button:nth-child(1)', planFn: spam16thAll, shots: [] }),
    playPlan(br, { label: 'p1-spam75ms-390', vp: A, selector: '#rtPractice button:nth-child(1)', planFn: spam75msAll, shots: [] }),
    playPlan(br, { label: 'p5-spam16th-390', vp: A, selector: '#rtPractice button:nth-child(5)', planFn: spam16thAll, shots: [] }),
    playPlan(br, { label: 'track-spam16th-390', vp: A, selector: '#rtStart', planFn: spam16thAll, shots: [] }),
    playPlan(br, { label: 'track-spam8th-390', vp: A, selector: '#rtStart', planFn: spam8thAll, shots: [] }),
  ]));

  // 5. 途中でやめる・もう一度・スペースキー・リザルト遷移
  {
    const ctx = await br.newContext({ ...devices['iPhone 13'], viewport: A });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(RT_URL, { waitUntil: 'networkidle' });

    // 途中でやめる
    await pg.locator('#rtStart').tap();
    await pg.waitForFunction(() => (window.__rt.now() ?? -1) > 4000);
    await pg.keyboard.press('Space');
    await pg.waitForTimeout(200);
    const beforeQuit = await pg.evaluate(() => ({ active: document.querySelector('.screen.active')?.id, now: window.__rt.now() }));
    await pg.locator('#rtQuit').tap();
    await pg.waitForSelector('#rtMenu.active');
    const afterQuit = await pg.evaluate(() => ({ active: document.querySelector('.screen.active')?.id, now: window.__rt.now() }));

    // p1 を完走して「もう一度」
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

  // 6. 既存の 24ステージ・曲モード・場面4章のタイトルと開始が壊れていないか（さっと）
  {
    const ctx = await br.newContext({ ...devices['iPhone 13'], viewport: A });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(BASE_URL, { waitUntil: 'networkidle' });
    if (await pg.locator('#intro.active').count()) {
      await pg.locator('#introSkip').tap();
      await pg.waitForSelector('#game.active');
      await pg.locator('#homeBtn').tap();
    }
    await pg.waitForSelector('#title.active');

    const initialTabs = await pg.evaluate(() => [...document.querySelectorAll('#levels .level-tab')].map((b) => ({
      level: b.dataset.level, text: b.textContent, disabled: b.disabled,
    })));

    // 場面4章をすべて解放して、全9タブ（場面4章 + 24ステージ4段階 + 曲モード）のタイトルと開始を確認
    await pg.evaluate(() => {
      localStorage.setItem('snare-mimic-v1', JSON.stringify({
        cleared: { 'sc-super-4': true, 'sc-club-4': true, 'sc-gyudon-4': true, 'sc-cafe-4': true },
        best: {},
      }));
    });
    await pg.reload({ waitUntil: 'networkidle' });
    if (await pg.locator('#intro.active').count()) {
      await pg.locator('#introSkip').tap();
      await pg.waitForSelector('#game.active');
      await pg.locator('#homeBtn').tap();
    }
    await pg.waitForSelector('#title.active');

    const tabsChecked = [];
    const tabCount = await pg.locator('#levels .level-tab').count();
    for (let idx = 0; idx < tabCount; idx++) {
      const tab = pg.locator('#levels .level-tab').nth(idx);
      const lv = await tab.getAttribute('data-level');
      await tab.tap();
      await pg.waitForTimeout(80);
      const tInfo = await pg.evaluate(() => ({
        pillsCount: document.querySelectorAll('#pills .pill-btn').length,
        b1: document.getElementById('band1').textContent,
        b2: document.getElementById('band2').textContent,
        b3: document.getElementById('band3').textContent,
        tagline: document.getElementById('tagline').textContent,
      }));
      await pg.locator('#startBtn').tap();
      await pg.waitForSelector('#game.active');
      await pg.waitForTimeout(300);
      const gInfo = await pg.evaluate(() => ({
        badge: document.getElementById('gameBadge').textContent,
        hSmall: document.getElementById('hSmall').textContent,
        hBig: document.getElementById('hBig').textContent,
        bpm: document.getElementById('metaBpm').textContent,
      }));
      await pg.locator('#homeBtn').tap();
      await pg.waitForSelector('#title.active');
      tabsChecked.push({ level: lv, ...tInfo, ...gInfo });
    }

    report.existing = { initialTabs, tabsChecked, errs };
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'round14.json'), JSON.stringify(report, null, 2));
  console.log('DONE round14. Errors summary:',
    'entry:', report.entry['390x664'].errs.length + report.entry['320x480'].errs.length,
    'runs:', report.runs.reduce((a, r) => a + r.errs.length, 0),
    'flows:', report.flows.errs.length,
    'existing:', report.existing.errs.length
  );
  await br.close();
})();
