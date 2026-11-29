# 曲の BPM と位相を、打楽器の立ち上がりの和が最大になる一定の格子として探す（シャイニングスターと同じ物差し）。
# 使い方：python gridfit.py 音源 予想BPM [探索幅]
import sys, numpy as np, librosa
fn, guess = sys.argv[1], float(sys.argv[2]); span = float(sys.argv[3]) if len(sys.argv) > 3 else 8
y, sr = librosa.load(fn, sr=44100, mono=True); hop = 64; fps = sr / hop
D = librosa.stft(y, n_fft=1024, hop_length=hop); _, P = librosa.decompose.hpss(D, margin=2.0)
S = np.abs(P); fr = librosa.fft_frequencies(sr=sr, n_fft=1024)
b = np.log1p(S[(fr >= 1500) & (fr < 5000)].sum(0)) + np.log1p(S[(fr >= 150) & (fr < 300)].sum(0))
on = np.maximum(0, np.diff(b, prepend=b[0]))
dur = len(y) / sr
def score(bpm, ph):
    per = 60 / bpm; t = np.arange(ph, dur - 0.05, per / 2)  # 8分の格子
    i = (t * fps).astype(int); return on[i].sum() / len(i)
best = (0, 0, 0)
for bpm in np.arange(guess - span, guess + span, 0.01):
    per = 60 / bpm
    for ph in np.arange(0, per / 2, 0.002):
        s = score(bpm, ph)
        if s > best[0]: best = (s, bpm, ph)
s, bpm, ph = best
for bpm2 in np.arange(bpm - 0.02, bpm + 0.02, 0.0005):
    for ph2 in np.arange(ph - 0.004, ph + 0.004, 0.0002):
        s2 = score(bpm2, ph2)
        if s2 > best[0]: best = (s2, bpm2, ph2)
s, bpm, ph = best
per = 60 / bpm
# 格子の各8分で、±40ms 以内の立ち上がりの最大の位置とのずれ（立ち上がりのはっきりした所だけ）
t = np.arange(ph, dur - 0.05, per / 2); lags = []
thr = np.percentile(on, 90)
for x in t:
    i = int(x * fps); w = int(0.04 * fps); seg = on[i - w:i + w]
    if len(seg) and seg.max() > thr: lags.append((np.argmax(seg) - w) / fps * 1000)
lags = np.array(lags)
print(f'{fn}: dur {dur:.2f}s  BPM {bpm:.4f}  phase {ph*1000:.1f} ms  8th-grid onsets n={len(lags)}  median {np.median(lags):+.1f} ms  <=15ms {np.mean(np.abs(lags)<=15)*100:.0f}%')
