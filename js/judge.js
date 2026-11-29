// タップ列とフレーズを、時刻の近さで突き合わせる。
// 判定の単位は「本体＋装飾音」。装飾音は本体の直前のタップとして数える。
// 許容幅：EXACT は単位ごとの exact、OFF は good まで。good の外でも 55ms 以内なら OFF として拾う。
// taps: [{ms}]（演奏開始からの ms、時刻順）
// upToMs: この時刻までに許容幅が閉じた単位だけを判定する（プレイ中の途中経過用）。
export const POINTS = { exact: 100, off: 50, miss: 0 };
export const EXTRA_PENALTY = 40;

// ラフ（前打音3つ）は、1パッドの指打ちに合わせて2つ以上で満たしたことにする
export function graceNeeded(u) {
  return u.grace === 'ruff' ? Math.min(2, u.graces.length) : u.graces.length;
}

// 打撃と単位を、順番を保ったまま全体で最も無理のない対応にする（動的計画法）。
// 1つずつ前から決めると、32分のように隣と 50ms しか離れていない所で
// 「次の音に近い打撃」を奪い合い、MISS と EXTRA の二重罰が起きるため。
const COST_MISS = 100;
const COST_EXTRA = 60;
const COST_GRACE = 15;
const LOOSE = 55; // 許容幅の外でも、この ms までは OFF として拾う

export function judge(ph, taps, upToMs = Infinity) {
  const finalJudge = upToMs === Infinity;
  // 打撃が早いか遅いかで、その側の幅を使う
  const sideOf = (u, d) => (d < 0 ? u.early : u.late) || { exact: u.exact, good: u.good, loose: u.loose || Math.max(u.good, LOOSE) };
  const reachOf = (u) => (u.late ? u.late.loose : u.loose || Math.max(u.good, LOOSE));
  const units = ph.units.filter((u) => u.ms + reachOf(u) <= upToMs);
  const n = units.length;
  // 途中経過では、いまの時刻までの打撃を扱う（まだ閉じていない単位の近くの打撃は、下で EXTRA から外す）
  const idx = [];
  taps.forEach((t, j) => { if (finalJudge || t.ms <= upToMs) idx.push(j); });
  const m = idx.length;
  const T = idx.map((j) => taps[j].ms);

  const W = m + 1;
  const dp = new Float64Array((n + 1) * W).fill(Infinity);
  const how = new Int8Array((n + 1) * W); // 0: 打撃を余計とする 1: 単位を MISS 2+k: 前打音 k 個＋本体で対応
  dp[0] = 0;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const c = dp[i * W + j];
      if (c === Infinity) continue;
      if (j < m && c + COST_EXTRA < dp[i * W + j + 1]) { dp[i * W + j + 1] = c + COST_EXTRA; how[i * W + j + 1] = 0; }
      if (i < n) {
        if (c + COST_MISS < dp[(i + 1) * W + j]) { dp[(i + 1) * W + j] = c + COST_MISS; how[(i + 1) * W + j] = 1; }
        const u = units[i];
        const g = u.graces.length;
        const span = Math.max(90, g * 45 + 40);
        for (let k = 0; k <= g && j + k < m; k++) {
          const mt = T[j + k];
          const d = Math.abs(mt - u.ms);
          const reach = sideOf(u, mt - u.ms).loose;
          if (k > 0) {
            if (mt - T[j] > span) break;
            // 前打音は本体の目標時刻より前に始まり、打撃の間隔は 18ms 以上（同時の二重タップを前打音にしない）
            if (T[j] >= u.ms - 5) break;
            if (T[j + k] - T[j + k - 1] < 18) break;
            // 前打音はどれも本体の目標時刻より前（目標ちょうどの打撃を前打音へ降格しない）
            if (T[j + k - 1] >= u.ms - 5) continue;
          }
          if (d > reach) continue;
          const cost = c + (d / reach) * 50 + (graceNeeded(u) > k ? (graceNeeded(u) - k) * COST_GRACE : 0);
          const at = (i + 1) * W + j + k + 1;
          if (cost < dp[at]) { dp[at] = cost; how[at] = 2 + k; }
        }
      }
    }
  }

  // 後ろからたどる
  const results = new Array(n);
  const usedLocal = new Array(m).fill(false);
  const extraLocal = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const h = how[i * W + j];
    if (i === 0 || (j > 0 && h === 0)) { extraLocal.push(j - 1); j--; continue; }
    const u = units[i - 1];
    const r = { u, status: 'miss', delta: null, tap: -1, graceNeed: u.graces.length, graceHit: 0, graceAfter: false, graceTaps: [], graceOk: false };
    if (h === 1) { i--; results[i] = r; continue; }
    const k = h - 2;
    const main = j - 1;
    r.tap = idx[main];
    r.delta = T[main] - u.ms;
    for (let q = 1; q <= k; q++) { r.graceTaps.push(idx[main - q]); usedLocal[main - q] = true; }
    usedLocal[main] = true;
    r.graceHit = k;
    results[i - 1] = r;
    i--;
    j -= k + 1;
  }

  // 前打音が足りない単位で、本体の直後 60ms 以内に余計な打撃があれば「後ろに来た前打音」とみなす
  const extraSet = new Set(extraLocal);
  results.forEach((r) => {
    if (r.tap < 0 || r.graceHit >= graceNeeded(r.u)) return;
    const mt = taps[r.tap].ms;
    for (const q of [...extraSet].sort((a, b) => a - b)) {
      const t = T[q];
      if (t > mt && t - mt <= 60) { extraSet.delete(q); r.graceAfter = true; r.graceTaps.push(idx[q]); break; }
    }
  });

  results.forEach((r) => {
    if (r.tap < 0) return;
    r.graceOk = r.graceHit >= graceNeeded(r.u) && !r.graceAfter;
    r.status = Math.abs(r.delta) <= sideOf(r.u, r.delta).exact && r.graceOk ? 'exact' : 'off';
  });

  // 余計な打撃。途中経過では、まだ閉じていない単位の近くの打撃は数えない
  const extras = [];
  [...extraSet].sort((a, b) => a - b).forEach((q) => {
    const jj = idx[q];
    const t = taps[jj];
    if (!finalJudge) {
      if (t.ms + 100 > upToMs) return;
      const open = ph.units.some((u) => u.ms + reachOf(u) > upToMs && Math.abs(t.ms - u.ms) <= reachOf(u) + 150);
      if (open) return;
    }
    extras.push(jj);
  });

  const counts = { exact: 0, off: 0, miss: 0, extra: extras.length };
  results.forEach((r) => counts[r.status]++);
  const total = ph.units.length;
  // 打数の少ないステージでは、余計な1打の重みが大きくなりすぎないよう減点を弱める（12打で満額）
  const penalty = EXTRA_PENALTY * Math.min(1, total / 12);
  const raw = counts.exact * POINTS.exact + counts.off * POINTS.off - counts.extra * penalty;
  let score = Math.max(0, Math.min(100, Math.floor((raw / (total * 100)) * 100)));
  if (score === 100 && (counts.off || counts.miss || counts.extra)) score = 99;
  return { results, extras, counts, score };
}

