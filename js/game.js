import { STAGES, LEVELS, SONGS, compile, BAR, PASS_SCORE } from './phrases.js';
import { judge, pickResponse } from './judge.js';
import { Snare } from './audio.js';
import { drawLane, drawMinimap, windowStart, C } from './lane.js';
import { fx } from './fx.js';
import { INTRO, VENUES, LINES, SONG_VENUE, venueOf, resultStory, storyState, nextHeat } from './story.js';
import { SCENES, SCENE_STAGES } from './scenes.js';
import { SCENE_BGM } from './scenebgm.js';

const $ = (id) => document.getElementById(id);
const audio = new Snare();
// 並び：24ステージ（0〜N-1）、曲（N）、場面のステージ（N+1〜）
const compiled = [...STAGES, ...SONGS, ...SCENE_STAGES].map(compile);
const N = STAGES.length; // 曲モードは NEXT の対象にしない
const SCENE_TABS = SCENES.map((s) => ({ id: s.id, label: s.label, short: s.label, scene: true }));
const TABS = [...SCENE_TABS, ...LEVELS, { id: 'song', label: 'SONG', short: 'SONG' }];
const sceneOf = (ph) => SCENES.find((s) => s.id === ph.level);
// 章は順番に開く：前の章の締め（最後のステージ）をクリアすると次の章が開く
function sceneOpen(id) {
  const k = SCENES.findIndex((s) => s.id === id);
  if (k <= 0) return true;
  const prev = compiled.filter((p) => p.level === SCENES[k - 1].id);
  return !!progress.cleared[prev[prev.length - 1].id];
}
// NEXT の行き先（なければ -1）。24ステージは次の番号、場面は章の中の次、章の最後は次の章の頭
function nextOf(i) {
  const ph = compiled[i];
  if (ph.song) return -1;
  if (!ph.scene) return i + 1 < N ? i + 1 : -1;
  const same = compiled.findIndex((p, j) => j > i && p.level === ph.level);
  if (same >= 0) return same;
  const k = SCENES.findIndex((s) => s.id === ph.level);
  if (k + 1 >= SCENES.length) return -1;
  return compiled.findIndex((p) => p.level === SCENES[k + 1].id);
}
const songAudio = {}; // id -> { buffer, version, source }
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- 進み具合（端末内だけ。読めなくても遊べる）
const KEY = 'snare-mimic-v1';
let progress = { cleared: {}, best: {} };
try { progress = { ...progress, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* 使えない環境 */ }
function save() { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* 使えない環境 */ } }

