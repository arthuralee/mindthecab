"""Create matched original/codec listening WAVs from a verified benchmark and JSON plan.

Plan: an array of {file, label, startSeconds?, durationSeconds?, repeat?, playbackRate?}.
Encoding precedes extraction. Rendered WAV sizes are NOT the codec download sizes.
Requires ffmpeg and numpy. Never modifies sources or existing output directories.
"""
import argparse
import json
import math
from pathlib import Path
import struct

import numpy as np

from benchmark_audio import digest, run


def decode(file, channels):
    raw = run(['ffmpeg', '-v', 'error', '-nostdin', '-i', str(file), '-ar', '48000',
               '-c:a', 'pcm_f32le', '-f', 'f32le', '-'])
    return np.frombuffer(raw, dtype='<f4').reshape(-1, channels)


def wave_bytes(samples):
    data = samples.astype('<f4').tobytes()
    channels = samples.shape[1]
    return (b'RIFF' + struct.pack('<I', 36 + len(data)) + b'WAVEfmt ' +
            struct.pack('<IHHIIHH', 16, 3, channels, 48000, 48000 * channels * 4, channels * 4, 32) +
            b'data' + struct.pack('<I', len(data)) + data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('report', type=Path)
    parser.add_argument('plan', type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--variants', default='96,128')
    args = parser.parse_args()
    report = json.loads(args.report.read_text())
    if report['failures']:
        parser.error('Use a complete benchmark with no failures')
    if args.output.exists():
        parser.error('Choose a new output directory')
    variants = ['original'] + args.variants.split(',')
    if len(set(variants)) != len(variants):
        parser.error('Duplicate variants')
    rows = {row['file']: row for row in report['files']}
    plan = json.loads(args.plan.read_text())
    if not isinstance(plan, list) or not plan:
        parser.error('Plan must be a nonempty array')
    outputs = {variant: [] for variant in variants}
    clips = []
    time_seconds = 0
    for index, selection in enumerate(plan):
        row = rows[selection['file']]
        channels = row['channels']
        if channels not in (1, 2):
            parser.error('Listening montages support mono/stereo only')
        start = selection.get('startSeconds', 0)
        duration = selection.get('durationSeconds', row['durationSeconds'] - start)
        repeat, playback_rate = selection.get('repeat', 1), selection.get('playbackRate', 1)
        if (not all(isinstance(value, (int, float)) and math.isfinite(value) for value in (start, duration, playback_rate))
                or start < 0 or duration <= 0 or not 0.25 <= playback_rate <= 4
                or not isinstance(repeat, int) or not 1 <= repeat <= 32
                or start + duration > row['durationSeconds'] + 1 / 48000):
            parser.error('Invalid start/duration/repeat/playbackRate')
        rendered = {}
        for variant in variants:
            if variant == 'original':
                root, relative, expected = Path(report['input']), row['file'], row['sourceSha256']
            else:
                encoded = row['levels'][variant]
                root, relative, expected = args.report.resolve().parent, encoded['candidate'], encoded['candidateSha256']
            root = root.resolve()
            file = (root / relative).resolve()
            if root not in file.parents or digest(file.read_bytes()) != expected:
                parser.error('Escaping or changed source/candidate')
            samples = decode(file, channels)
            first, last = round(start * 48000), round((start + duration) * 48000)
            if last > len(samples) + 1:
                parser.error('Excerpt exceeds decoded sample length')
            samples = samples[first:min(last, len(samples))]
            samples = np.tile(samples, (repeat, 1))
            if playback_rate != 1:
                # Same offline pitch/speed treatment for every comparison arm.
                raw = run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', str(channels),
                           '-i', '-', '-af', f'asetrate={round(48000 * playback_rate)},aresample=48000',
                           '-f', 'f32le', '-'], input_bytes=samples.astype('<f4').tobytes())
                samples = np.frombuffer(raw, dtype='<f4').reshape(-1, channels)
            if not len(samples) or not np.isfinite(samples).all():
                parser.error('Empty/nonfinite listening sample')
            rendered[variant] = np.repeat(samples, 2, axis=1) if channels == 1 else samples
        lengths = [len(samples) for samples in rendered.values()]
        if max(lengths) - min(lengths) > repeat + 1:
            parser.error('Comparison arms are not aligned')
        frames = min(lengths)
        peak = max(float(np.max(np.abs(samples))) for samples in rendered.values())
        gain = min(1, .95 / peak) if peak else 1
        clip = {'label': selection['label'], 'file': row['file'], 'sourceSha256': row['sourceSha256'],
                'startSeconds': time_seconds, 'durationSeconds': frames / 48000,
                'repeat': repeat, 'playbackRate': playback_rate, 'sharedReviewGain': gain,
                'sourceBytes': row['sourceBytes'], 'codecBytes': {v: row['levels'][v]['bytes'] for v in variants[1:]}}
        for variant, samples in rendered.items():
            samples = samples[:frames] * gain
            outputs[variant].append((f'{index + 1:02d}-{variant}.wav', wave_bytes(samples)))
        clips.append(clip)
        time_seconds += frames / 48000 + 1
    args.output.mkdir(parents=True)
    montage_records = {}
    for variant, entries in outputs.items():
        parts = []
        for file, data in entries:
            (args.output / file).write_bytes(data)
            parts.extend([np.frombuffer(data[44:], dtype='<f4').reshape(-1, 2), np.zeros((48000, 2), dtype='<f4')])
        montage = wave_bytes(np.concatenate(parts[:-1]))
        file = f'comparison-{variant}.wav'
        (args.output / file).write_bytes(montage)
        montage_records[variant] = {'file': file, 'sha256': digest(montage), 'bytes': len(montage)}
    evidence = {'reportSha256': digest(args.report.read_bytes()), 'plan': plan, 'clips': clips,
                'montages': montage_records, 'durationSeconds': time_seconds - 1,
                'method': 'Decode full original/encoded files to 48 kHz float PCM before identical excerpts/repeats/pitch. Mono duplicated into stereo for montage. Only a shared per-excerpt review gain prevents clipping across ALL arms. No loudness normalization, denoising or second lossy encode. WAV wrappers let listening focus on decoded differences; use benchmark JSON for compressed sizes. Source/frame rounding alignment trimmed by at most one original output frame per repetition. No user listening acceptance implied.'}
    (args.output / 'samples.json').write_text(json.dumps(evidence, indent=2) + '\n')
    print(json.dumps(evidence, indent=2))


if __name__ == '__main__':
    main()
