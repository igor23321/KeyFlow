#!/usr/bin/env python3
"""Restore release files from the existing public, checksum-pinned KeyFlow archives.

This never edits the repository archives or overrides readable source files.
Run from an extracted checkout; only missing dist files are copied.
"""
from pathlib import Path, PurePosixPath
from hashlib import sha256
import argparse
import shutil
import tarfile
import tempfile

ARCHIVES = [
    ('base', 'a0213e9a2bb7e3c869a0c9bbb423859e3ccc21fb143c47a29a9cf74508ce6827'),
    ('keyflow-voices-5.tar.gz', '6f899ee2ed9566a38c86727beefa1b44fb7b6290970f867dd12681e409382745'),
    ('keyflow-ui-8.tar.gz', '70d20a885b39814f2e5f2a9d7bf36cd5a7af1704d8a4eb8242ab2dd59787bab5'),
    ('keyflow-asr-v9-final.tar.gz', 'cb708dc21e252539f8932e8a648751d4440078ad3c7f442c62d61b34513ab33a'),
    ('keyflow-ui-10.tar.gz', '4995fff36a2886f9f7825b6874c6ea482966a9231bb09b56f03d8bd105276d5f'),
    ('keyflow-ui-11.tar.gz', '16c187760741ff6a8cc7034d466576c82525e9a6d5efac3ff0755c212f9e4571'),
    ('keyflow-ui-14.tar.gz', '493243e310a7e30bbe1e97207def8fddb222fbd04ee9448cc57031523a28f826'),
]

def digest(file):
    result = sha256()
    with file.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            result.update(chunk)
    return result.hexdigest()

def extract_checked(archive, expected, target):
    if digest(archive) != expected:
        raise ValueError(f'Checksum mismatch: {archive.name}')
    with tarfile.open(archive, 'r:gz') as tar:
        for member in tar.getmembers():
            name = PurePosixPath(member.name)
            if name.is_absolute() or '..' in name.parts or not (member.isdir() or member.isfile()):
                raise ValueError(f'Unsafe archive member: {member.name}')
            if not name.parts or name.parts[0] != 'dist' or not member.isfile():
                continue
            out = target.joinpath(*name.parts)
            out.parent.mkdir(parents=True, exist_ok=True)
            with tar.extractfile(member) as src, out.open('wb') as dst:
                shutil.copyfileobj(src, dst)

def restore(archives, project):
    with tempfile.TemporaryDirectory(prefix='keyflow-release-') as scratch:
        tmp = Path(scratch)
        base = tmp / 'keyflow.tar.gz'
        with base.open('wb') as out:
            for i in range(7):
                with (archives / f'keyflow-part-{i:02}').open('rb') as part:
                    shutil.copyfileobj(part, out)
        for name, expected in ARCHIVES:
            extract_checked(base if name == 'base' else archives / name, expected, tmp)
        if not (tmp / 'dist' / 'app.js').is_file():
            raise ValueError('Expected production entry point absent in the reconstructed archives.')
        restored = 0
        for file in sorted((tmp / 'dist').rglob('*')):
            if not file.is_file():
                continue
            target = project / file.relative_to(tmp)
            if not target.exists():
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(file, target)
                restored += 1
    return restored

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive-dir', type=Path, required=True, help='Directory containing the seven base shards and six release overlays')
    args = parser.parse_args()
    project = Path(__file__).resolve().parents[1]
    print(f'Restored {restore(args.archive_dir.resolve(), project)} missing dist files.')
