#!/bin/sh
# ./build.sh      -> forest.html   three colours           (tex/)
# ./build.sh ink  -> ink.html      black, white and grey   (tex-ink/)
# ./build.sh bw   -> bw.html       black and transparent   (tex-ink/)
# each is one file that opens with a double click
set -e
cd "$(dirname "$0")"
PY=${PY:-python3}
if [ "$1" = ink ]; then TEX=tex-ink; B=build/ink; PAGE=ink.html; INK=true; BW=false; elif [ "$1" = bw ]; then TEX=tex-ink; B=build/bw; PAGE=bw.html; INK=true; BW=true; else TEX=tex; B=build/colour; PAGE=forest.html; INK=false; BW=false; fi
export TEX B PAGE
[ -d node_modules/three ] || npm install
mkdir -p "$B"
if [ "$BW" = true ]; then VEC=./src/vectors.js; LOAD=empty; for n in a b c a2 b2 c2 ground; do : > "$B/$n.webp"; done; else VEC=./src/no-vectors.js; LOAD=dataurl      # bw.html holds outlines only, no pictures
"$PY" - <<'PYEOF'
import os
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
for n in ('a', 'b', 'c', 'a2', 'b2', 'c2'):
    Image.open(f'{os.environ["TEX"]}/{n}.png').convert('RGB').save(f'{os.environ["B"]}/{n}.webp', lossless=True, quality=60, method=4)
g = f'{os.environ["TEX"]}/ground.png'                 # only the ink version has a painted ground
(Image.open(g) if os.path.exists(g) else Image.new('L', (8, 8))).convert('RGB').save(f'{os.environ["B"]}/ground.webp', lossless=True, quality=60, method=4)
PYEOF
fi
npx esbuild src/main.js --bundle --minify --format=esm --target=es2022 --loader:.webp=$LOAD --define:INK_VERSION=$INK --define:BW_VERSION=$BW --alias:tex=./$TEX --alias:inks=./$B --alias:vectors=$VEC --outfile="$B/main.js"
"$PY" - <<'PYEOF'
import os
js = open(f'{os.environ["B"]}/main.js', encoding='utf-8').read().replace('</script', '<\\/script')
page = open('src/page.html', encoding='utf-8').read()
share = '''<meta name="description" content="An endless walk through ink drawings by Shahar London">
<meta property="og:type" content="website">
<meta property="og:title" content="Nature Walk – Shahar London">
<meta property="og:description" content="An endless walk through ink drawings: a forest, a lake, a slope in the rain, and the night">
<meta property="og:url" content="https://shaharlondon.github.io/nature-walk/">
<meta property="og:image" content="https://shaharlondon.github.io/nature-walk/docs/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A forest in black ink, with long shadows on the ground">
<meta name="twitter:card" content="summary_large_image">'''
page = page.replace('<!--SHARE-->', share if os.environ['PAGE'] == 'bw.html' else '').replace('/*JS*/', js)
open(os.environ['PAGE'], 'w', encoding='utf-8').write(page)
if os.environ['PAGE'] == 'bw.html':                 # the page that opens on the web
    open('index.html', 'w', encoding='utf-8').write(page)
PYEOF
ls -lh "$PAGE"
