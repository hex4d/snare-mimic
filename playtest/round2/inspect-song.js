const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  // Inspect each tab on title
  const tabs = ['beginner', 'intermediate', 'advanced', 'extreme', 'song'];
  for (const t of tabs) {
    await page.locator(`.level-tab[data-level="${t}"]`).tap();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, `tab-${t}.png`) });
    const info = await page.evaluate(() => ({
      band1: document.getElementById('band1').textContent,
      band2: [...document.querySelectorAll('#band2 .tag')].map(e => e.textContent),
      songPanelText: document.getElementById('songPanel').textContent.trim(),
      songPanelVisible: getComputedStyle(document.getElementById('songPanel')).display !== 'none',
      pills: [...document.querySelectorAll('.pill-btn')].map(p => p.textContent.trim()),
    }));
    console.log(`Tab ${t}:`, JSON.stringify(info));
  }

  // Test starting SONG mode and observe window.__snare.run over time
  await page.locator('#startBtn').tap();
  await page.waitForFunction(() => window.__snare.run && window.__snare.run.t, null, { timeout: 15000 });
  const songRun = await page.evaluate(() => {
    const r = window.__snare.run;
    return {
      keys: Object.keys(r),
      t: r.t,
      lat: r.lat,
      minMs: r.minMs,
      songAudio: r.songAudio ? Object.keys(r.songAudio) : null,
      phId: r.ph.id,
      phName: r.ph.name,
      nBars: r.ph.nBars,
      bpm: r.ph.bpm,
      durMs: r.ph.durMs,
      badge: document.getElementById('gameBadge').textContent,
      hSmall: document.getElementById('hSmall').textContent,
      hBig: document.getElementById('hBig').textContent,
      padClass: document.getElementById('pad').className,
      padLabel: document.getElementById('padLabel').textContent,
    };
  });
  console.log('Song run start:', JSON.stringify(songRun));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, 'song-early.png') });

  // Wait until just after t.play
  await page.waitForFunction(() => {
    const r = window.__snare.run;
    return r && window.__snare.audio.ctx.currentTime >= r.t.play + 0.5;
  }, null, { timeout: 30000, polling: 50 });
  const songPlayInfo = await page.evaluate(() => ({
    hSmall: document.getElementById('hSmall').textContent,
    hBig: document.getElementById('hBig').textContent,
    padClass: document.getElementById('pad').className,
    padLabel: document.getElementById('padLabel').textContent,
    metaBar: document.getElementById('metaBar').textContent,
    metaBpm: document.getElementById('metaBpm').textContent,
  }));
  console.log('Song during play:', JSON.stringify(songPlayInfo));
  await page.screenshot({ path: path.join(OUT, 'song-play-start.png') });
  console.log('Errors:', errs);
  await browser.close();
})();
