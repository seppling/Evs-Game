#!/usr/bin/env python3
"""Build the Diner Street stage layers from its asset overview picture.

Usage (from the repository root):
    python3 tools/build-stage/diner_street.py

Reads art-src/stages/diner-street/overview.webp (1500x1000: the base background, a composite
example, and rows of animation frames) and writes public/assets/stages/diner-street/:
    street.webp    the background, with its sky cut out
    sky.webp       the sky with its clouds painted out
    clouds.webp    a strip of the clouds, to drift behind the skyline
    train.webp     [front car | middle car], straightened; the game draws it in perspective
    cars.webp      [blue car | taxi]
    patrons.webp   the people in the three diner windows: a row per window, 12 frames
    neon-off.webp  the three neon signs switched off, laid over the street when they flicker
    stage.json     where everything goes, in stage units (1920 x 720, y down)

The overview's train and car frames are cropped by their boxes and change angle and size from
one to the next, so one clean sprite of each is cut and the game moves it. All coordinates
below are pixels in the overview.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

REPO = Path(__file__).resolve().parents[2]
SRC = REPO / 'art-src/stages/diner-street/overview.webp'
OUT = REPO / 'public/assets/stages/diner-street'

# The part of the base background shown. It is wider than the stage, so the sides are trimmed (a bin
# on the left, crates on the right) and the rest is about 15% narrower than drawn. The image runs
# MARGIN units past the stage on every side so a screen shake never shows an edge.
CROP = (57, 31, 817, 276)
STAGE = (1920, 720)
MARGIN = (16, 12)
SIZE = (STAGE[0] + 2 * MARGIN[0], STAGE[1] + 2 * MARGIN[1])
SX, SY = SIZE[0] / (CROP[2] - CROP[0]), SIZE[1] / (CROP[3] - CROP[1])

SKY = (355, 31, 694, 130)                                  # where sky shows between the buildings
RAIL_TOP = [(355, 135.5), (430, 126), (500, 117.5), (560, 109.5), (600, 103.5), (650, 95), (694, 87)]
WINDOWS = [(77, 149, 116, 180), (142, 153, 175, 181), (191, 156, 221.5, 181)]    # lower panes
PATRON_X = [34.4, 156.9, 279.4, 401.9, 523.8, 646.3, 768.8, 891.3, 1013.8, 1135.6, 1258, 1381]
PATRON_Y = (354.5, 402)
PATRON_START = [2, 42, 22]                                 # which part of a frame each window shows
SIGNS = [[(121, 61), (237, 81), (240, 112), (236, 116), (121, 99)],
         [(262, 104), (268, 95), (282, 93), (296, 99), (301, 112), (298, 124), (284, 128), (266, 122)],
         [(733, 63), (776, 63), (776, 142), (733, 142)]]
FRONT_CAR = [(1281, 110.5), (1281, 133), (1350, 126), (1350, 98.5)]     # TL, BL, BR, TR in the composite
MIDDLE_CAR = [(1353, 98), (1353, 126), (1411, 120), (1411, 87)]
BLUE_CAR = [(306, 816), (309, 814), (316, 814.5), (323, 812.5), (332, 804), (345, 802.5), (354, 803.5), (360, 807), (363, 813),
            (363, 829), (358, 831), (346, 831.5), (338, 831.5), (318, 831), (308, 831), (305, 826)]
TAXI = [(1325, 817), (1327, 814), (1332, 808.5), (1336, 806), (1342, 805.5), (1344, 801.5), (1354, 801), (1356, 804.5), (1362, 807),
        (1370, 813.5), (1376, 816), (1377, 826), (1374, 830), (1364, 830), (1350, 830.5), (1340, 830), (1328, 828), (1325, 823)]
# Whole clouds in the base picture: box, then where each goes on the drifting strip (x, y shift, size, mirrored).
BIG, LOW, THIN = (452, 34, 542, 60), (428, 66, 482, 79), (536, 61, 572, 71)
CLOUDS = [(BIG, 30, 0, 1.0, False), (LOW, 150, 2, 1.0, False), (BIG, 215, 14, 0.7, True), (THIN, 300, -4, 1.3, False),
          (BIG, 350, -4, 0.85, False), (LOW, 395, -12, 1.2, True)]


def to_stage(x, y):
    return round((x - CROP[0]) * SX - MARGIN[0], 1), round((y - CROP[1]) * SY - MARGIN[1], 1)


def enlarge(img, size, sharpen=70):
    if img.mode == 'RGBA':                                  # premultiply so edges don't pick up fringes
        a = np.asarray(img).astype(float)
        a[..., :3] *= a[..., 3:] / 255
        b = np.asarray(Image.fromarray(a.round().astype(np.uint8), 'RGBA').resize(size, Image.LANCZOS)).astype(float)
        b[..., :3] = np.where(b[..., 3:] > 0, b[..., :3] * 255 / np.maximum(b[..., 3:], 1), 0)
        return Image.fromarray(b.clip(0, 255).round().astype(np.uint8), 'RGBA')
    big = img.resize(size, Image.LANCZOS)
    return big.filter(ImageFilter.UnsharpMask(2.5, sharpen, 2)) if sharpen else big


def scale_of(box):
    return max(1, round((box[2] - box[0]) * SX)), max(1, round((box[3] - box[1]) * SY))


def save(img, name):
    img.save(OUT / name, quality=88, method=6, alpha_quality=95)
    print(f'  {name}: {img.width}x{img.height}, {(OUT / name).stat().st_size // 1024} KB')


def sky_mask(a):
    """Sky between the buildings: purple (more red than green), where the buildings are blue."""
    r, g, b = (a[..., i].astype(float) for i in range(3))
    m = np.zeros(a.shape[:2], bool)
    x0, y0, x1, y1 = SKY
    purple = ndi.gaussian_filter(r - g, 0.7)
    # The sky is nearly blue at the top and magenta at the horizon, so the cut-off rises on the way down
    # (about half the sky's own red-minus-green, sampled between the towers).
    cutoff = np.interp(np.arange(y0, y1), [31, 36, 45, 60, 100], [1.5, 4, 11, 28, 74])
    m[y0:y1, x0:x1] = purple[y0:y1, x0:x1] > cutoff[:, None]
    m &= b > 95
    rail = np.interp(np.arange(a.shape[1]), *zip(*RAIL_TOP))
    m &= np.arange(a.shape[0])[:, None] < rail[None, :] - 1
    lab, n = ndi.label(m)
    keep = [i for i in range(1, n + 1) if (lab == i).sum() > 60]
    return ndi.binary_closing(np.isin(lab, keep), np.ones((3, 3)))


def clean_sky(a, mask):
    """The sky as a smooth gradient down the picture: each row's typical colour without its clouds."""
    rows = []
    for y in range(SKY[1], SKY[3]):
        px = a[y][mask[y]].astype(float)
        # Clouds are brighter than the sky up high; near the horizon only the hazy tower edges stray, and they are darker.
        rows.append(np.percentile(px, 30 if y < 72 else 60, axis=0) if len(px) > 25 and y < 112 else [np.nan] * 3)
    rows = np.array(rows)
    for c in range(3):
        ok = ~np.isnan(rows[:, c])
        filled = np.interp(np.arange(len(rows)), np.nonzero(ok)[0], rows[ok, c])
        rows[:, c] = ndi.gaussian_filter1d(np.maximum.accumulate(filled), 5)      # only ever brighter towards the horizon
    return rows


