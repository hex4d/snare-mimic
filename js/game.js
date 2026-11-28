import { STAGES, LEVELS, compile, BAR, PASS_SCORE } from './phrases.js';
import { judge, pickResponse } from './judge.js';
import { Snare } from './audio.js';
import { drawLane, drawMinimap, windowStart, C } from './lane.js';
import { fx } from './fx.js';

const $ = (id) => document.getElementById(id);
const audio = new Snare();
const compiled = STAGES.map(compile);
const N = STAGES.length;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- 進み具合（端末内だけ。読めなくても遊べる）
const KEY = 'snare-mimic-v1';
let progress = { cleared: {}, best: {} };
try { progress = { ...progress, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* 使えない環境 */ }
function save() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* 使えない環境 */ } }

let sel = 0;
let run = null;
let res = null;

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}
const pad2 = (n) => String(n).padStart(2, '0');
// 難易度の中での番号（1 始まり）と、その難易度のステージ数
function inLevel(i) {
  const ph = compiled[i];
  const list = compiled.filter((p) => p.level === ph.level);
  return { n: list.indexOf(ph) + 1, of: list.length, level: LEVELS.find((L) => L.id === ph.level) };
}
function badge(el, i) {
  const ph = compiled[i];
  const { n, of, level } = inLevel(i);
  el.textContent = ph.final ? `FINAL ${level.short} ${pad2(n)} / ${pad2(of)}` : `${level.short} ${pad2(n)} / ${pad2(of)}`;
  el.classList.toggle('final', !!ph.final);
}

// ---- タイトル（難易度のタブ → その難易度のステージ）
function renderTitle() {
  let tabs = $('levels');
  if (!tabs) {
    tabs = document.createElement('div');
    tabs.id = 'levels';
    tabs.className = 'level-tabs';
    $('pills').before(tabs);
  }
  const cur = compiled[sel].level;
  tabs.innerHTML = '';
  LEVELS.forEach((L) => {
    const list = compiled.filter((p) => p.level === L.id);
    const done = list.filter((p) => progress.cleared[p.id]).length;
    const b = document.createElement('button');
    b.className = 'level-tab' + (L.id === cur ? ' sel' : '') + (done === list.length ? ' done' : '');
    b.dataset.level = L.id;
    b.innerHTML = `<b>${L.label}</b><small>${done} / ${list.length}</small>`;
    b.addEventListener('click', () => {
      if (L.id === cur) return;
      sel = compiled.findIndex((p) => p.level === L.id);
      renderTitle();
    });
    tabs.appendChild(b);
  });
  const pills = $('pills');
  pills.innerHTML = '';
  pills.dataset.level = cur;
  compiled.forEach((ph, i) => {
    if (ph.level !== cur) return;
    const b = document.createElement('button');
    b.className = 'pill-btn' + (progress.cleared[ph.id] ? ' cleared' : '') + (i === sel ? ' sel' : '') + (ph.final ? ' final' : '');
    b.innerHTML = `<b>${pad2(inLevel(i).n)}</b><small>${ph.nBars} B</small>`;
    b.addEventListener('click', () => { sel = i; renderTitle(); });
    pills.appendChild(b);
  });
  const ph = compiled[sel];
  const { n, level } = inLevel(sel);
  const head = ph.final ? `<span class="fin">FINAL</span>` : `${level.short} ${pad2(n)}`;
  const best = progress.best[ph.id] != null ? ` ｜ BEST ${progress.best[ph.id]}` : '';
  $('band1').innerHTML = `${head} · ${ph.name} ｜ ${ph.nBars} B ｜ ${ph.bpm} BPM${best}`;
  $('band2').innerHTML = ph.tags.map((t) => `<span class="tag">${t}</span>`).join('');
}

$('startBtn').addEventListener('click', async () => {
  await audio.unlock();
  startStage(sel);
});
$('homeBtn').addEventListener('click', goHome);
$('homeBtn2').addEventListener('click', goHome);
function goHome() {
  stopRun();
  stopReplay();
  renderTitle();
  show('title');
  fx.phase('title', {});
}

// ---- お手本 → プレイ
function stopRun() {
  if (run && run.bus) { try { run.bus.disconnect(); } catch (e) { /* 済み */ } }
  if (run) run.dead = true;
  run = null;
}

