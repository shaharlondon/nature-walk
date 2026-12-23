#!/bin/sh
# tex/ + src/ -> forest.html (one file, opens with a double click)
set -e
cd "$(dirname "$0")"
PY=${PY:-python3}
[ -d node_modules/three ] || npm install
mkdir -p build
"$PY" - <<'PYEOF'
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
for n in ('a', 'b', 'c', 'a2', 'b2', 'c2'):
    Image.open(f'tex/{n}.png').convert('RGB').save(f'build/{n}.webp', lossless=True, quality=60, method=4)
PYEOF
npx esbuild src/main.js --bundle --minify --format=esm --target=es2022 --loader:.webp=dataurl --outfile=build/main.js
"$PY" - <<'PYEOF'
js = open('build/main.js', encoding='utf-8').read().replace('</script', '<\\/script')
page = open('src/page.html', encoding='utf-8').read().replace('/*JS*/', js)
open('forest.html', 'w', encoding='utf-8').write(page)
PYEOF
ls -lh forest.html
