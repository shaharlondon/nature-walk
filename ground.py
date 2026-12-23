"""The ground of the ink version: a sheet of broad dry strokes that repeats without a seam. Out: tex-ink/ground.png"""
import os
import numpy as np
from PIL import Image
from brush import strokes

N, rng = 2048, np.random.default_rng(5); o = np.zeros((N * 2, N * 2), 'f4'); items = []
for y in np.arange(0, N, 40):
    for x in np.arange(0, N, 300):
        if rng.random() < .3: continue                       # paper left open between the strokes
        s = (x + rng.uniform(-150, 150), y + rng.uniform(-22, 22), rng.normal(0, .05) + (np.pi if rng.random() < .4 else 0), rng.uniform(320, 760), rng.uniform(30, 74), rng.uniform(-.02, .02))
        items += [(s[0] + a, s[1] + b, *s[2:]) for a in (N // 2, N * 3 // 2, -N // 2) for b in (N // 2, N * 3 // 2, -N // 2)]
o = strokes(o.shape, items, rng, .75)[N // 2:N * 3 // 2, N // 2:N * 3 // 2]
print('ground covered', round(float(o.mean()), 2))
Image.fromarray((o * 255).astype('uint8')).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tex-ink/ground.png'))
