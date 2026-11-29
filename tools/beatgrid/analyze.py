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
import argparse
import csv
import json
import os
import subprocess

import numpy as np, soundfile as sf, librosa
from scipy.ndimage import maximum_filter1d
from scipy.optimize import nnls
from scipy.signal import butter, find_peaks, sosfiltfilt, hilbert

if __package__:
    from .subdiv import fit_divisions
else:
    from subdiv import fit_divisions

SR = 44100
SAMPLE_TIME_TOLERANCE = 0.5 / SR + 1e-9
TD_BANDS = {'high': (2000, 6000), 'mid': (180, 1000)}
DOWNBEAT_RATIO = 1.3
SNARE_MIN = 0.45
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
    low = np.log1p(S[(fr >= 40) & (fr <= 125)].sum(0))
    return np.maximum(0, np.diff(b, prepend=b[0])), np.maximum(0, np.diff(low, prepend=low[0])), SR / hop


def grid_samples(on, fps, step, ph, t0, t1):
    t = np.arange(ph + np.ceil((t0 - ph) / step) * step, t1 - 0.05, step)
    i = (t * fps).astype(int)
    i = i[(i >= 0) & (i < len(on))]
    return on[i]


def grid_score(on, fps, bpm, ph, t0, t1):
    samples = grid_samples(on, fps, 30 / bpm, ph, t0, t1)
    return float(samples.mean()) if len(samples) else 0.0


def fit_grid(on, fps, guess, span, t0, t1, coarse=0.01):
    best = (0, 0, 0)
    for bpm in np.arange(guess - span, guess + span, coarse):
        per = 60 / bpm
        for ph in np.arange(0, per / 2, 0.002):
            s = grid_score(on, fps, bpm, ph, t0, t1)
            if s > best[0]: best = (s, bpm, ph)
    s, bpm, ph = best
    if not s:
        return None
    for b2 in np.arange(bpm - 2 * coarse, bpm + 2 * coarse, 0.0005):
        for p2 in np.arange(ph - 0.004, ph + 0.004, 0.0002):
            s2 = grid_score(on, fps, b2, p2, t0, t1)
            if s2 > best[0]: best = (s2, b2, p2)
    return best


def windowed_onsets(on, fps, ms):
    return maximum_filter1d(on, size=2 * round(ms / 1000 * fps) + 1)


def phase_distance(a, b, step):
    return (a - b + step / 2) % step - step / 2


def mean_or_zero(values):
    return float(np.mean(values)) if len(values) else 0.0


