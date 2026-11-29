// Invoked by run.py in its temporary directory with the generated MP3 fixtures.
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('**/*', (route) => route.abort());
    const audioSource = readFileSync(resolve(__dirname, '../../../js/audio.js'));
    const audioModule = 'data:text/javascript;base64,' + audioSource.toString('base64');
    const impulse = await page.evaluate(async (url) => {
      const { Snare } = await import(url);
      const sampleRate = 48000;
      const run = async (throughSnare) => {
        const ctx = new OfflineAudioContext(1, sampleRate, sampleRate);
        const signal = ctx.createBufferSource();
        signal.buffer = ctx.createBuffer(1, 1, sampleRate);
        signal.buffer.getChannelData(0)[0] = 1;
        if (throughSnare) {
          const snare = new Snare();
          snare.ctx = ctx;
          snare.build();
          signal.connect(snare.bus);
        } else {
          signal.connect(ctx.destination);
        }
        signal.start(0.1);
        const rendered = (await ctx.startRendering()).getChannelData(0);
        return rendered.findIndex((sample) => Math.abs(sample) >= 1e-4) - 4800;
      };
      return { direct: await run(false), bus: await run(true) };
    }, audioModule);
    console.log(`Chromium ${browser.version()}, 48 kHz impulse lag in samples: ${JSON.stringify(impulse)}`);

    for (const name of ['gapless', 'no-xing']) {
      const mp3 = readFileSync(`${name}.mp3`).toString('base64');
      const decoded = await page.evaluate(async (encoded) => {
        const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
        const ctx = new OfflineAudioContext(1, 1, 44100);
        const buffer = await ctx.decodeAudioData(bytes.buffer);
        const mono = buffer.getChannelData(0);
        const raw = new Uint8Array(mono.buffer, mono.byteOffset, mono.byteLength);
        let binary = '';
        for (let i = 0; i < raw.length; i += 0x8000) {
          binary += String.fromCharCode(...raw.subarray(i, i + 0x8000));
        }
        return btoa(binary);
      }, mp3);
      writeFileSync(`${name}.f32`, Buffer.from(decoded, 'base64'));
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
