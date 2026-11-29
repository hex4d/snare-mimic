# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "soundfile", "librosa"]
# ///
"""拍単位の当てはまり：スネアのアタックが、拍のどの細分（16分、3連、6連、スウィング）に乗っているかを比べる。

  uv run tools/beatgrid/subdiv.py 音源 --grid BPM 小節頭 [--from 秒 --to 秒] [--out 出力.json] [--truth 譜面.json]

analyze.py は 16 分の枠ごとにスネアの強さを測るので、3 連やハネの打を拾えない。ここでは枠を決めずに立ち上がり
（打楽器成分のフラックスのピーク）からスネアらしい打を拾い、拍の中の位置（0〜1 拍）で表す。残差は
拍の割合（beat）と ms の両方で出す（ms は絶対値として残す）。--truth に dtx.py の JSON を渡すと、
譜面のスネアと突き合わせる（再現率・適合率、細分の判定が譜面と合うか）。
"""
import argparse, json
import numpy as np, librosa
from scipy.optimize import nnls
from scipy.signal import butter, sosfiltfilt, hilbert, find_peaks

SR = 44100
# 細分の候補：拍の中の点の集まり。単純なものから
GRIDS = {
    '8分': [0, 1 / 2],
    '16分': [0, 1 / 4, 1 / 2, 3 / 4],
    '3連（8分3連）': [0, 1 / 3, 2 / 3],
    '6連（16分3連）': [k / 6 for k in range(6)],
    '32分': [k / 8 for k in range(8)],
}
TOL = 0.035  # 拍の割合で、この距離以内なら「乗っている」（16分の 1/7、3連の 1/9 ほど）


