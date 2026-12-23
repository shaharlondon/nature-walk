"""Cut the three ink drawings (three printing screens of one scene) into pieces with a depth.

In : the three 1-bit TIFFs (first argument: their folder)
Out: tex/{a,b,c}.png  one atlas per screen (R = ink coverage, G = signed distance to the ink edge)
     tex/ground.png   the ground of the print, one screen per channel, projected by the page
     tex/scene.json   pieces: atlas rectangle, frame in the print, depth
"""
import json, os, sys, unicodedata
import cv2, numpy as np
from PIL import Image
from edges import BRUSH, frame, taper
from brush import mass

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = f'{HERE}/tex' + ('-ink' if BRUSH else ''); os.makedirs(OUT, exist_ok=True)
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Desktop/דימויים טבע')
FILES = dict(a='יער ראשון.tif', b='2 יער ראשון.tif', c='3 יער ראשון.tif')
# the drawn rectangle in each scan, on a 1600 px wide copy: this is what registers the screens
BOX = dict(a=(85, 80, 1512, 1035), b=(72, 60, 1515, 1060), c=(70, 70, 1512, 1065))
W, H = 4040, 2800
F, EYE, SLOPE = 0.5 / np.tan(np.radians(25)), 1.6, 0.168   # home camera: 50 deg, eye height, hillside
rng = np.random.default_rng(7)


def load(k):
    want = unicodedata.normalize('NFC', FILES[k])
    name = next(f for f in os.listdir(SRC) if unicodedata.normalize('NFC', f).strip() == want)
    im = Image.open(os.path.join(SRC, name)).convert('L').reduce(4)
    s = im.width / 1600
    im = im.crop([int(v * s) for v in BOX[k]]).resize((W, H), Image.LANCZOS)
    x = cv2.GaussianBlur(np.asarray(im, np.float32) / 255, (0, 0), .7)
    m = np.clip((.72 - x) / .5, 0, 1) if BRUSH and k != 'b' else np.clip((.55 - x) / .25, 0, 1)      # the ink version keeps the greys of the dry brush
    n, lab, st, _ = cv2.connectedComponentsWithStats((m > .3).astype('uint8'), connectivity=8)
    m[(st[:, 4] < 6)[lab]] = 0       # scanner dust
    return m


def conv(k, pts):                    # 1600 px coordinates -> print coordinates
    x0, y0, x1, y1 = BOX[k]
    return [((x - x0) / (x1 - x0) * W, (y - y0) / (y1 - y0) * H) for x, y in pts]


def line(pts):                       # polyline y(x) for every column
    p = np.array(pts); return np.interp(np.arange(W), p[:, 0], p[:, 1])


def noise(s, ax=1):
    h, w = int(H / s) + 2, int(W / s / ax) + 2
    n = cv2.resize(rng.standard_normal((h, w)).astype('f4'), (W, H), interpolation=cv2.INTER_CUBIC)
    return n


def ground_depth(x, y):
    X, Y = x / H - W / H / 2, .5 - y / H
    return float(EYE * F / max(SLOPE * X - Y, .105))


YY, XX = np.mgrid[0:H, 0:W].astype('f4')
pieces = []


def add(ink, kind, name, m, depth, base=None, **kw):
    ys, xs = np.where(m > .3)
    if len(ys) < 200: return
    if kind == 'shade':                                # no cell edges: thins out all round
        q = [np.percentile(v, (1, 99)) for v in (xs, ys)]; (cx, rx), (cy, ry) = [((a + b) / 2, (b - a) / 2 * 1.1) for a, b in q]
        m = taper(m, np.maximum((1 - np.hypot((XX - cx) / rx, (YY - cy) / ry)) * ry * 1.6, 0), 40, 200, rng, 90); ys, xs = np.where(m > .3)
    if kind in ('leaf', 'crown', 'rest', 'bark'):      # hanging pieces stay in front of the hillside behind them
        k = slice(None, None, 97); Y = .5 - ys[k] / H; X = xs[k] / H - W / H / 2
        g = np.maximum(SLOPE * X - Y, .02)
        depth = min(depth, .93 * EYE * F / float(np.percentile(g, 99.7)))
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    pieces.append(dict(ink=ink, kind=kind, name=name, x=int(x0), y=int(y0), w=int(x1 - x0), h=int(y1 - y0),
                       depth=round(depth, 3), base=int(base if base is not None else y1), img=m[y0:y1, x0:x1].copy(), **kw))


