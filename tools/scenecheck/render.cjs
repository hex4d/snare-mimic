// 場面のステージを、ゲームと同じ経路・同じ時刻の関係でオフラインに書き出す（制作手順 1′ と 3(e)）。
//   node tools/scenecheck/render.cjs 出力フォルダ [ステージid ...]
// 出すもの：<id>.bgm.wav（BGM だけ）、<id>.snare.wav（お手本の打音だけ。プレイの区間の位置）、<id>.units.json、
//           loop-<場面>.wav（BGM を 16 小節、格子の確かめ用）。BGM はコンプレッサーを通さず、打音は通す（js/game.js と同じ）。
// 時刻：BGM はカウントの頭（0.5 秒）から 3＋2×小節数 の小節を鳴らし、プレイの区間は 2＋小節数 小節目から（js/game.js の schedule）。
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');
const root = resolve(__dirname, '../..');
const out = resolve(process.argv[2] || 'scenecheck-out'); mkdirSync(out, { recursive: true });
const only = process.argv.slice(3);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.host !== 'scene.test') return route.abort();
    if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    try { return route.fulfill({ contentType: 'text/javascript', body: readFileSync(resolve(root, '.' + u.pathname)) }); }
    catch (e) { return route.abort(); }
  });
  await page.goto('https://scene.test/');
  const res = await page.evaluate(async (only) => {
    const { Snare } = await import('/js/audio.js');
    const { compile } = await import('/js/phrases.js');
    const { SCENES, SCENE_STAGES } = await import('/js/scenes.js');
    const { SCENE_BGM } = await import('/js/scenebgm.js');
    let state = 1066; Math.random = () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 2 ** 32; };
    const sr = 44100;
    const wav = (m) => {
      const n = m.length; const dv = new DataView(new ArrayBuffer(44 + n * 2));
      const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, m[i])) * 32767, true);
      let s = ''; const u8 = new Uint8Array(dv.buffer); for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s);
    };
    const render = async (sec, fn) => {
      const ctx = new OfflineAudioContext(2, Math.ceil(sr * sec), sr); fn(ctx);
      const b = await ctx.startRendering(); const L = b.getChannelData(0), R = b.getChannelData(1);
      const m = new Float32Array(L.length); for (let i = 0; i < L.length; i++) m[i] = (L[i] + R[i]) / 2; return m;
    };
    const files = {}; const meta = {};
    // 1′：BGM のコードが音を置いた時刻（AudioScheduledSourceNode.start の時刻）を全部記録し、格子からの差を見る。
    // 格子は 16 分と 8 分 3 連の和（1 拍の 12 等分）。弦ずらし（ギター 7 ms・鍵盤 12 ms 刻み）はわざとの差として別に数える
    const starts = [];
    // AudioBufferSourceNode（ノイズ・ハット）は自分の start を持つので、両方を記録する
    const protos = [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype, OscillatorNode.prototype].filter((p) => Object.hasOwn(p, 'start'));
    const origs = protos.map((p) => p.start);
    protos.forEach((p, i) => { p.start = function (t = 0, ...rest) { if (!this.__rec) { this.__rec = 1; starts.push(t); } return origs[i].call(this, t, ...rest); }; });
    const codegrid = {};
    for (const sc of SCENES) {
      starts.length = 0; const beat = 60 / sc.bpm; const t0 = 0.5;
      await render(8 * 4 * beat + 1, (ctx) => SCENE_BGM[sc.bgm].play(ctx, ctx.destination, t0, { bpm: sc.bpm, bars: 8 }));
      const off = starts.map((t) => { const x = (t - t0) / (beat / 12); return (x - Math.round(x)) * (beat / 12) * 1000; });
      const on = off.filter((o) => Math.abs(o) < 0.01).length;
      const spread = off.filter((o) => Math.abs(o) >= 0.01).map((o) => Math.round(o * 10) / 10);
      const hist = {}; spread.forEach((o) => { hist[o] = (hist[o] || 0) + 1; });
      const pos = {}; starts.forEach((t) => { const x = Math.round((t - t0) / (beat / 12)) % 12; pos[x] = (pos[x] || 0) + 1; });
      codegrid[sc.id] = { bgm: sc.bgm, bpm: sc.bpm, starts: starts.length, on_grid: on, off_grid_ms: hist, by_12th_of_beat: pos };
    }
    protos.forEach((p, i) => { p.start = origs[i]; });
    for (const sc of SCENES) {
      const bar = 4 * 60 / sc.bpm;
      files[`loop-${sc.id}.wav`] = wav(await render(16 * bar + 1, (ctx) => SCENE_BGM[sc.id].play(ctx, ctx.destination, 0.5, { bpm: sc.bpm, bars: 16 })));
    }
    for (const st of SCENE_STAGES) {
      if (only.length && !only.includes(st.id)) continue;
      const ph = compile(st); const bar = 4 * 60 / ph.bpm;
      const bars = 3 + 2 * ph.nBars; const sec = bars * bar + 1.5;
      const play = 0.5 + (2 + ph.nBars) * bar;
      files[`${st.id}.bgm.wav`] = wav(await render(sec, (ctx) => {
        const g = ctx.createGain(); g.connect(ctx.destination); SCENE_BGM[ph.bgm].play(ctx, g, 0.5, { bpm: ph.bpm, bars });
      }));
      files[`${st.id}.snare.wav`] = wav(await render(sec, (ctx) => {
        const s = new Snare(); s.ctx = ctx; s.build();
        ph.units.forEach((u) => { u.graces.forEach((g) => s.hit(play + g.ms / 1000, 0.34, s.bus)); s.hit(play + u.ms / 1000, u.vel, s.bus, u.accent); });
      }));
      meta[st.id] = { scene: ph.bgm, bpm: ph.bpm, nBars: ph.nBars, play,
        units: ph.units.map((u) => ({ ms: u.ms, vel: u.vel, accent: !!u.accent, ghost: !!u.ghost, graces: u.graces.length, pos: u.pos,
          early: u.early, late: u.late })) };
    }
    // 音声ファイルのループ（fileLoop）の確かめ：各拍に1サンプルのクリックを置いた 4 小節＋前後の余白の音を作り、
    // 小節頭 0.37 秒・4 小節のループとして 10 小節鳴らす。鳴った位置が格子（t0＋拍×k）とサンプル単位で合うか
    const { fileLoop } = await import('/js/scenebgm.js');
    const loopcheck = {};
    for (const bpm of [112, 124, 84]) {
      const beat = 60 / bpm, bar0 = 0.37, lb = 4;
      const src = new OfflineAudioContext(1, Math.ceil(sr * (bar0 + lb * 4 * beat + 1)), sr).createBuffer(1, Math.ceil(sr * (bar0 + lb * 4 * beat + 1)), sr);
      const d0 = src.getChannelData(0); for (let k = 0; k < lb * 4; k++) d0[Math.round((bar0 + k * beat) * sr)] = k % 4 ? 0.5 : 1;
      const fl = fileLoop({ name: 'check', url: '', bpm, bar0Sec: bar0, loopBars: lb, gain: 1 }); fl.useBuffer(src);
      const t0 = 0.25, bars = 10;
      const m = await render(t0 + bars * 4 * beat + 0.5, (ctx) => fl.play(ctx, ctx.destination, t0, { bpm, bars }));
      const got = []; for (let i = 0; i < m.length; i++) if (Math.abs(m[i]) > 0.2 && !(got.length && i - got[got.length - 1] < 4)) got.push(i); // 小数位置で2サンプルに割れた1打は1つと数える
      const want = Array.from({ length: bars * 4 }, (_, k) => (t0 + k * beat) * sr);
      const err = want.map((w) => Math.min(...got.map((g) => Math.abs(g - w))));
      const extra = got.filter((g) => Math.min(...want.map((w) => Math.abs(g - w))) > 2).map((g) => +(g / sr).toFixed(4));
      loopcheck[bpm] = { clicks: got.length, expected: want.length, max_err_samples: Math.max(...err), extra_s: extra };
    }
    return { files, meta, loopcheck, codegrid };
  }, only);
  for (const [k, v] of Object.entries(res.files)) writeFileSync(resolve(out, k), Buffer.from(v, 'base64'));
  writeFileSync(resolve(out, 'stages.json'), JSON.stringify(res.meta, null, 1));
  console.log('fileLoop', JSON.stringify(res.loopcheck));
  writeFileSync(resolve(out, 'codegrid.json'), JSON.stringify(res.codegrid, null, 1));
  for (const [k, v] of Object.entries(res.codegrid)) console.log('codegrid', k, JSON.stringify(v));
  console.log('ok', Object.keys(res.files).length, 'files', errs.join('|') || 'no page errors', 'Chromium', browser.version());
  await browser.close();
})().catch((e) => { console.error(e); process.exitCode = 1; });
