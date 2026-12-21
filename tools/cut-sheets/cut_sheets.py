#!/usr/bin/env python3
"""Cut a fighter's labelled sprite sheets into one transparent PNG per frame.

Usage (from the repository root):
    python3 tools/cut-sheets/cut_sheets.py tools/cut-sheets/mohawk-man.json [--preview DIR]

The layout file names the sheets (in sheetsDir, normally under the git-ignored
art-src/) and the frames on them. Every frame is written to outDir as
<name>_NN.png, with frames.json describing where each one came from.
Needs numpy, scipy and pillow. See README.md in this folder.

Each sheet is a flat magenta (or green) background with:
  - black label boxes with yellow or white text above each group
  - thin black divider lines between groups and rows
  - white frame numbers under the frames (optional)
The labels, lines and numbers are removed, touching sprites are split, loose
pieces such as dizzy stars are joined to the nearest sprite, and every frame
is scaled so the fighter is the same size on every sheet.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

EIGHT = np.ones((3, 3), dtype=bool)
SPRITE_MIN_AREA = 2500   # smaller pieces are joined to a neighbouring sprite
ATTACH_DISTANCE = 45     # how far a loose piece may be from its sprite, in pixels
PAD = 2                  # transparent margin around each saved frame


def key_alpha(rgb):
    """Alpha from how much of the flat background colour is mixed into each pixel."""
    h, w, _ = rgb.shape
    border = np.concatenate([rgb[:4].reshape(-1, 3), rgb[-4:].reshape(-1, 3),
                             rgb[:, :4].reshape(-1, 3), rgb[:, -4:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    if bg[1] < bg[0] and bg[1] < bg[2]:      # magenta
        amount = (np.minimum(r, b) - g) / (min(bg[0], bg[2]) - bg[1])
    else:                                     # green
        amount = (g - np.maximum(r, b)) / (bg[1] - max(bg[0], bg[2]))
    return np.clip(1.0 - amount, 0.0, 1.0), bg


def thin(mask, axis, min_length):
    """Divider lines: pieces at most 12 px thick across `axis` and at least `min_length`
    long, plus shorter pieces in line with one of those (a line broken where a sprite
    covers it). The black strips above and below a label's text are neither."""
    lab, _ = ndi.label(mask, EIGHT)
    pieces = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        across, along = sl[axis], sl[1 - axis]
        if across.stop - across.start <= 12:
            pieces.append((i, sl, across, along.stop - along.start))
    long_lines = [p[2] for p in pieces if p[3] >= min_length]
    keep = np.zeros(mask.shape, bool)
    for i, sl, across, length in pieces:
        in_line = any(abs(across.start - q.start) <= 3 and abs(across.stop - q.stop) <= 3 for q in long_lines)
        if length >= min_length or in_line:
            keep[sl] |= lab[sl] == i
    return keep


