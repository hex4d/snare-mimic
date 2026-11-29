"""DTX 譜面（dtx.py の JSON）と analyze.py の結果（analysis.json）を突き合わせる。

  python tools/beatgrid/dtx_compare.py 譜面.json analysis.json [--tol 30]

出すもの：格子（BPM、拍の位相、小節頭）の正誤、スネアの拾えた割合（再現率）と余分（適合率）、
時刻の残差の分布、拾えなかった打・余分な打の特徴（強さ、ほかの楽器との重なり、細かさ）。
"""
import argparse, json
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('chart'); ap.add_argument('analysis'); ap.add_argument('--tol', type=float, default=30)
ap.add_argument('--min-strength', type=float, default=0.45)
a = ap.parse_args()
C = json.load(open(a.chart)); A = json.load(open(a.analysis))
tol = a.tol / 1000
g = A['grid']; bpm, bar0 = g['bpm'], g['bar0_s']; per = 60 / bpm
out = {}

# ---- 格子：譜面の拍（BPM が一定の区間）と比べる
cb = C['bpm']; changes = C['bpm_changes']
notes = C['notes']
# 譜面の拍の時刻（拍数→秒。dtx.py の beat と t の対応から線形に）
beats = np.array([n['beat'] for n in notes]); ts = np.array([n['t'] for n in notes])
k, b0 = np.polyfit(beats, ts, 1)  # 秒/拍、拍0 の秒（BPM 一定のとき）
chart_per = k; chart_beat0 = b0
# 譜面の小節頭：dtx の bar と beat から、各小節の頭の拍数
bar_heads = sorted({(n['bar'], round(n['beat'] - (float(n['pos'].split('/')[0]) / float(n['pos'].split('/')[1])) * 0, 4)) for n in notes})
first_bar_beat = {}
for n in notes:
    i, m_ = map(int, n['pos'].split('/'))
    # その小節の頭の拍数 = beat − 小節の長さ×4×i/m。小節の長さは dtx.py が持つ
    L = C['bar_length_changes'].get(str(n['bar']), C['bar_length_changes'].get(n['bar'], 1.0)) if isinstance(C['bar_length_changes'], dict) else 1.0
    first_bar_beat[n['bar']] = n['beat'] - 4 * L * i / m_