def pulse_contrast(values, every):
    if len(values) < 4 * every:
        return None
    cycles = values[:len(values) // every * every].reshape(-1, every)
    level = cycles.mean()
    if level <= 1e-9:
        return None
    # Score a phase pattern only to the extent it repeats across separate cycles.
    even, odd = cycles[::2].mean(axis=0), cycles[1::2].mean(axis=0)
    common = np.mean((even - even.mean()) * (odd - odd.mean()))
    return round(float(np.sqrt(max(0, common)) / level), 3)


def balance_eighths(values):
    balanced = values.copy()
    for q in (0, 1):
        level = mean_or_zero(values[q::2])
        balanced[q::2] /= max(level, 0.10 * mean_or_zero(values), 1e-9)
    return balanced


def pulse_diagnostics(on, low_on, fps, bpm, beat_ph, dur, meter):
    per = 60 / bpm
    local = windowed_onsets(on, fps, min(18, 1000 * per / 28))
    pulse, quarter1, straight, quarter3, triplet1, triplet2 = [
        mean_or_zero(grid_samples(local, fps, per, beat_ph + q * per, 0, dur))
        for q in (0, 0.25, 0.5, 0.75, 1 / 3, 2 / 3)
    ]
    scores = {'beat': pulse, 'sixteenth_first': quarter1, 'straight_offbeat': straight,
              'sixteenth_last': quarter3,
              'triplet_first': triplet1, 'triplet_second': triplet2}
    triplet = max(triplet1, triplet2)
    binary = max(straight, (quarter1 + quarter3) / 2)
    swing = triplet > 1.3 * max(binary, 1e-9) and triplet > 0.18 * max(pulse, 1e-9)
    # Remove the common strong/weak eighth-note alternation for even cycles.
    series = [balance_eighths(grid_samples(signal, fps, per / 2, beat_ph, 0, dur))
              for signal in (local, windowed_onsets(low_on, fps, 25))]
    accents = {}
    for every in sorted({6, 7, 8, 10, 12, 14, 2 * meter}):
        values = [pulse_contrast(signal, every) for signal in series]
        scores_at_period = [value for value in values if value is not None]
        if scores_at_period:
            accents[str(every)] = max(scores_at_period)
    target = accents.get(str(2 * meter))
    alternate = []
    if target is not None:
        for key, value in accents.items():
            size = int(key)
            if size != 2 * meter and value > max(1.30 * target, target + 0.08, 0.15):
                if not any(size % shorter == 0 and value < 1.2 * accents[str(shorter)] for shorter in alternate):
                    alternate.append(size)
    return {'offbeat_scores': scores, 'triplet_suspected': bool(swing),
            'accent_contrast_by_eighths': accents, 'alternate_accent_cycles_eighths': alternate}


def subdivision_diagnostics(on, fps, bpm, bar0):
    # Pick peaks before looking at the grid so 3連 onsets can enter the comparison.
    positive = on[on > 0]
    if not len(positive):
        return None
    min_spacing = min(0.04, (60 / bpm) / 12)
    peaks, _ = find_peaks(on, distance=max(1, round(min_spacing * fps)),
                          prominence=max(float(np.percentile(positive, 85)), float(on.max()) * 0.06))
    if len(peaks) < 8:
        return None
    fit = fit_divisions(peaks / fps, bpm, bar0)
    families = fit['family_coverage_10ms']
    binary = families['16分まで']
    ternary = families['12（8分3連）まで']
    excess = {name: f['covered'] - f['chance'] for name, f in [('binary', binary), ('ternary', ternary)]}
    fit['coarse_excess_10ms'] = excess
    fit['ternary_supported'] = (ternary['covered'] >= 0.35 and excess['ternary'] >= 0.20
                                and excess['ternary'] - excess['binary'] >= 0.10)
    return fit


def tempo_aliases(on, fps, bpm, ph, dur):
    local = windowed_onsets(on, fps, 10)
    base = grid_score(local, fps, bpm, ph, 0, dur)
    if base <= 0:
        return []
    aliases = []
    for factor in (0.5, 2):
        candidate = bpm * factor
        score = max(grid_score(local, fps, candidate, p, 0, dur)
                    for p in np.arange(0, 30 / candidate, 0.004))
        ratio = score / base
        aliases.append({'bpm': round(candidate, 4), 'score_ratio': round(ratio, 3),
                        'mass_ratio': round(ratio * factor, 3),
                        'plausible': bool(ratio >= 0.42 and ratio * factor >= 0.80)})
    return aliases


# ---- 独立の物差し：時間領域の包絡の 50% 到達時刻＋直線回帰（verify_td.py と同じ考え方）
def td_attack(env, t, min_rise, half=0.03):
    i0, i1 = int((t - half) * SR), int((t + half) * SR)
    if i0 < int(0.02 * SR) or i1 + int(0.02 * SR) >= len(env): return None, 0
    min_rise = max(min_rise, 0.15 * float(env[i0:i1 + int(0.02 * SR)].max()))
    best, bi = 0, None
    for j in range(0, i1 - i0, int(0.0005 * SR)):
        a = i0 + j
        pre = env[a - int(0.01 * SR):a].min()
        post = env[a:a + int(0.02 * SR)].max()
        ratio = post / (pre + 1e-9)
        if post - pre >= min_rise and ratio > best: best, bi = ratio, a
    if bi is None:
        return None, 0
    floor = env[bi - int(0.01 * SR):bi].min(); peak = env[bi:bi + int(0.02 * SR)].max()
    k = bi + int(np.argmax(env[bi:bi + int(0.02 * SR)] >= floor + 0.5 * (peak - floor)))
    return float(k / SR), float(best)


def band_env(y, lo, hi):
    sos = butter(4, [lo, hi], btype='band', fs=SR, output='sos')
    e = np.abs(hilbert(sosfiltfilt(sos, y)))
    return np.convolve(e, np.ones(44) / 44, 'same')


def measure_attack(env, origin, time, half=0.03):
    envelope, min_rise = env
    at, strength = td_attack(envelope, time - origin, min_rise, half)
    return (None if at is None else at + origin), strength


def linear_fit(indices, times):
    if len(times) < 3:
        return None
    centered = indices - indices[0]
    slope, intercept = np.linalg.lstsq(np.column_stack((centered, np.ones(len(times)))),
                                      times, rcond=None)[0]
    intercept -= indices[0] * slope
    if slope <= 0:
        return None
    return float(slope), float(intercept)


def describe_fit(indices, times, bar0, period):
    fit = linear_fit(indices, times)
    if fit is None:
        return None
    slope, intercept = fit
    span = float(indices[-1] - indices[0])
    return {'n': len(times), 'span_s': round(span * period, 3), 'bpm': round(60 / slope, 4),
            'phase_ms': round((intercept - bar0) * 1000, 1),
            'drift_ms_per_min': round((1 - period / slope) * 60000, 2),
            'end_to_end_ms': round(span * (slope - period) * 1000, 2),
            'fit_residual_sd_ms': round(float(np.std(times - (indices * slope + intercept))) * 1000, 2)}


def robust_mask(indices, times):
    kept = np.ones(len(times), dtype=bool)
    for _ in range(5):
        fit = linear_fit(indices[kept], times[kept])
        if fit is None:
            break
        slope, intercept = fit
        resid = times - (indices * slope + intercept)
        center = np.median(resid[kept])
        mad = 1.4826 * np.median(np.abs(resid[kept] - center))
        updated = np.abs(resid - center) < 2.5 * max(mad, 0.002)
        if updated.sum() < 3 or np.array_equal(updated, kept):
            break
        kept = updated
    return kept


def td_fit(ks, times, strengths, bar0, period, bounds):
    measured = np.isfinite(times)
    strong = np.zeros(len(times), dtype=bool)
    if measured.any():
        strong = measured & (strengths >= np.percentile(strengths[measured], 40))
    kept = np.zeros(len(times), dtype=bool)
    kept[strong] = robust_mask(ks[strong], times[strong])

    def summary(mask):
        return describe_fit(ks[mask], times[mask], bar0, period)

    def median(values):
        return round(float(np.median(values)), 1) if len(values) else None

    grid_times = bar0 + ks * period
    residuals = (times - grid_times) * 1000
    segments = []
    for lo, hi in zip(bounds, bounds[1:]):
        region = (grid_times >= lo - SAMPLE_TIME_TOLERANCE) & (grid_times < hi - SAMPLE_TIME_TOLERANCE)
        segments.append({'from_s': round(float(lo), 4), 'to_s': round(float(hi), 4),
                         'expected': int(region.sum()), 'measured': int((region & measured).sum()),
                         'strong': int((region & strong).sum()), 'kept': int((region & kept).sum()),
                         'raw_median_ms': median(residuals[region & measured]),
                         'strong_median_ms': median(residuals[region & strong]),
                         'kept_median_ms': median(residuals[region & kept])})
    return {'expected': len(ks), 'measured': int(measured.sum()), 'strong_n': int(strong.sum()),
            'kept': int(kept.sum()), 'raw': summary(measured), 'before_rejection': summary(strong),
            'after_rejection': summary(kept), 'segments': segments}


def independent_td(envs, bpm, bar0, t0, t1, meter):
    period = 60 / bpm
    beats = np.arange(max(0, int(np.ceil((t0 - bar0 - SAMPLE_TIME_TOLERANCE) / period))),
                      int(np.ceil((t1 - bar0 - SAMPLE_TIME_TOLERANCE) / period)))
    ks = beats[np.isin(beats % meter, (1, 3))]
    bounds = np.linspace(t0, t1, 5)
    results, times_by_band = {}, {}
    for name, env in envs.items():
        attacks = [measure_attack(env, t0, bar0 + k * period, period / 4) for k in ks]
        times = np.array([np.nan if at is None else at for at, _ in attacks])
        strengths = np.array([strength for _, strength in attacks])
        times_by_band[name] = times
        results[name] = td_fit(ks, times, strengths, bar0, period, bounds)
    delta = (times_by_band['mid'] - times_by_band['high']) * 1000
    delta = delta[np.isfinite(delta)]
    disagreement = {'pairs': len(delta)}
    if len(delta):
        disagreement.update({'mid_minus_high_median_ms': round(float(np.median(delta)), 1),
                             'abs_median_ms': round(float(np.median(np.abs(delta))), 1),
                             'abs_p90_ms': round(float(np.percentile(np.abs(delta), 90)), 1)})
    results['band_disagreement'] = disagreement
    return results


# ---- 小節頭：拍ごとの和音とベースの変化を小節内の拍番号で比較
def downbeat(y, bpm, ph, dur, meter, on, onset_fps):
    per = 60 / bpm
    times = ph + np.arange(int((dur - ph) / per)) * per
    if len(times) < 2 * meter:
        return None
    y22 = librosa.resample(y, orig_sr=SR, target_sr=22050)
    yh = librosa.effects.harmonic(y22, margin=3.0)
    hop = 256; fps = 22050 / hop
    C = librosa.feature.chroma_cqt(y=yh, sr=22050, hop_length=hop)
    Cb = librosa.feature.chroma_cqt(y=yh, sr=22050, hop_length=hop, fmin=librosa.note_to_hz('E1'), n_octaves=2)
    def beat_chroma(M):
        X = np.array([M[:, int(t * fps):int((t + per) * fps)].mean(1) for t in times])
        return X / (X.sum(1, keepdims=True) + 1e-9)
    out = {}
    for name, M in [('chord', C), ('bass', Cb)]:
        X = beat_chroma(M)
        nov = np.abs(np.diff(X, axis=0)).sum(1)
        # The first full beat has no preceding beat in the analysis window.
        out[name] = [float(nov[(m - 1) % meter::meter].mean()) for m in range(meter)]
    score = np.array(out['chord']) + np.array(out['bass'])
    m = int(np.argmax(score)); srt = np.sort(score)[::-1]
    ratio = float(srt[0] / max(srt[1], 1e-9)) if srt[0] > 1e-6 else None
    values = grid_samples(windowed_onsets(on, onset_fps, 25), onset_fps, per, ph, 0, dur)
    rhythm = [mean_or_zero(values[q::meter]) for q in range(meter)]
    best = int(np.argmax(rhythm))
    strongest, runner_up = sorted(rhythm, reverse=True)[:2]
    rhythm_ratio = strongest / max(runner_up, 1e-9) if strongest > 1e-6 else None
    out.update({'combined': score.tolist(), 'accent': rhythm, 'accent_winner': best, 'chosen': m,
                'accent_ratio': rhythm_ratio, 'chord_winner': int(np.argmax(out['chord'])),
                'bass_winner': int(np.argmax(out['bass']))})
    return m, ratio, out


# ---- 2. スネアのアタック：16分ごとに、スネア型・キック型・ハット型のテンプレートで非負最小二乗に分ける
def complete_bars(t0, t1, bar0, measure):
    first = max(0, int(np.ceil((t0 - bar0 - SAMPLE_TIME_TOLERANCE) / measure)))
    stop = int(np.floor((t1 - bar0 + SAMPLE_TIME_TOLERANCE) / measure))
    return range(first, stop)


def add_timing(row, envs, origin, time, radius):
    for name, env in envs.items():
        at, _ = measure_attack(env, origin, time, radius)
        suffix = '' if name == 'high' else '_mid'
        row[f'attack{suffix}_s'] = None if at is None else round(at, 4)
        row[f'resid{suffix}_ms'] = None if at is None else round((at - time) * 1000, 1)
    high, mid = row['resid_ms'], row['resid_mid_ms']
    row['mid_minus_high_ms'] = None if high is None or mid is None else round(mid - high, 1)
    row['timing_uncertain'] = bool(row['mid_minus_high_ms'] is None or abs(row['mid_minus_high_ms']) >= 15)


def cosine(a, b):
    denom = np.linalg.norm(a) * np.linalg.norm(b)
    return round(float(np.dot(a, b) / denom), 3) if denom > 0 else None


def snare_attacks(y, envs, bpm, bar0, t0, t1, bands=48):
    hop = 256; fps = SR / hop; per = 60 / bpm
    bars = complete_bars(t0, t1, bar0, 4 * per)
    training = {'n_bars': len(bars), 'first_bar': bars.start if bars else None,
                'last_bar': bars[-1] if bars else None, 'reference': None}
    if not bars:
        return [], training
    D = librosa.stft(y, n_fft=2048, hop_length=hop)
    _, Pp = librosa.decompose.hpss(D, margin=2.0)
    Pm = np.abs(Pp); fr = librosa.fft_frequencies(sr=SR, n_fft=2048)
    edges = np.geomspace(40, 16000, bands + 1)
    Bm = np.log1p(np.array([Pm[(fr >= edges[i]) & (fr < edges[i + 1])].sum(0) for i in range(bands)]))
    def rise(t):
        i = int((t - t0) * fps)
        if i < 4 or i + 6 >= Bm.shape[1]: return np.zeros(bands)
        return np.maximum(0, Bm[:, i:i + 6].max(1) - Bm[:, i - 4:i].mean(1))
    slots = {(b, q): rise(bar0 + (b * 4 + q / 4) * per) for b in bars for q in range(16)}
    def mean(qs):
        return np.mean([slots[(b, q)] for b in bars for q in qs], axis=0)
    A = np.vstack([mean([4, 12]), mean([0, 8]), mean([2, 6, 10, 14])]).T  # スネア（2・4拍）、キック（1・3拍）、ハット（8分の裏）
    training['snare_vs_kick_cosine'] = cosine(A[:, 0], A[:, 1])
    training['snare_vs_hat_cosine'] = cosine(A[:, 0], A[:, 2])
    if np.linalg.norm(A[:, 0]) < 1e-6:
        return [], training
    act = {k: nnls(A, v)[0] for k, v in slots.items()}
    ref = float(np.median([act[(b, q)][0] for b in bars for q in (4, 12)]))
    training['reference'] = ref
    if ref < 1e-6:
        return [], training
    rows = []
    for (b, q), a in act.items():
        strength = a[0] / ref
        if strength < SNARE_MIN: continue
        share = a[0] / (a.sum() + 1e-9)
        tg = bar0 + (b * 4 + q / 4) * per
        row = {'bar': b, 'slot16': q, 'grid_s': round(tg, 4),
               'strength': round(float(strength), 2), 'likelihood': round(float(share), 2)}
        add_timing(row, envs, t0, tg, min(0.03, per / 8))
        rows.append(row)
    return rows, training


def residual_stats(rows, key='resid_ms', min_strength=0.7):
    selected = [x for x in rows if x[key] is not None and x['strength'] >= min_strength]
    r = np.array([x[key] for x in selected])
    t = np.array([x['grid_s'] for x in selected])
    bars = np.array([x['bar'] for x in selected])
    if len(r) < 4: return None
    slope = np.polyfit(t, r, 1)[0] * 60
    bm = [float(np.median(r[bars == b])) for b in sorted(set(bars))]
    return {'n': int(len(r)), 'median_ms': float(np.median(r)), 'p10_ms': float(np.percentile(r, 10)), 'p90_ms': float(np.percentile(r, 90)),
            'within_15ms': float(np.mean(np.abs(r) <= 15)), 'drift_ms_per_min': float(slope),
            'end_to_end_ms': float(slope * (t[-1] - t[0]) / 60), 'bar_median_sd_ms': float(np.std(bm)),
            'hist_5ms': {f'{int(lo)}..{int(lo) + 5}': int(((r >= lo) & (r < lo + 5)).sum()) for lo in np.arange(-30, 30, 5)}}


# ---- 4. 譜面との突き合わせ（js/phrases.js の曲の譜面を node で書き出して読む）
def chart_units(song_id):
    js = """import {SONGS, compile} from './js/phrases.js';
const s = SONGS.find(x => x.id === process.argv[1]);
console.log(JSON.stringify(s ? {s, u: compile(s).units} : null));"""
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js, '--', song_id], cwd=REPO))