def find_lines(rgb, alpha):
    h, w = alpha.shape
    dark = (alpha > 0.35) & (rgb.max(axis=2) < 110)
    # Thicken across the line first so a slightly slanted line still forms long straight runs.
    tall = ndi.binary_dilation(dark, structure=np.ones((5, 1), bool))
    wide = ndi.binary_dilation(dark, structure=np.ones((1, 5), bool))
    horizontal = thin(ndi.binary_opening(tall, structure=np.ones((1, 301), bool)), 0, 0.4 * w)
    vertical = thin(ndi.binary_opening(wide, structure=np.ones((201, 1), bool)), 1, 0.3 * h)
    rows = sorted({int(y) for y in np.nonzero(horizontal.any(axis=1))[0]})
    # Group neighbouring rows into one line each and keep its middle.
    line_ys, run = [], []
    for y in rows:
        if run and y != run[-1] + 1:
            line_ys.append(run[len(run) // 2]); run = []
        run.append(y)
    if run:
        line_ys.append(run[len(run) // 2])
    return ndi.binary_dilation(horizontal | vertical, iterations=2), line_ys


def find_labels(rgb, alpha):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    yellow = (r > 215) & (g > 215) & (b < 80)
    dark = (alpha > 0.35) & (rgb.max(axis=2) < 110)
    inky = dark | ((alpha > 0.35) & yellow)
    closed = ndi.binary_closing(inky, structure=np.ones((9, 9), bool))
    boxes = ndi.binary_opening(closed, structure=np.ones((25, 25), bool))
    lab, _ = ndi.label(boxes, EIGHT)
    mask = np.zeros(alpha.shape, bool)
    rects = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        # The gap-filling can bridge to a fist or hair tip a few pixels from the box.
        # Trim edge rows and columns that are much narrower than the box itself.
        piece = lab[sl] == i
        widths, heights = piece.sum(axis=1), piece.sum(axis=0)
        rows = np.nonzero(widths >= 0.3 * widths.max())[0]
        cols = np.nonzero(heights >= 0.3 * heights.max())[0]
        y0, y1 = sl[0].start + rows.min(), sl[0].start + rows.max() + 1
        x0, x1 = sl[1].start + cols.min(), sl[1].start + cols.max() + 1
        # A label is a wide box that is mostly solid black.
        if x1 - x0 < 120 or y1 - y0 < 35 or dark[y0:y1, x0:x1].mean() < 0.45:
            continue
        y0, x0 = max(0, y0 - 2), max(0, x0 - 2)
        y1, x1 = y1 + 2, x1 + 2
        mask[y0:y1, x0:x1] = True
        rects.append((x0, y0, x1 - x0, y1 - y0))
    return mask, rects


def components(mask):
    lab, n = ndi.label(mask, EIGHT)
    out = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if sl is None:
            continue
        piece = lab[sl] == i
        out.append(dict(sl=sl, mask=piece, area=int(piece.sum()),
                        x0=sl[1].start, x1=sl[1].stop, y0=sl[0].start, y1=sl[0].stop))
    return out


def is_number(rgb, c):
    if c['x1'] - c['x0'] > 45 or c['y1'] - c['y0'] > 45:
        return False
    px = rgb[c['sl']][c['mask']]
    return (px.min(axis=1) > 215).mean() > 0.45 and (px.max(axis=1) < 90).mean() < 0.1


def grow(seeds, mask):
    lab = seeds.copy()
    while True:
        todo = mask & (lab == 0)
        if not todo.any():
            return lab
        spread = ndi.grey_dilation(lab, size=(3, 3))
        new = todo & (spread > 0)
        if not new.any():
            return lab
        lab[new] = spread[new]


def split(mask, k):
    """Split one connected mask into k sprites: erode until k cores appear, then regrow."""
    total = mask.sum()
    for radius in range(1, 30):
        cores = ndi.binary_erosion(mask, structure=EIGHT, iterations=radius)
        lab, n = ndi.label(cores, EIGHT)
        if n < k:
            continue
        sizes = ndi.sum(cores, lab, range(1, n + 1))
        order = [i + 1 for i in np.argsort(-sizes) if sizes[i] >= 0.15 * total / k]
        if len(order) < k:
            continue
        seeds = np.zeros(mask.shape, np.int32)
        for j, i in enumerate(order[:k], start=1):
            seeds[lab == i] = j
        regrown = grow(seeds, mask)
        parts = [regrown == j for j in range(1, k + 1)]
        return sorted(parts, key=lambda p: np.nonzero(p)[1].mean())
    raise RuntimeError(f'could not split a sprite into {k} parts')


def frame_names(group):
    base, count, label = group
    if count == 0:
        return [(base, label)]
    return [(f'{base}_{i:02d}', f'{label} {i}') for i in range(1, count + 1)]


def cut_sheet(path, rows_layout):
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float64)
    alpha, bg = key_alpha(rgb)
    lines, line_ys = find_lines(rgb, alpha)
    labels, _ = find_labels(rgb, alpha)
    solid = (alpha > 0.35) & ~lines & ~labels

    pieces = [c for c in components(solid) if c['area'] >= 20]
    # Slightly slanted divider lines slip past find_lines; any long, thin piece is one.
    h, w = solid.shape
    for c in pieces:
        cw, ch = c['x1'] - c['x0'], c['y1'] - c['y0']
        if (cw <= 16 and ch >= 0.3 * h) or (ch <= 16 and cw >= 0.4 * w):
            lines[c['sl']] |= ndi.binary_dilation(c['mask'], iterations=2)
            if ch <= 16:
                line_ys = sorted(line_ys + [(c['y0'] + c['y1']) // 2])
    pieces = [c for c in components(solid & ~lines) if c['area'] >= 20]
    numbers = [c for c in pieces if is_number(rgb, c)]
    rest = [c for c in pieces if not is_number(rgb, c)]
    big = [c for c in rest if c['area'] >= SPRITE_MIN_AREA]
    small = [c for c in rest if c['area'] < SPRITE_MIN_AREA]

    bounds = [0] + line_ys + [rgb.shape[0]]
    if len(bounds) - 1 != len(rows_layout):
        raise RuntimeError(f'{path.name}: found {len(bounds) - 1} rows, layout has {len(rows_layout)}')

    def row_of(cy):
        return max(i for i in range(len(bounds) - 1) if cy >= bounds[i])

    sprites = []   # full-size boolean masks with their row
    for c in big:
        full = np.zeros(solid.shape, bool)
        full[c['sl']] = c['mask']
        cy = (c['y0'] + c['y1']) / 2
        row = row_of(cy)
        under = [n for n in numbers
                 if c['x0'] <= (n['x0'] + n['x1']) / 2 <= c['x1'] and row_of((n['y0'] + n['y1']) / 2) == row]
        expected = sum(max(1, g[1]) for g in rows_layout[row])
        in_row = sum(1 for b in big if row_of((b['y0'] + b['y1']) / 2) == row)
        k = len(under) if len(under) > 1 and in_row < expected else 1
        parts = [full] if k == 1 else split(full, k)
        for p in parts:
            sprites.append(dict(mask=p, row=row))

    near_line = ndi.binary_dilation(lines, iterations=6)
    for c in small:   # dizzy stars, detached tips: join the nearest sprite
        inky = (rgb[c['sl']][c['mask']].max(axis=1) < 110).mean() > 0.5
        if inky and (near_line[c['sl']] & c['mask']).any():
            continue   # a scrap of divider line
        best, best_gap = None, None
        for s in sprites:
            ys, xs = np.nonzero(s['mask'])
            gap = max(0, xs.min() - c['x1'], c['x0'] - xs.max(), ys.min() - c['y1'], c['y0'] - ys.max())
            if best_gap is None or gap < best_gap:
                best, best_gap = s, gap
        if best is not None and best_gap <= ATTACH_DISTANCE:
            best['mask'][c['sl']] |= c['mask']
            print(f'  {path.name}: joined a loose piece of {c["area"]} px at x={c["x0"]}, y={c["y0"]} '
                  f'to the sprite beside it')
        else:
            print(f'  {path.name}: dropped a loose piece of {c["area"]} px at x={c["x0"]}, y={c["y0"]}')

    out = []
    for row, layout in enumerate(rows_layout):
        names = [n for g in layout for n in frame_names(g)]
        row_sprites = sorted((s for s in sprites if s['row'] == row),
                             key=lambda s: np.nonzero(s['mask'])[1].min())
        if len(row_sprites) != len(names):
            raise RuntimeError(f'{path.name} row {row + 1}: found {len(row_sprites)} sprites, '
                               f'layout names {len(names)}')
        bottoms = [int(np.nonzero(s['mask'])[0].max()) for s in row_sprites]
        ground = int(np.median(bottoms))
        for s, (name, label) in zip(row_sprites, names):
            out.append(dict(name=name, label=label, mask=s['mask'], ground=ground))

    everything = np.zeros(solid.shape, bool)
    for f in out:
        everything |= f['mask']
    blocked = lines | labels
    for n in numbers:
        blocked[n['sl']] |= n['mask']
    return rgb, alpha, bg, out, everything, ndi.binary_dilation(blocked, iterations=1)


def render(rgb, alpha, bg, frame, everything, blocked):
    """RGBA crop of one frame with soft edges and the background colour unmixed."""
    own = frame['mask']
    others = everything & ~own
    region = ndi.binary_dilation(own, iterations=3) & ~ndi.binary_dilation(others, iterations=1) & ~blocked
    a = np.where(region, alpha, 0.0)
    a[ndi.distance_transform_edt(own) > 2] = 1.0          # no see-through spots inside the body
    a[a < 0.04] = 0.0
    ys, xs = np.nonzero(a)
    y0, y1 = max(0, ys.min() - PAD), min(a.shape[0], ys.max() + 1 + PAD)
    x0, x1 = max(0, xs.min() - PAD), min(a.shape[1], xs.max() + 1 + PAD)
    raw = alpha[y0:y1, x0:x1][..., None]
    colour = rgb[y0:y1, x0:x1]
    unmixed = np.where(raw > 0.05, (colour - (1 - raw) * bg) / np.maximum(raw, 0.05), colour)
    rgba = np.dstack([np.clip(unmixed, 0, 255), a[y0:y1, x0:x1] * 255]).round().astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA'), (int(x0), int(y0), int(x1 - x0), int(y1 - y0))


def scaled(img, factor):
    if abs(factor - 1) < 0.005:
        return img
    size = (max(1, round(img.width * factor)), max(1, round(img.height * factor)))
    # Resize with premultiplied alpha so edges don't pick up dark fringes.
    arr = np.asarray(img).astype(np.float64)
    a = arr[..., 3:4] / 255
    pre = Image.fromarray(np.dstack([arr[..., :3] * a, arr[..., 3]]).round().astype(np.uint8), 'RGBA')
    out = np.asarray(pre.resize(size, Image.LANCZOS)).astype(np.float64)
    a2 = out[..., 3:4] / 255
    rgb = np.where(a2 > 0, out[..., :3] / np.maximum(a2, 1e-6), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), out[..., 3]]).round().astype(np.uint8), 'RGBA')


def preview(frames, title, path):
    """Contact sheet: every frame on a grey checkerboard with its name."""
    cell_w = max(f['img'].width for f in frames) + 16
    cell_h = max(f['img'].height for f in frames) + 30
    cols = min(len(frames), 7)
    rows = (len(frames) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell_w, rows * cell_h + 24), (90, 90, 90))
    draw = ImageDraw.Draw(sheet)
    draw.text((6, 6), title, fill=(255, 255, 255))
    for i, f in enumerate(frames):
        cx, cy = (i % cols) * cell_w, (i // cols) * cell_h + 24
        img = f['img']
        ox, oy = cx + (cell_w - img.width) // 2, cy + 4
        checker = Image.new('RGB', img.size, (150, 150, 150))
        cd = ImageDraw.Draw(checker)
        for yy in range(0, img.height, 12):
            for xx in range(0, img.width, 12):
                if (xx // 12 + yy // 12) % 2:
                    cd.rectangle([xx, yy, xx + 11, yy + 11], fill=(185, 185, 185))
        sheet.paste(checker, (ox, oy))
        sheet.paste(img, (ox, oy), img)
        draw.text((cx + 4, cy + cell_h - 22), f['name'], fill=(255, 255, 120))
    sheet.save(path)


def body_column(alpha, window=41):
    """x of the thickest part of the body: the peak of solid pixels per column, smoothed,
    so an outstretched arm or leg barely moves it."""
    cols = (alpha > 128).sum(axis=0).astype(float)
    return float(np.argmax(np.convolve(cols, np.ones(window) / window, mode='same')))


def belt_x(rgba):
    """x of the centre of the black belt, the most reliable mark of where the body is in any
    pose (standing, kicking, crouching, jumping or lying down). None if no belt is visible."""
    dark = (rgba[..., 3] > 200) & (rgba[..., :3].max(axis=2) < 70)
    # Opening removes the thin black outlines and keeps thick dark areas such as the belt.
    thick = ndi.binary_opening(dark, np.ones((5, 5), dtype=bool))
    labels, n = ndi.label(thick)
    if n == 0:
        return None
    sizes = ndi.sum(thick, labels, range(1, n + 1))
    if sizes.max() < 40:
        return None
    return float(np.nonzero(labels == int(np.argmax(sizes)) + 1)[1].mean())


def anchor(rgba):
    """Where the fighter's position goes in this frame: [x, floor y] in image pixels.
    x is the belt, so the body stays over the fighter's collision boxes whatever the
    legs and arms are doing; y is the bottom of the figure."""
    alpha = rgba[..., 3]
    rows = np.nonzero((alpha > 128).any(axis=1))[0]
    x = belt_x(rgba)
    if x is None:
        x = body_column(alpha)
    return [int(round(x)), int(rows.max()) + 1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('layout', type=Path, help='layout file, e.g. tools/cut-sheets/mohawk-man.json')
    ap.add_argument('--preview', type=Path, help='also write a contact sheet per sheet to this folder')
    args = ap.parse_args()
    repo = Path(__file__).resolve().parents[2]
    layout = json.loads(args.layout.read_text())
    sheets_dir, out_root = repo / layout['sheetsDir'], repo / layout['outDir']

    cut = []
    for sheet in layout['sheets']:
        path = sheets_dir / sheet['file']
        print(f'Cutting {path.name}')
        rgb, alpha, bg, frames, everything, blocked = cut_sheet(path, sheet['rows'])
        for f in frames:
            img, rect = render(rgb, alpha, bg, f, everything, blocked)
            cut.append(dict(name=f['name'], label=f['label'], sheet=sheet['file'],
                            outDir=sheet.get('outDir', ''), img=img, rect=rect, ground=f['ground']))

    # The sheets were drawn at different sizes. On each sheet, frames in the same pose as
    # a target frame (layout "sameSizeAs") are measured against it, and the whole sheet
    # is scaled by the median ratio. Height can't tell a big figure in a deep, wide stance
    # from a normal one standing taller, so a sheet's "sizeFix" (and "groupSizeFix" for one
    # animation) corrects what the heights got wrong; those were set by comparing heads.
    def height(f):
        return f['img'].height - 2 * PAD

    sheet_fix = {sh['file']: sh.get('sizeFix', 1.0) for sh in layout['sheets']}
    group_fix = layout.get('groupSizeFix', {})

    def fix(f):
        return sheet_fix[f['sheet']] * group_fix.get(f['name'].rsplit('_', 1)[0], 1.0)

    main_frames = {f['name']: f for f in cut if not f['outDir']}
    factors = {}
    for sheet in layout['sheets']:
        mine = {f['name']: f for f in cut if f['sheet'] == sheet['file']}
        ratios = []
        for target, poses in layout['sameSizeAs'].items():
            t = main_frames[target]
            ratios = [height(t) * fix(t) / height(mine[n]) for n in poses if n in mine]
            if ratios:
                break
        factors[sheet['file']] = float(np.median(ratios)) if ratios else 1.0
        print(f'  {sheet["file"]}: scale {factors[sheet["file"]]:.3f} from {len(ratios)} frames'
              + (f', size fix {sheet_fix[sheet["file"]]}' if sheet_fix[sheet['file']] != 1.0 else ''))

    manifest = {'fighter': layout['fighter'],
                'note': 'rect is where the frame was cut from its sheet, before scaling by scale. '
                        "groundY is that sheet row's floor line, measured down from the top of the saved image. "
                        "anchor is the point [x, y] in the saved image that goes on the fighter's position: "
                        'x is the centre of the belt, y the bottom of the figure.',
                'frames': {}}
    for f in cut:
        f['scale'] = factors[f['sheet']] * fix(f)
        f['img'] = scaled(f['img'], f['scale'])

    for f in cut:
        k = f['scale']
        out = out_root / f['outDir'] / f'{f["name"]}.png'
        out.parent.mkdir(parents=True, exist_ok=True)
        f['img'].save(out, optimize=True)
        key = f'{f["outDir"]}/{f["name"]}' if f['outDir'] else f['name']
        manifest['frames'][key] = dict(
            file=str(out.relative_to(out_root)), sheet=f['sheet'], sheetLabel=f['label'],
            rect=list(f['rect']), scale=round(k, 4), size=[f['img'].width, f['img'].height],
            groundY=round((f['ground'] - f['rect'][1]) * k),
            anchor=anchor(np.asarray(f['img'])))
    (out_root / 'frames.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'Wrote {len(cut)} frames to {out_root.relative_to(repo)}')

    if args.preview:
        args.preview.mkdir(parents=True, exist_ok=True)
        for sheet in layout['sheets']:
            preview([f for f in cut if f['sheet'] == sheet['file']], sheet['file'],
                    args.preview / sheet['file'])


if __name__ == '__main__':
    sys.exit(main())
