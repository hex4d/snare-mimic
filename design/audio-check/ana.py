import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
sr = 44100
lv, _ = sf.read('lv.wav'); ch, _ = sf.read('chart.wav'); so, _ = sf.read('song.wav'); U = json.load(open('units.json'))
# スマホのスピーカーで出る帯域のめやす（500 Hz〜8 kHz）
sos = butter(4, [500, 8000], btype='band', fs=sr, output='sos')
db = lambda x: 10 * np.log10(np.mean(x**2) + 1e-12)
def seg(x, t, a=0.0, b=0.06): return x[int((t + a) * sr):int((t + b) * sr)]
print('== 段階ごと（ゲームと同じ経路。各3回の平均）')
names = ['ghost 0.30', 'grace 0.34', 'normal 0.72', 'accent 1.00']
lvf = sosfilt(sos, lv); ref = None; rows = []
for k, n in enumerate(names):
    pk = np.mean([20*np.log10(np.abs(seg(lv, 0.5+k*3+j, 0, .1)).max()) for j in range(3)])
    rms = np.mean([db(seg(lv, 0.5+k*3+j)) for j in range(3)])
    ph = np.mean([db(seg(lvf, 0.5+k*3+j)) for j in range(3)])
    rows.append((n, pk, rms, ph))
ref = rows[-1]
for n, pk, rms, ph in rows: print(f'{n:12s} peak {pk:6.1f} dBFS  RMS(60ms) {rms:6.1f} dB  phone-band {ph:6.1f} dB  vs accent {ph-ref[3]:+5.1f} dB')
print('== 曲モード：各打の音量と、同じ 60 ms の曲の音量（どちらもスマホ帯域）')
chf = sosfilt(sos, ch); sof = sosfilt(sos, so)
out = []
for i, u in enumerate(U):
    t = 0.5 + u['ms'] / 1000
    s = db(seg(chf, t)); m = db(seg(sof, t))
    kind = 'A' if u['accent'] else ('g' if u['ghost'] else 'n')
    out.append((i + 1, u['pos'], kind, u['vel'], s, m, s - m))
for kind in 'Agn':
    xs = [o for o in out if o[2] == kind]
    if xs: print(f'{kind}: n={len(xs)}  snare {np.mean([o[4] for o in xs]):6.1f} dB  song {np.mean([o[5] for o in xs]):6.1f} dB  margin mean {np.mean([o[6] for o in xs]):+5.1f}  min {min(o[6] for o in xs):+5.1f} dB')
json.dump(out, open('perhit.json', 'w'))
print('== 全打（番号 位置 種類 vel 打音 曲 差）')
for o in out: print(f'{o[0]:2d} {o[1]:>10s} {o[2]} {o[3]:.2f} {o[4]:6.1f} {o[5]:6.1f} {o[6]:+6.1f}')
