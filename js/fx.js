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
const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let hitTimer = 0;

export const fx = {
  phase() {},
  beat() {},
  modelHit() {},
  tap({ accent, live, pad }) {
    if (!pad) return;
    if (!live) {
      pad.classList.remove('shake');
      void pad.offsetWidth;
      pad.classList.add('shake');
      return;
    }
    clearTimeout(hitTimer);
    pad.classList.add('hit');
    pad.classList.toggle('acc', !!accent);
    hitTimer = setTimeout(() => pad.classList.remove('hit', 'acc'), 80);
    if (reduced) return;
    const w = document.createElement('div');
    w.className = 'wave';
    const rect = pad.getBoundingClientRect();
    const area = pad.parentElement.getBoundingClientRect();
    Object.assign(w.style, { left: `${rect.left - area.left}px`, top: `${rect.top - area.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    pad.parentElement.appendChild(w);
    setTimeout(() => w.remove(), 240);
  },
  result({ allClear }) {
    if (!allClear || reduced) return;
    const rp = document.getElementById('ripple');
    if (!rp) return;
    rp.classList.remove('go');
    void rp.offsetWidth;
    rp.classList.add('go');
  },
};