def compare_chart(d, version_key, attacks, envs, bpm, bar0, t0, t1):
    s = d['s']
    v = next(x for x in s['versions'] if x['key'] == version_key)
    start = s['bar0Sec'] + (v['chorusBar'] + s.get('startBar', 0)) * 4 * s['beatSec']
    per = 60 / bpm
    rows = []
    for u in d['u']:
        t = start + u['ms'] / 1000
        if not t0 - SAMPLE_TIME_TOLERANCE <= t < t1 - SAMPLE_TIME_TOLERANCE:
            continue
        k = (t - bar0) / (per / 4)
        grid_off = (t - (bar0 + round(k) * per / 4)) * 1000  # 解析した格子の 16 分からのずれ
        near = min(attacks, key=lambda a: abs(a['grid_s'] - t)) if attacks else None
        # Cap the match radius below half a 16th so two slots cannot claim one hit.
        orig = near is not None and abs(near['grid_s'] - t) < min(0.02, per / 8)
        row = {'pos': u['pos'], 'kind': 'A' if u['accent'] else 'g' if u['ghost'] else 'n',
               'chart_s': round(t, 4), 'grid_off_ms': round(grid_off, 1),
               'orig_snare': bool(orig), 'orig_strength': near['strength'] if orig else 0,
               'orig_likelihood': near['likelihood'] if orig else None}
        timing = {}
        add_timing(timing, envs, t0, t, min(0.03, per / 8))
        row.update({'attack_off_ms': timing['resid_ms'], 'attack_off_mid_ms': timing['resid_mid_ms'],
                    'timing_uncertain': timing['timing_uncertain']})
        rows.append(row)
    def summ(sel):
        x = np.array([r['attack_off_ms'] for r in sel if r['attack_off_ms'] is not None])
        return {'n': len(sel), 'measured_n': len(x),
                'median_ms': float(np.median(x)) if len(x) else None,
                'within_15ms': float(np.mean(np.abs(x) <= 15)) if len(x) else None}
    return rows, {'all': summ(rows), 'on_original_snare': summ([r for r in rows if r['orig_snare']]),
                  'added': summ([r for r in rows if not r['orig_snare']]),
                  'out_of_range_n': len(d['u']) - len(rows),
                  'max_grid_off_ms': max((abs(r['grid_off_ms']) for r in rows), default=None)}


