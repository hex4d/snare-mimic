# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "soundfile", "librosa"]
# ///
"""スネア真似ゲームの音楽解析ツール（信号処理のみ。機械学習は使わない）。

使い方は tools/beatgrid/README.md。入力の音源から、
  1. BPM と拍・小節の格子（信頼度つき）
  2. 原曲のスネアのアタック一覧（時刻・強さ・確からしさ）
  3. 格子からの残差の分布（一定のずれ／ドリフト／小節ごとのばらつき）
  4. （--chart）ゲームの譜面との突き合わせ
  5. （--click）格子のクリックを重ねた確認用の音声
を出す。
"""
import argparse, json, os, subprocess, sys
import numpy as np, soundfile as sf, librosa
from scipy.optimize import nnls
from scipy.signal import butter, sosfiltfilt, hilbert

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))


def load(fn):
    y, sr = librosa.load(fn, sr=SR, mono=True)
    return y


# ---- 1. 格子：打楽器成分の立ち上がりの和が最大になる一定の 8 分格子を探す
def perc_onset(y):
    hop = 64
    D = librosa.stft(y, n_fft=1024, hop_length=hop)
    _, P = librosa.decompose.hpss(D, margin=2.0)
    S = np.abs(P); fr = librosa.fft_frequencies(sr=SR, n_fft=1024)
    b = np.log1p(S[(fr >= 1500) & (fr < 5000)].sum(0)) + np.log1p(S[(fr >= 150) & (fr < 300)].sum(0))
    return np.maximum(0, np.diff(b, prepend=b[0])), SR / hop


def grid_score(on, fps, bpm, ph, t0, t1):
    per = 60 / bpm
    t = np.arange(ph + np.ceil((t0 - ph) / (per / 2)) * per / 2, t1 - 0.05, per / 2)
    i = (t * fps).astype(int)
    i = i[(i >= 0) & (i < len(on))]
    return on[i].mean() if len(i) else 0


def fit_grid(on, fps, guess, span, t0, t1, coarse=0.01):
    best = (0, 0, 0)
    for bpm in np.arange(guess - span, guess + span, coarse):
        per = 60 / bpm
        for ph in np.arange(0, per / 2, 0.002):
            s = grid_score(on, fps, bpm, ph, t0, t1)
            if s > best[0]: best = (s, bpm, ph)
    s, bpm, ph = best
    for b2 in np.arange(bpm - 2 * coarse, bpm + 2 * coarse, 0.0005):
        for p2 in np.arange(ph - 0.004, ph + 0.004, 0.0002):
            s2 = grid_score(on, fps, b2, p2, t0, t1)
            if s2 > best[0]: best = (s2, b2, p2)
    return best


# ---- 独立の物差し：時間領域の包絡の 50% 到達時刻＋直線回帰（verify_td.py と同じ考え方）
def td_attack(y, t, lo=2000, hi=6000, half=0.03, env=None):
    if env is None: env = band_env(y, lo, hi)
    i0, i1 = int((t - half) * SR), int((t + half) * SR)
    if i0 < int(0.02 * SR) or i1 + int(0.02 * SR) >= len(env): return None, 0
    best, bi = 0, None
    for j in range(0, i1 - i0, int(0.0005 * SR)):
        a = i0 + j
        pre = env[a - int(0.01 * SR):a].min() + 1e-9; post = env[a:a + int(0.02 * SR)].max()
        if post / pre > best: best, bi = post / pre, a
    floor = env[bi - int(0.01 * SR):bi].min(); peak = env[bi:bi + int(0.02 * SR)].max()
    k = bi + int(np.argmax(env[bi:bi + int(0.02 * SR)] >= floor + 0.5 * (peak - floor)))
    return k / SR, best


_env_cache = {}
def band_env(y, lo, hi):
    key = (id(y), lo, hi)
    if key not in _env_cache:
        sos = butter(4, [lo, hi], btype='band', fs=SR, output='sos')
        e = np.abs(hilbert(sosfiltfilt(sos, y)))
        _env_cache[key] = np.convolve(e, np.ones(44) / 44, 'same')
    return _env_cache[key]