function startStage(i) {
  stopRun();
  stopReplay();
  sel = i;
  const ph = compiled[i];
  const firstHit = ph.hits.length ? ph.hits[0].ms : 0;
  run = { i, ph, taps: [], consumed: new Array(ph.hits.length).fill(false), phase: '', lastBeat: -1, lit: 0, minMs: Math.min(0, firstHit) - 60 };
  badge($('gameBadge'), i);
  $('metaBpm').textContent = ph.bpm;
  $('minimap').classList.toggle('hide', ph.nBars < 2);
  setHeading('', '', '');
  setPad(false);
  show('game');
  sizePad();
  const r = run;
  if (ph.final) {
    $('bannerSub').textContent = `${ph.nBars} BARS · BPM ${ph.bpm} · GOOD LUCK.`;
    const bn = $('banner');
    bn.classList.remove('show');
    void bn.offsetWidth;
    bn.classList.add('show');
    setTimeout(() => { bn.classList.remove('show'); if (!r.dead) schedule(r); }, 900);
  } else {
    schedule(r);
  }
  requestAnimationFrame(frame);
}

function schedule(r) {
  const { ph } = r;
  const c = audio.ctx;
  const beat = 60 / ph.bpm;
  const dur = ph.durMs / 1000;
  const bus = audio.newBus();
  r.bus = bus;
  // 出力の遅れは実行中に揺れることがあるので、開始時の値で固定する
  r.lat = audio.latency();
  const t0 = c.currentTime + 0.3;
  r.t = { ci1: t0, listen: t0 + 4 * beat, ci2: t0 + 4 * beat + dur, play: t0 + 8 * beat + dur };
  r.t.end = r.t.play + dur + 0.22;
  for (let k = 0; k < 4; k++) {
    audio.click(r.t.ci1 + k * beat, k === 0, bus);
    audio.click(r.t.ci2 + k * beat, k === 0, bus);
  }
  // 拍のガイド（小さく）
  for (let b = 0; b < ph.nBars * 4; b++) {
    audio.click(r.t.listen + b * beat, b % 4 === 0, bus, 0.05);
    audio.click(r.t.play + b * beat, b % 4 === 0, bus, 0.07);
  }
  ph.units.forEach((u) => {
    u.graces.forEach((g) => audio.hit(r.t.listen + g.ms / 1000, 0.34, bus));
    audio.hit(r.t.listen + u.ms / 1000, u.vel, bus, u.accent);
  });
}

function setHeading(cls, small, big) {
  const h = $('heading');
  h.className = 'heading ' + cls;
  $('hSmall').textContent = small;
  const b = $('hBig');
  if (b.textContent !== big) {
    b.textContent = big;
    b.classList.remove('pop');
    void b.offsetWidth;
    b.classList.add('pop');
  }
}
function setPad(live, label) {
  const p = $('pad');
  p.classList.toggle('live', live);
  const t = label || (live ? 'TAP' : 'WAIT');
  if ($('padLabel').textContent !== t) $('padLabel').textContent = t;
}

