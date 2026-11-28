// game.js から届く表示用の通知。音源と判定の時計はコアが管理する。
// phase(name, { stage, final, bpm, bars }), beat({ index, barHead, mode })
// modelHit({ vel, accent, ghost, grace }), tap({ vel, accent, ghost, grace, live, pad })
// result({ score, passed, final, allClear, counts })
const game = document.getElementById('game');
const resultScreen = document.getElementById('result');
const lamps = document.getElementById('beatLamps').children;
const motion = matchMedia('(prefers-reduced-motion: reduce)');

// 4つの打面レイヤーを使い回す。前打音の残光は直後の本打と別に消える。
const layers = Object.fromEntries(['normal', 'accent', 'ghost', 'grace'].map(name =>
  [name, document.querySelector('.impact.' + name)]));
const strokes = {
  normal: { ms: 180, start: .97, end: 1.04 },
  accent: { ms: 255, start: .99, end: 1.09 },
  ghost:  { ms: 125, start: .96, end: 1.01 },
  grace:  { ms: 85,  start: .99, end: 1.02 },
};
const pending = new Map();
const active = new Map();
let frame = 0;

function renderHits() {
  frame = 0;
  for (const [name, strength] of pending) {
    const { ms, start, end } = strokes[name];
    const reduced = motion.matches;
    const keys = reduced
      ? [{ opacity: strength * .65 }, { opacity: 0 }]
      : [{ opacity: strength, transform: 'scale(' + start + ')' },
         { opacity: 0, transform: 'scale(' + end + ')' }];
    active.get(name)?.cancel();
    active.set(name, layers[name].animate(keys, {
      duration: reduced ? 95 : ms, easing: 'cubic-bezier(.16,.7,.3,1)',
    }));
  }
  pending.clear();
}

function pulse(name, strength) {
  pending.set(name, Math.max(pending.get(name) || 0, strength));
  if (!frame) frame = requestAnimationFrame(renderHits);
}

function resetPad() {
  cancelAnimationFrame(frame);
  frame = 0;
  pending.clear();
  for (const animation of active.values()) animation.cancel();
  active.clear();
}
motion.addEventListener('change', resetPad);

function voice({ accent, grace, ghost }) {
  if (grace) return 'grace';
  if (ghost) return 'ghost';
  return accent ? 'accent' : 'normal';
}

export const fx = {
  phase(name) {
    resetPad();
    game.dataset.phase = name;
    for (const lamp of lamps) lamp.classList.remove('lit');
    delete resultScreen.dataset.outcome;
  },
  beat({ index }) {
    for (let i = 0; i < lamps.length; i++) lamps[i].classList.toggle('lit', i === index % lamps.length);
  },
  modelHit(hit) {
    pulse(voice(hit), .42 + hit.vel * .38);
  },
  tap(hit) {
    if (hit.live) pulse(voice(hit), .65 + hit.vel * .35);
    else pulse('grace', .38);
  },
  result({ passed, allClear }) {
    resultScreen.dataset.outcome = allClear ? 'final' : passed ? 'clear' : 'retry';
  },
};