# ---- 5. 確認用：格子のクリックを重ねる（小節の頭は高い音）
def click_mix(y, bpm, bar0, out, meter, t0=0.0, t1=None, gain=0.6):
    t1 = t1 or len(y) / SR
    seg = y[int(t0 * SR):int(t1 * SR)] * gain
    per = 60 / bpm
    k0 = int(np.ceil((t0 - bar0) / per))
    for k in range(k0, int((t1 - bar0) / per) + 1):
        t = bar0 + k * per - t0
        i = int(t * SR)
        if i < 0 or i + 2000 >= len(seg): continue
        f = 2000 if k % meter == 0 else 1200
        n = np.arange(1500)
        seg[i:i + 1500] += 0.35 * np.sin(2 * np.pi * f * n / SR) * np.exp(-n / 200)
    seg /= max(1.0, np.abs(seg).max() / 0.95)
    sf.write(out, seg, SR)


def beat_phase_evidence(on, low, fps, bpm, phase, dur, origin):
    per = 60 / bpm
    broad = windowed_onsets(on, fps, 12)
    bottom = windowed_onsets(low, fps, 25)
    candidates = []
    for shift in (0, per / 2):
        p = (phase + shift) % per
        flux = mean_or_zero(grid_samples(broad, fps, per, p, 0, dur))
        bass = mean_or_zero(grid_samples(bottom, fps, per, p, 0, dur))
        candidates.append({'phase_s': round((p + origin) % per, 6),
                           'flux': flux, 'low_flux': bass})
    first, other = candidates
    similar = min(first['flux'], other['flux']) >= 0.60 * max(first['flux'], other['flux'], 1e-9)
    low_conflict = other['low_flux'] > max(1.25 * first['low_flux'], 1e-5)
    broad_conflict = other['flux'] > max(1.25 * first['flux'], 1e-5)
    return {'candidates': candidates, 'similar': bool(similar),
            'low_flux_disagrees': bool(low_conflict), 'broad_flux_disagrees': bool(broad_conflict),
            'uncertain': bool(similar or low_conflict or broad_conflict)}


