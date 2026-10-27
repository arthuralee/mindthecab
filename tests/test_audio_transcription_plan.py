import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('transcribe_recordings', Path(__file__).resolve().parents[1] / 'tools/audio/transcribe-recordings.py')
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)


class RecordingPlanTests(unittest.TestCase):
    def test_only_exact_hash_pinned_files_inside_the_selected_root_are_accepted(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            (root / 'recording.wav').write_bytes(b'original')
            row = {'path': 'recording.wav', 'sha256': tool.digest(b'original')}
            self.assertEqual(tool.checked_file(root, row), root / 'recording.wav')
            (root / 'recording.wav').write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'Changed source'):
                tool.checked_file(root, row)
            with self.assertRaisesRegex(ValueError, 'Unsafe recording path'):
                tool.checked_file(root, {'path': '../outside.wav', 'sha256': row['sha256']})
            (root / 'escape.wav').symlink_to(Path(temp).parent / 'outside.wav')
            with self.assertRaisesRegex(ValueError, 'Recording escapes'):
                tool.checked_file(root, {'path': 'escape.wav', 'sha256': row['sha256']})


if __name__ == '__main__':
    unittest.main()