function frame() {
  if (!run) return;
  const r = run;
  const { ph } = r;
  if (!r.t) { drawLane($('lane'), { ph, mode: 'idle', winStart: 0, nowMs: -1e9 }); requestAnimationFrame(frame); return; }
  if (!r.lat && audio.ctx.currentTime < r.t.ci2 - 0.05) r.lat = audio.latency();
  const vn = audio.ctx.currentTime - r.lat;
  const T = r.t;
  const beat = 60 / ph.bpm;
  let mode = 'idle';
  let curTick = 0;
  let nowMs = -1e9;
  let beatIdx = -1;
  let phase;
  if (vn < T.listen) {
    phase = 'countin-listen';
    const k = Math.max(0, Math.floor((vn - T.ci1) / beat));
    setHeading('count', 'LISTEN IN', vn < T.ci1 ? '' : String(4 - Math.min(3, k)));
    setPad(false);
  } else if (vn < T.ci2) {
    mode = 'listen';
    phase = 'listen';
    nowMs = (vn - T.listen) * 1000;
    curTick = nowMs / ph.msPerTick;
    beatIdx = Math.floor(nowMs / ph.beatMs);
    setHeading('listen', '', 'LISTEN.');
    setPad(false);
  } else if (vn < T.play) {
    phase = 'countin-play';
    const k = Math.floor((vn - T.ci2) / beat);
    setHeading('count', 'GET READY', String(4 - Math.min(3, k)));
    const liveSoon = (T.play - vn) * 1000 <= -r.minMs + 30;
    setPad(liveSoon, liveSoon ? 'TAP' : 'READY');
    mode = 'play';
    nowMs = (vn - T.play) * 1000;
  } else if (vn < T.end + 0.25) {
    mode = 'play';
    phase = 'play';
    nowMs = (vn - T.play) * 1000;
    curTick = Math.min(ph.totalTicks, nowMs / ph.msPerTick);
    beatIdx = Math.floor(nowMs / ph.beatMs);
    setHeading('', '', 'YOUR TURN.');
    setPad(true);
  } else {
    finish(r);
    return;
  }

  if (phase !== r.phase) {
    r.phase = phase;
    fx.phase(phase, { stage: r.i + 1, final: !!ph.final, bpm: ph.bpm, bars: ph.nBars });
  }
  if ((mode === 'listen' || phase === 'play') && beatIdx >= 0 && beatIdx !== r.lastBeat && beatIdx < ph.nBars * 4) {
    r.lastBeat = beatIdx;
    fx.beat({ index: beatIdx, barHead: beatIdx % 4 === 0, mode });
  }
  if (mode === 'listen') {
    while (r.lit < ph.hits.length && ph.hits[r.lit].ms <= nowMs) {
      const h = ph.hits[r.lit++];
      const u = ph.units[h.unit];
      fx.modelHit({ vel: h.vel, accent: h.accent, ghost: !h.grace && u.ghost, grace: h.grace });
    }
  }
  const ws = windowStart(ph, curTick);
  const jr = mode === 'play' && nowMs > 0 ? judge(ph, r.taps, nowMs) : null;
  drawLane($('lane'), {
    ph, mode, winStart: ws, nowMs, taps: mode === 'play' ? r.taps : [], jr,
    cursor: mode === 'idle' ? null : { tick: curTick, color: mode === 'listen' ? C.accent : C.text, trail: mode === 'play' },
  });
  const curBar = Math.min(ph.nBars - 1, Math.floor(curTick / BAR));
  $('metaBar').textContent = `BAR ${curBar + 1} / ${ph.nBars}`;
  if (ph.nBars > 1) drawMinimap($('minimap'), { ph, mode: 'play', curBar, winStart: ws });
  const on = beatIdx >= 0 && (nowMs - beatIdx * ph.beatMs) < 120;
  $('beatDot').classList.toggle('on', on);
  requestAnimationFrame(frame);
}

// ---- パッド
const padEl = $('pad');
padEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!audio.ctx) return;
  if (audio.ctx.state !== 'running') audio.ctx.resume();
  const now = audio.ctx.currentTime;
  const r = run;
  const ms0 = r && r.t ? (now - r.lat - r.t.play) * 1000 : -Infinity;
  const live = r && r.t && ms0 >= r.minMs - 30 && now - r.lat < r.t.end;
  if (!live) {
    audio.click(now, false, audio.bus, 0.12);
    fx.tap({ vel: 0, accent: false, ghost: false, grace: false, live: false, pad: padEl });
    return;
  }
  const ms = ms0;
  // 近いフレーズの音を、その強弱で返す
  const h = ms >= r.minMs ? pickResponse(r.ph.hits, r.consumed, ms) : null;
  const vel = h ? h.vel : 0.62;
  const acc = h ? h.accent : false;
  audio.hit(now, vel, audio.bus, acc);
  if (ms >= r.minMs && ms <= r.ph.durMs + 220) r.taps.push({ ms, vel, accent: acc });
  const u = h ? r.ph.units[h.unit] : null;
  fx.tap({ vel, accent: acc, ghost: !!(u && !h.grace && u.ghost), grace: !!(h && h.grace), live: true, pad: padEl });
});
padEl.addEventListener('contextmenu', (e) => e.preventDefault());

function sizePad() {
  const area = padEl.parentElement;
  const h = area.clientHeight;
  const w = area.clientWidth;
  if (!h || !w) return;
  const d = Math.max(150, Math.min(w * 0.84 / 0.95, 320, h - 12));
  padEl.style.width = padEl.style.height = `${d}px`;
}
window.addEventListener('resize', () => { sizePad(); if (res) drawResult(); });

// ---- 結果
function finish(r) {
  const jr = judge(r.ph, r.taps);
  const passed = jr.score >= PASS_SCORE;
  const ph = r.ph;
  if (passed) progress.cleared[ph.id] = true;
  progress.best[ph.id] = Math.max(progress.best[ph.id] || 0, jr.score);
  save();
  res = { i: r.i, ph, taps: r.taps, jr, passed, bar: 0, selRow: -1, replay: null };
  stopRun();
  showResult();
}

