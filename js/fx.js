// 演出のフック。見た目・演出のトラックがここ（と style.css）を作り込む。
// コア（game.js）は下の関数を呼ぶだけで、判定・音・進行には影響しない。
//
//   phase(name, info)  画面の段階が変わった。name: 'title' | 'countin-listen' | 'listen' | 'countin-play' | 'play' | 'result'
//                      info: { stage, final, bpm, bars }
//   beat(info)         拍の頭（お手本・プレイ中）。{ index, barHead, mode: 'listen'|'play' }
//   modelHit(info)     お手本の音が鳴った。{ vel, accent, ghost, grace }
//   tap(info)          プレイヤーが叩いた。{ vel, accent, ghost, grace, live, pad, verdict, deltaMs }（live=false は叩けない時間）
//                      verdict はその場の目安：'exact' | 'off' | 'extra' | 'grace'（確定の判定は結果で出る）。deltaMs は近い本体とのずれ（+ は遅い）
//   result(info)       結果が出た。{ score, passed, final, allClear, counts }
const game = document.getElementById('game');
const resultScreen = document.getElementById('result');
const lamps = document.getElementById('beatLamps').children;
const motion = matchMedia('(prefers-reduced-motion: reduce)');

// 選択時にコアが書き換えるメタ行は、小節数・テンポ・自己ベストを一緒に改行する。
const band = document.getElementById('band1');
new MutationObserver(() => {
  const tail = band.lastChild;
  if (tail?.nodeType !== Node.TEXT_NODE) return;
  const split = tail.data.indexOf(' ｜ ');
  if (split >= 0) {
    tail.data = tail.data.slice(0, split + 1) + tail.data.slice(split + 1).replaceAll(' ', '\u00a0');
  }
}).observe(band, { childList: true });

// 打面・拍・即時判定は別々の固定レイヤーで重ねる。
const strokes = {
  normal: { ms: 195, start: .92, end: 1.055 },
  accent: { ms: 255, start: .99, end: 1.09 },
  ghost:  { ms: 150, start: .90, end: 1.06 },
  grace:  { ms: 135, start: .97, end: 1.02 },
  beat:   { ms: 225, start: .99, end: 1.06 },
  idle:   { ms: 115, start: 1, end: 1 },
  verdict: { ms: 310, start: 1, end: 1 },
};
const layers = Object.fromEntries(Object.keys(strokes).map(name =>
  [name, document.querySelector('.impact.' + name)]));
const marks = { exact: '✓ EXACT', off: '△ OFF', extra: '+ EXTRA' };
let lastVerdict;
const pending = new Map();
const active = new Map();
let frame = 0;

function renderHits() {
  frame = 0;
  for (const [name, strength] of pending) {
    const { ms, start, end } = strokes[name];
    const reduced = motion.matches;
    const opacity = strength * (reduced ? .9 : 1);
    const keys = [{ opacity }, { opacity, offset: name === 'verdict' ? .65 : .24 }, { opacity: 0 }];
    if (!reduced && start !== end) {
      keys[0].transform = 'scale(' + start + ')';
      keys[2].transform = 'scale(' + end + ')';
    }
    active.get(name)?.cancel();
    if (name === 'verdict') {
      const { verdict, deltaMs } = lastVerdict;
      if (!marks[verdict]) continue;
      layers.verdict.dataset.judge = verdict;
      const timing = verdict === 'off' && Number.isFinite(deltaMs) ? (deltaMs < 0 ? ' EARLY' : ' LATE') : '';
      layers.verdict.textContent = marks[verdict] + timing;
    }
    active.set(name, layers[name].animate(keys, {
      duration: ms, easing: 'ease-out',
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
  phase(name, info) {
    if (name === 'result') resultScreen.style.setProperty('--bars', info.bars);
    resetPad();
    game.dataset.phase = name;
    for (const lamp of lamps) lamp.classList.remove('lit');
    delete resultScreen.dataset.outcome;
  },
  beat({ index, barHead, mode }) {
    if (mode === 'listen') pulse('beat', barHead ? 1 : .46);
    for (let i = 0; i < lamps.length; i++) lamps[i].classList.toggle('lit', i === index % lamps.length);
  },
  modelHit(hit) {
    pulse(voice(hit), .64 + hit.vel * .34);
  },
  tap(hit) {
    if (!hit.live) {
      pulse('idle', .48);
      return;
    }
    pulse(voice(hit), .7 + hit.vel * .3);
    lastVerdict = hit;
    pulse('verdict', 1);
  },
  result({ passed, allClear }) {
    resultScreen.dataset.outcome = allClear ? 'final' : passed ? 'clear' : 'retry';
  },
};
