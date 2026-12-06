"""Standard-library launcher. Only static application assets update automatically."""
import argparse
import functools
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import socket
import tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
import webbrowser
import zipfile

REPO = 'Janpa-Nguyen/kotoba-mori'
API = f'https://api.github.com/repos/{REPO}/releases/latest'
RELEASES = f'https://github.com/{REPO}/releases/download/'
ADDRESS = ('127.0.0.1', 8765)
URL = 'http://127.0.0.1:8765/'
MAX_DOWNLOAD = 32 * 1024 * 1024
REQUIRED = {'index.html', 'app.js', 'style.css', 'updates.js'}


def download(url, limit=MAX_DOWNLOAD):
    request = Request(url, headers={'User-Agent': 'Kotoba-Mori-Updater/1', 'Accept': 'application/vnd.github+json' if url == API else 'application/octet-stream'})
    with urlopen(request, timeout=12) as response:
        # GitHub release assets redirect to GitHub's HTTPS asset CDN.
        if not response.url.startswith('https://'):
            raise ValueError('Insecure download redirect')
        content = response.read(limit + 1)
    if len(content) > limit:
        raise ValueError('Download exceeds size limit')
    return content


def installed_path(state):
    try:
        digest = json.loads((state / 'current.json').read_text('utf-8'))['sha256']
        if not re.fullmatch(r'[a-f0-9]{64}', digest):
            return None
        folder = state / 'versions' / digest / 'dist'
        if all((folder / name).is_file() for name in REQUIRED):
            return folder
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return None


def install_archive(state, archive, expected):
    if not re.fullmatch(r'[a-f0-9]{64}', expected) or hashlib.sha256(archive).hexdigest() != expected:
        raise ValueError('Application checksum mismatch')
    versions = state / 'versions'
    versions.mkdir(parents=True, exist_ok=True)
    destination = versions / expected
    # Build in a separate directory; never replace the running version or user files.
    with tempfile.TemporaryDirectory(prefix='staging-', dir=versions) as stage_name:
        stage = Path(stage_name)
        with zipfile.ZipFile(io.BytesIO(archive)) as package:
            infos = package.infolist()
            if len(infos) > 100 or sum(info.file_size for info in infos) > 128 * 1024 * 1024:
                raise ValueError('Expanded release exceeds size limit')
            names = set()
            for info in infos:
                path = PurePosixPath(info.filename)
                if (info.is_dir() or len(path.parts) != 2 or path.parts[0] != 'dist'
                        or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]*', path.name)
                        or path.suffix not in {'.html', '.js', '.css', '.png', '.svg', '.txt', '.webmanifest'}
                        or (info.external_attr >> 16) & 0o170000 == 0o120000
                        or path.name.lower() in names):
                    raise ValueError('Unsafe or duplicate archive entry')
                names.add(path.name.lower())
                target = stage / 'dist' / path.name
                target.parent.mkdir(exist_ok=True)
                target.write_bytes(package.read(info))
        if not REQUIRED.issubset(names):
            raise ValueError('Incomplete application release')
        if not destination.exists():
            stage.rename(destination)
            # TemporaryDirectory safely tolerates its directory already being moved.
        elif not all((destination / 'dist' / name).is_file() for name in REQUIRED):
            raise ValueError('Existing version is incomplete; keep current version')
    marker = state / 'current.json'
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=state, suffix='.json', delete=False) as handle:
        json.dump({'sha256': expected}, handle)
        temporary_marker = Path(handle.name)
    os.replace(temporary_marker, marker)
    return destination / 'dist'


def update(state, bundled, fetch=download):
    fallback = installed_path(state) or bundled
    try:
        release = json.loads(fetch(API, 1024 * 1024))
        tag = release['tag_name']
        if release.get('draft') or release.get('prerelease') or not re.fullmatch(r'build-[0-9]+-[0-9]+', tag):
            raise ValueError('Unsupported release')
        base = RELEASES + tag + '/'
        assets = {asset['name']: asset['browser_download_url'] for asset in release['assets']}
        for name in ('update.json', 'application.zip'):
            if assets.get(name) != base + name:
                raise ValueError('Unexpected release asset URL')
        manifest = json.loads(fetch(assets['update.json'], 65536))
        digest = manifest['sha256']
        if manifest['schema'] != 1 or manifest['tag'] != tag or not re.fullmatch(r'[a-f0-9]{64}', digest):
            raise ValueError('Invalid update manifest')
        if manifest.get('launcher_protocol') != 1:
            raise ValueError('Download a newer portable launcher from GitHub Releases')
        if fallback == state / 'versions' / digest / 'dist':
            return fallback
        result = install_archive(state, fetch(assets['application.zip'], MAX_DOWNLOAD), digest)
        print('Application updated:', tag)
        return result
    except (OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile) as error:
        print('Update unavailable; keeping local version:', error)
        return fallback


class AppHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Host') != f'{ADDRESS[0]}:{ADDRESS[1]}':
            self.send_error(403)
            return
        # Only serve flat public application assets, never source or local state.
        name = self.path.split('?', 1)[0]
        if name == '/':
            self.path = '/index.html'
        elif not re.fullmatch(r'/[A-Za-z0-9][A-Za-z0-9_.-]*', name):
            self.send_error(404)
            return
        if name == '/sw.js':
            self.send_error(404, 'Local launcher manages application updates')
            return
        super().do_GET()

    def do_HEAD(self):
        self.send_error(405)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)


class AppServer(ThreadingHTTPServer):
    # Reserve the Windows port exclusively; a second instance must not update it.
    allow_reuse_address = False

    def server_bind(self):
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main():
    parser = argparse.ArgumentParser(description='Kotoba Mori local automatic updater')
    parser.add_argument('--offline', action='store_true', help='Skip the network update check')
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    bundled = Path(__file__).resolve().parents[1] / 'dist'
    state = Path(os.environ.get('LOCALAPPDATA', str(Path.home() / '.local' / 'share'))) / 'KotobaMori'
    state.mkdir(parents=True, exist_ok=True)
    # Bind BEFORE checking updates. Another running instance keeps its pinned files.
    try:
        server = AppServer(ADDRESS, AppHandler)
    except OSError:
        print('Port 8765 is in use. Close the previous launcher first. No update applied.')
        return 1
    with server:
        folder = (installed_path(state) or bundled) if args.offline else update(state, bundled)
        if not all((folder / name).is_file() for name in REQUIRED):
            print('No complete local application. Download kotoba-mori-windows.zip again.')
            return 1
        server.RequestHandlerClass = functools.partial(AppHandler, directory=str(folder))
        print(URL, '\nKeep this window open. Finish study and close app tabs before restarting for updates. Ctrl+C stops the server.')
        if not args.no_browser:
            webbrowser.open(URL)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
