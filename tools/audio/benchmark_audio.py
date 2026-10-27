"""Benchmark saved audio as native FLAC or Ogg Opus without changing packages.

Requires ffmpeg, ffprobe, flac and numpy. By default integer PCM keeps its bit depth;
floating-point/MP3 audio is explicitly rounded to signed 24-bit PCM (or 16-bit
with --float-bits) without
dither, filtering, resampling or gain changes. This is a benchmark, not a
publisher or an approval of quantization. --target-bits explicitly normalizes
all outputs to one precision. Outputs require a new directory.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
import math
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

import numpy as np


EXTENSIONS = {'.wav', '.flac', '.mp3', '.ogg', '.opus'}


def run(args, input_bytes=None):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, input=input_bytes, timeout=180).stdout


def digest(data):
    return hashlib.sha256(data).hexdigest()


def quantize(samples, bits):
    if not np.isfinite(samples).all():
        raise ValueError('Nonfinite source samples')
    scale = 2 ** (bits - 1)
    rounded = np.rint(samples * scale)
    clipped = int(np.count_nonzero((rounded < -scale) | (rounded > scale - 1)))
    values = np.clip(rounded, -scale, scale - 1).astype('<i4')
    if bits == 24:
        raw = values.view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    else:
        raw = values.astype({8: 'i1', 16: '<i2', 32: '<i4'}[bits]).tobytes()
    return raw, values.astype(np.float64) / scale, clipped


def summary(rows, level, codec='flac'):
    before = sum(row['sourceBytes'] for row in rows)
    after = sum(row['levels'][str(level)]['bytes'] for row in rows)
    changed = [row for row in rows if not row.get('retainedExistingFlac')]
    return {'files': len(rows), 'conversionCandidates': len(changed),
            'smaller': sum(row['levels'][str(level)]['bytes'] < row['sourceBytes'] for row in changed),
            'larger': sum(row['levels'][str(level)]['bytes'] > row['sourceBytes'] for row in changed),
            'equal': sum(row['levels'][str(level)]['bytes'] == row['sourceBytes'] for row in changed),
            'existingFlacRetained': len(rows) - len(changed), 'sourceBytes': before,
            codec + 'Bytes': after, 'outputBytes': after, 'savedBytes': before - after,
            'savedPercent': (before - after) * 100 / before if before else 0,
            'encodeSecondsSum': sum(row['levels'][str(level)]['encodeSeconds'] for row in rows)}


def encode_opus(row, samples, output, bitrates):
    channels, rate = row['channels'], row['sampleRateHz']
    encoding_samples, encoding_rate = samples, rate
    if row['frames'] < 64 and not np.count_nonzero(samples):
        # swresample can emit no frames for single-frame placeholders. Exact
        # silence needs no interpolation; map its duration directly to 48 kHz.
        encoding_samples = np.zeros(max(1, round(row['durationSeconds'] * 48000)) * channels)
        encoding_rate = 48000
        row['conversion'] = {'kind': 'short-silence-resample', 'sourceFrames': row['frames'],
                             'outputFrames': len(encoding_samples) // channels}
    with tempfile.TemporaryDirectory(prefix='mtr-opus-benchmark-') as temporary:
        raw_path = Path(temporary) / 'source.f32'
        raw_path.write_bytes(encoding_samples.astype('<f4').tobytes())
        for bitrate in bitrates:
            destination = output / 'candidates' / str(bitrate) / (row['file'] + '.opus')
            destination.parent.mkdir(parents=True, exist_ok=True)
            start = time.perf_counter()
            run(['ffmpeg', '-v', 'error', '-nostdin', '-f', 'f32le', '-ar', str(encoding_rate),
                 '-ac', str(channels), '-i', str(raw_path), '-map_metadata', '-1',
                 '-ar', '48000', '-c:a', 'libopus', '-application', 'audio',
                 '-b:a', f'{bitrate}k', '-vbr', 'on', '-compression_level', '10',
                 '-frame_duration', '20', '-f', 'ogg', str(destination)])
            seconds = time.perf_counter() - start
            decoded = np.frombuffer(run(['ffmpeg', '-v', 'error', '-nostdin', '-i', str(destination),
                                         '-c:a', 'pcm_f32le', '-f', 'f32le', '-']), dtype='<f4')
            frames = len(decoded) // channels
            error_frames = abs(frames - row['durationSeconds'] * 48000)
            if len(decoded) % channels or not len(decoded) or not np.isfinite(decoded).all() or error_frames > 1.01:
                raise ValueError(f'Opus {bitrate} failed duration/channel/finite-sample checks')
            row['levels'][str(bitrate)] = {
                'bytes': destination.stat().st_size, 'encodeSeconds': seconds,
                'candidate': str(destination.relative_to(output)),
                'candidateSha256': digest(destination.read_bytes()), 'mime': 'audio/ogg',
                'sampleRateHz': 48000, 'frames': frames, 'durationError48kFrames': error_frames,
                'decodedPeak': float(np.max(np.abs(decoded))), 'verifiedDecode': True}
        best = row['levels'][str(max(bitrates))]
        row.update({'candidate': best['candidate'], 'candidateSha256': best['candidateSha256'],
                    'outputMime': 'audio/ogg', 'sampleExact': False, 'lossy': True})


def benchmark(file, root, output, levels, referenced, avoid_clipping=False, float_bits=24, target_bits=None, codec_mode='flac'):
    original = file.read_bytes()
    source_hash = digest(original)
    probe = json.loads(run(['ffprobe', '-v', 'error', '-select_streams', 'a:0',
                            '-show_streams', '-of', 'json', str(file)]))['streams'][0]
    codec = probe['codec_name']
    channels, rate = int(probe['channels']), int(probe['sample_rate'])
    samples_bytes = run(['ffmpeg', '-v', 'error', '-nostdin', '-i', str(file),
                         '-map', '0:a:0', '-c:a', 'pcm_f64le', '-f', 'f64le', '-'])
    samples = np.frombuffer(samples_bytes, dtype='<f8')
    if not len(samples) or len(samples) % channels or not np.isfinite(samples).all():
        raise ValueError('Empty, misaligned or nonfinite decoded audio')
    relative = str(file.relative_to(root))
    source_format = ('flac' if codec == 'flac' else 'float PCM WAV' if codec.startswith('pcm_f')
                     else 'integer PCM WAV' if codec.startswith('pcm_')
                     else 'ADPCM WAV' if codec.startswith('adpcm_') else codec)
    row = {'file': relative, 'sourceSha256': source_hash, 'sourceBytes': len(original),
           'sourceFormat': source_format, 'codec': codec, 'sourceSampleFormat': probe['sample_fmt'],
           'channels': channels, 'sampleRateHz': rate, 'frames': len(samples) // channels,
           'durationSeconds': len(samples) / channels / rate,
           'referenced': None if referenced is None else relative in referenced, 'levels': {}}
    source_bits = int(probe.get('bits_per_raw_sample') or probe.get('bits_per_sample') or 0)
    if codec_mode == 'opus':
        encode_opus(row, samples, output, levels)
    elif codec == 'flac' and (target_bits is None or source_bits == target_bits):
        row.update({'sampleExact': True, 'retainedExistingFlac': True,
                    'flacBitsPerSample': source_bits})
        for level in levels:
            row['levels'][str(level)] = {'bytes': len(original), 'encodeSeconds': 0}
    else:
        floating = 'flt' in probe['sample_fmt'] or 'dbl' in probe['sample_fmt']
        bits = target_bits or (float_bits if floating else int(
            probe.get('bits_per_raw_sample') or probe.get('bits_per_sample') or 16)
        )
        if codec.startswith('adpcm_') and target_bits is None:
            bits = 16
        if bits not in (8, 16, 24, 32):
            raise ValueError(f'Unsupported decoded precision: {bits}')
        # Optional benchmark profile: lower only float/MP3 files whose peaks
        # cannot fit integer PCM. Record the exact gain; never call this lossless.
        gain = 1.0
        if avoid_clipping and (floating or target_bits is not None):
            low, high = float(np.min(samples)), float(np.max(samples))
            ceiling = 1 - 2 ** (1 - bits)
            gain = min(1.0, -1 / low if low < -1 else 1.0,
                       ceiling / high if high > ceiling else 1.0)
        target = samples * gain
        raw, reconstructed, clipped = quantize(target, bits)
        difference = reconstructed - samples
        quantization_error = reconstructed - target
        peak = float(np.max(np.abs(difference)))
        rms = float(np.sqrt(np.mean(difference * difference)))
        exact = bool(np.array_equal(reconstructed, samples))
        if source_format in ('integer PCM WAV', 'ADPCM WAV') and not exact and target_bits is None:
            raise ValueError('Integer source would lose sample precision')
        row.update({'flacBitsPerSample': bits, 'sampleExact': exact,
                    'conversionGain': gain, 'conversionGainDb': 20 * math.log10(gain),
                    'quantizationPeakError': float(np.max(np.abs(quantization_error))),
                    'quantizationChangedSamples': int(np.count_nonzero(difference)),
                    'clippedSamples': clipped, 'sourcePeak': float(np.max(np.abs(samples))),
                    'peakError': peak, 'peakErrorDbFS': 20 * math.log10(peak) if peak else None,
                    'rmsErrorDbFS': 20 * math.log10(rms) if rms else None})
        with tempfile.TemporaryDirectory(prefix='mtr-flac-benchmark-') as temporary:
            raw_path = Path(temporary) / 'samples.raw'
            raw_path.write_bytes(raw)
            for level in levels:
                destination = (output / 'candidates' / (relative + '.flac') if level == max(levels)
                               else Path(temporary) / f'level-{level}.flac')
                destination.parent.mkdir(parents=True, exist_ok=True)
                start = time.perf_counter()
                run(['flac', '--silent', '--verify', f'-{level}', '--force-raw-format',
                     '--endian=little', '--sign=signed', f'--channels={channels}',
                     f'--bps={bits}', f'--sample-rate={rate}', '--no-padding', '--no-seektable',
                     f'--output-name={destination}', str(raw_path)])
                seconds = time.perf_counter() - start
                decoded = run(['flac', '--silent', '--decode', '--force-raw-format',
                               '--endian=little', '--sign=signed', '--stdout', str(destination)])
                if decoded != raw:
                    raise ValueError(f'FLAC level {level} failed exact PCM roundtrip')
                row['levels'][str(level)] = {'bytes': destination.stat().st_size,
                                             'encodeSeconds': seconds, 'verifiedPcmExact': True}
                if level == max(levels):
                    row['candidate'] = str(destination.relative_to(output))
                    row['candidateSha256'] = digest(destination.read_bytes())
    if digest(file.read_bytes()) != source_hash:
        raise ValueError('Source changed during benchmarking')
    return row


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('--output', type=Path, required=True, help='New evidence directory')
    parser.add_argument('--levels', default='5,8')
    parser.add_argument('--codec', choices=('flac', 'opus'), default='flac')
    parser.add_argument('--bitrates', default='96,128', help='Opus VBR targets in kbps')
    parser.add_argument('--jobs', type=int, default=4)
    parser.add_argument('--avoid-clipping', action='store_true',
                        help='Benchmark explicit peak attenuation for over-full-scale float/MP3')
    parser.add_argument('--float-bits', type=int, choices=(16, 24), default=24,
                        help='Target precision for floating-point decoded audio (default: 24)')
    parser.add_argument('--target-bits', type=int, choices=(16, 24),
                        help='Explicitly normalize ALL output to this precision, including existing FLAC')
    args = parser.parse_args()
    root, output = args.input.resolve(), args.output.resolve()
    levels = sorted(set(map(int, (args.levels if args.codec == 'flac' else args.bitrates).split(','))))
    low, high = (0, 8) if args.codec == 'flac' else (6, 510)
    if not root.is_dir() or not levels or any(level < low or level > high for level in levels):
        parser.error('Use a directory, FLAC levels 0–8 or Opus bitrates 6–510 kbps')
    if args.codec == 'opus' and (args.target_bits or args.avoid_clipping or args.float_bits != 24):
        parser.error('PCM quantization/headroom options apply only to FLAC; Opus uses unmodified float PCM')
    if not 1 <= args.jobs <= 16 or output == root or root in output.parents:
        parser.error('Use 1–16 jobs and an output directory outside the input tree')
    if output.exists():
        parser.error('Choose a new output directory; prior evidence is never overwritten')
    needed_tools = ('flac', 'ffmpeg', 'ffprobe') if args.codec == 'flac' else ('ffmpeg', 'ffprobe')
    for tool in needed_tools:
        if not shutil.which(tool):
            parser.error(f'Missing {tool}')
    files = sorted(file for file in root.rglob('*') if file.is_file() and file.suffix.lower() in EXTENSIONS)
    if not files:
        parser.error('No supported audio files')
    # Recognize a canonical public root, recording pins and direct asset reachability.
    manifests = sorted((root / 'content').glob('*/*/manifest.json'))
    snapshots, referenced = {}, None
    if manifests:
        referenced = set()
        catalog = root / 'content/catalog.json'
        for metadata in manifests + ([catalog] if catalog.exists() else []):
            snapshots[metadata] = digest(metadata.read_bytes())
        for manifest in manifests:
            data = json.loads(manifest.read_text())
            for pin in data['files']:
                target = (root / pin['url'].lstrip('/')).resolve()
                if root not in target.parents:
                    raise ValueError(f'Pin escapes input root: {target}')
                if target.suffix.lower() in EXTENSIONS:
                    contents = target.read_bytes()
                    if len(contents) != pin['bytes'] or digest(contents) != pin['sha256']:
                        raise ValueError(f'Source pin mismatch: {target}')
            for variant in data.get('variants', {data['id']: data}).values():
                assets = variant.get('assets', {})
                if variant.get('serviceUrl'):
                    service_path = root / variant['serviceUrl'].lstrip('/')
                    snapshots[service_path] = digest(service_path.read_bytes())
                    assets = json.loads(service_path.read_text()).get('assets', {})
                referenced.update(asset['url'].lstrip('/') for asset in assets.values() if asset['kind'] == 'audio')
    output.mkdir(parents=True)
    started = time.perf_counter()
    rows, failures = [], []
    with ThreadPoolExecutor(max_workers=args.jobs) as executor:
        tasks = {executor.submit(benchmark, file, root, output, levels, referenced,
                                 args.avoid_clipping, args.float_bits, args.target_bits, args.codec): file for file in files}
        for number, future in enumerate(as_completed(tasks), 1):
            file = tasks[future]
            try:
                rows.append(future.result())
            except Exception as error:
                failures.append({'file': str(file.relative_to(root)), 'error': str(error),
                                 'stderr': getattr(error, 'stderr', b'').decode(errors='replace')})
            if number % 25 == 0 or number == len(files):
                print(f'{number}/{len(files)} files; {len(failures)} failures', flush=True)
    # A final check detects edits after an individual job completed, too.
    for row in rows:
        if digest((root / row['file']).read_bytes()) != row['sourceSha256']:
            failures.append({'file': row['file'], 'error': 'Source changed before final snapshot check'})
    for metadata, expected in snapshots.items():
        if digest(metadata.read_bytes()) != expected:
            failures.append({'file': str(metadata), 'error': 'Package metadata changed during benchmark'})
    if files != sorted(file for file in root.rglob('*') if file.is_file() and file.suffix.lower() in EXTENSIONS):
        failures.append({'error': 'Audio inventory changed during benchmark'})
    formats = sorted(set(row['sourceFormat'] for row in rows))
    report = {'schemaVersion': 1, 'input': str(root), 'wallSeconds': time.perf_counter() - started,
              'jobs': args.jobs, 'codec': args.codec, 'levels': levels, 'avoidClipping': args.avoid_clipping,
              'floatBits': args.float_bits, 'targetBits': args.target_bits,
              'tools': {name: run([name, '-version'] if name != 'flac' else [name, '--version']).decode().splitlines()[0] for name in needed_tools},
              'method': ('Ogg Opus, libopus audio mode, unconstrained VBR targets, complexity 10, 20 ms frames, 48 kHz output, source channels retained. Full source decoded to float, no gain/normalization/filtering before codec resampling. All bitrate candidates retained. Decoded duration/channels/finite samples checked; lossy, no sample-exact or perceptual quality claim.' if args.codec == 'opus' else 'Native FLAC, no padding/seektable/tags. Original sample rate/channels/frame count. Default keeps integer precision and existing FLAC; floating decoded audio rounded to floatBits. Explicit targetBits normalizes ALL output precision, retaining existing FLAC only when its precision matches. Quantization is without dither, with explicit error/clipping metrics. Optional avoidClipping lowers only unrepresentable peaks to the integer range and records gain. Encode times include flac --verify, exclude decode and I/O preparation; concurrent run, not a decoder/browser benchmark.'),
              'summary': {str(level): {'all': summary(rows, level, args.codec),
                  'referenced': summary([row for row in rows if row['referenced']], level, args.codec) if referenced is not None else None,
                  'byFormat': {fmt: summary([row for row in rows if row['sourceFormat'] == fmt], level, args.codec) for fmt in formats}}
                  for level in levels},
              'sampleExactFiles': sum(row['sampleExact'] for row in rows),
              'quantizedFiles': sum(not row['sampleExact'] and not row.get('lossy') for row in rows),
              'lossyFiles': sum(row.get('lossy', False) for row in rows),
              'failures': failures, 'files': sorted(rows, key=lambda row: row['file'])}
    (output / 'report.json').write_text(json.dumps(report, indent=2, allow_nan=False) + '\n')
    print(json.dumps({key: report[key] for key in ('wallSeconds', 'summary', 'sampleExactFiles', 'quantizedFiles', 'failures')}, indent=2))
    if failures:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
