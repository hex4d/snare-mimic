"""場面のステージを制作手順（design/PIPELINE.md）の 3′ の数値の条件で確かめる。render.cjs の出力を読む。

  uv run --with numpy --with scipy --with soundfile python tools/scenecheck/check.py 出力フォルダ

- 打数（章の階段の目安：入口 6〜10 打、応用 12〜24 打）
- 3(d)：隣り合う本体の打の間隔 60 ms 以上、ゴーストの返り音の境目（0.574 d）がその側の good 以上
- 3(e)：スマホ帯域（500 Hz〜8 kHz、打の頭から 60 ms）で、打音と同じ窓の BGM の差。ゴーストは平均 0 dB 以上・最小 −5 dB 以上、
        −4 dB 未満の打は人の耳で確かめる打として出す。ゴーストはアクセントより 6 dB 以上小さい
"""
import json, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

d = sys.argv[1]; sr = 44100
M = json.load(open(f'{d}/stages.json'))
sos = butter(4, [500, 8000], btype='band', fs=sr, output='sos')
db = lambda x: 10 * np.log10(np.mean(x ** 2) + 1e-12)
GP = 1.35 / 2.35
rows = []
for sid, m in M.items():
    sn = sosfilt(sos, sf.read(f'{d}/{sid}.snare.wav')[0]); bg = sosfilt(sos, sf.read(f'{d}/{sid}.bgm.wav')[0])
    U = m['units']; per = []
    for u in U:
        t = m['play'] + u['ms'] / 1000; a, b = int(t * sr), int((t + 0.06) * sr)
        k = 'A' if u['accent'] else ('g' if u['ghost'] else 'n')
        per.append((k, db(sn[a:b]), db(bg[a:b]), u['pos']))
    gaps = np.diff([u['ms'] for u in U]) if len(U) > 1 else np.array([999])
    pick_bad = []
    for i, u in enumerate(U):
        if i and U[i - 1]['ghost'] and not u['ghost'] and GP * (u['ms'] - U[i - 1]['ms']) < u['early']['good'] - 1e-6: pick_bad.append(u['pos'])
        if i + 1 < len(U) and U[i + 1]['ghost'] and not u['ghost'] and GP * (U[i + 1]['ms'] - u['ms']) < u['late']['good'] - 1e-6: pick_bad.append(u['pos'])
    def stat(k):
        xs = [s - b for kk, s, b, _ in per if kk == k]
        return (len(xs), float(np.mean(xs)), float(np.min(xs))) if xs else (0, None, None)
    acc = [s for k, s, _, _ in per if k == 'A']; gh = [s for k, s, _, _ in per if k == 'g']
    low = [(p, k, round(s - b, 1)) for k, s, b, p in per if s - b < -4]
    rows.append(dict(id=sid, scene=m['scene'], bpm=m['bpm'], bars=m['nBars'], hits=len(U), min_gap_ms=round(float(gaps.min()), 1),
                     pick_bad=pick_bad, A=stat('A'), n=stat('n'), g=stat('g'),
                     ghost_vs_accent_db=round(float(np.mean(acc) - np.mean(gh)), 1) if acc and gh else None, low=low))
f = lambda s: '—' if s[0] == 0 else f'{s[0]}打 平均{s[1]:+.1f} 最小{s[2]:+.1f}'
print('| ステージ | BPM | 小節 | 打数 | 最短間隔 ms | 返り音 | アクセント | 通常 | ゴースト | ゴースト−アクセント | −4 dB 未満 |')
print('|---|---:|---:|---:|---:|---|---|---|---|---:|---|')
for r in rows:
    print(f"| {r['id']} | {r['bpm']} | {r['bars']} | {r['hits']} | {r['min_gap_ms']} | {'OK' if not r['pick_bad'] else r['pick_bad']} | {f(r['A'])} | {f(r['n'])} | {f(r['g'])} | {r['ghost_vs_accent_db'] if r['ghost_vs_accent_db'] is not None else '—'} | {len(r['low'])} |")
json.dump(rows, open(f'{d}/check.json', 'w'), ensure_ascii=False, indent=1)
