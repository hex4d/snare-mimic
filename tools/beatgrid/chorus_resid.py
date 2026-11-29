# サビ区間（ショート版 22〜38 小節）の2・4拍を、外れ値を除かずに全部測る。帯域ごと（高域はハットの影響を受ける、胴はハットが少ない）
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, hilbert
BPM, BAR0 = 157.9985, 0.7843; P = 60 / BPM
y, sr = sf.read('maou_inst_short_14_shining_star.wav'); y = y.mean(1) if y.ndim > 1 else y
def env(lo, hi):
    e = np.abs(hilbert(sosfiltfilt(butter(4, [lo, hi], btype='band', fs=sr, output='sos'), y)))
    return np.convolve(e, np.ones(44) / 44, 'same')
def attack(E, t, half=0.06):
    i0, i1 = int((t - half) * sr), int((t + half) * sr); best, bi = 0, None
    for a in range(i0, i1, 22):
        pre = E[a - 441:a].min() + 1e-9; post = E[a:a + 882].max()
        if post / pre > best: best, bi = post / pre, a
    fl = E[bi - 441:bi].min(); pk = E[bi:bi + 882].max()
    return (bi + int(np.argmax(E[bi:bi + 882] >= fl + .5 * (pk - fl)))) / sr - t, best
for name, lo, hi in [('高域 2-6k', 2000, 6000), ('胴 150-300', 150, 300), ('胴〜中域 180-1000', 180, 1000)]:
    E = env(lo, hi); rows = []
    for bar in range(20, 39):
        for q in (1, 3):
            d, st = attack(E, BAR0 + (bar * 4 + q) * P); rows.append((bar, q, d * 1000, st))
    r = np.array([x[2] for x in rows]); bars = np.array([x[0] for x in rows])
    pre = r[bars < 23]; ch = r[(bars >= 23) & (bars <= 38)]
    print(f'{name}: 直前(20-22) 中央値 {np.median(pre):+.1f}  サビ(23-38) n={len(ch)} 中央値 {np.median(ch):+.1f} ms, 10-90% {np.percentile(ch,10):+.1f}〜{np.percentile(ch,90):+.1f}, ±15内 {np.mean(np.abs(ch)<=15)*100:.0f}%, 前半8小節 {np.median(r[(bars>=23)&(bars<=30)]):+.1f} / 後半8小節 {np.median(r[(bars>=31)&(bars<=38)]):+.1f}')