# ---------------------------------------------------------------- screen b: the line drawing (trees)
B0 = load('b'); B = frame(B0, 60, 620, rng, bottom=False)      # tree tops thin out at different heights
TREES = {   # centre lines read off the drawing; base = where the trunk meets the ground
 't1': (2760, [[(90,60),(85,1400),(70,2700)], [(170,40),(255,170),(240,330),(190,420)]]),
 't3': (1850, [[(292,420),(285,700),(250,1200),(215,1400),(215,1650),(190,1800)]]),
 't4': (2400, [[(335,900),(335,1260),(330,1510),(300,1680),(280,1820),(260,2100),(290,2330)]]),
 't5': (2560, [[(530,840),(530,1400),(525,1680),(450,2100),(420,2520)], [(330,84),(364,308),(490,590),(530,840)],
               [(670,84),(600,420),(560,840)], [(390,730),(400,910),(434,1120),(483,1316)]]),
 't6': (1830, [[(650,910),(658,1260),(616,1650),(546,1800)]]),
 't7': (1890, [[(750,530),(735,980),(735,1400),(721,1870)]]),
 't8': (1960, [[(917,140),(931,308),(980,448),(966,560),(900,700),(924,980),(938,1400),(980,1680),(1015,1890)],
               [(1106,56),(1092,420),(1120,700),(1099,1260),(1078,1582),(1040,1690)]]),
 't10': (1890, [[(1204,168),(1210,560),(1246,840),(1288,1120),(1316,1330)],
                [(1456,900),(1414,1120),(1358,1330),(1302,1610),(1281,1830)], [(1386,1650),(1320,1830)]]),
 't11': (1980, [[(1582,84),(1603,560),(1624,980),(1582,1470),(1589,1960)]]),
 't12': (1960, [[(1967,84),(1932,560),(1890,840),(1834,1120),(1778,1400),(1700,1700),(1660,1940)],
                [(1996,518),(2220,224),(2612,70)], [(1980,700),(2122,518),(2458,350),(2738,56)],
                [(1834,84),(1834,420),(1890,670)]]),
 't13': (1900, [[(1885,1300),(1883,1870)]]),
 't14': (1800, [[(2031,490),(2059,840),(2073,1120),(2059,1400),(2066,1610),(2038,1750)]]),
 't15': (1790, [[(2220,560),(2199,980),(2192,1400),(2157,1750)]]),
 't16': (1740, [[(2290,672),(2304,980),(2311,1400),(2311,1720)]]),
 't18': (1740, [[(2451,220),(2458,700),(2430,1120),(2416,1400),(2409,1700)], [(2402,182),(2388,560),(2370,680)]]),
 't19': (1770, [[(2682,84),(2612,560),(2570,840),(2542,1120),(2542,1400),(2528,1740)], [(2654,560),(2598,910)]]),
 't20': (1730, [[(2738,140),(2731,500),(2724,980),(2727,1400),(2745,1690)], [(2836,224),(2738,378)]]),
 't21': (1730, [[(2822,504),(2808,980),(2780,1260),(2773,1700)]]),
 't22': (1760, [[(2941,168),(2941,560),(2913,980),(2864,1260),(2836,1720)]]),
 't23': (1740, [[(3137,518),(3165,616),(3060,826),(3046,952),(3116,1190),(3130,1400),(3102,1652),(3040,1722)]]),
 't24': (1850, [[(3368,378),(3354,910),(3340,1260),(3354,1540),(3382,1830)]]),
 't25': (1790, [[(3382,1050),(3396,1260),(3452,1442),(3522,1680),(3560,1770)]]),
 't26': (1790, [[(3634,462),(3634,840),(3606,1260),(3578,1484),(3620,1770)]]),
 't27': (1800, [[(3914,520),(3942,784),(3956,882),(3858,1120),(3844,1400),(3914,1680),(3920,1780)]]),
 'limb': (None, [[(3004,49),(3130,84),(3270,238),(3452,364),(3620,406),(3998,490),(4030,560)],
                 [(3400,120),(3700,140),(3980,120)], [(3700,300),(3950,260)]]),
}
gB = line([(0,1790),(900,1800),(1500,1760),(2050,1760),(2700,1690),(2950,1690),(3050,1640),(3300,1560),(3560,1490),(3660,1590),(4040,1610)])
ink = B > .3
edt = cv2.distanceTransform(ink.astype('uint8'), cv2.DIST_L2, 5)
above = YY < gB[None, :]
seeds = np.zeros((H, W), 'i4'); below = np.zeros((H, W), 'i4'); best = np.full((H, W), 1e9, 'f4')
for i, (n, (base, ls)) in enumerate(TREES.items(), 1):
    sk = np.zeros((H, W), 'uint8')
    for l in ls: cv2.polylines(sk, [np.array(l, 'i4')], False, 1, 9)
    s = (sk > 0) & ink
    seeds[s & above] = i
    if base is None: continue
    hw = np.median(edt[s & above & (edt > 5)]) * 1.35 if (s & above).any() else 25
    hw = np.full(H, hw)
    if n == 't1': hw = np.interp(np.arange(H), [0, 1700, 2750], [90, 130, 230])
    d = cv2.distanceTransform((1 - sk).astype('uint8'), cv2.DIST_L2, 5)
    ok = ink & ~above & (d < hw[:, None]) & (YY < base) & (d < best)
    below[ok] = i; best[ok] = d[ok]
