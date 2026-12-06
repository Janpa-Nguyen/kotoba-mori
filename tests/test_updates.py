"""Isolated standard-library update and release tests; no real user data/network."""
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


launcher = load('launch')
packager = load('package_release')


def archive(extra=None, value='test'):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w') as package:
        for name in launcher.REQUIRED:
            package.writestr('dist/' + name, value)
        for name, content in (extra or {}).items():
            package.writestr(name, content)
    return buffer.getvalue()


class UpdateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.state = Path(self.temp.name) / 'state'
        self.bundled = Path(self.temp.name) / 'bundled'
        self.state.mkdir()
        self.bundled.mkdir()

    def install(self, blob):
        return launcher.install_archive(self.state, blob, hashlib.sha256(blob).hexdigest())

    def fake(self, blob, **overrides):
        tag = 'build-2-1'
        base = launcher.RELEASES + tag + '/'
        release = {'tag_name': tag, 'assets': [{'name': name, 'browser_download_url': base + name} for name in ('update.json', 'application.zip')]}
        manifest = {'schema': 1, 'tag': tag, 'sha256': hashlib.sha256(blob).hexdigest(), 'launcher_protocol': 1}
        manifest.update(overrides)
        def fetch(url, limit):
            return {launcher.API: json.dumps(release).encode(), base + 'update.json': json.dumps(manifest).encode(), base + 'application.zip': blob}[url]
        return fetch

    def test_install_and_offline_fallback_preserve_previous_files(self):
        first = self.install(archive(value='old'))
        backup = self.state / 'my-learning-backup.json'
        backup.write_text('private backup')
        new = launcher.update(self.state, self.bundled, self.fake(archive(value='new')))
        self.assertNotEqual(first, new)
        self.assertEqual((first / 'app.js').read_text(), 'old')
        self.assertEqual((new / 'app.js').read_text(), 'new')
        self.assertEqual(backup.read_text(), 'private backup')
        def offline(*args):
            raise OSError('offline')
        self.assertEqual(launcher.update(self.state, self.bundled, offline), new)

    def test_checksum_failure_keeps_pointer(self):
        old = self.install(archive(value='old'))
        marker = (self.state / 'current.json').read_bytes()
        self.assertEqual(launcher.update(self.state, self.bundled, self.fake(archive(), sha256='0' * 64)), old)
        self.assertEqual((self.state / 'current.json').read_bytes(), marker)

    def test_first_launch_network_error_uses_bundle(self):
        self.assertEqual(launcher.update(self.state, self.bundled, lambda *a: b'invalid JSON'), self.bundled)

    def test_unsafe_archives_never_change_current(self):
        self.install(archive(value='safe'))
        before = (self.state / 'current.json').read_bytes()
        for name in ('../escape.js', 'dist/../escape.js', '/dist/escape.js', 'dist/a\\b.js', 'dist/evil.py', 'scripts/launch.py', 'dist/APP.js'):
            with self.subTest(name=name), self.assertRaises(ValueError):
                self.install(archive({name: 'bad'}))
            self.assertEqual((self.state / 'current.json').read_bytes(), before)
        self.assertFalse((self.state.parent / 'escape.js').exists())

    def test_incomplete_zip_rejected(self):
        data = io.BytesIO()
        with zipfile.ZipFile(data, 'w') as package:
            package.writestr('dist/index.html', 'incomplete')
        with self.assertRaises(ValueError):
            self.install(data.getvalue())
        self.assertIsNone(launcher.installed_path(self.state))

    def test_protocol_mismatch_keeps_local(self):
        old = self.install(archive(value='old'))
        self.assertEqual(launcher.update(self.state, self.bundled, self.fake(archive(), launcher_protocol=2)), old)

    def test_already_current_does_not_redownload(self):
        blob = archive()
        current = self.install(blob)
        fetch = self.fake(blob)
        calls = []
        def track(url, limit):
            calls.append(url)
            return fetch(url, limit)
        self.assertEqual(launcher.update(self.state, self.bundled, track), current)
        self.assertEqual(len(calls), 2)

    def test_marker_cannot_escape_version_folder(self):
        (self.state / 'current.json').write_text('{"sha256":"../../private"}')
        self.assertIsNone(launcher.installed_path(self.state))

    def test_atomic_pointer_failure_keeps_old_version(self):
        old = self.install(archive(value='old'))
        before = (self.state / 'current.json').read_bytes()
        with patch.object(launcher.os, 'replace', side_effect=OSError('disk full')):
            self.assertEqual(launcher.update(self.state, self.bundled, self.fake(archive(value='new'))), old)
        self.assertEqual((self.state / 'current.json').read_bytes(), before)

    def test_release_builder_hashes_and_portable_bundle(self):
        output = Path(self.temp.name) / 'release'
        manifest = packager.build(output, 'test-build', 'build-0-1')
        self.assertEqual(hashlib.sha256((output / 'application.zip').read_bytes()).hexdigest(), manifest['sha256'])
        sw = (output / 'site' / 'sw.js').read_text('utf-8')
        self.assertIn("const VERSION='test-build';", sw)
        self.assertNotIn('const ASSET_HASHES=null;', sw)
        with zipfile.ZipFile(output / 'kotoba-mori-windows.zip') as portable:
            self.assertIn('scripts/launch.py', portable.namelist())
            self.assertIn('start.bat', portable.namelist())
            self.assertFalse(any('backup' in name for name in portable.namelist()))
        self.assertTrue((self.install((output / 'application.zip').read_bytes()) / 'index.html').is_file())
        with self.assertRaises(FileExistsError):
            packager.build(output, 'test-build', 'build-0-1')


if __name__ == '__main__':
    unittest.main()
