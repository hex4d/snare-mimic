"""Exercise analyze.py as a CLI using generated audio and known musical events."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np
from scipy.signal import butter, sosfilt
import soundfile as sf


HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
SR = 44100


@dataclass
class Trial:
    name: str
    file: Path
    bpm: float
    bar0: float
    measure: float
    snare: list | None = None  # (composed slot time, strike time)
    options: tuple = ()


def noise(rng, lo, hi, duration, decay):
    t = np.arange(round(duration * SR)) / SR
    sos = butter(2, [lo, hi], fs=SR, btype="bandpass", output="sos")
    return sosfilt(sos, rng.uniform(-1, 1, len(t))) * np.exp(-t / decay)


def tone(hz, duration, attack, amplitude):
    t = np.arange(round(duration * SR)) / SR
    ramp = np.minimum(1, np.minimum(t / attack, (duration - t) / 0.025))
    return amplitude * np.sin(2 * np.pi * hz * t) * ramp


def mix(samples, at, signal):
    i = round(at * SR)
    samples[i:i + len(signal)] += signal


def synth(work, name, *, bars=12, meter=4, rhythm="straight", harmony_beat=0,
          clicks=False, pickup=False, intro=0, silence=False, options=()):
    rng = np.random.default_rng(2011)
    start = 0.68 if pickup else 0.18
    steps = bars * (7 if meter == 7 else meter)
    nominal_step = 0.25 if meter == 7 else 0.5
    period = np.full(steps, nominal_step)
    if rhythm in ("accel", "rit"):
        bpms = np.linspace(110, 130, steps)
        period = 60 / (bpms if rhythm == "accel" else bpms[::-1])
    if rhythm == "rubato":
        period += 0.064 * np.sin(2 * np.pi * np.arange(steps) / 14)
    if rhythm == "switch":
        period = 60 / np.repeat([108, 132], steps // 2)
    edges = start + np.r_[0, np.cumsum(period)]
    y = np.zeros(round((edges[-1] + 0.15) * SR))
    if pickup:
        mix(y, start - 0.5, tone(392, 0.42, 0.009, 0.13))
    if rhythm == "intro-hat":
        for at in edges[:intro * meter]:
            mix(y, at + 0.004, 0.4 * noise(rng, 4000, 9000, 0.08, 0.024))
    roots = [48, 41, 50, 43, 45, 46, 40, 47]
    snare = []
    for bar in range(bars):
        length = meter
        if bar >= intro or not silence:
            h = bar * length + harmony_beat
            ends = min(steps, h + length)
            root = roots[bar % len(roots)]
            for semitone, level in [(0, 0.09), (12, 0.06), (16, 0.036), (19, 0.044), (23, 0.03)]:
                mix(y, edges[h], tone(440 * 2 ** ((root + semitone - 69) / 12),
                                      edges[ends] - edges[h], 0.032, level))
        for q in range(length):
            k = bar * length + q
            at, step = edges[k], period[k]
            # Keep the random stream in the analysed region independent of the intro.
            drum_rng = np.random.default_rng(4400 + k)
            if bar < intro:
                continue
            if clicks:
                mix(y, at, np.array([0.42 if q == 0 else 0.28]))
            subdivisions = ((0, 1 / 3, 2 / 3) if rhythm in ("compound", "mixed-subdivision") else
                            (0, 2 / 3) if rhythm in ("swing", "triplet-snare") else (0, 0.5))
            local_shift = rhythm == "td-local" and 4 <= bar < 8 and q % 2
            if local_shift:
                subdivisions = (0.5,)
            if meter == 7:
                subdivisions = (0,)
            for sub in subdivisions:
                gain = 0.48 if rhythm == "hat-conflict" and sub == 0 else (0.19 if q == 0 else 0.09)
                if rhythm == "offbeat-backbeat" and sub:
                    gain = 0.44
                mix(y, at + sub * step, gain * noise(drum_rng, 4100, 10500, 0.075, 0.019))
            if rhythm == "mixed-subdivision" and q in (0, 2):
                mix(y, at + step / 2, 0.46 * noise(drum_rng, 1700, 6400, 0.065, 0.022))
            if q == 0 or (meter == 4 and q == 2):
                mix(y, at, tone(58, 0.14, 0.004, 0.31 if q == 0 else 0.21))
                mix(y, at, 0.19 * noise(drum_rng, 170, 1700, 0.05, 0.016))
            if q == 1 or (meter == 4 and q == 3) or (meter == 7 and q == 4):
                delay = (0.032 if rhythm == "hat-conflict" else
                         0.055 if local_shift else
                         step / 2 if rhythm == "offbeat-backbeat" else 0)
                slot = at + delay if rhythm == "offbeat-backbeat" else at
                snare.append((slot, at + delay))
                mix(y, at + delay, 0.23 * noise(drum_rng, 1700, 5800, 0.065, 0.012))
                mix(y, at + delay, tone(234, 0.095, 0.009, 0.18))
                if q == 3 and bar % 4 == 3:
                    at += step * (2 / 3 if rhythm == "triplet-snare" else 0.75)
                    if rhythm == "tom-fill":
                        mix(y, at, tone(212, 0.12, 0.007, 0.19))
                        mix(y, at, tone(317, 0.077, 0.005, 0.085))
                        mix(y, at, 0.073 * noise(drum_rng, 800, 4000, 0.037, 0.009))
                    else:
                        snare.append((at, at))
                        mix(y, at, 0.15 * noise(drum_rng, 1800, 5500, 0.05, 0.012))
                        mix(y, at, tone(234, 0.062, 0.007, 0.095))
    path = work / f"{name}.wav"
    sf.write(path, y, SR)
    return Trial(name, path, 120, start, meter * nominal_step, snare, options)


def chart_trial(work):
    code = """import { SONGS, compile } from './js/phrases.js';
