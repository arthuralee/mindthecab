"""Prepare immutable source-hash-bound FLAC delivery assets using the verified benchmark encoder.

Arguments: <batch.json> <cache-directory> <new-result.json>.
Batch entries contain absolute file, sha256 and bytes. No source file is changed.
"""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys
import tempfile

from benchmark_audio import benchmark, digest

PROFILE = 'flac16-v1'


def prepare(item, cache):
    file = Path(item['file']).resolve()
    source = file.read_bytes()
    if digest(source) != item['sha256'] or len(source) != item['bytes']:
        raise ValueError(f'Audio input changed: {file}')
    key = digest(source)
    entry, destination = cache / (key + '.json'), cache / (key + '.flac')
    if entry.exists():
        result = json.loads(entry.read_text())
        data = destination.read_bytes()
        if (result['profile'] != PROFILE or result['inputSha256'] != key or result['file'] != str(destination.resolve()) or
                result.get('bitsPerSample') != 16 or
                digest(data) != result['outputSha256'] or len(data) != result['bytes']):
            raise ValueError(f'Changed saved FLAC cache entry: {entry}')
        return result
    if destination.exists():
        raise ValueError(f'Incomplete saved FLAC entry: {destination}')
    with tempfile.TemporaryDirectory(prefix='flac-encode-') as temporary:
        root = Path(temporary)
        row = benchmark(file, file.parent, root, [8], None, True, 24, 16)
        data = (root / row['candidate']).read_bytes() if row.get('candidate') else source
        result = {key: value for key, value in row.items() if key not in ('file', 'candidate', 'candidateSha256', 'levels', 'referenced')}
        result.update({'profile': PROFILE, 'inputSha256': key, 'outputSha256': digest(data),
                       'file': str(destination.resolve()), 'bytes': len(data), 'bitsPerSample': 16})
        # Exclusive writes preserve existing saved inputs; a race fails safely.
        with destination.open('xb') as output:
            output.write(data)
        with entry.open('x') as output:
            output.write(json.dumps(result, indent=2, allow_nan=False) + '\n')
    if digest(file.read_bytes()) != key:
        raise ValueError(f'Audio input changed during encoding: {file}')
    return result


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    batch_file, cache, output = map(Path, sys.argv[1:])
    if output.exists():
        raise ValueError('Choose a new result path')
    cache = cache.resolve() / PROFILE
    cache.mkdir(parents=True, exist_ok=True)
    batch = json.loads(batch_file.read_text())
    unique = {item['sha256']: item for item in batch}
    with ThreadPoolExecutor(max_workers=4) as executor:
        results = list(executor.map(lambda item: prepare(item, cache), unique.values()))
    with output.open('x') as destination:
        destination.write(json.dumps(results, indent=2, allow_nan=False) + '\n')
    print(json.dumps({'profile': PROFILE, 'recordings': len(results)}))


if __name__ == '__main__':
    main()
