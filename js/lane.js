// 2レーンの時間軸（上 MODEL・下 YOU）とミニマップを Canvas に描く。
import { PPQ, BAR } from './phrases.js';

export const C = {
  bg: '#171918', surface: '#212422', recessed: '#121413', subtle: '#343835', beat: '#4A4E48', bar: '#A5A396',
  text: '#F4F0DE', muted: '#A5A396', dim: '#6B6E63', accent: '#FF5738', bright: '#FF7D63',
  exact: '#3DDC84', off: '#FFB020', miss: '#FF453A', extra: '#38BDF8',
};
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';
const Y = { num: 11, bracket: 21, accent: 31, grace: 37, model: 44, you: 78, top: 20, bottom: 94 };

function fit(canvas, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = canvas.clientWidth;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w };
}

function dot(g, x, y, r, fill) {
  g.beginPath();
  g.arc(x, y, r + 1.5, 0, Math.PI * 2);
  g.fillStyle = C.bg;
  g.fill();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
}

// 表示窓の先頭（tick）。1小節は固定、複数小節はカーソルを 1/3 に止めて流す。
export function windowStart(ph, curTick) {
  if (ph.nBars <= 1) return 0;
  const lead = BAR / 3;
  return Math.max(0, Math.min((ph.nBars - 1) * BAR, curTick - lead));
}

// 3連・32分のまとまり（括弧を付ける範囲）
export function groups(ph) {
  const out = [];
  let cur = null;
  ph.units.forEach((u) => {
    if (u.div && cur && cur.div === u.div && u.tick - cur.last.tick === cur.last.dur && Math.floor(u.tick / PPQ) === cur.beat
      && (u.div !== 'triplet' || u.tick - cur.first.tick < 3 * u.dur)) {
      cur.last = u;
      cur.n++;
    } else {
      if (cur && cur.n >= 2) out.push(cur);
      cur = u.div ? { div: u.div, first: u, last: u, n: 1, beat: Math.floor(u.tick / PPQ) } : null;
    }
  });
  if (cur && cur.n >= 2) out.push(cur);
  return out;
}

