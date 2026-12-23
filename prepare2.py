"""The two further scenes, cut the same way as prepare.py: the Norwegian lake and the mushroom slope.
Canvas: 1440 x 1130 units (the drawings, registered), 1000 units = height 1 in the page.
In both, drawing 1 (fine lines) prints blue, 2 green, 3 yellow.
Out: tex/{a,b,c}2.png atlases per ink, tex/scene2.json"""
import json, os, sys, unicodedata
import cv2, numpy as np
from PIL import Image
from edges import BRUSH, frame, taper
from brush import mass

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = f'{HERE}/tex' + ('-ink' if BRUSH else ''); os.makedirs(OUT, exist_ok=True)
D = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Desktop')
SRC = dict(lake=('דימויים טבע', 'אגם נורווגי.tif'), mush=('לוח שנה 2027', 'פטריות.tif'))
# drawn rectangle on a 1600 px wide copy: x0, y0, x1 (y0 = 0: the sheets register by the paper)
BOX = dict(lake=[(53, 0, 1552), (72, 0, 1535), (69, 0, 1518)], mush=[(23, 28, 1576), (29, 23, 1587), (16, 34, 1569)])
K = 7 / 3; W, H = 3360, round(1130 * K)
F, EYE = .5 / np.tan(np.radians(25)), 1.6
VIEW = dict(lake=dict(yc=372, slope=0., top=385), mush=dict(yc=380, slope=-.59, top=400))
rng = np.random.default_rng(11); k3 = np.ones((3, 3), 'uint8')
nf = lambda s: unicodedata.normalize('NFC', s).strip()
YY, XX = np.mgrid[0:H, 0:W].astype('f4'); XX /= K; YY /= K        # canvas units


def load(s, i):
    d = next(x for x in os.listdir(D) if nf(x) == nf(SRC[s][0]))
    want = nf(('', '2', '3')[i] + SRC[s][1]); f = next(x for x in os.listdir(os.path.join(D, d)) if nf(x) == want)
    im = Image.open(os.path.join(D, d, f)).convert('L').reduce(4)
    q = im.width / 1600; x0, y0, x1 = BOX[s][i]; k = 1400 / (x1 - x0)
    left, top = x0 - 20 / k, y0 - (20 / k if s == 'mush' else 0)
    M = np.float32([[k * K / q, 0, -left * k * K], [0, k * K / q, -top * k * K]])
    x = cv2.GaussianBlur(np.asarray(im, 'f4') / 255, (0, 0), 1.2)
    x = cv2.warpAffine(x, M, (W, H), flags=cv2.INTER_AREA, borderValue=1.)
    m = np.clip((.6 - x) / .3, 0, 1); m[(XX < 12) | (XX > 1432)] = 0
    n, l, st, _ = cv2.connectedComponentsWithStats((m > .3).astype('uint8'), connectivity=8)
    m[(st[:, 4] < 14)[l]] = 0
    return m


def comps(m):
    n, l, st, ce = cv2.connectedComponentsWithStats((m > .3).astype('uint8'), connectivity=8)
    l = np.where(l == 0, cv2.dilate(l.astype('f4'), k3).astype('i4'), l); return l, st, ce / K


def noise(s, ax=1):
    n = cv2.resize(rng.standard_normal((int(H / s / K) + 2, int(W / s / ax / K) + 2)).astype('f4'), (W, H), interpolation=cv2.INTER_CUBIC); return n


def cell(m, cx, cy, rx, ry, amp=22, s=26, ax=1):
    if BRUSH: return m * mass(m.shape, cx * K, cy * K, rx * K, ry * K, rng, angle=.35, length=520, width=52, spread=.07, dry=.7)
    d = (1 - np.sqrt(((XX - cx) / rx) ** 2 + ((YY - cy) / ry) ** 2)) * min(rx, ry)
    return m * np.clip((d + amp * (noise(s, ax) * .6 + noise(s / 4, ax) * .5)) / 1.5 + .5, 0, 1)


def whole(m, cx, cy, rx, ry):                 # keep whole strokes: by the centre of each one
    l, st, ce = comps(m); q = np.clip((ce * K).astype(int), 0, [W - 1, H - 1]); wob = noise(45)[q[:, 1], q[:, 0]] * .28 + noise(14)[q[:, 1], q[:, 0]] * .12
    s = np.hypot((ce[:, 0] - cx) / rx, (ce[:, 1] - cy) / ry) + wob < .92; s[0] = False; return m * s[l]


