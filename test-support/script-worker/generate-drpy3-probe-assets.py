"""Create temporary Metro probe assets from an explicitly supplied drpy3 directory."""
import json
import sys
from pathlib import Path

if len(sys.argv) != 3:
    raise SystemExit('usage: python3 generate-drpy3-probe-assets.py DRPY3_DIR OUTPUT.ts')
root, output = map(Path, sys.argv[1:])
files = {
    'globals': 'drpy3-globals-capture.js',
    'core': 'drpy-core-lite.min.js',
    'peer': 'drpy3-peer.js',
    'engine': 'drpy3.esm.min.js',
}
distribution = {name: (root / file).read_text(encoding='utf-8') for name, file in files.items()}
parser = root / 'htmlParser.bundle.mjs'
if parser.is_file():
    distribution['parser'] = parser.read_text(encoding='utf-8')
source = (root / 'source.mjs').read_text(encoding='utf-8')
output.write_text(
    'export const distribution = ' + json.dumps(distribution, ensure_ascii=True) + ';\n'
    + 'export const exampleSource = ' + json.dumps(source, ensure_ascii=True) + ';\n',
    encoding='utf-8',
)
