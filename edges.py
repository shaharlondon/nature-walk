"""The edge of the paper is not part of the drawing: strokes that run into it end in a point instead."""
import os
import cv2, numpy as np
from brush import hairs

BRUSH = bool(os.environ.get("BRUSH"))      # the ink version: see brush.py


def taper(m, d, lo, hi, rng, s=160, up=None):
    """m: ink 0..1; d: distance (px) inside the edge to dissolve; the margin wanders between lo and hi px"""
    h, w = m.shape
    def noise(q): return cv2.resize(rng.standard_normal((int(h / q) + 3, int(w / q) + 3)).astype('f4'), (w, h), interpolation=cv2.INTER_CUBIC)
    margin = lo + (hi - lo) * np.clip(.5 + .38 * noise(s) + .16 * noise(s / 6), 0, 1)
    t = np.clip(1 - d / margin, 0, 1) * 1.12
    e = cv2.distanceTransform((m > .5).astype('uint8'), cv2.DIST_L2, 5)
    width = np.maximum(cv2.dilate(e, np.ones((61, 61), 'uint8')), 1)          # how thick the stroke is around here
    keep = np.clip((e - t * (width + 1.5)) / 1.5 + .5, 0, 1)
    torn = np.clip((d - margin * .5 - 9 * noise(9)) / 2 + .5, 0, 1)            # solid masses have no stroke to thin: tear them
    if BRUSH:                                                                  # hair by hair, along the brush
        q = hairs(m.shape, rng, False) if up is None else np.where(up, hairs(m.shape, rng, True), hairs(m.shape, rng, False))
        torn = np.clip((d / margin * 1.15 - q) * 9 + .5, 0, 1)
    solid = np.clip((width - 30) / 25, 0, 1); keep = keep * (1 - solid) + torn * solid if BRUSH else np.minimum(keep, 1 - solid * (1 - torn))
    return np.where(t <= 0, m, m * keep).astype('f4')


def frame(m, lo, hi, rng, bottom=True, inset=0):
    h, w = m.shape; y, x = np.mgrid[0:h, 0:w].astype('f4')
    d = np.minimum(np.minimum(x, w - 1 - x), y) - inset
    return taper(m, np.minimum(d, h - 1 - y - inset) if bottom else d, lo, hi, rng, up=np.minimum(y, h - 1 - y) < np.minimum(x, w - 1 - x))
