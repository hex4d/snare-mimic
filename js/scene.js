// 奏者と客席は同じ舞台を共有する。結果ではその舞台を結果ヘッダーへ移す。
import { VENUE_ORDER } from './story.js';
import { SCENES } from './scenes.js';

const chapters = SCENES.map(scene => scene.id);

const anchor = document.getElementById('scene');
const strip = document.createElement('div');
strip.className = 'scene-strip';
strip.setAttribute('aria-hidden', 'true');
const performer = document.createElement('i');
performer.className = 'scene-performer';
const ns = 'http://www.w3.org/2000/svg';
const audience = document.createElementNS(ns, 'svg');
audience.classList.add('audience');
audience.setAttribute('viewBox', '0 0 72 64');
const cast = document.createElementNS(ns, 'g');
cast.classList.add('scene-guests');
audience.append(cast);
strip.append(performer, audience);
anchor.append(strip);

let venue;
let song = false;
let fill = false;
let heat = 0;
let event = 'reset';
let defs;
let loading;
let paint = 0;
let returnTimer;
let beatAnimation;
const poses = ['listen', 'sway', 'cheer', 'both'];

function populate() {
  const symbol = defs.querySelector('#' + venue);
  cast.replaceChildren(...(symbol ? Array.from(symbol.children, row => row.cloneNode(true)) : []));
  drawCrowd();
}

function loadAudience() {
  if (defs || loading) return;
  loading = fetch(new URL('../assets/story/crowd.svg', import.meta.url))
    .then(response => {
      if (!response.ok) throw new Error(response.status);
      return response.text();
    })
    .then(text => {
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      defs = document.importNode(doc.querySelector('defs'), true);
      audience.prepend(defs);
      populate();
    })
    .catch(() => { /* 絵を取得できない間も演奏は続く。次の会場表示で再試行する。 */ })
    .finally(() => { loading = null; });
}

function drawCrowd() {
  paint = 0;
  const listening = event === 'listen' || event === 'reset';
  const cleared = event === 'clear' || event === 'final-clear';
  strip.dataset.event = event;
  audience.style.opacity = listening ? '.72' : String(.72 + .28 * heat);
  for (const row of cast.children) {
    const layer = row.dataset.row;
    if (venue === 'beginner') {
      row.style.opacity = !listening && (heat >= .18 || cleared) ? '1' : '0';
      continue;
    }
    const delay = layer === 'balcony' ? .35 : layer === 'rear' ? .15 : 0;
    const level = Math.min(3, Math.max(0, Math.floor((heat - delay) * 4)));
    let pose = listening ? 'listen' : poses[level];
    if (fill && layer === 'front' && pose !== 'both') pose = 'cheer';
    if (event === 'final-fail' && layer === 'front') pose = 'wait';
    if (cleared) pose = 'both';
    if (layer === 'balcony' && pose === 'both' && event !== 'final-clear') pose = 'cheer';
    if (row.dataset.pose === pose) continue;
    row.dataset.pose = pose;
    for (const person of row.querySelectorAll('use[href^="#guest-"]')) person.setAttribute('href', '#guest-' + pose);
  }
}

export function setVenue(info) {
  song = !!info.song;
  if (venue !== info.venue) {
    venue = info.venue;
    document.getElementById('app').classList.toggle('scene-chapter', chapters.includes(venue));
    heat = 0;
    event = 'reset';
    if (defs) populate();
  }
  loadAudience();
}

export function setCrowd(info) {
  heat = info.heat;
  event = info.event;
  if (!paint) paint = requestAnimationFrame(drawCrowd);
}

export function scenePhase(phase) {
  fill = false;
  clearTimeout(returnTimer);
  beatAnimation?.cancel();
  performer.dataset.pose = 'idle';
  if (phase === 'result') {
    document.querySelector('.res-head').after(strip);
    const isChapter = chapters.includes(venue);
    const order = isChapter ? chapters : VENUE_ORDER;
    const next = order[order.indexOf(venue) + 1];
    if (next) {
      const background = new Image();
      background.src = new URL('../assets/' + (isChapter ? 'scenes/' : 'story/') + next + '.webp', import.meta.url);
    }
  } else if (strip.parentNode !== anchor) {
    anchor.append(strip);
  }
  if (phase.startsWith('countin')) loadAudience();
}

export function strike(pose) {
  clearTimeout(returnTimer);
  performer.dataset.pose = pose;
  if (pose === 'accent') {
    returnTimer = setTimeout(() => {
      performer.dataset.pose = 'rebound';
      returnTimer = setTimeout(() => { performer.dataset.pose = 'idle'; }, 90);
    }, 70);
  } else {
    returnTimer = setTimeout(() => { performer.dataset.pose = 'idle'; }, pose === 'ghost' ? 65 : 105);
  }
}

export function crowdBeat(index, reduced) {
  if (song) {
    // サビは2・4拍で肩が揺れ、8・16小節目のフィルで前列の腕が返る。
    const fillBeat = index % 32 === 31;
    if (fill !== fillBeat) {
      fill = fillBeat;
      if (!paint) paint = requestAnimationFrame(drawCrowd);
    }
    if (index % 2 === 0) return;
  } else if (event === 'reset' || event === 'listen' || heat < .25) {
    return;
  }
  beatAnimation?.cancel();
  beatAnimation = audience.animate(reduced
    ? [{ filter: 'brightness(1.22)' }, { filter: 'brightness(1)' }]
    : [{ transform: 'translateY(-2px)' }, { transform: 'translateY(0)' }],
  { duration: 140, easing: reduced ? 'steps(1, end)' : 'ease-out' });
}