def section_activity(on, fps, phase, per, dur, origin):
    local = windowed_onsets(on, fps, 20)
    typical = float(np.percentile(on[on > 0], 95)) if np.any(on > 0) else 0.0
    rows = []
    bounds = np.linspace(0, dur, 5)
    for lo, hi in zip(bounds, bounds[1:]):
        values = grid_samples(local, fps, per / 2, phase, lo, hi)
        area = on[round(lo * fps):round(hi * fps)]
        rows.append({'from_s': round(float(lo + origin), 4), 'to_s': round(float(hi + origin), 4),
                     'mean_flux': mean_or_zero(area),
                     'pulse_coverage': float(np.mean(values >= typical)) if len(values) and typical else 0.0})
    return rows


def estimate_grid(y, on, low, fps, guess, span, dur, origin, meter, confidence):
    fit = fit_grid(on, fps, guess, span, 0, dur)
    if fit is None:
        return None
    score, bpm, ph = fit
    per = 60 / bpm
    ph %= per / 2
    # Use the same search interval independently in each half.
    half_bounds = ((0, dur / 2), (dur / 2, dur))
    halves = [fit_grid(on, fps, guess, span, lo, hi, coarse=0.025) for lo, hi in half_bounds]
    confidence['bpm_halves'] = [round(h[1], 4) if h is not None else None for h in halves]
    phase_diffs = []
    for h, (lo, hi) in zip(halves, half_bounds):
        if h is None:
            phase_diffs.append(None)
            continue
        midpoint = (lo + hi) / 2
        half_step = 30 / h[1]
        half_beat = h[2] + round((midpoint - h[2]) / half_step) * half_step
        phase_diffs.append(round(abs(phase_distance(half_beat, ph, per / 2)) * 1000, 1))
    confidence['phase_halves_diff_ms'] = phase_diffs
    if all(h is not None for h in halves):
        a, b = [60 / h[1] for h in halves]
        confidence['bpm_halves_end_to_end_diff_ms'] = round(abs(a - b) * dur / (2 * per) * 1000, 1)
    moved = [grid_score(on, fps, bpm + d, ph, 0, dur) for d in (-0.3, 0.3) if bpm + d > 0]
    confidence['peak_sharpness'] = round(float(score / max(*moved, 1e-9)), 3)
    phase_scores = [mean_or_zero(grid_samples(on, fps, per, p, 0, dur)) for p in (ph, ph + per / 2)]
    beat_ph = ph + (per / 2 if phase_scores[1] > phase_scores[0] else 0)
    confidence['tempo_aliases'] = tempo_aliases(on, fps, bpm, ph, dur)
    detected = downbeat(y, bpm, beat_ph, dur, meter, low, fps)
    index = 0
    if detected is not None:
        index, ratio, detail = detected
        confidence['downbeat_ratio_best_vs_second'] = None if ratio is None else round(ratio, 3)
        confidence['downbeat_detail'] = detail
        confidence['downbeat_conflicting_cues'] = bool(
            detail['chord_winner'] != detail['bass_winner'] or (
                detail['accent_winner'] != index
                and detail['accent'][detail['accent_winner']] > max(1.25 * detail['accent'][index], 1e-5)))
    measure = meter * per
    bar0 = (origin + beat_ph + index * per) % measure
    if bar0 > measure - 0.05:
        bar0 -= measure
    return bpm, bar0