# ---- 小節頭：拍ごとの和音（調和成分のクロマ）とベースの変化が、拍番号 mod 4 のどこで大きいか
def downbeat(y, bpm, ph, t1):
    y22 = librosa.resample(y, orig_sr=SR, target_sr=22050)
    yh = librosa.effects.harmonic(y22, margin=3.0)
    hop = 256; fps = 22050 / hop; per = 60 / bpm
    C = librosa.feature.chroma_cqt(y=yh, sr=22050, hop_length=hop)
    Cb = librosa.feature.chroma_cqt(y=yh, sr=22050, hop_length=hop, fmin=librosa.note_to_hz('E1'), n_octaves=2)
    nb = int((t1 - ph) / per) - 1
    def beat_chroma(M):
        X = np.array([M[:, int((ph + b * per) * fps):int((ph + (b + 1) * per) * fps)].mean(1) for b in range(nb)])
        return X / (X.sum(1, keepdims=True) + 1e-9)
    out = {}
    for name, M in [('chord', C), ('bass', Cb)]:
        X = beat_chroma(M)
        nov = np.r_[0, np.abs(np.diff(X, axis=0)).sum(1)]
        out[name] = [float(nov[m::4].mean()) for m in range(4)]
    score = np.array(out['chord']) + np.array(out['bass'])
    m = int(np.argmax(score)); srt = np.sort(score)[::-1]
    return m, float(srt[0] / srt[1]), out


# ---- 2. スネアのアタック：16分ごとに、スネア型・キック型・ハット型のテンプレートで非負最小二乗に分ける
def snare_attacks(y, bpm, bar0, nbars, bands=48):
    hop = 256; fps = SR / hop; per = 60 / bpm
    D = librosa.stft(y, n_fft=2048, hop_length=hop)
    _, Pp = librosa.decompose.hpss(D, margin=2.0)
    Pm = np.abs(Pp); fr = librosa.fft_frequencies(sr=SR, n_fft=2048)
    edges = np.geomspace(40, 16000, bands + 1)
    Bm = np.log1p(np.array([Pm[(fr >= edges[i]) & (fr < edges[i + 1])].sum(0) for i in range(bands)]))
    def rise(t):
        i = int(t * fps)
        if i < 4 or i + 6 >= Bm.shape[1]: return np.zeros(bands)
        return np.maximum(0, Bm[:, i:i + 6].max(1) - Bm[:, i - 4:i].mean(1))
    slots = {(b, q): rise(bar0 + (b * 4 + q / 4) * per) for b in range(nbars) for q in range(16)}
    mean = lambda qs: np.mean([slots[(b, q)] for b in range(nbars) for q in qs], axis=0)
    A = np.vstack([mean([4, 12]), mean([0, 8]), mean([2, 6, 10, 14])]).T  # スネア（2・4拍）、キック（1・3拍）、ハット（8分の裏）
    act = {k: nnls(A, v)[0] for k, v in slots.items()}
    ref = np.median([act[(b, q)][0] for b in range(nbars) for q in (4, 12)]) + 1e-9
    env = band_env(y, 2000, 6000)
    rows = []
    for (b, q), a in act.items():
        strength = a[0] / ref
        if strength < 0.45: continue
        share = a[0] / (a.sum() + 1e-9)
        tg = bar0 + (b * 4 + q / 4) * per
        ta, _ = td_attack(y, tg, env=env, half=min(0.03, per / 8))
        rows.append({'bar': b, 'slot16': q, 'grid_s': round(tg, 4), 'attack_s': None if ta is None else round(ta, 4),
                     'resid_ms': None if ta is None else round((ta - tg) * 1000, 1),
                     'strength': round(float(strength), 2), 'likelihood': round(float(share), 2)})
    rows.sort(key=lambda r: r['grid_s'])
    return rows


def residual_stats(rows, min_strength=0.7):
    r = np.array([x['resid_ms'] for x in rows if x['resid_ms'] is not None and x['strength'] >= min_strength])
    t = np.array([x['grid_s'] for x in rows if x['resid_ms'] is not None and x['strength'] >= min_strength])
    bars = np.array([x['bar'] for x in rows if x['resid_ms'] is not None and x['strength'] >= min_strength])
    if len(r) < 4: return None
    slope = np.polyfit(t, r, 1)[0] * 60
    bm = [float(np.median(r[bars == b])) for b in sorted(set(bars))]
    return {'n': int(len(r)), 'median_ms': float(np.median(r)), 'p10_ms': float(np.percentile(r, 10)), 'p90_ms': float(np.percentile(r, 90)),
            'within_15ms': float(np.mean(np.abs(r) <= 15)), 'drift_ms_per_min': float(slope), 'bar_median_sd_ms': float(np.std(bm)),
            'hist_5ms': {f'{int(lo)}..{int(lo) + 5}': int(((r >= lo) & (r < lo + 5)).sum()) for lo in np.arange(-30, 30, 5)}}