let sel = 0;
{
  const k = compiled.findIndex((p) => String(p.id) === String(storyState.resume));
  if (k >= 0) sel = k;
}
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
  return { n: list.indexOf(ph) + 1, of: list.length, level: TABS.find((L) => L.id === ph.level) };
}
function badge(el, i) {
  const ph = compiled[i];
  const { n, of, level } = inLevel(i);
  if (ph.song) { el.textContent = `SONG · ${ph.credit}`; el.classList.remove('final'); return; }
  if (ph.scene) { el.textContent = `${sceneOf(ph).label} ${pad2(n)} / ${pad2(of)}`; el.classList.remove('final'); return; }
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
  TABS.forEach((L) => {
    const list = compiled.filter((p) => p.level === L.id);
    const done = list.filter((p) => progress.cleared[p.id]).length;
    const open = !L.scene || sceneOpen(L.id);
    const b = document.createElement('button');
    b.className = 'level-tab' + (L.scene ? ' scene' : '') + (open ? '' : ' locked') + (L.id === cur ? ' sel' : '') + (done === list.length ? ' done' : '');
    b.dataset.level = L.id;
    b.disabled = !open;
    b.innerHTML = `<b>${L.label}</b><small>${open ? `${done} / ${list.length}` : 'LOCKED'}</small>`;
    b.addEventListener('click', () => {
      if (L.id === cur || !open) return;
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
  $('band1').innerHTML = `${ph.song ? 'SONG' : head} · ${ph.name} ｜ ${ph.nBars} B ｜ ${ph.bpm} BPM${best}`;
  $('band2').innerHTML = ph.tags.map((t) => `<span class="tag">${t}</span>`).join('');
  $('band3').textContent = ph.song ? '' : ph.scene ? ph.line || '' : LINES[ph.name] || '';
  // タグラインの位置に会場名（場面はその名前とジャンル）。章の先頭を選んだときだけ「入り」を小さく添える
  const vid = venueOf(ph);
  const sc = ph.scene ? sceneOf(ph) : null;
  const v = sc || (ph.song ? SONG_VENUE : VENUES[vid]);
  const intro = sc ? `<span class="entry-phrase">${sc.genre}。</span><span class="entry-phrase">${sc.entry}</span>` : v.entry;
  const entry = ph.song || n === 1 ? `<small class="venue-entry">${intro}</small>` : '';
  $('tagline').innerHTML = `<b class="venue-name">${v.name}</b>${entry}`;
  setVenue(ph, sel);
  renderSongPanel(ph);
}

function setVenue(ph, i) {
  const venue = venueOf(ph);
  document.querySelector('.snare-art').dataset.venue = venue;
  if ($('app').dataset.venue !== venue || setVenue.last !== i) {
    $('app').dataset.venue = venue;
    setVenue.last = i;
    fx.venue?.({ venue, stage: i + 1, song: !!ph.song, final: !!ph.final });
  }
}

// 章の締めでは次の会場を案内し、最後の会場では客席の一言を返す。
function sceneStory(i, passed, firstClear) {
  const out = { line: '', slip: false, next: '' };
  const nx = nextOf(i);
  if (passed && nx >= 0 && compiled[nx].level !== compiled[i].level) {
    const s = sceneOf(compiled[nx]);
    out.next = `次の章：${s.name}　${s.genre}`;
  } else if (passed && nx < 0 && SCENES.every(s => sceneOpen(s.id))) {
    out.ending = true;
    out.line = firstClear ? '最後の一打。カップを置いた客が拍手する。' : '客席から、もう一度拍手。';
  }
  return out;
}

// ---- 場面の BGM：拍の格子に合わせて at から bars 小節。スネアの経路（コンプレッサー）は通さない
function startBgm(ph, at, bars) {
  const c = audio.ctx;
  const g = c.createGain();
  g.connect(c.destination);
  const stop = SCENE_BGM[ph.bgm].play(c, g, at, { bpm: ph.bpm, bars });
  return {
    stop() { stop(); try { g.disconnect(); } catch (e) { /* 済み */ } },
    fade(sec) {
      const t = c.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0001, t + sec);
      setTimeout(() => this.stop(), sec * 1000 + 100);
    },
  };
}

// ---- 客席の熱量
function crowd(r, event) {
  const cap = r.ph.scene ? sceneOf(r.ph).cap : VENUES[venueOf(r.ph)].cap;
  r.heat = nextHeat(r.heat || 0, event, cap, r.ph.units.length);
  fx.crowd?.({ heat: r.heat, event });
}

// ---- 曲モードの音源（同梱があれば使い、なければ遊ぶ人が読み込む）
function renderSongPanel(ph) {
  let panel = $('songPanel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'songPanel';
    panel.className = 'song-panel';
    $('band').after(panel);
  }
  const start = $('startBtn');
  if (!ph.song) { panel.hidden = true; start.disabled = false; return; }
  panel.hidden = false;
  const a = songAudio[ph.id];
  const pend = songAudio.pending && songAudio.pending.ph.id === ph.id;
  start.disabled = !a && !pend;
  panel.innerHTML = `
    <div class="song-title">${ph.title}<small>${ph.credit}（${ph.detail}）</small></div>
    <div class="song-state">${a ? `READY · ${a.version.key} 版${a.bundled ? '（同梱）' : ''}` : pend ? 'READY · SHORT 版（同梱）' : songAudio.tried ? '曲の音源を読み込むと遊べる' : 'LOADING…'}</div>
    <div class="song-actions">
      <label class="song-load">LOAD MP3<input type="file" accept="audio/*,.mp3,.ogg,.m4a" id="songFile"></label>
      <a class="song-get" href="${ph.page}" target="_blank" rel="noopener">魔王魂で入手</a>
    </div>
    <div class="song-help">サビの歌い出し（1拍前の入り）から16小節を叩く（入りの小節を含めて17小節）。ほかの版（フル版・カラオケ版）で遊ぶときは、曲ページからダウンロードして LOAD MP3 で選ぶ。</div>
    <div class="song-err" id="songErr"></div>`;
  $('songFile').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    await audio.unlock();
    try {
      await loadSong(ph, await f.arrayBuffer());
    } catch (err) {
      $('songErr').textContent = err.message;
      return;
    }
    renderTitle();
  });
  if (!a && !songAudio.tried) tryBundled(ph);
}

async function loadSong(ph, arrayBuffer, bundled = false) {
  if (!audio.ctx) await audio.unlock();
  const buffer = await audio.ctx.decodeAudioData(arrayBuffer);
  const version = ph.versions.find((v) => Math.abs(v.dur - buffer.duration) < 1.5);
  const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
  if (!version) throw new Error(`長さ ${buffer.duration.toFixed(1)} 秒の音源には対応していない。曲ページの ${ph.versions.map((v) => `${v.key} 版（約${fmt(v.dur)}）`).join('か')} を選んでほしい。`);
  songAudio[ph.id] = { buffer, version, bundled: !!bundled };
}

async function tryBundled(ph) {
  songAudio.tried = true;
  for (const url of ph.bundled || []) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) continue;
      const buf = await resp.arrayBuffer();
      songAudio.pending = { ph, buf };
      // 音の解禁前は decode できない端末があるので、START 時に解く
      if (compiled[sel].id === ph.id) renderTitle();
      return;
    } catch (e) { /* 同梱なし */ }
  }
  if (compiled[sel].id === ph.id) renderTitle();
}