def diagnostics(result):
    grid = result['grid']
    c = grid['confidence']
    t0, t1 = result['range_s']
    warnings = []

    def warn(code, message):
        warnings.append({'code': code, 'message': message})

    if t1 - t0 < 45:
        warn('short_interval', '45秒未満。BPM差や ms/分は短区間で拡大しやすい。実測範囲の端点差と区間別の残差を確認。')
    if grid['bpm'] is None:
        warn('no_grid', '格子を支える立ち上がりがない。区間や音量を確認。')
        return warnings

    activity = c['section_activity']
    strongest = max(v['mean_flux'] for v in activity)
    if strongest <= 1e-9 or any(v['mean_flux'] < strongest * 0.14 for v in activity):
        warn('low_onset_activity', '立ち上がりが乏しい区間がある。無音や打楽器の抜けを確認。')
    if any(v['pulse_coverage'] < 0.20 for v in activity):
        warn('low_grid_support', '一部の区間で8分格子に乗る強い立ち上がりが少ない。')
    if c['beat_phase']['uncertain']:
        warn('beat_phase_ambiguous', '8分の表裏が拮抗、または立ち上がりが別の拍頭を支持。半拍違いの候補を比較。')
    pulse = c['pulse']
    subdivision = c['subdivision']
    ternary_supported = subdivision is not None and subdivision['ternary_supported']
    if pulse['triplet_suspected'] or ternary_supported:
        evidence = ('偶然分を引いたカバー率は3連系が優勢。' if ternary_supported
                    else '拍内の3連位置に強い立ち上がりがある。')
        warn('triplet_or_swing', evidence + 'ハネ・複合拍子を確認。16分固定の候補には載らない打があり得る。')
    if pulse['alternate_accent_cycles_eighths']:
        cycles = '、'.join(map(str, pulse['alternate_accent_cycles_eighths']))
        warn('meter_suspected', f'指定小節より強いアクセント周期（8分換算 {cycles} 個）がある。拍子・小節境界を確認。')
    if any(a['plausible'] for a in c['tempo_aliases'] or []):
        warn('tempo_alias', '倍または半分のテンポにも立ち上がりが乗る。拍の取り方を確認。')
    if any((d or 0) >= 20 for d in c['phase_halves_diff_ms'] or []) or (c['bpm_halves_end_to_end_diff_ms'] or 0) >= 18:
        warn('tempo_variation', '前半・後半で一定格子が合わない。テンポ変化や区間の切り替わりを確認。')
    if c['downbeat_uncertain']:
        warn('downbeat_uncertain', '小節頭は要確認。和音・低域のアクセント・拍の表裏を比較。小節頭がずれるとスネア型にも影響する。')
    if grid['beats_per_bar'] != 4:
        warn('snare_requires_four', 'スネア候補と2・4拍の時間領域検証は4拍子用。')
        return warnings

    td = c['independent_td']
    disagreement = td['band_disagreement']
    if (disagreement['pairs'] >= 4
            and (disagreement['abs_median_ms'] >= 12 or disagreement['abs_p90_ms'] >= 25)):
        warn('bands_disagree', '2〜6 kHz と180〜1000 Hz の打点が食い違う。ハット・ベース・打音の立ち上がりを確認。')
    if any(td[name]['expected'] < 6 or td[name]['measured'] < 0.65 * td[name]['expected'] for name in TD_BANDS):
        warn('td_low_coverage', '時間領域で立ち上がりを見つけた拍が少ない。採用数と測定区間を確認。')
    for name in TD_BANDS:
        band = td[name]
        observed = [part['raw_median_ms'] for part in band['segments'] if part['measured'] >= 2]
        local_shift = len(observed) >= 2 and max(observed) - min(observed) >= 18
        loss = band['strong_n'] and band['kept'] < 0.8 * band['strong_n']
        fit = band['after_rejection']
        scatter = fit is not None and fit['fit_residual_sd_ms'] >= 16
        slope = fit is not None and abs(fit['end_to_end_ms']) >= 18
        if local_shift or loss or scatter or slope:
            warn('td_unstable', '時間領域の局所残差・ばらつき・外れ値のいずれかが大きい。選別前後と区間別の残差を比較。')
            break
    training = result['snare_template']
    similarities = [training.get(f'snare_vs_{name}_cosine') for name in ('kick', 'hat')]
    if (training['n_bars'] < 2 or not training['reference'] or
            any(s is not None and s >= 0.85 for s in similarities)):
        warn('snare_template_uncertain', 'スネア型の材料が少ない、またはキック・ハット型に似ている。候補の楽器を確認。')
    return warnings