# ---- 4. 譜面との突き合わせ（js/phrases.js の曲の譜面を node で書き出して読む）
def chart_units(song_id):
    js = ("import('" + os.path.join(REPO, 'js', 'phrases.js') + "').then(({SONGS,compile})=>{const s=SONGS.find(x=>x.id==='" + song_id + "');"
          "const p=compile(s);console.log(JSON.stringify({s,u:p.units.map(u=>({ms:u.ms,pos:u.pos,vel:u.vel,accent:!!u.accent,ghost:!!u.ghost}))}))})")
    return json.loads(subprocess.check_output(['node', '-e', js]))


def compare_chart(d, version_key, attacks, y, bpm, bar0):
    s = d['s']
    v = next(x for x in s['versions'] if x['key'] == version_key)
    start = s['bar0Sec'] + (v['chorusBar'] + s.get('startBar', 0)) * 4 * s['beatSec']
    env = band_env(y, 2000, 6000)
    at = [a for a in attacks if a['attack_s'] is not None]
    rows = []
    for u in d['u']:
        t = start + u['ms'] / 1000
        per = 60 / bpm
        k = (t - bar0) / (per / 4)
        grid_off = (t - (bar0 + round(k) * per / 4)) * 1000  # 解析した格子の 16 分からのずれ
        near = min(at, key=lambda a: abs(a['grid_s'] - t)) if at else None
        orig = near is not None and abs(near['grid_s'] - t) < 0.02
        ta, _ = td_attack(y, t, env=env)
        rows.append({'pos': u['pos'], 'kind': 'A' if u['accent'] else 'g' if u['ghost'] else 'n', 'chart_s': round(t, 4),
                     'grid_off_ms': round(grid_off, 1), 'orig_snare': bool(orig),
                     'orig_strength': near['strength'] if orig else 0,
                     'attack_off_ms': None if ta is None else round((ta - t) * 1000, 1)})
    def summ(sel):
        x = np.array([r['attack_off_ms'] for r in sel if r['attack_off_ms'] is not None])
        return None if not len(x) else {'n': len(sel), 'median_ms': float(np.median(x)), 'within_15ms': float(np.mean(np.abs(x) <= 15))}
    return rows, {'all': summ(rows), 'on_original_snare': summ([r for r in rows if r['orig_snare']]),
                  'added': summ([r for r in rows if not r['orig_snare']]),
                  'max_grid_off_ms': float(max(abs(r['grid_off_ms']) for r in rows))}


# ---- 5. 確認用：格子のクリックを重ねる（小節の頭は高い音）
def click_mix(y, bpm, bar0, out, t0=0.0, t1=None, gain=0.6):
    t1 = t1 or len(y) / SR
    seg = y[int(t0 * SR):int(t1 * SR)] * gain
    per = 60 / bpm
    k0 = int(np.ceil((t0 - bar0) / per))
    for k in range(k0, int((t1 - bar0) / per) + 1):
        t = bar0 + k * per - t0
        i = int(t * SR)
        if i < 0 or i + 2000 >= len(seg): continue
        f = 2000 if k % 4 == 0 else 1200
        n = np.arange(1500)
        seg[i:i + 1500] += 0.35 * np.sin(2 * np.pi * f * n / SR) * np.exp(-n / 200)
    seg /= max(1.0, np.abs(seg).max() / 0.95)
    sf.write(out, seg, SR)


