#!/usr/bin/env python3
"""Inventory/extract local BVE packages without running downloaded code.

Usage: python3 tools/extract-bve-library.py INPUT_DIRECTORY OUTPUT_DIRECTORY
OUTPUT_DIRECTORY must be new or empty. Original archives are never modified.
ZIP legacy non-UTF8 names prefer strict CP950 (Hong Kong source); raw name bytes
and encoding choice are retained in the catalog. Other formats use bsdtar.
"""
from __future__ import annotations
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import sys
import unicodedata
import zipfile

MAX_FILES = 100_000
MAX_BYTES = 5 * 1024**3
ARCHIVE_SUFFIXES = {'.zip', '.rar', '.exe', '.7z'}


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def safe_name(name):
    normalized = name.replace('\\', '/')
    if not normalized or '\x00' in normalized or '\n' in normalized or '\r' in normalized:
        raise ValueError(f'Invalid archive pathname: {name!r}')
    path = PurePosixPath(normalized)
    if path.is_absolute() or re.match(r'^[a-zA-Z]:', normalized) or '..' in path.parts:
        raise ValueError(f'Unsafe archive pathname: {name!r}')
    return path


def run_tar(*args):
    return subprocess.run(['/usr/bin/bsdtar', *map(str, args)], capture_output=True, check=True)


def inspect_tree(root):
    files = []
    size = 0
    for current, dirs, names in os.walk(root, followlinks=False):
        for name in dirs + names:
            path = Path(current) / name
            if path.is_symlink():
                raise ValueError(f'Symlink output rejected: {path}')
            if name in names:
                if not path.is_file():
                    raise ValueError(f'Nonregular output rejected: {path}')
                files.append(path)
                size += path.stat().st_size
                if len(files) > MAX_FILES or size > MAX_BYTES:
                    raise ValueError('Extraction size/file-count limit exceeded')
    return files, size


def extract(archive, destination):
    """Preflight every entry before extracting; reject links and unsafe names."""
    encoding = []
    normalized_names = {}
    expected_files = 0
    expected_bytes = 0

    def register(name, is_directory):
        nonlocal expected_files
        safe = safe_name(name)
        key = unicodedata.normalize('NFC', str(safe)).casefold()
        if key in normalized_names and not (is_directory and normalized_names[key][1]):
            raise ValueError(f'Case-insensitive or duplicate pathname collision: {name!r} / {normalized_names[key][0]!r}')
        normalized_names[key] = (name, is_directory)
        if not is_directory:
            expected_files += 1
        return safe

    destination.mkdir(parents=True)
    if zipfile.is_zipfile(archive):
        with zipfile.ZipFile(archive) as source:
            entries = []
            total = 0
            targets = set()
            for entry in source.infolist():
                original = entry.filename
                name = original
                if not entry.flag_bits & 0x800 and any(ord(c) > 127 for c in original):
                    raw = original.encode('cp437')
                    try:
                        name = raw.decode('cp950')
                        selected = 'cp950'
                    except UnicodeDecodeError:
                        selected = 'cp437'
                    encoding.append({'rawNameHex': raw.hex(), 'decodedName': name, 'encoding': selected})
                safe = register(name, entry.is_dir())
                mode = entry.external_attr >> 16
                if stat.S_ISLNK(mode) or (stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR)):
                    raise ValueError(f'Nonregular ZIP entry rejected: {name}')
                target = destination.joinpath(*safe.parts)
                if target in targets:
                    raise ValueError(f'Duplicate output pathname rejected: {name}')
                targets.add(target)
                total += entry.file_size
                expected_bytes += entry.file_size
                if total > MAX_BYTES or len(entries) >= MAX_FILES:
                    raise ValueError('Archive size/file-count limit exceeded')
                entries.append((entry, target))
            for entry, target in entries:
                if entry.is_dir():
                    target.mkdir(parents=True, exist_ok=True)
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with source.open(entry) as src, target.open('xb') as dst:
                        shutil.copyfileobj(src, dst)
    else:
        names = run_tar('-tf', archive).stdout.decode('utf-8', errors='strict').splitlines()
        verbose = run_tar('-tvf', archive).stdout.decode('utf-8', errors='strict').splitlines()
        if len(names) > MAX_FILES:
            raise ValueError('Archive file-count limit exceeded')
        if not names:
            raise ValueError('Empty or unsupported archive')
        if len(names) != len(verbose):
            raise ValueError('Archive listing count mismatch')
        for name, line in zip(names, verbose):
            register(name, line.startswith('d'))
            if not line.startswith(('-', 'd')) or ' link to ' in line or ' -> ' in line:
                raise ValueError(f'Link/special archive entry rejected: {line}')
            if line.startswith('-'):
                expected_bytes += int(line.split(None, 5)[4])
                if expected_bytes > MAX_BYTES:
                    raise ValueError('Archive unpacked size limit exceeded')
        run_tar('--no-same-owner', '--no-same-permissions', '-xf', archive, '-C', destination)
    files, size = inspect_tree(destination)
    if len(files) != expected_files or size != expected_bytes:
        raise ValueError(f'Extraction verification mismatch: expected {expected_files} files/{expected_bytes} bytes, found {len(files)} files/{size} bytes')
    return {'fileCount': len(files), 'bytes': size, 'expectedFileCount': expected_files, 'expectedBytes': expected_bytes, 'entryCountVerified': True, 'caseInsensitiveCollisions': [], 'legacyFilenameDecisions': encoding}


