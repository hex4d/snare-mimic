// 入力した打撃だけに、ごく短い胴の響きとリムの光を足す。
const mode = new URLSearchParams(location.search).get('feel');
const strength = mode === 'off' ? 0 : mode === 'full' ? 1 : .55;
// full の連続EXACTでも通常ゴーストより小さくする（design/ui/FEEL.md の実測）。
const soundStrength = Math.min(strength, .7);
const rim = document.querySelector('.rim-response');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let audioContext;
let output;
let shell;
let exactRun = 0;
let flash;

export function connectFeelAudio({ ctx, dest }) {
  if (!strength) return;
  output = dest;
  if (ctx === audioContext) return;
  audioContext = ctx;
  // 2msで立ち上がる胴の低域と短い倍音。バッファはステージをまたいで再利用する。
  shell = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .075), ctx.sampleRate);
  const samples = shell.getChannelData(0);
  const rampSamples = ctx.sampleRate * .002;
  for (let i = 0; i < samples.length; i++) {
    const t = i / ctx.sampleRate;
    const body = Math.sin(2 * Math.PI * 155 * t) * Math.exp(-t / .014);
    const overtone = .35 * Math.sin(2 * Math.PI * 418 * t) * Math.exp(-t / .008);
    const envelope = Math.min(1, i / rampSamples, (samples.length - 1 - i) / rampSamples);
    samples[i] = (body + overtone) * envelope;
  }
}

export function resetFeel() {
  exactRun = 0;
  flash?.cancel();
}

reducedMotion.addEventListener('change', resetFeel);

export function feelTap(hit, song) {
  if (!strength || hit.verdict === 'grace') return;
  const exact = hit.verdict === 'exact';
  exactRun = exact ? exactRun + 1 : 0;
  flash?.cancel();
  if (!exact && hit.verdict !== 'off') return;

  const sustained = exactRun >= 4;
  if (shell && audioContext.state === 'running') {
    const source = audioContext.createBufferSource();
    const gain = audioContext.createGain();
    source.buffer = shell;
    const level = exact ? (sustained ? .23 : .19) : .075;
    gain.gain.value = level * soundStrength * hit.vel ** 1.35 * (song ? .35 : 1);
    source.connect(gain).connect(output);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
  }

  rim.dataset.mark = exact ? (sustained ? 'four' : 'two') : (hit.deltaMs < 0 ? 'early' : 'late');
  const opacity = strength * (hit.ghost ? .6 : 1);
  const frames = reducedMotion.matches
    ? [{ opacity }, { opacity: 0 }]
    : [{ opacity, transform: 'scale(.965)' }, { opacity, offset: .28 }, { opacity: 0, transform: 'scale(1)' }];
  flash = rim.animate(frames, { duration: reducedMotion.matches ? 100 : 160, easing: 'ease-out' });
}
