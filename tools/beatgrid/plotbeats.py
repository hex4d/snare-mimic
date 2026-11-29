# サビ（ショート版 23〜30 小節）の2・4拍を ±50 ms で拡大した波形（カラオケ版、2 kHz 以上）。縦線＝確定した格子
import numpy as np, soundfile as sf, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy.signal import butter, sosfiltfilt
BPM, BAR0 = 157.9985, 0.7843; P = 60 / BPM
y, sr = sf.read('maou_inst_short_14_shining_star.wav'); y = y.mean(1) if y.ndim > 1 else y
hp = sosfiltfilt(butter(4, 2000, btype='high', fs=sr, output='sos'), y)
fig, ax = plt.subplots(4, 4, figsize=(16, 10))
for n, (bar, beat) in enumerate([(b, q) for b in range(23, 31) for q in (1, 3)]):
    t = BAR0 + (bar * 4 + beat) * P; i0, i1 = int((t - .05) * sr), int((t + .05) * sr)
    a = ax.flat[n]; tt = (np.arange(i0, i1) / sr - t) * 1000
    a.plot(tt, hp[i0:i1], lw=.6); a.axvline(0, color='r'); a.set_xticks(range(-50, 51, 10)); a.grid(alpha=.3)
    a.set_title(f'bar {bar} beat {beat+1}  (t={t:.3f}s)', fontsize=9)
plt.tight_layout(); plt.savefig('/tmp/claude-1000/-home-sho/7db1e606-ad7b-450b-b4e6-b22769cc98a2/scratchpad/backbeats.png', dpi=70)
