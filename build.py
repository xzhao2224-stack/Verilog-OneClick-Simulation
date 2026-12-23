"""Build an offline VSIX using the files in this repository."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.sax.saxutils import quoteattr
import re

root = Path(__file__).resolve().parent
meta = json.loads((root / 'package.json').read_text(encoding='utf8'))
version = meta['version']
if not re.fullmatch(r'\d+\.\d+\.\d+', version):
    raise ValueError('Expected x.y.z')
template = root / 'packaging'
manifest = (template / 'extension.vsixmanifest').read_text(encoding='utf8')
for key, value in [('Version', version), ('Publisher', meta['publisher']), ('Id', meta['name'])]:
    manifest = re.sub(r'(<Identity\b[^>]*? ' + key + r'=)"[^"]*"', lambda m: m[1] + quoteattr(value), manifest)
target = root / ('Verilog-Wave-Button-' + version + '.vsix')
with ZipFile(target, 'w', compression=ZIP_DEFLATED) as archive:
    archive.writestr('extension.vsixmanifest', manifest)
    archive.write(template / '[Content_Types].xml', '[Content_Types].xml')
    for name in ('generate.js', 'guide.js', 'main.js', 'package.json'):
        archive.write(root / name, 'extension/' + name)
print(target)
