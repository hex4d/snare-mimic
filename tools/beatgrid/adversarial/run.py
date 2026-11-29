"""Run the beat-grid scripts on generated audio and print ground-truth comparisons."""

import argparse
from dataclasses import dataclass
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np
from scipy.signal import butter, correlate, sosfilt
import soundfile as sf


HERE = Path(__file__).resolve().parent
SR = 44100
BPM = 157.9985
BAR0 = 0.7843
PERIOD = 60 / BPM
BARS = 60
CHORUS = slice(22 * 4, 38 * 4)
BEATS = np.arange(BARS * 4)
NOMINAL = BAR0 + BEATS * PERIOD
BANDS = ((40, 110), (2000, 6000), (150, 300))


@dataclass(frozen=True)
class Case:
    name: str
    bpm: float = BPM
    offset_ms: float = 0
    variation: str = ""
    sound: str = "click"


CASES = (
    Case("click"),
    Case("offset", offset_ms=4),
    Case("small-drift", bpm=BPM + 0.0081),
    Case("large-drift", bpm=157.72),
    Case("bar-jitter", variation="jitter"),
    Case("curved-drift", variation="curve"),
    Case("chorus-offset", variation="chorus"),
    Case("drums", sound="drums"),
    Case("snare-late", sound="late"),
    Case("hat-roll", sound="hat"),
    Case("bass-overlap", sound="bass"),
    Case("bass-drift", sound="bass-drift"),
)


