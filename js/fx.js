// 演出のフック。見た目・演出のトラックがここ（と style.css）を作り込む。
// コア（game.js）は下の関数を呼ぶだけで、判定・音・進行には影響しない。
//
//   phase(name, info)  画面の段階が変わった。name: 'title' | 'countin-listen' | 'listen' | 'countin-play' | 'play' | 'result'
//                      info: { stage, final, song, bpm, bars }
//   beat(info)         拍の頭（お手本・プレイ中）。{ index, barHead, mode: 'listen'|'play' }
//   modelHit(info)     お手本の音が鳴った。{ vel, accent, ghost, grace }
//   tap(info)          プレイヤーが叩いた。{ vel, accent, ghost, grace, live, pad, verdict, deltaMs }（live=false は叩けない時間）
//                      verdict はその場の目安：'exact' | 'off' | 'extra' | 'grace'（確定の判定は結果で出る）。deltaMs は近い本体とのずれ（+ は遅い）
//   result(info)       結果が出た。{ score, passed, final, allClear, counts }
import { LEVELS, STAGES, SONGS, PASS_SCORE } from './phrases.js';
import { connectFeelAudio, feelTap, resetFeel } from './feel.js';
import { setVenue, setCrowd, scenePhase, strike, crowdBeat } from './scene.js';

const stages = [...STAGES, ...SONGS];
const game = document.getElementById('game');
const resultScreen = document.getElementById('result');
const lamps = document.getElementById('beatLamps').children;
const motion = matchMedia('(prefers-reduced-motion: reduce)');

// タイトルはコアが毎回描き直す。表示済みの進捗と自己ベストを組版する。
const band = document.getElementById('band1');
new MutationObserver(() => {
  if (band.querySelector('.stage-name')) return;
  const [stage, bars, bpm, best] = band.textContent.split(' ｜ ');
  const [code, name] = stage.split(' · ');
  if (!code || !name || !bars || !bpm) return;
  const details = document.createElement('small');
  details.className = 'stage-meta';
  details.append(band.querySelector('.fin') ?? code, `  /  ${bars}  /  ${bpm}`);
  const title = document.createElement('strong');
  title.className = 'stage-name';
  title.textContent = name;
  band.replaceChildren(details, title);
  if (best) {
    const badge = document.createElement('b');
    badge.className = 'best-ticket';
    badge.textContent = best;
    band.append(badge);
  }
}).observe(band, { childList: true });

// タブとピルは選択のたびに一緒に描き直される。
const pills = document.getElementById('pills');
new MutationObserver(() => {
  const tabs = document.getElementById('levels');
  for (const [selector, label] of [['.scene', '場面'], [':not(.scene)', '練習']]) {
    const buttons = tabs.querySelectorAll(':scope > .level-tab' + selector);
    if (!buttons.length) continue;
    const group = document.createElement('div');
    group.className = 'level-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    const heading = document.createElement('span');
    heading.className = 'group-label';
    heading.setAttribute('aria-hidden', 'true');
    heading.textContent = label;
    group.append(heading, ...buttons);
    tabs.append(group);
  }
  for (const tab of tabs.querySelectorAll('.level-tab')) {
    const level = LEVELS.find(item => item.id === tab.dataset.level);
    if (level) {
      tab.querySelector('b').textContent = level.short;
      tab.setAttribute('aria-label', level.label + ' ' + tab.querySelector('small').textContent);
    }
    const [done, total] = tab.querySelector('small').textContent.split('/').map(Number);
    const progress = total > 0 && Number.isFinite(done) ? 100 * done / total : 0;
    tab.style.setProperty('--progress', progress + '%');
    tab.setAttribute('aria-pressed', tab.classList.contains('sel'));
  }
  for (const pill of pills.querySelectorAll('.pill-btn')) {
    pill.setAttribute('aria-pressed', pill.classList.contains('sel'));
    const number = pill.querySelector('b').textContent;
    const bars = parseInt(pill.querySelector('small').textContent, 10);
    const cleared = pill.classList.contains('cleared') ? ', cleared' : '';
    pill.setAttribute('aria-label', `Stage ${number}, ${bars} ${bars === 1 ? 'bar' : 'bars'}${cleared}`);
  }
}).observe(pills, { childList: true });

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
let appliedPose;