def nearest(phi, pts):
    pts = np.array(pts + [1.0])
    d = phi[:, None] - pts[None, :]
    i = np.argmin(np.abs(d), axis=1)
    return d[np.arange(len(phi)), i], pts[i] % 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('audio')
    ap.add_argument('--grid', nargs=2, type=float, required=True, metavar=('BPM', 'BAR0'))
    ap.add_argument('--from', dest='t0', type=float, default=0)
    ap.add_argument('--to', dest='t1', type=float, default=None)
    ap.add_argument('--min-strength', type=float, default=0.45)
    ap.add_argument('--truth')
    ap.add_argument('--out')
    a = ap.parse_args()
    bpm, bar0 = a.grid; per = 60 / bpm
    y, _ = librosa.load(a.audio, sr=SR, mono=True)
    t1 = a.t1 or len(y) / SR

    # 打楽器成分のスペクトル（48 帯域）と、その立ち上がり
    hop = 256; fps = SR / hop
    D = librosa.stft(y, n_fft=2048, hop_length=hop)
    _, Pp = librosa.decompose.hpss(D, margin=2.0)
    Pm = np.abs(Pp); fr = librosa.fft_frequencies(sr=SR, n_fft=2048)
    edges = np.geomspace(40, 16000, 49)
    Bm = np.log1p(np.array([Pm[(fr >= edges[i]) & (fr < edges[i + 1])].sum(0) for i in range(48)]))
    def rise(i):
        if i < 4 or i + 6 >= Bm.shape[1]: return np.zeros(48)
        return np.maximum(0, Bm[:, i:i + 6].max(1) - Bm[:, i - 4:i].mean(1))
    flux = np.r_[0, np.maximum(0, np.diff(Bm, axis=1)).sum(0)]
    # 立ち上がりの候補（拍の枠を使わない）：フラックスのピーク
    lo, hi = int(a.t0 * fps), int(t1 * fps)
    pk, _ = find_peaks(flux[lo:hi], distance=int(0.045 * fps), prominence=np.percentile(flux[lo:hi], 70))
    pk = pk + lo
    R = np.array([rise(i) for i in pk])
    # 型：スネアが 2・4 拍にあるとは限らない（倍速のノリでは 8 分の裏）。小節の中の 8 分の 8 つの位置ごとに
    # 立ち上がりを平均し、胴（150〜400 Hz）の立ち上がりが強い位置をスネアの位置として型を作る（位置はデータで選ぶ）。
    # キックは 120 Hz 未満の立ち上がりが強い位置、ハットは 8 分の全部の位置の平均
    bands = edges[:-1]
    body_b, low_b = (bands >= 150) & (bands < 400), bands < 120
    nb = int((t1 - bar0) / per)
    bars_in = [b for b in range(nb // 4) if bar0 + b * 4 * per >= a.t0 and bar0 + (b + 1) * 4 * per <= t1]
    pos_mean = np.array([np.mean([rise(int((bar0 + (b * 4 + e / 2) * per) * fps)) for b in bars_in], axis=0) for e in range(8)])
    body_s = pos_mean[:, body_b].sum(1) - 0.5 * pos_mean[:, low_b].sum(1)
    sn_pos = [e for e in range(8) if body_s[e] >= 0.7 * body_s.max()]
    kick_pos = [int(np.argmax(pos_mean[:, low_b].sum(1)))]
    A = np.vstack([pos_mean[sn_pos].mean(0), pos_mean[kick_pos].mean(0), pos_mean.mean(0)]).T
    acts = np.array([nnls(A, r)[0] for r in R])
    ref = np.median([nnls(A, pos_mean[e])[0][0] for e in sn_pos]) + 1e-9
    clusters = {'snare_eighth_positions_in_bar': sn_pos, 'kick_eighth_position': kick_pos,
                'body_score_by_eighth': [round(float(x), 2) for x in body_s]}
    # 時刻はハットの少ない帯域（180〜1000 Hz）の包絡の立ち上がりの 50% 到達で細かく決める
    sos = butter(4, [180, 1000], btype='band', fs=SR, output='sos')
    env = np.convolve(np.abs(hilbert(sosfiltfilt(sos, y))), np.ones(44) / 44, 'same')
    def refine(t):
        i0, i1 = int((t - 0.025) * SR), int((t + 0.02) * SR)
        if i0 < 441 or i1 + 882 >= len(env): return t
        best, bi = 0, i0
        for a_ in range(i0, i1, 22):
            r = env[a_:a_ + 882].max() / (env[a_ - 441:a_].min() + 1e-9)
            if r > best: best, bi = r, a_
        fl = env[bi - 441:bi].min(); pkv = env[bi:bi + 882].max()
        return (bi + int(np.argmax(env[bi:bi + 882] >= fl + 0.5 * (pkv - fl)))) / SR
    hits = []
    for i, act in zip(pk, acts):
        s_ = act[0] / ref
        if s_ >= a.min_strength and act[0] >= act.sum() * 0.35:
            hits.append({'t_flux': i / fps, 't': refine(i / fps), 'strength': float(s_), 'likelihood': float(act[0] / (act.sum() + 1e-9))})
    t = np.array([h['t'] for h in hits])
    out = {'grid': {'bpm': bpm, 'bar0_s': bar0}, 'onset_clusters': clusters, 'snare_hits': len(hits)}
    out.update(fit_divisions(t, bpm, bar0, label='audio'))
    out['hits'] = [{'t': round(h['t'], 4), 'strength': round(h['strength'], 2)} for h in hits]
    if a.truth:
        C = json.load(open(a.truth))
        st = np.array([n['t'] for n in C['notes'] if n['lane'] == 'snare' and a.t0 <= n['t'] <= t1])
        used = np.zeros(len(t), bool); hit = 0; res_ms = []
        for x in st:
            if not len(t): break
            j = int(np.argmin(np.abs(t - x)))
            if abs(t[j] - x) <= 0.03 and not used[j]: used[j] = True; hit += 1; res_ms.append((t[j] - x) * 1000)
        out['truth'] = {'chart_snares': int(len(st)), 'recall': hit / max(1, len(st)), 'precision': float(used.sum() / max(1, len(t))),
                        'resid_ms_median': float(np.median(res_ms)) if res_ms else None,
                        'chart_divisions': fit_divisions(st, bpm, bar0, label='chart')}
    if a.out: json.dump(out, open(a.out, 'w'), ensure_ascii=False, indent=1)
    print(f"スネアらしい打 {len(hits)}（型にした 8 分の位置 {clusters['snare_eighth_positions_in_bar']}）")
    report(out, per)
    if a.truth:
        tr = out['truth']
        print(f"譜面：スネア {tr['chart_snares']}、音から拾えた割合（再現率） {tr['recall'] * 100:.0f}%、拾った打のうち譜面にある割合（適合率） {tr['precision'] * 100:.0f}%、時刻の残差 中央値 {tr['resid_ms_median']} ms")
        print('譜面そのもの（正確な打点）の細分：')
        report(tr['chart_divisions'], per, indent='  ')


# ---- 細分：1 小節を N 等分した格子（譜面作成ツールの想定。2 系と 3 系）。説明できるいちばん粗い N を選ぶ
DIVS = sorted([1, 2, 4, 8, 16, 32, 64, 3, 6, 12, 24, 48])
TOLS_MS = [5, 10, 15]


def assign(fbar, bar_ms, tol_ms):
    """各打（小節の中の位置 0〜1）に、許容 tol_ms で乗るいちばん粗い N を割り当てる。乗らなければ 0"""
    out = np.zeros(len(fbar), int); dist = np.full(len(fbar), np.nan)
    for i, f in enumerate(fbar):
        for n in DIVS:
            d = (f * n - np.round(f * n)) / n * bar_ms
            if abs(d) <= tol_ms: out[i] = n; dist[i] = d; break
    return out, dist


def fit_divisions(times, bpm, bar0, label=''):
    per = 60 / bpm; bar_ms = 4 * per * 1000
    if not len(times): return {}
    fbar = (((times - bar0) / (4 * per)) % 1)
    # 最寄りの格子点までの距離（ms と拍の割合）：2 系の最細（64）、3 系の最細（48）、両方の和集合
    def near(n): return (fbar * n - np.round(fbar * n)) / n * bar_ms
    d64, d48 = near(64), near(48)
    dU = np.where(np.abs(d64) < np.abs(d48), d64, d48)
    res = {'n': int(len(times)), 'nearest_ms': {
        'union_median_abs': float(np.median(np.abs(dU))), 'union_p90_abs': float(np.percentile(np.abs(dU), 90)),
        'binary64_median_abs': float(np.median(np.abs(d64))), 'ternary48_median_abs': float(np.median(np.abs(d48)))},
        'nearest_beat_frac_union_median_abs': float(np.median(np.abs(dU))) / (per * 1000), 'coverage': {}}
    rng = np.random.default_rng(1); rnd = rng.random(20000)
    for tol in TOLS_MS:
        nsel, dist = assign(fbar, bar_ms, tol)
        cov = float(np.mean(nsel > 0))
        chance = float(np.mean(assign(rnd, bar_ms, tol)[0] > 0))
        from collections import Counter
        cnt = Counter(int(x) for x in nsel)
        # 説明できるいちばん粗い N のうち、全体の 90% を覆う最小の N（2 系・3 系それぞれ）
        res['coverage'][f'{tol}ms'] = {'covered': cov, 'chance': chance, 'by_coarsest_N': {str(k): v for k, v in sorted(cnt.items())},
                                       'resid_ms_median_abs_assigned': float(np.nanmedian(np.abs(dist))) if np.any(nsel > 0) else None}
    # 2 系だけ・3 系だけで、許容 10 ms で何割取れるか
    def fam(ns, tol=10):
        def cov(f):
            ok = np.zeros(len(f), bool)
            for n in ns: ok |= np.abs((f * n - np.round(f * n)) / n * bar_ms) <= tol
            return float(np.mean(ok))
        return {'covered': cov(fbar), 'chance': cov(rnd)}
    res['family_coverage_10ms'] = {'2系(…64)': fam([1, 2, 4, 8, 16, 32, 64]), '3系(…48)': fam([3, 6, 12, 24, 48]),
                                   '16分まで': fam([1, 2, 4, 8, 16]), '12（8分3連）まで': fam([1, 2, 3, 4, 6, 12]),
                                   '16分と12まで（DTX でよく使う範囲）': fam([1, 2, 3, 4, 6, 8, 12, 16])}
    return res


def report(r, per, indent=''):
    if not r: return
    nm = r['nearest_ms']
    print(f"{indent}最寄りの格子点までの距離（ms、絶対値）：中央値 {nm['union_median_abs']:.1f}（{r['nearest_beat_frac_union_median_abs']:.3f} 拍）、90% 点 {nm['union_p90_abs']:.1f}"
          f"（2 系の 64 だけ {nm['binary64_median_abs']:.1f}、3 系の 48 だけ {nm['ternary48_median_abs']:.1f}）")
    for k, c in r['coverage'].items():
        print(f"{indent}許容 {k}：覆えた {c['covered'] * 100:.0f}%（でたらめな位置なら {c['chance'] * 100:.0f}%）、いちばん粗い N の内訳 {c['by_coarsest_N']}")
    print(f"{indent}許容 10ms の系統別（覆えた／でたらめなら）：" + '、'.join(f"{k} {v['covered'] * 100:.0f}%／{v['chance'] * 100:.0f}%" for k, v in r['family_coverage_10ms'].items()))


if __name__ == '__main__':
    main()
