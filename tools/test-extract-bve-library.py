"""Safety regressions: python3 tools/test-extract-bve-library.py."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location('extract_bve', Path(__file__).with_name('extract-bve-library.py'))
extractor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(extractor)


class ExtractionTests(unittest.TestCase):
    def test_rejects_unsafe_paths_before_writing(self):
        for name in ['../escape', '/absolute', 'C:/drive', '..\\escape']:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                archive = Path(tmp) / 'input.zip'
                with zipfile.ZipFile(archive, 'w') as z:
                    z.writestr(name, 'bad')
                with self.assertRaises(ValueError):
                    extractor.extract(archive, Path(tmp) / 'out')
                self.assertFalse((Path(tmp) / 'out' / 'escape').exists())

    def test_rejects_symlinks(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / 'input.zip'
            with zipfile.ZipFile(archive, 'w') as z:
                info = zipfile.ZipInfo('link')
                info.create_system = 3
                info.external_attr = (0o120777 << 16)
                z.writestr(info, '../outside')
            with self.assertRaisesRegex(ValueError, 'Nonregular'):
                extractor.extract(archive, Path(tmp) / 'out')

    def test_rejects_case_collisions(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / 'input.zip'
            with zipfile.ZipFile(archive, 'w') as z:
                z.writestr('Railway/Train.dat', 'one')
                z.writestr('railway/train.dat', 'two')
            with self.assertRaisesRegex(ValueError, 'collision'):
                extractor.extract(archive, Path(tmp) / 'out')

    def test_extracts_and_verifies_normal_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / 'input.zip'
            with zipfile.ZipFile(archive, 'w') as z:
                z.writestr('Railway/Route/service.rw', 'With Route')
                z.writestr('readme.txt', 'Terms')
            before = extractor.digest(archive)
            result = extractor.extract(archive, Path(tmp) / 'out')
            self.assertTrue(result['entryCountVerified'])
            self.assertEqual(result['fileCount'], 2)
            self.assertEqual(result['bytes'], 15)
            self.assertEqual(extractor.digest(archive), before)


if __name__ == '__main__':
    unittest.main()
