// OfflineAudioContext で realtime.js と同じ出口（preGain 0.25 -> WaveShaper）を通して
// BGM・スネア・合成音を書き出し、ピークが 0 dBFS 以内か、丸め後の聞こえが落ちていないかを測る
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
    const resetRng = () => { state = 1066; };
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
      let over07 = 0;
      let sumSq = 0;
      for (let i = 0; i < arr.length; i++) {
        const a = Math.abs(arr[i]);
        if (a > peak) peak = a;
        if (a >= 1.0) clip++;
        if (a > 0.7) over07++;
        sumSq += arr[i] * arr[i];
      }
      return {
        peak: +peak.toFixed(5),
        peakDbfs: +(20 * Math.log10(peak + 1e-12)).toFixed(2),
        clipSamples: clip,
        over07Samples: over07,
        rmsDbfs: +(10 * Math.log10(sumSq / arr.length + 1e-12)).toFixed(2),
      };
    };

    // js/realtime.js の output() と同一の出口ノード
    const buildOutput = (ctx, snare) => {
      const pre = ctx.createGain();
      pre.gain.value = 0.25;
      const ws = ctx.createWaveShaper();
      const n = 4097;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1) * 2 - 1) * 4;
        const a = Math.abs(x);
        curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
      }
      ws.curve = curve;
      pre.connect(ws).connect(ctx.destination);
      if (snare) {
        snare.out.disconnect();
        snare.out.connect(pre);
      }
      return pre;
    };

    const renderStereo = async (sec, fn) => {
      resetRng();
      const ctx = new OfflineAudioContext(2, Math.ceil(sr * sec), sr);
      fn(ctx);
      const b = await ctx.startRendering();
      const L = b.getChannelData(0), R = b.getChannelData(1);
      const m = new Float32Array(L.length);
      for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) / 2;
      return { L, R, m };
    };

    const renderMusicAllBars = (ctx, dest, ch, t0, snareCb) => {
      const m = new RtMusic(ctx, dest, ch, t0, snareCb);
      clearInterval(m.timer);
      m.timer = null;
      while (m.bar < ch.bars) m.putBar(m.bar++);
      return m;
    };

    const addPlayerHits = (ctx, s, ch, t0) => {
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
    };

    // 発音時刻の格子ズレ記録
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

      // 1. BGM のみ（WaveShaper 出口経由）+ 格子チェック
      starts.length = 0;
      const bgmOnly = await renderStereo(sec, (ctx) => {
        const pre = buildOutput(ctx, null);
        renderMusicAllBars(ctx, pre, ch, t0, () => {});
      });
      const errs16 = starts.map((t) => {
        const idx = (t - t0) / s16;
        return (idx - Math.round(idx)) * s16 * 1000;
      });
      const maxAbsErrMs = errs16.length ? Math.max(...errs16.map(Math.abs)) : 0;
      const offGrid = errs16.filter((e) => Math.abs(e) >= 0.01);

      // 2. BGM + 音楽側 flam 前打音（WaveShaper 出口経由）
      const bgmWithGrace = await renderStereo(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        const pre = buildOutput(ctx, s);
        renderMusicAllBars(ctx, pre, ch, t0, (t, v) => s.hit(t, v));
      });

      // 3. プレイヤーのスネアのみ（WaveShaper 出口経由）
      const snareOnly = await renderStereo(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        buildOutput(ctx, s);
        ch.notes.forEach((n) => s.hit(t0 + n.ms / 1000, n.vel, s.bus, n.accent));
      });

      // 4. プレイヤーのスネアのみ（比較用：出口丸め前）
      const snarePre = await renderStereo(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        ch.notes.forEach((n) => s.hit(t0 + n.ms / 1000, n.vel, s.bus, n.accent));
      });

      // 5. 合成音（実際の経路：WaveShaper 出口経由）
      const combined = await renderStereo(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        const pre = buildOutput(ctx, s);
        renderMusicAllBars(ctx, pre, ch, t0, (t, v) => s.hit(t, v));
        addPlayerHits(ctx, s, ch, t0);
      });

      // 6. 合成音（比較用：WaveShaper なし素通し）
      const combinedPre = await renderStereo(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        renderMusicAllBars(ctx, ctx.destination, ch, t0, (t, v) => s.hit(t, v));
        addPlayerHits(ctx, s, ch, t0);
      });

      // 7. 合成音の中でのスネア実効寄与（WaveShaper通過後 combined - bgmWithGrace）
      const snareInMix = new Float32Array(combined.m.length);
      for (let i = 0; i < snareInMix.length; i++) snareInMix[i] = combined.m[i] - bgmWithGrace.m[i];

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
          snarePre: { L: statsOf(snarePre.L), R: statsOf(snarePre.R), mono: statsOf(snarePre.m) },
          combined: { L: statsOf(combined.L), R: statsOf(combined.R), mono: statsOf(combined.m) },
          combinedPre: { L: statsOf(combinedPre.L), R: statsOf(combinedPre.R), mono: statsOf(combinedPre.m) },
        },
      };

      files[`${tr.id}.bgm.wav`] = encodeWavMono(bgmOnly.m);
      files[`${tr.id}.bgm_grace.wav`] = encodeWavMono(bgmWithGrace.m);
      files[`${tr.id}.snare.wav`] = encodeWavMono(snareOnly.m);
      files[`${tr.id}.snare_pre.wav`] = encodeWavMono(snarePre.m);
      files[`${tr.id}.snare_mix.wav`] = encodeWavMono(snareInMix);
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
    console.log(id, 'combined.L:', m.audioStats.combined.L, 'combined.R:', m.audioStats.combined.R, 'combinedPre.L:', m.audioStats.combinedPre.L);
  }
  console.log('errors:', errs.length ? errs : 'none');
  await browser.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