def oval(m, cx, cy, rx, ry):                  # thins out all round, however dense the drawing is
    d = (1 - np.hypot((XX - cx) / rx, (YY - cy) / ry)) * min(rx, ry) * K
    return taper(m, np.maximum(d, 0), 30, 260, rng, 70)


def ends(m):                                  # a row of grass has no first and last blade in line
    xs = np.where((m > .3).any(0))[0]
    if len(xs) < 200: return m
    x = XX * K; return taper(m, np.maximum(np.minimum(x - xs[0], xs[-1] - x), 0), 30, min(420, len(xs) * .42), rng, 28)


line = lambda p: np.interp(np.arange(W) / K, *np.array(p, float).T)[None, :]
pieces = []


def add(scene, ink, kind, m, depth=None, base=None, scale=.85):
    ys, xs = np.where(m > .3)
    if len(ys) < 150: return
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    base = float(np.percentile(ys, 99.5)) / K if base is None else base
    lo = ys > np.percentile(ys, 97); bx = float(xs[lo].mean()) / K if kind in ('pine', 'grass') else (x0 + x1) / 2 / K
    v = VIEW[scene]
    if depth is None:
        depth = F * EYE / max(v['slope'] * (bx - 720) / 1000 + (base - v['yc']) / 1000, .02)
    pieces.append(dict(scene=scene, ink=ink, kind=kind, x=x0, y=y0, img=m[y0:y1, x0:x1].copy(), d=min(depth, 70), base=base, bx=bx, s=scale))


# ------------------------------------------------------------------ lake
A, B, C = (load('lake', i) for i in range(3))
B[YY < 270] = 0; C[YY < 225] = 0
A = frame(A, 60, 700, rng); B = frame(B, 40, 330, rng, inset=30); C = frame(C, 40, 330, rng, inset=30)
sky = A * (YY < 330) * (YY > 44)              # without the line that closes the picture at the top
for cy in (75, 125, 190):
    for cx in np.arange(130, 1400, 190): add('lake', 2, 'sky', whole(sky, cx + rng.uniform(-40, 40), cy, 170, 48), 68, 372, .6)
hills = C * (YY < 455)
for cx, rx, ry in [(190, 260, 190), (330, 210, 150), (640, 260, 165), (850, 330, 215), (1080, 270, 180), (1240, 220, 165)]:
    dome = (1 - np.hypot((XX - cx) / rx, np.minimum(0, YY - 425) / ry)) * 200 * K      # both ends run down to the ground
    h = taper(hills, np.maximum(dome, 0), 60, 330, rng, 200)
    for ink in (0, 2): add('lake', ink, 'hills', h, 62, 415, .6 if ink == 0 else .42)
water = A * (YY >= 330)
add('lake', 2, 'water', water * (YY < 575), 5, scale=.7); add('lake', 2, 'water', water * (YY >= 575), 5, scale=.7)
l, st, ce = comps(B); used = np.zeros(len(ce), bool); used[0] = True
for y0, y1, w in [(270, 402, 480), (402, 508, 360), (508, 575, 360), (575, 622, 300), (622, 690, 300)]:
    for x in np.arange(0, 1440, w):
        if x > 1000 and y0 >= 508: continue              # a dense field there, not a row
        s = ~used & (ce[:, 1] >= y0) & (ce[:, 1] < y1) & (ce[:, 0] >= x) & (ce[:, 0] < x + w); used |= s
        m = ends(B * s[l])
        if y0 == 270: add('lake', 1, 'grass', m, 34, 402)
        else: add('lake', 1, 'grass', m)
near = ~used
fieldB = B * near[l]
for cx, cy, rx, ry in [(180, 860, 170, 140), (420, 860, 170, 140), (680, 820, 180, 130), (980, 850, 190, 140), (1230, 850, 180, 140), (1000, 960, 260, 50)]:
    add('lake', 1, 'field', oval(fieldB, cx, cy, rx * 1.15, ry * 1.15), 3)
