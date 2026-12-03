// OfflineAudioContext で realtime.js と同じ経路で BGM・スネア・合成音を書き出し、発音時刻の格子ズレも測る
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('/tmp/claude-1000/-home-sho/412ece41-7086-447a-b5cd-478fbd2e9c3a/scratchpad/pw/node_modules/playwright');

const root = resolve(__dirname, '../..');
const out = resolve(__dirname, 'audio');
mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));

  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.host !== 'rt.test') return route.abort();
    if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    try {
      return route.fulfill({ contentType: 'text/javascript', body: readFileSync(resolve(root, '.' + u.pathname)) });
    } catch (e) {
      return route.abort();
    }
  });

  await page.goto('https://rt.test/');
  const res = await page.evaluate(async () => {
    const { Snare } = await import('/js/audio.js');
    const { TRACK, PRACTICE, BPM, compileTrack } = await import('/js/rtchart.js');
    const { RtMusic } = await import('/js/rtmusic.js');

    let state = 1066;
    Math.random = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 2 ** 32;
    };

    const sr = 44100;
    const encodeWavMono = (m) => {
      const n = m.length;
      const dv = new DataView(new ArrayBuffer(44 + n * 2));
      const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt ');
      dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true);
      dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
      w(36, 'data'); dv.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, m[i])) * 32767, true);
      let s = '';
      const u8 = new Uint8Array(dv.buffer);
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return btoa(s);
    };

    const statsOf = (arr) => {
      let peak = 0;
      let clip = 0;
      let sumSq = 0;
      for (let i = 0; i < arr.length; i++) {
        const a = Math.abs(arr[i]);
        if (a > peak) peak = a;
        if (a >= 1.0) clip++;
        sumSq += arr[i] * arr[i];
      }
      return {
        peak: +peak.toFixed(5),
        peakDbfs: +(20 * Math.log10(peak + 1e-12)).toFixed(2),
        clipSamples: clip,
        rmsDbfs: +(10 * Math.log10(sumSq / arr.length + 1e-12)).toFixed(2),
      };
    };

    const renderStereo = async (sec, fn) => {
      const ctx = new OfflineAudioContext(2, Math.ceil(sr * sec), sr);
      fn(ctx);
      const b = await ctx.startRendering();
      const L = b.getChannelData(0), R = b.getChannelData(1);
      const m = new Float32Array(L.length);
      for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) / 2;
      return { L, R, m };
    };

    const renderMusicAllBars = (ctx, ch, t0, snareCb) => {
      const m = new RtMusic(ctx, ctx.destination, ch, t0, snareCb);
      clearInterval(m.timer);
      m.timer = null;
      while (m.bar < ch.bars) m.putBar(m.bar++);
      return m;
    };

    // 1. 発音時刻の格子ズレ記録 (RtMusic のみ、flam 前打音は別カウント)
    const starts = [];
    const protos = [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype, OscillatorNode.prototype]
      .filter((p) => Object.hasOwn(p, 'start'));
    const origs = protos.map((p) => p.start);
    protos.forEach((p, i) => {
      p.start = function (t = 0, ...rest) {
        if (!this.__rec) { this.__rec = 1; starts.push(t); }
        return origs[i].call(this, t, ...rest);
      };
    });

    const files = {};
    const meta = {};
    const grid = {};
    const t0 = 0.5;
    const beat = 60 / BPM;
    const s16 = beat / 4;

    for (const tr of [TRACK, ...PRACTICE]) {
      const ch = compileTrack(tr);
      const sec = ch.durMs / 1000 + 2.0;

      // BGM のみ（flam 前打音なし）+ 格子チェック
      starts.length = 0;
      const bgmOnly = await renderStereo(sec, (ctx) => {
        renderMusicAllBars(ctx, ch, t0, () => {});
      });
      const errs16 = starts.map((t) => {
        const idx = (t - t0) / s16;
        return (idx - Math.round(idx)) * s16 * 1000;
      });
      const maxAbsErrMs = errs16.length ? Math.max(...errs16.map(Math.abs)) : 0;
      const offGrid = errs16.filter((e) => Math.abs(e) >= 0.01);

      // BGM + 音楽側 flam 前打音（実プレイ時の音楽側の全音）
      const bgmWithGrace = await renderStereo(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        renderMusicAllBars(ctx, ch, t0, (t, v) => s.hit(t, v));
      });

      // プレイヤーのスネアのみ（全打ジャスト）
      const snareOnly = await renderStereo(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        ch.notes.forEach((n) => s.hit(t0 + n.ms / 1000, n.vel, s.bus, n.accent));
      });

      // 合成音（BGM + flam 前打音 + プレイヤースネア + feelTap 相当の胴鳴り）
      const combined = await renderStereo(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        renderMusicAllBars(ctx, ch, t0, (t, v) => s.hit(t, v));
        // feel.js の buffer 作成＆EXACT 音と同等
        const shell = ctx.createBuffer(1, Math.ceil(sr * 0.075), sr);
        const sd = shell.getChannelData(0);
        const ramp = sr * 0.002;
        for (let i = 0; i < sd.length; i++) {
          const tt = i / sr;
          const body = Math.sin(2 * Math.PI * 155 * tt) * Math.exp(-tt / 0.014);
          const over = 0.35 * Math.sin(2 * Math.PI * 418 * tt) * Math.exp(-tt / 0.008);
          const env = Math.min(1, i / ramp, (sd.length - 1 - i) / ramp);
          sd[i] = (body + over) * env;
        }
        ch.notes.forEach((n, idx) => {
          const t = t0 + n.ms / 1000;
          s.hit(t, n.vel, s.bus, n.accent);
          const src = ctx.createBufferSource();
          const g = ctx.createGain();
          src.buffer = shell;
          const level = idx >= 3 ? 0.23 : 0.19;
          g.gain.value = level * 0.7 * (n.vel ** 1.35);
          src.connect(g).connect(s.bus);
          src.start(t);
        });
      });

      grid[tr.id] = {
        totalStarts: starts.length,
        maxAbsErrMs: +maxAbsErrMs.toFixed(6),
        offGridCount: offGrid.length,
      };
      meta[tr.id] = {
        id: tr.id,
        name: tr.name,
        t0,
        bpm: BPM,
        bars: ch.bars,
        durMs: ch.durMs,
        sections: ch.sections,
        notes: ch.notes,
        audioStats: {
          bgmOnly: { L: statsOf(bgmOnly.L), R: statsOf(bgmOnly.R), mono: statsOf(bgmOnly.m) },
          bgmWithGrace: { L: statsOf(bgmWithGrace.L), R: statsOf(bgmWithGrace.R), mono: statsOf(bgmWithGrace.m) },
          snareOnly: { L: statsOf(snareOnly.L), R: statsOf(snareOnly.R), mono: statsOf(snareOnly.m) },
          combined: { L: statsOf(combined.L), R: statsOf(combined.R), mono: statsOf(combined.m) },
        },
      };

      files[`${tr.id}.bgm.wav`] = encodeWavMono(bgmOnly.m);
      files[`${tr.id}.bgm_grace.wav`] = encodeWavMono(bgmWithGrace.m);
      files[`${tr.id}.snare.wav`] = encodeWavMono(snareOnly.m);
      files[`${tr.id}.combined.wav`] = encodeWavMono(combined.m);
    }

    protos.forEach((p, i) => { p.start = origs[i]; });
    return { files, meta, grid };
  });

  for (const [k, v] of Object.entries(res.files)) writeFileSync(resolve(out, k), Buffer.from(v, 'base64'));
  writeFileSync(resolve(out, 'rt_meta.json'), JSON.stringify(res.meta, null, 2));
  writeFileSync(resolve(out, 'rt_grid.json'), JSON.stringify(res.grid, null, 2));
  console.log('grid:', JSON.stringify(res.grid));
  for (const [id, m] of Object.entries(res.meta)) {
    console.log(id, 'stats:', JSON.stringify(m.audioStats));
  }
  console.log('errors:', errs.length ? errs : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
