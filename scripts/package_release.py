"""Produce Pages, app-only update ZIP, portable Windows ZIP and update manifest."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def build(output, version, tag):
    if not re.fullmatch(r'[a-zA-Z0-9._-]+', version) or not re.fullmatch(r'build-[0-9]+-[0-9]+', tag):
        raise ValueError('Unsafe build identifiers')
    # Create-only outputs prevent accidental destruction of an existing build.
    output.mkdir(parents=True, exist_ok=False)
    site = output / 'site'
    shutil.copytree(ROOT / 'dist', site)
    sw = (site / 'sw.js').read_text('utf-8')
    names = re.search(r'const FILES=(\[.*?\]);', sw).group(1)
    names = json.loads(names.replace("'", '"'))
    hashes = {name: hashlib.sha256((site / name).read_bytes()).hexdigest() for name in names}
    sw = re.sub(r"const VERSION='[^']*';", f"const VERSION='{version}';", sw, count=1)
    sw = sw.replace('const ASSET_HASHES=null;', 'const ASSET_HASHES=' + json.dumps(hashes, separators=(',', ':')) + ';')
    (site / 'sw.js').write_text(sw, encoding='utf-8', newline='\n')
    (site / 'version.json').write_text(json.dumps({'version': version, 'tag': tag}), encoding='utf-8')
    with zipfile.ZipFile(output / 'application.zip', 'w', zipfile.ZIP_DEFLATED) as package:
        for path in sorted(site.iterdir()):
            if path.is_file() and path.name != 'version.json':
                package.write(path, 'dist/' + path.name)
    digest = hashlib.sha256((output / 'application.zip').read_bytes()).hexdigest()
    manifest = {'schema': 1, 'launcher_protocol': 1, 'tag': tag, 'version': version, 'sha256': digest}
    (output / 'update.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    with zipfile.ZipFile(output / 'kotoba-mori-windows.zip', 'w', zipfile.ZIP_DEFLATED) as package:
        for path in sorted(site.iterdir()):
            if path.is_file() and path.name != 'version.json':
                package.write(path, 'dist/' + path.name)
        for name in ('start.bat', 'scripts/launch.py', 'README.md', 'docs/UPDATES.md'):
            package.write(ROOT / name, name)
    print(json.dumps(manifest))
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--version', required=True)
    parser.add_argument('--tag', required=True)
    options = parser.parse_args()
    build(options.output, options.version, options.tag)