lowC = C * (YY >= 455)
for cx, cy, rx, ry in [(120, 880, 130, 130), (330, 880, 150, 110), (560, 900, 150, 110), (1130, 910, 200, 90)]:
    add('lake', 0, 'scrub', whole(lowC, cx, cy, rx, ry), 3)

# ------------------------------------------------------------------ mushrooms
A, B, C = (load('mush', i) for i in range(3))
A = frame(A, 60, 560, rng, inset=30); B = frame(B, 60, 420, rng, inset=30, bottom=False); C = frame(C, 60, 420, rng, inset=30)
E = line([(0, 440), (540, 450), (600, 462), (700, 508), (830, 588), (930, 690), (1060, 785), (1180, 868), (1300, 905), (1440, 965)])
# drawing 2: branches of the root, and the tall trunks
seeds = dict(root=[[(330, 120), (450, 230), (410, 320), (330, 320)], [(500, 300), (500, 400), (700, 500)], [(480, 245), (640, 205), (780, 175)], [(500, 180), (700, 110), (900, 40)],
                   [(680, 245), (880, 200), (1060, 115)], [(480, 510), (600, 430), (780, 370), (930, 260)], [(668, 40), (668, 230), (555, 380)], [(1120, 90), (1255, 30)]],
             p1=[[(963, 70), (948, 280), (940, 640), (1020, 760)]], p2=[[(1097, 35), (1085, 500), (1090, 780), (1220, 895)]],
             p3=[[(1292, 45), (1268, 400), (1255, 840), (1280, 880)]], p4=[[(1325, 480), (1315, 850), (1410, 935)]])
l, st, ce = comps(B); E1 = E[0][np.clip((ce[:, 0] * K).astype(int), 0, W - 1)]
up = ce[:, 1] < E1 + 8; big = st[:, 4] > 25000; up |= big; up[0] = False
low = B * ~up[l]; ink = (B > .3) & up[l]
lab = np.zeros((H, W), 'i4')
for i, (n, ls) in enumerate(seeds.items(), 1):
    sk = np.zeros((H, W), 'uint8')
    for q in ls: cv2.polylines(sk, [(np.array(q) * K).astype('i4')], False, 1, 9)
    lab[(sk > 0) & ink & (lab == 0)] = i
for _ in range(1500):
    g = cv2.dilate(lab.astype('f4'), k3).astype('i4'); new = (lab == 0) & ink & (g > 0)
    if not new.any(): break
    lab[new] = g[new]
