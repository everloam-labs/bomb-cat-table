"""Create one review-only HTML file: no server, external assets, or deployment.

Integrates the exact ordered styles/scripts of dist, except the deterministic
asset resolver substitutions below. Never edit the game files.
"""
from pathlib import Path
from base64 import b64encode
from hashlib import sha256
import json, mimetypes, re, sys
dist = (Path(__file__).resolve().parents[1] / 'dist')
dest = Path(sys.argv[1]).resolve()
html = (dist / 'index.html').read_text()
assert dest.suffix == '.html' and not dest.is_relative_to(dist), dest

def resolved(path):
  target = (dist / path.removeprefix('./')).resolve()
  assert target.is_relative_to(dist) and target.is_file(), path
  return target

def data(path):
  asset = resolved(path)
  mime = {'.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'}.get(asset.suffix)
  assert mime, path
  if asset.suffix == '.svg':
    source = asset.read_text()
    assert not re.search(r'(<script|<foreignObject|<image\b|<!DOCTYPE|\bon\w+\s*=|href\s*=\s*["\x27](?!#))', source, re.I), path
  return 'data:' + mime + ';base64,' + b64encode(asset.read_bytes()).decode()

html, count = re.subn(r'<link rel="manifest" href="[^"]+">', '<!-- PWA manifest omitted in downloadable review -->', html)
assert count == 1
html = re.sub(r'(src|href)="((?:\./)?(?:art|pwa)/[\w./-]+)"', lambda m:f'{m[1]}="{data(m[2])}"', html)
def css_inline(m):
  css = resolved(m[1]).read_text()
  assert '</style' not in css.lower() and '@import' not in css.lower()
  css = re.sub(r'url\(\s*(["\x27]?)([.\w/-]+)\1\s*\)',lambda x: 'url("'+data(x[2])+'")',css)
  return f'<style data-original="{m[1]}">\n{css}\n</style>'
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css_inline, html)
asset_map = {p.stem:data(p.relative_to(dist).as_posix()) for p in sorted((dist/'art').glob('*.svg'))}
script_paths = re.findall(r'<script defer src="([^"]+)"></script>',html)
assert script_paths and script_paths[-1] == 'table.js'
html = re.sub(r'<script defer src="([^"]+)"></script>', '', html)
scripts = ['<script>const reviewAssetUrl = Object.freeze('+json.dumps(asset_map, separators=(',',':'))+'); const reviewArtUrl = id => reviewAssetUrl[id] || ""; </script>']
for p in script_paths:
  source = resolved(p).read_text()
  if p == 'table.js':
    for old,new in (
      ("'art/'+art+'.svg'", 'reviewArtUrl(art)'),
      ("'art/'+id+'.svg'", 'reviewArtUrl(id)'),
      ("'art/back.svg'", 'reviewArtUrl("back")'),
    ):
      assert old in source, old
      source = source.replace(old,new)
  assert '</script' not in source.lower(), p
  scripts.append(f'<script data-original="{p}">\n{source}\n</script>')
assert html.count('</body>') == 1
html = html.replace('</body>','\n  '.join(scripts)+'\n</body>')
assert not re.search(r'<script[^>]+src=|<link rel="stylesheet"|(?:src|href)="(?:\./)?(?:art|pwa)/',html)
dest.parent.mkdir(parents=True,exist_ok=True)
dest.write_text(html)
print(json.dumps({'html':dest.name,'bytes':dest.stat().st_size,'sha256':sha256(dest.read_bytes()).hexdigest(),'styles':len(re.findall(r'<style data-original=',html)),'scripts':script_paths,'embedded_art':len(asset_map)},ensure_ascii=False))
