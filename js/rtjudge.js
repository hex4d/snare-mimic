// リアルタイム型の即時判定。叩いた瞬間に、いちばん近い未判定の打と比べて確定する（画面・音に依存しない）。
export const EXACT_MS = 35;
export const EXTRA_COST = 25;
export class RtJudge {
  constructor(notes) {
    this.notes = notes; this.res = new Array(notes.length).fill(null); this.next = 0;
    this.extra = []; this.combo = 0; this.maxCombo = 0;
  }
  // 受け付ける幅を過ぎた打を MISS にする。新しく MISS になった打の番号を返す
  sweep(ms) {
    const out = [];
    while (this.next < this.notes.length) {
      const n = this.notes[this.next];
      if (this.res[this.next]) { this.next++; continue; }
      if (ms <= n.ms + n.late) break;
      this.res[this.next] = { status: 'miss', delta: null }; this.combo = 0; out.push(this.next); this.next++;
    }
    return out;
  }
  tap(ms) {
    this.sweep(ms);
    let best = -1; let bd = Infinity;
    for (let i = this.next; i < this.notes.length; i++) {
      const n = this.notes[i]; const d = ms - n.ms;
      if (d < -n.early) break;
      if (!this.res[i] && d <= n.late && Math.abs(d) < bd) { bd = Math.abs(d); best = i; }
    }
    if (best < 0) { this.extra.push(ms); this.combo = 0; return { verdict: 'extra', note: -1, deltaMs: null }; }
    const delta = ms - this.notes[best].ms; const status = Math.abs(delta) <= EXACT_MS ? 'exact' : 'off';
    this.res[best] = { status, delta };
    this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    return { verdict: status, note: best, deltaMs: delta };
  }
  finish() {
    this.sweep(Infinity);
    const counts = { exact: 0, off: 0, miss: 0, extra: this.extra.length };
    this.res.forEach((r) => counts[r.status]++);
    const total = this.notes.length;
    let score = total ? Math.floor(Math.max(0, counts.exact * 100 + counts.off * 50 - counts.extra * EXTRA_COST) / total) : 0;
    const ds = this.res.filter((r) => r.delta != null).map((r) => r.delta);
    const mean = ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null;
    return { counts, total, score, mean, maxCombo: this.maxCombo, deltas: ds };
  }
}