function showResult() {
  const { ph, jr, passed, i } = res;
  badge($('resBadge'), i);
  const allClear = passed && ph.final;
  const pill = $('resPill');
  pill.className = 'pill ' + (allClear ? 'all' : passed ? 'ok' : 'ng');
  pill.textContent = allClear ? 'ALL CLEAR' : passed ? 'CLEARED' : `NEED ${PASS_SCORE}+`;
  const c = jr.counts;
  $('totals').innerHTML = `<span class="j-exact">✓ EXACT ${c.exact}</span><span class="j-off">△ OFF ${c.off}</span><span class="j-miss">× MISS ${c.miss}</span><span class="j-extra">+ EXTRA ${c.extra}</span>`;
  const nextBtn = $('nextBtn');
  const retryBtn = $('retryBtn');
  if (allClear) {
    nextBtn.textContent = 'PLAY AGAIN';
    nextBtn.disabled = false;
  } else {
    nextBtn.textContent = 'NEXT';
    nextBtn.disabled = !passed || i >= N - 1;
  }
  nextBtn.className = 'btn ' + (passed ? 'primary' : 'ghost');
  retryBtn.className = 'btn ' + (passed ? 'ghost' : 'primary');
  $('resMinimap').style.display = ph.nBars > 1 ? 'block' : 'none';
  $('prevBar').style.display = $('nextBar').style.display = ph.nBars > 1 ? '' : 'none';
  show('result');
  renderList();
  drawResult();
  // スコアのカウントアップ
  const t0 = performance.now();
  const target = jr.score;
  const tick = (t) => {
    const k = Math.min(1, (t - t0) / 320);
    $('resScore').textContent = Math.round(target * k);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  fx.phase('result', { stage: i + 1, final: !!ph.final, bpm: ph.bpm, bars: ph.nBars });
  fx.result({ score: jr.score, passed, final: !!ph.final, allClear, counts: jr.counts });
}

function rowsForBar(b) {
  const { jr, taps, ph } = res;
  const rows = jr.results.filter((r) => r.u.bar === b).map((r) => ({ kind: 'unit', r, ms: r.u.ms }));
  jr.extras.forEach((j) => {
    const t = taps[j];
    const bar = Math.max(0, Math.min(ph.nBars - 1, Math.floor(t.ms / ph.msPerTick / BAR)));
    if (bar === b) rows.push({ kind: 'extra', j, ms: t.ms });
  });
  return rows.sort((a, b2) => a.ms - b2.ms);
}

function renderList() {
  const { ph, taps } = res;
  const list = $('list');
  list.innerHTML = '';
  $('barLabel').textContent = `BAR ${res.bar + 1} / ${ph.nBars}`;
  $('prevBar').disabled = res.bar === 0;
  $('nextBar').disabled = res.bar === ph.nBars - 1;
  const label = { exact: '✓ EXACT', off: '△ OFF', miss: '× MISS' };
  rowsForBar(res.bar).forEach((row, k) => {
    const el = document.createElement('div');
    el.className = 'row' + (k === res.selRow ? ' sel' : '');
    if (row.kind === 'unit') {
      const { r } = row;
      let sub = '';
      if (r.graceNeed) {
        const ok = r.graceOk;
        sub = `<small class="${ok ? '' : 'bad'}">GRACE ${r.graceHit}/${r.graceNeed}${r.graceAfter ? ' · AFTER' : ''}</small>`;
      } else if (r.u.accent && r.u.type !== 'ACCENT') {
        sub = '<small>ACCENT</small>';
      }
      const d = r.delta == null ? '—' : `${r.delta > 0 ? '+' : r.delta < 0 ? '−' : '±'}${Math.abs(Math.round(r.delta))} ms`;
      el.innerHTML = `<span>${r.u.pos}</span><span>${r.u.type}${sub}</span><span class="j-${r.status}">${label[r.status]}</span><span class="d">${d}</span>`;
    } else {
      el.innerHTML = `<span>—</span><span>EXTRA<small>@ ${Math.round(taps[row.j].ms)} ms</small></span><span class="j-extra">+ EXTRA</span><span class="d">—</span>`;
    }
    el.addEventListener('click', () => { res.selRow = res.selRow === k ? -1 : k; renderList(); drawResult(); });
    list.appendChild(el);
  });
}

function drawResult() {
  if (!res) return;
  const { ph, jr, taps } = res;
  const rows = rowsForBar(res.bar);
  const selRow = rows[res.selRow];
  let selected = null;
  if (selRow) {
    selected = (X, tickOfMs) => {
      if (selRow.kind === 'extra') return { x: X(tickOfMs(taps[selRow.j].ms)), y: 78 };
      return { x: X(selRow.r.u.tick), y: 44 };
    };
  }
  let cursor = null;
  let ws = res.bar * BAR;
  if (res.replay) {
    const cur = res.replay.tick;
    cursor = { tick: cur, color: res.replay.who === 'you' ? C.text : C.accent, trail: false };
  }
  drawLane($('resLane'), { ph, mode: 'result', winStart: ph.nBars > 1 ? ws : 0, nowMs: -1e9, taps, jr, selected, cursor });
  if (ph.nBars > 1) drawMinimap($('resMinimap'), { ph, mode: 'result', curBar: res.bar, jr, taps });
}

$('resMinimap').addEventListener('click', (e) => {
  if (!res || res.ph.nBars < 2) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const b = Math.max(0, Math.min(res.ph.nBars - 1, Math.floor(((e.clientX - rect.left) / rect.width) * res.ph.nBars)));
  res.bar = b;
  res.selRow = -1;
  renderList();
  drawResult();
});
$('prevBar').addEventListener('click', () => { if (res && res.bar > 0) { res.bar--; res.selRow = -1; renderList(); drawResult(); } });
$('nextBar').addEventListener('click', () => { if (res && res.bar < res.ph.nBars - 1) { res.bar++; res.selRow = -1; renderList(); drawResult(); } });
$('retryBtn').addEventListener('click', () => { if (res) startStage(res.i); });
$('nextBtn').addEventListener('click', () => {
  if (!res) return;
  if (res.passed && res.ph.final) startStage(0);
  else if (res.i < N - 1) startStage(res.i + 1);
});

// ---- リプレイ（アクセントの強弱もそのまま鳴らす）
function stopReplay() {
  if (res && res.replay) {
    try { res.replay.bus.disconnect(); } catch (e) { /* 済み */ }
    res.replay = null;
  }
  $('replayYou').classList.remove('on');
  $('replayModel').classList.remove('on');
}
function startReplay(who) {
  if (!res) return;
  const was = res.replay && res.replay.who;
  stopReplay();
  if (was === who) { drawResult(); return; }
  const { ph, taps } = res;
  const c = audio.ctx;
  const bus = audio.newBus();
  const t0 = c.currentTime + 0.35;
  if (who === 'you') {
    taps.forEach((t) => audio.hit(t0 + t.ms / 1000, t.vel, bus, t.accent));
  } else {
    ph.units.forEach((u) => {
      u.graces.forEach((g) => audio.hit(t0 + g.ms / 1000, 0.34, bus));
      audio.hit(t0 + u.ms / 1000, u.vel, bus, u.accent);
    });
  }
  for (let b = 0; b < ph.nBars * 4; b++) audio.click(t0 + (b * ph.beatMs) / 1000, b % 4 === 0, bus, 0.05);
  res.replay = { who, bus, t0, tick: 0, lat: audio.latency() };
  $(who === 'you' ? 'replayYou' : 'replayModel').classList.add('on');
  const rp = res.replay;
  const step = () => {
    if (!res || res.replay !== rp) return;
    const ms = (c.currentTime - rp.lat - t0) * 1000;
    rp.tick = Math.max(0, ms / ph.msPerTick);
    if (ms > ph.durMs + 300) { stopReplay(); drawResult(); return; }
    const b = Math.min(ph.nBars - 1, Math.floor(rp.tick / BAR));
    if (b !== res.bar) { res.bar = b; res.selRow = -1; renderList(); }
    drawResult();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
$('replayYou').addEventListener('click', async () => { await audio.unlock(); startReplay('you'); });
$('replayModel').addEventListener('click', async () => { await audio.unlock(); startReplay('model'); });

// 画面が裏に回ったら止める
document.addEventListener('visibilitychange', () => {
  if (document.hidden && run) goHome();
});

renderTitle();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (res) drawResult(); });

// 動作確認用の入口（遊ぶうえでは使わない）
window.__snare = { get run() { return run; }, get res() { return res; }, audio, compiled };
