import { Snare } from './audio.js';
import { connectFeelAudio, feelTap, resetFeel } from './feel.js';
import { TRACK, PRACTICE, BEAT_MS, BEAT_PX, compileTrack, buildPath, posAt } from './rtchart.js';
import { RtJudge } from './rtjudge.js';
import { RtMusic } from './rtmusic.js';

const $ = (id) => document.getElementById(id);
const audio = new Snare();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const COL = { exact: '#3DDC84', off: '#FFB020', miss: '#FF453A', extra: '#38BDF8', text: '#F4F0DE', accent: '#FF5738', dim: '#4A4E48' };
let run = null; let lastTrack = TRACK; let starting = false;

const show = (id) => document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
PRACTICE.forEach((p) => {
  const b = document.createElement('button'); b.textContent = p.name; b.title = p.line; b.addEventListener('click', () => start(p)); $('rtPractice').append(b);
});
$('rtStart').addEventListener('click', () => start(TRACK));
$('rtRetry').addEventListener('click', () => start(lastTrack));
for (const id of ['rtQuit', 'rtHome', 'rtMenuBtn']) $(id).addEventListener('click', menu);
function menu() { stopRun(); show('rtMenu'); }
function stopRun() { if (run) { run.music.stop(); run.dead = true; run = null; } resetFeel(); }
// 画面が隠れたら曲の時間とずれるので、その回はやめる
document.addEventListener('visibilitychange', () => { if (document.hidden && run) menu(); });

async function start(tr) {
  if (starting) return;
  starting = true;
  try {
    stopRun(); lastTrack = tr; await audio.unlock();
    const ch = compileTrack(tr); const t0 = audio.ctx.currentTime + 0.25;
    connectFeelAudio({ ctx: audio.ctx, dest: audio.bus });
    run = { ch, pts: buildPath(ch), t0, lat: audio.latency(), judge: new RtJudge(ch.notes), taps: [], fx: [], shake: 0, section: -1,
      music: new RtMusic(audio.ctx, output(), ch, t0, (t, v) => audio.hit(t, v)) };
    $('rtCombo').textContent = ''; $('rtVerdict').textContent = '';
    show('rtPlay'); sizeCanvas(); requestAnimationFrame(frame);
  } finally { starting = false; }
}
// 出口：スネアと音楽の合計を、遅れを足さずに 0 dBFS の内側へ丸める（-3 dB までは素通し）
let master = null;
function output() {
  if (master) return master;
  const c = audio.ctx; const pre = c.createGain(); pre.gain.value = 0.25; // 4倍（+12 dB）までを受ける
  const ws = c.createWaveShaper(); const n = 4097; const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 4; const a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); }
  ws.curve = curve; pre.connect(ws).connect(c.destination);
  audio.out.disconnect(); audio.out.connect(pre); master = pre;
  return master;
}
const nowMs = (r, at = audio.ctx.currentTime) => (at - r.t0 - r.lat) * 1000;

// ---- 入力：画面のどこでも。押した瞬間の時刻（timeStamp）で判定する
$('rtPlay').addEventListener('pointerdown', (e) => {
  if (e.target.closest('button') || !run) return;
  e.preventDefault();
  hit(Math.max(0, Math.min(60, performance.now() - e.timeStamp)));
});
$('rtPlay').addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => { if (e.code === 'Space' && run && !e.repeat) { e.preventDefault(); hit(0); } });

function hit(ageMs) {
  const r = run;
  if (audio.ctx.state !== 'running') audio.ctx.resume();
  const ms = nowMs(r) - ageMs;
  // 曲の頭の、音を待つ2小節は自由に叩ける（数えない）
  const first = r.ch.notes[0];
  const free = ms < first.ms - Math.max(first.early, BEAT_MS);
  const res = free ? { verdict: 'free', note: -1, deltaMs: null } : r.judge.tap(ms);
  const n = r.ch.notes[res.note];
  const vel = n ? n.vel : 0.5;
  audio.hit(audio.ctx.currentTime, vel, audio.bus, !!(n && n.accent));
  r.taps.push({ ms, ...res });
  if (!free) feelTap({ verdict: res.verdict, deltaMs: res.deltaMs, vel, ghost: false, accent: !!(n && n.accent) }, false);
  const layer = document.querySelector(`#rtPad .impact.${n && n.accent ? 'accent' : 'normal'}`);
  layer.animate([{ opacity: n ? 0.95 : 0.45 }, { opacity: 0 }], { duration: 190, easing: 'ease-out' });
  if (!free) {
    const at = posAt(r.pts, n ? n.beat : ms / BEAT_MS);
    r.fx.push({ x: at.x, y: at.y, t: ms, kind: res.verdict, accent: !!(n && n.accent) });
    verdict(res.verdict, res.deltaMs);
    $('rtCombo').textContent = r.judge.combo > 1 ? r.judge.combo : '';
  }
}
function verdict(v, d) {
  const el = $('rtVerdict');
  el.textContent = v === 'exact' ? 'EXACT' : v === 'off' ? (d < 0 ? 'EARLY' : 'LATE') : v === 'miss' ? 'MISS' : 'EXTRA';
  el.getAnimations().forEach((a) => a.cancel());
  el.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], { duration: 420, fill: 'forwards' });
}