// s: { ph, mode: 'listen'|'play'|'result'|'idle', curTick, winStart, nowMs, taps, jr, selected, cursor }
export function drawLane(canvas, s) {
  const { g, w } = fit(canvas, 104);
  const { ph } = s;
  const ox = 35;
  const dw = w - 38;
  const bw = dw / 4;
  const ws = s.winStart;
  const X = (tick) => ox + ((tick - ws) / PPQ) * bw;
  const tickOfMs = (ms) => ms / ph.msPerTick;

  g.clearRect(0, 0, w, 104);
  g.font = `700 8px ${MONO}`;
  g.fillStyle = C.dim;
  g.textBaseline = 'middle';
  g.fillText('MODEL', 0, Y.model);
  g.fillText('YOU', 0, Y.you);

  g.save();
  g.beginPath();
  g.rect(ox - 8, 0, dw + 16, 104);
  g.clip();

  // 目盛り
  const t0 = Math.floor(ws / PPQ) * PPQ;
  for (let t = t0; t <= ws + BAR + 1; t += PPQ) {
    if (t > ph.totalTicks) break;
    const x = X(t);
    const head = t % BAR === 0;
    g.fillStyle = head ? C.bar : C.beat;
    g.fillRect(x - (head ? 1 : 0.5), Y.top, head ? 2 : 1, Y.bottom - Y.top);
    if (t < ph.totalTicks && x >= ox - 1) {
      g.font = `700 12px ${MONO}`;
      g.fillStyle = head ? C.text : C.muted;
      g.fillText(String(((t % BAR) / PPQ) + 1), x + 4, Y.num);
      if (head && ph.nBars > 1 && x < ox + dw - 24) {
        g.font = `700 9px ${MONO}`;
        g.fillStyle = C.dim;
        g.fillText(`B${t / BAR + 1}`, x + 16, Y.num + 1);
      }
    }
  }
  g.fillStyle = C.subtle;
  g.fillRect(ox, Y.model - 0.5, dw, 1);
  g.fillRect(ox, Y.you - 0.5, dw, 1);

  // 括弧（3 / 32）
  const inBar = (tick) => !(s.mode === 'result' && ph.nBars > 1) || (tick >= ws && tick < ws + BAR);
  groups(ph).forEach((gr) => {
    if (!inBar(gr.first.tick)) return;
    // 表示窓の右端より先（次の小節）から始まる括弧は描かない
    if (gr.first.tick >= ws + BAR - 1) return;
    const x1 = X(gr.first.tick) - 3;
    const x2 = X(gr.last.tick) + 3;
    if (x2 < ox - 10 || x1 > ox + dw + 10) return;
    g.strokeStyle = C.dim;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x1, Y.bracket + 4);
    g.lineTo(x1, Y.bracket);
    g.lineTo(x2, Y.bracket);
    g.lineTo(x2, Y.bracket + 4);
    g.stroke();
    g.font = `700 9px ${MONO}`;
    g.fillStyle = C.muted;
    g.textAlign = 'center';
    const label = gr.div === 'triplet' ? '3' : '32';
    const tw = g.measureText(label).width + 4;
    g.fillStyle = C.bg;
    g.fillRect((x1 + x2) / 2 - tw / 2, Y.bracket - 5, tw, 9);
    g.fillStyle = C.muted;
    g.fillText(label, (x1 + x2) / 2, Y.bracket);
    g.textAlign = 'left';
  });

  const jr = s.jr;
  const status = new Map();
  if (jr) jr.results.forEach((r) => status.set(r.u.i, r));

  // MODEL レーン
  ph.units.forEach((u) => {
    const x = X(u.tick);
    if (x < ox - 20 || x > ox + dw + 20) return;
    if (!inBar(u.tick)) return;
    const age = s.nowMs - u.ms;
    const glow = u.accent ? 140 : 90;
    const lit = s.mode === 'listen' && age >= 0 && age < glow;
    const base = s.mode === 'listen' || s.mode === 'idle' ? C.text : C.muted;
    const col = lit ? C.accent : base;
    const r = u.accent ? 4.5 : u.ghost ? 2.6 : 3.5;

    // 装飾音
    if (u.graces.length) {
      const gx = u.graces.map((gr) => X(gr.tick));
      const tight = gx.length && x - gx[gx.length - 1] < 5.5;
      g.strokeStyle = base;
      g.lineWidth = 1;
      if (tight) {
        const cx = x - 6;
        dot(g, cx, Y.grace, 1.75, base);
        if (u.graces.length > 1) {
          g.font = `700 9px ${MONO}`;
          g.fillStyle = C.muted;
          g.textAlign = 'right';
          g.fillText(String(u.graces.length), cx - 3, Y.grace - 1);
          g.textAlign = 'left';
        }
        g.beginPath();
        g.moveTo(cx, Y.grace);
        g.quadraticCurveTo(x - 1, Y.grace - 3, x, Y.model - r - 1);
        g.stroke();
      } else {
        g.beginPath();
        g.moveTo(gx[gx.length - 1], Y.grace);
        g.quadraticCurveTo(x - 1, Y.grace - 3, x, Y.model - r - 1);
        g.stroke();
        u.graces.forEach((gr, k) => {
          const ga = s.nowMs - gr.ms;
          const gl = s.mode === 'listen' && ga >= 0 && ga < 50;
          dot(g, gx[k], Y.grace, 1.75, gl ? C.accent : base);
        });
      }
    }
    // アクセント記号
    if (u.accent) {
      g.strokeStyle = lit ? C.accent : base;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x - 4, Y.accent - 3);
      g.lineTo(x + 4, Y.accent);
      g.lineTo(x - 4, Y.accent + 3);
      g.stroke();
    }
    if (lit) {
      g.beginPath();
      g.arc(x, Y.model, 6.5, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,87,56,0.35)';
      g.fill();
    }
    const st = status.get(u.i);
    if (s.mode === 'result' && st) {
      drawMark(g, x, Y.model, st.status);
    } else {
      dot(g, x, Y.model, r, col);
    }
  });

  // YOU レーン：対応線 → 打点
  const taps = s.taps || [];
  const graceTaps = new Set();
  const extraSet = new Set(jr ? jr.extras : []);
  if (jr) {
    jr.results.forEach((r) => r.graceTaps.forEach((j) => graceTaps.add(j)));
    jr.results.forEach((r) => {
      if (r.tap < 0 || !inBar(r.u.tick)) return;
      const xm = X(r.u.tick);
      const xt = X(tickOfMs(taps[r.tap].ms));
      g.strokeStyle = r.status === 'exact' ? C.exact : C.off;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(xm, Y.model + 5);
      g.lineTo(xt, Y.you - 4);
      g.stroke();
    });
  }
  const owner = new Map();
  if (jr) jr.results.forEach((r) => { if (r.tap >= 0) owner.set(r.tap, r.u); r.graceTaps.forEach((j) => owner.set(j, r.u)); });
  const mainTaps = new Set(jr ? jr.results.map((r) => r.tap) : []);
  taps.forEach((t, j) => {
    const x = X(tickOfMs(t.ms));
    if (x < ox - 20 || x > ox + dw + 20) return;
    if (s.mode === 'result' && ph.nBars > 1) {
      const u = owner.get(j);
      let tk = u ? u.tick : tickOfMs(t.ms);
      tk = Math.max(0, Math.min(ph.totalTicks - 1, tk));
      if (!inBar(tk)) return;
    }
    const next = taps[j + 1];
    const settled = graceTaps.has(j) || mainTaps.has(j) || extraSet.has(j);
    const small = graceTaps.has(j) || (!settled && next && next.ms - t.ms < 55);
    const age = s.nowMs - t.ms;
    const drop = s.mode === 'play' && age >= 0 && age < 70 ? -3 * (1 - age / 70) : 0;
    if (extraSet.has(j)) {
      if (s.mode === 'result') drawMark(g, x, Y.you, 'extra');
      else dot(g, x, Y.you + drop, 3, C.extra);
    } else if (small) {
      dot(g, x, Y.you - 6 + drop, 2, C.accent);
    } else {
      dot(g, x, Y.you + drop, 3, C.accent);
    }
  });

  // 選択リング
  if (s.selected) {
    const { x, y } = s.selected(X, tickOfMs);
    g.strokeStyle = C.text;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, 6.5, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();

  // カーソル
  if (s.cursor != null) {
    const x = X(s.cursor.tick);
    const col = s.cursor.color;
    if (s.cursor.trail) {
      const grd = g.createLinearGradient(x - 14, 0, x, 0);
      grd.addColorStop(0, 'rgba(244,240,222,0)');
      grd.addColorStop(1, 'rgba(244,240,222,0.12)');
      g.fillStyle = grd;
      g.fillRect(x - 14, Y.top, 14, Y.bottom - Y.top);
    }
    g.fillStyle = col;
    g.fillRect(x - 1, Y.top - 2, 2, Y.bottom - Y.top + 4);
    g.beginPath();
    g.moveTo(x - 4, Y.top - 8);
    g.lineTo(x + 4, Y.top - 8);
    g.lineTo(x, Y.top - 2);
    g.closePath();
    g.fill();
  }
}

