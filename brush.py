"""Masses made with a brush. A stroke is a bundle of hairs that touch the paper and leave it at different places,
so it begins full and ends dry. Every cut in a mass is made of such strokes, never of blurred noise."""
import cv2, numpy as np


def strokes(shape, items, rng, dry=.5):
    """items: (x, y, angle, length, width, bend) in px; angle 0 = to the right, y down. Returns coverage 0..1"""
    h, w = shape; o = np.zeros((h, w), 'uint8')
    for x, y, a, L, wd, bend in items:
        n = max(4, int(wd / 3.2)); t = np.linspace(0, 1, 9); ca, sa = np.cos(a), np.sin(a); lines = []
        lift = np.interp(np.arange(n), np.linspace(0, n - 1, max(3, n // 5)), rng.random(max(3, n // 5)))      # neighbouring hairs lift together
        for i in range(n):
            u = (i + .5) / n * 2 - 1; round_ = .5 * (1 - np.sqrt(max(0, 1 - u * u * .96)))
            s0 = round_ * wd / L * 1.2 + rng.random() * .03; s1 = 1 - round_ * wd / L - dry * (.55 * lift[i] + .3 * rng.random() ** 2)
            if s1 - s0 < .08: continue
            seg = [(s0, s1)]
            if rng.random() < dry * .8:                                      # a hair that skips towards the end
                m = s0 + (s1 - s0) * rng.uniform(.45, .9); seg = [(s0, m), (min(s1, m + rng.uniform(.03, .14)), s1)]
            for p, q in seg:
                v = p + (q - p) * t; px = (v - .5) * L; py = u * wd / 2 * (1 - .25 * v) + bend * L * (4 * v * (1 - v) - .5)
                lines.append(np.stack([(x + px * ca - py * sa) * 8, (y + px * sa + py * ca) * 8], 1).astype('i4'))
        cv2.polylines(o, lines, False, 255, 4, cv2.LINE_AA, 3)
    return o.astype('f4') / 255


def mass(shape, cx, cy, rx, ry, rng, angle, length, width, bend=0., spread=.2, dry=.55, core=.5):
    """a mass of strokes filling an oval: full inside, stroke ends all round"""
    items, step = [], width * .62
    for gy in np.arange(-ry, ry + 1, step):
        for gx in np.arange(-rx, rx + 1, length * .42):
            x, y = gx + rng.uniform(-.3, .3) * length, gy + rng.uniform(-.5, .5) * step
            if (x / rx) ** 2 + (y / ry) ** 2 > rng.uniform(.62, 1.): continue
            items.append((cx + x, cy + y, angle + rng.normal(0, spread) + (np.pi if rng.random() < .5 else 0), length * rng.uniform(.65, 1.25), width * rng.uniform(.6, 1.2), bend * rng.uniform(.4, 1.3)))
    # strokes turned by half a circle bend the other way: keep the bow on one side
    items = [(x, y, a, L, w, b if np.cos(a - angle) > 0 else -b) for x, y, a, L, w, b in items]
    o = strokes(shape, items, rng, dry)
    if core: cv2.ellipse(o, (int(cx), int(cy)), (int(rx * core), int(ry * core)), 0, 0, 360, 1., -1)
    return o


def hairs(shape, rng, vertical=False, fine=5, long=170):
    """streaks 0..1 along the brush, to tear an edge with"""
    h, w = shape; a, b = (fine, long) if vertical else (long, fine)
    o = sum(k * cv2.resize(rng.random((int(h / b / s) + 3, int(w / a / s) + 3)).astype('f4'), (w, h), interpolation=cv2.INTER_LINEAR) for k, s in ((.55, 1), (.45, 3.5)))
    return np.clip((o - .2) / .6, 0, 1)