def print_result(result, out, click):
    grid = result['grid']
    c = grid['confidence']
    if grid['bpm'] is not None:
        print(f"BPM {grid['bpm']}  {grid['formula']}" + ('  （指定した格子）' if grid['given'] else ''))
        if not grid['given']:
            print(f"  前半・後半 {c['bpm_halves']} BPM / 位相差 {c['phase_halves_diff_ms']} ms、鋭さ {c['peak_sharpness']}")
            print(f"  小節頭候補 {c['downbeat_candidates_s']} 秒（決め手の比 {c['downbeat_ratio_best_vs_second']}）")
        phases = [item['phase_s'] for item in c['beat_phase']['candidates']]
        print(f"  半拍違いの拍頭候補 {phases} 秒（1拍周期）")
        if c['subdivision']:
            sub = c['subdivision']
            families = sub['family_coverage_10ms']
            details = '、'.join(f"{name} {families[name]['covered']:.0%}／{families[name]['chance']:.0%}"
                                for name in ('16分まで', '12（8分3連）まで'))
            print(f"  細分の当てはまり（{sub['n']}ピーク、±10 ms、実測／偶然） {details}")
        if c['independent_td'] is not None:
            td = c['independent_td']
            for name, (lo, hi) in TD_BANDS.items():
                band = td[name]
                before, after = band['before_rejection'], band['after_rejection']
                if after is not None:
                    print(f"  時間領域 {lo}–{hi} Hz: {before['bpm']} → {after['bpm']} BPM、"
                          f"位相 {before['phase_ms']:+} → {after['phase_ms']:+} ms、測定/採用 {band['measured']}/{band['kept']} 打")
                raw = [part['raw_median_ms'] for part in band['segments']]
                kept = [part['kept_median_ms'] for part in band['segments']]
                print(f"    4区間の残差中央値 {raw} → {kept} ms（全検出 → 採用打）")
            print(f"  帯域間の打点差 {td['band_disagreement'].get('abs_median_ms')} ms（絶対差の中央値）")
    for warning in result['warnings']:
        print(f"  要確認 [{warning['code']}] {warning['message']}")
    stats = result['residuals']
    if stats:
        print(f"  スネア候補の残差（強さ 0.7 以上 {stats['n']} 打、高域）：中央値 {stats['median_ms']:+.1f} ms、"
              f"10〜90% {stats['p10_ms']:+.1f}〜{stats['p90_ms']:+.1f} ms、±15 ms 以内 {stats['within_15ms']*100:.0f}%、"
              f"ドリフト {stats['drift_ms_per_min']:+.1f} ms/分、実測範囲の端点差 {stats['end_to_end_ms']:+.1f} ms")
    if 'chart' in result:
        sm = result['chart']['summary']
        for key, label in [('all', '全体'), ('on_original_snare', 'スネア候補あり'), ('added', 'スネア候補なし')]:
            data = sm[key]
            if data['measured_n']:
                print(f"  譜面 {label}: 立ち上がり {data['measured_n']}/{data['n']} 打、"
                      f"中央値 {data['median_ms']:+.1f} ms、±15 ms 以内 {data['within_15ms']*100:.0f}%")
        print(f"  譜面の16分格子からの最大差 {sm['max_grid_off_ms']} ms、区間外 {sm['out_of_range_n']} 打")
    print(f"  出力：{out}/analysis.json, {out}/snare_attacks.csv" + (f", {click}" if click else ''))


