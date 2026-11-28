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
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, `tab-${t}.png`) });
    tabInfo[t] = await page.evaluate(() => ({
      band1: document.getElementById('band1')?.textContent,
      band1Html: document.getElementById('band1')?.innerHTML,
      band2: [...document.querySelectorAll('#band2 .tag')].map(e => e.textContent),
      songPanelText: document.getElementById('songPanel')?.textContent.trim().replace(/\s+/g, ' '),
      songStateText: document.querySelector('#songPanel .song-state')?.textContent.trim() || null,
      pills: [...document.querySelectorAll('.pill-btn')].map(p => ({
        text: p.textContent.trim().replace(/\s+/g, ' '),
        ariaLabel: p.getAttribute('aria-label'),
        className: p.className,
      })),
      startDisabled: document.getElementById('startBtn')?.disabled,
      tierProgress: [...document.querySelectorAll('.level-tab')].map(el => ({
        level: el.dataset.level,
        text: el.textContent.trim().replace(/\s+/g, ' '),
        progressVar: el.style.getPropertyValue('--progress'),
      })),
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
      pass: ph.pass,
      final: ph.final || false,
      song: !!ph.song,
      unitsCount: ph.units.length,
      hitsCount: ph.hits.length,
    }));
  });

  fs.writeFileSync(path.join(OUT, 'inspect.json'), JSON.stringify({ tabInfo, compiled, errs }, null, 2));
  console.log('INSPECT DONE, stages:', compiled.length, 'errs:', errs.length);
  console.log(JSON.stringify(compiled.map(c => `${c.idx}:${c.level}:${c.name}:bpm=${c.bpm}:pass=${c.pass}:u=${c.unitsCount}:h=${c.hitsCount}`), null, 2));
  console.log('SONG initial state:', tabInfo.song.songStateText);
  await browser.close();
})();
