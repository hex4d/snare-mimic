const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ ...devices['iPhone 13'], hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const tabs = ['beginner', 'intermediate', 'advanced', 'extreme', 'song'];
  const tabInfo = {};
  for (const t of tabs) {
    await page.locator(`.level-tab[data-level="${t}"]`).tap();
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(OUT, `tab-${t}.png`) });
    tabInfo[t] = await page.evaluate(() => ({
      band1: document.getElementById('band1').textContent,
      band2: [...document.querySelectorAll('#band2 .tag')].map(e => e.textContent),
      songPanelText: document.getElementById('songPanel').textContent.trim(),
      pills: [...document.querySelectorAll('.pill-btn')].map(p => p.textContent.trim()),
    }));
  }

  const compiled = await page.evaluate(() => {
    return window.__snare.compiled.map((ph, idx) => ({
      idx,
      id: ph.id,
      level: ph.level,
      name: ph.name,
      bpm: ph.bpm,
      nBars: ph.nBars,
      durMs: ph.durMs,
      passScore: ph.passScore,
      bar0Sec: ph.bar0Sec,
      beatSec: ph.beatSec,
      leadInBars: ph.leadInBars,
      versions: ph.versions,
      songMeta: ph.songMeta,
      keys: Object.keys(ph),
      unitsCount: ph.units.length,
      hitsCount: ph.hits.length,
      units: ph.units.map(u => ({
        i: u.i, pos: u.pos, type: u.type, ms: u.ms, dur: u.dur, div: u.div,
        grace: u.grace, graces: u.graces, exact: u.exact, good: u.good,
        accent: u.accent, ghost: u.ghost, vel: u.vel,
      })),
    }));
  });

  fs.writeFileSync(path.join(OUT, 'inspect.json'), JSON.stringify({ tabInfo, compiled, errs }, null, 2));
  console.log('INSPECT DONE, stages:', compiled.length, 'errs:', errs.length);
  await browser.close();
})();