// 叩いた瞬間に返す音を選ぶ。いちばん近い音（本体または装飾音）の強弱を返す。
// consumed[i] は、その音を返した打撃との距離（ms）。未使用は false。
// 先に使われた音でも、今の打撃のほうが近ければもう一度返す
// （GET READY の終わりのフライングが1拍目のアクセントを先に使ってしまう、を防ぐ）。
// ゴーストを返すときの距離の重み（design/AUDIBILITY.md）
export const GHOST_PICK = 1.35; // 16分（158 BPM で 95 ms）の境目が 54.6 ms ＝早い側の許容幅 55 ms の内側（実プレイ10周目）
export function pickResponse(hits, consumed, ms, window = 120) {
  const free = (i, d) => !consumed[i] || d < consumed[i];
  let best = -1;
  let bd = Infinity;
  let real = Infinity;
  for (let i = 0; i < hits.length; i++) {
    const d = Math.abs(hits[i].ms - ms);
    // ゴーストは、はっきりゴーストに近いときだけ返す。隣の強い音を少し早め・遅めに叩いたのに
    // ゴーストの小さい音が返らないように（距離を GHOST_PICK 倍に見る）
    const de = hits[i].ghost ? d * GHOST_PICK : d;
    if (free(i, d) && de < bd) { bd = de; real = d; best = i; }
    if (hits[i].ms - ms > window) break;
  }
  if (best < 0 || real > window) return null;
  // 単打を少し早めに叩いて装飾音に近くなっても、本体の音（アクセント）を返す
  // （装飾音と本体の中間より後ろなら本体とみなす）
  const h = hits[best];
  if (h.grace) {
    for (let i = best + 1; i < hits.length; i++) {
      if (hits[i].unit !== h.unit) break;
      if (!hits[i].grace) {
        if (ms > (h.ms + hits[i].ms) / 2 && free(i, Math.abs(hits[i].ms - ms))) best = i;
        break;
      }
    }
  }
  consumed[best] = Math.max(0.001, Math.abs(hits[best].ms - ms));
  return hits[best];
}
