# STFT の振幅で 歌入り − カラオケ（周波数ごとにゲイン合わせ）。サビ前後の歌い出しを 16分ごと・細かい時刻で見る
import numpy as np, soundfile as sf
from scipy.signal import stft
v, sr = sf.read('maou_short_14_shining_star.wav'); k, _ = sf.read('maou_inst_short_14_shining_star.wav')
v = v.mean(1) if v.ndim > 1 else v; k = k.mean(1) if k.ndim > 1 else k; print("sr", sr, len(v)/sr, len(k)/sr)
n = 2048; hop = 256
f, t, V = stft(v, sr, nperseg=n, noverlap=n-hop); _, _, K = stft(k, sr, nperseg=n, noverlap=n-hop)
V = np.abs(V); K = np.abs(K)
# 周波数ごとのゲイン：間奏（歌のない区間）で合わせる。歌のない区間を 0.8〜6秒（イントロ）とする
m = (t > 0.8) & (t < 6)
g = (V[:, m] * K[:, m]).sum(1) / ((K[:, m]**2).sum(1) + 1e-12)
print('gain median (200-4k)', np.median(g[(f>200)&(f<4000)]))
D = np.maximum(V - g[:, None]*K, 0)
band = (f > 250) & (f < 3500)
voc = D[band].sum(0); inst = K[band].sum(0); tot = V[band].sum(0)
ratio = voc / (tot + 1e-9)
bar0, beat = 0.7843, 0.3797499
pk = np.percentile(voc, 99)
print('vocal share per 16th (0-9 scale); bar: slots')
for bar in range(18, 27):
    row = ''
    for s in range(16):
        t0 = bar0 + (bar*4 + s/4)*beat; t1 = t0 + beat/4
        sel = (t >= t0) & (t < t1)
        row += str(min(9, int(10*voc[sel].mean()/pk)))
        if s % 4 == 3: row += ' '
    print(bar, row)
# 22小節の後半〜23小節頭の細かい立ち上がり
print('fine 22.5〜23.25 (time, vocal level, share)')
for tt in np.arange(bar0 + 22.5*4*beat, bar0 + 23.25*4*beat, 0.02):
    i = np.argmin(abs(t-tt)); print(f'{tt:7.3f} bar {(tt-bar0)/(4*beat):6.3f}  {voc[i]/pk:5.2f} {ratio[i]:4.2f}')
# 声の立ち上がり（帯域別の正の差分の和）のピークを 22.6〜24.5 小節で列挙
from scipy.signal import find_peaks
Dl = np.log1p(D[band] * 50)
flux = np.maximum(np.diff(Dl, axis=1), 0).sum(0)
flux = np.convolve(flux, np.ones(3)/3, 'same')
t1 = t[1:]
sel = (t1 > bar0 + 22.6*4*beat) & (t1 < bar0 + 24.5*4*beat)
idx = np.where(sel)[0]
pk, pr = find_peaks(flux[idx], prominence=np.percentile(flux[idx], 80)*0.5, distance=int(0.09*sr/hop))
print('vocal onsets: time, bar.position(beats), offset from nearest 8th (ms)')
for p in pk:
    tt = t1[idx[p]]; bpos = (tt - bar0) / beat
    near8 = round(bpos*2)/2
    print(f'{tt:7.3f}  bar {int(bpos//4)} beat {bpos%4+1:5.2f}  d8 {(bpos-near8)*beat*1000:+6.1f}  strength {flux[idx[p]]:.1f}')