def truth(case):
    """Return the strike time by beat label, before sample quantization."""
    times = BAR0 + case.offset_ms / 1000 + BEATS * (60 / case.bpm)
    if case.variation == "jitter":
        rng = np.random.default_rng(516)
        times += np.repeat(rng.permutation(np.tile([-0.015, 0.015], BARS // 2)), 4)
    if case.variation == "curve":
        progress = BEATS / BEATS[-1]
        times += 0.070 * 4 * progress * (1 - progress)
    if case.variation == "chorus":
        times[CHORUS] += 0.035
    if case.sound in ("late", "hat"):
        times[1::2] += 0.032
    return times


def synthesize(case, times):
    rng = np.random.default_rng(2047)
    y = rng.normal(0, 3e-6, round((max(times[-1], NOMINAL[-1]) + 0.48) * SR))
    if case.sound == "click":
        y[np.rint(times * SR).astype(int)] += rng.uniform(0.38, 0.72, len(times))
        return y

    def add(at, signal):
        start = round(at * SR)
        y[start:start + len(signal)] += signal

    def tone(hz, attack_ms, decay_ms, duration_ms):
        t = np.arange(round(duration_ms * SR / 1000)) / SR
        envelope = np.minimum(1, t * 1000 / attack_ms) * np.exp(-1000 * t / decay_ms)
        return np.sin(2 * np.pi * hz * t) * envelope

    def burst(lo, hi, decay_ms, duration_ms):
        t = np.arange(round(duration_ms * SR / 1000)) / SR
        noise = sosfilt(butter(2, [lo, hi], fs=SR, btype="bandpass", output="sos"),
                        rng.uniform(-1, 1, len(t)))
        return noise * np.exp(-1000 * t / decay_ms)

    bass = case.sound in ("bass", "bass-drift")
    for k, at in enumerate(times):
        level = rng.uniform(0.8, 1.0)
        if k % 2:
            add(at, 0.24 * level * burst(1800, 5600, 9, 55))
            add(at, 0.15 * level * tone(220, 12, 24, 95))
        else:
            gain = 0.045 if bass else 0.32
            add(at, gain * level * tone(63, 9, 32, 140))
            add(at, 0.12 * level * burst(1500, 3600, 3, 20))
        if bass and k % 2 == 0:
            # The note starts before the kick and remains in its band through the strike.
            if case.sound == "bass-drift":
                lead = -0.050 + 0.020 * at / 60
            else:
                lead = -0.026 + 0.010 * at / 60 + (0.012 if (k // 4) % 2 else -0.012)
            add(at + lead, 0.54 * tone(87, 3, 100, 170))

    if case.sound == "hat":
        for step in range(4 * len(times)):
            at = BAR0 + step * PERIOD / 4 + 0.002
            gain = 0.72 if step % 4 == 0 else 0.20
            add(at, gain * burst(3200, 10000, 30, 78))
    return y


def checked(*args, cwd):
    return subprocess.run(args, cwd=cwd, check=True, text=True, stdout=subprocess.PIPE).stdout


def prepare_verifier(work):
    # Redirect the original script's hardcoded diagnostics path and capture its mask.
    # No changes to the detection, beat labels, selection, fit, or reported statistics.
    source = (HERE.parent / "verify_td.py").read_text()
    source, count = re.subn(
        r"^    np\.save\(.*?, a\)$",
        '    np.savez(f"att_{lo}_{hi}.npz", attacks=a, kept=np.flatnonzero(strong)[m])',
        source, flags=re.MULTILINE,
    )
    if count != 1:
        raise RuntimeError("verify_td.py の診断出力が変わりました")
    (work / "verify_td.py").write_text(source)


def span_ms(x):
    return f"{np.min(x):+.1f}..{np.max(x):+.1f}" if len(x) else "–"


def inspect(work, name, filename, times, bpm):
    grid = checked(sys.executable, str(HERE.parent / "gridfit.py"), filename,
                   str(BPM), cwd=work).strip()
    fit = re.search(r"BPM ([\d.]+)  phase ([-\d.]+) ms", grid)
    grid_bpm, phase_ms = map(float, fit.groups())
    half = 30 / grid_bpm
    # Match the reported 8th-note phase to the closest equivalent at nominal beat 0.
    offset = (phase_ms / 1000 - BAR0 + half / 2) % half - half / 2
    grid_times = BAR0 + offset + BEATS * (60 / grid_bpm)
    print(f"\n{name}: base BPM {bpm:.4f}, truth vs ref {span_ms((times - NOMINAL) * 1000)} ms")
    print(f"  {grid}")
    print(f"  grid: offset {offset * 1000:+.1f} ms, "
          f"chorus fit - truth {span_ms((grid_times - times)[CHORUS] * 1000)} ms")

    checked(sys.executable, "verify_td.py", filename, cwd=work)
    td = json.loads((work / "verify2.json").read_text())
    for (lo, hi), (label, stats) in zip(BANDS, td.items(), strict=True):
        with np.load(work / f"att_{lo}_{hi}.npz") as result:
            attacks, kept = result["attacks"], result["kept"]
        labels = np.rint((attacks[:, 0] - BAR0) / PERIOD).astype(int)
        in_chorus = (labels >= CHORUS.start) & (labels < CHORUS.stop)
        raw_errors = (attacks[:, 1] - times[labels]) * 1000
        ref_raw = (attacks[:, 1] - NOMINAL[labels]) * 1000
        td_times = stats["beat0_fit_s"] + BEATS * (60 / stats["bpm_fit"])
        print(f"  {label}: {stats['n']}/{stats['of']} BPM {stats['bpm_fit']:.4f} "
              f"offset {stats['beat0_vs_grid_ms']:+.1f} med {stats['resid_vs_grid_median_ms']:+.1f} "
              f"drift {stats['drift_ms_per_min']:+.1f} "
              f"barSD {stats['bar_median_sd_ms']:.1f} fitSD {stats['resid_own_fit_sd_ms']:.1f}")
        print(f"    attack - truth med raw/kept {np.median(raw_errors):+.1f}/"
              f"{np.median(raw_errors[kept]):+.1f} ms, "
              f"chorus kept {np.count_nonzero(in_chorus[kept])}/{np.count_nonzero(in_chorus)}, "
              f"chorus raw vs ref med {np.median(ref_raw[in_chorus]):+.1f} ms, "
              f"chorus fit - truth {span_ms((td_times - times)[CHORUS] * 1000)} ms")


def alignment(ref, decoded, start, stop):
    """Find decoded-minus-PCM sample lag and correlation across a local window."""
    i, j, margin = start * SR, stop * SR, SR // 10
    original = ref[i:j]
    search = decoded[i - margin:j + margin]
    k = int(np.argmax(correlate(search, original, mode="valid", method="fft")))
    r = np.corrcoef(original, search[k:k + len(original)])[0, 1]
    return k - margin, r


def codec_checks(work, browser):
    for name, xing in (("gapless", "1"), ("no-xing", "0")):
        args = ("ffmpeg", "-nostdin", "-v", "error")
        checked(*args, "-i", "drums.wav", "-c:a", "libmp3lame", "-b:a", "128k",
                "-write_xing", xing, f"{name}.mp3", cwd=work)
        checked(*args, "-i", f"{name}.mp3", f"{name}.wav", cwd=work)
    if browser:
        print(checked("node", str(HERE / "browser.cjs"), cwd=work).strip())

    original, _ = sf.read(work / "drums.wav")
    for name in ("gapless", "no-xing"):
        decoded, _ = sf.read(work / f"{name}.wav")
        decoders = {"ffmpeg": decoded}
        if browser:
            decoders["Chromium"] = np.fromfile(work / f"{name}.f32", dtype="<f4")
        for decoder, signal in decoders.items():
            pairs = [alignment(original, signal, start, stop) for start, stop in ((1, 6), (30, 36))]
            offsets = ", ".join(f"{lag:+d} samples ({lag * 1000 / SR:+.2f} ms, r={r:.4f})"
                                for lag, r in pairs)
            print(f"MP3 {name} {decoder}: length {len(signal)}, {offsets}")
        inspect(work, name, f"{name}.wav", NOMINAL, BPM)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", nargs="*", metavar="CASE",
                        help="run only named cases (default: all cases plus MP3)")
    parser.add_argument("--browser", action="store_true", help="include isolated Chromium checks")
    args = parser.parse_args()
    known = {case.name for case in CASES} | {"mp3"}
    unknown = set(args.case) - known
    if unknown:
        parser.error(f"unknown cases: {', '.join(sorted(unknown))}; choose from {', '.join(sorted(known))}")
    if args.browser and args.case and "mp3" not in args.case:
        parser.error("--browser requires the mp3 case")
    # Numba caches in the installed environment; the repository receives no audio or diagnostics.
    os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")
    with TemporaryDirectory(prefix="beatgrid-adversarial-") as tmp:
        work = Path(tmp)
        prepare_verifier(work)
        for case in CASES:
            run = not args.case or case.name in args.case
            if run or (case.name == "drums" and "mp3" in args.case):
                times = truth(case)
                sf.write(work / f"{case.name}.wav", synthesize(case, times), SR)
                if run:
                    inspect(work, case.name, f"{case.name}.wav", times, case.bpm)
        if not args.case or "mp3" in args.case:
            codec_checks(work, args.browser)


if __name__ == "__main__":
    main()