// 曲を始める前に音源をそろえる（タイトルの SONG タブを開いていなくても、同梱の音源を取りに行く）。
// そろわなければ、曲のタブへ戻して案内を出す。
async function ensureSong(ph) {
  if (songAudio[ph.id]) return true;
  if (!songAudio.pending && !songAudio.tried) await tryBundled(ph);
  if (songAudio.pending) {
    const { buf } = songAudio.pending;
    songAudio.pending = null;
    try { await loadSong(ph, buf, true); return true; } catch (e) {
      songAudio.error = `同梱の音源を読めなかった（${e.message}）。LOAD MP3 で読み込んでほしい。`;
    }
  }
  return false;
}
async function startWithSong(i) {
  await audio.unlock();
  const ph = compiled[i];
  // 音源の取得中は、押したことが分かるようにボタンに LOADING を出す
  const btns = [$('startBtn'), $('nextBtn')].filter((b) => b && !b.disabled);
  const labels = btns.map((b) => b.textContent);
  if (ph.song && !songAudio[ph.id]) btns.forEach((b) => { b.textContent = 'LOADING…'; b.disabled = true; });
  const ok = !ph.song || (await ensureSong(ph));
  btns.forEach((b, k) => { b.textContent = labels[k]; b.disabled = false; });
  if (!ok) {
    stopRun();
    stopReplay();
    sel = i;
    renderTitle();
    show('title');
    if (songAudio.error) $('songErr').textContent = songAudio.error;
    return;
  }
  startStage(i);
}

$('startBtn').addEventListener('click', () => startWithSong(sel));
$('homeBtn').addEventListener('click', goHome);
$('homeBtn2').addEventListener('click', goHome);
function goHome() {
  if (!run && res && res.passed && res.ph.final) sel = N;
  stopRun();
  stopReplay();
  renderTitle();
  show('title');
  fx.phase('title', {});
}

