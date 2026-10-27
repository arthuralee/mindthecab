"""Transcribe an explicit hash-pinned recording plan locally for announcement review.

Plan: JSON array of {path, sha256}. Requires faster-whisper in the selected Python
environment. Models may be downloaded; recordings are never sent to a service.
Transcripts are review evidence, not authoritative speech/style classification.
"""
import argparse
import hashlib
import importlib.metadata
import json
from pathlib import Path


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checked_file(root, row):
    relative = Path(row['path'])
    if relative.is_absolute() or '..' in relative.parts:
        raise ValueError('Unsafe recording path')
    file = (root / relative).resolve()
    if not file.is_relative_to(root) or not file.is_file():
        raise ValueError('Recording escapes input root')
    if digest(file.read_bytes()) != row['sha256']:
        raise ValueError('Changed source recording ' + row['path'])
    return file


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input', type=Path)
    parser.add_argument('plan', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--model', default='base.en')
    parser.add_argument('--model-cache', type=Path, required=True)
    parser.add_argument('--threads', type=int, default=4)
    args = parser.parse_args()
    if args.output.exists() or not 1 <= args.threads <= 16:
        parser.error('Use a fresh output directory and 1–16 CPU threads')
    plan_bytes = args.plan.read_bytes()
    rows = json.loads(plan_bytes)
    if not isinstance(rows, list) or not rows or len({r['path'] for r in rows}) != len(rows):
        parser.error('Use a nonempty recording plan with unique paths')
    root = args.input.resolve()
    files = [checked_file(root, row) for row in rows]
    from faster_whisper import WhisperModel
    model = WhisperModel(args.model, device='cpu', compute_type='int8',
                         cpu_threads=args.threads, download_root=str(args.model_cache.resolve()))
    model_files = sorted(p for p in args.model_cache.rglob('*') if p.is_file()
                         and p.suffix in ('.bin', '.json', '.txt'))
    model_pins = [{'path': str(p.relative_to(args.model_cache)), 'sha256': digest(p.read_bytes())}
                  for p in model_files]
    args.output.mkdir(parents=True)
    results = []
    with (args.output / 'transcripts.jsonl').open('x') as partial:
        for index, (row, file) in enumerate(zip(rows, files)):
            segments, info = model.transcribe(str(file), language='en', beam_size=5,
                                             temperature=0, vad_filter=True,
                                             condition_on_previous_text=False)
            segments = list(segments)
            checked_file(root, row)
            result = {'path': row['path'], 'sourceSha256': row['sha256'],
                      'durationSeconds': info.duration,
                      'text': ' '.join(s.text.strip() for s in segments),
                      'segments': [{'start': s.start, 'end': s.end, 'text': s.text,
                                    'avgLogprob': s.avg_logprob,
                                    'noSpeechProbability': s.no_speech_prob}
                                   for s in segments]}
            results.append(result)
            partial.write(json.dumps(result) + '\n')
            partial.flush()
            if (index + 1) % 10 == 0 or index + 1 == len(rows):
                print(json.dumps({'transcribed': index + 1, 'total': len(rows)}), flush=True)
    if digest(args.plan.read_bytes()) != digest(plan_bytes):
        raise ValueError('Recording plan changed during transcription')
    report = {'input': str(root), 'planSha256': digest(plan_bytes), 'model': args.model,
              'engine': 'faster-whisper', 'engineVersion': importlib.metadata.version('faster-whisper'),
              'computeType': 'int8', 'language': 'en', 'beamSize': 5,
              'conditionOnPreviousText': False, 'vadFilter': True,
              'modelFiles': model_pins, 'recordings': results,
              'limitations': 'Machine transcripts require review, especially proper names, noise and nonspeech. They do not establish speaker identity or manual/automatic style.'}
    (args.output / 'report.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