// ---- 描画
const cv = $('rtCanvas'); const g = cv.getContext('2d'); let W = 0; let H = 0;
function sizeCanvas() {
  const b = cv.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1);
  // 高さ0になる枠取り直しを避けるため、表示中だけ測る
  if (!b.width || !b.height) return;
  W = b.width; H = b.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', sizeCanvas);

function frame() {
  const r = run;
  if (!r || r.dead) return;
  if (nowMs(r) < 0) r.lat = audio.latency();
  const ms = nowMs(r); const beat = ms / BEAT_MS;
  const missed = r.judge.sweep(ms);
  missed.forEach((i) => { const n = r.ch.notes[i]; const p = posAt(r.pts, n.beat); r.fx.push({ x: p.x, y: p.y, t: ms, kind: 'miss' }); });
  if (missed.length) { verdict('miss'); $('rtCombo').textContent = ''; r.shake = ms; }
  const bar = Math.floor(beat / 4); let si = r.ch.sections.findIndex((s) => bar < s.bar + s.bars);
  if (si < 0) si = r.ch.sections.length - 1;
  if (si !== r.section) { r.section = si; $('rtSection').textContent = r.ch.sections[si].name; }
  $('rtProg').style.transform = `scaleX(${Math.max(0, Math.min(1, ms / r.ch.durMs))})`;
  draw(r, ms, beat, si);
  if (ms > r.ch.durMs + 250) { finish(r); return; }
  requestAnimationFrame(frame);
}