def main():
    ap = argparse.ArgumentParser(description='スネア真似ゲームの音楽解析（BPM・格子・スネア・譜面の突き合わせ）')
    ap.add_argument('audio')
    ap.add_argument('--bpm', type=float, help='探索する BPM の目安（この ± --span で探す）')
    ap.add_argument('--span', type=float, default=4)
    ap.add_argument('--from', dest='t0', type=float, default=0, help='解析区間の始め（秒）')
    ap.add_argument('--to', dest='t1', type=float, help='解析区間の終わり（秒、既定は音源の末尾）')
    ap.add_argument('--beats-per-bar', type=int, default=4, help='小節ごとの拍数（既定4。スネア抽出は4拍子用）')
    ap.add_argument('--chart', help='突き合わせる曲の id（js/phrases.js の SONGS）')
    ap.add_argument('--version', default='SHORT', help='譜面の版（SONGS の versions の key）')
    ap.add_argument('--click', help='クリックを重ねた確認用 wav の出力先（音源の権利に注意。配布しない）')
    ap.add_argument('--grid', nargs=2, type=float, metavar=('BPM', 'BAR0'),
                    help='格子の BPM と 0小節目の秒。指定時は BPM・小節頭の探索を飛ばす')
    ap.add_argument('--out', default='beatgrid-out')
    a = ap.parse_args()
    if not a.grid and a.bpm is None:
        ap.error('--bpm または --grid BPM BAR0 を指定する')
    if a.grid:
        if not np.all(np.isfinite(a.grid)) or a.grid[0] <= 0:
            ap.error('--grid には正の有限な BPM と有限な秒を指定する')
    elif not np.all(np.isfinite([a.bpm, a.span])) or not 0 < a.span < a.bpm:
        ap.error('--span は 0 より大きく --bpm より小さい値を指定する')
    if a.beats_per_bar < 2:
        ap.error('--beats-per-bar は 2 以上を指定する')
    y = load(a.audio)
    dur = len(y) / SR
    t1 = dur if a.t1 is None else a.t1
    if not 0 <= a.t0 < t1 <= dur:
        ap.error('--from と --to は音源の長さに収まる区間を指定する')
    i0, i1 = round(a.t0 * SR), round(t1 * SR)
    if i1 - i0 < 44:
        ap.error('解析区間は 1 ms 以上を指定する')
    t0, t1 = i0 / SR, i1 / SR
    segment = y[i0:i1]
    meter = a.beats_per_bar

    c = dict.fromkeys(('bpm_halves', 'phase_halves_diff_ms', 'bpm_halves_end_to_end_diff_ms',
                       'peak_sharpness', 'tempo_aliases', 'downbeat_ratio_best_vs_second',
                       'downbeat_detail', 'downbeat_uncertain', 'downbeat_conflicting_cues',
                       'independent_td', 'independent_td_bpm', 'independent_td_phase_ms',
                       'beat_phase', 'pulse', 'subdivision', 'section_activity', 'downbeat_candidates_s'))
    on, low, fps = perc_onset(segment)
    fitted = None
    if not a.grid and np.max(on) > 1e-8:
        fitted = estimate_grid(segment, on, low, fps, a.bpm, a.span, len(segment) / SR, t0, meter, c)
    selected = tuple(a.grid) if a.grid else fitted
    grid = {'given': bool(a.grid), 'fitted': None, 'bpm': None, 'beat_period_s': None,
            'bar0_s': None, 'beats_per_bar': meter, 'formula': None, 'confidence': c}
    result = {'audio': os.path.basename(a.audio), 'duration_s': round(dur, 3), 'range_s': [t0, t1],
              'grid': grid, 'residuals': None, 'residuals_mid': None, 'snare_attacks': [], 'snare_template': None}
    if selected is not None:
        bpm, bar0 = selected
        per = 60 / bpm
        if fitted:
            grid['fitted'] = {'bpm': round(bpm, 4), 'bar0_s': round(bar0, 4)}
        grid.update({'bpm': round(bpm, 4), 'beat_period_s': round(per, 6), 'bar0_s': round(bar0, 4),
                     'formula': f'小節 k の頭 = {bar0:.4f} + k × {meter * per:.5f} 秒'})
        phase = (bar0 - t0) % per
        selected_dur = len(segment) / SR
        c['beat_phase'] = beat_phase_evidence(on, low, fps, bpm, phase, selected_dur, t0)
        c['pulse'] = pulse_diagnostics(on, low, fps, bpm, phase, selected_dur, meter)
        if meter == 4:
            c['subdivision'] = subdivision_diagnostics(on, fps, bpm, bar0 - t0)
        c['section_activity'] = section_activity(on, fps, phase, per, selected_dur, t0)
        if not a.grid:
            c['downbeat_candidates_s'] = [round(bar0 + k * per, 4) for k in range(meter)]
            ratio = c['downbeat_ratio_best_vs_second']
            c['downbeat_uncertain'] = bool(ratio is None or ratio < DOWNBEAT_RATIO
                                           or c['downbeat_conflicting_cues']
                                           or c['beat_phase']['uncertain']
                                           or c['pulse']['alternate_accent_cycles_eighths']
                                           or len(complete_bars(t0, t1, bar0, meter * per)) < 4)
        envs = {}
        if meter == 4 or a.chart:
            for name, (lo, hi) in TD_BANDS.items():
                env = band_env(segment, lo, hi)
                envs[name] = (env, max(1e-7, float(np.max(env)) * 0.015))
        if meter == 4:
            td = independent_td(envs, bpm, bar0, t0, t1, meter)
            c['independent_td'] = td
            high = td['high']['after_rejection']
            if high is not None:
                c['independent_td_bpm'] = high['bpm']
                c['independent_td_phase_ms'] = high['phase_ms']
            attacks, training = snare_attacks(segment, envs, bpm, bar0, t0, t1)
            result.update({'snare_attacks': attacks, 'snare_template': training,
                           'residuals': residual_stats(attacks),
                           'residuals_mid': residual_stats(attacks, 'resid_mid_ms')})
        if a.chart:
            chart = chart_units(a.chart)
            if chart is None or not any(v['key'] == a.version for v in chart['s']['versions']):
                ap.error('--chart の曲または --version が見つからない')
            rows, summary = compare_chart(chart, a.version, result['snare_attacks'], envs, bpm, bar0, t0, t1)
            result['chart'] = {'id': a.chart, 'version': a.version, 'summary': summary, 'hits': rows}
    result['warnings'] = diagnostics(result)
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, 'analysis.json'), 'w') as f:
        json.dump(result, f, ensure_ascii=False, indent=1, allow_nan=False)
    with open(os.path.join(a.out, 'snare_attacks.csv'), 'w', newline='') as f:
        cols = ['bar', 'slot16', 'grid_s', 'attack_s', 'resid_ms', 'strength', 'likelihood',
                'attack_mid_s', 'resid_mid_ms', 'mid_minus_high_ms', 'timing_uncertain']
        writer = csv.DictWriter(f, cols)
        writer.writeheader()
        writer.writerows(result['snare_attacks'])
    click = None
    if a.click and selected is not None:
        click_mix(y, bpm, bar0, a.click, meter)
        click = a.click
    print_result(result, a.out, click)


if __name__ == '__main__':
    main()
