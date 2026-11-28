// タップ列とフレーズを、時刻の近さで突き合わせる。
// 判定の単位は「本体＋装飾音」。装飾音は本体の直前のタップとして数える。
// taps: [{ms}]（演奏開始からの ms、時刻順）
// upToMs: この時刻までに許容幅が閉じた単位だけを判定する（プレイ中の途中経過用）。
export const POINTS = { exact: 100, off: 60, miss: 0 };
export const EXTRA_PENALTY = 40;

export function judge(ph, taps, upToMs = Infinity) {
  const used = new Array(taps.length).fill(false);
  const results = [];
  let prevMainMs = -Infinity;

  for (const u of ph.units) {
    if (u.ms + u.good > upToMs) break;
    // 次の単位（装飾音を含む）のほうが近い打撃は、この単位では使わない
    const nxt = ph.units[u.i + 1];
    const nextTimes = nxt ? [...nxt.graces.map((g) => g.ms), nxt.ms] : [];
    const closerToNext = (ms) => nextTimes.some((t) => Math.abs(ms - t) < Math.abs(ms - u.ms));
    const r = { u, status: 'miss', delta: null, tap: -1, graceNeed: u.graces.length, graceHit: 0, graceAfter: false, graceTaps: [] };

    let best = -1;
    let bd = Infinity;
    for (let j = 0; j < taps.length; j++) {
      if (used[j]) continue;
      const d = Math.abs(taps[j].ms - u.ms);
      if (d <= u.good && d < bd && !closerToNext(taps[j].ms)) { bd = d; best = j; }
    }

    if (best >= 0) {
      // 装飾音つきは、固まって叩かれたタップの最後を本体とみなす
      if (u.graces.length) {
        for (let j = best + 1; j < taps.length; j++) {
          if (used[j]) continue;
          if (taps[j].ms - taps[best].ms > 60) break;
          if (closerToNext(taps[j].ms)) break;
          if (Math.abs(taps[j].ms - u.ms) <= u.good) best = j;
        }
      }
      used[best] = true;
      r.tap = best;
      const mt = taps[best].ms;
      r.delta = mt - u.ms;

      if (u.graces.length) {
        const span = Math.max(90, u.graces.length * 45 + 40);
        for (let j = best - 1; j >= 0 && r.graceHit < u.graces.length; j--) {
          const t = taps[j];
          if (mt - t.ms > span || t.ms <= prevMainMs) break;
          if (used[j]) continue;
          used[j] = true;
          r.graceHit++;
          r.graceTaps.push(j);
        }
        if (r.graceHit < u.graces.length) {
          for (let j = best + 1; j < taps.length; j++) {
            const t = taps[j];
            if (t.ms - mt > 60) break;
            if (used[j]) continue;
            if (nxt && Math.abs(t.ms - nxt.ms) <= nxt.good) continue;
            used[j] = true;
            r.graceAfter = true;
            r.graceTaps.push(j);
            break;
          }
        }
      }
      r.status = Math.abs(r.delta) <= u.exact && r.graceHit === u.graces.length ? 'exact' : 'off';
      prevMainMs = mt;
    }
    results.push(r);
  }

  const extras = [];
  const finalJudge = upToMs === Infinity;
  taps.forEach((t, j) => {
    if (used[j]) return;
    if (!finalJudge) {
      if (t.ms + 100 > upToMs) return;
      const open = ph.units.some((u) => u.ms + u.good > upToMs && Math.abs(t.ms - u.ms) <= u.good + 150);
      if (open) return;
    }
    extras.push(j);
  });

  const counts = { exact: 0, off: 0, miss: 0, extra: extras.length };
  results.forEach((r) => counts[r.status]++);
  const n = ph.units.length;
  const raw = counts.exact * POINTS.exact + counts.off * POINTS.off - counts.extra * EXTRA_PENALTY;
  let score = Math.max(0, Math.min(100, Math.floor((raw / (n * 100)) * 100)));
  if (score === 100 && (counts.off || counts.miss || counts.extra)) score = 99;
  return { results, extras, counts, score };
}

// 叩いた瞬間に返す音を選ぶ。まだ使っていない一番近い音（本体または装飾音）の強弱を返す。
export function pickResponse(hits, consumed, ms, window = 120) {
  let best = -1;
  let bd = Infinity;
  for (let i = 0; i < hits.length; i++) {
    if (consumed[i]) continue;
    const d = Math.abs(hits[i].ms - ms);
    if (d < bd) { bd = d; best = i; }
    if (hits[i].ms - ms > window) break;
  }
  if (best < 0 || bd > window) return null;
  // 単打を少し早めに叩いて装飾音に近くなっても、本体の音（アクセント）を返す
  // （装飾音と本体の中間より後ろなら本体とみなす）
  const h = hits[best];
  if (h.grace) {
    for (let i = best + 1; i < hits.length; i++) {
      if (hits[i].unit !== h.unit) break;
      if (!hits[i].grace && !consumed[i]) {
        if (ms > (h.ms + hits[i].ms) / 2) best = i;
        break;
      }
    }
  }
  consumed[best] = true;
  return hits[best];
}