function draw(r, ms, beat, si) {
  const { pts, ch } = r; const ball = posAt(pts, beat);
  // カメラ：少し先までの道の平均を追う（折れるたびに揺れない）
  let cx = 0; for (let k = 0; k < 13; k++) cx += posAt(pts, beat - 0.8 + k * 0.4).x; cx /= 13;
  const oy = H * 0.74; const sx = (p) => W / 2 + p.x - cx; const sy = (p) => oy + p.y - ball.y;
  const frac = beat - Math.floor(beat); const pulse = beat >= 0 && !reduced.matches ? Math.max(0, 1 - frac * 3) : 0;
  const heat = Math.min(1, r.judge.combo / 24);
  const music = ch.sections[si].music;
  g.fillStyle = '#121120'; g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(W / 2, oy, 10, W / 2, oy, H * 0.9);
  const glow = 0.12 + heat * 0.3 + (music.kick ? pulse * 0.14 : 0);
  gr.addColorStop(0, `rgba(255,45,130,${glow})`); gr.addColorStop(1, 'rgba(30,50,255,0.06)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);

  const lo = beat - 2.2; const hi = beat + (oy + 40) / (BEAT_PX * Math.SQRT1_2);
  // 道
  g.lineJoin = 'round'; g.lineCap = 'round';
  const line = (from, to, color, w) => {
    g.beginPath(); const a = posAt(pts, from); g.moveTo(sx(a), sy(a));
    for (const p of pts) if (p.beat > from && p.beat < to) g.lineTo(sx(p), sy(p));
    const b = posAt(pts, to); g.lineTo(sx(b), sy(b)); g.strokeStyle = color; g.lineWidth = w; g.stroke();
  };
  line(lo, hi, '#3b3d58', 15); line(lo, hi, '#23243a', 10);
  if (beat > 0) line(Math.max(0, lo), beat, 'rgba(255,87,56,.75)', 5);
  // 拍の目印：道を横切る短い線（小節の頭は太い。打がある拍は打の丸が目印になるので描かない）
  const hitBeats = new Set(ch.notes.map((n) => n.beat));
  for (let b = Math.max(0, Math.ceil(lo)); b <= hi; b++) {
    if (hitBeats.has(b)) continue;
    const p = posAt(pts, b); const q = posAt(pts, b + 0.01); const dx = q.x >= p.x ? 1 : -1; const len = b % 4 === 0 ? 8 : 5;
    const x = sx(p); const y = sy(p); g.beginPath(); g.moveTo(x - len * 0.7, y - dx * len * 0.7); g.lineTo(x + len * 0.7, y + dx * len * 0.7);
    g.strokeStyle = b % 4 === 0 ? '#b9b6d6' : '#6d6e90'; g.lineWidth = b % 4 === 0 ? 3 : 2; g.stroke();
  }
  // 打の位置
  for (const n of ch.notes) {
    if (n.beat < lo || n.beat > hi) continue;
    const p = posAt(pts, n.beat); const x = sx(p); const y = sy(p); const res = r.judge.res[n.i];
    const dense = Math.min(n.beat - (ch.notes[n.i - 1]?.beat ?? -9), (ch.notes[n.i + 1]?.beat ?? 1e9) - n.beat) < 0.3;
    const rad = n.accent ? (dense ? 9 : 11) : dense ? 5.5 : 7.5;
    g.beginPath(); g.arc(x, y, rad, 0, 7);
    g.fillStyle = res ? COL[res.status] : n.accent ? COL.accent : COL.text; g.globalAlpha = res ? 0.65 : 1; g.fill(); g.globalAlpha = 1;
    if (n.flam && !res) { g.beginPath(); g.arc(x, y, rad + 4, 0, 7); g.strokeStyle = COL.accent; g.lineWidth = 2; g.stroke(); }
  }
  // 次の打に寄ってくる輪
  const nx = ch.notes.find((n) => !r.judge.res[n.i] && n.ms > ms - 60);
  if (nx && nx.beat - beat < 1) {
    const p = posAt(pts, nx.beat); g.beginPath(); g.arc(sx(p), sy(p), 13 + Math.max(0, nx.beat - beat) * 34, 0, 7);
    g.strokeStyle = 'rgba(244,240,222,.75)'; g.lineWidth = 2; g.stroke();
  }
  // 叩いた跡
  r.fx = r.fx.filter((f) => ms - f.t < 420);
  for (const f of r.fx) {
    const k = Math.max(0, (ms - f.t) / 420); g.globalAlpha = 1 - k; g.strokeStyle = COL[f.kind]; g.lineWidth = f.accent ? 5 : 3;
    const x = sx(f); const y = sy(f);
    if (f.kind === 'miss') { const q = 8; g.beginPath(); g.moveTo(x - q, y - q); g.lineTo(x + q, y + q); g.moveTo(x + q, y - q); g.lineTo(x - q, y + q); g.stroke(); }
    else { g.beginPath(); g.arc(x, y, 10 + k * (f.accent ? 46 : 30), 0, 7); g.stroke(); }
    g.globalAlpha = 1;
  }
  // 光（ガイド）
  const bx = sx(ball); const by = sy(ball); const br = 9 + pulse * 2.5;
  g.beginPath(); g.arc(bx, by, br + 7, 0, 7); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill();
  g.beginPath(); g.arc(bx, by, br, 0, 7); g.fillStyle = '#fff'; g.fill();
  // 曲の頭：最初の打までの拍数
  const first = ch.notes[0].beat;
  if (beat < first - 0.5) {
    const left = Math.ceil(first - beat); g.fillStyle = COL.text; g.textAlign = 'center';
    if (left <= 4) { g.font = '900 64px "Barlow Condensed", sans-serif'; g.fillText(String(left), W / 2, H * 0.3); }
    else { g.font = '700 15px "IBM Plex Mono", monospace'; g.fillText('光が角に来たら叩く', W / 2, H * 0.3); }
  }
}

// ---- 結果
function finish(r) {
  const out = r.judge.finish();
  r.music.fade(0.6); r.dead = true; run = null; resetFeel();
  window.__rt.last = { ...out, id: r.ch.id, results: r.judge.res, taps: r.taps };
  $('rtResName').textContent = r.ch.name; $('rtScore').textContent = out.score;
  const c = out.counts;
  $('rtCounts').innerHTML = [['EXACT', c.exact], ['OFF', c.off], ['MISS', c.miss], ['EXTRA', c.extra], ['COMBO', out.maxCombo]].map(([k, v]) => `<span><b>${v}</b>${k}</span>`).join('');
  $('rtMean').textContent = out.mean == null ? '' : `ずれの平均 ${out.mean > 0 ? '+' : ''}${out.mean.toFixed(0)} ms（${Math.abs(out.mean) < 8 ? 'ほぼ真ん中' : out.mean < 0 ? '早め' : '遅め'}）`;
  $('rtSecs').innerHTML = r.ch.sections.map((s, i) => {
    const ns = r.ch.notes.filter((n) => n.section === i); if (!ns.length) return '';
    const p = Math.round(ns.reduce((a, n) => a + ({ exact: 100, off: 50 }[r.judge.res[n.i].status] || 0), 0) / ns.length);
    return `<div><span>${s.name}</span><i><u style="width:${p}%"></u></i><span>${p}%</span></div>`;
  }).join('');
  show('rtResult'); hist(out.deltas);
}
function hist(ds) {
  const c = $('rtHist'); const b = c.getBoundingClientRect(); c.width = b.width * 2; c.height = b.height * 2;
  const h = c.getContext('2d'); h.scale(2, 2); const bins = new Array(36).fill(0);
  ds.forEach((d) => bins[Math.max(0, Math.min(35, Math.floor((d + 90) / 5)))]++);
  const top = Math.max(1, ...bins); const w = b.width / 36;
  bins.forEach((v, i) => { const d = i * 5 - 87.5; h.fillStyle = Math.abs(d) <= 35 ? COL.exact : COL.off; h.fillRect(i * w + 1, (b.height - 14) * (1 - v / top), w - 2, (b.height - 14) * v / top); });
  h.fillStyle = '#A5A396'; h.font = '11px monospace'; h.fillText('早い', 0, b.height - 2); h.textAlign = 'center'; h.fillText('ぴったり', b.width / 2, b.height - 2); h.textAlign = 'right'; h.fillText('遅い', b.width, b.height - 2);
}
// 実プレイの自動確認用（遊びには使わない）
window.__rt = { last: null, get notes() { return run && run.ch.notes; }, now: () => (run ? nowMs(run) : null) };
