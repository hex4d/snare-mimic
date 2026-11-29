# 格子の独立検証 その2。格子を作った手法（打楽器成分の帯域フラックスの和が最大になる格子を探索）とは
#  - 抽出（時間領域の包絡線の 50% 到達時刻。STFT・HPSS を使わない）
#  - 当てはめ（個々の立ち上がり時刻への外れ値を除いた直線回帰）
# が違う。信号処理のみ（機械学習なし）。
import sys, json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, hilbert

BPM, BAR0 = 157.9985, 0.7843
P = 60 / BPM
fn = sys.argv[1] if len(sys.argv) > 1 else 'maou_inst_short_14_shining_star.wav'
y, sr = sf.read(fn); y = y.mean(1) if y.ndim > 1 else y
dur = len(y) / sr

def envelope(lo, hi, smooth_ms=1.0):
    sos = butter(4, [lo, hi], btype='band', fs=sr, output='sos')
    e = np.abs(hilbert(sosfiltfilt(sos, y)))
    w = max(1, int(sr * smooth_ms / 1000))
    return np.convolve(e, np.ones(w) / w, 'same')

def attacks(env, grid_times, half_win):
    """各格子点の ±half_win で最大の立ち上がりを探し、その立ち上がりの 50% 到達時刻を返す"""
    out = []
    for t in grid_times:
        i0, i1 = int((t - half_win) * sr), int((t + half_win) * sr)
        if i0 < int(0.02 * sr) or i1 >= len(env): continue
        seg = env[i0:i1]
        # 立ち上がり：20 ms 先の最大と 10 ms 前の最小の比が最大になる所
        hop = int(0.0005 * sr)
        best, bi = 0, None
        for j in range(0, len(seg) - int(0.02 * sr), hop):
            pre = env[i0 + j - int(0.01 * sr):i0 + j].min() + 1e-9
            post = env[i0 + j:i0 + j + int(0.02 * sr)].max()
            if post / pre > best: best, bi = post / pre, j
        if bi is None: continue
        a = i0 + bi
        floor = env[a - int(0.01 * sr):a].min(); peak = env[a:a + int(0.02 * sr)].max()
        k = a + int(np.argmax(env[a:a + int(0.02 * sr)] >= floor + 0.5 * (peak - floor)))
        out.append((t, k / sr, best))
    return np.array(out)

def robust_fit(idx, t, iters=5, k=2.5):
    m = np.ones(len(t), bool)
    for _ in range(iters):
        A = np.vstack([idx[m], np.ones(m.sum())]).T
        per, off = np.linalg.lstsq(A, t[m], rcond=None)[0]
        r = t - (idx * per + off); s = 1.4826 * np.median(np.abs(r[m] - np.median(r[m])))
        m = np.abs(r - np.median(r[m])) < k * max(s, 0.002)
    return per, off, m

res = {}
nbeats = int((dur - BAR0) / P)
for name, lo, hi, which in [('kick 40-110Hz（1・3拍）', 40, 110, (0, 2)), ('snare 2-6kHz（2・4拍）', 2000, 6000, (1, 3)), ('snare-body 150-300Hz（2・4拍）', 150, 300, (1, 3))]:
    env = envelope(lo, hi)
    ks = [k for k in range(nbeats) if k % 4 in which]
    a = attacks(env, [BAR0 + k * P for k in ks], P / 4)
    strong = a[:, 2] > np.percentile(a[:, 2], 40)   # 立ち上がりのはっきりした 60%
    kk = np.array([round((g - BAR0) / P) for g in a[:, 0]])[strong]; tt = a[strong, 1]
    per, off, m = robust_fit(kk, tt)
    r = (tt - (BAR0 + kk * P)) * 1000          # 確定した格子からの残差
    rf = (tt - (off + kk * per)) * 1000        # この手法自身の直線からの残差
    bars = (kk // 4).astype(int)
    bar_med = {int(b): float(np.median(r[(bars == b) & m])) for b in sorted(set(bars[m]))}
    slope = np.polyfit(tt[m], r[m], 1)[0] * 60
    res[name] = {
        'n': int(m.sum()), 'of': len(a),
        'bpm_fit': 60 / per, 'beat0_fit_s': off, 'beat0_vs_grid_ms': (off - BAR0) * 1000,
        'resid_vs_grid_median_ms': float(np.median(r[m])), 'resid_vs_grid_iqr_ms': [float(np.percentile(r[m], 25)), float(np.percentile(r[m], 75))],
        'within_15ms': float(np.mean(np.abs(r[m] - np.median(r[m])) <= 15)),
        'drift_ms_per_min': float(slope), 'resid_own_fit_sd_ms': float(np.std(rf[m])),
        'bar_median_sd_ms': float(np.std(list(bar_med.values()))), 'per_bar_median_ms': bar_med,
    }
    np.save(f'/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/att_{lo}_{hi}.npy', a)

json.dump(res, open('verify2.json', 'w'), ensure_ascii=False, indent=1)
for k_, v in res.items():
    print(k_, {a: (round(b, 4) if isinstance(b, float) else b) for a, b in v.items() if a != 'per_bar_median_ms'})
