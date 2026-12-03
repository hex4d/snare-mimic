"""realtime の BGM とスネアのスマホ帯域 (500 Hz - 8 kHz, 60 ms 窓) SNR・セクション別・強弱差を解析する"""
import json, sys
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

d = sys.argv[1]
sr = 44100
meta = json.load(open(f'{d}/rt_meta.json'))
sos = butter(4, [500, 8000], btype='band', fs=sr, output='sos')
db = lambda x: 10 * np.log10(np.mean(x ** 2) + 1e-12)

summary = {}
for tid, m in meta.items():
    t0 = m['t0']
    sn_raw, _ = sf.read(f'{d}/{tid}.snare.wav')
    bg_raw, _ = sf.read(f'{d}/{tid}.bgm.wav')
    bg_g_raw, _ = sf.read(f'{d}/{tid}.bgm_grace.wav')

    sn = sosfilt(sos, sn_raw)
    bg = sosfilt(sos, bg_raw)
    bg_g = sosfilt(sos, bg_g_raw)

    # 全体 RMS (dBFS)
    bgm_full_rms = db(bg_raw)
    bgm_phone_rms = db(bg)

    per = []
    for n in m['notes']:
        t = t0 + n['ms'] / 1000.0
        a, b = int(t * sr), int((t + 0.06) * sr)
        sn_db = db(sn[a:b])
        bg_db = db(bg[a:b])
        bg_g_db = db(bg_g[a:b])
        kind = 'F' if n['flam'] else ('A' if n['accent'] else 'x')
        sec_name = m['sections'][n['section']]['name']
        per.append({
            'i': n['i'], 'bar': n['bar'], 'beat': n['beat'], 'ms': round(n['ms'], 1),
            'kind': kind, 'sec': sec_name,
            'sn_db': round(sn_db, 2), 'bg_db': round(bg_db, 2),
            'diff_bgm': round(sn_db - bg_db, 2),
            'diff_bgm_grace': round(sn_db - bg_g_db, 2),
        })

    def stats(rows, key='diff_bgm'):
        if not rows:
            return None
        xs = [r[key] for r in rows]
        return {'count': len(xs), 'mean': round(float(np.mean(xs)), 2), 'min': round(float(np.min(xs)), 2), 'max': round(float(np.max(xs)), 2)}

    by_kind = {k: stats([r for r in per if r['kind'] == k]) for k in ['A', 'x', 'F']}
    by_sec = {}
    for s in m['sections']:
        rows = [r for r in per if r['sec'] == s['name']]
        if rows:
            by_sec[s['name']] = stats(rows)

    low_hits = [r for r in per if r['diff_bgm'] < 0]
    under_m4 = [r for r in per if r['diff_bgm'] < -4]
    acc_rows = [r for r in per if r['kind'] in ('A', 'F')]
    norm_rows = [r for r in per if r['kind'] == 'x']
    acc_vs_norm = round(float(np.mean([r['sn_db'] for r in acc_rows]) - np.mean([r['sn_db'] for r in norm_rows])), 2) if acc_rows and norm_rows else None

    summary[tid] = {
        'bgm_full_rms_db': round(bgm_full_rms, 2),
        'bgm_phone_rms_db': round(bgm_phone_rms, 2),
        'all_hits': stats(per),
        'by_kind': by_kind,
        'by_sec': by_sec,
        'acc_vs_norm_db': acc_vs_norm,
        'below_0db_count': len(low_hits),
        'below_m4db_count': len(under_m4),
        'lowest_5': sorted(per, key=lambda r: r['diff_bgm'])[:5],
    }

with open(f'{d}/rt_audio_report.json', 'w') as f:
    json.dump(summary, f, ensure_ascii=False, indent=2)

for tid, s in summary.items():
    print(f"=== {tid} (BGM full={s['bgm_full_rms_db']} dB, phone={s['bgm_phone_rms_db']} dB) ===")
    print(f"  ALL: {s['all_hits']} | <0dB: {s['below_0db_count']} | <-4dB: {s['below_m4db_count']} | A-x diff: {s['acc_vs_norm_db']} dB")
    print(f"  By kind: {s['by_kind']}")
    print(f"  By sec:  {s['by_sec']}")
    print(f"  Lowest 5: {[(r['i'], r['sec'], r['bar'], r['kind'], r['diff_bgm'], r['diff_bgm_grace']) for r in s['lowest_5']]}")
