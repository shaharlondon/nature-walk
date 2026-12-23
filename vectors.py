"""The scans, once, into outlines: src/vectors.js. After this bw.html needs no picture at all.
Every stroke becomes closed curves: the points are the corners of a smooth (quadratic) curve, in quarters of a unit, each relative to the last."""
import json, sys
import cv2, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
SRC, K = 'tex-ink', 4; out = []


def body(b, kind):
    """The line sheet is the last layer of the print: it goes over the trees and over the short dashes of the depth behind them alike.
    They are different things, so a tree keeps only its trunk and the branches that reach it; the dashes are made by the page."""
    if kind not in ('thicket', 'pole', 'mound'): return b
    n, l, st, _ = cv2.connectedComponentsWithStats(b, connectivity=8)
    long_ = np.maximum(st[:, 2], st[:, 3]) >= (60 if kind != 'mound' else 48) * K; long_[0] = False
    b = long_[l].astype('uint8')
    if kind == 'mound': return b
    r = 7 * K if kind == 'thicket' else 2 * K
    n, l, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(b, np.ones((r, r), 'uint8')), connectivity=8)
    return b * (l == 1 + st[1:, 3].argmax()) if n > 1 else b


for scene, end in (('scene', ''), ('scene2', '2')):
    ps = json.load(open(f'{SRC}/{scene}.json'))['pieces']
    for i, k in enumerate('abc'):
        im = np.asarray(Image.open(f'{SRC}/{k}{end}.png').convert('RGB'))[..., 0]; H, W = im.shape; d, n = [], 0
        for p in (p for p in ps if p['ink'] == i and p['kind'] != 'water'):
            x, y, w, h = [int(round(v)) for v in np.array(p['uv']) * [W, H, W, H]]
            c = cv2.GaussianBlur(im[y:y + h, x:x + w].astype('f4') / 255, (0, 0), .9)
            b = (cv2.resize(c, (w * K, h * K), interpolation=cv2.INTER_CUBIC) > .5).astype('uint8'); b = body(b, p['kind'])
            for q in cv2.findContours(b, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)[0]:
                if cv2.contourArea(q) < 9 * K * K: continue
                q = cv2.approxPolyDP(q, 1.7, True)[:, 0].astype(float)
                # long straight runs keep their ends, so that the smooth curve does not cut the corner off
                r = []
                for a, e in zip(q, np.roll(q, -1, 0)):
                    r.append(a); l = np.hypot(*(e - a))
                    if l > 28: r += [a + (e - a) * 10 / l, e - (e - a) * 10 / l]
                q = np.round((np.array(r) + .5) / K * 4 + np.array([x, y]) * 4).astype(int)
                if len(q) < 3: continue
                v = np.vstack([q[:1], np.diff(q, axis=0)]).ravel(); n += len(q)
                d.append(''.join(('' if j == 0 or t < 0 else ' ') + str(t) for j, t in enumerate(v)))
        out.append(dict(w=W, h=H, d='z'.join(d))); print(k + end, W, H, len(d), 'outlines', n, 'points', len(out[-1]['d']) // 1000, 'kB')


def outlines(b, k, least):
    """b: a page k times larger than its units, 0/1"""
    d = []
    for q in cv2.findContours(b, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)[0]:
        if cv2.contourArea(q) < least * k * k: continue
        q = cv2.approxPolyDP(q, .8 * k, True)[:, 0].astype(float); r = []
        for a, e in zip(q, np.roll(q, -1, 0)):
            r.append(a); l = np.hypot(*(e - a))
            if l > 7 * k: r += [a + (e - a) * 2.5 * k / l, e - (e - a) * 2.5 * k / l]
        q = np.round((np.array(r) + .5) / k * 4).astype(int)
        if len(q) < 3: continue
        d.append(''.join(('' if j == 0 or t < 0 else ' ') + str(t) for j, t in enumerate(np.vstack([q[:1], np.diff(q, axis=0)]).ravel())))
    return d


# The water of the lake: her two long bands of strokes, whole, from the line sheet itself. They run off the page on the right;
# there every stroke is let out at a place of its own.
import os, unicodedata
nf = lambda s: unicodedata.normalize('NFC', s).strip(); D = os.path.expanduser('~/Desktop')
f = next(x for x in os.listdir(D) if nf(x) == 'דימויים טבע'); f = f'{D}/{f}/' + next(x for x in os.listdir(f'{D}/{f}') if nf(x) == 'אגם נורווגי.tif')
im = Image.open(f).convert('L').reduce(5); q = im.width / 1500; W, U = 4096, 4096 / 1360; k = 2; d = []; rng = np.random.default_rng(4)
for y0, y1, top in ((372, 566, 0), (594, 770, 600)):
    c = np.asarray(im.crop([int(v * q) for v in (100, y0, 1460, y1)]).resize((W * k, int((y1 - y0) * U * k)), Image.LANCZOS), 'f4') / 255
    b = (cv2.GaussianBlur(c, (0, 0), 2.1 * k) < .5).astype('uint8'); h = len(b)
    if top == 0: b[:, :int(150 * U * k)] = 0                                   # the small eye on its own comes back by itself
    e = cv2.distanceTransform(b, cv2.DIST_L2, 5); n = cv2.resize(rng.random((int(h / 26), 1)).astype('f4'), (1, h), interpolation=cv2.INTER_NEAREST)
    n = cv2.GaussianBlur(n, (1, 0) if 0 else (1, 31), 9); x = np.arange(W * k)[None]; end = W * k * (.99 - .3 * n)
    t = np.clip((x - end) / (W * k * .05) + 1, 0, 1); b = ((e > t * (cv2.dilate(e, np.ones((41, 41), 'uint8')) + 1)) & (b > 0)).astype('uint8')
    pad = np.zeros((top * k + h, W * k), 'uint8'); pad[top * k:] = b; d += outlines(pad, k, 10)
out.append(dict(w=W, h=1152, d='z'.join(d))); print('water', len(d), 'outlines', len(out[-1]['d']) // 1000, 'kB')


# Single brush strokes from her horse print: each one lies by itself, thin where the brush lands and heavy where it lifts.
# Laid straight, one to a cell (4 x 16 cells of 512 x 128); the page sends them along the water.
p = os.path.expanduser('~/Desktop')
for part in ('עיצוב גרפי', 'הדפס רשת סוס', 'WhatsApp Image 2025-12-03 at 01.44.15.tif'): p += '/' + next(x for x in os.listdir(p) if nf(x).replace('\u202f', ' ') == nf(part))
im = np.asarray(Image.open(p).convert('L').reduce(8), 'f4'); g = cv2.GaussianBlur(im, (0, 0), 3); g = g / np.maximum(cv2.GaussianBlur(cv2.dilate(g, np.ones((151, 151))), (0, 0), 60), 1)
b = (g < .62).astype('uint8'); n, l, st, ce = cv2.connectedComponentsWithStats(b, connectivity=8); got = []
for i in range(1, n):
    if st[i, 4] < 2500: continue
    x, y, w, h = st[i, :4]; m = (l[y:y + h, x:x + w] == i).astype('uint8'); P = np.argwhere(m)[:, ::-1].astype(float); c = P.mean(0); ev, V = np.linalg.eigh(np.cov((P - c).T)); ax = V[:, 1]
    t, o = (P - c) @ ax, (P - c) @ V[:, 0]; L = t.max() - t.min(); T = o.max() - o.min(); hull = cv2.contourArea(cv2.convexHull(P.astype('i4')))
    if not 160 < L < 900 or T > .3 * L or len(P) / hull < .72: continue
    heavy = (np.abs(t - t.min()) < L * .4).sum() < (np.abs(t - t.max()) < L * .4).sum()
    if not heavy: ax = -ax
    got.append((L, i, c + [x, y], ax))
print(len(got), 'single strokes'); got.sort(key=lambda r: -r[0]); got = [got[int(j)] for j in np.linspace(0, min(len(got), 220) - 1, 64)]
k = 2; pad = np.zeros((2048 * k, 2048 * k), 'uint8')
for j, (L, i, c, ax) in enumerate(got):
    z = 470 * k / L; R = np.array([ax, [-ax[1], ax[0]]]) * z; q = np.array([256 * k, 64 * k]) - R @ c
    m = cv2.warpAffine((l == i).astype('f4'), np.column_stack([R, q]), (512 * k, 128 * k), flags=cv2.INTER_LINEAR); m = (cv2.GaussianBlur(m, (0, 0), 3) > .5).astype('uint8'); m[:3] = m[-3:] = 0
    pad[(j // 4) * 128 * k:(j // 4 + 1) * 128 * k, (j % 4) * 512 * k:(j % 4 + 1) * 512 * k] = m
d = outlines(pad, k, 40); out.append(dict(w=2048, h=2048, d='z'.join(d))); print('strokes', len(d), 'outlines', len(out[-1]['d']) // 1000, 'kB'); Image.fromarray(255 - pad[::4, ::4] * 255).save('build/strokes.png')

# Water plants, built as in her railway print (ref/plants.webp): a thick stem that winds up in a soft zigzag, and close pairs of leaves that leave
# it thin, curve upwards and end blunt. In the print the plants hide each other, so none can be cut out whole; the leaves are her own brush
# strokes from above. One plant to a cell, 8 x 2 cells of 256 x 512, feet at the bottom.
leaves = []
for j in range(8, 52):
    c = pad[(j // 4) * 128 * k:(j // 4 + 1) * 128 * k, (j % 4) * 512 * k:(j % 4 + 1) * 512 * k]; q = max(cv2.findContours(c, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0].astype(float)
    x0, x1 = q[:, 0].min(), q[:, 0].max(); w = np.ptp(q[:, 1]) / (x1 - x0)
    if .07 < w < .17: leaves.append(np.column_stack([(q[:, 0] - x0) / (x1 - x0), (q[:, 1] - q[:, 1].mean()) / (x1 - x0)]))
pad = np.zeros((1024 * k, 2048 * k), 'uint8'); rng = np.random.default_rng(21)
for j in range(16):
    H = rng.uniform(320, 470) if j > 3 else rng.uniform(430, 470); n = int(H / 19); lean, sway, ph, turns = rng.uniform(-14, 14), rng.uniform(15, 23), rng.choice([0, np.pi]) + rng.uniform(-.5, .5), rng.uniform(1.15, 1.7); cell = np.zeros((512 * k, 256 * k), 'uint8')
    stem = lambda t: np.array([128 + lean * t ** 1.6 + sway * (np.sin(2 * np.pi * turns * t + ph) - np.sin(ph)) * min(1, .35 + t), 506 - H * .9 * t]); thick = lambda t: (3 + 7.5 * np.sin(np.pi * min(1, t * .8 + .12)) ** 1.2) * (1 - .75 * t ** 3)
    T = np.linspace(0, 1, 60); C = np.array([stem(t) for t in T]); D = np.gradient(C, axis=0); D /= np.hypot(*D.T)[:, None]; N = np.column_stack([-D[:, 1], D[:, 0]]); w = np.array([thick(t) * (1 + .16 * np.sin(t * 40 + ph)) for t in T])[:, None]
    cv2.fillPoly(cell, [np.int32(np.vstack([C + N * w, (C - N * w)[::-1]]) * k)], 1)
    for i in range(n + 1):
        for sd in (-1, 1) if i < n else (0,):
            t = min(1, .1 + .9 * (i + rng.uniform(-.25, .25) + (.5 if sd > 0 else 0)) / n)
            if t < .3 and rng.random() < .35: continue
            q = leaves[rng.integers(len(leaves))]; L = (34 + 34 * np.sin(np.pi * min(1, t * .62 + .1))) * rng.uniform(.8, 1.15) * H / 440 * (1 if i < n else .8); p = stem(t); h = np.arctan2(*(stem(min(1, t + .02)) - stem(t - .02))[[0, 1]] * [1, -1])
            open_, turn = np.radians(rng.uniform(44, 66) * (1 - .45 * t ** 4)), np.radians(rng.uniform(26, 52)); u = np.maximum(q[:, 0], 0)
            A = h + sd * (open_ - turn * u); M = h + sd * (open_ - turn * u / 2); x = p[0] + L * (u * np.sin(M) + 1.25 * q[:, 1] * np.cos(A)); y = p[1] + L * (-u * np.cos(M) + 1.25 * q[:, 1] * np.sin(A)); cv2.fillPoly(cell, [np.int32(np.column_stack([x, y]) * k)], 1)
    cell[:, :4 * k] = cell[:, -4 * k:] = 0; cell[:4 * k] = 0; pad[j // 8 * 512 * k:(j // 8 + 1) * 512 * k, j % 8 * 256 * k:(j % 8 + 1) * 256 * k] = cell
d = outlines(pad, k, 5); out.append(dict(w=2048, h=1024, d='z'.join(d))); print('plants', len(leaves), 'leaves', len(d), 'outlines', len(out[-1]['d']) // 1000, 'kB'); Image.fromarray(255 - pad[::2, ::2] * 255).save('build/plants.png')

# The night: her four planets and, for the falling stars, the trails of fire from her painting (ref/night.jpg), each one straightened
# along its own middle so that it can follow any path: the star at the left, the loose ends at the right. White there, ink here.
im = Image.open('ref/night.jpg').convert('L'); pad = np.zeros((1536 * k, 2048 * k), 'uint8')
for (x0, y0, x1, y1), z, (X, Y) in (((353, 249, 491, 401), 4, (1430, 8)), ((390, 86, 464, 161), 4.8, (1430, 640)), ((534, 71, 577, 117), 5.4, (1800, 640)), ((281, 413, 342, 476), 5.4, (1430, 1020))):
    c = np.asarray(im.crop((x0, y0, x1, y1)).resize((int((x1 - x0) * z * k), int((y1 - y0) * z * k)), Image.BICUBIC), 'f4'); b = (cv2.GaussianBlur(c, (0, 0), 2.4) > (118 if Y < 600 else 165)).astype('uint8')
    b[:3] = b[-3:] = 0; b[:, :3] = b[:, -3:] = 0; pad[Y * k:Y * k + len(b), X * k:X * k + b.shape[1]] = b
TRAILS = [([(655, 590), (600, 520), (600, 400), (670, 300), (790, 235), (930, 245), (1070, 330), (1190, 460), (1300, 610), (1370, 740)], 78),
    ([(745, 585), (640, 610), (540, 560), (475, 440), (485, 300), (545, 170), (630, 75), (705, 25)], 62),
    ([(840, 540), (930, 590), (990, 690), (1010, 830), (1000, 960), (960, 1070), (910, 1140)], 50),
    ([(960, 570), (1040, 640), (1100, 760), (1125, 900), (1120, 1010), (1105, 1110)], 48),
    ([(835, 700), (880, 800), (885, 910), (840, 1010), (740, 1090), (640, 1140), (540, 1150)], 56),
    ([(745, 720), (725, 850), (640, 930), (500, 950), (360, 900), (240, 810), (150, 700), (122, 600)], 66),
    ([(660, 880), (590, 980), (460, 1015), (310, 990), (170, 920), (70, 830), (30, 740), (32, 670)], 60),
    ([(730, 740), (650, 790), (540, 800), (420, 790), (300, 710), (210, 600), (170, 480), (158, 400)], 66)]
src = np.asarray(im.crop((14, 478, 506, 884)).resize((int(492 * 2.84 * k), int(406 * 2.84 * k)), Image.BICUBIC), 'f4'); src = cv2.GaussianBlur(src, (0, 0), 2.2); trails = np.zeros((1024 * k, 1024 * k), 'uint8')
for j, (path, half) in enumerate(TRAILS):       # eight strips of 1024 x 128, one under the other
    p = (np.array(path, float) - 8) * k; u = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; f = np.linspace(0, u[-1], 400); q = np.column_stack([np.interp(f, u, p[:, a]) for a in (0, 1)])
    for _ in range(40): q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
    N = np.gradient(q, axis=0); N /= np.hypot(*N.T)[:, None]; W = 984 * k; f = np.linspace(0, 399, W); q = np.column_stack([np.interp(f, range(400), q[:, a]) for a in (0, 1)]); N = np.column_stack([np.interp(f, range(400), N[:, a]) for a in (0, 1)])
    v = (np.arange(120 * k) - 60 * k)[:, None] / (60 * k); t = np.linspace(0, 1, W); wide = half * k * np.minimum(1, .3 + 2.4 * t) * (1 - .25 * t); tear = cv2.resize(np.random.default_rng(j).random((22, 26), 'f4'), (W, 120 * k), interpolation=cv2.INTER_CUBIC); tear = np.array([np.roll(tear[y], int(abs(y - 60 * k) * 2.2)) for y in range(120 * k)])      # torn, not ruled, where a neighbour was cut off
    st = cv2.remap(src, np.float32(q[:, 0] - N[:, 1] * v * half * k), np.float32(q[:, 1] + N[:, 0] * v * half * k), cv2.INTER_CUBIC, borderValue=0)
    b = ((cv2.GaussianBlur(st, (0, 0), 1.5) > 118) & (np.abs(v) * half * k < wide * (1.12 - .75 * np.clip(tear, 0, 1)))).astype('uint8'); n_, l, info, _ = cv2.connectedComponentsWithStats(b); big = 1 + info[1:, 4].argmax()
    for c in range(1, n_):                    # what belongs to a neighbour is cut by the edge of the strip; it goes
        if c != big and (info[c, 1] <= 3 or info[c, 1] + info[c, 3] >= 120 * k - 3 or info[c, 4] > .15 * info[big, 4]): b[l == c] = 0
    trails[(j * 128 + 4) * k:(j * 128 + 124) * k, 20 * k:20 * k + W] = b
pad[:1024 * k, :1024 * k] = trails
d = outlines(pad, k, 7); out.append(dict(w=2048, h=1536, d='z'.join(d))); print('night', len(d), 'outlines', len(out[-1]['d']) // 1000, 'kB'); Image.fromarray(255 - pad[::2, ::2] * 255).save('build/night.png')
open('src/vectors.js', 'w').write('export default ' + json.dumps(out) + ';\n')