def main():
    ap = argparse.ArgumentParser(description='スネア真似ゲームの音楽解析（BPM・格子・スネア・譜面の突き合わせ）')
    ap.add_argument('audio')
    ap.add_argument('--bpm', type=float, required=True, help='BPM のおおよその値（この ± --span で探す）')
    ap.add_argument('--span', type=float, default=4)
    ap.add_argument('--from', dest='t0', type=float, default=0, help='格子を当てる区間の始め（秒）')
    ap.add_argument('--to', dest='t1', type=float, default=None, help='格子を当てる区間の終わり（秒）')
    ap.add_argument('--beats-per-bar', type=int, default=4)
    ap.add_argument('--chart', help='突き合わせる曲の id（js/phrases.js の SONGS）')
    ap.add_argument('--version', default='SHORT', help='譜面の版（SONGS の versions の key）')
    ap.add_argument('--click', help='クリックを重ねた確認用 wav の出力先（音源の権利に注意。配布しない）')
    ap.add_argument('--grid', nargs=2, type=float, metavar=('BPM', 'BAR0'),
                    help='確定した格子（BPM と 0小節目の頭の秒）を与える。格子の探索と小節頭の推定を飛ばし、スネア・残差・譜面の突き合わせをこの格子で出す（小節頭を人が確かめたあと 2・3 段目に使う）')
    ap.add_argument('--out', default='beatgrid-out')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    y = load(a.audio)
    dur = len(y) / SR
    t1 = a.t1 or dur
    on, fps = perc_onset(y)

    # 格子（全体）と、前半・後半それぞれの当てはめ（再現性）
    s, bpm, ph = fit_grid(on, fps, a.bpm, a.span, a.t0, t1)
    mid = (a.t0 + t1) / 2
    halves = [fit_grid(on, fps, bpm, min(1.0, a.span), lo, hi, coarse=0.005) for lo, hi in [(a.t0, mid), (mid, t1)]]
    per = 60 / bpm
    def phase_diff(h, lo, hi):
        # その区間の中央の時刻で、区間だけで当てた格子と全体の格子の 8 分の位置の差（ms）
        tc = (lo + hi) / 2
        def nearest(b, p_):
            e = 60 / b / 2; return p_ + round((tc - p_) / e) * e
        d = nearest(h[1], h[2]) - nearest(bpm, ph)
        e = per / 2; d = (d + e / 2) % e - e / 2
        return abs(d) * 1000
    # 鋭さ：BPM を ±0.3 動かしたときの得点の落ち
    sharp = s / max(grid_score(on, fps, bpm + 0.3, ph, a.t0, t1), grid_score(on, fps, bpm - 0.3, ph, a.t0, t1), 1e-9)

    # 拍の頭（8 分格子の位相を拍の頭へ。拍の頭のほうが立ち上がりが強いほうを採る）
    beat_ph = ph if grid_score(on, fps, bpm / 2, ph, a.t0, t1) >= grid_score(on, fps, bpm / 2, ph + per / 2, a.t0, t1) else ph + per / 2
    m, db_conf, db_detail = downbeat(y, bpm, beat_ph, t1)
    bar0 = beat_ph + m * per
    bar0 -= int(bar0 / (4 * per)) * 4 * per  # 0 小節目＝曲の頭に近い所へ
    fitted = {'bpm': round(bpm, 4), 'bar0_s': round(bar0, 4)}
    if a.grid:
        # 確定した格子を使う（探索した値は fitted に残して比べられるようにする）
        bpm, bar0 = a.grid
        per = 60 / bpm
    nbars = int((t1 - bar0) / (4 * per))

    # 独立の物差し：スネア高域の時間領域の立ち上がり（2・4 拍）を直線回帰
    env = band_env(y, 2000, 6000)
    pts = []
    for k in range(nbars * 4):
        if k % 4 in (1, 3):
            tg = bar0 + k * per
            if tg < a.t0 or tg > t1: continue
            ta, st = td_attack(y, tg, env=env, half=per / 4)
            if ta is not None: pts.append((k, ta, st))
    pts = np.array(pts)
    strong = pts[:, 2] > np.percentile(pts[:, 2], 40)
    kk, tt = pts[strong, 0], pts[strong, 1]
    A_ = np.vstack([kk, np.ones(len(kk))]).T
    per_td, off_td = np.linalg.lstsq(A_, tt, rcond=None)[0]

    grid = {
        'given': bool(a.grid), 'fitted': fitted,
        'bpm': round(bpm, 4), 'beat_period_s': round(per, 6), 'bar0_s': round(bar0, 4), 'beats_per_bar': a.beats_per_bar,
        'formula': f'小節 k の頭 = {bar0:.4f} + k × {4 * per:.5f} 秒',
        'confidence': {
            'bpm_halves': [round(h[1], 4) for h in halves], 'phase_halves_diff_ms': [round(phase_diff(halves[0], a.t0, mid), 1), round(phase_diff(halves[1], mid, t1), 1)],
            'peak_sharpness': round(float(sharp), 3),
            'independent_td_bpm': round(60 / per_td, 4), 'independent_td_phase_ms': round(((off_td - bar0) / per - round((off_td - bar0) / per)) * per * 1000, 1),
            'downbeat_ratio_best_vs_second': round(db_conf, 3), 'downbeat_detail': db_detail,
            # 小節頭は和音とベースの変化だけで決めるので弱い。比が 1.3 未満なら、歌のフレーズの頭・耳（--click）で確かめる
            'downbeat_uncertain': bool(db_conf < 1.3),
        },
    }
    attacks = [r for r in snare_attacks(y, bpm, bar0, nbars) if a.t0 <= r['grid_s'] <= t1]
    stats = residual_stats(attacks)
    result = {'audio': os.path.basename(a.audio), 'duration_s': round(dur, 3), 'grid': grid, 'residuals': stats, 'snare_attacks': attacks}
    if a.chart:
        rows, summ = compare_chart(chart_units(a.chart), a.version, attacks, y, bpm, bar0)
        result['chart'] = {'id': a.chart, 'version': a.version, 'summary': summ, 'hits': rows}
    json.dump(result, open(os.path.join(a.out, 'analysis.json'), 'w'), ensure_ascii=False, indent=1)
    with open(os.path.join(a.out, 'snare_attacks.csv'), 'w') as f:
        f.write('bar,slot16,grid_s,attack_s,resid_ms,strength,likelihood\n')
        for r in attacks: f.write(','.join(str(r[k]) for k in ['bar', 'slot16', 'grid_s', 'attack_s', 'resid_ms', 'strength', 'likelihood']) + '\n')
    if a.click:
        click_mix(y, bpm, bar0, a.click)

    c = grid['confidence']
    print(f"BPM {grid['bpm']}  {grid['formula']}" + (f"  （与えた格子。探索した値は BPM {fitted['bpm']}・0小節目 {fitted['bar0_s']} 秒）" if a.grid else ''))
    print(f"  信頼度：前半 {c['bpm_halves'][0]} / 後半 {c['bpm_halves'][1]} BPM、各半分の中央での位相の差 {c['phase_halves_diff_ms'][0]}／{c['phase_halves_diff_ms'][1]} ms、"
          f"鋭さ {c['peak_sharpness']}、独立の物差し {c['independent_td_bpm']} BPM・位相 {c['independent_td_phase_ms']:+} ms、小節頭 {c['downbeat_ratio_best_vs_second']}")
    if c['downbeat_uncertain'] and not a.grid:
        print(f"  注意：小節頭の決め手が弱い（比 {c['downbeat_ratio_best_vs_second']}）。歌のフレーズの頭や --click の音で確かめること。1 拍ずつずらした候補は bar0 + n × {per:.5f} 秒")
    if stats:
        print(f"  スネアの残差（強さ 0.7 以上 {stats['n']} 打）：中央値 {stats['median_ms']:+.1f} ms、10〜90% {stats['p10_ms']:+.1f}〜{stats['p90_ms']:+.1f} ms、"
              f"±15 ms 以内 {stats['within_15ms']*100:.0f}%、ドリフト {stats['drift_ms_per_min']:+.1f} ms/分、小節ごとの SD {stats['bar_median_sd_ms']:.1f} ms")
    if a.chart:
        sm = result['chart']['summary']
        for k in ['all', 'on_original_snare', 'added']:
            if sm[k]: print(f"  譜面 {k}: {sm[k]['n']} 打、立ち上がりとのずれ 中央値 {sm[k]['median_ms']:+.1f} ms、±15 ms 以内 {sm[k]['within_15ms']*100:.0f}%")
        print(f"  譜面の時刻と解析した格子（16 分）の差の最大 {sm['max_grid_off_ms']:.1f} ms")
    print(f"  出力：{a.out}/analysis.json, {a.out}/snare_attacks.csv" + (f", {a.click}" if a.click else ''))


if __name__ == '__main__':
    main()