def cloud_strip(a, mask, rows):
    """The base picture's whole clouds, cut from their sky, laid out on a strip that wraps around."""
    w, h = 480, SKY[3] - SKY[1]
    strip = np.zeros((h, w, 4))
    for (x0, y0, x1, y1), x, dy, size, mirrored in CLOUDS:
        piece, base = a[y0:y1, x0:x1].astype(float), rows[y0 - SKY[1]:y1 - SKY[1], None, :]
        alpha = np.clip((piece[..., 0] - base[..., 0] - 12) / 60, 0, 1) * mask[y0:y1, x0:x1]
        side = np.minimum(np.arange(x1 - x0), np.arange(x1 - x0)[::-1])[None, :]
        alpha = ndi.gaussian_filter(alpha, 0.6) * np.clip(side / 10, 0, 1)
        img = Image.fromarray(np.dstack([piece, alpha * 255]).round().astype(np.uint8), 'RGBA')
        img = enlarge(img.transpose(Image.FLIP_LEFT_RIGHT) if mirrored else img, (round(img.width * size), round(img.height * size)))
        top = y0 - SKY[1] + dy
        cloud, spot = np.asarray(img).astype(float)[max(0, -top):], strip[max(0, top):, x:x + img.width]
        spot, cloud = spot[:len(cloud)], cloud[:, :spot.shape[1]]
        better = cloud[..., 3] > spot[..., 3]
        spot[better] = cloud[better]
    return Image.fromarray(strip.round().astype(np.uint8), 'RGBA')


def cut_car(src, outline):
    """A car cut along its outline (its frame's background is a dark grey checkerboard, too close to its bumper to key out)."""
    box = [int(min(p[0] for p in outline)) - 1, int(min(p[1] for p in outline)) - 1, int(max(p[0] for p in outline)) + 2, int(max(p[1] for p in outline)) + 2]
    size = scale_of(box)
    shape = Image.new('L', size, 0)
    ImageDraw.Draw(shape).polygon([((x - box[0]) * SX, (y - box[1]) * SY) for x, y in outline], fill=255)
    img = enlarge(src.crop(box), size)
    img.putalpha(shape.filter(ImageFilter.GaussianBlur(1.6)))
    return img