// ---- お手本 → プレイ
function stopRun() {
  if (run && run.bus) { try { run.bus.disconnect(); } catch (e) { /* 済み */ } }
  if (run && run.songGain) stopSong(run.songGain);
  if (run && run.bgm) run.bgm.stop();
  if (run) run.dead = true;
  run = null;
}

function startStage(i) {
  stopRun();
  stopReplay();
  sel = i;
  const ph = compiled[i];
  const firstHit = ph.hits.length ? ph.hits[0].ms : 0;
  const first = ph.units[0];
  // 叩き始めてよい時刻：先頭に前打音があればその手前、なければ1拍目の許容幅（60〜90ms）
  // 曲は譜面の頭に休符があり（歌い出しの弱起）、最初の音の手前から受け付ける
  const lead = ph.song && first ? first.ms : 0;
  // 曲は最初の音の前に音がないので、構えやすいよう少し早め（〜150ms 手前）から受け付ける
  const early = ph.song && first ? Math.min(150, first.early.loose) : Math.max(60, Math.min(90, first ? first.early.good : 60));
  const minMs = first && first.graces.length ? firstHit - 60 : lead - early;
  // 演出側の効果音が同じ音の出口（遅れの補正・コンプレッサー込み）を使えるように渡す
  fx.audio?.({ ctx: audio.ctx, dest: audio.bus, latency: () => audio.latency() });
  run = { i, ph, taps: [], consumed: new Array(ph.hits.length).fill(false), phase: '', lastBeat: -1, lit: 0, minMs, heat: 0, lastMiss: 0 };
  storyState.setResume(ph.id);
  setVenue(ph, i);
  crowd(run, 'reset');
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
    // 場面の BGM が音声ファイルなら、読み込みを待ってから始める（コード作曲の BGM は待たない）
    const src = ph.bgm ? SCENE_BGM[ph.bgm] : null;
    if (src && src.load && !src.ready) src.load(audio.ctx).catch(() => {}).then(() => { if (run === r && !r.dead) schedule(r); });
    else schedule(r);
  }
  requestAnimationFrame(frame);
}

// 曲を鳴らす。fromSec（曲の中の秒）から、ctx 時刻 at に。戻り値は止めるためのノード
function playSong(ph, at, fromSec, toSec) {
  const a = songAudio[ph.id];
  const c = audio.ctx;
  const src = c.createBufferSource();
  src.buffer = a.buffer;
  const g = c.createGain();
  const vol = ph.gain || 0.85;
  g.gain.value = vol;
  src.connect(g).connect(c.destination);
  src.start(at, Math.max(0, fromSec));
  const fadeAt = at + (toSec - fromSec);
  g.gain.setValueAtTime(vol, fadeAt);
  g.gain.linearRampToValueAtTime(0.0001, fadeAt + 1.5);
  src.stop(fadeAt + 1.6);
  return { g, src };
}
function stopSong(node, fade = 0) {
  if (!node) return;
  const c = audio.ctx;
  try {
    if (fade > 0) {
      node.g.gain.cancelScheduledValues(c.currentTime);
      node.g.gain.setValueAtTime(node.g.gain.value, c.currentTime);
      node.g.gain.linearRampToValueAtTime(0.0001, c.currentTime + fade);
      node.src.stop(c.currentTime + fade + 0.05);
    } else {
      node.src.stop();
      node.g.disconnect();
    }
  } catch (e) { /* 止め済み */ }
}
// 曲の中で、ある小節（曲の頭＝0小節目）の頭が何秒か
function songBarSec(ph, bar) {
  return ph.bar0Sec + bar * 4 * ph.beatSec;
}

