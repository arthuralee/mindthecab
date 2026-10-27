"""Measure supplied browser captures and optional loop WAVs; listening remains a human review.

Requires ffmpeg. Optional --cues is a JSON array of
{label, sourceStartSeconds, durationSeconds} for matched review excerpts.
"""
import argparse
import array
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys
import wave


def pcm(path, channels=1):
    samples = array.array('f')
    samples.frombytes(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', str(channels), '-ar', '48000', '-']))
    if sys.byteorder != 'little':
        samples.byteswap()
    return samples


def measure(path):
    data = pcm(path, 2)
    if not data:
        raise ValueError(f'Empty capture: {path}')
    finite = [x for x in data if math.isfinite(x)]
    peak = max(map(abs, finite), default=0)
    rms = math.sqrt(sum(x*x for x in finite) / max(1, len(finite)))
    zero_run = longest_zero_run = 0
    # A silent frame requires both stereo channels to be exactly zero.
    for i in range(0, len(data), 2):
        zero_run = zero_run + 1 if data[i] == 0 and data[i+1] == 0 else 0
        longest_zero_run = max(longest_zero_run, zero_run)
    windows = [data[start:start+9600] for start in range(0, len(data), 9600)]
    window_rms = [math.sqrt(sum(x*x for x in w)/len(w)) for w in windows if all(map(math.isfinite, w))]
    minimum = min(window_rms, default=0)
    return {'file': str(path), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
            'durationSeconds': len(data)/96000, 'peak': peak,
            'rmsDbFS': 20*math.log10(rms) if rms else None,
            'longestExactZeroRunSeconds': longest_zero_run/48000,
            'minimum100msRmsDbFS': 20*math.log10(minimum) if minimum else None,
            'windows100msBelowMinus70dB': sum(x < 10**(-70/20) for x in window_rms),
            'samplesAtOrAboveFullScale': sum(abs(x) >= 1 for x in finite),
            'nonfiniteSamples': len(data)-len(finite)}


def loop_join(path):
    data = pcm(path)
    if len(data) < 2 or not all(map(math.isfinite, data)):
        raise ValueError(f'Loop needs at least two finite samples: {path}')
    jump = abs(data[0]-data[-1])
    derivative = math.sqrt(sum((b-a)**2 for a, b in zip(data, data[1:]))/(len(data)-1))
    return {'file': str(path), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
            'frames48kMono': len(data), 'endpointJump': jump, 'adjacentDifferenceRms': derivative,
            'joinToDerivativeRatio': jump/derivative if derivative else None}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('captures', type=Path, nargs='+')
    parser.add_argument('--loop', type=Path, action='append', default=[])
    parser.add_argument('--cues', type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    if args.output.exists():
        parser.error('Choose a new report path; saved evidence is never overwritten')
    cues = json.loads(args.cues.read_text()) if args.cues else []
    if not isinstance(cues, list):
        parser.error('Cues must be a JSON array')
    for cue in cues:
        if not isinstance(cue, dict) or not isinstance(cue.get('label'), str) or any(
                not isinstance(cue.get(k), (int, float)) or not math.isfinite(cue[k]) or cue[k] < 0
                for k in ['sourceStartSeconds', 'durationSeconds']) or cue['durationSeconds'] == 0:
            parser.error('Each cue needs a label, finite nonnegative start and positive duration')
    report = {'captures': [measure(p) for p in args.captures], 'loopJoins': [loop_join(p) for p in args.loop],
              'reviewCues': cues, 'listening': 'Pending human listening; no subjective quality claim.',
              'method': 'ffmpeg 48kHz stereo float metrics; loop seams screened at 48kHz mono. Full-scale samples and endpoint jumps are risk screens, not listening verdicts.',
              'comparisonRequirement': 'Record identical tick-addressed operation/content versions and capture alignment; similar durations alone do not establish a matched comparison.'}
    # Validate all excerpts before creating any output.
    montages = []
    for index, capture in enumerate(args.captures):
        if not cues:
            break
        samples = pcm(capture, 2)
        montage = array.array('h')
        for cue in cues:
            start = round(cue['sourceStartSeconds']*96000)
            end = round((cue['sourceStartSeconds']+cue['durationSeconds'])*96000)
            if end > len(samples) or end <= start:
                parser.error(f'Cue outside capture: {capture}: {cue["label"]}')
            montage.extend(round(max(-1, min(1, x))*32767) for x in samples[start:end])
        if sys.byteorder != 'little':
            montage.byteswap()
        destination = args.output.parent/(args.output.stem+f'-capture-{index+1}-review.wav')
        if destination.exists():
            parser.error(f'Keep existing excerpt: {destination}')
        montages.append((destination, montage))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    for destination, montage in montages:
        with wave.open(str(destination), 'wb') as wav:
            wav.setnchannels(2)
            wav.setsampwidth(2)
            wav.setframerate(48000)
            wav.writeframes(montage.tobytes())
    result = json.dumps(report, indent=2, allow_nan=False)+'\n'
    with args.output.open('x') as output:
        output.write(result)
    print(result, end='')


if __name__ == '__main__':
    main()