# grow the seeds along the ink, thick parts first
lab, live = seeds.copy(), ink & above
k3 = np.ones((3, 3), 'uint8')
for it in range(1500):
    g = cv2.dilate(lab.astype('f4'), k3).astype('i4')
    new = (lab == 0) & live & (g > 0)
    if not new.any(): break
    lab[new] = g[new]
# loose strokes join the nearest tree
_, near = cv2.distanceTransformWithLabels((lab == 0).astype('uint8'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ids = np.zeros(near.max() + 1, 'i4'); ids[near[lab > 0]] = lab[lab > 0]
n, cc = cv2.connectedComponents((live & (lab == 0)).astype('uint8'), connectivity=8)
for c in range(1, n):
    q = cc == c if n < 50 else None
    break
flat = cc.ravel(); order = np.argsort(flat, kind='stable'); cnt = np.bincount(flat, minlength=n); pos = np.cumsum(cnt)
idsf = ids[near.ravel()]; labf = lab.ravel()
for c in range(1, n):
    px = order[pos[c - 1]:pos[c]]; labf[px] = np.bincount(idsf[px]).argmax()
lab = labf.reshape(H, W); lab[~above] = below[~above]
soft = cv2.dilate(lab.astype('f4'), k3).astype('i4')       # keep the antialiased rim
full = np.where(lab > 0, lab, np.where(ink, 0, soft))
for i, (n_, (base, ls)) in enumerate(TREES.items(), 1):
    m = B * (full == i)
    if base is None: add('b', 'limb', n_, m, 4.6); continue
    bx = ls[0][-1][0]
    m = taper(m, np.maximum(base + 10 - YY, 0), 15, 110, rng, 30, np.True_)           # the foot runs out into the ground
    add('b', 'tree', n_, m, ground_depth(bx, base), base, bx=bx)
gndB = frame(B0 * (full == 0) * (YY >= gB[None, :] - 2), 60, 420, rng)


def comps(m):
    n, l, st, ce = cv2.connectedComponentsWithStats((m > .3).astype('uint8'), connectivity=8)
    l = np.where(l == 0, cv2.dilate(l.astype('f4'), k3).astype('i4'), l)
    return n, l, st, ce


# grass tufts and shadows of the same screen, for the forest beyond the print
n, l, st, ce = comps(gndB)
small = st[:, 4] < 5000
for j, (cx, cy, rx, ry) in enumerate([(3770,2480,230,170),(3420,2290,200,130),(3700,2260,260,110),(3800,1640,170,130),(3300,1900,330,170)]):
    s = small & (((ce[:, 0] - cx) / rx) ** 2 + ((ce[:, 1] - cy) / ry) ** 2 < 1); s[0] = False
    add('b', 'tuft', f'g{j}', gndB * s[l], 3)


def ragged(m, d, amp, s1, s2, ax=1):          # cut with a torn edge instead of a straight one
    return m * np.clip((d + amp * (noise(s1, ax) * .6 + noise(s2, ax) * .5)) / 2 + .5, 0, 1)


def painted(m, cx, cy, rx, ry, **k):          # the ink version: the same cut, made of brush strokes
    return m * mass(m.shape, cx, cy, rx, ry, rng, **k)


def ell(cx, cy, rx, ry): return (1 - np.sqrt(((XX - cx) / rx) ** 2 + ((YY - cy) / ry) ** 2)) * min(rx, ry)


for j, (cx, cy, rx, ry) in enumerate([(1500,2130,620,190),(900,2430,520,190),(3000,2200,360,230),(3480,2150,420,170),(3050,2560,560,190),(2350,2060,420,230)]):
    add('b', 'shade', f's{j}', painted(gndB, cx, cy, rx, ry, angle=-.1, length=360, width=46, spread=.09) if BRUSH else ragged(gndB, ell(cx, cy, rx, ry), 45, 60, 14, 5), 3)

# ---------------------------------------------------------------- screen a: brush marks (canopy, bark, ground)
A = frame(load('a'), 60, 420, rng)
gA = line(conv('a', [(85,640),(200,640),(300,740),(480,775),(620,760),(800,697),(1000,672),(1250,627),(1400,600),(1512,590)]))
cA = line(conv('a', [(85,350),(480,340),(750,300),(850,300),(1180,330),(1512,400)]))
n, l, st, ce = comps(A)
big = st[:, 4] > 60000
cxi = np.clip(ce[:, 0].astype(int), 0, W - 1)
zone = np.where(ce[:, 1] > gA[cxi], 2, np.where(ce[:, 1] < cA[cxi], 0, 1))
Z = zone[l]
pix = np.where(YY > gA[None, :], 2, np.where(YY < cA[None, :], 0, 1))
Z = np.where(big[l], pix, Z)
gndA = A * (Z == 2)
cols = [x for x, _ in conv('a', [(v, 0) for v in (125,232,305,432,500,590,680,775,885,1000,1080,1195,1285,1385,1470)])]
cx_px = np.where(big[l], XX, ce[:, 0][l])
own = np.abs(cx_px[..., None] - np.array(cols, 'f4')).argmin(-1) if W * H < 2e7 else None
for j, x in enumerate(cols):
    gy = float(gA[int(min(max(x, 0), W - 1))])
    trunk = A * (Z == 1) * (own == j)
    if BRUSH: ys = np.where(trunk.max(1) > .3)[0]; trunk = painted(trunk, x, (ys[0] + ys[-1]) / 2, 175, (ys[-1] - ys[0]) * .56, angle=-1.15, length=190, width=42, spread=.2)
    add('a', 'bark', f'k{j}', trunk, ground_depth(x, gy) * .97, gy, bx=x)
can = A * (Z == 0)
for r, (cy, dep) in enumerate([(120, 5.2), (420, 7.5), (660, 9.5)]):
    for j in range(6):
        cx = (j + .5 + .25 * (r % 2)) * W / 6
        add('a', 'leaf', f'l{r}{j}', painted(can, cx, cy, 520, 280, angle=0, length=230, width=52, bend=-.13, spread=.22) if BRUSH else ragged(can, ell(cx, cy, 500, 260) + 40, 60, 70, 22, 2), dep + rng.uniform(-.8, .8))
for j, (cx, cy, rx, ry) in enumerate([(1500,2300,900,260),(2600,2050,800,260),(3180,2330,640,300),(900,2560,800,200),(2400,2600,900,190),(640,1960,480,220)]):
    add('a', 'soil', f'e{j}', painted(gndA, cx, cy, rx, ry, angle=-.15, length=620, width=64, spread=.06, dry=.7) if BRUSH else ragged(gndA, ell(cx, cy, rx, ry), 60, 60, 12, 7), 3)

# ---------------------------------------------------------------- screen c: stippled foliage and bushes
C = frame(load('c'), 60, 420, rng)
n, l, st, ce = comps(C)
eC = line(conv('c', [(70,870),(240,760),(330,760),(400,735),(450,665),(600,625),(750,660),(930,665),(1000,610),(1200,585),(1290,560),(1350,535),(1512,490)]))
cxi = np.clip(ce[:, 0].astype(int), 0, W - 1)
low = ce[:, 1] > eC[cxi]
gone = np.zeros(n, bool)
for j, (x0, y0, x1, y1) in enumerate([(235,765,355,840),(385,710,805,875),(925,705,1085,850),(1150,555,1500,768),(70,890,485,1075),(560,842,950,1060),(980,920,1237,1050),(1165,760,1455,1045)]):
    (a0, b0), (a1, b1) = conv('c', [(x0, y0), (x1, y1)])
    s = low & ~gone & (ce[:, 0] > a0) & (ce[:, 0] < a1) & (ce[:, 1] > b0) & (ce[:, 1] < b1); s[0] = False; gone |= s
    if j == 7: pass
    m = C * s[l]; ys, xs = np.where(m > .3)
    base = np.percentile(ys, 98)
    add('c', 'bush', f'b{j}', m, ground_depth(xs.mean(), base), base, bx=float(xs.mean()))
rest = low & ~gone; rest[0] = False
gndC = C * rest[l]
low[0] = False
fol = C * ~low[l]
for r in range(4):
    for j in range(7):
        cx, cy = (j + .5 + .5 * (r % 2) - .15) * W / 6.6, [130, 560, 1000, 1480][r]
        dep = [11, 13.5, 16, 18][r] + rng.uniform(-2.2, 2.2)
        add('c', 'crown', f'c{r}{j}', painted(fol, cx, cy, 480, 430, angle=-1., length=190, width=50, bend=.06, spread=.4) if BRUSH else ragged(fol, ell(cx, cy, 470, 420) + 60, 80, 90, 20), dep)

# ---------------------------------------------------------------- atlases
PAD, out = 20, []
for k in 'abc':
    ps = sorted([p for p in pieces if p['ink'] == k], key=lambda p: -p['h'])
    AW, x, y, rowh = 4096 if k != 'b' else 4096, 0, 0, 0
    for p in ps:
        s = {'crown': .7, 'rest': .5, 'soil': .7}.get(p['kind'], .85)
        w, h = max(8, int(p['w'] * s)), max(8, int(p['h'] * s))
        p['im2'] = cv2.resize(p['img'], (w, h), interpolation=cv2.INTER_AREA)
        w, h = w + 2 * PAD, h + 2 * PAD
        if x + w > AW: x, y, rowh = 0, y + rowh, 0
        p['r'] = (x, y, w, h); x += w; rowh = max(rowh, h); p['s'] = s
    AH = (y + rowh + 255) // 256 * 256
    at = np.zeros((AH, AW, 3), 'uint8'); at[..., 1] = 0
    for p in ps:
        x, y, w, h = p['r']
        c = np.pad(p['im2'], PAD); b = (c > .5).astype('uint8')
        sd = cv2.distanceTransform(b, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - b, cv2.DIST_L2, 5)
        at[y:y + h, x:x + w, 0] = np.round(c * 255); at[y:y + h, x:x + w, 1] = np.clip(128 + sd * 8, 0, 255)
        # frame of the padded quad in print units (height = 1, origin at the centre, y up)
        px, py = PAD / p['s'], PAD / p['s']
        fx0, fy0 = p['x'] - px, p['y'] - py
        out.append(dict(ink='abc'.index(k), kind=p['kind'], name=p['name'], d=p['depth'],
                        uv=[x / AW, y / AH, w / AW, h / AH],
                        f=[round(fx0 / H - W / H / 2, 5), round(.5 - fy0 / H, 5), round((p['w'] + 2 * px) / H, 5), round((p['h'] + 2 * py) / H, 5)],
                        base=round(.5 - p['base'] / H, 5), bx=round(p.get('bx', p['x'] + p['w'] / 2) / H - W / H / 2, 5)))
    Image.fromarray(at).save(f'{OUT}/{k}.png', optimize=True)
    print(k, 'atlas', AW, AH, len(ps), 'pieces')
json.dump(dict(pieces=out), open(f'{OUT}/scene.json', 'w'))
