# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "soundfile", "librosa"]
# ///
"""DTX（DTXMania）譜面を読み、ドラムの打点（時刻）と BPM を取り出す。BGM と譜面のチップを混ぜた音も作れる。

  uv run tools/beatgrid/dtx.py 譜面.dtx --json 打点.json [--mix 混ぜた音.wav]

譜面と音源はローカルで検証に使うだけ。リポジトリに入れない・配布しない。
"""
import argparse, json, os, re
import numpy as np

LANES = {'11': 'hh', '12': 'snare', '13': 'kick', '14': 'tom_hi', '15': 'tom_lo', '16': 'cym_r', '17': 'tom_floor',
         '18': 'hh_open', '19': 'ride', '1A': 'cym_l', '1B': 'lp', '1C': 'lbd'}


def read_text(fn):
    raw = open(fn, 'rb').read()
    for enc in ('utf-8-sig', 'shift_jis', 'cp932'):
        try: return raw.decode(enc)
        except UnicodeDecodeError: pass
    return raw.decode('cp932', 'replace')


def parse(fn):
    head, wav, vol, bpmx, chans = {}, {}, {}, {}, []
    for line in read_text(fn).splitlines():
        line = line.strip()
        if not line.startswith('#'): continue
        m = re.match(r'#(\d{3})([0-9A-Za-z]{2})\s*:\s*(\S+)', line)
        if m:
            chans.append((int(m.group(1)), m.group(2).upper(), m.group(3)))
            continue
        m = re.match(r'#(WAV|VOLUME|BPM|PAN)([0-9A-Za-z]{2})\s*:?\s*(.*)$', line, re.I) or re.match(r'#([A-Za-z]+)()\s*:?\s*(.*)$', line)
        if not m: continue
        key, idx, val = m.group(1).upper(), (m.group(2) or '').upper(), m.group(3).split(';')[0].strip()
        if key == 'WAV' and idx: wav[idx] = val.replace('¥', '/').replace('\\', '/')
        elif key == 'VOLUME' and idx: vol[idx] = float(val)
        elif key == 'BPM' and idx: bpmx[idx] = float(val)
        elif key == 'BPM' and not idx: head['BPM'] = float(val)
        elif not idx: head[key] = val
    # 小節の長さ（02）、BPM の変化（03：整数の16進、08：#BPMxx を参照）
    barlen, bpmev = {}, []
    for bar, ch, data in chans:
        if ch == '02': barlen[bar] = float(data)
    for bar, ch, data in chans:
        if ch in ('03', '08'):
            n = len(data) // 2
            for i in range(n):
                v = data[2 * i:2 * i + 2].upper()
                if v == '00': continue
                bpm = int(v, 16) if ch == '03' else bpmx.get(v)
                if bpm: bpmev.append((bar + i / n * barlen.get(bar, 1.0), bpm))
    bpm0 = head.get('BPM', 120.0)
    # 位置（小節＋小節の中の割合）→ 拍数 → 秒。BPM の変化は拍数の上で起きる
    last = max([c[0] for c in chans] + [0]) + 2
    bar_beats = np.cumsum([0] + [4 * barlen.get(b, 1.0) for b in range(last + 1)])
    def beats_at(bar, frac):
        return bar_beats[bar] + 4 * barlen.get(bar, 1.0) * frac
    ev = sorted((beats_at(int(p), p - int(p)), b) for p, b in bpmev)
    def sec_at(beat):
        t, cur, prev = 0.0, bpm0, 0.0
        for bb, b in ev:
            if bb >= beat: break
            t += (bb - prev) * 60 / cur; prev, cur = bb, b
        return t + (beat - prev) * 60 / cur
    notes, bgm = [], []
    for bar, ch, data in chans:
        n = len(data) // 2
        for i in range(n):
            v = data[2 * i:2 * i + 2].upper()
            if v == '00': continue
            beat = beats_at(bar, i / n)
            t = sec_at(beat)
            if ch in LANES:
                notes.append({'lane': LANES[ch], 't': round(t, 5), 'beat': round(beat, 4), 'bar': bar, 'pos': f'{i}/{n}', 'chip': v,
                              'wav': wav.get(v), 'vol': vol.get(v, 100.0)})
            elif ch == '01':
                bgm.append({'t': t, 'wav': wav.get(v), 'vol': vol.get(v, 100.0)})
    notes.sort(key=lambda x: x['t'])
    return {'title': head.get('TITLE'), 'artist': head.get('ARTIST'), 'bpm': bpm0, 'bpm_changes': [(round(sec_at(b), 4), x) for b, x in ev],
            'bar_length_changes': barlen, 'notes': notes, 'bgm': bgm}


def mix(d, folder, out, sr=44100):
    import soundfile as sf, librosa
    cache = {}
    def load(rel):
        if rel not in cache:
            p = os.path.join(folder, rel)
            if not os.path.exists(p):
                # zip の展開でフォルダ名（例：チップ）が文字化けしていることがある。同じファイル名を探す
                base = os.path.basename(rel).lower()
                hit = [os.path.join(r, f) for r, _, fs in os.walk(folder) for f in fs if f.lower() == base]
                if not hit: raise FileNotFoundError(rel)
                p = hit[0]
            y, _ = librosa.load(p, sr=sr, mono=True)
            cache[rel] = y
        return cache[rel]
    end = max([n['t'] for n in d['notes']] + [0]) + 5
    for b in d['bgm']:
        if b['wav']: end = max(end, b['t'] + len(load(b['wav'])) / sr)
    y = np.zeros(int(end * sr) + sr)
    for b in d['bgm']:
        if not b['wav']: continue
        x = load(b['wav']); i = int(round(b['t'] * sr)); y[i:i + len(x)] += x * b['vol'] / 100
    for n in d['notes']:
        if not n['wav']: continue
        x = load(n['wav']); i = int(round(n['t'] * sr)); y[i:i + len(x)] += x * n['vol'] / 100
    y /= max(1.0, np.abs(y).max() / 0.95)
    sf.write(out, y, sr)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('dtx'); ap.add_argument('--json'); ap.add_argument('--mix')
    a = ap.parse_args()
    d = parse(a.dtx)
    lanes = {}
    for n in d['notes']: lanes[n['lane']] = lanes.get(n['lane'], 0) + 1
    print(d['title'], '/', d['artist'], 'BPM', d['bpm'], 'changes', d['bpm_changes'][:5], 'barlen', d['bar_length_changes'], 'BGM', [(round(b['t'], 3), b['wav']) for b in d['bgm']])
    print('notes', lanes)
    if a.json: json.dump(d, open(a.json, 'w'), ensure_ascii=False, indent=1)
    if a.mix: mix(d, os.path.dirname(a.dtx), a.mix)