function scheduleSong(r) {
  const { ph } = r;
  const c = audio.ctx;
  const beat = 60 / ph.bpm;
  const dur = ph.durMs / 1000;
  r.bus = audio.newBus();
  r.lat = audio.latency();
  const { version } = songAudio[ph.id];
  // 譜面の頭（サビの startBar 小節前）と、最初の音（サビの歌い出し）
  const start = songBarSec(ph, version.chorusBar + (ph.startBar || 0));
  const from = songBarSec(ph, version.chorusBar - ph.leadInBars);
  const t0 = c.currentTime + 0.3;
  const play = t0 + (start - from);
  const go = play + (ph.units.length ? ph.units[0].ms : 0) / 1000;
  // カウントは最初の音の直前4拍。go までは GET READY
  r.t = { ci1: t0, listen: go - 4 * beat, ci2: go - 4 * beat, play, go, end: play + dur + 0.22 };
  r.songGain = playSong(ph, t0, from, start + dur + ph.tailSec);
  r.songFrom = from;
}

function schedule(r) {
  const { ph } = r;
  if (ph.song) { scheduleSong(r); return; }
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
  // 場面は BGM を、お手本のカウントから叩き終わりの1小節あとまで流す（カウント1小節＋お手本＋カウント1小節＋プレイ＋1小節）
  if (ph.bgm) r.bgm = startBgm(ph, r.t.ci1, 3 + 2 * ph.nBars);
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
  if (ph.song && vn < T.ci2) {
    phase = 'countin-listen';
    setHeading('count', `${ph.title} · ${ph.credit}`, 'LEAD IN');
    setPad(false);
  } else if (vn < T.listen) {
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
  } else if (vn < (T.go || T.play)) {
    phase = 'countin-play';
    const k = Math.floor((vn - T.ci2) / beat);
    setHeading('count', 'GET READY', String(4 - Math.min(3, k)));
    const liveSoon = (vn - T.play) * 1000 >= r.minMs;
    setPad(liveSoon, liveSoon ? 'TAP' : 'READY');
    mode = 'play';
    nowMs = (vn - T.play) * 1000;
    curTick = Math.max(0, nowMs / ph.msPerTick);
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
    fx.phase(phase, { stage: r.i + 1, final: !!ph.final, song: !!ph.song, bpm: ph.bpm, bars: ph.nBars });
    if (phase === 'listen') crowd(r, 'listen');
  }
  if ((mode === 'listen' || phase === 'play') && beatIdx >= 0 && beatIdx !== r.lastBeat && beatIdx < ph.nBars * 4) {
    r.lastBeat = beatIdx;
    fx.beat({ index: beatIdx, barHead: beatIdx % 4 === 0, mode });
  }
  if (mode === 'listen') {
    // 描画が1フレーム遅れるぶん、少し先読みして叩く姿勢を出す（音には関係しない）
    while (r.lit < ph.hits.length && ph.hits[r.lit].ms <= nowMs + 16) {
      const h = ph.hits[r.lit++];
      const u = ph.units[h.unit];
      fx.modelHit({ vel: h.vel, accent: h.accent, ghost: !h.grace && u.ghost, grace: h.grace });
    }
  }
  const ws = windowStart(ph, curTick);
  const jr = mode === 'play' && nowMs > 0 ? judge(ph, r.taps, nowMs) : null;
  if (jr && jr.counts.miss > r.lastMiss) {
    for (let k = r.lastMiss; k < jr.counts.miss; k++) crowd(r, 'miss');
    r.lastMiss = jr.counts.miss;
  }
  drawLane($('lane'), {
    ph, mode, winStart: ws, nowMs, taps: mode === 'play' ? r.taps : [], jr,
    // 曲のカウント中、譜面の頭より前はカーソルを出さない（止まって見えないように）
    cursor: mode === 'idle' || (ph.song && nowMs < 0) ? null : { tick: curTick, color: mode === 'listen' ? C.accent : C.text, trail: mode === 'play' },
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
  const live = r && r.t && ms0 >= r.minMs && now - r.lat < r.t.end;
  if (!live) {
    audio.click(now, false, audio.bus, 0.12);
    fx.tap({ vel: 0, accent: false, ghost: false, grace: false, live: false, pad: padEl });
    return;
  }
  const ms = ms0;
  // 近いフレーズの音を、その強弱で返す
  const h = pickResponse(r.ph.hits, r.consumed, ms);
  const vel = h ? h.vel : 0.62;
  const acc = h ? h.accent : false;
  audio.hit(now, vel, audio.bus, acc);
  if (ms >= r.minMs && ms <= r.ph.durMs + 220) r.taps.push({ ms, vel, accent: acc });
  const u = h ? r.ph.units[h.unit] : null;
  // その場の目安の判定（確定は結果で行う）：いちばん近い本体とのずれ
  // 返す音が見つからない（周りの音を使い切った・遠い）打撃は EXTRA とみなす
  const near = h ? r.ph.units[h.unit] : null;
  const deltaMs = near ? ms - near.ms : null;
  let verdict = 'extra';
  if (h && h.grace) verdict = 'grace';
  const sideW = near ? (deltaMs < 0 ? near.early : near.late) : null;
  if (verdict === 'grace') { /* そのまま */ } else if (sideW && Math.abs(deltaMs) <= sideW.exact) verdict = 'exact';
  else if (sideW && Math.abs(deltaMs) <= sideW.loose) verdict = 'off';
  fx.tap({ vel, accent: acc, ghost: !!(u && !h.grace && u.ghost), grace: !!(h && h.grace), live: true, pad: padEl, verdict, deltaMs });
  if (verdict !== 'grace') crowd(r, verdict);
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
  const passed = jr.score >= (r.ph.pass || PASS_SCORE);
  const ph = r.ph;
  const firstClear = passed && !progress.cleared[ph.id];
  if (passed) progress.cleared[ph.id] = true;
  // 再開位置：クリアなら次（THE GAUNTLET の次は SONG、曲はそのまま）、未達なら同じステージ
  const nx = nextOf(r.i);
  storyState.setResume(passed && !ph.song ? compiled[ph.final ? N : nx >= 0 ? nx : r.i].id : ph.id);
  // 場面の BGM は切らずに短く消していく
  if (r.bgm) { r.bgm.fade(0.8); r.bgm = null; }
  progress.best[ph.id] = Math.max(progress.best[ph.id] || 0, jr.score);
  save();
  res = { i: r.i, ph, taps: r.taps, jr, passed, firstClear, heat: r.heat, bar: 0, selRow: -1, replay: null };
  // 曲は結果画面へ移るときに、ぷつっと切らずに短くフェードして止める
  if (r.songGain) { stopSong(r.songGain, 1.2); r.songGain = null; }
  stopRun();
  showResult();
}

function showResult() {
  const { ph, jr, passed, i } = res;
  badge($('resBadge'), i);
  const allClear = passed && ph.final;
  const c = jr.counts;
  $('totals').innerHTML = `<span class="j-exact">✓ EXACT ${c.exact}</span><span class="j-off">△ OFF ${c.off}</span><span class="j-miss">× MISS ${c.miss}</span><span class="j-extra">+ EXTRA ${c.extra}</span>`;
  const nextBtn = $('nextBtn');
  const retryBtn = $('retryBtn');
  if (allClear) {
    // 24ステージを終えたら、曲モードへ案内する
    nextBtn.textContent = 'NEXT: SONG';
    nextBtn.disabled = false;
  } else {
    nextBtn.textContent = 'NEXT';
    nextBtn.disabled = !passed || nextOf(i) < 0;
  }
  const hasNext = !nextBtn.disabled;
  // 物語の一言（初クリア・節目・締め・次の会場）
  const st = ph.scene ? sceneStory(i, passed, res.firstClear) : resultStory({ ph, n: inLevel(i).n, passed, firstClear: res.firstClear, nextPh: hasNext ? compiled[ph.final ? N : i + 1] : null });
  const finale = allClear || (st.ending && res.firstClear);
  const pill = $('resPill');
  pill.className = 'pill ' + (finale ? 'all' : passed ? 'ok' : 'ng');
  pill.classList.toggle('repeat', !!st.ending && !res.firstClear);
  pill.textContent = st.ending ? '4 / 4 CLEAR' : allClear ? 'ALL CLEAR' : passed ? 'CLEARED' : `NEED ${ph.pass || PASS_SCORE}+`;
  const rs = $('resStory');
  rs.textContent = st.line;
  rs.hidden = !st.line;
  if (st.slip) rs.dataset.slip = '1'; else delete rs.dataset.slip;
  $('resNextNote').textContent = st.next;
  $('resNextNote').hidden = !st.next;
  nextBtn.className = 'btn ' + (passed && hasNext ? 'primary' : 'ghost');
  retryBtn.className = 'btn ' + (passed && hasNext ? 'ghost' : 'primary');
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
  fx.phase('result', { stage: i + 1, final: !!ph.final, song: !!ph.song, bpm: ph.bpm, bars: ph.nBars });
  fx.result({ score: jr.score, passed, final: !!ph.final, allClear: finale, counts: jr.counts });
  const r0 = { ph, heat: res.heat };
  crowd(r0, ph.final ? (passed ? 'final-clear' : 'final-fail') : passed ? 'clear' : 'fail');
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
$('retryBtn').addEventListener('click', () => { if (res) startWithSong(res.i); });
$('nextBtn').addEventListener('click', () => {
  if (!res) return;
  if (res.passed && res.ph.final) { const k = compiled.findIndex((p) => p.song); if (k >= 0) startWithSong(k); }
  else if (nextOf(res.i) >= 0) startStage(nextOf(res.i));
});

// ---- リプレイ（アクセントの強弱もそのまま鳴らす）
function stopReplay() {
  if (res && res.replay) {
    try { res.replay.bus.disconnect(); } catch (e) { /* 済み */ }
    if (res.replay.songGain) stopSong(res.replay.songGain);
    if (res.replay.bgm) res.replay.bgm.stop();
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
  const t0 = c.currentTime + 0.6;
  let songGain = null;
  if (ph.song && songAudio[ph.id]) {
    // 曲と一緒に聴き比べる（サビの頭の少し前から）
    const chorus = songBarSec(ph, songAudio[ph.id].version.chorusBar + (ph.startBar || 0));
    songGain = playSong(ph, t0 - 0.5, chorus - 0.5, chorus + ph.durMs / 1000 + 0.5);
  }
  if (who === 'you') {
    taps.forEach((t) => audio.hit(t0 + t.ms / 1000, t.vel, bus, t.accent));
  } else {
    ph.units.forEach((u) => {
      u.graces.forEach((g) => audio.hit(t0 + g.ms / 1000, 0.34, bus));
      audio.hit(t0 + u.ms / 1000, u.vel, bus, u.accent);
    });
  }
  if (!ph.song) for (let b = 0; b < ph.nBars * 4; b++) audio.click(t0 + (b * ph.beatMs) / 1000, b % 4 === 0, bus, 0.05);
  // 場面は BGM と一緒に聴き比べる
  const bgm = ph.bgm ? startBgm(ph, t0, ph.nBars + 1) : null;
  res.replay = { who, bus, t0, tick: 0, lat: audio.latency(), songGain, bgm };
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
  if (!document.hidden) return;
  if (run) goHome();
  else if (res && res.replay) { stopReplay(); drawResult(); }
});

renderTitle();
$('intro1').textContent = INTRO[0];
$('intro2').textContent = INTRO[1];
async function leaveIntro() {
  storyState.markIntro();
  sel = 0;
  await startWithSong(0);
}
$('introGo').addEventListener('click', leaveIntro);
$('introSkip').addEventListener('click', leaveIntro);
if (!storyState.introSeen) {
  const img = document.querySelector('.intro-art img');
  img.src = img.dataset.src;
  show('intro');
  fx.phase('intro', {});
} else show('title');
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (res) drawResult(); });

// 動作確認用の入口（遊ぶうえでは使わない）
window.__snare = { get run() { return run; }, get res() { return res; }, audio, compiled };