// 同じフレームでは強い打撃を優先し、すでに出した姿勢の戻りタイマーを延ばさない。
function strikePending() {
  let pose;
  if (pending.has('accent')) pose = 'accent';
  else if (pending.has('normal')) pose = 'normal';
  else if (pending.has('ghost') || pending.has('grace')) pose = 'ghost';
  if (pose && pose !== appliedPose) {
    strike(pose);
    appliedPose = pose;
  }
}

function renderHits() {
  frame = 0;
  for (const [name, strength] of pending) {
    const { ms, start, end } = strokes[name];
    const reduced = motion.matches;
    const ghostVerdict = name === 'verdict' && lastVerdict.ghost;
    const opacity = strength * (ghostVerdict ? .78 : 1) * (reduced ? .9 : 1);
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
      layers.verdict.toggleAttribute('data-ghost', ghostVerdict);
      const timing = verdict === 'off' && Number.isFinite(deltaMs) ? (deltaMs < 0 ? ' EARLY' : ' LATE') : '';
      layers.verdict.textContent = marks[verdict] + timing;
    }
    active.set(name, layers[name].animate(keys, {
      duration: ghostVerdict ? 240 : ms, easing: 'ease-out',
    }));
  }
  strikePending();
  pending.clear();
  appliedPose = undefined;
}

function pulse(name, strength) {
  pending.set(name, Math.max(pending.get(name) || 0, strength));
  if (!frame) frame = requestAnimationFrame(renderHits);
}

function resetPad() {
  cancelAnimationFrame(frame);
  frame = 0;
  pending.clear();
  appliedPose = undefined;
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
  venue: setVenue,
  audio: connectFeelAudio,
  crowd(info) {
    if (info.event === 'miss' || info.event === 'reset') resetFeel();
    setCrowd(info);
  },
  phase(name, info) {
    if (name === 'result' || name === 'title') resetFeel();
    scenePhase(name);
    game.classList.toggle('song', !!info.song);
    if (name === 'result') {
      resultScreen.classList.toggle('song', !!info.song);
      resultScreen.style.setProperty('--bars', info.bars);
      const target = stages[info.stage - 1]?.pass ?? PASS_SCORE;
      resultScreen.style.setProperty('--target', target + '%');
      document.getElementById('resTarget').textContent = 'PASS ' + target + '+';
      document.getElementById('resHeading').textContent = info.song ? 'SONG RESULT' : 'RESULT';
    }
    resetPad();
    game.dataset.phase = name;
    for (const lamp of lamps) lamp.classList.remove('lit');
    delete resultScreen.dataset.outcome;
  },
  beat({ index, barHead, mode }) {
    if (mode === 'play') crowdBeat(index, motion.matches);
    if (mode === 'listen') pulse('beat', barHead ? 1 : .46);
    for (let i = 0; i < lamps.length; i++) lamps[i].classList.toggle('lit', i === index % lamps.length);
  },
  modelHit(hit) {
    pulse(voice(hit), .64 + hit.vel * .34);
    strikePending();
  },
  tap(hit) {
    if (!hit.live) {
      pulse('idle', .48);
      return;
    }
    feelTap(hit, game.classList.contains('song'));
    pulse(voice(hit), .7 + hit.vel * .3);
    lastVerdict = hit;
    pulse('verdict', 1);
  },
  result({ score, passed, allClear }) {
    resultScreen.style.setProperty('--score', score + '%');
    resultScreen.dataset.outcome = allClear ? 'final' : passed ? 'clear' : 'retry';
  },
};