def classify(files, root):
    relative = [str(p.relative_to(root)) for p in files]
    train = [p for p in relative if Path(p).name.lower() in {'train.dat', 'train.xml'}]
    route = [p for p in relative if Path(p).suffix.lower() in {'.rw', '.csv'} and 'object' not in [x.lower() for x in Path(p).parts] and (('route' in p.lower()) or Path(p).suffix.lower() == '.rw')]
    readmes = [p for p in relative if re.search(r'read.?me|agreement|licen[cs]e|copyright|說明|說明', p, re.I)]
    if root.name in {'KTL-lightning', 'ktl_night'}:
        kind = 'Addons'
    elif train and route:
        kind = 'Mixed-or-Other'
    elif train:
        kind = 'Trains'
    elif route:
        kind = 'Routes'
    else:
        kind = 'Mixed-or-Other'
    return kind, {'trainEntrypoints': train, 'routeEntrypoints': route, 'readmeLicenseFiles': readmes}


def main():
    source = Path(sys.argv[1]).expanduser().resolve()
    output = Path(sys.argv[2]).expanduser().resolve()
    if output.exists() and any(output.iterdir()):
        raise SystemExit('Output must be absent or empty; refusing to overwrite a library')
    output.mkdir(parents=True, exist_ok=True)
    work = output / '_work'
    work.mkdir()
    catalog = {'formatVersion': 1, 'sourceDirectory': str(source), 'policy': 'Never execute inputs. Preserve package boundaries; recursively expand recognized nested archives alongside originals. ZIP legacy filenames prefer strict CP950, recorded per pathname.', 'packages': []}
    inputs = sorted(p for p in source.iterdir() if p.is_file() and p.suffix.lower() in ARCHIVE_SUFFIXES)
    for archive in inputs:
        package_id = archive.stem
        package = {'sourceName': archive.name, 'sourceBytes': archive.stat().st_size, 'sourceSha256': digest(archive), 'nestedArchives': [], 'errors': []}
        root = work / package_id
        print(f'Extracting {archive.name}', flush=True)
        try:
            package['extraction'] = extract(archive, root)
            queue = [(p, 0) for p in root.rglob('*') if p.is_file() and p.suffix.lower() in ARCHIVE_SUFFIXES]
            seen = {}
            while queue:
                nested, depth = queue.pop(0)
                if depth > 5:
                    raise ValueError('Nested archive depth limit exceeded')
                sha = digest(nested)
                record = {'path': str(nested.relative_to(root)), 'sha256': sha}
                package['nestedArchives'].append(record)
                if sha in seen:
                    record['duplicateOf'] = seen[sha]
                else:
                    seen[sha] = str(nested.relative_to(root))
                target = nested.with_name(nested.name + '.expanded')
                try:
                    record['extraction'] = extract(nested, target)
                    record['status'] = 'extracted'
                    queue.extend((p, depth + 1) for p in target.rglob('*') if p.is_file() and p.suffix.lower() in ARCHIVE_SUFFIXES)
                except (ValueError, subprocess.CalledProcessError, UnicodeError, zipfile.BadZipFile, OSError) as exc:
                    record['status'] = 'not-extracted'
                    record['error'] = str(exc)
                    if isinstance(exc, subprocess.CalledProcessError):
                        record['stderr'] = exc.stderr.decode('utf-8', errors='backslashreplace')
                    if target.exists():
                        shutil.rmtree(target)
            files, size = inspect_tree(root)
            kind, detected = classify(files, root)
            target = output / kind / package_id
            target.parent.mkdir(exist_ok=True)
            root.rename(target)
            package.update({'status': 'extracted', 'category': kind, 'directory': str(target.relative_to(output)), 'outputFileCount': len(files), 'outputBytes': size, **detected})
        except Exception as exc:
            package['status'] = 'failed'
            package['errors'].append(str(exc))
        if digest(archive) != package['sourceSha256']:
            raise RuntimeError(f'Original input changed: {archive}')
        package['sourceHashVerifiedAfter'] = True
        catalog['packages'].append(package)
        (output / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2))
        print(f"{package['status']}: {package.get('directory', package['errors'])}", flush=True)
    shutil.rmtree(work)
    hashes = {}
    for path in output.rglob('*'):
        if path.is_file() and path.name != 'catalog.json':
            hashes.setdefault(digest(path), []).append(str(path.relative_to(output)))
    catalog['duplicateFileHashes'] = [{'sha256': sha, 'paths': paths} for sha, paths in hashes.items() if len(paths) > 1]
    catalog['totals'] = {'packages': len(inputs), 'extracted': sum(p['status'] == 'extracted' for p in catalog['packages']), 'outputFiles': sum(p.get('outputFileCount', 0) for p in catalog['packages']), 'outputBytes': sum(p.get('outputBytes', 0) for p in catalog['packages']), 'duplicateHashGroups': len(catalog['duplicateFileHashes'])}
    (output / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2))
    lines = ['# Organized BVE reference library', '',
             'Original downloaded archives remain unchanged in the source directory. Each package retains its original internal layout. Nested archives remain present and their extracted contents use a sibling `.expanded` directory. Nothing downloaded has been executed.', '',
             'Route overlays in Addons need a compatible base route; they are not standalone routes. Do not merge packages or rename files before dependency auditing.', '',
             '| Package | Category | Files | Internal entrypoints / roots |',
             '| --- | --- | ---: | --- |']
    for package in catalog['packages']:
        entries = package.get('routeEntrypoints', []) + package.get('trainEntrypoints', [])
        shown = '<br>'.join('`' + entry + '`' for entry in entries) or 'See catalog.json'
        directory = package.get('directory')
        location = f"[{directory}](<{directory}/>)" if directory else 'FAILED'
        lines.append(f"| {package['sourceName']} | {location} | {package.get('outputFileCount', 0)} | {shown} |")
    lines += ['', 'See `catalog.json` for SHA-256 source hashes, nested archive outcomes, original/extracted entry and byte counts, legacy filename decoding, readmes/licenses, and duplicate file hashes.', '',
              'Only archive formats recognized by ZIP or bsdtar were expanded. Non-archive helper EXEs are retained untouched. Copyright and redistribution permissions remain governed by package readmes/licenses; extraction does not establish redistribution permission.']
    (output / 'README.md').write_text('\n'.join(lines) + '\n')
    print(json.dumps(catalog['totals']), flush=True)


if __name__ == '__main__':
    main()