bh = np.array([chart_beat0 + first_bar_beat[b] * chart_per for b in sorted(first_bar_beat)])
# ツールの拍の頭と譜面の拍の頭の差（拍の中で、−半拍〜＋半拍）
def wrap(x, p): return (x + p / 2) % p - p / 2
beat_off = wrap(bar0 - chart_beat0, chart_per)
# ツールの小節頭が、譜面の小節頭から何拍ずれているか（4/4 の区間で）
bars44 = [b for b in sorted(first_bar_beat) if (C['bar_length_changes'].get(str(b), 1.0) if isinstance(C['bar_length_changes'], dict) else 1.0) == 1.0]
ref_bar = chart_beat0 + first_bar_beat[bars44[len(bars44) // 2]] * chart_per
bar_off_beats = wrap(bar0 - ref_bar, 4 * chart_per) / chart_per
out['grid'] = {'chart_bpm': cb, 'chart_bpm_changes': changes, 'tool_bpm': bpm, 'bpm_diff': bpm - 60 / chart_per,
               'beat_phase_off_ms': beat_off * 1000, 'beat_phase_ok': abs(beat_off) < 0.02,
               'downbeat_off_beats': round(bar_off_beats, 3), 'downbeat_ok': abs(bar_off_beats) < 0.1,
               'tool_downbeat_ratio': g['confidence']['downbeat_ratio_best_vs_second'], 'tool_downbeat_uncertain': g['confidence'].get('downbeat_uncertain')}

# ---- スネア
sn = [n for n in notes if n['lane'] == 'snare']
st = np.array([n['t'] for n in sn])
others = [n for n in notes if n['lane'] != 'snare']
ot = np.array([n['t'] for n in others])
att = [x for x in A['snare_attacks'] if x['strength'] >= a.min_strength]
at = np.array([x['attack_s'] if x['attack_s'] is not None else x['grid_s'] for x in att])
gt = np.array([x['grid_s'] for x in att])
# 解析した区間（ツールが小節を数えた範囲）に入る譜面のスネアだけを数える
t_lo, t_hi = (gt.min() - 0.05, gt.max() + 0.05) if len(gt) else (0, 0)
in_rng = (st >= t_lo) & (st <= t_hi)
hit = np.zeros(len(st), bool); res = np.full(len(st), np.nan)
used = np.zeros(len(at), bool)
for i, t in enumerate(st):
    if not in_rng[i]: continue
    j = int(np.argmin(np.abs(gt - t))) if len(gt) else -1
    if j >= 0 and abs(gt[j] - t) <= tol and not used[j]:
        hit[i] = True; used[j] = True; res[i] = (at[j] - t) * 1000
def ctx(n, t):
    near = ot[np.abs(ot - t) < 0.012]
    lanes = sorted({others[i]['lane'] for i in np.where(np.abs(ot - t) < 0.012)[0]})
    gaps = np.diff(st); idx = int(np.where(st == t)[0][0])
    gap = min([abs(st[idx] - st[idx - 1])] if idx > 0 else [9] + ([abs(st[idx + 1] - st[idx])] if idx + 1 < len(st) else [9]))
    return lanes, gap
feat_miss, feat_hit = [], []
for i, n in enumerate(sn):
    if not in_rng[i]: continue
    lanes, gap = ctx(n, n['t'])
    f = {'vol': n['vol'], 'with': lanes, 'gap_ms': round(gap * 1000), 'beat_in_bar': round((n['beat'] - first_bar_beat[n['bar']]) % 4, 3)}
    (feat_hit if hit[i] else feat_miss).append(f)
r = res[hit]
# 余分（譜面のスネアがない所でツールが拾った打）：そのときに鳴っている別の楽器
extra = []
for j in np.where(~used)[0]:
    t = gt[j]
    lanes = sorted({others[i]['lane'] for i in np.where(np.abs(ot - t) < 0.02)[0]})
    extra.append({'t': round(float(t), 3), 'strength': att[j]['strength'], 'with': lanes})
def summ(fs, key):
    from collections import Counter
    return dict(Counter(key(f) for f in fs).most_common(8))
out['snare'] = {
    'chart_snares_in_range': int(in_rng.sum()), 'tool_attacks': len(att), 'hit': int(hit.sum()),
    'recall': float(hit.sum() / max(1, in_rng.sum())), 'precision': float(used.sum() / max(1, len(att))),
    'resid_median_ms': float(np.median(r)) if len(r) else None, 'resid_p10_p90_ms': [float(np.percentile(r, 10)), float(np.percentile(r, 90))] if len(r) else None,
    'within_15ms': float(np.mean(np.abs(r) <= 15)) if len(r) else None,
    'miss_by_vol': summ(feat_miss, lambda f: f['vol']), 'hit_by_vol': summ(feat_hit, lambda f: f['vol']),
    'miss_by_with': summ(feat_miss, lambda f: '+'.join(f['with']) or 'alone'), 'hit_by_with': summ(feat_hit, lambda f: '+'.join(f['with']) or 'alone'),
    'miss_dense(<100ms)': sum(f['gap_ms'] < 100 for f in feat_miss), 'hit_dense(<100ms)': sum(f['gap_ms'] < 100 for f in feat_hit),
    'miss_off16': sum(abs(f['beat_in_bar'] * 4 - round(f['beat_in_bar'] * 4)) > 0.01 for f in feat_miss),
    'extra_by_with': summ(extra, lambda e: '+'.join(e['with']) or 'nothing'),
}
print(json.dumps(out, ensure_ascii=False, indent=1, default=float))
