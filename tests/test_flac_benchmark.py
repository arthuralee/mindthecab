"""Integration coverage for the offline FLAC benchmark (ffmpeg/flac/numpy required)."""
import hashlib
import json
import math
from pathlib import Path
import struct
import subprocess
import tempfile
import unittest
import wave


TOOL = Path(__file__).resolve().parents[1] / 'tools/audio/benchmark_audio.py'


class FlacBenchmarkTests(unittest.TestCase):
    def test_exact_integer_roundtrip_and_explicit_float_headroom(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / 'input'
            root.mkdir()
            for bits in (8, 16, 24, 32):
                scale = 2 ** (bits - 1)
                integers = [-scale, -1, 0, 1, scale - 1]
                data = (bytes(value + 128 for value in integers) if bits == 8 else
                        b''.join(value.to_bytes(bits // 8, 'little', signed=True) for value in integers))
                with wave.open(str(root / f'int{bits}.wav'), 'wb') as output:
                    output.setparams((1, bits // 8, 22050, 0, 'NONE', 'not compressed'))
                    output.writeframes(data)
            data = struct.pack('<5f', -1.05, -.1234567, 0, .2345678, 1.05)
            header = b'RIFF' + struct.pack('<I', 36 + len(data)) + b'WAVEfmt ' + struct.pack(
                '<IHHIIHH', 16, 3, 1, 22050, 88200, 4, 32) + b'data' + struct.pack('<I', len(data))
            (root / 'float.wav').write_bytes(header + data)
            subprocess.run(['flac', '--silent', '--no-padding', '--no-seektable',
                            f'--output-name={root / "existing.flac"}', str(root / 'int16.wav')],
                           check=True, capture_output=True)
            before = {file.name: hashlib.sha256(file.read_bytes()).hexdigest() for file in root.iterdir()}
            output = Path(temporary) / 'evidence'
            command = ['python3', str(TOOL), str(root), '--output', str(output),
                       '--levels', '5,8', '--jobs', '2', '--avoid-clipping']
            subprocess.run(command, check=True, capture_output=True)
            report_bytes = (output / 'report.json').read_bytes()
            report = json.loads(report_bytes)
            self.assertEqual(report['failures'], [])
            self.assertEqual(report['sampleExactFiles'], 5)
            self.assertEqual(report['quantizedFiles'], 1)
            for row in report['files']:
                self.assertEqual(row['frames'], 5)
                self.assertEqual(row['sampleRateHz'], 22050)
                if row['sourceFormat'] == 'flac':
                    self.assertTrue(row['retainedExistingFlac'])
                    self.assertEqual(row['sourceBytes'], row['levels']['8']['bytes'])
                    continue
                self.assertEqual(row['clippedSamples'], 0)
                if row['sourceFormat'] == 'float PCM WAV':
                    self.assertLess(row['conversionGain'], 1)
                    self.assertLessEqual(row['quantizationPeakError'], 2 ** -24)
                else:
                    self.assertTrue(row['sampleExact'])
                for level in ('5', '8'):
                    self.assertTrue(row['levels'][level]['verifiedPcmExact'])
            self.assertEqual(before, {file.name: hashlib.sha256(file.read_bytes()).hexdigest() for file in root.iterdir()})
            second = subprocess.run(command, capture_output=True)
            self.assertEqual(second.returncode, 2)
            self.assertEqual((output / 'report.json').read_bytes(), report_bytes)
            lower_output = Path(temporary) / 'evidence-16bit'
            subprocess.run(['python3', str(TOOL), str(root), '--output', str(lower_output),
                            '--float-bits', '16', '--avoid-clipping'], check=True, capture_output=True)
            lower = json.loads((lower_output / 'report.json').read_text())
            self.assertEqual(lower['failures'], [])
            floating = next(row for row in lower['files'] if row['file'] == 'float.wav')
            self.assertEqual(floating['flacBitsPerSample'], 16)
            self.assertEqual(floating['clippedSamples'], 0)
            self.assertLessEqual(floating['quantizationPeakError'], 2 ** -16)
            self.assertTrue(next(row for row in lower['files'] if row['file'] == 'int32.wav')['sampleExact'])
            uniform_output = Path(temporary) / 'evidence-uniform'
            subprocess.run(['python3', str(TOOL), str(root), '--output', str(uniform_output),
                            '--target-bits', '16', '--avoid-clipping'], check=True, capture_output=True)
            uniform = json.loads((uniform_output / 'report.json').read_text())
            self.assertEqual(uniform['failures'], [])
            self.assertTrue(all(row['flacBitsPerSample'] == 16 for row in uniform['files']))
            self.assertTrue(next(row for row in uniform['files'] if row['file'] == 'int8.wav')['sampleExact'])
            self.assertFalse(next(row for row in uniform['files'] if row['file'] == 'int32.wav')['sampleExact'])

    def test_invalid_audio_fails_with_saved_diagnostics(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / 'input'
            root.mkdir()
            (root / 'invalid.wav').write_bytes(b'invalid audio')
            output = Path(temporary) / 'evidence'
            result = subprocess.run(['python3', str(TOOL), str(root), '--output', str(output)], capture_output=True)
            self.assertEqual(result.returncode, 1)
            report = json.loads((output / 'report.json').read_text())
            self.assertEqual(len(report['failures']), 1)
            self.assertEqual(report['failures'][0]['file'], 'invalid.wav')

    def test_opus_rates_short_silence_and_matched_listening_samples(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / 'input'
            root.mkdir()
            with wave.open(str(root / 'silence.wav'), 'wb') as output:
                output.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
                output.writeframes(b'\0\0')
            with wave.open(str(root / 'tone.wav'), 'wb') as output:
                output.setparams((2, 2, 11024, 0, 'NONE', 'not compressed'))
                output.writeframes(b''.join(struct.pack('<hh', round(12000 * math.sin(i / 7)),
                                                       round(8000 * math.cos(i / 9))) for i in range(11024)))
            evidence = Path(temporary) / 'opus'
            subprocess.run(['python3', str(TOOL), str(root), '--codec', 'opus', '--bitrates', '96,128',
                            '--output', str(evidence)], check=True, capture_output=True)
            report = json.loads((evidence / 'report.json').read_text())
            self.assertEqual(report['failures'], [])
            self.assertEqual(report['lossyFiles'], 2)
            self.assertEqual(report['quantizedFiles'], 0)
            for row in report['files']:
                for variant in ('96', '128'):
                    encoded = row['levels'][variant]
                    self.assertTrue(encoded['verifiedDecode'])
                    self.assertEqual(encoded['sampleRateHz'], 48000)
                    self.assertLessEqual(encoded['durationError48kFrames'], 1)
                    self.assertTrue((evidence / encoded['candidate']).is_file())
            plan = Path(temporary) / 'plan.json'
            plan.write_text(json.dumps([{'file': 'tone.wav', 'label': 'Stereo tone', 'repeat': 2, 'playbackRate': 1.5}]))
            samples = Path(temporary) / 'samples'
            creator = TOOL.parent / 'create-listening-samples.py'
            subprocess.run(['python3', '-B', str(creator), str(evidence / 'report.json'), str(plan),
                            '--output', str(samples)], check=True, capture_output=True)
            review = json.loads((samples / 'samples.json').read_text())
            self.assertEqual(set(review['montages']), {'original', '96', '128'})
            self.assertEqual(len(set(row['bytes'] for row in review['montages'].values())), 1)
            self.assertAlmostEqual(review['durationSeconds'], 4 / 3, places=3)
            self.assertEqual(review['clips'][0]['sharedReviewGain'], 1)

    def test_saved_flac_delivery_cache_is_source_bound_and_refuses_corruption(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / 'source.wav'
            with wave.open(str(source), 'wb') as output:
                output.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
                output.writeframes(struct.pack('<4h', -1000, 0, 1000, 0))
            batch = root / 'batch.json'
            original = source.read_bytes()
            batch.write_text(json.dumps([{'file': str(source), 'sha256': hashlib.sha256(original).hexdigest(), 'bytes': len(original)}]))
            worker = TOOL.parent / 'prepare_flac.py'
            command = ['python3', '-B', str(worker), str(batch), str(root / 'cache')]
            subprocess.run(command + [str(root / 'first.json')], check=True, capture_output=True)
            first = json.loads((root / 'first.json').read_text())[0]
            self.assertEqual(first['profile'], 'flac16-v1')
            self.assertEqual(first['clippedSamples'], 0)
            self.assertTrue(first['sampleExact'])
            encoded = Path(first['file'])
            before = encoded.stat().st_mtime_ns
            subprocess.run(command + [str(root / 'second.json')], check=True, capture_output=True)
            self.assertEqual(first, json.loads((root / 'second.json').read_text())[0])
            self.assertEqual(encoded.stat().st_mtime_ns, before)
            self.assertEqual(source.read_bytes(), original)
            encoded.write_bytes(b'corrupted')
            result = subprocess.run(command + [str(root / 'damaged.json')], capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(b'Changed saved FLAC cache entry', result.stderr)


if __name__ == '__main__':
    unittest.main()
