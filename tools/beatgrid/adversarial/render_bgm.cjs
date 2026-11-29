// Render only the repository's code-composed BGM in an isolated browser.
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

const root = resolve(__dirname, '../../..');
const sources = ['bgm.js', 'scenebgm.js'];

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('**/*', (route) => {
      const name = new URL(route.request().url()).pathname.slice(1);
      if (name === '' && route.request().url() === 'https://bgm.test/') {
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
      }
      if (sources.includes(name) && route.request().url() === 'https://bgm.test/' + name) {
        return route.fulfill({ contentType: 'text/javascript', body: readFileSync(resolve(root, 'js', name)) });
      }
      return route.abort();
    });
    await page.goto('https://bgm.test/');
    for (const [name, bpm, bars, rim] of [
      ['bossa', 120, 16, true], ['bossa-no-rim', 120, 16, false],
      ['super', 112, 12, false], ['club', 124, 12, false], ['gyudon', 84, 8, false],
    ]) {
      const data = await page.evaluate(async ({ name, bpm, bars, rim }) => {
        const { cafeBossa } = await import('/bgm.js');
        const { SCENE_BGM } = await import('/scenebgm.js');
        let state = 1066;
        Math.random = () => {
          state = (Math.imul(1664525, state) + 1013904223) >>> 0;
          return state / 2 ** 32;
        };
        const sr = 44100;
        const ctx = new OfflineAudioContext(1, Math.ceil(sr * (bars * 4 * 60 / bpm + 0.1)), sr);
        const bgm = name.startsWith('bossa') ? cafeBossa : SCENE_BGM[name];
        bgm.play(ctx, ctx.destination, 0, { bpm, bars, rim });
        const audio = (await ctx.startRendering()).getChannelData(0);
        const bytes = new Uint8Array(audio.buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        return btoa(binary);
      }, { name, bpm, bars, rim });
      writeFileSync(`${name}.f32`, Buffer.from(data, 'base64'));
      console.error(`Rendered ${name} (${bpm} BPM, ${bars} bars)`);
    }
    console.error(`Chromium ${browser.version()}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