_, near_ = cv2.distanceTransformWithLabels((lab == 0).astype('uint8'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ids = np.zeros(near_.max() + 1, 'i4'); ids[near_[lab > 0]] = lab[lab > 0]
rest = comps(((lab == 0) & ink).astype('f4')); rl = rest[0]; cen = (rest[2] * K).astype(int)
to = ids[near_[np.clip(cen[:, 1], 0, H - 1), np.clip(cen[:, 0], 0, W - 1)]]; to[0] = 0
lab = np.where(lab > 0, lab, to[rl]); lab = np.where(lab > 0, lab, cv2.dilate(lab.astype('f4'), k3).astype('i4'))
bark = (lab == 1) & (XX < 330) & (YY < 460) & ~((XX > 300) & (YY > 280))
add('mush', 1, 'mound', B * bark, 4.9, 440)
add('mush', 1, 'branch', B * ((lab == 1) & ~bark), 5.4, 460)
# the fifth pine is only a row of dashes
for i, b in ((2, 760), (3, 880), (4, 880)): add('mush', 1, 'pine', taper(B * (lab == i), np.maximum(b + 14 - YY, 0) * K, 20, 90, rng, 12), None, b)
for cx, cy in [(95, 640), (420, 640), (640, 620), (240, 810), (540, 835), (735, 838), (120, 920), (900, 910)]:
    add('mush', 1, 'blot', whole(low, cx, cy, 90, 45), 3)
# drawing 3: the slope itself, the great stump, thin trunks and leaves
cut = np.minimum(545 - XX, 462 - YY) * K; stump = taper(C * (YY < 462) * (XX < 545), np.maximum(cut, 0), 20, 130, rng, 60)
add('mush', 0, 'mound', stump, 5., 440)
l, st, ce = comps(C); bigC = (st[:, 4] > 200000)[l]
soil = C * np.where(bigC, YY > np.minimum(E, 9999) - 14, YY > E) * ~((XX < 545) & (YY < 438))
leafC = C * (XX >= 480) * (YY <= E) * (soil < .3) * ~((XX < 545) & (YY < 440))
centers = np.array([620, 780, 925, 1040, 1235, 1375]); l, st, ce = comps(leafC)
near_c = np.abs(ce[:, 0][:, None] - centers).argmin(1)
for j, cx in enumerate(centers):
    s = near_c == j; s[0] = False; add('mush', 0, 'pole', taper(leafC * s[l], np.maximum(E + 4 - YY, 0) * K, 20, 110, rng, 12), [11, 11.5, 9.2, 8.9, 9.8, 10.5][j], float(E[0][int(min(cx, 1430) * K)]))
for cx, cy, rx, ry in [(350, 700, 330, 130), (700, 760, 330, 120), (1000, 860, 280, 80), (300, 860, 260, 90)]:
    add('mush', 0, 'slope', cell(soil, cx, cy, rx, ry, 30, 26, 6), 3, scale=.6)
# drawing 1: rain of short lines, trunks, twigs
upA = A * (YY <= E + 6); lowA = A * (YY > E + 6)
add('mush', 2, 'mound', taper(upA * (XX < 560), np.maximum(560 - XX, 0) * K, 40, 260, rng, 90), 4.95, 440)
forest = upA * (XX >= 540)
for cx, d in ((620, 11.5), (760, 13), (930, 10.2), (1060, 9.6), (1235, 10), (1370, 12)):
    y = float(E[0][int(cx * K)])
    d2 = 1 - np.abs(XX - cx) / 135
    m = taper(forest, np.maximum(np.minimum(d2 * 150, (y + 40 - YY) * 1.), 0) * K, 90, 330, rng, 45)
    add('mush', 2, 'thicket', m, d, y)
for cx, cy in [(320, 660), (180, 780), (620, 640), (410, 860), (580, 960), (1000, 960), (860, 900), (1200, 950)]:
    add('mush', 2, 'litter', whole(lowA, cx, cy, 130, 70), 3)

# ------------------------------------------------------------------ atlases
PAD, out, AW = 20, [], 4096
for k in range(3):
    ps = sorted([p for p in pieces if p['ink'] == k], key=lambda p: -p['img'].shape[0] * p['s']); x = y = rh = 0
    for p in ps:
        h, w = p['img'].shape; w, h = max(8, int(w * p['s'])), max(8, int(h * p['s']))
        p['im2'] = cv2.resize(p['img'], (w, h), interpolation=cv2.INTER_AREA); w += 2 * PAD; h += 2 * PAD
        if x + w > AW: x, y, rh = 0, y + rh, 0
        p['r'] = (x, y, w, h); x += w; rh = max(rh, h)
    AH = (y + rh + 255) // 256 * 256; at = np.zeros((AH, AW, 3), 'uint8')
    for p in ps:
        x, y, w, h = p['r']; c = np.pad(p['im2'], PAD); b = (c > .5).astype('uint8')
        sd = cv2.distanceTransform(b, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - b, cv2.DIST_L2, 5)
        at[y:y + h, x:x + w, 0] = np.round(np.clip(c, 0, 1) * 255); at[y:y + h, x:x + w, 1] = np.clip(128 + sd * 8, 0, 255)
        q, yc = PAD / p['s'], VIEW[p['scene']]['yc']; u = 1 / K / 1000
        out.append(dict(view=1 if p['scene'] == 'lake' else 2, ink=k, kind=p['kind'], d=round(float(p['d']), 3),
            uv=[x / AW, y / AH, w / AW, h / AH],
            f=[round(float(v), 5) for v in ((p['x'] - q) * u - .72, yc / 1000 - (p['y'] - q) * u, w / p['s'] * u, h / p['s'] * u)],
            base=round((yc - p['base']) / 1000, 5), bx=round(float(p['bx']) / 1000 - .72, 5)))
    Image.fromarray(at).save(f'{OUT}/{"abc"[k]}2.png'); print('ink', k, AW, AH, [p['kind'] for p in ps])
json.dump(dict(pieces=out), open(f'{OUT}/scene2.json', 'w'))