export function drawMark(g, x, y, status) {
  g.lineWidth = 2;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(x, y, 6.5, 0, Math.PI * 2);
  g.fillStyle = C.bg;
  g.fill();
  if (status === 'exact') {
    g.strokeStyle = C.exact;
    g.beginPath();
    g.moveTo(x - 4, y);
    g.lineTo(x - 1, y + 3.5);
    g.lineTo(x + 4.5, y - 3.5);
    g.stroke();
  } else if (status === 'off') {
    g.strokeStyle = C.off;
    g.beginPath();
    g.moveTo(x, y - 4.5);
    g.lineTo(x + 4.5, y + 3.5);
    g.lineTo(x - 4.5, y + 3.5);
    g.closePath();
    g.stroke();
  } else if (status === 'miss') {
    g.strokeStyle = C.miss;
    g.beginPath();
    g.moveTo(x - 4, y - 4);
    g.lineTo(x + 4, y + 4);
    g.moveTo(x + 4, y - 4);
    g.lineTo(x - 4, y + 4);
    g.stroke();
  } else {
    g.strokeStyle = C.extra;
    g.beginPath();
    g.moveTo(x - 4.5, y);
    g.lineTo(x + 4.5, y);
    g.moveTo(x, y - 4.5);
    g.lineTo(x, y + 4.5);
    g.stroke();
  }
  g.lineCap = 'butt';
}

// ミニマップ。mode 'play'（密度と現在小節）／'result'（判定の色）
export function drawMinimap(canvas, s) {
  const h = s.mode === 'result' ? 44 : 40;
  const { g, w } = fit(canvas, h);
  const { ph } = s;
  const n = ph.nBars;
  const gap = 2;
  const cw = (w - gap * (n - 1)) / n;
  g.clearRect(0, 0, w, h);
  const bodyY = 12;
  const bodyH = s.mode === 'result' ? 30 : 22;
  for (let b = 0; b < n; b++) {
    const x = b * (cw + gap);
    const cur = b === s.curBar;
    g.font = `700 10px ${MONO}`;
    g.textBaseline = 'middle';
    g.fillStyle = cur && s.mode === 'play' ? C.accent : C.muted;
    g.fillText(String(b + 1), x + 2, 6);
    g.fillStyle = cur && s.mode === 'play' ? 'rgba(255,87,56,0.18)' : C.surface;
    g.fillRect(x, bodyY, cw, bodyH);
    g.strokeStyle = cur ? (s.mode === 'play' ? C.accent : C.text) : C.subtle;
    g.lineWidth = cur ? (s.mode === 'play' ? 1.5 : 2) : 1;
    g.strokeRect(x + 0.5, bodyY + 0.5, cw - 1, bodyH - 1);
  }
  const xOf = (tick) => {
    const b = Math.min(n - 1, Math.floor(tick / BAR));
    return b * (cw + gap) + 3 + ((tick - b * BAR) / BAR) * (cw - 6);
  };
  if (s.mode === 'result' && s.jr) {
    const col = { exact: C.exact, off: C.off, miss: C.miss };
    s.jr.results.forEach((r) => {
      g.fillStyle = col[r.status];
      g.fillRect(xOf(r.u.tick) - 1, bodyY + 9, 2, 12);
    });
    s.jr.extras.forEach((j) => {
      const t = s.taps[j].ms / ph.msPerTick;
      if (t < 0 || t >= ph.totalTicks) return;
      g.fillStyle = C.extra;
      g.fillRect(xOf(t) - 1, bodyY + 9, 2, 12);
    });
  } else {
    ph.units.forEach((u) => {
      g.fillStyle = u.accent ? C.text : C.muted;
      const hh = u.accent ? 14 : 10;
      g.fillRect(xOf(u.tick) - 1, bodyY + (bodyH - hh) / 2, 2, hh);
    });
    if (s.winStart != null) {
      const total = ph.totalTicks;
      g.fillStyle = C.text;
      g.fillRect((s.winStart / total) * w, h - 4, (BAR / total) * w, 2);
    }
  }
  return { cw, gap };
}