def side_by_side(images):
    w, h = max(i.width for i in images), max(i.height for i in images)
    out = Image.new('RGBA', (w * len(images), h))
    for k, i in enumerate(images):
        out.paste(i, (w * k + (w - i.width) // 2, h - i.height))
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    src = Image.open(SRC).convert('RGB')
    a = np.asarray(src)
    mask = sky_mask(a)
    rows = clean_sky(a, mask)

    street = enlarge(src.crop(CROP), SIZE)
    soft = Image.fromarray((mask * 255).astype(np.uint8)).crop(CROP).resize(SIZE, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.2))
    street = np.dstack([np.asarray(street), 255 - np.asarray(soft)])
    save(Image.fromarray(street, 'RGBA'), 'street.webp')

    sky_size = scale_of(SKY)
    save(Image.fromarray(np.repeat(rows[:, None, :], 8, axis=1).round().astype(np.uint8)).resize((16, sky_size[1]), Image.BICUBIC), 'sky.webp')
    clouds = cloud_strip(a, mask, rows)
    clouds = enlarge(clouds, (round(clouds.width * SX), sky_size[1]))
    save(clouds, 'clouds.webp')

    car = (184, 72)
    train = Image.new('RGBA', (car[0] * 2, car[1]))
    for k, quad in enumerate((FRONT_CAR, MIDDLE_CAR)):
        img = src.transform(car, Image.QUAD, [v for p in quad for v in p], Image.BICUBIC).filter(ImageFilter.UnsharpMask(2, 60, 2))
        alpha = Image.new('L', car, 255)
        if k == 0:
            ImageDraw.Draw(alpha).polygon([(0, 0), (12, 0), (0, 34)], fill=0)      # the nose slopes back
        img.putalpha(alpha.filter(ImageFilter.GaussianBlur(0.7)))
        train.paste(img, (k * car[0], 0))
    save(train, 'train.webp')

    cars = side_by_side([cut_car(src, BLUE_CAR), cut_car(src, TAXI)])
    save(cars, 'cars.webp')

    cell = tuple(max(scale_of(w)[i] for w in WINDOWS) for i in (0, 1))
    patrons, windows = Image.new('RGBA', (cell[0] * 12, cell[1] * len(WINDOWS))), []
    for row, (win, start) in enumerate(zip(WINDOWS, PATRON_START)):
        size, pane = scale_of(win), PATRON_Y[1] - PATRON_Y[0]
        width = min(100 - start, pane * (win[2] - win[0]) / (win[3] - win[1]))
        # Soft edges, and a little yellower, so the panes sit in the painted windows.
        inner = Image.new('L', size, 0)
        ImageDraw.Draw(inner).rectangle([4, 4, size[0] - 5, size[1] - 4], fill=255)
        edge = inner.filter(ImageFilter.GaussianBlur(2))
        for k, x in enumerate(PATRON_X):
            box = (x + start, PATRON_Y[0], x + start + width, PATRON_Y[1])
            pane_img = np.asarray(src.resize(size, Image.LANCZOS, box=box)) * [1.0, 1.14, 0.9]
            pane_img = Image.fromarray(pane_img.clip(0, 255).round().astype(np.uint8))
            pane_img.putalpha(edge)
            patrons.paste(pane_img, (k * cell[0], row * cell[1]))
        windows.append(dict(at=to_stage(win[0], win[1]), size=size))
    save(patrons, 'patrons.webp')

    signs, patches = [], []
    for quad in SIGNS:
        xs, ys = [p[0] for p in quad], [p[1] for p in quad]
        box = (min(xs) - 8, min(ys) - 8, max(xs) + 8, max(ys) + 8)
        size = scale_of(box)
        shape = Image.new('L', size, 0)
        ImageDraw.Draw(shape).polygon([((x - box[0]) * SX, (y - box[1]) * SY) for x, y in quad], fill=255)
        patch = enlarge(src.crop(box), size)
        patch = Image.fromarray((np.asarray(patch) * [0.42, 0.34, 0.42]).round().astype(np.uint8))
        patch.putalpha(shape.filter(ImageFilter.GaussianBlur(6)))
        patches.append(patch)
        signs.append(dict(at=to_stage(box[0], box[1]), size=size))
    neon = Image.new('RGBA', (sum(p.width for p in patches), max(p.height for p in patches)))
    x = 0
    for p, s in zip(patches, signs):
        neon.paste(p, (x, 0))
        s['x'] = x
        x += p.width
    save(neon, 'neon-off.webp')

    x0, y0 = to_stage(SKY[0], SKY[1])
    (OUT / 'stage.json').write_text(json.dumps({
        'name': 'Diner Street',
        'note': 'Written by tools/build-stage/diner_street.py. Positions are stage units: x from the left wall, y down from the top of the screen.',
        'street': dict(at=[-MARGIN[0], -MARGIN[1]], size=SIZE),
        'sky': dict(at=[x0, y0], size=sky_size),
        'clouds': dict(size=clouds.size),
        'train': dict(car=car, railTop=[to_stage(*p) for p in RAIL_TOP], base=[to_stage(360, 141), to_stage(690, 106)],
                      heights=[round(14 * SY, 1), round(38 * SY, 1)]),
        'cars': dict(size=[cars.width // 2, cars.height], road=to_stage(0, 207)[1], from_=to_stage(361, 0)[0], to=to_stage(659, 0)[0]),
        'patrons': dict(cell=cell, frames=12, windows=windows),
        'neon': signs,
        'steam': to_stage(290, 228),
    }, indent=1).replace('"from_"', '"from"') + '\n')


if __name__ == '__main__':
    main()
