const { chromium, devices } = require('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/pw/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const URL = 'https://hex4d.github.io/snare-mimic/';
const OUT = __dirname;

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({
    ...devices['iPhone 13'],
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const info = await page.evaluate(() => {
    const snareKeys = Object.keys(window.__snare || {});
    const compiled = (window.__snare.compiled || []).map((ph, idx) => ({
      idx,
      id: ph.id,
      name: ph.name,
      diff: ph.diff,
      tier: ph.tier,
      isSong: !!ph.song || !!ph.isSong,
      songKeys: ph.song ? Object.keys(ph.song) : null,
      bpm: ph.bpm,
      nBars: ph.nBars,
      durMs: ph.durMs,
      unitsCount: ph.units.length,
      hitsCount: ph.hits ? ph.hits.length : null,
      graces: ph.units.filter(u => u.graces && u.graces.length).map(u => ({ pos: u.pos, grace: u.grace, count: u.graces.length })),
      has32nd: ph.units.some(u => u.div === '32nd'),
      hasTriplet: ph.units.some(u => u.div && u.div.includes('tri')),
      hasGhost: ph.units.some(u => u.ghost),
      hasAccent: ph.units.some(u => u.accent),
      allKeys: Object.keys(ph),
    }));
    const titleHtml = document.getElementById('title').innerHTML;
    const tabs = [...document.querySelectorAll('[role="tab"], .tab, .diff-tab, .tabs button, .tier-btn, #diffTabs button, #tabs button')].map(el => ({
      tag: el.tagName, cls: el.className, id: el.id, text: el.textContent.trim(),
    }));
    const allButtons = [...document.querySelectorAll('#title button')].map(el => ({
      cls: el.className, id: el.id, text: el.textContent.trim(), dataset: { ...el.dataset },
    }));
    return { snareKeys, compiled, tabs, allButtons, titleHtmlLen: titleHtml.length };
  });

  await page.screenshot({ path: path.join(OUT, 'inspect-title.png') });

  // Also grab full DOM structure of #title, #game, #result (just element tags/ids/classes)
  const domOutline = await page.evaluate(() => {
    function walk(el, depth = 0) {
      if (depth > 4) return null;
      return {
        tag: el.tagName,
        id: el.id || undefined,
        cls: el.className && typeof el.className === 'string' ? el.className : undefined,
        text: el.children.length === 0 ? el.textContent.trim().slice(0, 60) : undefined,
        children: [...el.children].map(c => walk(c, depth + 1)).filter(Boolean),
      };
    }
    return {
      title: walk(document.getElementById('title')),
      game: walk(document.getElementById('game')),
      result: walk(document.getElementById('result')),
    };
  });

  fs.writeFileSync(path.join(OUT, 'inspect.json'), JSON.stringify({ info, domOutline, errs }, null, 2));
  console.log('Compiled count:', info.compiled.length, 'Errors:', errs.length);
  console.log('Stages:', info.compiled.map(c => `${c.idx}:${c.id}(${c.name}, ${c.nBars}B, bpm=${c.bpm})`).join(', '));
  console.log('Buttons on title:', JSON.stringify(info.allButtons));
  await browser.close();
})();