const s = SONGS[0];
console.log(JSON.stringify({ s, units: compile(s).units }));"""
    data = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", code], cwd=REPO))
    song, units = data["s"], data["units"]
    bar0, per = song["bar0Sec"], song["beatSec"]
    b0 = song["versions"][0]["chorusBar"] + song["startBar"]
    start = bar0 + b0 * 4 * per
    stop = bar0 + (b0 + 5) * 4 * per
    y = np.zeros(round((stop + 0.15) * SR))
    rng = np.random.default_rng(230)
    hits = []
    for k in range(20):
        t = start + k * per
        if k % 2 == 0:
            mix(y, t, tone(67, 0.14, 0.004, 0.28))
            mix(y, t, 0.2 * noise(rng, 160, 1200, 0.05, 0.012))
        for d in (0, 0.5, 0.75):
            mix(y, t + d * per, 0.16 * noise(rng, 4800, 9800, 0.05, 0.013))
    for u in units:
        t = start + u["ms"] / 1000
        if t >= stop:
            break
        if not u["accent"] or len(hits) == 3:
            # The fourth accent is missing; Ghosts are also hats only.
            if u["accent"]:
                hits.append((t, None))
            continue
        hits.append((t, t + 0.012))
        mix(y, t + 0.012, 0.32 * noise(rng, 1600, 5800, 0.075, 0.013))
        mix(y, t + 0.012, tone(238, 0.095, 0.007, 0.22))
    path = work / "chart.wav"
    sf.write(path, y, SR)
    options = ("--grid", str(60 / per), str(bar0), "--from", str(start), "--to", str(stop),
               "--chart", song["id"], "--version", "SHORT")
    return Trial("chart", path, 60 / per, bar0, 4 * per, [h for h in hits if h[1] is not None], options)


def fixtures(work, bgm):
    straight = synth(work, "straight")
    chord_shift = synth(work, "chord-shift", harmony_beat=1)
    trials = [
        straight, synth(work, "click-mix", clicks=True),
        chord_shift,
        Trial("chord-shift-fixed", chord_shift.file, 120, 0.18, 2, chord_shift.snare,
              ("--grid", "120", "0.18")),
        synth(work, "pickup", pickup=True),
        synth(work, "accel", rhythm="accel", options=("--span", "13")),
        synth(work, "rit", rhythm="rit", options=("--span", "13")),
        synth(work, "rubato", rhythm="rubato"),
        synth(work, "switch", rhythm="switch", options=("--span", "15")),
        synth(work, "swing", rhythm="swing"),
        synth(work, "triplet-snare", rhythm="triplet-snare", options=("--grid", "120", "0.18")),
        synth(work, "mixed-subdivision", rhythm="mixed-subdivision", options=("--grid", "120", "0.18")),
        synth(work, "offbeat-backbeat", rhythm="offbeat-backbeat"),
        synth(work, "tom-fill", rhythm="tom-fill", options=("--grid", "120", "0.18")),
        synth(work, "three", meter=3),
        synth(work, "three-given-meter", meter=3, options=("--beats-per-bar", "3")),
        synth(work, "six", meter=2, rhythm="compound"),
        synth(work, "seven", meter=7),
        synth(work, "silent-intro", intro=8, silence=True),
        synth(work, "drumless-intro", intro=8),
        synth(work, "short", bars=1),
        synth(work, "td-local", rhythm="td-local", options=("--grid", "120", "0.18")),
        synth(work, "hat-conflict", rhythm="hat-conflict", options=("--grid", "120", "0.18")),
        chart_trial(work),
    ]
    for name, guess, extra in [
        ("half", 60, ()), ("double", 240, ()), ("given-only", 120, ("--grid", "120", "0.18")),
        ("given-and-guess", 120, ("--grid", "120", "0.18", "--bpm", "119")),
    ]:
        trials.append(Trial(name, straight.file, 120, 0.18, 2, straight.snare,
                            extra or ("--bpm", str(guess))))
    for name in ("silent-intro", "drumless-intro", "intro-hat"):
        existing = next((t for t in trials if t.name == name), None)
        existing = existing or synth(work, name, intro=8, rhythm="intro-hat", silence=True)
        trials.append(Trial(name + "-window", existing.file, 120, 0.18, 2, existing.snare,
                            ("--grid", "120", "0.18", "--from", "16.18", "--to", "24.18")))
    silent = work / "silent.wav"
    sf.write(silent, np.zeros(6 * SR), SR)
    trials.append(Trial("silent", silent, 120, 0.18, 2, []))
    trials.append(Trial("silent-given", silent, 120, 0.18, 2, [], ("--grid", "120", "0.18")))
    if bgm:
        subprocess.run(["node", str(HERE / "render_bgm.cjs")], cwd=work, check=True)
        for name, bpm in [("bossa", 120), ("bossa-no-rim", 120), ("super", 112), ("club", 124), ("gyudon", 84)]:
            path = work / f"{name}.wav"
            sf.write(path, np.fromfile(work / f"{name}.f32", dtype="<f4"), SR)
            truth = ([(i * 0.5, i * 0.5) for i in range(1, 64, 2)] if name == "bossa"
                     else [])
            trials.append(Trial(name, path, bpm, 0, 4 * 60 / bpm, truth))
        path = REPO / "design/bgm/a-code-cafe-bossa.mp3"
        trials.extend([
            Trial("bossa-file", path, 120, 0, 2),
            Trial("bossa-file-given", path, 120, 0, 2, options=("--grid", "120", "0")),
            Trial("bossa-file-window", path, 120, 0, 2,
                  options=("--grid", "120", "0", "--from", "4", "--to", "20")),
        ])
    return trials


def metric(trial, result):
    grid = result["grid"]
    c = grid["confidence"]
    bar = grid["bar0_s"]
    errors, mid_errors = [], []
    match = set()
    attacks = result["snare_attacks"]
    if trial.snare is not None:
        for attack in attacks:
            if not trial.snare:
                break
            j = min(range(len(trial.snare)), key=lambda i: abs(trial.snare[i][0] - attack["grid_s"]))
            slot, strike = trial.snare[j]
            if abs(slot - attack["grid_s"]) <= 0.025 and j not in match:
                match.add(j)
                if attack["attack_s"] is not None:
                    errors.append(1000 * (attack["attack_s"] - strike))
                if attack.get("attack_mid_s") is not None:
                    mid_errors.append(1000 * (attack["attack_mid_s"] - strike))
    return {
        "case": trial.name, "true_bpm": trial.bpm, "bpm": grid["bpm"], "bar0": bar,
        "bar_error_ms": None if bar is None else round(1000 * ((bar - trial.bar0 + trial.measure / 2)
                                                              % trial.measure - trial.measure / 2), 1),
        "ratio": c.get("downbeat_ratio_best_vs_second"), "downbeat_uncertain": c.get("downbeat_uncertain"),
        "halves": c.get("bpm_halves"), "half_phase": c.get("phase_halves_diff_ms"),
        "sharp": c.get("peak_sharpness"), "td": c.get("independent_td_bpm"),
        "td_detail": c.get("independent_td") if trial.name in (
            "td-local", "hat-conflict", "straight", "bossa-file-window") else None,
        "beat_phase": c.get("beat_phase") if trial.name == "offbeat-backbeat" else None,
        "downbeat_detail": c.get("downbeat_detail") if trial.name == "chord-shift" else None,
        "downbeat_conflicting_cues": c.get("downbeat_conflicting_cues"),
        "pulse": c.get("pulse"),
        "subdivision": {k: c["subdivision"][k] for k in (
            "n", "family_coverage_10ms", "coarse_excess_10ms", "ternary_supported")} if c.get("subdivision") else None,
        "training": result.get("snare_template"),
        "snare_rows": len(attacks), "snare_matches": len(match) if trial.snare is not None else None,
        "snare_truth": None if trial.snare is None else len(trial.snare),
        "snare_error_ms": round(float(np.median(errors)), 1) if errors else None,
        "snare_mid_error_ms": round(float(np.median(mid_errors)), 1) if mid_errors else None,
        "warnings": [w["code"] for w in result.get("warnings", [])],
        "chart": result.get("chart", {}).get("summary"),
    }


def run_trial(trial, analyzer, work, baseline):
    options = trial.options
    if "--bpm" not in options and ("--grid" not in options or baseline and trial.name != "given-only"):
        options = ("--bpm", str(trial.bpm)) + options
    if "--span" not in options:
        options = ("--span", "1.5") + options
    out = work / trial.name
    click_path = work / "click-reference.wav"
    if trial.name == "given-only":
        options += ("--click", str(click_path))
    proc = subprocess.run([sys.executable, str(analyzer), str(trial.file), *options, "--out", str(out)],
                          capture_output=True, text=True)
    if proc.returncode:
        lines = [line for line in proc.stderr.strip().splitlines() if not line.startswith("when serializing")]
        return {"case": trial.name, "error": (lines or [f"exit {proc.returncode}"])[-1]}
    result = json.loads((out / "analysis.json").read_text())
    if not baseline:
        for warning in result["warnings"]:
            assert f"要確認 [{warning['code']}]" in proc.stdout, trial.name
    if baseline or "--grid" not in options:
        return metric(trial, result)
    assert result["grid"]["given"] and result["grid"]["fitted"] is None, trial.name
    for key in ("bpm_halves", "downbeat_ratio_best_vs_second", "tempo_aliases"):
        assert result["grid"]["confidence"][key] is None, (trial.name, key)
    if trial.name == "given-only":
        original, _ = sf.read(trial.file)
        mixed, rate = sf.read(click_path)
        assert len(mixed) == len(original) and rate == SR
        difference = mixed - 0.6 * original
        onset = np.flatnonzero(np.abs(difference) > 0.001)[0]
        assert abs(onset - round(trial.bar0 * SR)) <= 2
    return metric(trial, result)


def check_results(results):
    expected = {
        "chord-shift": "downbeat_uncertain",
        "offbeat-backbeat": "beat_phase_ambiguous",
        "swing": "triplet_or_swing",
        "triplet-snare": "triplet_or_swing",
        "mixed-subdivision": "triplet_or_swing",
        "six": "triplet_or_swing",
        "gyudon": "triplet_or_swing",
        "three": "meter_suspected",
        "seven": "meter_suspected",
        "three-given-meter": "snare_requires_four",
        "accel": "tempo_variation",
        "rit": "tempo_variation",
        "rubato": "tempo_variation",
        "switch": "tempo_variation",
        "half": "tempo_alias",
        "double": "tempo_alias",
        "short": "short_interval",
        "silent": "no_grid",
        "silent-intro": "low_onset_activity",
        "silent-given": "low_onset_activity",
        "td-local": "td_unstable",
        "hat-conflict": "bands_disagree",
    }
    for name, code in expected.items():
        if name in results:
            assert code in results[name]["warnings"], (name, code)
    if "mixed-subdivision" in results:
        record = results["mixed-subdivision"]
        assert record["subdivision"]["ternary_supported"] and not record["pulse"]["triplet_suspected"], record
    for name in ("straight", "offbeat-backbeat"):
        if name in results:
            record = results[name]
            excess = record["subdivision"]["coarse_excess_10ms"]
            assert excess["binary"] > excess["ternary"] and "triplet_or_swing" not in record["warnings"], record
    for name in ("silent-given", "three-given-meter"):
        if name in results:
            assert results[name]["subdivision"] is None, results[name]
    if "offbeat-backbeat" in results:
        record = results["offbeat-backbeat"]
        assert 238 < abs(record["bar_error_ms"]) % 500 < 262, record
    if "chord-shift" in results:
        record = results["chord-shift"]
        assert record["ratio"] > 1.3 and record["downbeat_conflicting_cues"], record
    if "chord-shift-fixed" in results:
        assert results["chord-shift-fixed"]["snare_matches"] >= 24, results["chord-shift-fixed"]
    if "td-local" in results:
        high = results["td-local"]["td_detail"]["high"]
        assert high["kept"] < high["strong_n"], high
        assert max(part["raw_median_ms"] for part in high["segments"]) > 45, high
    windows = [item for name, item in results.items() if name.endswith("-intro-window") or name == "intro-hat-window"]
    for item in windows:
        assert item["training"] == windows[0]["training"] and item["training"]["first_bar"] == 8, item
        assert item["snare_matches"] == item["snare_rows"] == 9, item
    if "chart" in results:
        summary = results["chart"]["chart"]
        assert summary["out_of_range_n"] == 51 and summary["on_original_snare"]["n"] == 8, summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cases", nargs="*")
    parser.add_argument("--bgm", action="store_true", help="also render code BGM with Playwright")
    parser.add_argument("--baseline", metavar="REV", help="run the analyzer from this git revision")
    parser.add_argument("--jobs", type=int, default=1)
    args = parser.parse_args()
    os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
    os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")
    with TemporaryDirectory(prefix="beatgrid-tool-") as directory:
        work = Path(directory)
        analyzer = HERE.parent / "analyze.py"
        if args.baseline:
            snapshot = work / "baseline"
            analyzer = snapshot / "tools/beatgrid/analyze.py"
            analyzer.parent.mkdir(parents=True)
            (snapshot / "js").symlink_to(REPO / "js", target_is_directory=True)
            analyzer.write_bytes(subprocess.check_output(
                ["git", "show", f"{args.baseline}:tools/beatgrid/analyze.py"], cwd=REPO))
            subdiv = subprocess.run(["git", "show", f"{args.baseline}:tools/beatgrid/subdiv.py"],
                                    cwd=REPO, capture_output=True)
            if subdiv.returncode == 0:
                (analyzer.parent / "subdiv.py").write_bytes(subdiv.stdout)
        trials = fixtures(work, args.bgm)
        unknown = set(args.cases) - {t.name for t in trials}
        if unknown:
            parser.error(f"unknown cases: {', '.join(sorted(unknown))}")
        selected = [t for t in trials if not args.cases or t.name in args.cases]
        results = {}
        with ThreadPoolExecutor(max_workers=args.jobs) as pool:
            for item in pool.map(lambda t: run_trial(t, analyzer, work, args.baseline), selected):
                results[item["case"]] = item
                print(json.dumps(item, ensure_ascii=False), flush=True)
        if not args.baseline:
            failed = [name for name, item in results.items() if "error" in item]
            if failed:
                raise SystemExit(f"failed: {', '.join(failed)}")
            check_results(results)


if __name__ == "__main__":
    main()
